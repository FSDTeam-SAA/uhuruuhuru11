import { driveIdentity, sameOrigin, studentAccess, type DriveStudent } from "./access";
import { driveStoreConfigured, newTimings, timingStore, type Timings } from "./store";

export class DriveError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

/** `Server-Timing` lets DevTools show where a slow action spent its time (round trips, not just milliseconds). */
export function serverTiming(timings: Timings) {
  const part = (name: string, entry: Timings["db"], unit: string) =>
    entry.count ? [`${name};dur=${entry.ms.toFixed(0)};desc="${entry.count} ${unit}${entry.count === 1 ? "" : "s"}"`] : [];
  return [...part("db", timings.db, "round trip"), ...part("ai", timings.ai, "AI call"), ...part("tts", timings.tts, "speech call")].join(", ");
}

function withTiming(response: Response, timings: Timings) {
  const value = serverTiming(timings);
  if (value && !response.headers.has("Server-Timing")) response.headers.set("Server-Timing", value);
  return response;
}

export function driveJson(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Every lesson API call re-validates identity and course access, so a resumed session can never
 * bypass access checks. Mutations must come from this origin.
 */
export async function driveRequest(
  request: Request,
  options: { enrollment?: boolean },
  handler: (student: DriveStudent) => Promise<Response>,
) {
  const timings = newTimings();
  return await timingStore.run(timings, async () => withTiming(await guarded(request, options, handler), timings));
}

async function guarded(
  request: Request,
  options: { enrollment?: boolean },
  handler: (student: DriveStudent) => Promise<Response>,
) {
  try {
    if (request.method !== "GET" && !sameOrigin(request)) throw new DriveError(403, "Request origin was rejected.");
    const student = await driveIdentity();
    if (!student) throw new DriveError(401, "Your session has expired. Open the lesson again from your course.", "session-expired");
    if (!driveStoreConfigured()) throw new DriveError(503, "Lesson storage is currently unavailable.");
    if (options.enrollment) {
      const access = await studentAccess(student);
      if (access === "unavailable") throw new DriveError(503, "Your course access could not be verified. Try again in a moment.", "access-unavailable");
      if (access === "not-enrolled") throw new DriveError(403, "An active course enrollment is required for this lesson.", "not-enrolled");
    }
    return await handler(student);
  } catch (error) {
    if (error instanceof DriveError) return driveJson({ error: error.message, code: error.code }, error.status);
    // Name and code only: the message of a database or provider error can quote a student's words.
    console.error("Lesson request failed", { path: new URL(request.url).pathname, method: request.method, name: error instanceof Error ? error.name : "unknown", code: error instanceof Error && "code" in error ? error.code : undefined });
    return driveJson({ error: "This action is temporarily unavailable. Try again in a moment." }, 503);
  }
}

/**
 * Answers a request with newline-delimited JSON events: `{type:"delta",text}` while the AI writes, then
 * `{type:"done",result}` (or `{type:"error",…}` if it breaks mid-way). An error before the first word is an
 * ordinary error response with its real status, so a refused request never looks like a started one.
 */
export async function driveStream(run: (onDelta: (text: string) => void) => Promise<unknown>) {
  const encoder = new TextEncoder();
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => { controller = c; } });
  const send = (event: object) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
  let streaming = false;
  let release!: () => void;
  let refuse!: (error: unknown) => void;
  const ready = new Promise<void>((resolve, reject) => { release = resolve; refuse = reject; });
  run((text) => {
    streaming = true;
    send({ type: "delta", text });
    release();
  }).then((result) => {
    send({ type: "done", result });
    controller.close();
    release();
  }, (error) => {
    if (!streaming) {
      controller.close();
      refuse(error);
      return;
    }
    const known = error instanceof DriveError;
    send({ type: "error", status: known ? error.status : 503, error: known ? error.message : "This action is temporarily unavailable. Try again in a moment.", code: known ? error.code : undefined });
    controller.close();
  });
  await ready;
  return new Response(body, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
}

export const wantsStream = (request: Request) => (request.headers.get("accept") ?? "").includes("application/x-ndjson");
