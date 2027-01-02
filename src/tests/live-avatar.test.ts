/** @jest-environment node */
import { PGlite } from "@electric-sql/pglite";
import sharp from "sharp";
import { coachLibrary } from "@/features/learn-ii-drive/coach-library";
import { coachPictureConsentVersion } from "@/features/learn-ii-drive/contracts";
import type { DriveStudent } from "@/features/learn-ii-drive/server/access";
import { endLiveCall, liveAvatar, startLiveCall } from "@/features/learn-ii-drive/server/live-call";
import { openLesson } from "@/features/learn-ii-drive/server/orchestrator";
import { useTestDatabase } from "@/features/learn-ii-drive/server/store";
import { coachFor, coachStatus, removeVoiceCoach, saveVoiceCoach } from "@/features/learn-ii-drive/server/voice-coach";

const anamKey = "anam-test-not-real";
const offer = "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\n";
const avatarIds = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];

let database: PGlite;
let tasks: Array<() => Promise<void>>;
const later = (task: () => Promise<void>) => { tasks.push(task); };
/** Runs what the server does after it has answered. */
async function runLater() {
  for (const task of tasks.splice(0)) await task();
}

type Call = { method: string; path: string; init: RequestInit };
/** A stand-in for Anam (and for starting a voice call). Tests override single answers. */
let calls: Call[];
let created: number;
let answers: Partial<Record<"create" | "find" | "delete" | "token", () => Response | Promise<Response>>>;

function fakeProvider(input: Parameters<typeof fetch>[0], init: RequestInit = {}) {
  const url = new URL(String(input));
  if (url.hostname === "api.openai.com") return new Response("v=0\r\nanswer\r\n", { status: 201, headers: { Location: "/v1/realtime/calls/rtc_1" } });
  if (url.hostname !== "api.anam.ai") throw new Error(`Unexpected request to ${url.hostname}`);
  const method = init.method ?? "GET";
  calls.push({ method, path: `${url.pathname}${url.search}`, init });
  expect(new Headers(init.headers).get("Authorization")).toBe(`Bearer ${anamKey}`);
  if (url.pathname === "/v1/auth/session-token") return answers.token?.() ?? Response.json({ sessionToken: "short-lived" });
  if (method === "DELETE") return answers.delete?.() ?? new Response(null, { status: 204 });
  if (method === "GET") return answers.find?.() ?? Response.json({ data: [] });
  return answers.create?.() ?? Response.json({ id: avatarIds[created++], displayName: "x" });
}
const sent = (method: string, path: string) => calls.filter((call) => call.method === method && call.path.startsWith(path));

function student(id: string): DriveStudent {
  return { id, name: "Private Name", email: `${id}@example.test`, image: "", role: "USER", owner: `backend:${id}` };
}

async function form(fields: Record<string, string>, withPhoto = false) {
  const data = new FormData();
  Object.entries({ name: "Coach Sam", voice: "male", ...fields }).forEach(([key, value]) => data.set(key, value));
  if (withPhoto) {
    const jpeg = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: "#3366aa" } }).jpeg().toBuffer();
    data.set("photo", new Blob([new Uint8Array(jpeg)], { type: "image/jpeg" }), "me.jpg");
  }
  return new Request("http://localhost/api/drive/coach-profile", { method: "PUT", body: data });
}
const photoForm = () => form({ consent: coachPictureConsentVersion }, true);

async function call(who: DriveStudent) {
  const { id } = await openLesson(who, "road-rage");
  return { id, lease: (await startLiveCall(who, id, offer)).lease };
}
const queued = async () => (await database.query<{ avatar_id: string }>("SELECT avatar_id FROM drive_avatar_deletions")).rows.map((row) => row.avatar_id);

beforeEach(async () => {
  database = await PGlite.create();
  useTestDatabase(async (text, params = []) => (await database.query<Record<string, unknown>>(text, params)).rows);
  tasks = [];
  calls = [];
  created = 0;
  answers = {};
  jest.replaceProperty(process, "env", {
    ...process.env, DATABASE_URL: "", NEXTAUTH_SECRET: "test-only", OPENAI_API_KEY: "sk-test-not-real", ANAM_API_KEY: anamKey,
    DRIVE_REALTIME_ENABLED: "", DRIVE_VOICE_ENABLED: "", DRIVE_COACH_ENABLED: "", COACH_PHOTO_PATH: "",
  });
  jest.spyOn(global, "fetch").mockImplementation(async (input, init) => fakeProvider(input, init));
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(async () => {
  useTestDatabase(undefined);
  await database.close();
  jest.restoreAllMocks();
});

describe("animating a photo", () => {
  test("the coach is saved at once, then becomes ready in the background", async () => {
    const who = student("a");
    expect(await saveVoiceCoach(await photoForm(), who.owner, later)).toMatchObject({ name: "Coach Sam", avatar: { status: "creating" } });
    expect(sent("POST", "/v1/avatars")).toHaveLength(0);
    await runLater();
    expect(await coachStatus(who.owner)).toMatchObject({ avatar: { status: "ready", seconds: expect.any(Number), message: null } });

    const body = sent("POST", "/v1/avatars")[0].init.body as FormData;
    expect(body.get("displayName")).toMatch(/^learner-[0-9a-f-]{36}$/); // no student or coach name
    expect(await sharp(Buffer.from(await (body.get("imageFile") as Blob).arrayBuffer())).metadata()).toMatchObject({ width: 1200, height: 1600 });
  });

  test("nothing is sent without the current consent, including consent to the earlier wording", async () => {
    const who = student("a");
    for (const consent of ["", "coach-picture-v1"]) {
      await expect(saveVoiceCoach(await form({ consent }, true), who.owner, later)).rejects.toMatchObject({ code: "consent-required" });
    }
    await runLater();
    expect(calls).toHaveLength(0);
  });

  test("a coach made under the earlier consent keeps talking by voice only", async () => {
    const who = student("a");
    await coachFor(who.owner); // creates the tables
    await database.query("INSERT INTO drive_voice_coaches (owner, name, voice, photo, consent_version, consent_at, updated_at) VALUES ($1, 'Old', 'male', 'eA==', 'coach-picture-v1', 'x', 'x')", [who.owner]);
    expect(await coachStatus(who.owner)).toMatchObject({ name: "Old", avatar: { status: "off" } });
    const { id, lease } = await call(who);
    await expect(liveAvatar(who, id, lease)).rejects.toMatchObject({ code: "avatar-unavailable" });
    expect(calls).toHaveLength(0);
  });

  test.each([
    ["image_unprocessable", 422, /one clear face/],
    ["moderation_blocked", 400, /couldn't be used/],
    ["monthly_avatar_limit_reached", 403, /No more animated coaches/],
    ["something_new", 500, /couldn't animate your coach/],
  ])("%s is explained and leaves a working voice coach", async (code, status, message) => {
    const who = student("a");
    answers.create = () => Response.json({ code }, { status });
    await saveVoiceCoach(await photoForm(), who.owner, later);
    await runLater();
    const { avatar } = await coachStatus(who.owner);
    expect(avatar).toMatchObject({ status: "failed", message: expect.stringMatching(message) });
    expect(avatar.message).toContain("still talks with you by voice");
  });

  test("a sixth photo in a day is refused and the working coach stays", async () => {
    const who = student("a");
    await saveVoiceCoach(await photoForm(), who.owner, later);
    await runLater();
    await database.query("UPDATE drive_limits SET count = 5 WHERE bucket = 'avatar-create' AND actor = $1", [who.owner]);
    await expect(saveVoiceCoach(await photoForm(), who.owner, later)).rejects.toMatchObject({ status: 429, message: expect.stringContaining("hasn't changed") });
    await runLater();
    expect(await coachStatus(who.owner)).toMatchObject({ avatar: { status: "ready" } });
    expect(sent("DELETE", "/v1/avatars")).toHaveLength(0);
  });

  test("a creation that never reported back is found later, or given up", async () => {
    const who = student("a");
    answers.create = () => { throw new TypeError("connection lost"); };
    await saveVoiceCoach(await photoForm(), who.owner, later);
    await runLater();
    expect((await coachStatus(who.owner)).avatar.status).toBe("creating");
    const job = (sent("POST", "/v1/avatars")[0].init.body as FormData).get("displayName");

    await database.query("UPDATE drive_voice_coaches SET avatar_started_at = $1", [new Date(Date.now() - 6 * 60_000).toISOString()]);
    answers.find = () => Response.json({ data: [{ id: avatarIds[0], displayName: job }] });
    expect((await coachStatus(who.owner)).avatar.status).toBe("ready");

    await database.query("UPDATE drive_voice_coaches SET avatar_state = 'creating', avatar_id = NULL");
    answers.find = undefined;
    expect((await coachStatus(who.owner)).avatar.status).toBe("failed");
  });
});

describe("erasing a likeness at the provider", () => {
  test("replacing the photo, choosing a library coach and removing the coach each erase the old one", async () => {
    const who = student("a");
    await saveVoiceCoach(await photoForm(), who.owner, later);
    await runLater();
    await saveVoiceCoach(await photoForm(), who.owner, later);
    await runLater();
    expect(sent("DELETE", "/v1/avatars").map((call) => call.path)).toEqual([`/v1/avatars/${avatarIds[0]}?hard=true`]);
    await saveVoiceCoach(await form({ preset: coachLibrary[1].id }), who.owner, later);
    await runLater();
    expect(sent("DELETE", "/v1/avatars").at(-1)!.path).toBe(`/v1/avatars/${avatarIds[1]}?hard=true`);
    await removeVoiceCoach(who.owner, later);
    await runLater();
    expect(sent("DELETE", "/v1/avatars")).toHaveLength(2); // a library avatar is never deleted
    expect(await queued()).toEqual([]);
  });

  test("a failed erasure stays queued and is retried after anyone's next change", async () => {
    const who = student("a");
    await saveVoiceCoach(await photoForm(), who.owner, later);
    await runLater();
    answers.delete = () => new Response(null, { status: 500 });
    await removeVoiceCoach(who.owner, later);
    await runLater();
    expect(await queued()).toEqual([avatarIds[0]]);
    answers.delete = () => new Response(null, { status: 404 }); // already gone counts as erased
    await removeVoiceCoach(student("b").owner, later);
    await runLater();
    expect(await queued()).toEqual([]);
  });

  test("a photo replaced or removed while it is being animated never becomes the coach", async () => {
    const who = student("a");
    await saveVoiceCoach(await photoForm(), who.owner, later);
    const unfinished = tasks.splice(0);
    await removeVoiceCoach(who.owner, later);
    await runLater();
    for (const task of unfinished) await task();
    expect(await coachStatus(who.owner)).toMatchObject({ custom: false });
    expect(sent("DELETE", "/v1/avatars")[0].path).toContain(avatarIds[0]);
  });
});

describe("the animated call", () => {
  test("a token shows only this student's coach, records nothing and hides the key", async () => {
    const [a, b] = [student("a"), student("b")];
    await saveVoiceCoach(await photoForm(), a.owner, later);
    await runLater();
    const mine = await call(a);
    const theirs = await call(b);
    const answer = await liveAvatar(a, mine.id, mine.lease);
    expect(answer).toEqual({ sessionToken: "short-lived" });
    expect(JSON.stringify([answer, await coachFor(a.owner)])).not.toMatch(new RegExp(`${anamKey}|${avatarIds[0]}`));

    await liveAvatar(b, theirs.id, theirs.lease);
    const bodies = sent("POST", "/v1/auth/session-token").map((call) => JSON.parse(call.init.body as string));
    expect(bodies[0].personaConfig).toMatchObject({ avatarId: avatarIds[0], enableAudioPassthrough: true, maxSessionLengthSeconds: 600 });
    expect(bodies[1].personaConfig.avatarId).toBe(coachLibrary[0].avatarId);
    for (const body of bodies) expect(body.sessionOptions.dataRetention).toEqual({ recording: false, transcripts: false });
    expect(JSON.stringify(bodies)).not.toContain("Private Name");
  });

  test("another student's call, or an ended one, gives no token", async () => {
    const [a, b] = [student("a"), student("b")];
    const mine = await call(a);
    await expect(liveAvatar(b, mine.id, mine.lease)).rejects.toMatchObject({ code: "live-call-ended" });
    await endLiveCall(a.owner, mine.lease);
    await expect(liveAvatar(a, mine.id, mine.lease)).rejects.toMatchObject({ code: "live-call-ended" });
    expect(calls).toHaveLength(0);
  });

  test("a student cannot see or delete another student's coach", async () => {
    const [a, b] = [student("a"), student("b")];
    await saveVoiceCoach(await photoForm(), a.owner, later);
    await runLater();
    await removeVoiceCoach(b.owner, later);
    await runLater();
    expect(await coachFor(b.owner)).toMatchObject({ custom: false });
    expect(await coachStatus(a.owner)).toMatchObject({ custom: true, avatar: { status: "ready" } });
    expect(sent("DELETE", "/v1/avatars")).toHaveLength(0);
  });

  test("a provider failure and the daily limit are refused without ending the voice call", async () => {
    const who = student("a");
    const { id, lease } = await call(who);
    answers.token = () => new Response(null, { status: 429 });
    await expect(liveAvatar(who, id, lease)).rejects.toMatchObject({ code: "avatar-failed" });
    answers.token = undefined;
    for (let count = 0; count < 5; count += 1) await liveAvatar(who, id, lease);
    await expect(liveAvatar(who, id, lease)).rejects.toMatchObject({ status: 429 });
  });

  test("library coaches need no photo, and every coach is voice-only without a key", async () => {
    const who = student("a");
    expect(await saveVoiceCoach(await form({ preset: coachLibrary[1].id }), who.owner, later))
      .toMatchObject({ preset: coachLibrary[1].id, photo: coachLibrary[1].photo, avatar: { status: "ready" } });
    await expect(saveVoiceCoach(await form({ preset: "nobody" }), who.owner, later)).rejects.toMatchObject({ code: "invalid-request" });
    process.env.ANAM_API_KEY = "";
    expect((await coachFor(who.owner)).avatar.status).toBe("off");
    expect(await saveVoiceCoach(await photoForm(), who.owner, later)).toMatchObject({ avatar: { status: "off" } });
    await runLater();
    expect(calls).toHaveLength(0);
  });
});
