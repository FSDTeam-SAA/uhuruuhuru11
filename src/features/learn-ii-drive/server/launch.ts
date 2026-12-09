import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { envValue } from "./config";

/**
 * Signed launch links let the learning platform open the lesson for an already-authenticated
 * student without a second account. Format: `v1.<base64url JSON claims>.<base64url HMAC-SHA256>`.
 *
 * PENDING CONFIRMATION: the exact LearnWorlds launch mechanism (SSO, LTI, or a custom link built by
 * the academy) has not been agreed. This adapter is the integration point; replace the verifier
 * once the mechanism is confirmed. The shared secret stays server-side.
 */
const maxLifetimeSeconds = 300;
const clockSkewSeconds = 30;

const claimsSchema = z.object({
  sub: z.string().min(1).max(128).regex(/^[\w@.\-:]+$/),
  email: z.email().max(254),
  name: z.string().trim().min(1).max(100),
  course: z.string().max(128).optional(),
  iat: z.number().int(),
  exp: z.number().int(),
  jti: z.string().min(16).max(128).regex(/^[\w-]+$/),
}).strict();

export type LaunchClaims = z.infer<typeof claimsSchema>;

export function launchSecret() {
  const secret = envValue("LEARNWORLDS_LAUNCH_SECRET");
  return secret && secret.length >= 32 ? secret : undefined;
}

export function launchEnabled() {
  return Boolean(launchSecret());
}

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(`v1.${payload}`).digest();
}

/** Used by tests and by the academy's own tooling to create links; never exposed to browsers. */
export function createLaunchToken(claims: LaunchClaims, secret: string) {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `v1.${payload}.${sign(payload, secret).toString("base64url")}`;
}

export type LaunchResult = { ok: true; claims: LaunchClaims } | { ok: false; reason: "disabled" | "malformed" | "signature" | "expired" | "course" };

export function verifyLaunchToken(token: string, nowSeconds = Math.floor(Date.now() / 1000)): LaunchResult {
  const secret = launchSecret();
  if (!secret) return { ok: false, reason: "disabled" };
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1" || token.length > 4096) return { ok: false, reason: "malformed" };
  const [, payload, signature] = parts;
  const expected = sign(payload, secret);
  const supplied = Buffer.from(signature, "base64url");
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return { ok: false, reason: "signature" };
  let claims: LaunchClaims;
  try {
    claims = claimsSchema.parse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (claims.exp - claims.iat > maxLifetimeSeconds || claims.iat > nowSeconds + clockSkewSeconds || claims.exp < nowSeconds) {
    return { ok: false, reason: "expired" };
  }
  const course = envValue("LEARNWORLDS_COURSE_ID");
  if (course && claims.course !== course) return { ok: false, reason: "course" };
  return { ok: true, claims };
}
