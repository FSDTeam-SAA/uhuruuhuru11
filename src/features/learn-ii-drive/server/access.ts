import { getServerSession } from "next-auth";
import { cookies } from "next/headers";
import { cache } from "react";
import { authOptions } from "@/features/auth/options";
import { reviewIdentity } from "@/features/auth/review";
import { guestCookie, guestIdPattern, loginDisabled } from "./config";
import { checkEnrollment, type Enrollment } from "./learnworlds";

export type DriveStudent = {
  id: string; name: string; email: string; image: string; role: string; owner: string;
  review?: boolean; launch?: boolean; guest?: boolean;
};

export const driveIdentity = cache(async (): Promise<DriveStudent | null> => {
  if (loginDisabled()) {
    const id = (await cookies()).get(guestCookie)?.value;
    if (!id || !guestIdPattern.test(id)) return null;
    return { id, name: "Guest learner", email: `guest-${id}@guest.invalid`, image: "", role: "USER", owner: `guest:${id}`, guest: true };
  }
  if (!process.env.NEXTAUTH_SECRET) return null;
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !session.user.email || session.error) return null;
  if (session.user.review && !reviewIdentity(session.user.email)) return null;
  const kind = session.user.review ? "review" : session.user.launch ? "launch" : "backend";
  return { ...session.user, owner: `${kind}:${session.user.id}` };
});

/** The academy's admin: sees every driver's results. Course launches and guests never are. */
export function isAdmin(student: Pick<DriveStudent, "role" | "launch" | "guest">) {
  return !student.guest && !student.launch && student.role.toUpperCase() === "ADMIN";
}

/** The first name only, for the coach to use in conversation; null for guests and anything that is not a plain name. */
export function firstName(student: Pick<DriveStudent, "name" | "guest">) {
  if (student.guest) return null;
  const word = student.name.trim().split(/\s+/)[0] ?? "";
  return /^\p{L}[\p{L}'’-]{1,23}$/u.test(word) ? word : null;
}

// Successful enrollment checks are reused briefly so every coach turn does not call LearnWorlds.
// Negative or unavailable results are never cached, so a newly enrolled student is not blocked.
const enrollmentTtlMs = 5 * 60_000;
const enrolledUntil = new Map<string, number>();

export async function studentAccess(student: DriveStudent): Promise<Enrollment | "review"> {
  if (student.review) return "review";
  if (student.guest) return "enrolled";
  // A launch session was opened from a verified, course-bound signed launch link.
  if (student.launch) return "enrolled";
  const key = student.email.toLowerCase();
  if ((enrolledUntil.get(key) ?? 0) > Date.now()) return "enrolled";
  const result = await checkEnrollment(student.email);
  if (result === "enrolled") enrolledUntil.set(key, Date.now() + enrollmentTtlMs);
  else enrolledUntil.delete(key);
  return result;
}

export const learningAccess = cache(async () => {
  const student = await driveIdentity();
  if (!student) return { student, access: "signed-out" } as const;
  return { student, access: await studentAccess(student) };
});

/**
 * For GET requests the browser itself makes (an audio element): refuses a request another site triggered.
 * Browsers always send Sec-Fetch-Site; the session cookie is SameSite=Lax, so older browsers send no login anyway.
 */
export function sameSiteFetch(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  return site === null || site === "same-origin" || site === "none";
}

/**
 * CSRF guard: a state-changing request must come from this app's own origin. The origin is the
 * request's own host (so any deployment URL works without extra configuration) or NEXTAUTH_URL.
 */
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    const protocol = request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? new URL(request.url).protocol.replace(":", "");
    const allowed = new Set<string>();
    if (host) allowed.add(`${protocol}://${host.split(",")[0].trim()}`);
    if (process.env.NEXTAUTH_URL) allowed.add(new URL(process.env.NEXTAUTH_URL).origin);
    return allowed.has(origin);
  } catch {
    return false;
  }
}

export async function readBody(request: Request, limit: number) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("A request body is required.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel().catch(() => undefined);
        throw new Error("The request is too large.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}

export async function readJson(request: Request, limit = 4096): Promise<unknown> {
  return JSON.parse((await readBody(request, limit)).toString("utf8"));
}
