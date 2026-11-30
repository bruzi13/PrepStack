import { describe, expect, it, vi } from "vitest";
import { GradingService, quizPercent } from "../netlify/functions/_services/gradingService";
import { JobArgs, JobRequest } from "../netlify/functions/_core/schemas";
import { costUsd } from "../shared/pricing";
import { levelBand, pickTest, topicKey } from "../shared/lessonKeys";

const quizLesson = { id: "l1", topic_id: "t1", status: "ready", content: { test: { type: "quiz", quiz: [{ answer: 0 }, { answer: 2 }, { answer: 1 }, { answer: 3 }], open_question: "", open_rubric: "" } } };

function grading(lesson: Record<string, any> | null = quizLesson) {
  const store = { lesson: vi.fn(async () => lesson as any), topicTitle: vi.fn(async () => "Hash tables"), learner: vi.fn(async () => ({ display_name: "x", answers: {} })), saveResult: vi.fn(async () => undefined), attempt: vi.fn(async () => null as any), saveRegrade: vi.fn(async () => undefined) };
  const grader = { grade: vi.fn(async () => ({ score: 80, verdict: "", right: [], wrong: [], improved_answer: "", dimensions: [], model_answer: "", next_steps: [] })) };
  return { store, grader, svc: new GradingService(store, grader) };
}

describe("GradingService", () => {
  it("scores multiple choice from the stored answer key, ignoring any percentage the browser sends", async () => {
    const { svc, store } = grading();
    const r = await svc.complete("u1", { lessonId: "l1", kind: "quiz", submission: { answers: [0, 2, 0, 0], mcq_percent: 100 }, minutes: 12 });
    expect(r.score).toBe(50);
    expect(store.saveResult).toHaveBeenCalledWith("u1", quizLesson, expect.objectContaining({ score: 50, kind: "quiz" }));
  });

  it("weighs multiple choice, the open answer and the exercise 20/40/40, grading the two written parts separately", async () => {
    const full = { ...quizLesson, content: { test: { ...quizLesson.content.test, open_question: "explain", open_rubric: "ideas", practical: { task: "design it", deliverable: "d", rubric: ["r"] } } } };
    const { svc, grader } = grading(full);
    const answered = await svc.complete("u1", { lessonId: "l1", kind: "quiz", submission: { answers: [0, 2, 0, 0], open: "my answer", exercise: "my design" }, minutes: 5 });
    expect(answered.score).toBe(74); // 0.2 * 50 + 0.4 * 80 + 0.4 * 80
    expect(grader.grade).toHaveBeenCalledTimes(2);
    expect(grader.grade).toHaveBeenCalledWith(expect.objectContaining({ lesson: expect.objectContaining({ takeaways: [] }) }));
    expect(grader.grade).toHaveBeenCalledWith(expect.objectContaining({ kind: "practical", submission: { answer: "my design" } }));
    expect((answered.review as any).exercise.score).toBe(80);

    const noExercise = await grading(full).svc.complete("u1", { lessonId: "l1", kind: "quiz", submission: { answers: [0, 2, 1, 3], open: "my answer", exercise: " " }, minutes: 5 });
    expect(noExercise.score).toBe(52); // 0.2 * 100 + 0.4 * 80 + 0.4 * 0
    expect(noExercise.extra).toContain("תרגיל יישום: לא נענה (40% מהציון)");
  });

  it("scores a written answer from the grader's levels per criterion, not from the number the model wrote", async () => {
    const levels = { score: 30, verdict: "", right: [], wrong: [], improved_answer: "", model_answer: "", next_steps: [],
      dimensions: [{ name: "a", level: 3, score: 10, comment: "" }, { name: "b", level: 0, score: 0, comment: "" }, { name: "c", level: 4, score: 10, comment: "" }] };
    const practical = { ...quizLesson, content: { test: { type: "practical", practical: { task: "t", deliverable: "d", rubric: ["a", "b", "c"] } } } };
    const { svc, grader } = grading(practical);
    grader.grade.mockResolvedValueOnce(levels as any);
    const r = await svc.complete("u1", { lessonId: "l1", kind: "practical", submission: { answer: "x" }, minutes: 5 });
    expect(r.score).toBe(63); // (90 + 0 + 100) / 3, one missing criterion costs only its share
    expect((r.review as any).dimensions.map((d: any) => d.score)).toEqual([90, 0, 100]);
  });

  it("grades a submitted test again with the current grader, and keeps the old score", async () => {
    const full = { ...quizLesson, status: "done", content: { test: { ...quizLesson.content.test, open_question: "explain", open_rubric: "ideas", practical: { task: "design it", deliverable: "d", rubric: ["r"] } } } };
    const { svc, store, grader } = grading(full);
    store.attempt.mockResolvedValueOnce({ id: "a1", lesson_id: "l1", kind: "quiz", submission: { answers: [0, 2, 1, 3], open: "x", exercise: "y" }, score: 42, review: null });
    grader.grade.mockResolvedValue({ score: 10, verdict: "", right: [], wrong: [], improved_answer: "", model_answer: "", next_steps: [], dimensions: [{ name: "a", level: 3, score: 0, comment: "" }] } as any);
    const r = await svc.regrade("u1", "a1");
    expect(r.score).toBe(92); // 0.2 * 100 + 0.4 * 90 + 0.4 * 90, a done lesson can still be re-checked
    expect(r.previousScore).toBe(42);
    expect(store.saveRegrade).toHaveBeenCalledWith("u1", expect.objectContaining({ id: "a1" }), expect.objectContaining({ score: 92 }));
    expect(store.saveResult).not.toHaveBeenCalled();
  });

  it("keeps the model's score for code", async () => {
    const code = { ...quizLesson, content: { test: { type: "code", code: { title: "t", statement: "s", reference_js: "r" } } } };
    const { svc, grader } = grading(code);
    grader.grade.mockResolvedValueOnce({ score: 90, verdict: "", right: [], wrong: [], improved_answer: "", model_answer: "", next_steps: [], dimensions: [{ name: "a", level: 1, score: 90, comment: "" }] } as any);
    const r = await svc.complete("u1", { lessonId: "l1", kind: "code", submission: { code: "x", passed: 5, total: 5 }, minutes: 3 });
    expect(r.score).toBe(90);
  });

  it("spreads the weight over the parts a test has (a generated lesson has no exercise)", async () => {
    const open = { ...quizLesson, content: { test: { ...quizLesson.content.test, open_question: "explain", open_rubric: "ideas" } } };
    const r = await grading(open).svc.complete("u1", { lessonId: "l1", kind: "quiz", submission: { answers: [0, 2, 1, 3], open: "my answer" }, minutes: 5 });
    expect(r.score).toBe(87); // 1/3 * 100 + 2/3 * 80
  });

  it("uses the grader's score for code and reports the browser's test counts as text only", async () => {
    const code = { ...quizLesson, content: { test: { type: "code", code: { title: "t", statement: "s", reference_js: "r" } } } };
    const { svc } = grading(code);
    const r = await svc.complete("u1", { lessonId: "l1", kind: "code", submission: { code: "x", passed: 5, total: 5 }, minutes: 3 });
    expect(r.score).toBe(80);
    expect(r.extra).toBe("5/5 בדיקות עברו");
  });

  it("refuses a second submission and a wrong test kind", async () => {
    await expect(grading({ ...quizLesson, status: "done" }).svc.complete("u1", { lessonId: "l1", kind: "quiz", submission: {}, minutes: 1 })).rejects.toThrow("כבר הוגש");
    await expect(grading().svc.complete("u1", { lessonId: "l1", kind: "code", submission: {}, minutes: 1 })).rejects.toThrow("לא תואם");
  });

  it("quizPercent handles missing answers", () => {
    expect(quizPercent([{ answer: 1 }], undefined)).toBe(0);
    expect(quizPercent([], [1])).toBe(0);
  });
});

describe("request validation", () => {
  it("rejects unknown job kinds and extra fields such as a client-written profile", () => {
    expect(JobRequest.safeParse({ jobId: crypto.randomUUID(), kind: "steal", args: {} }).success).toBe(false);
    const extra = JobArgs.lesson.safeParse({ topicId: crypto.randomUUID(), format: "socratic", profile: { level: "staff" } });
    expect(extra.success).toBe(false);
  });
  it("accepts a well-formed lesson request", () => {
    expect(JobArgs.lesson.safeParse({ topicId: crypto.randomUUID(), format: "socratic" }).success).toBe(true);
  });
  it("caps job-description length", () => {
    expect(JobArgs.jd.safeParse({ text: "x".repeat(20_001) }).success).toBe(false);
  });
});

describe("shared helpers", () => {
  it("maps onboarding levels to three bands", () => {
    expect(["student", "junior", "mid", "senior", "staff", undefined].map(levelBand)).toEqual(["junior", "junior", "mid", "senior", "senior", "junior"]);
  });
  it("makes stable topic keys, Hebrew included", () => {
    expect(topicKey("Caching ו-CDN!")).toBe("caching-ו-cdn");
    expect(topicKey("  Caching   ו-CDN ")).toBe(topicKey("caching ו-cdn"));
  });
  it("prices a response from the token counts", () => {
    expect(costUsd("claude-sonnet-5-5", { input_tokens: 1_000_000, output_tokens: 100_000 })).toBeCloseTo(3, 6);
    expect(costUsd("unknown-model", { input_tokens: 5 })).toBe(0);
  });
  it("picks an unseen test, then grows the bank, then reuses the oldest", () => {
    expect(pickTest(["a", "b"], ["a"])).toEqual({ id: "b" });
    expect(pickTest(["a", "b"], ["a", "b"])).toEqual({ generate: true });
    expect(pickTest(["a", "b", "c", "d", "e", "f"], ["c", "a", "b", "d", "e", "f"])).toEqual({ id: "c" });
  });
});
