import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/**
 * Codes for named accounts. `review_…` is for temporary reviewers; `DRIVE-XXXX-XXXX-XXXX` is short enough
 * for a driver to type on a phone (60 random bits), so dashes, spaces and letter case don't matter.
 */
const reviewCode = /^review_[a-f0-9]{48}$/;
const driverCode = /^DRIVE[0-9A-Z]{12}$/;

/** The exact text whose hash is stored, or null when this is not a named-account code at all. */
export function accountCode(value: string) {
  if (reviewCode.test(value)) return value;
  const compact = value.toUpperCase().replace(/[\s-]/g, "");
  return driverCode.test(compact) ? compact : null;
}

const accountsSchema = z.array(z.object({
  email: z.string().email().transform((email) => email.toLowerCase()),
  name: z.string().trim().min(1).max(100),
  codeSha256: z.string().regex(/^[a-f0-9]{64}$/i),
  expiresAt: z.iso.datetime(),
})).max(30);

function accounts() {
  if (!process.env.DRIVE_REVIEW_ACCOUNTS || !process.env.NEXTAUTH_SECRET) return [];
  try {
    return accountsSchema.parse(JSON.parse(process.env.DRIVE_REVIEW_ACCOUNTS));
  } catch {
    return [];
  }
}

export function reviewAccessConfigured() {
  return accounts().some((account) => Date.parse(account.expiresAt) > Date.now());
}

export function reviewIdentity(email: string) {
  const account = accounts().find((entry) => entry.email === email.toLowerCase());
  return account && Date.parse(account.expiresAt) > Date.now() ? account : null;
}

export function validateReviewCredentials(email: string, code: string) {
  const account = reviewIdentity(email);
  const exact = accountCode(code);
  if (!account || !exact) return null;
  const supplied = createHash("sha256").update(exact).digest();
  return timingSafeEqual(supplied, Buffer.from(account.codeSha256, "hex")) ? account : null;
}
