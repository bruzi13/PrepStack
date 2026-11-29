// Small builders for authored lesson content, so lesson files read as content rather than as JSON.
// The output has exactly the shape the AI engine produces (LessonContent), so the lesson screen and the grader
// treat authored and generated lessons the same way.
import type { LessonBlock, LessonContent, LessonTest, QuizQuestion, ScenarioStep } from "../../src/domain/records";

const EMPTY_BLOCK: Omit<LessonBlock, "type"> = { title: "", md: "", mermaid: "", question: "", options: [], answer: 0, explain: "", steps: [], cards: [] };

export const text = (title: string, md: string): LessonBlock => ({ ...EMPTY_BLOCK, type: "text", title, md });
export const example = (title: string, md: string): LessonBlock => ({ ...EMPTY_BLOCK, type: "example", title, md });
export const diagram = (title: string, mermaid: string, md = ""): LessonBlock => ({ ...EMPTY_BLOCK, type: "diagram", title, mermaid, md });

export const check = (question: string, options: string[], answer: number, explain: string, title = "בדיקת הבנה"): LessonBlock =>
  ({ ...EMPTY_BLOCK, type: "check", title, question, options, answer, explain });

/** An interviewer pushing back: each step is a challenge, the choices are possible answers. */
export const scenario = (title: string, steps: ScenarioStep[]): LessonBlock => ({ ...EMPTY_BLOCK, type: "scenario", title, steps });

/** Interview questions with the answer hidden until clicked: try first, then compare. */
export const questions = (title: string, cards: { q: string; a: string }[]): LessonBlock => ({ ...EMPTY_BLOCK, type: "flashcards", title, cards });

export const mcq = (question: string, options: string[], answer: number, explain: string): QuizQuestion => ({ question, options, answer, explain });

const EMPTY_TEST: Omit<LessonTest, "type"> = {
  quiz: [], open_question: "", open_rubric: "",
  code: { title: "", statement: "", fn_name: "", starter_js: "", starter_py: "", reference_js: "", tests: [], hints: [] },
  architecture: { prompt: "", requirements: [], constraints: [], rubric: [] },
  practical: { task: "", deliverable: "", rubric: [] },
};

/** Multiple choice (70% of the grade) plus one "explain it in your own words" question graded by the AI grader (30%). */
export const quizTest = (quiz: QuizQuestion[], openQuestion: string, openRubric: string): LessonTest =>
  ({ ...EMPTY_TEST, type: "quiz", quiz, open_question: openQuestion, open_rubric: openRubric });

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
