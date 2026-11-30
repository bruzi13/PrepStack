// How a lesson's quiz test is scored: shared by the server (gradingService) and the demo engine, so both show the same.
//
// A quiz test has up to three parts (decided 2026-11-30): multiple choice checks recognition (20%), the open "explain
// it in your own words" answer checks understanding (40%), and the application exercise checks using it (40%). A test
// without some part (lessons written by the AI have no exercise) spreads the weight over the parts it has.

export const QUIZ_WEIGHTS = { choice: 0.2, open: 0.4, exercise: 0.4 } as const;
export type QuizPart = keyof typeof QUIZ_WEIGHTS;

const PART_LABEL: Record<QuizPart, string> = { choice: "שאלות אמריקאיות", open: "הסבר פתוח", exercise: "תרגיל יישום" };

/**
 * Written answers are graded per rubric criterion on a level from 0 to 4, and the score is computed here, not by the
 * model (decided 2026-11-30: a holistic score by the model was harsh and inconsistent, and counted one gap twice).
 * Points per level were set so that good, reasoned choices with one explicit item missing land at about 70.
 * 4 complete and correct · 3 correct and reasoned, small gap · 2 right direction, a significant part missing ·
 * 1 attempted, with a substantive error · 0 not addressed or wrong.
 */
export const LEVEL_POINTS: readonly number[] = [0, 50, 70, 90, 100];

/** The score of a written answer from the grader's levels, or null when the review has no valid levels (old reviews, code). */
export function scoreFromLevels(dimensions: { level?: unknown }[] | undefined): number | null {
  if (!dimensions?.length) return null;
  const levels = dimensions.map((dimension) => dimension.level);
  if (!levels.every((level) => Number.isInteger(level) && (level as number) >= 0 && (level as number) <= 4)) return null;
  const points = (levels as number[]).map((level) => LEVEL_POINTS[level]);
  return Math.round(points.reduce((sum, value) => sum + value, 0) / points.length);
}

interface QuizTestShape { quiz?: { answer: number }[]; open_question?: string; practical?: { task?: string } }

/** The parts this test has, each with its share of the score (the shares add up to 1). */
export function quizShares(test: QuizTestShape): Partial<Record<QuizPart, number>> {
  const present: QuizPart[] = [];
  if ((test.quiz ?? []).length) present.push("choice");
  if (test.open_question) present.push("open");
  if (test.practical?.task) present.push("exercise");
  const total = present.reduce((sum, part) => sum + QUIZ_WEIGHTS[part], 0);
  return Object.fromEntries(present.map((part) => [part, QUIZ_WEIGHTS[part] / total]));
}

/** Multiple-choice percentage against the stored answer key, never a number the browser sent. */
export function quizPercent(quiz: { answer: number }[], answers: unknown): number {
  const given = Array.isArray(answers) ? answers : [];
  if (!quiz.length) return 0;
  return (quiz.filter((question, index) => given[index] === question.answer).length / quiz.length) * 100;
}

/**
 * The final score and the line explaining it. A written part that was left empty is null: it counts as 0 and the
 * line says so, so the learner sees where the points went.
 */
export function combineQuizScore(test: QuizTestShape, scores: { choice: number; open: number | null; exercise: number | null }): { score: number; extra: string } {
  const shares = quizShares(test);
  let score = 0;
  const lines: string[] = [];
  for (const part of Object.keys(shares) as QuizPart[]) {
    const share = shares[part] ?? 0, value = scores[part];
    score += share * (value ?? 0);
    const weight = Math.round(share * 100);
    lines.push(value === null ? `${PART_LABEL[part]}: לא נענה (${weight}% מהציון)` : `${PART_LABEL[part]}: ${Math.round(value)} (${weight}%)`);
  }
  return { score: Math.max(0, Math.min(100, Math.round(score))), extra: lines.join(" · ") };
}
