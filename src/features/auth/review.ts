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

const accountSchema = z.object({
  email: z.string().email().transform((email) => email.toLowerCase()),
  name: z.string().trim().min(1).max(100),
  codeSha256: z.string().regex(/^[a-f0-9]{64}$/i),
  expiresAt: z.iso.datetime(),
  /** ADMIN opens the academy's results page; everyone else is a driver. */
  role: z.enum(["USER", "ADMIN"]).default("USER"),
});
export type NamedAccount = z.infer<typeof accountSchema>;

const maxAccounts = 30;
let parsed: { raw: string; accounts: NamedAccount[] } | undefined;

/** Entries are read one by one, so a mistake in one never locks out the others. Logs never name anyone. */
function parseAccounts(raw: string) {
  let entries: unknown;
  try {
    entries = JSON.parse(raw);
  } catch {
    entries = null;
  }
  if (!Array.isArray(entries)) {
    console.error("DRIVE_REVIEW_ACCOUNTS is not a JSON list, so nobody can sign in with an access code.");
    return [];
  }
  if (entries.length > maxAccounts) console.error(`DRIVE_REVIEW_ACCOUNTS has ${entries.length} entries; only the first ${maxAccounts} are used.`);
  return entries.slice(0, maxAccounts).flatMap((entry, index) => {
    const account = accountSchema.safeParse(entry);
    if (account.success) return [account.data];
    console.error(`DRIVE_REVIEW_ACCOUNTS entry ${index + 1} is not valid and was skipped.`, { fields: account.error.issues.map((issue) => issue.path.join(".")) });
    return [];
  });
}

/** Every named account, including expired ones. */
export function namedAccounts() {
  const raw = process.env.DRIVE_REVIEW_ACCOUNTS;
  if (!raw || !process.env.NEXTAUTH_SECRET) return [];
  if (parsed?.raw !== raw) parsed = { raw, accounts: parseAccounts(raw) };
  return parsed.accounts;
}

export function reviewAccessConfigured() {
  return namedAccounts().some((account) => Date.parse(account.expiresAt) > Date.now());
}

export function reviewIdentity(email: string) {
  const account = namedAccounts().find((entry) => entry.email === email.toLowerCase());
  return account && Date.parse(account.expiresAt) > Date.now() ? account : null;
}

export function validateReviewCredentials(email: string, code: string) {
  const account = reviewIdentity(email);
  const exact = accountCode(code);
  if (!account || !exact) return null;
  const supplied = createHash("sha256").update(exact).digest();
  return timingSafeEqual(supplied, Buffer.from(account.codeSha256, "hex")) ? account : null;
}
