// The lesson standard (approved 2026-11-30): the order every lesson follows, written ones (shared/tracks) and
// AI-generated ones alike, plus the rules that make a lesson teach rather than list facts.
// Human-readable version: content/LESSON-STANDARD.md. Bump LESSON_STANDARD_VERSION when the structure changes:
// unfinished written lessons in an older version are replaced the next time they are opened.

export const LESSON_STANDARD_VERSION = 4;

export type StandardSectionKey =
  | "goals" | "problem" | "what" | "misconception" | "why" | "how" | "use" | "example" | "pitfalls"
  | "interview" | "questions" | "followUps" | "teachBack" | "transfer";

export interface LessonSection { key: StandardSectionKey; title: string; purpose: string }

/** In this order. "בקצרה" (the intro) opens the lesson, "סיכום" (takeaways) and the test close it. */
export const LESSON_SECTIONS: LessonSection[] = [
  { key: "goals", title: "מה תדעו לעשות בסוף השיעור",
    purpose: "3-5 goals, each starting with a verb of understanding: explain, predict, justify, apply, find what breaks, compare and decide. Every goal is practised in the lesson and asked in the test." },
  { key: "problem", title: "הבעיה: מה קורה בלי זה",
    purpose: "A concrete story with numbers of a system WITHOUT this thing: what users see, what the servers do, how it gets worse over time, what it costs. The learner feels the pain before seeing the cure." },
  { key: "what", title: "מה זה",
    purpose: "Plain-words definition for someone who never heard of it, one everyday analogy (and where it breaks), and the terms they will hear, each in one simple sentence." },
  { key: "misconception", title: "טעות מחשבה נפוצה",
    purpose: "One common wrong intuition, put to the learner as a question they can fall for, then shown to be wrong and why." },
  { key: "why", title: "למה ומתי משתמשים בזה",
    purpose: "The goals it serves, when to use it and when NOT to (and what instead). Each goal ties back to the problem story." },
  { key: "how", title: "איך זה עובד",
    purpose: "The mechanism step by step from the simplest version to the real one, one new idea at a time. Ask the learner to predict before revealing; anything that changes over time is shown as advancing steps or a simulator." },
  { key: "use", title: "איך משתמשים בזה בפועל",
    purpose: "Mandatory and concrete, but about understanding, not syntax: where it sits in the system, what is configured and what that does, what the client sees, one request before and after. Real code or config may be shown to make it concrete, each line explained in words; the learner is never asked to write or memorize it. Then a worked example and a similar decision the learner makes, or a find-the-bug whose bug is a reasoning mistake (an order of steps, a missing atomic step), never a syntax error." },
  { key: "example", title: "דוגמה מהעולם האמיתי",
    purpose: "One realistic system end to end, with the decisions and why." },
  { key: "pitfalls", title: "טעויות נפוצות ומקרי קצה",
    purpose: "Mistakes made in practice and what happens under load, failure or concurrency, each with the fix." },
  { key: "interview", title: "בראיון: תשובה חלשה מול חזקה",
    purpose: "The same interview question answered weakly and strongly, and why the strong one is strong (understanding and reasoning, not more terms)." },
  { key: "questions", title: "שאלות ריאיון",
    purpose: "At least 5 questions, easy to hard; the answer stays hidden until the learner has tried." },
  { key: "followUps", title: "שאלות המשך",
    purpose: "The interviewer pushing back on an answer; choices with the consequence of each." },
  { key: "teachBack", title: "הסבר במילים שלך",
    purpose: "The learner explains the core idea in a few sentences, then compares with the ideas it should hold and a model explanation." },
  { key: "transfer", title: "מצב חדש",
    purpose: "A last exercise on a system that did not appear in the lesson." },
];

export const SUMMARY_TITLE = "בקצרה";
export const CLOSING_TITLE = "סיכום";

export const sectionTitle = (key: StandardSectionKey) => LESSON_SECTIONS.find((section) => section.key === key)!.title;

/** Words a learning goal may start with (the six abilities of "understanding"). */
export const GOAL_VERBS = ["להסביר", "לנבא", "לנמק", "להפעיל", "להגדיר", "לבחור", "לזהות", "למצוא", "להשוות", "להחליט", "לתכנן", "לחשב"];

/** Teaching rules, shared by the AI prompt and the human doc. */
export const TEACHING_RULES = [
  "Teach before you name: no term, technology or acronym appears before it is explained in plain words.",
  "One new concept at a time, from simple to complex.",
  "Predict before explaining: before revealing a mechanism, ask the learner what they think will happen.",
  "Do, don't just read: no more than about 300 words in a row without something for the learner to do.",
  "Wrong answers teach: every multiple-choice option that is wrong carries a hint saying why it is wrong, and the learner tries again.",
  "Show mechanisms that change over time as steps the learner advances (or a simulator), not only as text.",
  "Numbers instead of adjectives, and every number says what it means for the design.",
  "Label every number: an assumption for the example (\"נניח\"), a worked calculation, or a published figure with its source. Never present a performance estimate as a fact; check every example and every line of code.",
  "Write for a backend developer with about three years of experience: explain each idea fully, including ones they half-know, without dumbing it down.",
  "The parts are required, the headings are not: the lesson reads as one flowing explanation (problem, understanding, mechanism, use, application), with natural headings where they help.",
  "Long lessons are split into short units with a clear stopping point between them. 30-45 minutes is a target, not a limit.",
  "Every interaction has a learning purpose. Prefer a stepped diagram or a small question to a complex component; build a simulator only when playing with it teaches what text cannot.",
  "Bridge to what the learner already knows when it helps.",
  "Grade understanding, not keywords: a correct explanation in plain words with cause and effect is a full answer; a term dropped without explanation earns nothing.",
  "Lessons teach: hints and feedback are welcome. Mock interviews test: no hints toward the solution before the interview ends.",
  "Depth where it counts. Every idea passes two questions: would a Mid-level backend interviewer expect the learner to explain it, and does it change a design decision? The core (the 3-5 learning goals) is taught deeply: why, how, at what price, with practice. Context the core needs gets a sentence or two. Implementation details, rare edge cases and advanced techniques go into a collapsed \"להעמקה\" block or out of the lesson, and are never tested. A new term enters only if a decision later in the lesson uses it: about 8 new terms per lesson at most.",
  "Understanding, not syntax: the learner learns what a mechanism does, why and at what price, not how to type it. No lesson, exercise or test asks the learner to write code, scripts, commands or queries, or to remember exact syntax; they explain, predict, choose and design in words. Code shown in a lesson only illustrates.",
  "Test only what was taught: every test question, rubric criterion and exercise requirement comes from this lesson or an earlier one in the track. An idea from a later lesson is never required, and the score measures understanding and use of what was taught.",
];

/** The standard as instructions for the AI lesson writer (lessonBody in netlify/functions/_lib/jobs.ts). */
export const LESSON_STANDARD_PROMPT = `Lesson structure (mandatory, in this order; it overrides the teaching format where they conflict, the format decides only the style inside each section):
- "intro": "${SUMMARY_TITLE}" in 2-4 sentences: what this is, why it matters, what the learner will be able to do. No jargon that is not explained in the same sentence.
${LESSON_SECTIONS.map((section, index) => `${index + 1}. A block titled exactly "${section.title}": ${section.purpose}`).join("\n")}
- "takeaways": the closing "${CLOSING_TITLE}", 4-6 short points.
Use "check" blocks for predictions and comprehension questions (put the prediction BEFORE its explanation), "flashcards" for the interview questions, "scenario" for follow-ups and the misconception, and "text" for the teach-back prompt with a model explanation.
Teaching rules:
${TEACHING_RULES.map((rule) => `- ${rule}`).join("\n")}`;

/** The feedback standard, for the grader (grade in netlify/functions/_lib/jobs.ts). */
export const FEEDBACK_STANDARD_PROMPT = `How to grade and give feedback (the learner uses this to learn, so be exact and useful):
- Grade understanding, not keywords. A correct explanation in plain words, with cause and effect, earns full credit even without the technical term. A term used without explanation earns nothing; a term used wrongly costs points. Numbers count only when they lead to a decision. Ask: would an engineer who does not know the topic understand from this answer what happens and why?
- "right": what the learner got right; each item quotes their words briefly and says why it is right.
- "wrong": what is wrong or missing, most important first; each item has the quote (or "לא הוזכר" when missing), the problem, why it matters (what would happen in the system or what an interviewer would think), and the concrete fix.
- "improved_answer": the learner's OWN answer rewritten with the fixes, keeping their structure and words where possible, with every changed or added part in **bold**. Not a different answer.
- "model_answer": a complete strong answer, for comparison.
- "next_steps": 1-3 concrete things to practise, naming the lesson section to revisit.
- Never require code, commands, queries or exact syntax. Describing the mechanism in words (what happens, in which order, what makes it atomic) earns full credit; code is optional, and its syntax is never graded, only the idea it expresses.
- Grade against what the lesson taught. Never require, or take points for missing, an idea the lesson did not teach; the model answer and the improved answer use only what was taught.
- Scoring is per criterion, on a level, and the code computes the score from the levels. One dimension per rubric criterion (or per numbered idea in the rubric). For each, pick a level:
  4 = complete and correct, as a good Mid-level interview answer would say it.
  3 = correct and reasoned, with a small gap: a missing detail, an imprecise number or parameter.
  2 = the right direction, but a significant part or the reasoning is missing.
  1 = attempted, with a substantive error.
  0 = not addressed, or wrong.
- Judge like a fair, friendly interviewer, not a proofreader. The question is whether the learner understood the idea and applied it to the scenario. A reasonable alternative that is justified and fits the requirement gets the same level as the lesson's choice. Do not lower a level for spelling, Hebrew phrasing, formatting, brevity, or a different term for the same idea.
- Count each gap once, in its own criterion. A criterion that was asked explicitly and not addressed is level 0, and that is the whole deduction; do not lower other criteria because of it.
- The bar is a Mid-level backend interview; Senior-level depth (extra trade-offs, failure cases) can raise a level, its absence does not lower one below 3 when the criterion itself is met.
- "severity": critical only for an error that would make the design fail or an interviewer reject the answer (a wrong mechanism, a race left open, a wrong number that drives a wrong decision). A missing secondary item is major or minor.
- "verdict": one balanced sentence, what the answer does well and the one most important thing to improve. Always list in "right" what was right when anything was. Direct and respectful; no empty praise, no criticism without a fix. Write in Hebrew; technical terms in English.`;
