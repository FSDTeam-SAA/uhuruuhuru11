/** @jest-environment node */
import { PGlite } from "@electric-sql/pglite";
import sharp from "sharp";
import { coachConsentVersion } from "@/features/learn-ii-drive/avatar-contracts";
import { createCoach, prepareCoachPhoto, removeCoach } from "@/features/learn-ii-drive/server/avatar-coach";
import { beginLive, endLive } from "@/features/learn-ii-drive/server/live-session";
import { liveEnabled } from "@/features/learn-ii-drive/server/liveavatar";
import { useTestDatabase } from "@/features/learn-ii-drive/server/store";

const avatarId = "11111111-1111-4111-8111-111111111111";
const sessionId = "22222222-2222-4222-8222-222222222222";
const secretId = "33333333-3333-4333-8333-333333333333";
const owner = "backend:student-1";
let database: PGlite;

const photo = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#888888" } }).jpeg().toBuffer();

async function coachRequest(consent: string) {
  const form = new FormData();
  form.set("name", "Sam");
  form.set("voice", "female");
  form.set("consent", consent);
  form.set("photo", new Blob([new Uint8Array(await photo(1920, 2560))], { type: "image/jpeg" }), "coach.jpg");
  return new Request("https://app.example.com/api/drive/coach", { method: "POST", body: form });
}

function provider(path: string, method?: string) {
  const data = method === "DELETE" ? null
    : path.endsWith("/v1-alpha/avatars/image") ? { id: avatarId }
    : path.includes("/v1/avatars/") ? { id: avatarId, status: "ACTIVE", is_expired: false }
    : path.endsWith("/v1/sessions/token") ? { session_id: sessionId, session_token: "scoped" }
    : path.endsWith("/v1/sessions/start") ? { session_id: sessionId, livekit_url: "wss://live.example.com", livekit_client_token: "client", max_session_duration: 180 }
    : null;
  return Response.json({ code: 100, data });
}

beforeEach(async () => {
  database = await PGlite.create();
  useTestDatabase(async (text, params = []) => (await database.query<Record<string, unknown>>(text, params)).rows);
  jest.replaceProperty(process, "env", {
    ...process.env,
    LIVEAVATAR_API_KEY: "test-only",
    LIVEAVATAR_ENABLE_VOICE: "true",
    LIVEAVATAR_LIVEKIT_ORIGIN: "wss://live.example.com",
    LIVEAVATAR_OPENAI_SECRET_ID: secretId,
    LIVEAVATAR_ROAD_RAGE_CONTEXT_ID: secretId,
  });
  jest.spyOn(global, "fetch").mockImplementation(async (input, init) => provider(String(input), init?.method));
});

afterEach(async () => {
  useTestDatabase(undefined);
  await database.close();
  jest.restoreAllMocks();
});

test("a 4:3 phone photo is cropped to the frame the provider accepts", async () => {
  const portrait = await sharp(await prepareCoachPhoto(await photo(3024, 4032))).metadata();
  expect([portrait.width, portrait.height]).toEqual([1080, 1920]);
  const landscape = await sharp(await prepareCoachPhoto(await photo(4032, 3024))).metadata();
  expect([landscape.width, landscape.height]).toEqual([1920, 1080]);
  await expect(prepareCoachPhoto(await photo(800, 1000))).rejects.toThrow("too small");
});

test("nothing is sent to the provider without consent", async () => {
  await expect(createCoach(await coachRequest("no"), owner)).rejects.toThrow("authorize the photo");
  expect(fetch).not.toHaveBeenCalled();
});

test("create, talk, block a second session, then remove", async () => {
  await createCoach(await coachRequest(coachConsentVersion), owner);
  const connection = await beginLive(owner, "road-rage");
  await expect(beginLive(owner, "road-rage")).rejects.toThrow("already active");
  await expect(removeCoach(owner)).rejects.toThrow("End your live practice");
  await endLive(owner, connection.lease);
  await removeCoach(owner);
  await expect(beginLive(owner, "road-rage")).rejects.toThrow("Create your coach");
});

test("a lesson without its own context has no live coach", () => {
  expect(liveEnabled("road-rage")).toBe(true);
  expect(liveEnabled("freeway-merging")).toBe(false);
});
