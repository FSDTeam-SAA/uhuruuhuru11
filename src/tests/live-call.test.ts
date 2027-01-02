/** @jest-environment node */
import { PGlite } from "@electric-sql/pglite";
import type { DriveStudent } from "@/features/learn-ii-drive/server/access";
import { endLiveCall, liveContext, saveLiveTurn, startLiveCall } from "@/features/learn-ii-drive/server/live-call";
import { aiModels } from "@/features/learn-ii-drive/server/config";
import { coachTurn, openLesson, readLesson } from "@/features/learn-ii-drive/server/orchestrator";
import { createRealtimeCall, realtimeSession } from "@/features/learn-ii-drive/server/realtime";
import { query, useTestDatabase } from "@/features/learn-ii-drive/server/store";

let database: PGlite;
const offer = "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\n";

function student(id: string): DriveStudent {
  return { id, name: "Test Learner", email: `${id}@example.test`, image: "", role: "USER", owner: `backend:${id}` };
}

function answerWith(body: string, headers: Record<string, string> = { Location: "/v1/realtime/calls/rtc_test123" }, status = 201) {
  (global.fetch as jest.Mock).mockImplementation(async () => new Response(body, { status, headers }));
}

async function openSession(who: DriveStudent) {
  return (await openLesson(who, "road-rage")).id;
}

beforeEach(async () => {
  database = await PGlite.create();
  useTestDatabase(async (text, params = []) => (await database.query<Record<string, unknown>>(text, params)).rows);
  jest.replaceProperty(process, "env", {
    ...process.env,
    DATABASE_URL: "", NEXTAUTH_SECRET: "test-only", OPENAI_API_KEY: "sk-test-not-real",
    DRIVE_REALTIME_ENABLED: "", OPENAI_REALTIME_MODEL: "", OPENAI_REALTIME_VOICE: "",
  });
  jest.spyOn(global, "fetch");
  answerWith("v=0\r\nanswer\r\n");
});

afterEach(async () => {
  useTestDatabase(undefined);
  await database.close();
  jest.restoreAllMocks();
});

describe("provider call", () => {
  test("sends the offer and a server-built session with the key kept in a header", async () => {
    const result = await startLiveCall(student("a"), await openSession(student("a")), offer);
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.openai.com/v1/realtime/calls");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk-test-not-real");
    const form = init.body as FormData;
    expect(form.get("sdp")).toBe(offer);
    const session = JSON.parse(form.get("session") as string);
    expect(session).toMatchObject({ type: "realtime", model: "gpt-realtime-2.1-mini", audio: { output: { voice: "marin" } } });
    expect(session.audio.input.turn_detection.type).toBe("semantic_vad");
    // Before the student decides, the call's instructions do not contain which option is safer.
    expect(session.instructions).not.toContain("Approved safer response");
    expect(session.instructions).toContain("Test");
    expect(result.sdp).toContain("answer");
    expect(result.expiresAt).toBeGreaterThan(Date.now());
    // The browser gets the answer only; the provider key never appears in what it receives.
    expect(JSON.stringify(result)).not.toContain("sk-test");
  });

  test("a response that is not an SDP answer is rejected and a missing Location is tolerated", async () => {
    answerWith("<html>nope</html>");
    await expect(createRealtimeCall(offer, realtimeSession({
      model: "m", voice: "marin", instructions: "i", transcribeModel: "t", maxOutputTokens: 100,
    }), "owner")).rejects.toMatchObject({ kind: "invalid-response" });
    answerWith("v=0\r\nok\r\n", {});
    await expect(createRealtimeCall(offer, realtimeSession({
      model: "m", voice: "marin", instructions: "i", transcribeModel: "t", maxOutputTokens: 100,
    }), "owner")).resolves.toMatchObject({ callId: null });
  });

  test("a provider failure becomes a student-friendly error and frees the call slot", async () => {
    const who = student("a");
    const sessionId = await openSession(who);
    (global.fetch as jest.Mock).mockImplementation(async () => new Response("no", { status: 500 }));
    await expect(startLiveCall(who, sessionId, offer)).rejects.toMatchObject({ status: 502, code: "live-start-failed" });
    answerWith("v=0\r\nanswer\r\n");
    await expect(startLiveCall(who, sessionId, offer)).resolves.toMatchObject({ sdp: expect.any(String) });
  });
});

describe("access and limits", () => {
  test("is unavailable when switched off or when no key is configured", async () => {
    const who = student("a");
    const sessionId = await openSession(who);
    jest.replaceProperty(process, "env", { ...process.env, DRIVE_REALTIME_ENABLED: "false" });
    await expect(startLiveCall(who, sessionId, offer)).rejects.toMatchObject({ status: 503 });
    jest.replaceProperty(process, "env", { ...process.env, DRIVE_REALTIME_ENABLED: "", OPENAI_API_KEY: "" });
    await expect(startLiveCall(who, sessionId, offer)).rejects.toMatchObject({ status: 503 });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("a new call takes over from one the phone closed, and a refused start leaves the open call alone", async () => {
    const who = student("a");
    const sessionId = await openSession(who);
    const first = await startLiveCall(who, sessionId, offer);
    let open = await startLiveCall(who, sessionId, offer);
    await expect(liveContext(who, sessionId, first.lease)).rejects.toMatchObject({ code: "live-call-ended" });
    await endLiveCall(who.owner, first.lease); // the closed tab reporting late changes nothing
    await expect(liveContext(who, sessionId, open.lease)).resolves.toBeDefined();
    for (let count = 0; count < 4; count += 1) open = await startLiveCall(who, sessionId, offer);
    await expect(startLiveCall(who, sessionId, offer)).rejects.toMatchObject({ status: 429 });
    await expect(liveContext(who, sessionId, open.lease)).resolves.toBeDefined();
  });

  test("the daily count of all calls survives the hourly checks", async () => {
    for (const id of ["a", "b", "c"]) await startLiveCall(student(id), await openSession(student(id)), offer);
    expect(await query("SELECT count FROM drive_limits WHERE bucket = 'live-call-day'")).toEqual([{ count: 3 }]);
    await query("UPDATE drive_limits SET count = 200 WHERE bucket = 'live-call-day'");
    await expect(startLiveCall(student("d"), await openSession(student("d")), offer)).rejects.toMatchObject({ status: 429, message: expect.stringContaining("Today's live calls") });
  });

  test("an expired call no longer blocks the student", async () => {
    const who = student("a");
    const sessionId = await openSession(who);
    await startLiveCall(who, sessionId, offer);
    await query("UPDATE lesson_live_calls SET expires_at = 1");
    await expect(startLiveCall(who, sessionId, offer)).resolves.toBeDefined();
  });

  test("starts are limited per student per hour", async () => {
    const who = student("a");
    const sessionId = await openSession(who);
    for (let count = 0; count < 6; count += 1) {
      await endLiveCall(who.owner, (await startLiveCall(who, sessionId, offer)).lease);
    }
    await expect(startLiveCall(who, sessionId, offer)).rejects.toMatchObject({ status: 429 });
  });

  test("students cannot use another student's session or lease", async () => {
    const owner = student("a");
    const other = student("b");
    const sessionId = await openSession(owner);
    await expect(startLiveCall(other, sessionId, offer)).rejects.toMatchObject({ status: 404 });
    const call = await startLiveCall(owner, sessionId, offer);
    const turn = { lease: call.lease, itemId: "item_1", role: "student" as const, text: "Hello" };
    await expect(saveLiveTurn(other, sessionId, turn)).rejects.toMatchObject({ code: "live-call-ended" });
    const otherSession = await openSession(other);
    await expect(saveLiveTurn(other, otherSession, turn)).rejects.toMatchObject({ code: "live-call-ended" });
    await expect(liveContext(other, otherSession, call.lease)).rejects.toMatchObject({ code: "live-call-ended" });
  });
});

describe("transcripts", () => {
  test("a spoken turn is saved once, marked live, and counts as talking to the coach", async () => {
    const who = student("a");
    const sessionId = await openSession(who);
    const call = await startLiveCall(who, sessionId, offer);
    const turn = { lease: call.lease, itemId: "item_1", role: "student" as const, text: "What should I do if someone tailgates me?" };
    await saveLiveTurn(who, sessionId, turn);
    await saveLiveTurn(who, sessionId, turn); // retry after a dropped response
    await saveLiveTurn(who, sessionId, { ...turn, itemId: "item_2", role: "coach", text: "Stay calm and make space." });
    const { messages } = await readLesson(who, sessionId);
    expect(messages.map((message) => [message.role, message.via])).toEqual([["student", "live"], ["coach", "live"]]);
  });

  test("turns are refused after the call ends or its grace period passes", async () => {
    const who = student("a");
    const sessionId = await openSession(who);
    const call = await startLiveCall(who, sessionId, offer);
    const turn = { lease: call.lease, itemId: "item_1", role: "student" as const, text: "Hi" };
    await query("UPDATE lesson_live_calls SET expires_at = $1", [Date.now() - 10_000]);
    await expect(saveLiveTurn(who, sessionId, turn)).resolves.toBeDefined();
    await query("UPDATE lesson_live_calls SET expires_at = $1", [Date.now() - 120_000]);
    await expect(saveLiveTurn(who, sessionId, { ...turn, itemId: "item_2" })).rejects.toMatchObject({ code: "live-call-ended" });
    await endLiveCall(who.owner, call.lease);
    await expect(liveContext(who, sessionId, call.lease)).rejects.toMatchObject({ code: "live-call-ended" });
  });

  test("a restarted call context carries the earlier conversation", async () => {
    const who = student("a");
    const sessionId = await openSession(who);
    const call = await startLiveCall(who, sessionId, offer);
    await saveLiveTurn(who, sessionId, { lease: call.lease, itemId: "item_1", role: "student", text: "Why does road rage happen?" });
    const { instructions } = await liveContext(who, sessionId, call.lease);
    expect(instructions).toContain("Student: Why does road rage happen?");
    expect(instructions).toContain("live spoken");
  });
});

describe("hang-up and configuration", () => {
  test("a turn still in flight when the student hangs up is saved, and a new call can start at once", async () => {
    const who = student("a");
    const sessionId = await openSession(who);
    const call = await startLiveCall(who, sessionId, offer);
    await endLiveCall(who.owner, call.lease);
    await saveLiveTurn(who, sessionId, { lease: call.lease, itemId: "item_9", role: "coach", text: "Take care out there." });
    expect((await readLesson(who, sessionId)).messages).toHaveLength(1);
    await expect(startLiveCall(who, sessionId, offer)).resolves.toBeDefined();
  });

  test("an unknown voice setting falls back to the default instead of breaking every call", () => {
    jest.replaceProperty(process, "env", { ...process.env, OPENAI_REALTIME_VOICE: "onyx" });
    expect(aiModels.realtimeVoice()).toBe("marin");
    jest.replaceProperty(process, "env", { ...process.env, OPENAI_REALTIME_VOICE: "cedar" });
    expect(aiModels.realtimeVoice()).toBe("cedar");
  });
});

describe("provider failures are visible to operators but not to students", () => {
  const rejected = () => new Response(JSON.stringify({
    error: { code: "invalid_api_key", type: "invalid_request_error", message: "Incorrect API key provided: sk-test-not-real" },
  }), { status: 401, headers: { "Content-Type": "application/json" } });

  test("a rejected live call logs the provider code without the key or the provider message", async () => {
    const log = jest.spyOn(console, "error").mockImplementation(() => undefined);
    (global.fetch as jest.Mock).mockImplementation(async () => rejected());
    const who = student("a");
    await expect(startLiveCall(who, await openSession(who), offer)).rejects.toMatchObject({ status: 502 });
    const line = String(log.mock.calls[0]?.[0]);
    expect(JSON.parse(line)).toMatchObject({ event: "ai_provider_failure", operation: "/realtime/calls", status: 401, code: "invalid_api_key" });
    expect(line).not.toContain("sk-test");
    expect(line).not.toContain("Incorrect API key");
  });

  test("text chat saves the coach reply, and a provider failure keeps the question for retry", async () => {
    const who = student("a");
    const sessionId = await openSession(who);
    (global.fetch as jest.Mock).mockImplementation(async () => Response.json({ choices: [{ message: { content: "Keep a safe distance and stay calm." } }] }));
    const answered = await coachTurn(who, sessionId, "What should I do?", "text");
    expect(answered.coachError).toBeNull();
    expect(answered.session.messages.map((message) => message.role)).toEqual(["student", "coach"]);

    const log = jest.spyOn(console, "error").mockImplementation(() => undefined);
    (global.fetch as jest.Mock).mockImplementation(async () => rejected());
    const failed = await coachTurn(who, sessionId, "And if they follow me?", "text");
    expect(failed.coachError).toEqual(expect.any(String));
    expect(failed.session.messages.at(-1)?.text).toBe("And if they follow me?");
    expect(log).toHaveBeenCalledWith(expect.stringContaining("invalid_api_key"));
  });
});
