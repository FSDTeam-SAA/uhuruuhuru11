/** @jest-environment node */
import { createHash } from "node:crypto";
import { validateReviewCredentials } from "@/features/auth/review";
import { academyLinks, checkEnrollment } from "@/features/learn-ii-drive/server/learnworlds";
import { connectLiveSession, issueLiveToken } from "@/features/learn-ii-drive/server/liveavatar";

const school = "https://school.example";
const studentEmail = "student@example.test";
const reviewCode = `review_${"a".repeat(48)}`;

beforeEach(() => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    NEXTAUTH_SECRET: "test-only",
    LIVEAVATAR_SANDBOX: "true",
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

test("the voice connector returns only the scoped browser credential and rejects unexpected transports", async () => {
  const sessionId = "362b089d-18d5-4ba1-9fc1-7066d531202b";
  const avatarId = "edda338f-aeb4-422d-94fd-e03fbca65144";
  process.env.LIVEAVATAR_API_KEY = "liveavatar-server-test-key";
  process.env.LIVEAVATAR_OPENAI_SECRET_ID = "de440069-cf20-4c89-aa14-200cd803c54a";
  process.env.LIVEAVATAR_ROAD_RAGE_CONTEXT_ID = "72381749-e529-47c5-bdc4-4ac26d5933ce";
  process.env.LIVEAVATAR_LIVEKIT_ORIGIN = "wss://practice.example";
  const room = {
    session_id: sessionId, livekit_url: "wss://practice.example",
    livekit_client_token: "browser-ticket", livekit_agent_token: "server-agent-ticket",
    max_session_duration: 180,
  };
  jest.mocked(fetch)
    .mockResolvedValueOnce(Response.json({ code: 100, data: { session_id: sessionId, session_token: "internal-ticket" } }))
    .mockResolvedValueOnce(Response.json({ code: 100, data: room }))
    .mockResolvedValueOnce(Response.json({ code: 100, data: { ...room, livekit_url: "wss://unexpected.example" } }));
  const ticket = await issueLiveToken(avatarId, "female");
  const request = jest.mocked(fetch).mock.calls[0]?.[1];
  expect(new Headers(request?.headers).get("X-API-KEY")).toBe("liveavatar-server-test-key");
  expect(JSON.parse(String(request?.body))).toMatchObject({
    avatar_id: avatarId, is_sandbox: true, max_session_duration: 180, mode: "LITE",
    openai_realtime_config: { voice: "shimmer", model: "gpt-realtime" },
  });
  expect(await connectLiveSession(ticket)).toEqual({ url: room.livekit_url, token: "browser-ticket", expiresAt: expect.any(Number) });
  expect(new Headers(jest.mocked(fetch).mock.calls[1]?.[1]?.headers).get("X-API-KEY")).toBeNull();
  await expect(connectLiveSession(ticket)).rejects.toThrow("Unexpected LiveAvatar session transport.");
});
