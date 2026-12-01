// The end-of-lesson tests. Each collects the learner's submission; the server grades it.
import { useRef, useState } from "react";
import { ArchitectureDiagram } from "@/domain/ArchitectureDiagram";
import type { ArchitectureCanvas, ArchitectureTest, LessonTest, PracticalTest, ShortQuestion } from "@/domain/records";
import { ArchCanvas } from "@/components/ArchCanvas";
import { Markdown } from "@/components/ui";

const MIN_DESIGN_COMPONENTS = 2;

/** About 45 seconds per multiple-choice question and 90 per short answer, rounded to 5 minutes. */
const estimatedMinutes = (choiceCount: number, shortCount: number) => Math.max(5, Math.round((choiceCount * 0.75 + shortCount * 1.5) / 5) * 5);
const MIN_PRACTICAL_ANSWER_LENGTH = 20;

/** Short answers: one decision and its reason, in one to three sentences each. */
function ShortAnswers({ questions, answers, onChange }: { questions: ShortQuestion[]; answers: string[]; onChange: (answers: string[]) => void }) {
  return (
    <div className="card">
      <p className="q-title">שאלות קצרות</p>
      <p className="muted">ענו במשפט עד שלושה: מה הייתם עושים ולמה. לא צריך לפרט מעבר למה שנשאל, ולא צריך קוד.</p>
      {questions.map((question, index) => (
        <label key={index} className="short-q">
          <span>{index + 1}. {question.question}</span>
          <textarea dir="auto" rows={3} value={answers[index] ?? ""} onChange={(event) => onChange(answers.map((answer, at) => (at === index ? event.target.value : answer)))} placeholder="תשובה קצרה…" />
        </label>
      ))}
    </div>
  );
}

export function QuizTest({ test, onSubmit }: { test: LessonTest; onSubmit: (answers: number[], openAnswer: string, exercise: string, short: string[]) => void }) {
  const [answers, setAnswers] = useState<number[]>(() => test.quiz.map(() => -1));
  const [openAnswer, setOpenAnswer] = useState("");
  const [exercise, setExercise] = useState("");
  const [shortAnswers, setShortAnswers] = useState<string[]>(() => (test.short ?? []).map(() => ""));
  const hasShort = Boolean(test.short?.length);
  const hasExercise = Boolean(test.practical?.task);
  const allAnswered = answers.every((answer) => answer >= 0);
  const choose = (questionIndex: number, optionIndex: number) =>
    setAnswers((current) => current.map((answer, index) => (index === questionIndex ? optionIndex : answer)));
  return (
    <div>
      {hasExercise && <p className="muted">שלושה חלקים: שאלות אמריקאיות (20%), הסבר במילים שלך (40%) ותרגיל יישום (40%).</p>}
      {hasShort && <p className="muted">שני חלקים: {test.quiz.length} שאלות אמריקאיות (50%) ו-{test.short!.length} שאלות קצרות (50%). בערך {estimatedMinutes(test.quiz.length, test.short!.length)} דקות.</p>}
      {test.quiz.map((question, questionIndex) => (
        <div key={questionIndex} className="card">
          <p className="q-title">{questionIndex + 1}. {question.question}</p>
          <div className="options">{question.options.map((option, optionIndex) => (
            <button key={optionIndex} className={`option ${answers[questionIndex] === optionIndex ? "on" : ""}`} onClick={() => choose(questionIndex, optionIndex)}>{option}</button>
          ))}</div>
        </div>
      ))}
      {test.open_question && <div className="card">
        <p className="q-title">{hasExercise ? "חלק ב, " : ""}הסבר במילים שלך{hasExercise ? " (40%)" : ""}</p>
        <Markdown>{test.open_question}</Markdown>
        <p className="muted">ענה כמו למראיין: מה קורה, למה, ומה המחיר. מונחים בלי הסבר לא מקבלים ניקוד.</p>
        <textarea dir="auto" rows={8} value={openAnswer} onChange={(event) => setOpenAnswer(event.target.value)} placeholder="התשובה שלך…" />
      </div>}
      {hasExercise && <div className="card">
        <p className="q-title">חלק ג, תרגיל יישום (40%)</p>
        <Markdown>{test.practical.task}</Markdown>
        {test.practical.deliverable && <p className="muted">מה להגיש: {test.practical.deliverable}</p>}
        <textarea dir="auto" rows={12} value={exercise} onChange={(event) => setExercise(event.target.value)} placeholder="התכנון או הפתרון שלך…" />
      </div>}
      {hasShort && <ShortAnswers questions={test.short!} answers={shortAnswers} onChange={setShortAnswers} />}
      <button className="btn primary big" disabled={!allAnswered} onClick={() => onSubmit(answers, openAnswer, exercise, shortAnswers)}>הגשה</button>
    </div>
  );
}

export function ArchitectureTestView({ test, shortQuestions = [], onSubmit }: { test: ArchitectureTest; shortQuestions?: ShortQuestion[]; onSubmit: (canvas: ArchitectureCanvas, short: string[]) => void }) {
  const canvas = useRef<ArchitectureCanvas>(ArchitectureDiagram.empty());
  const [componentCount, setComponentCount] = useState(0);
  const [shortAnswers, setShortAnswers] = useState<string[]>(() => shortQuestions.map(() => ""));
  return (
    <div>
      <div className="card">
        <p className="q-title">{test.prompt}</p>
        <div className="grid2">
          <div><h4>דרישות</h4><ul>{test.requirements.map((requirement, index) => <li key={index}>{requirement}</li>)}</ul></div>
          {test.constraints.length > 0 && <div><h4>אילוצים</h4><ul>{test.constraints.map((constraint, index) => <li key={index}>{constraint}</li>)}</ul></div>}
        </div>
        <small className="muted">קריטריונים: {test.rubric.map((criterion) => criterion.dimension).join(" · ")}</small>
      </div>
      <div className="card">
        <ArchCanvas value={canvas.current} onChange={(updated) => { canvas.current = updated; setComponentCount(updated.nodes.length); }} />
      </div>
      {shortQuestions.length > 0 && <ShortAnswers questions={shortQuestions} answers={shortAnswers} onChange={setShortAnswers} />}
      <button className="btn primary big" disabled={componentCount < MIN_DESIGN_COMPONENTS} onClick={() => onSubmit(canvas.current, shortAnswers)}>הגשת התכנון לביקורת</button>
    </div>
  );
}

export function PracticalTestView({ test, onSubmit }: { test: PracticalTest; onSubmit: (answer: string) => void }) {
  const [answer, setAnswer] = useState("");
  return (
    <div>
      <div className="card">
        <Markdown>{test.task}</Markdown>
        <p><b>מה להגיש:</b> {test.deliverable}</p>
        <small className="muted">קריטריונים: {test.rubric.join(" · ")}</small>
      </div>
      <div className="card"><textarea dir="auto" className="mono" rows={14} value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="התשובה שלך…" /></div>
      <button className="btn primary big" disabled={answer.trim().length < MIN_PRACTICAL_ANSWER_LENGTH} onClick={() => onSubmit(answer)}>הגשה לביקורת</button>
    </div>
  );
}
