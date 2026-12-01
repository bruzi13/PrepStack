// Small builders for authored lesson content, so lesson files read as content rather than as JSON.
// The output has exactly the shape the AI engine produces (LessonContent), so the lesson screen and the grader
// treat authored and generated lessons the same way.
import { spreadAnswers } from "../quizScoring";
import type { LessonBlock, LessonContent, LessonTest, QuizQuestion, ScenarioStep, ShortQuestion } from "../../src/domain/records";
import { GOAL_VERBS, LESSON_SECTIONS, LESSON_STANDARD_VERSION, sectionTitle, type StandardSectionKey } from "../lessonStandard";

const EMPTY_BLOCK: Omit<LessonBlock, "type"> = { title: "", md: "", mermaid: "", question: "", options: [], answer: 0, explain: "", steps: [], cards: [] };

export const text = (title: string, md: string): LessonBlock => ({ ...EMPTY_BLOCK, type: "text", title, md });

/** Depth beyond the interview at the target level (an implementation detail, a rare case, an advanced technique):
 *  shown collapsed as "להעמקה", never tested, and not counted as reading time between interactions. */
export const deeper = (title: string, md: string): LessonBlock => ({ ...EMPTY_BLOCK, type: "text", title, md, deep: true });
export const example = (title: string, md: string): LessonBlock => ({ ...EMPTY_BLOCK, type: "example", title, md });
export const diagram = (title: string, mermaid: string, md = ""): LessonBlock => ({ ...EMPTY_BLOCK, type: "diagram", title, mermaid, md });

/** An answer option: plain text (the right one), or [text, why it is wrong] so a wrong pick teaches something. */
export type Option = string | [text: string, whyWrong: string];
const splitOptions = (options: Option[]) => ({
  options: options.map((option) => (typeof option === "string" ? option : option[0])),
  hints: options.map((option) => (typeof option === "string" ? "" : option[1])),
});

/** A comprehension question: a wrong pick shows why it is wrong, and the learner tries again. */
export const check = (question: string, options: Option[], answer: number, explain: string, title = "בדיקת הבנה"): LessonBlock =>
  ({ ...EMPTY_BLOCK, type: "check", title, question, ...splitOptions(options), answer, explain });

/** Asked BEFORE the explanation: the learner commits to a guess, then sees what really happens and why. */
export const predict = (question: string, options: Option[], answer: number, explain: string, title = "נחש לפני שנמשיך"): LessonBlock =>
  ({ ...EMPTY_BLOCK, type: "predict", title, question, ...splitOptions(options), answer, explain });

/** A diagram or story the learner advances one stage at a time. */
export const steps = (title: string, stages: { title: string; md: string; mermaid?: string }[]): LessonBlock =>
  ({ ...EMPTY_BLOCK, type: "steps", title, stages });

/** Code or config lines; the learner picks the broken one. hints[i] says why line i is fine. */
export const findBug = (title: string, md: string, lines: string[], answer: number, explain: string, hints: string[] = []): LessonBlock =>
  ({ ...EMPTY_BLOCK, type: "bug", title, md, question: "באיזו שורה הבאג?", options: lines, answer, explain, hints });

/** The learner explains in their own words, then compares with the ideas and a model explanation. */
export const explainYourself = (question: string, ideas: string[], model: string, title = "הסבר במילים שלך"): LessonBlock =>
  ({ ...EMPTY_BLOCK, type: "explain", title, question, ideas, md: model });

/** An interactive simulator from the registry (src/features/lessons/simulators), with a task to do in it. */
export const sim = (simId: string, title: string, task: string): LessonBlock => ({ ...EMPTY_BLOCK, type: "sim", title, sim: simId, md: task });

/** An interviewer pushing back: each step is a challenge, the choices are possible answers. */
export const scenario = (title: string, steps: ScenarioStep[]): LessonBlock => ({ ...EMPTY_BLOCK, type: "scenario", title, steps });

/** Interview questions with the answer hidden until clicked: try first, then compare. */
export const questions = (title: string, cards: { q: string; a: string }[]): LessonBlock => ({ ...EMPTY_BLOCK, type: "flashcards", title, cards });

export const mcq = (question: string, options: string[], answer: number, explain: string): QuizQuestion => ({ question, options, answer, explain });

/** A short-answer question: what a full answer holds (for the grader), and a model answer (shown after the test). */
export const short = (question: string, lookFor: string, model: string): ShortQuestion => ({ question, look_for: lookFor, model });

const EMPTY_TEST: Omit<LessonTest, "type"> = {
  quiz: [], open_question: "", open_rubric: "",
  code: { title: "", statement: "", fn_name: "", starter_js: "", starter_py: "", reference_js: "", tests: [], hints: [] },
  architecture: { prompt: "", requirements: [], constraints: [], rubric: [] },
  practical: { task: "", deliverable: "", rubric: [] },
};

/** An application exercise inside a quiz test: a design or implementation task, graded against the rubric. */
export interface Exercise { task: string; deliverable: string; rubric: string[] }

/**
 * Multiple choice, an "explain it in your own words" question, and (in written lessons) an application exercise.
 * Weights: QUIZ_WEIGHTS in netlify/functions/_services/gradingService.ts (20% / 40% / 40%).
 */
export const quizTest = (quiz: QuizQuestion[], openQuestion: string, openRubric: string, exercise?: Exercise): LessonTest =>
  ({ ...EMPTY_TEST, type: "quiz", quiz: spreadAnswers(quiz), open_question: openQuestion, open_rubric: openRubric, ...(exercise ? { practical: exercise } : {}) });

/**
 * The lesson test (format of 2026-12-01): 8 multiple-choice questions on scenarios, and 3 short answers of one to
 * three sentences, one decision each. 50% / 50% (shared/quizScoring.ts).
 */
export const lessonTest = (quiz: QuizQuestion[], shortQuestions: ShortQuestion[]): LessonTest =>
  ({ ...EMPTY_TEST, type: "quiz", quiz: spreadAnswers(quiz), short: shortQuestions });

/** A design exercise: the system on the interactive canvas, then 3 short answers on its risky parts. 50% / 50%. */
export const designTest = (architecture: LessonTest["architecture"], shortQuestions: ShortQuestion[]): LessonTest =>
  ({ ...EMPTY_TEST, type: "architecture", architecture, short: shortQuestions });

/** A written design or analysis, graded by the AI grader against the rubric. */
export const writtenTest = (task: string, deliverable: string, rubric: string[]): LessonTest =>
  ({ ...EMPTY_TEST, type: "practical", practical: { task, deliverable, rubric } });

export interface AuthoredLessonInput {
  title: string;
  intro: string;
  blocks: LessonBlock[];
  takeaways: string[];
  interview_tips: string[];
  test: LessonTest;
}

export const lesson = (input: AuthoredLessonInput): LessonContent => ({ ...input, authored: true });

/**
 * One part of a standard lesson: its opening text, then the diagrams, examples and interactions that belong to it.
 * title: a natural heading for this lesson (default: the standard name); "" lets the part flow on with no heading.
 */
export interface Section { title?: string; md: string; more?: LessonBlock[] }

/** A stopping point between units of a long lesson. */
export const unit = (title: string): LessonBlock => ({ ...EMPTY_BLOCK, type: "unit", title });

export interface StandardLessonInput {
  title: string;
  /** "בקצרה": what it is, why it matters, what you will be able to do. 2-4 sentences, no unexplained jargon. */
  summary: string;
  /** 3-5 learning goals, each starting with a verb of understanding (GOAL_VERBS), e.g. "להסביר למה...". */
  goals: string[];
  problem: Section;
  what: Section;
  /** A common wrong intuition: the question the learner can fall for (a predict or a scenario), and the explanation. */
  misconception: { title?: string; md: string; trap: LessonBlock };
  why: Section;
  how: Section;
  use: Section;
  example: Section;
  pitfalls: Section;
  /** The same interview question answered weakly and strongly. */
  interview: Section;
  questions: { q: string; a: string }[];
  followUps: ScenarioStep[];
  teachBack: { question: string; ideas: string[]; model: string };
  /** A last exercise on a system that did not appear in the lesson. */
  transfer: LessonBlock;
  /** Units of a long lesson: a stopping point and the unit's name, placed before the given part. */
  units?: { before: StandardSectionKey; title: string }[];
  /** "סיכום": the points to remember. */
  takeaways: string[];
  interview_tips: string[];
  test: LessonTest;
}

/**
 * A lesson in the lesson standard (shared/lessonStandard.ts): every section present, in the standard order, under the
 * standard headings. Written lessons are built only through this; checkStandardLesson() verifies the teaching rules.
 */
export function standardLesson(input: StandardLessonInput): LessonContent {
  const tag = (key: StandardSectionKey, blocks: LessonBlock[]) => blocks.map((block) => ({ ...block, section: key }));
  const opening = (key: StandardSectionKey, title: string | undefined, md: string) => text(title ?? sectionTitle(key), md);
  const part = (key: StandardSectionKey, blocks: LessonBlock[]) => {
    const breaks = (input.units ?? []).filter((candidate) => candidate.before === key).map((candidate) => unit(candidate.title));
    return [...breaks, ...tag(key, blocks)];
  };
  const section = (key: StandardSectionKey, value: Section) => part(key, [opening(key, value.title, value.md), ...(value.more ?? [])]);
  const blocks = [
    ...part("goals", [text(sectionTitle("goals"), input.goals.map((goal) => `- ${goal}`).join("\n"))]),
    ...section("problem", input.problem),
    ...section("what", input.what),
    ...part("misconception", [opening("misconception", input.misconception.title, input.misconception.md), input.misconception.trap]),
    ...section("why", input.why),
    ...section("how", input.how),
    ...section("use", input.use),
    ...section("example", input.example),
    ...section("pitfalls", input.pitfalls),
    ...section("interview", input.interview),
    ...part("questions", [questions(sectionTitle("questions"), input.questions)]),
    ...part("followUps", [scenario(sectionTitle("followUps"), input.followUps)]),
    ...part("teachBack", [explainYourself(input.teachBack.question, input.teachBack.ideas, input.teachBack.model, sectionTitle("teachBack"))]),
    ...part("transfer", [input.transfer]),
  ];
  return {
    title: input.title, intro: input.summary, blocks, takeaways: input.takeaways, interview_tips: input.interview_tips,
    test: input.test, authored: true, standard: LESSON_STANDARD_VERSION,
  };
}

const INTERACTIVE = new Set<LessonBlock["type"]>(["check", "predict", "steps", "bug", "explain", "sim", "scenario", "flashcards"]);
/** "About 300 words" between interactions in the teaching sections; a little slack for tables and code. */
export const MAX_WORDS_WITHOUT_INTERACTION = 400;

const words = (block: LessonBlock) => `${block.md} ${block.question}`.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;

/** The checklist of the lesson standard (definition 5). Returns what is missing; empty = the lesson passes. */
export function checkStandardLesson(content: LessonContent): string[] {
  const problems: string[] = [];
  const blocks = content.blocks;
  const inSection = (key: StandardSectionKey) => blocks.filter((block) => block.section === key);
  const at = (key: StandardSectionKey) => blocks.findIndex((block) => block.section === key);
  for (const section of LESSON_SECTIONS) if (at(section.key) < 0) problems.push(`the part "${section.title}"`);
  const has = (part: LessonBlock[], ...types: LessonBlock["type"][]) => part.some((block) => types.includes(block.type));

  const goals = (inSection("goals")[0]?.md ?? "").split("\n").filter((line) => line.startsWith("- "));
  if (goals.length < 3 || goals.length > 5) problems.push(`3-5 learning goals (found ${goals.length})`);
  for (const goal of goals) if (!GOAL_VERBS.some((verb) => goal.slice(2).startsWith(verb))) problems.push(`goal without a verb of understanding: ${goal}`);
  if (!has(blocks, "predict")) problems.push("at least one prediction before an explanation");
  for (const key of ["what", "how", "use"] as const) {
    if (!has(inSection(key), ...INTERACTIVE)) problems.push(`an interaction in "${sectionTitle(key)}"`);
  }
  if (!has(inSection("how"), "steps", "sim")) problems.push(`steps or a simulator in "${sectionTitle("how")}"`);
  if (!has(inSection("misconception"), "predict", "check", "scenario")) problems.push("the misconception as a question the learner can fall for");
  for (const block of blocks.filter((candidate) => ["check", "predict", "bug"].includes(candidate.type))) {
    const missing = block.options.some((_, index) => index !== block.answer && !(block.hints?.[index] ?? "").trim());
    if (missing) problems.push(`a hint for every wrong option: "${block.question.slice(0, 50)}"`);
  }
  if (!has(blocks, "explain")) problems.push("a teach-back before the summary");
  if (!has(inSection("transfer"), "check", "predict", "scenario", "bug", "sim")) problems.push("a transfer exercise on a new system");
  const cards = blocks.filter((block) => block.type === "flashcards").flatMap((block) => block.cards).length;
  if (cards < 5) problems.push(`at least 5 interview questions (found ${cards})`);

  // Do, don't just read: in the teaching sections, no long run of words without an interaction.
  let run = 0;
  for (const block of blocks.slice(at("problem"), at("example"))) {
    if (INTERACTIVE.has(block.type) || block.type === "unit") { run = 0; continue; }
    if (block.deep) continue;
    run += words(block);
    if (run > MAX_WORDS_WITHOUT_INTERACTION) { problems.push(`more than ${MAX_WORDS_WITHOUT_INTERACTION} words without an interaction, at "${block.title}"`); run = 0; }
  }
  return problems;
}

/** The right option is not a giveaway: no more than this share of the questions may have it as the longest option. */
const MAX_LONGEST_RIGHT_SHARE = 0.4;
const MAX_SHORT_MODEL_WORDS = 70;

/**
 * The test format of 2026-12-01: a lesson test is 8 multiple-choice questions and 3 short answers; a design test is
 * the canvas and 3 short answers. Returns what is missing, like checkStandardLesson.
 */
export function checkLessonTest(test: LessonTest, size: { quiz: number; short: number } = { quiz: 8, short: 3 }): string[] {
  const problems: string[] = [];
  const shortQuestions = test.short ?? [];
  if (shortQuestions.length !== size.short) problems.push(`${size.short} short questions (found ${shortQuestions.length})`);
  for (const question of shortQuestions) {
    if (!question.look_for.trim() || !question.model.trim()) problems.push(`what a full answer holds and a model answer: "${question.question.slice(0, 50)}"`);
    if (question.model.split(/\s+/).length > MAX_SHORT_MODEL_WORDS) problems.push(`a model answer of 1-3 sentences: "${question.question.slice(0, 50)}"`);
  }
  if (test.type === "quiz") {
    if (test.quiz.length !== size.quiz) problems.push(`${size.quiz} multiple-choice questions (found ${test.quiz.length})`);
    // Strictly the longest: a tie gives nothing away.
    const longestRight = test.quiz.filter((question) =>
      question.options.every((option, index) => index === question.answer || option.length < question.options[question.answer].length)).length;
    if (longestRight > test.quiz.length * MAX_LONGEST_RIGHT_SHARE) problems.push(`the right option is the longest in ${longestRight} of ${test.quiz.length} questions`);
    if (test.open_question || test.practical.task) problems.push("no long open answer or exercise in a lesson test");
  } else if (test.type === "architecture") {
    if (test.architecture.rubric.length < 4) problems.push("at least 4 rubric dimensions for the canvas");
    if (!test.architecture.prompt.trim()) problems.push("a system to design");
  } else problems.push(`a lesson or design test (found ${test.type})`);
  return problems;
}
