/** @jest-environment node */
import { createHash, createHmac } from "node:crypto";
import { validateReviewCredentials } from "@/features/auth/review";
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
