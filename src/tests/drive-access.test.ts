/** @jest-environment node */
import { execFileSync } from "node:child_process";
import { createHash, createHmac } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { accountCode, validateReviewCredentials } from "@/features/auth/review";
import { academyLinks, checkEnrollment, syncCompletion } from "@/features/learn-ii-drive/server/learnworlds";

const school = "https://school.example";
const studentEmail = "student@example.test";
const reviewCode = `review_${"a".repeat(48)}`;

beforeEach(() => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    NEXTAUTH_SECRET: "test-only",
    LEARNWORLDS_SCHOOL_URL: school,
    LEARNWORLDS_CLIENT_ID: "test-client",
    LEARNWORLDS_ACCESS_TOKEN: "test-token",
    LEARNWORLDS_COURSE_ID: "road-rage",
  });
  jest.spyOn(global, "fetch");
});

afterEach(() => jest.restoreAllMocks());

function setReviewAccount(expiresAt: string) {
  process.env.DRIVE_REVIEW_ACCOUNTS = JSON.stringify([{
    name: "Test learner",
    email: studentEmail,
    codeSha256: createHash("sha256").update(reviewCode).digest("hex"),
    expiresAt,
  }]);
}

function schoolUser(overrides: Record<string, unknown> = {}) {
  return Response.json({ id: "student-1", email: studentEmail, is_suspended: false, ...overrides });
}

test("review credentials are bound to an email, a hash, and a future expiry", () => {
  setReviewAccount(new Date(Date.now() + 60_000).toISOString());
  expect(validateReviewCredentials(studentEmail.toUpperCase(), reviewCode)?.name).toBe("Test learner");
  expect(validateReviewCredentials("other@example.test", reviewCode)).toBeNull();
  expect(validateReviewCredentials(studentEmail, `review_${"b".repeat(48)}`)).toBeNull();
  setReviewAccount(new Date(Date.now() - 60_000).toISOString());
  expect(validateReviewCredentials(studentEmail, reviewCode)).toBeNull();
});

test("a driver's short code works however it is typed, and only for that driver", () => {
  process.env.DRIVE_REVIEW_ACCOUNTS = JSON.stringify([{
    name: "Test driver", email: studentEmail, expiresAt: new Date(Date.now() + 60_000).toISOString(),
    codeSha256: createHash("sha256").update("DRIVE7K2MX9QAR4TW").digest("hex"),
  }]);
  for (const typed of ["DRIVE-7K2M-X9QA-R4TW", "drive-7k2m-x9qa-r4tw", " drive 7k2m x9qa r4tw "]) {
    expect(validateReviewCredentials(studentEmail, typed)?.name).toBe("Test driver");
  }
  expect(validateReviewCredentials(studentEmail, "DRIVE-7K2M-X9QA-R4TX")).toBeNull();
  expect(validateReviewCredentials("other@example.test", "DRIVE-7K2M-X9QA-R4TW")).toBeNull();
  // Ordinary passwords are not mistaken for codes, so academy sign-in still gets them unchanged.
  expect(accountCode("driver-password-1")).toBeNull();
});

test("one bad entry is skipped and logged without naming anyone; the others still sign in", () => {
  const log = jest.spyOn(console, "error").mockImplementation(() => undefined);
  const good = { name: "Test driver", email: studentEmail, expiresAt: new Date(Date.now() + 60_000).toISOString(), codeSha256: createHash("sha256").update("DRIVE7K2MX9QAR4TW").digest("hex") };
  process.env.DRIVE_REVIEW_ACCOUNTS = JSON.stringify([{ ...good, email: "private-typo", role: "ADMIN" }, { ...good, email: "x@example.test", role: "OWNER" }, good]);
  expect(validateReviewCredentials(studentEmail, "DRIVE-7K2M-X9QA-R4TW")).toMatchObject({ name: "Test driver", role: "USER" });
  expect(validateReviewCredentials("x@example.test", "DRIVE-7K2M-X9QA-R4TW")).toBeNull();
  expect(log).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/private-typo|Test driver/);
});

test("the account script makes logins the app accepts and keeps existing ones", () => {
  const folder = mkdtempSync(join(tmpdir(), "drive-accounts-test-"));
  const made: string[] = [];
  const run = (csv: string, ...extra: string[]) => {
    writeFileSync(join(folder, "drivers.csv"), csv);
    const output = execFileSync(process.execPath, ["scripts/driver-accounts.mjs", join(folder, "drivers.csv"), ...extra], { encoding: "utf8" });
    const [logins, accounts] = ["Access codes: ", "Value for DRIVE_REVIEW_ACCOUNTS: "].map((label) => output.split(label)[1].split("\n")[0]);
    made.push(dirname(logins));
    return { output, logins: readFileSync(logins, "utf8"), accounts, mode: statSync(logins).mode & 0o777 };
  };
  try {
    const first = run(`name,email\n"Ann Lee",${studentEmail}\n`);
    const code = first.logins.match(/DRIVE-\S+/)![0];
    expect(first.mode).toBe(0o600);
    expect(first.output).not.toContain(code);
    process.env.DRIVE_REVIEW_ACCOUNTS = readFileSync(first.accounts, "utf8");
    expect(process.env.DRIVE_REVIEW_ACCOUNTS).not.toContain(code);
    expect(validateReviewCredentials(studentEmail, code)?.name).toBe("Ann Lee");

    const second = run(`Ann Lee,${studentEmail}\nBo Ray,bo@example.test\n`, "--existing", first.accounts);
    process.env.DRIVE_REVIEW_ACCOUNTS = readFileSync(second.accounts, "utf8");
    expect(validateReviewCredentials(studentEmail, code)?.name).toBe("Ann Lee");
    const boCode = second.logins.match(/DRIVE-\S+/)![0];
    expect(validateReviewCredentials("bo@example.test", boCode)).toMatchObject({ name: "Bo Ray", role: "USER" });

    const third = run("Admin Person,admin@example.test\n", "--existing", second.accounts, "--admin");
    process.env.DRIVE_REVIEW_ACCOUNTS = readFileSync(third.accounts, "utf8");
    expect(validateReviewCredentials("admin@example.test", third.logins.match(/DRIVE-\S+/)![0])?.role).toBe("ADMIN");
    expect(validateReviewCredentials(studentEmail, code)?.role).toBe("USER");

    const promoted = run("Bo Ray,bo@example.test\n", "--existing", third.accounts, "--admin");
    process.env.DRIVE_REVIEW_ACCOUNTS = readFileSync(promoted.accounts, "utf8");
    expect(validateReviewCredentials("bo@example.test", boCode)?.role).toBe("ADMIN");

    const output = execFileSync(process.execPath, ["scripts/driver-accounts.mjs", "--reset", "BO@example.test", "--existing", third.accounts], { encoding: "utf8" });
    const [logins, accounts] = ["Access codes: ", "Value for DRIVE_REVIEW_ACCOUNTS: "].map((label) => output.split(label)[1].split("\n")[0]);
    made.push(dirname(logins));
    process.env.DRIVE_REVIEW_ACCOUNTS = readFileSync(accounts, "utf8");
    expect(validateReviewCredentials("bo@example.test", boCode)).toBeNull();
    expect(validateReviewCredentials("bo@example.test", readFileSync(logins, "utf8").match(/DRIVE-\S+/)![0])?.name).toBe("Bo Ray");
    expect(validateReviewCredentials(studentEmail, code)?.name).toBe("Ann Lee");
  } finally {
    for (const path of [folder, ...made]) rmSync(path, { recursive: true, force: true });
  }
});

test("checkout and course destinations must belong to the configured HTTPS school", () => {
  process.env.LEARNWORLDS_CHECKOUT_URL = "https://unrelated.example/checkout";
  process.env.LEARNWORLDS_COURSE_URL = `${school}/course/road-rage`;
  expect(academyLinks()).toEqual({ school, course: `${school}/course/road-rage`, checkout: undefined });
});

test("checks the signed-in account's course enrollments and follows provider pagination", async () => {
  jest.mocked(fetch)
    .mockResolvedValueOnce(schoolUser())
    .mockResolvedValueOnce(Response.json({ data: [], meta: { page: 1, totalPages: 2 } }))
    .mockResolvedValueOnce(Response.json({
      data: [{ course: { id: "road-rage" }, expires: null }],
      meta: { page: 2, totalPages: 2 },
    }));
  expect(await checkEnrollment(studentEmail)).toBe("enrolled");
  expect(fetch).toHaveBeenNthCalledWith(1, `${school}/admin/api/v2/users/student%40example.test`, expect.objectContaining({ redirect: "error" }));
  expect(fetch).toHaveBeenNthCalledWith(3, `${school}/admin/api/v2/users/student-1/courses?page=2`, expect.anything());
});

test("a suspended or mismatched school identity cannot unlock practice", async () => {
  jest.mocked(fetch)
    .mockResolvedValueOnce(schoolUser({ is_suspended: true }))
    .mockResolvedValueOnce(schoolUser({ email: "other@example.test" }));
  expect(await checkEnrollment(studentEmail)).toBe("not-enrolled");
  expect(await checkEnrollment(studentEmail)).toBe("not-enrolled");
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("an expired enrollment and a malformed provider response fail closed", async () => {
  jest.mocked(fetch)
    .mockResolvedValueOnce(schoolUser())
    .mockResolvedValueOnce(Response.json({
      data: [{ course: { id: "road-rage" }, expires: 1 }],
      meta: { page: 1, totalPages: 1 },
    }))
    .mockResolvedValueOnce(schoolUser())
    .mockResolvedValueOnce(Response.json({ data: [{ course: { id: "road-rage" } }] }));
  expect(await checkEnrollment(studentEmail)).toBe("not-enrolled");
  expect(await checkEnrollment(studentEmail)).toBe("unavailable");
});

const completion = {
  sessionId: "0b7c3e43-6f2a-4c55-9f2e-2a3b0d0f1a11",
  scenarioId: "road-rage",
  student: { reference: "backend:1", email: studentEmail, name: "Test learner" },
  outcome: "safer" as const,
  completedAt: "2026-12-09T10:00:00.000Z",
};

test("completion sync reports not_configured instead of pretending to sync", async () => {
  delete process.env.LEARNWORLDS_COMPLETION_WEBHOOK_URL;
  expect(await syncCompletion(completion)).toBe("not_configured");
  process.env.LEARNWORLDS_COMPLETION_WEBHOOK_URL = "http://insecure.example/hook";
  process.env.LEARNWORLDS_COMPLETION_WEBHOOK_SECRET = "hook-secret";
  expect(await syncCompletion(completion)).toBe("not_configured");
  expect(fetch).not.toHaveBeenCalled();
});

test("completion sync signs the body, sends an idempotency key and reports failures", async () => {
  process.env.LEARNWORLDS_COMPLETION_WEBHOOK_URL = "https://hooks.example/complete";
  process.env.LEARNWORLDS_COMPLETION_WEBHOOK_SECRET = "hook-secret";
  jest.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 204 })).mockResolvedValueOnce(new Response(null, { status: 500 }));
  expect(await syncCompletion(completion)).toBe("synced");
  const init = jest.mocked(fetch).mock.calls[0]?.[1];
  const headers = new Headers(init?.headers);
  const expected = createHmac("sha256", "hook-secret").update(String(init?.body)).digest("hex");
  expect(headers.get("Idempotency-Key")).toBe(completion.sessionId);
  expect(headers.get("X-Learn-II-Drive-Signature")).toBe(`sha256=${expected}`);
  expect(await syncCompletion(completion)).toBe("failed");
});
