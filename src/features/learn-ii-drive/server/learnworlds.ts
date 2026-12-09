import { createHmac } from "node:crypto";
import { z } from "zod";

function secureUrl(value: string | undefined) {
  if (!value) return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url;
  } catch {
    return;
  }
}

export function academyLinks() {
  const school = secureUrl(process.env.LEARNWORLDS_SCHOOL_URL);
  const course = secureUrl(process.env.LEARNWORLDS_COURSE_URL);
  const checkout = secureUrl(process.env.LEARNWORLDS_CHECKOUT_URL);
  return {
    school: school?.origin,
    course: school && course?.origin === school.origin ? course.href : undefined,
    checkout: school && checkout?.origin === school.origin ? checkout.href : undefined,
  };
}

const userSchema = z.object({
  id: z.string().min(1), email: z.string().email(), is_suspended: z.boolean(),
});
const pageSchema = z.object({
  data: z.array(z.object({
    course: z.object({ id: z.string() }),
    expires: z.number().nullable(),
  })),
  meta: z.object({ page: z.number().int().positive(), totalPages: z.number().int().nonnegative() }),
});

export type Enrollment = "enrolled" | "not-enrolled" | "unavailable";
const lookupTimeout = 8_000;

export async function checkEnrollment(email: string): Promise<Enrollment> {
  const { school } = academyLinks();
  const client = process.env.LEARNWORLDS_CLIENT_ID;
  const token = process.env.LEARNWORLDS_ACCESS_TOKEN;
  const course = process.env.LEARNWORLDS_COURSE_ID;
  if (!school || !client || !token || !course) return "unavailable";

  const signal = AbortSignal.timeout(lookupTimeout);
  const options: RequestInit = {
    headers: { "Lw-Client": client, Authorization: `Bearer ${token}`, Accept: "application/json" },
    cache: "no-store", redirect: "error", signal,
  };
  const base = `${school}/admin/api/v2/users`;
  try {
    const response = await fetch(`${base}/${encodeURIComponent(email)}`, options);
    if (response.status === 404) return "not-enrolled";
    if (!response.ok) return "unavailable";
    const user = userSchema.parse(await response.json());
    if (user.is_suspended || user.email.toLowerCase() !== email.toLowerCase()) return "not-enrolled";
    for (let page = 1; page <= 10; page += 1) {
      const result = await fetch(`${base}/${encodeURIComponent(user.id)}/courses?page=${page}`, options);
      if (!result.ok) return "unavailable";
      const { data, meta } = pageSchema.parse(await result.json());
      if (data.some((row) => row.course.id === course && (row.expires === null || row.expires * 1000 > Date.now()))) {
        return "enrolled";
      }
      if (page >= meta.totalPages) return "not-enrolled";
      if (meta.page !== page) return "unavailable";
    }
  } catch {
    return "unavailable";
  }
  return "unavailable";
}

/**
 * Completion sync. PENDING CONFIRMATION: the supported LearnWorlds progress mechanism is not yet
 * agreed, so completion is delivered to a configurable HTTPS webhook (for example an academy
 * automation that marks the LearnWorlds unit complete). The body is signed with a shared secret
 * and carries an idempotency key so retries are safe on the receiving side.
 */
export type CompletionEvent = {
  sessionId: string;
  scenarioId: string;
  student: { reference: string; email: string; name: string };
  outcome: "safer" | "risky" | null;
  completedAt: string;
};

export async function syncCompletion(event: CompletionEvent): Promise<"synced" | "failed" | "not_configured"> {
  const url = secureUrl(process.env.LEARNWORLDS_COMPLETION_WEBHOOK_URL);
  const secret = process.env.LEARNWORLDS_COMPLETION_WEBHOOK_SECRET?.trim();
  if (!url || !secret || secret.startsWith("__REPLACE")) return "not_configured";
  const body = JSON.stringify({ type: "lesson.completed", courseId: process.env.LEARNWORLDS_COURSE_ID ?? null, ...event });
  const signature = createHmac("sha256", secret).update(body).digest("hex");
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": event.sessionId,
        "X-Learn-II-Drive-Signature": `sha256=${signature}`,
      },
      body, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(lookupTimeout),
    });
    return response.ok ? "synced" : "failed";
  } catch {
    return "failed";
  }
}
