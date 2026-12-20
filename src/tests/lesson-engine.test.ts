/** @jest-environment node */
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { coachAvailableIn, methodologyStep, nextState, persistedStates } from "@/features/learn-ii-drive/lesson-machine";
import { getScenario, resolveChoice } from "@/features/learn-ii-drive/scenarios";
import { roadRage } from "@/features/learn-ii-drive/scenarios/road-rage";
import { scenarioSchema } from "@/features/learn-ii-drive/scenarios/schema";
import type { DriveStudent } from "@/features/learn-ii-drive/server/access";
import { coachInstructions } from "@/features/learn-ii-drive/server/coach-engine";
import { createLaunchToken, verifyLaunchToken } from "@/features/learn-ii-drive/server/launch";
import { applyEvent, consumeLaunchNonce, getSession } from "@/features/learn-ii-drive/server/lesson-store";
import {
  coachTurn, completeLesson, decide, openLesson, practice, readLesson, restartLesson, sendEvent,
} from "@/features/learn-ii-drive/server/orchestrator";
import { useTestDatabase } from "@/features/learn-ii-drive/server/store";

// Each test gets a fresh in-process Postgres, so the production SQL runs without touching Neon.
let database: PGlite;

function student(id: string): DriveStudent {
  return { id, name: "Test Learner", email: `${id}@example.test`, image: "", role: "USER", owner: `backend:${id}` };
}

beforeEach(async () => {
  database = await PGlite.create();
  useTestDatabase(async (text, params = []) => (await database.query<Record<string, unknown>>(text, params)).rows);
  jest.replaceProperty(process, "env", {
    ...process.env,
    DATABASE_URL: "",
    NEXTAUTH_SECRET: "test-only",
    OPENAI_API_KEY: "",
    LEARNWORLDS_COMPLETION_WEBHOOK_URL: "",
    LEARNWORLDS_LAUNCH_SECRET: "x".repeat(40),
    LEARNWORLDS_COURSE_ID: "road-rage-course",
  });
  jest.spyOn(global, "fetch");
});

afterEach(async () => {
  useTestDatabase(undefined);
  await database.close();
  jest.restoreAllMocks();
});

describe("scenario configuration", () => {
  test("the Road Rage definition is valid and resolves every choice deterministically", () => {
    expect(scenarioSchema.safeParse(roadRage).success).toBe(true);
    const scenario = getScenario("road-rage")!;
    expect(resolveChoice(scenario, "give-space")?.outcome).toBe("safer");
    for (const id of ["brake", "accelerate", "gesture"]) expect(resolveChoice(scenario, id)?.outcome).toBe("risky");
    expect(resolveChoice(scenario, "not-a-choice")).toBeNull();
  });

  test("a scenario without a safer choice is rejected", () => {
    const broken = { ...roadRage, choices: roadRage.choices.map((choice) => ({ ...choice, outcome: "risky" as const })) };
    expect(scenarioSchema.safeParse(broken).success).toBe(false);
  });
});

describe("state machine", () => {
  test("follows the lesson journey and rejects out-of-order events", () => {
    expect(nextState("LESSON_INTRODUCTION", "START_LESSON")).toBe("SCENARIO_PLAYING");
    expect(nextState("SCENARIO_PLAYING", "REACHED_CHECKPOINT")).toBe("AWAITING_STUDENT_DECISION");
    expect(nextState("AWAITING_STUDENT_DECISION", "DECIDE")).toBe("CONSEQUENCE_EXPLANATION");
    expect(nextState("CONSEQUENCE_EXPLANATION", "COACH_MESSAGE")).toBe("AI_COACH_CONVERSATION");
    expect(nextState("AI_COACH_CONVERSATION", "CONTINUE_TO_REPLAY")).toBe("SAFER_REPLAY_PLAYING");
    expect(nextState("SAFER_REPLAY_PLAYING", "REPLAY_FINISHED")).toBe("PRACTICE_CHECK");
    expect(nextState("PRACTICE_CHECK", "PRACTICE_FINISHED")).toBe("LEARNING_SUMMARY");
    expect(nextState("LEARNING_SUMMARY", "COMPLETE")).toBe("COMPLETED");
    expect(nextState("LESSON_INTRODUCTION", "COMPLETE")).toBeNull();
    expect(nextState("SCENARIO_PLAYING", "DECIDE")).toBeNull();
    expect(nextState("COMPLETED", "START_LESSON")).toBeNull();
  });

  test("every persisted state maps to a methodology step and the coach is available at every step", () => {
    for (const state of persistedStates) {
      expect(methodologyStep(state)).toBeGreaterThanOrEqual(0);
      expect(coachAvailableIn(state)).toBe(true);
    }
    // Chatting never moves the lesson, except from the consequence step into the coach conversation.
    expect(nextState("LESSON_INTRODUCTION", "COACH_MESSAGE")).toBe("LESSON_INTRODUCTION");
    expect(nextState("SCENARIO_PLAYING", "COACH_MESSAGE")).toBe("SCENARIO_PLAYING");
    expect(nextState("CONSEQUENCE_EXPLANATION", "COACH_MESSAGE")).toBe("AI_COACH_CONVERSATION");
  });
});

describe("session orchestration", () => {
  test("a full journey records the decision, the approved explanation fallback and completion once", async () => {
    const learner = student("a");
    const opened = await openLesson(learner, "road-rage");
    expect((await openLesson(learner, "road-rage")).id).toBe(opened.id);
    await sendEvent(learner, opened.id, "START_LESSON");
    await sendEvent(learner, opened.id, "REACHED_CHECKPOINT");

    const decided = await decide(learner, opened.id, "brake");
    expect(decided.state).toBe("CONSEQUENCE_EXPLANATION");
    expect(decided.decision).toMatchObject({ choiceId: "brake", outcome: "risky" });
    // With no AI configured the student sees approved lesson text, labelled as such.
    expect(decided.explanation).toEqual({ text: roadRage.choices[0].consequence.summary, source: "lesson" });
    expect((await decide(learner, opened.id, "brake")).decision?.choiceId).toBe("brake");
    await expect(decide(learner, opened.id, "give-space")).rejects.toMatchObject({ status: 409, code: "decision-conflict" });

    await sendEvent(learner, opened.id, "CONTINUE_TO_REPLAY");
    expect((await sendEvent(learner, opened.id, "REPLAY_FINISHED")).state).toBe("PRACTICE_CHECK");
    await expect(sendEvent(learner, opened.id, "PRACTICE_FINISHED")).rejects.toMatchObject({ status: 409, code: "practice-required" });
    const tried = await practice(learner, opened.id, "give-space");
    expect(tried.practice).toMatchObject([{ choiceId: "give-space", outcome: "safer" }]);
    expect((await sendEvent(learner, opened.id, "PRACTICE_FINISHED")).state).toBe("LEARNING_SUMMARY");
    const completed = await completeLesson(learner, opened.id);
    expect(completed.state).toBe("COMPLETED");
    expect(completed.completion?.sync).toBe("not_configured");
    expect((await completeLesson(learner, opened.id)).completion?.completedAt).toBe(completed.completion?.completedAt);
    expect(fetch).not.toHaveBeenCalled();

    const next = await openLesson(learner, "road-rage");
    expect(next.id).not.toBe(opened.id);
    expect(next.attempt).toBe(2);
  });

  test("decisions and completion cannot skip steps, and repeated events are harmless", async () => {
    const learner = student("b");
    const { id } = await openLesson(learner, "road-rage");
    await expect(decide(learner, id, "give-space")).rejects.toMatchObject({ status: 409 });
    await expect(completeLesson(learner, id)).rejects.toMatchObject({ status: 409 });
    expect((await sendEvent(learner, id, "REPLAY_FINISHED")).state).toBe("LESSON_INTRODUCTION");
    expect((await sendEvent(learner, id, "START_LESSON")).state).toBe("SCENARIO_PLAYING");
    expect((await sendEvent(learner, id, "START_LESSON")).state).toBe("SCENARIO_PLAYING");
    expect(await applyEvent(learner.owner, id, "COMPLETE")).toBeNull();
  });

  test("simultaneous decisions on one session record exactly one", async () => {
    const learner = student("race");
    const { id } = await openLesson(learner, "road-rage");
    await sendEvent(learner, id, "START_LESSON");
    await sendEvent(learner, id, "REACHED_CHECKPOINT");
    const results = await Promise.allSettled([decide(learner, id, "brake"), decide(learner, id, "gesture")]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
  });

  test("two first visits at once share one live session", async () => {
    const learner = student("twin");
    const [first, second] = await Promise.all([openLesson(learner, "road-rage"), openLesson(learner, "road-rage")]);
    expect(first.id).toBe(second.id);
  });

  test("students cannot read or change another student's session", async () => {
    const owner = student("c");
    const intruder = student("d");
    const { id } = await openLesson(owner, "road-rage");
    await expect(readLesson(intruder, id)).rejects.toMatchObject({ status: 404 });
    await expect(decide(intruder, id, "brake")).rejects.toMatchObject({ status: 404 });
    await expect(sendEvent(intruder, id, "START_LESSON")).rejects.toMatchObject({ status: 404 });
    expect((await getSession(owner.owner, id))?.state).toBe("LESSON_INTRODUCTION");
  });

  test("restarting sets the attempt aside and the coach reports when it is unavailable", async () => {
    const learner = student("e");
    const first = await openLesson(learner, "road-rage");
    await sendEvent(learner, first.id, "START_LESSON");
    const second = await restartLesson(learner, first.id);
    expect(second.id).not.toBe(first.id);
    expect(second.state).toBe("LESSON_INTRODUCTION");
    await expect(readLesson(learner, first.id)).rejects.toMatchObject({ code: "session-restarted" });
    await expect(coachTurn(learner, second.id, "Hello", "text")).rejects.toMatchObject({ status: 503, code: "coach-unavailable" });
  });
});

describe("AI grounding", () => {
  test("instructions carry the approved consequence and forbid changing the outcome", () => {
    const choice = resolveChoice(roadRage, "gesture")!;
    const prompt = coachInstructions(roadRage, "Coach Test", "AI_COACH_CONVERSATION", choice);
    expect(prompt).toContain(choice.consequence.summary);
    expect(prompt).toContain("RISKY");
    expect(prompt).toMatch(/Never invent laws/);
    expect(prompt).toMatch(/Never change which choice is safer/);
    expect(coachInstructions(roadRage, "Coach Test", "AWAITING_STUDENT_DECISION", null)).toMatch(/do not tell them which option to pick/);
  });
});

describe("course launch", () => {
  const now = Math.floor(Date.now() / 1000);
  const claims = { sub: "lw-42", email: "learner@example.test", name: "Learner", course: "road-rage-course", iat: now, exp: now + 120, jti: randomUUID() };

  test("accepts a fresh, correctly signed, course-bound token exactly once", async () => {
    const token = createLaunchToken(claims, "x".repeat(40));
    const result = verifyLaunchToken(token);
    expect(result).toEqual({ ok: true, claims });
    expect(await consumeLaunchNonce(claims.jti, claims.exp * 1000)).toBe(true);
    expect(await consumeLaunchNonce(claims.jti, claims.exp * 1000)).toBe(false);
  });

  test("rejects tampered, expired, long-lived, wrong-course and unconfigured tokens", () => {
    const secret = "x".repeat(40);
    const token = createLaunchToken(claims, secret);
    const [version, , signature] = token.split(".");
    const forged = `${version}.${Buffer.from(JSON.stringify({ ...claims, sub: "admin" })).toString("base64url")}.${signature}`;
    expect(verifyLaunchToken(forged)).toEqual({ ok: false, reason: "signature" });
    expect(verifyLaunchToken(createLaunchToken(claims, "y".repeat(40)))).toEqual({ ok: false, reason: "signature" });
    expect(verifyLaunchToken(createLaunchToken({ ...claims, iat: now - 600, exp: now - 300 }, secret))).toEqual({ ok: false, reason: "expired" });
    expect(verifyLaunchToken(createLaunchToken({ ...claims, exp: now + 3600 }, secret))).toEqual({ ok: false, reason: "expired" });
    expect(verifyLaunchToken(createLaunchToken({ ...claims, course: "other" }, secret))).toEqual({ ok: false, reason: "course" });
    expect(verifyLaunchToken("not-a-token")).toEqual({ ok: false, reason: "malformed" });
    process.env.LEARNWORLDS_LAUNCH_SECRET = "__REPLACE_WITH_SHARED_LAUNCH_SECRET__";
    expect(verifyLaunchToken(token)).toEqual({ ok: false, reason: "disabled" });
  });
});

describe("same-origin guard", () => {
  const { sameOrigin } = jest.requireActual("@/features/learn-ii-drive/server/access") as typeof import("@/features/learn-ii-drive/server/access");
  const post = (headers: Record<string, string>) => new Request("https://app.vercel.app/api/x", { method: "POST", headers });

  test("accepts the app's own host on any deployment URL, with or without NEXTAUTH_URL", () => {
    process.env.NEXTAUTH_URL = "";
    expect(sameOrigin(post({ origin: "https://app.vercel.app", host: "app.vercel.app", "x-forwarded-proto": "https" }))).toBe(true);
    expect(sameOrigin(post({ origin: "https://preview-123.vercel.app", "x-forwarded-host": "preview-123.vercel.app", "x-forwarded-proto": "https" }))).toBe(true);
    process.env.NEXTAUTH_URL = "https://www.academy.example";
    expect(sameOrigin(post({ origin: "https://www.academy.example", host: "app.vercel.app" }))).toBe(true);
  });

  test("rejects foreign or missing origins", () => {
    expect(sameOrigin(post({ origin: "https://evil.example", host: "app.vercel.app", "x-forwarded-proto": "https" }))).toBe(false);
    expect(sameOrigin(post({ host: "app.vercel.app" }))).toBe(false);
    expect(sameOrigin(post({ origin: "http://app.vercel.app", host: "app.vercel.app", "x-forwarded-proto": "https" }))).toBe(false);
  });
});
