/** @jest-environment node */
import { PGlite } from "@electric-sql/pglite";
import sharp from "sharp";
import type { DriveStudent } from "@/features/learn-ii-drive/server/access";
import { prepareImage } from "@/features/learn-ii-drive/server/images";
import { liveCallPhoto, startLiveCall } from "@/features/learn-ii-drive/server/live-call";
import { coachTurn, openLesson, readLesson } from "@/features/learn-ii-drive/server/orchestrator";
import { useTestDatabase } from "@/features/learn-ii-drive/server/store";

let database: PGlite;

function student(id: string): DriveStudent {
  return { id, name: "Test Learner", email: `${id}@example.test`, image: "", role: "USER", owner: `backend:${id}` };
}

/** A 40×20 test picture in the given format; `alpha` leaves it fully transparent. */
async function picture(format: "jpeg" | "png" | "webp" | "gif" | "tiff" | "avif", alpha = false) {
  const base = sharp({ create: { width: 40, height: 20, channels: alpha ? 4 : 3, background: alpha ? { r: 0, g: 0, b: 0, alpha: 0 } : { r: 200, g: 30, b: 30 } } });
  return new Blob([new Uint8Array(await base.toFormat(format).toBuffer())]);
}

async function decoded(dataUrl: string) {
  const buffer = Buffer.from(dataUrl.replace(/^data:image\/jpeg;base64,/, ""), "base64");
  return { meta: await sharp(buffer).metadata(), pixel: (await sharp(buffer).raw().toBuffer()).subarray(0, 3) };
}

beforeEach(async () => {
  database = await PGlite.create();
  useTestDatabase(async (text, params = []) => (await database.query<Record<string, unknown>>(text, params)).rows);
  jest.replaceProperty(process, "env", { ...process.env, DATABASE_URL: "", NEXTAUTH_SECRET: "test-only", OPENAI_API_KEY: "sk-test-not-real" });
  jest.spyOn(global, "fetch");
});

afterEach(async () => {
  useTestDatabase(undefined);
  await database.close();
  jest.restoreAllMocks();
});

describe("shared photo formats", () => {
  test.each(["jpeg", "png", "webp", "gif", "tiff", "avif"] as const)("%s is converted to a JPEG", async (format) => {
    const { meta } = await decoded(await prepareImage(await picture(format)));
    expect(meta).toMatchObject({ format: "jpeg", width: 40, height: 20 });
  });

  test("the file's bytes decide the format, not a missing or wrong type", async () => {
    const png = await picture("png");
    const untyped = new File([png], "IMG_0001", { type: "" });
    await expect(prepareImage(untyped)).resolves.toMatch(/^data:image\/jpeg;base64,/);
  });

  test("transparent areas become white, not black", async () => {
    const { pixel } = await decoded(await prepareImage(await picture("png", true)));
    expect(Array.from(pixel).every((value) => value > 245)).toBe(true);
  });

  test("camera rotation is applied and large photos are downsized", async () => {
    const rotated = await sharp({ create: { width: 3000, height: 1000, channels: 3, background: "#888" } })
      .jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const { meta } = await decoded(await prepareImage(new Blob([new Uint8Array(rotated)])));
    expect(meta).toMatchObject({ width: 341, height: 1024 });
    expect(meta.orientation).toBeUndefined();
  });

  test("documents, unknown files and empty or oversized uploads are refused with a student-facing message", async () => {
    const svg = new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>']);
    const heicHeader = new Blob([new Uint8Array([0, 0, 0, 24, ...Buffer.from("ftypheic"), 0, 0, 0, 0, ...Buffer.from("mif1heic"), ...new Array(200).fill(7)])]);
    for (const file of [svg, heicHeader, new Blob([new Uint8Array(500).fill(3)]), new Blob(["x"]), new Blob([new Uint8Array(5 * 1024 * 1024)])]) {
      await expect(prepareImage(file)).rejects.toMatchObject({ status: 400, code: "invalid-image" });
    }
  });
});

describe("talking about a photo", () => {
  test("a follow-up about a photo shared earlier shows it to the coach again without marking a new photo", async () => {
    const who = student("a");
    const { id } = await openLesson(who, "road-rage");
    (global.fetch as jest.Mock).mockImplementation(async () => Response.json({ choices: [{ message: { content: "I can see the car behind you." } }] }));
    const image = await prepareImage(await picture("jpeg"));
    await coachTurn(who, id, "What is happening here?", "text", { url: image, earlier: false });
    await coachTurn(who, id, "Is the car on the left too close?", "voice", { url: image, earlier: true });

    const { messages } = await readLesson(who, id);
    expect(messages.filter((message) => message.role === "student").map((message) => message.text))
      .toEqual(["[Photo] What is happening here?", "Is the car on the left too close?"]);
    // The follow-up shows the photo on the message it was shared with, where the model reads it reliably.
    const body = JSON.parse((global.fetch as jest.Mock).mock.calls[1][1].body as string) as { messages: Array<{ role: string; content: unknown }> };
    const withImage = body.messages.filter((message) => JSON.stringify(message.content).includes('"image_url"'));
    expect(withImage).toHaveLength(1);
    expect(JSON.stringify(withImage[0].content)).toContain("[Photo] What is happening here?");
    expect(JSON.stringify(withImage[0].content)).toContain('"detail":"auto"');
    expect(body.messages.at(-1)).toEqual({ role: "user", content: "Is the car on the left too close?" });
  });

  test("a photo shared during a live call needs that student's open call and is returned cleaned, not stored", async () => {
    const who = student("a");
    const other = student("b");
    const { id } = await openLesson(who, "road-rage");
    (global.fetch as jest.Mock).mockImplementation(async () => new Response("v=0\r\nanswer\r\n", { status: 201, headers: { Location: "/v1/realtime/calls/rtc_test1" } }));
    const call = await startLiveCall(who, id, "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\n");
    const photo = await picture("webp");

    await expect(liveCallPhoto(who, id, call.lease, photo)).resolves.toMatchObject({ image: expect.stringMatching(/^data:image\/jpeg;base64,/) });
    await expect(liveCallPhoto(other, id, call.lease, photo)).rejects.toMatchObject({ code: "live-call-ended" });
    expect((await readLesson(who, id)).messages).toEqual([]);
  });
});
