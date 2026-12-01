// Finishing a lesson's test. The server computes and saves the score, so a learner cannot write their own
// (and the cross-learner format statistics are built only from these rows).
import { UserError } from "../_core/errors";
import type { Json, Learner } from "./ports";
import { learnerBrief } from "./lessonService";
import { combineQuizScore, LEVEL_POINTS, quizPercent, quizShares, scoreFromLevels } from "../../../shared/quizScoring";

export { quizPercent };

export interface GradingStore {
  lesson(userId: string, lessonId: string): Promise<{ id: string; topic_id: string; status: string; content: Json } | null>;
  topicTitle(topicId: string): Promise<string>;
  learner(userId: string): Promise<Learner>;
  saveResult(userId: string, lesson: { id: string; topic_id: string }, result: { kind: string; submission: Json; score: number; review: Json | null; minutes: number }): Promise<void>;
  attempt(userId: string, attemptId: string): Promise<{ id: string; lesson_id: string; kind: string; submission: Json; score: number; review: Json | null } | null>;
  saveRegrade(userId: string, attempt: { id: string; lesson_id: string }, result: { score: number; review: Json }): Promise<void>;
}
export interface Grader { grade(input: Json): Promise<Json> }

export interface CompleteArgs { lessonId: string; kind: "quiz" | "code" | "architecture" | "practical"; submission: Json; minutes: number }
export interface CompleteResult { score: number; review: Json | null; extra?: string }
export interface RegradeResult extends CompleteResult { previousScore: number }

/** The part of the test the grader needs, per kind (same as the browser sent before). */
export function testFor(test: Json, kind: string): Json {
  if (kind === "quiz") return { open_question: test.open_question, open_rubric: test.open_rubric };
  if (kind === "code") return { title: test.code?.title, statement: test.code?.statement, reference_js: test.code?.reference_js };
  return kind === "architecture" ? test.architecture : test.practical;
}

const answerText = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/**
 * What the lesson taught, for the grader: the test is graded against this, so a learner is never marked down for an
 * idea the lesson did not teach. Written lessons have learning goals; every lesson has its title and summary points.
 */
export function lessonScope(content: Json): Json {
  const blocks: Json[] = Array.isArray(content?.blocks) ? content.blocks : [];
  const goalsBlock = blocks.find((block) => block.section === "goals");
  const goals = typeof goalsBlock?.md === "string"
    ? goalsBlock.md.split("\n").filter((line: string) => line.startsWith("- ")).map((line: string) => line.slice(2))
    : [];
  return { title: content?.title ?? "", goals, takeaways: Array.isArray(content?.takeaways) ? content.takeaways : [] };
}

/**
 * Written answers: the score comes from the grader's level per rubric criterion (shared/quizScoring.ts), not from the
 * number the model wrote. Code keeps the model's score, which follows the test pass rate.
 */
export function scoreByLevels(kind: string, review: Json): Json {
  if (kind === "code") return review;
  const score = scoreFromLevels(review?.dimensions);
  if (score === null) return review;
  const dimensions = review.dimensions.map((dimension: Json) => ({ ...dimension, score: LEVEL_POINTS[dimension.level] }));
  return { ...review, dimensions, score };
}

export class GradingService {
  constructor(private store: GradingStore, private grader: Grader) {}

  async complete(userId: string, args: CompleteArgs): Promise<CompleteResult> {
    const lesson = await this.store.lesson(userId, args.lessonId);
    if (!lesson) throw new UserError("השיעור לא נמצא.", 404);
    if (lesson.status !== "ready") throw new UserError("המבחן של השיעור הזה כבר הוגש.", 409);
    const test = (lesson.content?.test ?? {}) as Json;
    if (test.type && test.type !== args.kind) throw new UserError("סוג המבחן לא תואם לשיעור.", 400);

    const result = await this.evaluate(userId, lesson, args.kind, args.submission);
    await this.store.saveResult(userId, lesson, { kind: args.kind, submission: args.submission, ...result, minutes: args.minutes });
    return result;
  }

  /**
   * Grade a test that was already submitted again, with the current grader (decided 2026-11-30, with the grader spec,
   * content/GRADER-SPEC.md). The new score and review replace the old ones; the old score is kept in the review.
   */
  async regrade(userId: string, attemptId: string): Promise<RegradeResult> {
    const attempt = await this.store.attempt(userId, attemptId);
    if (!attempt) throw new UserError("המבחן לא נמצא.", 404);
    if (attempt.kind === "code") throw new UserError("מבחני קוד נבדקים לפי הבדיקות שרצו, ולא צריך לבדוק אותם מחדש.", 400);
    const lesson = await this.store.lesson(userId, attempt.lesson_id);
    if (!lesson) throw new UserError("השיעור של המבחן הזה לא נמצא.", 404);
    const result = await this.evaluate(userId, lesson, attempt.kind, attempt.submission ?? {});
    const review = { ...(result.review ?? {}), extra: result.extra, previous_score: attempt.score, regraded_at: new Date().toISOString() };
    await this.store.saveRegrade(userId, attempt, { score: result.score, review });
    return { ...result, review, previousScore: attempt.score };
  }

  /** Score a submission against the lesson's test: multiple choice by the key, written parts by the grader. */
  private async evaluate(userId: string, lesson: { topic_id: string; content: Json }, kind: string, submission: Json): Promise<CompleteResult> {
    const test = (lesson.content?.test ?? {}) as Json;
    const context = (async () => ({ topic: { title: await this.store.topicTitle(lesson.topic_id) }, profile: learnerBrief(await this.store.learner(userId)) }))();
    const grade = async (gradeKind: string = kind, part: Json = testFor(test, kind), gradeSubmission: Json = submission) =>
      scoreByLevels(gradeKind, await this.grader.grade({ kind: gradeKind, ...(await context), lesson: lessonScope(lesson.content), test: part, submission: gradeSubmission }));
    const args = { kind, submission };

    let score: number, review: Json | null = null, extra: string | undefined;
    const shortQuestions: Json[] = Array.isArray(test.short) ? test.short : [];
    const shortAnswers: string[] = Array.isArray(args.submission.short) ? args.submission.short.map(answerText) : [];
    // Short answers are graded in one call: one criterion per question, what a full answer holds as its rubric.
    const gradeShort = () => shortAnswers.some(Boolean)
      ? grade("short", { questions: shortQuestions.map((question) => ({ question: question.question, look_for: question.look_for })) }, { answers: shortQuestions.map((_, index) => shortAnswers[index] ?? "") })
      : Promise.resolve(null);

    if (shortQuestions.length) {
      // Test format of 2026-12-01: multiple choice or the design canvas, plus short answers (shared/quizScoring.ts).
      const isDesign = test.type === "architecture";
      const [mainReview, shortReview] = await Promise.all([isDesign ? grade("architecture", test.architecture, { ...args.submission, short: undefined }) : null, gradeShort()]);
      ({ score, extra } = combineQuizScore(test, isDesign
        ? { design: mainReview ? Number(mainReview.score) : null, short: shortReview ? Number(shortReview.score) : null }
        : { choice: quizPercent(test.quiz ?? [], args.submission.answers), short: shortReview ? Number(shortReview.score) : null }));
      review = isDesign ? { ...mainReview, ...(shortReview ? { short: shortReview } : {}) } : shortReview;
    } else if (args.kind === "quiz") {
      const shares = quizShares(test);
      const openAnswer = answerText(args.submission.open), exerciseAnswer = answerText(args.submission.exercise);
      // The two written parts are graded separately (each against its own rubric), at the same time.
      const [openReview, exerciseReview] = await Promise.all([
        shares.open && openAnswer ? grade() : null,
        shares.exercise && exerciseAnswer ? grade("practical", test.practical, { answer: exerciseAnswer }) : null,
      ]);
      ({ score, extra } = combineQuizScore(test, {
        choice: quizPercent(test.quiz ?? [], args.submission.answers),
        open: openReview ? Number(openReview.score) : null,
        exercise: exerciseReview ? Number(exerciseReview.score) : null,
      }));
      if (openReview || exerciseReview) {
        review = openReview ?? { score: 0, verdict: "", right: [], wrong: [], improved_answer: "", dimensions: [], model_answer: "", next_steps: [] };
        if (exerciseReview) review = { ...review, exercise: exerciseReview };
      }
    } else {
      review = await grade();
      score = Number(review.score);
      if (args.kind === "code") extra = `${Number(args.submission.passed) || 0}/${Number(args.submission.total) || 0} בדיקות עברו`;
    }
    score = Math.max(0, Math.min(100, Math.round(score)));
    return { score, review, extra };
  }
}
