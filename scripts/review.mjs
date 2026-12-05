import { randomBytes, createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";

const host = "localhost";
const port = 3418;
const origin = `http://${host}:${port}`;
const email = "review@learn-ii-drive.test";
const prefix = "learn-ii-drive-review-";
const reviewCode = `review_${randomBytes(24).toString("hex")}`;
const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
const next = join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
const environment = {
  ...process.env,
  NEXTAUTH_URL: origin,
  NEXTAUTH_SECRET: randomBytes(32).toString("hex"),
  NEXT_PUBLIC_API_URL: "",
  DRIVE_DB_PATH: join(process.cwd(), ".data", "local-review.sqlite"),
  DRIVE_REVIEW_ACCOUNTS: JSON.stringify([{
    name: "Local Reviewer",
    email,
    codeSha256: createHash("sha256").update(reviewCode).digest("hex"),
    expiresAt,
  }]),
  LIVEAVATAR_ENABLE_CREATION: "false",
  LIVEAVATAR_ENABLE_VOICE: "false",
  LEARNWORLDS_SCHOOL_URL: "",
};

const build = spawnSync(process.execPath, [next, "build", "--webpack"], {
  env: environment,
  stdio: "inherit",
});
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);

const server = spawn(process.execPath, [next, "start", "--hostname", host, "--port", String(port)], {
  env: environment,
  stdio: "inherit",
});
server.on("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
server.on("exit", (code) => {
  if (code) process.exitCode = code;
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => server.kill());
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 40 && server.exitCode === null; attempt += 1) {
    await setTimeout(250);
    try {
      const response = await fetch(`${origin}/login`, { signal: AbortSignal.timeout(1000) });
      if (response.ok && (await response.text()).includes("Password or review code")) {
        ready = true;
        break;
      }
    } catch {
      // A connection error is expected while the server starts.
    }
  }
  if (!ready || server.exitCode !== null) throw new Error(`Could not start the review server at ${origin}.`);

  const loginFile = join(mkdtempSync(join(tmpdir(), prefix)), "review-login.txt");
  writeFileSync(loginFile, [
    "LEARN II DRIVE local review",
    `Sign in at ${origin}/login`,
    `Email: ${email}`,
    `Review code: ${reviewCode}`,
    `Expires: ${expiresAt}`,
    "",
  ].join("\n"), { mode: 0o600, flag: "wx" });
  console.log(`Local review ready at ${origin}/login`);
  console.log(`Review sign-in details: ${loginFile}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  server.kill();
  process.exitCode = 1;
}
