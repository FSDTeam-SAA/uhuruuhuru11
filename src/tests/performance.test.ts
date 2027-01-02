/** @jest-environment node */
import { PGlite } from "@electric-sql/pglite";
import type { DriveStudent } from "@/features/learn-ii-drive/server/access";
import { DriveError, driveStream, serverTiming } from "@/features/learn-ii-drive/server/http";
import {
  coachTurn, completeLesson, decide, openLesson, practice, readLesson, restartLesson, retryExplanation, sendEvent, speakMessage, submitPlan,
} from "@/features/learn-ii-drive/server/orchestrator";
import { clearClips } from "@/features/learn-ii-drive/server/speech-cache";
import { newTimings, timingStore, useTestDatabase } from "@/features/learn-ii-drive/server/store";

/**
 * On the hosted database one round trip costs far more than the SQL itself (about 250 ms from a distant
 * region), so the number of round trips is the speed budget of every lesson action.
 */
let database: PGlite;
const learner: DriveStudent = { id: "perf", name: "Sam Rivera", email: "perf@example.test", image: "", role: "USER", owner: "backend:perf" };

/** Round trips the action made, plus the Server-Timing header value it would send. */
async function trips<T>(action: () => Promise<T>) {
  const timings = newTimings();
  const result = await timingStore.run(timings, action);
  return { result, db: timings.db.count, header: serverTiming(timings) };
}

beforeEach(async () => {
  database = await PGlite.create();
  useTestDatabase(async (text, params = []) => (await database.query<Record<string, unknown>>(text, params)).rows);
  jest.replaceProperty(process, "env", {
    ...process.env, DATABASE_URL: "", NEXTAUTH_SECRET: "test-only", OPENAI_API_KEY: "sk-test-not-real",
    DRIVE_COACH_ENABLED: "", DRIVE_VOICE_ENABLED: "", DRIVE_REALTIME_ENABLED: "", LEARNWORLDS_COMPLETION_WEBHOOK_URL: "",
  });
  jest.spyOn(global, "fetch").mockImplementation(async (input) =>
    String(input).includes("/audio/speech")
      ? new Response(new Uint8Array([1]), { headers: { "Content-Type": "audio/mpeg" } })
      : Response.json({ choices: [{ message: { content: "Leave space and let them pass." } }] }));
  clearClips();
});

afterEach(async () => {
  useTestDatabase(undefined);
  await database.close();
  jest.restoreAllMocks();
});

describe("database round trips per lesson action", () => {
  test("every step of the lesson costs at most two", async () => {
    expect((await trips(() => openLesson(learner, "road-rage"))).db).toBe(1);
    const { id } = await openLesson(learner, "road-rage");
    expect((await trips(() => readLesson(learner, id))).db).toBe(1);
    for (const event of ["START_LESSON", "REACHED_CHECKPOINT"] as const) {
      expect((await trips(() => sendEvent(learner, id, event))).db).toBeLessThanOrEqual(2);
    }
    const decided = await trips(() => decide(learner, id, "brake"));
    expect(decided.db).toBeLessThanOrEqual(2);
    expect(decided.header).toMatch(/^db;dur=\d+;desc="2 round trips"$/);
    expect((await trips(() => retryExplanation(learner, id))).db).toBeLessThanOrEqual(2);
    for (const event of ["CONTINUE_TO_REPLAY", "REPLAY_FINISHED"] as const) {
      expect((await trips(() => sendEvent(learner, id, event))).db).toBeLessThanOrEqual(2);
    }
    expect((await trips(() => practice(learner, id, "give-space"))).db).toBeLessThanOrEqual(2);
    expect((await trips(() => sendEvent(learner, id, "PRACTICE_FINISHED"))).db).toBeLessThanOrEqual(2);
    const plan = await trips(() => submitPlan(learner, id, "I will leave space and let them pass."));
    expect(plan.db).toBeLessThanOrEqual(2);
    expect(plan.result.coachError).toBeNull();
    expect((await trips(() => completeLesson(learner, id))).db).toBeLessThanOrEqual(3);
    expect((await trips(() => restartLesson(learner, id))).db).toBeLessThanOrEqual(2);
  });

  test("a coach question is two round trips around the AI, and new speech is two", async () => {
    const { id } = await openLesson(learner, "road-rage");
    await sendEvent(learner, id, "START_LESSON");
    const asked = await trips(() => coachTurn(learner, id, "What if they keep following me?", "text"));
    expect(asked.db).toBe(2);
    expect(asked.result.coachError).toBeNull();
    expect(asked.result.session.messages.map((message) => message.role)).toEqual(["student", "coach"]);
    const spoken = await trips(async () => (await speakMessage(learner, id, { messageId: asked.result.coachMessageId! })).arrayBuffer());
    // The second is the shared daily limit, counted only when speech is really made.
    expect(spoken.db).toBe(2);
  });

  test("the wait is reported as Server-Timing so a slow action can be traced", async () => {
    const { id } = await openLesson(learner, "road-rage");
    const asked = await trips(() => coachTurn(learner, id, "Why does this matter?", "text"));
    expect(asked.header).toMatch(/db;dur=\d+;desc="2 round trips"/);
    expect(asked.header).toMatch(/ai;dur=\d+;desc="1 AI call"/);
  });
});

describe("streamed coach replies", () => {
  const sse = (...pieces: string[]) => new Response(
    [...pieces.map((piece) => `data: ${JSON.stringify({ choices: [{ delta: { content: piece } }] })}\n\n`), "data: [DONE]\n\n"].join(""),
    { headers: { "Content-Type": "text/event-stream" } });

  test("words reach the caller as they arrive and the whole reply is saved once", async () => {
    const { id } = await openLesson(learner, "road-rage");
    await sendEvent(learner, id, "START_LESSON");
    (global.fetch as jest.Mock).mockImplementation(async () => sse("Stay ", "calm ", "and leave space."));
    const heard: string[] = [];
    const asked = await coachTurn(learner, id, "What do I do?", "text", undefined, (piece) => heard.push(piece));
    expect(heard).toEqual(["Stay ", "calm ", "and leave space."]);
    expect(asked.session.messages.at(-1)).toMatchObject({ role: "coach", text: "Stay calm and leave space." });
    const body = JSON.parse(((global.fetch as jest.Mock).mock.calls[0][1] as RequestInit).body as string) as { stream?: boolean };
    expect(body.stream).toBe(true);
  });

  test("a refusal before the first word is a normal error, and a finished reply ends with a done event", async () => {
    await expect(driveStream(async () => { throw new DriveError(429, "Slow down.", "rate-limited"); })).rejects.toMatchObject({ status: 429 });
    const response = await driveStream(async (onDelta) => { onDelta("Hi "); onDelta("there"); return { ok: true }; });
    expect(response.headers.get("content-type")).toContain("ndjson");
    const events = (await response.text()).trim().split("\n").map((line) => JSON.parse(line) as { type: string });
    expect(events.map((event) => event.type)).toEqual(["delta", "delta", "done"]);
  });
});
