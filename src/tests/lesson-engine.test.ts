/** @jest-environment node */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { coachAvailableIn, methodologyStep, nextState, persistedStates } from "@/features/learn-ii-drive/lesson-machine";
import { getScenario, resolveChoice } from "@/features/learn-ii-drive/scenarios";
import { roadRage } from "@/features/learn-ii-drive/scenarios/road-rage";
import { scenarioSchema } from "@/features/learn-ii-drive/scenarios/schema";
import type { DriveStudent } from "@/features/learn-ii-drive/server/access";
import { coachInstructions } from "@/features/learn-ii-drive/server/coach-engine";
import { createLaunchToken, verifyLaunchToken } from "@/features/learn-ii-drive/server/launch";
import { applyEvent, consumeLaunchNonce, getSession } from "@/features/learn-ii-drive/server/lesson-store";
import {
  coachTurn, completeLesson, decide, openLesson, readLesson, restartLesson, sendEvent,
} from "@/features/learn-ii-drive/server/orchestrator";
import { closeDriveDb } from "@/features/learn-ii-drive/server/store";

let directory: string;

function student(id: string): DriveStudent {
  return { id, name: "Test Learner", email: `${id}@example.test`, image: "", role: "USER", owner: `backend:${id}` };
}

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "lesson-engine-"));
  jest.replaceProperty(process, "env", {
    ...process.env,
    DRIVE_DB_PATH: join(directory, "drive.sqlite"),
    NEXTAUTH_SECRET: "test-only",
    OPENAI_API_KEY: "",
    LEARNWORLDS_COMPLETION_WEBHOOK_URL: "",
    LEARNWORLDS_LAUNCH_SECRET: "x".repeat(40),
    LEARNWORLDS_COURSE_ID: "road-rage-course",
  });
  jest.spyOn(global, "fetch");
});

afterEach(() => {
  closeDriveDb();
  rmSync(directory, { recursive: true, force: true });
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
    expect(nextState("SAFER_REPLAY_PLAYING", "REPLAY_FINISHED")).toBe("LEARNING_SUMMARY");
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
    const opened = openLesson(learner, "road-rage");
    expect(openLesson(learner, "road-rage").id).toBe(opened.id);
    sendEvent(learner, opened.id, "START_LESSON");
    sendEvent(learner, opened.id, "REACHED_CHECKPOINT");

    const decided = await decide(learner, opened.id, "brake");
    expect(decided.state).toBe("CONSEQUENCE_EXPLANATION");
    expect(decided.decision).toMatchObject({ choiceId: "brake", outcome: "risky" });
    // With no AI configured the student sees approved lesson text, labelled as such.
    expect(decided.explanation).toEqual({ text: roadRage.choices[0].consequence.summary, source: "lesson" });
    expect((await decide(learner, opened.id, "brake")).decision?.choiceId).toBe("brake");
    await expect(decide(learner, opened.id, "give-space")).rejects.toMatchObject({ status: 409, code: "decision-conflict" });

    sendEvent(learner, opened.id, "CONTINUE_TO_REPLAY");
    expect(sendEvent(learner, opened.id, "REPLAY_FINISHED").state).toBe("LEARNING_SUMMARY");
    const completed = await completeLesson(learner, opened.id);
    expect(completed.state).toBe("COMPLETED");
    expect(completed.completion?.sync).toBe("not_configured");
    expect((await completeLesson(learner, opened.id)).completion?.completedAt).toBe(completed.completion?.completedAt);
    expect(fetch).not.toHaveBeenCalled();

    const next = openLesson(learner, "road-rage");
    expect(next.id).not.toBe(opened.id);
    expect(next.attempt).toBe(2);
  });

  test("decisions and completion cannot skip steps, and repeated events are harmless", async () => {
    const learner = student("b");
    const { id } = openLesson(learner, "road-rage");
    await expect(decide(learner, id, "give-space")).rejects.toMatchObject({ status: 409 });
    await expect(completeLesson(learner, id)).rejects.toMatchObject({ status: 409 });
    expect(sendEvent(learner, id, "REPLAY_FINISHED").state).toBe("LESSON_INTRODUCTION");
    expect(sendEvent(learner, id, "START_LESSON").state).toBe("SCENARIO_PLAYING");
    expect(sendEvent(learner, id, "START_LESSON").state).toBe("SCENARIO_PLAYING");
    expect(applyEvent(learner.owner, id, "COMPLETE")).toBeNull();
  });

  test("students cannot read or change another student's session", async () => {
    const owner = student("c");
    const intruder = student("d");
    const { id } = openLesson(owner, "road-rage");
    expect(() => readLesson(intruder, id)).toThrow(expect.objectContaining({ status: 404 }));
    await expect(decide(intruder, id, "brake")).rejects.toMatchObject({ status: 404 });
    expect(() => sendEvent(intruder, id, "START_LESSON")).toThrow(expect.objectContaining({ status: 404 }));
    expect(getSession(owner.owner, id)?.state).toBe("LESSON_INTRODUCTION");
  });

  test("restarting sets the attempt aside and the coach reports when it is unavailable", async () => {
    const learner = student("e");
    const first = openLesson(learner, "road-rage");
    sendEvent(learner, first.id, "START_LESSON");
    const second = restartLesson(learner, first.id);
    expect(second.id).not.toBe(first.id);
    expect(second.state).toBe("LESSON_INTRODUCTION");
    expect(() => readLesson(learner, first.id)).toThrow(expect.objectContaining({ code: "session-restarted" }));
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

  test("accepts a fresh, correctly signed, course-bound token exactly once", () => {
    const token = createLaunchToken(claims, "x".repeat(40));
    const result = verifyLaunchToken(token);
    expect(result).toEqual({ ok: true, claims });
    expect(consumeLaunchNonce(claims.jti, claims.exp * 1000)).toBe(true);
    expect(consumeLaunchNonce(claims.jti, claims.exp * 1000)).toBe(false);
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
