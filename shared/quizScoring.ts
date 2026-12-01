// How a lesson's test is scored: shared by the server (gradingService) and the demo engine, so both show the same.
//
// Test format of 2026-12-01 (decided after the learner found the long written answers slow and the multiple choice
// too easy): a lesson test is 8 multiple-choice questions on scenarios and 3 short answers, 50% / 50%; a design
// test is the interactive canvas and 3 short answers, 50% / 50%.
// The earlier format (multiple choice 20%, an open explanation 40%, an application exercise 40%) is still scored the
// same way for tests that were already submitted, so a regrade keeps its meaning.

export const QUIZ_WEIGHTS = { choice: 0.2, open: 0.4, exercise: 0.4 } as const;
export const LESSON_TEST_WEIGHTS = { choice: 0.5, short: 0.5 } as const;
export const DESIGN_TEST_WEIGHTS = { design: 0.5, short: 0.5 } as const;
export type QuizPart = "choice" | "open" | "exercise" | "short" | "design";

const PART_LABEL: Record<QuizPart, string> = { choice: "שאלות אמריקאיות", open: "הסבר פתוח", exercise: "תרגיל יישום", short: "תשובות קצרות", design: "תכנון על הלוח" };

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

interface QuizTestShape { type?: string; quiz?: { answer: number }[]; open_question?: string; practical?: { task?: string }; short?: unknown[] }

/** The parts this test has, each with its share of the score (the shares add up to 1). */
export function quizShares(test: QuizTestShape): Partial<Record<QuizPart, number>> {
  const weights: Partial<Record<QuizPart, number>> = {};
  if (test.short?.length) {
    if (test.type === "architecture") Object.assign(weights, DESIGN_TEST_WEIGHTS);
    else { weights.short = LESSON_TEST_WEIGHTS.short; if ((test.quiz ?? []).length) weights.choice = LESSON_TEST_WEIGHTS.choice; }
  } else {
    if ((test.quiz ?? []).length) weights.choice = QUIZ_WEIGHTS.choice;
    if (test.open_question) weights.open = QUIZ_WEIGHTS.open;
    if (test.practical?.task) weights.exercise = QUIZ_WEIGHTS.exercise;
  }
  const total = Object.values(weights).reduce((sum, weight) => sum + weight, 0);
  return Object.fromEntries(Object.entries(weights).map(([part, weight]) => [part, weight / total]));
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
export function combineQuizScore(test: QuizTestShape, scores: Partial<Record<QuizPart, number | null>>): { score: number; extra: string } {
  const shares = quizShares(test);
  let score = 0;
  const lines: string[] = [];
  for (const part of Object.keys(shares) as QuizPart[]) {
    const share = shares[part] ?? 0, value = scores[part] ?? null;
    score += share * (value ?? 0);
    const weight = Math.round(share * 100);
    lines.push(value === null ? `${PART_LABEL[part]}: לא נענה (${weight}% מהציון)` : `${PART_LABEL[part]}: ${Math.round(value)} (${weight}%)`);
  }
  return { score: Math.max(0, Math.min(100, Math.round(score))), extra: lines.join(" · ") };
}

/** A small stable hash, so a question lands in the same place on every build. */
const hashOf = (text: string) => [...text].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7);

/**
 * Moves each question's right option to a position spread by the question text, so the answer is not always in the
 * same place (in the first rewrite, 64 of 80 answers were the second option). Hints and explanations do not refer to
 * positions, so the option order is free.
 */
export function spreadAnswers<Q extends { question: string; options: string[]; answer: number }>(quiz: Q[]): Q[] {
  return quiz.map((question) => {
    if (!question.options?.length || question.answer < 0 || question.answer >= question.options.length) return question;
    const target = hashOf(question.question) % question.options.length;
    if (target === question.answer) return question;
    const options = [...question.options];
    [options[target], options[question.answer]] = [options[question.answer], options[target]];
    return { ...question, options, answer: target };
  });
}
