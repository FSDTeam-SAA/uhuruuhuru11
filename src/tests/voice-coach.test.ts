/** @jest-environment node */
import { PGlite } from "@electric-sql/pglite";
import sharp from "sharp";
import type { DriveStudent } from "@/features/learn-ii-drive/server/access";
import { coachPictureConsentVersion } from "@/features/learn-ii-drive/contracts";
import { startLiveCall } from "@/features/learn-ii-drive/server/live-call";
import { coachTurn, openLesson, speakMessage } from "@/features/learn-ii-drive/server/orchestrator";
import { useTestDatabase } from "@/features/learn-ii-drive/server/store";
import { coachFor, coachPicture, removeVoiceCoach, saveVoiceCoach } from "@/features/learn-ii-drive/server/voice-coach";

let database: PGlite;
/** Work the server does after answering; nothing is queued for a provider in these tests. */
const later = (task: () => Promise<void>) => { void task(); };

function student(id: string): DriveStudent {
  return { id, name: "Test Learner", email: `${id}@example.test`, image: "", role: "USER", owner: `backend:${id}` };
}

async function picture() {
  const png = await sharp({ create: { width: 900, height: 600, channels: 3, background: "#3366aa" } }).png().toBuffer();
  return new Blob([new Uint8Array(png)], { type: "image/png" });
}

/** The multipart request the coach form sends. */
async function form(fields: Record<string, string>, photo?: Blob) {
  const data = new FormData();
  Object.entries(fields).forEach(([key, value]) => data.set(key, value));
  if (photo) data.set("photo", photo, "coach.jpg");
  return new Request("http://localhost/api/drive/coach-profile", { method: "PUT", body: data });
}

function lastProviderBody() {
  const calls = (global.fetch as jest.Mock).mock.calls as Array<[string, RequestInit]>;
  return calls.at(-1)!;
}

beforeEach(async () => {
  database = await PGlite.create();
  useTestDatabase(async (text, params = []) => (await database.query<Record<string, unknown>>(text, params)).rows);
  jest.replaceProperty(process, "env", {
    ...process.env, DATABASE_URL: "", NEXTAUTH_SECRET: "test-only", OPENAI_API_KEY: "sk-test-not-real",
    OPENAI_TTS_VOICE: "ash", OPENAI_REALTIME_VOICE: "verse", DRIVE_REALTIME_ENABLED: "", DRIVE_VOICE_ENABLED: "", DRIVE_COACH_ENABLED: "",
  });
  jest.spyOn(global, "fetch");
});

afterEach(async () => {
  useTestDatabase(undefined);
  await database.close();
  jest.restoreAllMocks();
});

describe("creating a coach", () => {
  test("the first save needs a picture and the student's permission to use it", async () => {
    const who = student("a");
    await expect(saveVoiceCoach(await form({ name: "Coach Sam", voice: "male" }), who.owner, later)).rejects.toMatchObject({ code: "photo-required" });
    await expect(saveVoiceCoach(await form({ name: "Coach Sam", voice: "male" }, await picture()), who.owner, later)).rejects.toMatchObject({ code: "consent-required" });
    await expect(saveVoiceCoach(await form({ name: "", voice: "robot" }, await picture()), who.owner, later)).rejects.toMatchObject({ code: "invalid-request" });
    expect(await coachFor(who.owner)).toMatchObject({ custom: false, voice: null });
  });

  test("a saved coach has its name, voice and a square picture only its owner can load", async () => {
    const who = student("a");
    const saved = await saveVoiceCoach(await form({ name: " Coach Sam ", voice: "male", consent: coachPictureConsentVersion }, await picture()), who.owner, later);
    expect(saved).toMatchObject({ name: "Coach Sam", voice: "male", custom: true, photo: expect.stringMatching(/^\/api\/drive\/coach-profile\/photo\?v=\w+$/) });
    const stored = await coachPicture(who.owner);
    expect(await sharp(stored!).metadata()).toMatchObject({ format: "jpeg", width: 512, height: 512 });
    expect(await coachPicture(student("b").owner)).toBeNull();
  });

  test("changing the name or voice keeps the picture; removing the coach deletes it", async () => {
    const who = student("a");
    const first = await saveVoiceCoach(await form({ name: "Coach Sam", voice: "male", consent: coachPictureConsentVersion }, await picture()), who.owner, later);
    const renamed = await saveVoiceCoach(await form({ name: "Coach Alex", voice: "female" }), who.owner, later);
    expect(renamed).toMatchObject({ name: "Coach Alex", voice: "female", custom: true });
    expect(renamed.photo).not.toBe(first.photo); // a new version, so browsers fetch the updated coach
    expect(await coachPicture(who.owner)).not.toBeNull();

    await expect(removeVoiceCoach(who.owner, later)).resolves.toMatchObject({ custom: false });
    expect(await coachPicture(who.owner)).toBeNull();
    await expect(removeVoiceCoach(who.owner, later)).resolves.toMatchObject({ custom: false });
  });
});

describe("the chosen voice is used everywhere", () => {
  test("spoken replies and live calls use the student's voice, and the AI uses the coach's name", async () => {
    const who = student("a");
    const { id } = await openLesson(who, "road-rage");
    await saveVoiceCoach(await form({ name: "Coach Sam", voice: "male", consent: coachPictureConsentVersion }, await picture()), who.owner, later);

    (global.fetch as jest.Mock).mockImplementation(async () => Response.json({ choices: [{ message: { content: "Stay calm." } }] }));
    const turn = await coachTurn(who, id, "Hi", "text");
    expect(JSON.parse(lastProviderBody()[1].body as string).messages[0].content).toContain("You are Coach Sam");

    (global.fetch as jest.Mock).mockImplementation(async () => new Response(new Uint8Array([1, 2, 3]), { headers: { "Content-Type": "audio/mpeg" } }));
    await speakMessage(who, id, { messageId: turn.coachMessageId! });
    expect(JSON.parse(lastProviderBody()[1].body as string).voice).toBe("cedar");

    (global.fetch as jest.Mock).mockImplementation(async () => new Response("v=0\r\nanswer\r\n", { status: 201, headers: { Location: "/v1/realtime/calls/rtc_1" } }));
    await startLiveCall(who, id, "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\n");
    const session = JSON.parse((lastProviderBody()[1].body as FormData).get("session") as string);
    expect(session.audio.output.voice).toBe("cedar");
    expect(session.instructions).toContain("You are Coach Sam");
  });

  test("the female voice, and the academy voices for students without their own coach", async () => {
    const custom = student("a");
    const academy = student("b");
    await saveVoiceCoach(await form({ name: "Coach Ana", voice: "female", consent: coachPictureConsentVersion }, await picture()), custom.owner, later);
    (global.fetch as jest.Mock).mockImplementation(async () => new Response("v=0\r\nanswer\r\n", { status: 201, headers: { Location: "/v1/realtime/calls/rtc_1" } }));

    await startLiveCall(custom, (await openLesson(custom, "road-rage")).id, "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\n");
    expect(JSON.parse((lastProviderBody()[1].body as FormData).get("session") as string).audio.output.voice).toBe("marin");

    await startLiveCall(academy, (await openLesson(academy, "road-rage")).id, "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\n");
    expect(JSON.parse((lastProviderBody()[1].body as FormData).get("session") as string).audio.output.voice).toBe("verse");
    expect((await coachFor(academy.owner)).custom).toBe(false);
  });
});
