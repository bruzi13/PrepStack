import { describe, expect, it, vi } from "vitest";
import { GUARDIO_INTERVIEW_TYPES, interviewById, TEST_FOR_KIND } from "../shared/catalog";
import { authoredLesson, authoredTrackLessons } from "../shared/tracks/authored";
import { GUARDIO_LESSON_KEYS, GUARDIO_TRACK } from "../shared/tracks/guardio/track";
import { authoredKey, isAuthoredKey, parseAuthoredKey } from "../shared/tracks/types";
import { LessonService } from "../netlify/functions/_services/lessonService";
import type { LessonGenerator, LessonStore } from "../netlify/functions/_services/ports";

const lessons = authoredTrackLessons("guardio");
const metaByKey = new Map(GUARDIO_TRACK.modules.flatMap((module) => module.lessons.map((meta) => [meta.key, meta] as const)));

describe("Guardio track content", () => {
  it("has a written lesson for every lesson in the track, and nothing extra", () => {
    expect(Object.keys(lessons).sort()).toEqual([...GUARDIO_LESSON_KEYS].sort());
    expect(new Set(GUARDIO_LESSON_KEYS).size).toBe(GUARDIO_LESSON_KEYS.length);
  });

  it.each(GUARDIO_LESSON_KEYS)("%s is complete and well formed", (key) => {
    const content = lessons[key];
    const meta = metaByKey.get(key)!;
    expect(content.authored).toBe(true);
    expect(content.title.length).toBeGreaterThan(5);
    expect(content.takeaways.length).toBeGreaterThan(0);
    // The test type is what the topic kind promises on the plan screen.
    expect(content.test.type).toBe(TEST_FOR_KIND[meta.kind]);

    if (key !== GUARDIO_TRACK.examKey) {
      const interviewQuestions = content.blocks.filter((block) => block.type === "flashcards").flatMap((block) => block.cards);
      expect(interviewQuestions.length, "at least 5 interview questions").toBeGreaterThanOrEqual(5);
    }
    for (const block of content.blocks) {
      if (block.type === "check") {
        expect(block.options.length).toBeGreaterThanOrEqual(2);
        expect(block.answer).toBeGreaterThanOrEqual(0);
        expect(block.answer).toBeLessThan(block.options.length);
      }
      if (block.type === "diagram") expect(block.mermaid.trim().length).toBeGreaterThan(10);
      if (block.type === "scenario") {
        for (const step of block.steps) expect(step.choices.some((choice) => choice.good)).toBe(true);
      }
    }
    if (content.test.type === "quiz") {
      expect(content.test.quiz.length).toBeGreaterThanOrEqual(5);
      for (const question of content.test.quiz) expect(question.answer).toBeLessThan(question.options.length);
      if (content.test.short?.length) expect(content.test.short.length).toBe(key === GUARDIO_TRACK.examKey ? 4 : 3); // format of 2026-12-01
      else {
        expect(content.test.open_question.length).toBeGreaterThan(20);
        expect(content.test.open_rubric.length).toBeGreaterThan(20);
      }
    } else if (content.test.type === "architecture") {
      expect(content.test.architecture.requirements.length).toBeGreaterThanOrEqual(3);
      expect(content.test.architecture.rubric.length).toBeGreaterThanOrEqual(4);
    } else {
      expect(content.test.practical.task.length).toBeGreaterThan(100);
      expect(content.test.practical.rubric.length).toBeGreaterThanOrEqual(4);
    }
  });

  it("points every sprint item at a real lesson or simulation", () => {
    for (const day of GUARDIO_TRACK.sprint.days) {
      for (const item of day.items) {
        if (item.kind === "interview") expect(GUARDIO_INTERVIEW_TYPES.map((type) => type.id)).toContain(item.ref);
        if (["lesson", "exercise", "exam"].includes(item.kind)) expect(GUARDIO_LESSON_KEYS).toContain(item.ref);
      }
    }
    expect(GUARDIO_TRACK.sprint.days.map((day) => day.date)).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
  });

  it("schedules every priority-1 lesson somewhere in the sprint", () => {
    const scheduled = new Set(GUARDIO_TRACK.sprint.days.flatMap((day) => day.items.map((item) => item.ref)));
    const critical = [...metaByKey.values()].filter((meta) => meta.priority === 1).map((meta) => meta.key);
    expect(critical.filter((key) => !scheduled.has(key))).toEqual([]);
  });

  it("schedules every design exercise, whatever its priority", () => {
    const scheduled = new Set(GUARDIO_TRACK.sprint.days.flatMap((day) => day.items.map((item) => item.ref)));
    const exercises = [...metaByKey.values()].filter((meta) => meta.kind === "practical").map((meta) => meta.key);
    expect(exercises.filter((key) => !scheduled.has(key))).toEqual([]);
  });

  it("registers every lesson in the topic catalog migration (prep_topics.topic_key references the catalog)", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const sql = readdirSync("supabase/migrations").filter((file) => file.includes("authored_catalog"))
      .map((file) => readFileSync(`supabase/migrations/${file}`, "utf8")).join("\n");
    const missing = GUARDIO_LESSON_KEYS.filter((key) => !sql.includes(`'${authoredKey("guardio", key)}'`));
    expect(missing, "run: npx tsx scripts/authored-catalog-sql.ts > supabase/migrations/<date>_authored_catalog.sql").toEqual([]);
  });

  it("finds the Guardio simulations by id, so the interviewer and the debrief get the right flow and rubric", () => {
    for (const type of GUARDIO_INTERVIEW_TYPES) expect(interviewById(type.id)).toBe(type);
    expect(GUARDIO_TRACK.interviews).toEqual(GUARDIO_INTERVIEW_TYPES.map((type) => type.id));
  });

  it("builds and parses authored topic keys", () => {
    const key = authoredKey("guardio", "rl-algorithms");
    expect(isAuthoredKey(key)).toBe(true);
    expect(parseAuthoredKey(key)).toEqual({ trackId: "guardio", lessonKey: "rl-algorithms" });
    expect(isAuthoredKey("caching")).toBe(false);
    expect(authoredLesson(key)?.title).toBe(lessons["rl-algorithms"].title);
    expect(authoredLesson("authored/guardio/nope")).toBeNull();
  });
});

describe("TrackService.join", () => {
  function fakeRepos() {
    const plans: { id: string; userId: string; track: string }[] = [];
    const topics: { planId: string; catalogKey: string; isStudied: boolean }[] = [];
    const tick = () => new Promise((resolve) => setTimeout(resolve, 1));
    const planRepo = {
      findActive: async (userId: string, track: string) => { await tick(); return plans.find((plan) => plan.userId === userId && plan.track === track) ?? null; },
      create: vi.fn(async (userId: string, track: string) => { await tick(); const plan = { id: `p${plans.length}`, userId, track }; plans.push(plan); return plan; }),
    };
    const topicRepo = {
      listForPlan: async (planId: string) => topics.filter((topic) => topic.planId === planId),
      addToPlan: vi.fn(async (plan: { id: string }, suggestions: { topic_key: string }[]) => {
        for (const suggestion of suggestions) topics.push({ planId: plan.id, catalogKey: suggestion.topic_key, isStudied: false });
        return [];
      }),
    };
    return { plans, topics, planRepo, topicRepo };
  }

  it("joins once when asked twice at the same moment, and adds every lesson", async () => {
    const { TrackService } = await import("../src/services/TrackService");
    const { plans, topics, planRepo, topicRepo } = fakeRepos();
    const service = new TrackService(planRepo as never, topicRepo as never);
    const [first, second] = await Promise.all([service.join("u1", GUARDIO_TRACK), service.join("u1", GUARDIO_TRACK)]);
    expect(plans).toHaveLength(1);
    expect(topics).toHaveLength(GUARDIO_LESSON_KEYS.length);
    expect(first.topicsByLesson.size).toBe(GUARDIO_LESSON_KEYS.length);
    expect(second.plan).toBe(first.plan);
  });

  it("only adds lessons that are missing on a later join", async () => {
    const { TrackService } = await import("../src/services/TrackService");
    const { topics, planRepo, topicRepo } = fakeRepos();
    const service = new TrackService(planRepo as never, topicRepo as never);
    await service.join("u1", GUARDIO_TRACK);
    topics.splice(topics.findIndex((topic) => topic.catalogKey.endsWith("/db-scale")), 1);
    await service.join("u1", GUARDIO_TRACK);
    expect(topics).toHaveLength(GUARDIO_LESSON_KEYS.length);
    expect(planRepo.create).toHaveBeenCalledTimes(1);
  });
});

describe("LessonService with an authored topic", () => {
  function serviceFor(allowed: boolean) {
    const inserted: Record<string, unknown>[] = [];
    const store = {
      topic: async () => ({ id: "t1", user_id: "u1", title: "x", description: "", module: "m", kind: "concept", topic_key: authoredKey("guardio", "rl-why"), mastery: 0, reviews: 0 }),
      learner: async () => ({ display_name: "", answers: {}, features: allowed ? ["guardio"] : [] }),
      lastWeakPoints: async () => [],
      insertLesson: async (row: Record<string, unknown>) => { inserted.push(row); return { ...row, id: "l1" }; },
    } as unknown as LessonStore;
    const generator = { personal: vi.fn(), body: vi.fn(), test: vi.fn(), note: vi.fn(), about: vi.fn() } as unknown as LessonGenerator;
    return { inserted, generator, service: new LessonService(store, generator, { now: () => 0, sleep: async () => {} }) };
  }
  const args = { topicId: "t1", format: "deep_reference", manual: false };

  it("serves the written lesson without calling the AI", async () => {
    const { inserted, generator, service } = serviceFor(true);
    const result = await service.start("u1", args);

    expect(result.source).toBe("authored");
    expect(inserted[0].format).toBe("authored");
    expect((inserted[0].content as { title: string }).title).toBe(lessons["rl-why"].title);
    expect(generator.personal).not.toHaveBeenCalled();
    expect(generator.body).not.toHaveBeenCalled();
  });

  it("refuses learners the track was not opened for", async () => {
    const { inserted, service } = serviceFor(false);
    await expect(service.start("u1", args)).rejects.toThrow("לא פתוח");
    expect(inserted).toHaveLength(0);
  });
});
