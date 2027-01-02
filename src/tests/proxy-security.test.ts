/** @jest-environment node */
import { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { proxy } from "@/proxy";

jest.mock("next-auth/jwt", () => ({ getToken: jest.fn() }));
const token = {
  id: "user-1",
  name: "User",
  email: "user@example.com",
  image: "",
  role: "USER",
  accessToken: "access-token",
  refreshToken: "refresh-token",
  accessTokenExpires: Date.now() + 3600000,
};
const mockedGetToken = jest.mocked(getToken);
afterEach(() => jest.resetAllMocks());

test("production pages have unique nonces and forbid injected inline scripts", async () => {
  const first = await proxy(new NextRequest("https://app.example.com/"));
  const second = await proxy(new NextRequest("https://app.example.com/"));
  const csp = first.headers.get("Content-Security-Policy");
  expect(csp).toContain("'nonce-");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).not.toBe(second.headers.get("Content-Security-Policy"));
  expect(mockedGetToken).not.toHaveBeenCalled();
});

test("guests cannot access dashboard pages", async () => {
  mockedGetToken.mockResolvedValue(null);
  const response = await proxy(
    new NextRequest("https://app.example.com/dashboard"),
  );
  expect(response.status).toBe(307);
  expect(response.headers.get("location")).toBe(
    "https://app.example.com/login?callbackUrl=%2Fdashboard",
  );
});

test("a failed session refresh cannot authorize dashboard access", async () => {
  mockedGetToken.mockResolvedValue({
    ...token,
    role: "ADMIN",
    error: "RefreshAccessTokenError",
  });
  const response = await proxy(
    new NextRequest("https://app.example.com/dashboard/settings"),
  );
  expect(response.headers.get("location")).toContain("/login?");
});

test("regular users cannot access dashboard pages", async () => {
  mockedGetToken.mockResolvedValue({ ...token, role: "USER" });
  const response = await proxy(
    new NextRequest("https://app.example.com/dashboard/settings"),
  );
  expect(response.headers.get("location")).toBe("https://app.example.com/");
});

test("admins retain dashboard access", async () => {
  mockedGetToken.mockResolvedValue({ ...token, role: "ADMIN" });
  const response = await proxy(
    new NextRequest("https://app.example.com/dashboard/settings"),
  );
  expect(response.headers.get("x-middleware-next")).toBe("1");
});

test("only lesson pages may request the microphone, and only when voice is configured", async () => {
  jest.replaceProperty(process, "env", { ...process.env, NODE_ENV: "production", OPENAI_API_KEY: "sk-test", DRIVE_VOICE_ENABLED: "true" });
  try {
    const lesson = await proxy(new NextRequest("https://app.example.com/learn/road-rage"));
    const coach = await proxy(new NextRequest("https://app.example.com/learn/coach"));
    expect(coach.headers.get("Permissions-Policy")).toBe("camera=(), microphone=(self), geolocation=()");
    const hub = await proxy(new NextRequest("https://app.example.com/learn"));
    expect(lesson.headers.get("Permissions-Policy")).toBe("camera=(), microphone=(self), geolocation=()");
    expect(lesson.headers.get("Content-Security-Policy")).toContain("media-src 'self' blob:");
    expect(hub.headers.get("Permissions-Policy")).toContain("microphone=()");
    process.env.OPENAI_API_KEY = "__REPLACE_WITH_OPENAI_API_KEY__";
    const placeholder = await proxy(new NextRequest("https://app.example.com/learn/road-rage"));
    expect(placeholder.headers.get("Permissions-Policy")).toContain("microphone=()");
  } finally {
    jest.restoreAllMocks();
  }
});

test("the avatar service is reachable only from lesson pages, and only when it is configured", async () => {
  jest.replaceProperty(process, "env", { ...process.env, NODE_ENV: "production", OPENAI_API_KEY: "sk-test", DRIVE_VOICE_ENABLED: "true", ANAM_API_KEY: "test-anam" });
  try {
    const policy = async (path: string) => (await proxy(new NextRequest(`https://app.example.com${path}`))).headers.get("Content-Security-Policy")!;
    const lesson = await policy("/learn/road-rage");
    for (const host of ["https://api.anam.ai", "https://connect.anam.ai", "wss://connect.anam.ai"]) expect(lesson).toContain(host);
    expect(lesson).not.toContain("test-anam");
    expect(await policy("/learn")).not.toContain("anam.ai");
    process.env.ANAM_API_KEY = "";
    expect(await policy("/learn/road-rage")).not.toContain("anam.ai");
  } finally {
    jest.restoreAllMocks();
  }
});

test("pages with the animated coach let Safari load its audio worklet; every other page stays strict", async () => {
  jest.replaceProperty(process, "env", { ...process.env, NODE_ENV: "production", OPENAI_API_KEY: "sk-test", DRIVE_VOICE_ENABLED: "true", ANAM_API_KEY: "test-anam" });
  try {
    const policy = async (path: string) => (await proxy(new NextRequest(`https://app.example.com${path}`))).headers.get("Content-Security-Policy")!;
    const lesson = await policy("/learn/road-rage");
    expect(lesson).not.toContain("strict-dynamic");
    expect(lesson).toMatch(/script-src 'self' 'nonce-[^']+';/);
    expect(lesson).toContain("worker-src 'self' blob:");
    for (const path of ["/", "/learn", "/login"]) expect(await policy(path)).toContain("'strict-dynamic'");
    expect(await policy("/login")).not.toContain("worker-src");
  } finally {
    jest.restoreAllMocks();
  }
});

test("the live site never hands out guest access, whatever the setting says", async () => {
  jest.replaceProperty(process, "env", { ...process.env, DRIVE_LOGIN_DISABLED: "true", VERCEL_ENV: "preview" });
  try {
    expect((await proxy(new NextRequest("https://app.example.com/learn"))).headers.get("set-cookie")).toContain("drive_guest=");
    process.env.VERCEL_ENV = "production";
    expect((await proxy(new NextRequest("https://app.example.com/learn"))).headers.get("set-cookie")).toBeNull();
  } finally {
    jest.restoreAllMocks();
  }
});
