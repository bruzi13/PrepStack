import { describe, expect, it } from "vitest";
import { checkLessonTest, checkStandardLesson, standardLesson, text } from "../shared/tracks/blocks";
import { authoredTrackLessons } from "../shared/tracks/authored";
import { LESSON_STANDARD_VERSION } from "../shared/lessonStandard";
import { combineQuizScore, quizShares } from "../shared/quizScoring";
import { advance, initialState, send, sendMany, worstSpan } from "../src/features/lessons/simulators/rateLimiter";
import { RL_WHY } from "../shared/tracks/guardio/lessons/m1/rl-why";
import { lessonScope } from "../netlify/functions/_services/gradingService";
import { MODULE_1_CASES } from "../scripts/grader-calibration/module1";
import { graderInput } from "../scripts/calibrate-grader";

/** Lessons already rewritten to the standard. Each one joins this list when it is rewritten. */
const STANDARD_LESSONS = ["rl-why", "rl-algorithms", "rl-distributed", "rl-scale-failure", "rl-design", "hs-latency-capacity", "hs-scaling-lb", "hs-caching", "hs-overload", "hs-design", "rel-queues", "rel-retries", "rel-resilience", "rel-design", "db-modeling", "db-transactions", "db-scale", "db-design", "sd-method", "sd-defend"];

describe("lessons written to the standard", () => {
  it.each(STANDARD_LESSONS)("%s passes the whole checklist", (key) => {
    const content = authoredTrackLessons("guardio")[key];
    expect(content.standard).toBe(LESSON_STANDARD_VERSION);
    expect(checkStandardLesson(content)).toEqual([]);
  });

  it("every check, prediction and bug has a valid answer and a hint for each wrong option", () => {
    for (const block of RL_WHY.blocks.filter((candidate) => ["check", "predict", "bug"].includes(candidate.type))) {
      expect(block.answer).toBeLessThan(block.options.length);
      expect(block.explain.length).toBeGreaterThan(40);
    }
  });

  it("the test has all three parts: multiple choice, an open explanation and an application exercise", () => {
    const test = RL_WHY.test;
    expect(test.quiz.length).toBeGreaterThanOrEqual(5);
    expect(test.open_question.length).toBeGreaterThan(50);
    expect(test.practical.task.length).toBeGreaterThan(200);
    expect(test.practical.rubric.length).toBeGreaterThanOrEqual(4);
    expect(quizShares(test)).toEqual({ choice: 0.2, open: 0.4, exercise: 0.4 });
  });

  it("splits a long lesson into units and lets parts flow without the standard heading", () => {
    expect(RL_WHY.blocks.filter((block) => block.type === "unit")).toHaveLength(3);
    const titles = RL_WHY.blocks.filter((block) => block.type === "text").map((block) => block.title);
    expect(titles).toContain("מה קורה כשאין הגבלה"); // a natural heading, not "הבעיה: מה קורה בלי זה"
  });
});

/**
 * Test only what was taught: the terms each lesson introduces. A lesson's test (questions, rubric, exercise) may not
 * use a term that the track introduces only in a later lesson.
 */
const MODULE_ORDERS = [
  ["rl-why", "rl-algorithms", "rl-distributed", "rl-scale-failure", "rl-design"],
  ["hs-latency-capacity", "hs-scaling-lb", "hs-caching", "hs-overload", "hs-design"],
  ["rel-queues", "rel-retries", "rel-resilience", "rel-design"],
  ["db-modeling", "db-transactions", "db-scale", "db-design"],
  ["sd-method", "sd-defend"],
];
const INTRODUCED_IN: Record<string, string[]> = {
  "rl-algorithms": ["token bucket", "leaky bucket", "sliding window", "fixed window", "אסימונ"],
  "rl-distributed": ["lua", "incr", "hash tag", "crossslot", "race condition"],
  "rl-scale-failure": ["circuit breaker", "fail open", "fail closed", "half-open", "crdt", "failover", "מצב מוגבל"],
  "hs-scaling-lb": ["round robin", "least outstanding", "sticky session", "consistent hashing"],
  "hs-caching": ["cache-aside", "write-through", "write-behind", "stampede", "negative caching"],
  "hs-overload": ["backpressure", "bulkhead", "graceful degradation"],
  "rel-retries": ["idempotency key", "outbox"],
  "rel-resilience": ["fencing", "lease", "eventual consistency"],
  "db-transactions": ["repeatable read", "serializable", "optimistic locking", "deadlock", "for update"],
  "db-scale": ["shard key", "sharding", "replication lag"],
  "sd-defend": ["blast radius"],
};

describe("tests examine only what was taught", () => {
  const rewritten = MODULE_ORDERS.flat().filter((key) => STANDARD_LESSONS.includes(key));
  it.each(rewritten)("%s's test uses no term from a later lesson", (key) => {
    const test = authoredTrackLessons("guardio")[key].test;
    const text = JSON.stringify([test.quiz, test.open_question, test.open_rubric, test.practical, test.short]).toLowerCase();
    const order = MODULE_ORDERS.find((keys) => keys.includes(key))!;
    const later = order.slice(order.indexOf(key) + 1);
    const leaks = later.flatMap((lesson) => (INTRODUCED_IN[lesson] ?? []).filter((term) => text.includes(term)).map((term) => `${term} (${lesson})`));
    expect(leaks).toEqual([]);
  });

  it("each later term really is taught in the lesson that introduces it", () => {
    for (const [key, terms] of Object.entries(INTRODUCED_IN).filter(([lesson]) => STANDARD_LESSONS.includes(lesson))) {
      const lesson = JSON.stringify(authoredTrackLessons("guardio")[key].blocks).toLowerCase();
      for (const term of terms) expect(lesson, `${term} in ${key}`).toContain(term);
    }
  });

  it("the grader gets the lesson's goals and summary to grade against", () => {
    const scope = lessonScope(RL_WHY as never);
    expect(scope.goals).toHaveLength(5);
    expect(scope.goals[0]).toMatch(/^להסביר/);
    expect(scope.takeaways).toEqual(RL_WHY.takeaways);
  });
});

/** Lessons whose test is in the format of 2026-12-01 (8 multiple choice + 3 short, or the canvas + 3 short). */
const NEW_TEST_FORMAT = ["hs-latency-capacity", "hs-scaling-lb", "hs-caching", "hs-overload", "hs-design", "rel-queues", "rel-retries", "rel-resilience", "rel-design", "sd-method", "sd-defend", "db-modeling", "db-transactions", "db-scale", "db-design"];

describe("the test format of 2026-12-01", () => {
  it.each(NEW_TEST_FORMAT)("%s's test is short, and its multiple choice gives nothing away", (key) => {
    const test = authoredTrackLessons("guardio")[key].test;
    expect(checkLessonTest(test)).toEqual([]);
    if (test.type === "architecture") {
      expect(quizShares(test)).toEqual({ design: 0.5, short: 0.5 });
    } else {
      expect(quizShares(test)).toEqual({ choice: 0.5, short: 0.5 });
      expect(new Set(test.quiz.map((question) => question.answer)).size).toBeGreaterThanOrEqual(3);
    }
  });

  it("weighs a design test 50/50 between the canvas and the short answers", () => {
    expect(quizShares({ type: "architecture", short: [{}, {}, {}] })).toEqual({ design: 0.5, short: 0.5 });
    expect(combineQuizScore({ type: "architecture", short: [{}] }, { design: 80, short: null }).score).toBe(40);
  });
});

describe("understanding, not syntax", () => {
  it.each(MODULE_ORDERS.flat().concat("final-exam"))("%s's test never asks the learner to write code, scripts, queries or commands", (key) => {
    const test = authoredTrackLessons("guardio")[key].test;
    const asks = JSON.stringify([test.practical?.task, test.practical?.deliverable, test.open_question]);
    expect(asks).not.toMatch(/פסאודו-קוד|ב-Lua:|אפשר SQL|כתבו (?:קוד|סקריפט|שאילתה|פקודה)|עם קוד/);
  });

  it("no learning goal is about writing code", () => {
    for (const [key, lesson] of Object.entries(authoredTrackLessons("guardio"))) {
      const goals = lesson.blocks.find((block) => block.section === "goals");
      if (goals?.type === "text") expect(goals.md, key).not.toMatch(/^- לכתוב/m);
    }
  });
});

describe("grader calibration set", () => {
  it("has a strong, a middle and a weak answer for every Rate Limiting lesson, each with a valid range and a real test", () => {
    for (const lesson of MODULE_ORDERS[0]) {
      const cases = MODULE_1_CASES.filter((item) => item.lesson === lesson);
      expect(cases.length, lesson).toBe(3);
    }
    for (const item of MODULE_1_CASES) {
      expect(item.expected[0]).toBeLessThan(item.expected[1]);
      const input = graderInput(item);
      expect(input.test.task.length, item.id).toBeGreaterThan(100);
      expect(input.lesson.goals.length).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("the final exam", () => {
  it("gives a hint for every wrong option in the warm-up", () => {
    const exam = authoredTrackLessons("guardio")["final-exam"];
    const checks = exam.blocks.filter((block) => block.type === "check");
    expect(checks.length).toBe(8);
    for (const block of checks) {
      block.options.forEach((_, index) => { if (index !== block.answer) expect(block.hints?.[index], block.question).toBeTruthy(); });
    }
  });
});

describe("the checklist itself", () => {
  const minimal = standardLesson({
    title: "t", summary: "s", goals: ["לזכור דברים"],
    problem: { md: "a" }, what: { md: "b" }, misconception: { md: "c", trap: text("x", "y") }, why: { md: "d" }, how: { md: "e" },
    use: { md: "f" }, example: { md: "g" }, pitfalls: { md: "h" }, interview: { md: "i" }, questions: [],
    followUps: [], teachBack: { question: "q", ideas: [], model: "m" }, transfer: text("x", "y"),
    takeaways: [], interview_tips: [], test: RL_WHY.test,
  });
  it("names what a bare lesson is missing", () => {
    const problems = checkStandardLesson(minimal);
    expect(problems).toEqual(expect.arrayContaining([
      "3-5 learning goals (found 1)",
      "at least one prediction before an explanation",
      "the misconception as a question the learner can fall for",
      "a transfer exercise on a new system",
    ]));
    expect(problems.some((problem) => problem.startsWith("goal without a verb"))).toBe(true);
  });
});

describe("quiz scoring", () => {
  it("weighs 20/40/40 and says which part was left empty", () => {
    const test = { quiz: [{ answer: 0 }], open_question: "q", practical: { task: "t" } };
    expect(combineQuizScore(test, { choice: 100, open: 50, exercise: null })).toEqual({
      score: 40, extra: "שאלות אמריקאיות: 100 (20%) · הסבר פתוח: 50 (40%) · תרגיל יישום: לא נענה (40% מהציון)",
    });
  });
});

describe("rate limiter simulator", () => {
  it("Fixed Window lets twice the limit through across a window boundary", () => {
    let state = initialState("fixed");
    state = advance(state, 9.5);
    state = sendMany(state, 10);
    state = advance(state, 0.5);
    state = sendMany(state, 10);
    expect(state.log.filter((entry) => entry.allowed)).toHaveLength(20);
    expect(worstSpan(state, 10)).toBe(20); // limit is 10 per 10 seconds
  });

  it("Token Bucket allows a burst of the capacity, then the refill rate", () => {
    let state = sendMany(initialState("bucket"), 10);
    expect(state.log.filter((entry) => entry.allowed)).toHaveLength(5);
    state = send(advance(state, 1));
    expect(state.log.at(-1)?.allowed).toBe(true);
    state = send(state);
    expect(state.log.at(-1)?.allowed).toBe(false);
  });
});
