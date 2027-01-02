/**
 * Makes pilot logins. Reads a CSV with one "name,email" per line and writes, to a private folder:
 *   driver-logins.csv    name, email and access code, to send to each driver
 *   drive-accounts.json  the value for DRIVE_REVIEW_ACCOUNTS (holds only hashes of the codes)
 *
 *   node scripts/driver-accounts.mjs drivers.csv [--days 90] [--existing drive-accounts.json] [--admin]
 *   node scripts/driver-accounts.mjs --reset someone@example.com --existing drive-accounts.json [--days 90]
 *
 * --existing keeps the accounts already in that file, so adding a driver never changes anyone's code.
 * --admin    makes the people in the CSV admins, who can open the Results page. Someone who already has a
 *            login keeps their code. To end an admin's access, set a past expiresAt instead of deleting them.
 * --reset    gives one existing person a new code and a new end date; their progress and coach stay.
 */
import { createHash, randomInt } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

// No I, L, O or U: they are easy to misread.
const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
/** The limit the app accepts (src/features/auth/review.ts). */
const maxAccounts = 30;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { days: { type: "string", default: "90" }, existing: { type: "string" }, admin: { type: "boolean", default: false }, reset: { type: "string" } },
});
function stop(message) {
  console.error(message);
  process.exit(1);
}
const days = Number(values.days);
const reset = values.reset?.trim().toLowerCase();
if (reset ? positionals.length || !values.existing || values.admin : positionals.length !== 1) {
  stop("Usage: node scripts/driver-accounts.mjs drivers.csv [--days 90] [--existing drive-accounts.json] [--admin]\n   or: node scripts/driver-accounts.mjs --reset someone@example.com --existing drive-accounts.json [--days 90]");
}
if (!Number.isInteger(days) || days < 1) stop("--days must be a whole number of days.");

const accounts = values.existing ? JSON.parse(readFileSync(values.existing, "utf8")) : [];
const known = new Set(accounts.map((account) => account.email.toLowerCase()));
const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
const logins = [];
function newCode(name, email) {
  const groups = Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join(""));
  logins.push(`"${name.replaceAll('"', '""')}",${email},DRIVE-${groups.join("-")}`);
  return createHash("sha256").update(`DRIVE${groups.join("")}`).digest("hex");
}
if (reset) {
  const account = accounts.find((entry) => entry.email.toLowerCase() === reset);
  if (!account) stop("That email has no login in the existing file.");
  account.codeSha256 = newCode(account.name, reset);
  account.expiresAt = expiresAt;
}
for (const [index, line] of (reset ? "" : readFileSync(positionals[0], "utf8")).split(/\r?\n/).entries()) {
  if (!line.trim() || (index === 0 && /^\s*name\s*,\s*email\s*$/i.test(line))) continue;
  const comma = line.lastIndexOf(",");
  const name = line.slice(0, comma).trim().replace(/^"|"$/g, "");
  const email = line.slice(comma + 1).trim().toLowerCase();
  if (comma < 1 || !name || name.length > 100 || !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email)) stop(`Line ${index + 1} is not "name,email".`);
  if (known.has(email)) {
    if (values.admin) {
      accounts.find((account) => account.email.toLowerCase() === email).role = "ADMIN";
      console.log(`Line ${index + 1}: this person is now an admin; their code stays the same.`);
      continue;
    }
    console.log(`Line ${index + 1}: this email already has a login; skipped.`);
    continue;
  }
  known.add(email);
  accounts.push({ name, email, codeSha256: newCode(name, email), expiresAt, ...(values.admin ? { role: "ADMIN" } : {}) });
}
if (accounts.length > maxAccounts) stop(`The app accepts up to ${maxAccounts} accounts; this would make ${accounts.length}.`);

const folder = mkdtempSync(join(tmpdir(), "learn-ii-drive-logins-"));
const save = (name, content) => {
  const file = join(folder, name);
  writeFileSync(file, content, { mode: 0o600, flag: "wx" });
  return file;
};
console.log(`${logins.length} new login(s), ${accounts.length} in total, new ones valid until ${expiresAt.slice(0, 10)}.`);
console.log(`Access codes: ${save("driver-logins.csv", `name,email,access code\n${logins.join("\n")}\n`)}`);
console.log(`Value for DRIVE_REVIEW_ACCOUNTS: ${save("drive-accounts.json", JSON.stringify(accounts))}`);
console.log("The codes cannot be recovered later: keep them somewhere private, then delete that folder.");
