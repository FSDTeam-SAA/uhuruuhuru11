import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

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
  if (!account || !/^review_[a-f0-9]{48}$/.test(code)) return null;
  const supplied = createHash("sha256").update(code).digest();
  return timingSafeEqual(supplied, Buffer.from(account.codeSha256, "hex")) ? account : null;
}
