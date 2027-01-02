/** @jest-environment node */
import { PGlite } from "@electric-sql/pglite";
import { isAdmin, type DriveStudent } from "@/features/learn-ii-drive/server/access";
import {
  coachTurn, completeLesson, decide, openLesson, openLessonWithCoach, practice, restartLesson, sendEvent, submitPlan,
} from "@/features/learn-ii-drive/server/orchestrator";
import { ResultsList } from "@/features/learn-ii-drive/results-list";
import { driverResults, learnerProgress } from "@/features/learn-ii-drive/server/progress";
import { newTimings, saveAutoVoice, timingStore, useTestDatabase } from "@/features/learn-ii-drive/server/store";

jest.mock("next-auth", () => ({ __esModule: true, default: jest.fn(), getServerSession: jest.fn() }));
jest.mock("next/navigation", () => ({
  redirect: (to: string) => { throw new Error(`redirect:${to}`); },
  usePathname: () => "/dashboard",
}));
jest.mock("@/features/auth/options", () => ({ authOptions: {} }));
import { getServerSession } from "next-auth";
import { renderToStaticMarkup } from "react-dom/server";
import ResultsPage from "@/app/dashboard/page";

let database: PGlite;
const day = 86_400_000;
const driver = (id: string): DriveStudent => ({ id: `${id}@example.test`, name: `Driver ${id}`, email: `${id}@example.test`, image: "", role: "USER", owner: `review:${id}@example.test`, review: true });
const account = (id: string, extra: object = {}) => ({ name: `Driver ${id}`, email: `${id}@example.test`, codeSha256: "a".repeat(64), expiresAt: new Date(Date.now() + day).toISOString(), ...extra });
const viewer = "review:academy@example.test";

beforeEach(async () => {
  database = await PGlite.create();
  useTestDatabase(async (text, params = []) => (await database.query<Record<string, unknown>>(text, params)).rows);
  jest.replaceProperty(process, "env", {
    ...process.env, DATABASE_URL: "", NEXTAUTH_SECRET: "test-only", OPENAI_API_KEY: "sk-test-not-real", DRIVE_COACH_ENABLED: "", DRIVE_LOGIN_DISABLED: "", LEARNWORLDS_COMPLETION_WEBHOOK_URL: "",
    DRIVE_REVIEW_ACCOUNTS: JSON.stringify([
      account("academy", { role: "ADMIN" }), account("none"), account("opened"), account("done"), account("expired", { expiresAt: new Date(Date.now() - day).toISOString() }),
    ]),
  });
  jest.spyOn(global, "fetch").mockImplementation(async () => Response.json({ choices: [{ message: { content: "Secret coach words." } }] }));
});

afterEach(async () => {
  useTestDatabase(undefined);
  await database.close();
  jest.restoreAllMocks();
});

async function decideIn(who: DriveStudent, choice: string) {
  const { id } = await openLesson(who, "road-rage");
  await sendEvent(who, id, "START_LESSON");
  await sendEvent(who, id, "REACHED_CHECKPOINT");
  await decide(who, id, choice);
  return id;
}

async function finish(who: DriveStudent, choice: string, tries: string[]) {
  const id = await decideIn(who, choice);
  await coachTurn(who, id, "Secret student words", "text");
  await sendEvent(who, id, "CONTINUE_TO_REPLAY");
  await sendEvent(who, id, "REPLAY_FINISHED");
  for (const attempt of tries) await practice(who, id, attempt);
  await sendEvent(who, id, "PRACTICE_FINISHED");
  await submitPlan(who, id, "Secret plan words");
  await completeLesson(who, id);
  return id;
}

async function trips<T>(action: () => Promise<T>) {
  const timings = newTimings();
  return { result: await timingStore.run(timings, action), db: timings.db.count };
}

test("every driver is listed with the right result, from one round trip", async () => {
  await openLesson(driver("opened"), "road-rage");
  // First ever choice: risky, in an attempt the driver then restarted.
  await restartLesson(driver("done"), await decideIn(driver("done"), "brake"));
  await finish(driver("done"), "give-space", ["pull-over", "keep-going"]);
  await decideIn(driver("expired"), "gesture");
  await decideIn(driver("removed"), "give-space");
  await decideIn(driver("academy"), "brake");
  await decideIn({ ...driver("g"), owner: "guest:1", guest: true }, "brake");

  const { result, db } = await trips(() => driverResults(viewer));
  expect(db).toBe(1);
  const by = Object.fromEntries(result.map((row) => [row.email.split("@")[0], row]));
  expect(Object.keys(by).sort()).toEqual(["done", "expired", "none", "opened", "removed"]);
  expect(by.none).toMatchObject({ status: "not-started", first: null, lastActivity: null, attempts: [], access: "active" });
  expect(by.opened).toMatchObject({ status: "not-started", attempts: [], lastActivity: expect.any(String) });
  expect(by.done).toMatchObject({
    status: "completed", first: { outcome: "risky" }, completedAt: expect.any(String),
    practice: { first: { outcome: "safer" }, tries: 0, challenge: { tries: 2, saferOnTry: 2 } },
    attempts: [{ number: 2, restarted: false }, { number: 1, restarted: true }],
  });
  // The row never claims practice was skipped for a safer choice next to a risky first choice.
  const row = renderToStaticMarkup(ResultsList({ drivers: [by.done] })).split("<details")[1].split("</summary>")[0];
  expect(row).toContain("Risky choice");
  expect(row).not.toContain("Skipped");
  expect(by.expired).toMatchObject({ status: "in-progress", access: "ended", first: { outcome: "risky" }, practice: null });
  expect(by.removed).toMatchObject({ access: "ended", first: { outcome: "safer" } });
  // Only results: nothing the driver wrote or heard.
  expect(JSON.stringify(result)).not.toMatch(/Secret|photo|messages|plan"/);
});

test("a student's page has their own results, plan and settings, from one round trip", async () => {
  await finish(driver("done"), "brake", ["give-space"]);
  await finish(driver("other"), "gesture", ["give-space"]);
  await saveAutoVoice(driver("done"), false);
  const { result, db } = await trips(() => learnerProgress(driver("done").owner));
  expect(db).toBe(1);
  expect(result).toMatchObject({ autoVoice: false, coach: { custom: false }, attempts: [{ plan: "Secret plan words", recap: { first: { id: "brake" }, saferOnTry: 1 } }] });
  expect(result.attempts).toHaveLength(1);
  // The setting reaches the lesson, and opening a lesson does not reset it.
  expect((await openLessonWithCoach(driver("done"), "road-rage")).autoVoice).toBe(false);
  expect((await openLessonWithCoach(driver("new"), "road-rage")).autoVoice).toBeNull();
  expect((await openLessonWithCoach(driver("done"), "road-rage")).autoVoice).toBe(false);
});

test("only the academy's admin can open the results page", async () => {
  const as = (user: object | null) => jest.mocked(getServerSession).mockResolvedValue(user && { user: { image: "", ...user }, expires: "" });
  as(null);
  await expect(ResultsPage()).rejects.toThrow("redirect:/login?callbackUrl=%2Fdashboard");
  as({ id: "none@example.test", name: "Driver none", email: "none@example.test", role: "USER", review: true });
  await expect(ResultsPage()).rejects.toThrow("redirect:/learn");
  as({ id: "x", name: "x", email: "x@example.test", role: "ADMIN", launch: true });
  await expect(ResultsPage()).rejects.toThrow("redirect:/learn");
  as({ id: "academy@example.test", name: "Academy", email: "academy@example.test", role: "ADMIN", review: true });
  await expect(ResultsPage()).resolves.toBeTruthy();
  expect(isAdmin({ role: "ADMIN", guest: true })).toBe(false);
});
