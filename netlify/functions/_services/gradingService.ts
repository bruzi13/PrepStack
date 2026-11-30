// Finishing a lesson's test. The server computes and saves the score, so a learner cannot write their own
// (and the cross-learner format statistics are built only from these rows).
import { UserError } from "../_core/errors";
import type { Json, Learner } from "./ports";
import { learnerBrief } from "./lessonService";
import { combineQuizScore, quizPercent, quizShares } from "../../../shared/quizScoring";

export { quizPercent };

export interface GradingStore {
  lesson(userId: string, lessonId: string): Promise<{ id: string; topic_id: string; status: string; content: Json } | null>;
  topicTitle(topicId: string): Promise<string>;
  learner(userId: string): Promise<Learner>;
  saveResult(userId: string, lesson: { id: string; topic_id: string }, result: { kind: string; submission: Json; score: number; review: Json | null; minutes: number }): Promise<void>;
}
export interface Grader { grade(input: Json): Promise<Json> }

export interface CompleteArgs { lessonId: string; kind: "quiz" | "code" | "architecture" | "practical"; submission: Json; minutes: number }
export interface CompleteResult { score: number; review: Json | null; extra?: string }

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

export class GradingService {
  constructor(private store: GradingStore, private grader: Grader) {}

  async complete(userId: string, args: CompleteArgs): Promise<CompleteResult> {
    const lesson = await this.store.lesson(userId, args.lessonId);
    if (!lesson) throw new UserError("השיעור לא נמצא.", 404);
    if (lesson.status !== "ready") throw new UserError("המבחן של השיעור הזה כבר הוגש.", 409);
    const test = (lesson.content?.test ?? {}) as Json;
    if (test.type && test.type !== args.kind) throw new UserError("סוג המבחן לא תואם לשיעור.", 400);

    const context = (async () => ({ topic: { title: await this.store.topicTitle(lesson.topic_id) }, profile: learnerBrief(await this.store.learner(userId)) }))();
    const grade = async (kind: string = args.kind, part: Json = testFor(test, args.kind), submission: Json = args.submission) =>
      this.grader.grade({ kind, ...(await context), lesson: lessonScope(lesson.content), test: part, submission });

    let score: number, review: Json | null = null, extra: string | undefined;
    if (args.kind === "quiz") {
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
    await this.store.saveResult(userId, lesson, { kind: args.kind, submission: args.submission, score, review, minutes: args.minutes });
    return { score, review, extra };
  }
}
