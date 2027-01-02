/** @jest-environment node */
import { PGlite } from "@electric-sql/pglite";
import type { SessionSnapshot } from "@/features/learn-ii-drive/contracts";
import { buildRecap, practiceRounds, practiceSummary, questionsAsked } from "@/features/learn-ii-drive/recap";
import { getScenario } from "@/features/learn-ii-drive/scenarios";
import type { DriveStudent } from "@/features/learn-ii-drive/server/access";
import { maxPracticeTries } from "@/features/learn-ii-drive/server/lesson-store";
import { decide, openLesson, practice, restartLesson, sendEvent } from "@/features/learn-ii-drive/server/orchestrator";
import { useTestDatabase } from "@/features/learn-ii-drive/server/store";

let database: PGlite;
const scenario = getScenario("road-rage")!;

const student = (id: string): DriveStudent => ({ id, name: "Test Learner", email: `${id}@example.test`, image: "", role: "USER", owner: `backend:${id}` });

beforeEach(async () => {
  database = await PGlite.create();
  useTestDatabase(async (text, params = []) => (await database.query<Record<string, unknown>>(text, params)).rows);
  jest.replaceProperty(process, "env", { ...process.env, DATABASE_URL: "", NEXTAUTH_SECRET: "test-only", OPENAI_API_KEY: "" });
});

afterEach(async () => {
  useTestDatabase(undefined);
  await database.close();
  jest.restoreAllMocks();
});

async function toPractice(learner: DriveStudent, firstChoice: string) {
  const { id } = await openLesson(learner, "road-rage");
  await sendEvent(learner, id, "START_LESSON");
  await sendEvent(learner, id, "REACHED_CHECKPOINT");
  await decide(learner, id, firstChoice);
  await sendEvent(learner, id, "CONTINUE_TO_REPLAY");
  await sendEvent(learner, id, "REPLAY_FINISHED");
  return id;
}

describe("practice step", () => {
  test("outcomes come from the scenario, tries accumulate in order, and the student may retry", async () => {
    const learner = student("p1");
    const id = await toPractice(learner, "brake");
    await practice(learner, id, "gesture");
    const after = await practice(learner, id, "give-space");
    expect(after.practice.map(({ choiceId, outcome }) => [choiceId, outcome])).toEqual([["gesture", "risky"], ["give-space", "safer"]]);
    expect(after.state).toBe("PRACTICE_CHECK");
  });

  test("rejects unknown choices and tries outside the practice step", async () => {
    const learner = student("p2");
    const { id } = await openLesson(learner, "road-rage");
    await expect(practice(learner, id, "give-space")).rejects.toMatchObject({ status: 409, code: "invalid-transition" });
    const practiceId = await toPractice(student("p3"), "brake");
    await expect(practice(student("p3"), practiceId, "not-a-choice")).rejects.toMatchObject({ status: 400, code: "invalid-choice" });
  });

  test("one student cannot practice in another student's session", async () => {
    const id = await toPractice(student("owner"), "brake");
    await expect(practice(student("intruder"), id, "give-space")).rejects.toMatchObject({ status: 404 });
  });

  test("tries are capped per attempt and a restarted attempt cannot be written to", async () => {
    const learner = student("p4");
    const id = await toPractice(learner, "brake");
    for (let index = 0; index < maxPracticeTries; index++) await practice(learner, id, "brake");
    await expect(practice(learner, id, "give-space")).rejects.toMatchObject({ status: 409, code: "practice-limit" });
    await restartLesson(learner, id);
    await expect(practice(learner, id, "give-space")).rejects.toMatchObject({ status: 409, code: "session-restarted" });
  });

  test("moving on needs one try, and later states keep the tries for the recap", async () => {
    const learner = student("p5");
    const id = await toPractice(learner, "give-space");
    await expect(sendEvent(learner, id, "PRACTICE_FINISHED")).rejects.toMatchObject({ code: "practice-required" });
    await practice(learner, id, "give-space");
    const summary = await sendEvent(learner, id, "PRACTICE_FINISHED");
    expect(summary.state).toBe("LEARNING_SUMMARY");
    expect(summary.practice).toHaveLength(1);
    await expect(practice(learner, id, "give-space")).rejects.toMatchObject({ code: "invalid-transition" });
  });
});

function snapshot(first: string, tries: [string, "safer" | "risky"][], studentMessages = 0): SessionSnapshot {
  const outcome = scenario.choices.find((choice) => choice.id === first)!.outcome;
  return {
    id: "00000000-0000-4000-8000-000000000000", scenarioId: "road-rage", attempt: 1, state: "LEARNING_SUMMARY",
    decision: { choiceId: first, outcome, decidedAt: "2026-01-01T00:00:00Z" }, explanation: null,
    practice: tries.map(([choiceId, result]) => ({ choiceId, outcome: result, at: "2026-01-01T00:00:00Z" })),
    plan: null,
    messages: Array.from({ length: studentMessages }, (_, index) => ({ id: String(index), role: "student" as const, text: "q", via: "text" as const, createdAt: "2026-01-01T00:00:00Z" })),
    completion: null,
  };
}

describe("recap", () => {
  test.each([
    ["give-space", [["give-space", "safer"]], "steady"],
    ["give-space", [["brake", "risky"], ["give-space", "safer"]], "wavered"],
    ["brake", [["gesture", "risky"], ["give-space", "safer"]], "improved"],
    ["brake", [["gesture", "risky"]], "needs-practice"],
    ["brake", [], "unpracticed"],
  ] as const)("first %s, tries %j reads as %s", (first, tries, expected) => {
    const recap = buildRecap(scenario, snapshot(first, [...tries] as [string, "safer" | "risky"][]))!;
    expect(recap.reflection).toBe(expected);
  });

  test("counts coach questions, describes the practice, and has nothing to say before a decision", () => {
    const session = snapshot("brake", [["brake", "risky"], ["give-space", "safer"]], 3);
    const recap = buildRecap(scenario, session)!;
    expect(questionsAsked(session)).toBe(3);
    expect(practiceRounds(recap)).toEqual({ repeat: "Safer on try 2", challenge: "Not tried" });
    expect(recap.saferOnTry).toBe(2);
    expect(practiceSummary(recap)).toBe("Safer on try 2");
    expect(buildRecap(scenario, { ...snapshot("brake", []), decision: null })).toBeNull();
  });
});
