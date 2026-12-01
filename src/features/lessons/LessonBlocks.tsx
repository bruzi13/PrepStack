// The teaching part of a lesson: text, examples, diagrams, and the interactive blocks of the lesson standard
// (content/LESSON-STANDARD.md, part 2b): try-again questions with hints, predictions, advancing steps, find-the-bug,
// explain-in-your-own-words, simulators, scenarios and interview flashcards.
import { Suspense, useState } from "react";
import { lazyPage } from "@/app/lazyPage";
import type { LessonBlock } from "@/domain/records";
import { Diagram, Loading, Markdown } from "@/components/ui";

const Simulator = lazyPage(() => import("./simulators/Simulator"));

/** After this many wrong tries the learner may reveal the answer. */
const TRIES_BEFORE_REVEAL = 2;

export function LessonBlockView({ block }: { block: LessonBlock }) {
  switch (block.type) {
    case "check": return <div className="card check"><TryAgainQuestion block={block} label={block.title || "בדיקת הבנה"} /></div>;
    case "predict": return <div className="card predict"><Prediction block={block} /></div>;
    case "bug": return <div className="card bug"><TryAgainQuestion block={block} label={block.title || "מצא את הבאג"} code /></div>;
    case "steps": return <StepsBlock block={block} />;
    case "explain": return <ExplainBlock block={block} />;
    case "sim": return (
      <div className="card sim">
        <h3>{block.title}</h3>
        <Markdown>{block.md}</Markdown>
        <Suspense fallback={<Loading label="טוען הדמיה…" />}><Simulator id={block.sim ?? ""} /></Suspense>
      </div>
    );
    case "scenario": return <ScenarioBlock block={block} />;
    case "unit": return <div className="unit-break" role="separator"><span>{block.title}</span><small className="muted">נקודת עצירה טובה. השיעור נשמר, ואפשר לחזור ולהמשיך מכאן.</small></div>;
    case "flashcards": return (
      <div className="card">
        <h3>{block.title || "כרטיסיות"}</h3>
        <p className="muted">ענה בקול או בראש, ורק אז פתח את התשובה.</p>
        <div className="cards">{block.cards.map((card, index) => <Flashcard key={index} question={card.q} answer={card.a} />)}</div>
      </div>
    );
    default: if (block.deep) return (
      <details className="card block deep">
        <summary><b>להעמקה (לא במבחן){block.title ? `: ${block.title}` : ""}</b></summary>
        <Markdown>{block.md}</Markdown>
      </details>
    );
    return (
      <div className={`card block ${block.type}`}>
        {block.title && <h3>{block.title}</h3>}
        {block.type === "diagram" && block.mermaid && <Diagram code={block.mermaid} />}
        <Markdown>{block.md}</Markdown>
      </div>
    );
  }
}

/**
 * A question you answer until you get it right: a wrong pick shows why that option is wrong and is struck out, and you
 * try again. After a couple of misses you may reveal the answer. The explanation appears once it is solved.
 */
function TryAgainQuestion({ block, label, code = false }: { block: LessonBlock; label: string; code?: boolean }) {
  const [wrongPicks, setWrongPicks] = useState<number[]>([]);
  const [lastWrong, setLastWrong] = useState<number | null>(null);
  const [solved, setSolved] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const done = solved || revealed;

  function pick(index: number) {
    if (done || wrongPicks.includes(index)) return;
    if (index === block.answer) { setSolved(true); setLastWrong(null); return; }
    setWrongPicks([...wrongPicks, index]);
    setLastWrong(index);
  }

  const optionClass = (index: number) => {
    if (done && index === block.answer) return "option right";
    if (wrongPicks.includes(index)) return "option wrong";
    return "option";
  };
  const hint = lastWrong != null ? block.hints?.[lastWrong]?.trim() : "";

  return <>
    <small className="muted">{label}</small>
    {code && block.md && <Markdown>{block.md}</Markdown>}
    <p className="q-title">{block.question}</p>
    <div className={`options ${code ? "code-lines" : ""}`}>{block.options.map((option, index) => (
      <button key={index} disabled={done || wrongPicks.includes(index)} className={optionClass(index)} onClick={() => pick(index)}>
        {code ? <code dir="ltr">{option}</code> : option}
      </button>
    ))}</div>
    {!done && lastWrong != null && <div className="explain bad">
      <b>לא.</b> {hint || "התשובה הזאת לא נכונה. חשוב שוב על מה שקורה בפועל."} <span className="muted">נסה שוב.</span>
      {wrongPicks.length >= TRIES_BEFORE_REVEAL && <div><button className="btn small" onClick={() => setRevealed(true)}>הצג את התשובה</button></div>}
    </div>}
    {done && <div className={`explain ${solved ? "good" : "bad"}`}>
      {solved ? (wrongPicks.length ? "נכון, אחרי תיקון. " : "נכון. ") : "התשובה: "}{block.explain}
    </div>}
  </>;
}

/** Commit to a guess before the explanation; whatever you pick, you then see what really happens and why. */
function Prediction({ block }: { block: LessonBlock }) {
  const [picked, setPicked] = useState<number | null>(null);
  const answered = picked != null, correct = picked === block.answer;
  return <>
    <small className="muted">{block.title || "נחש לפני שנמשיך"}</small>
    <p className="q-title">{block.question}</p>
    <div className="options">{block.options.map((option, index) => (
      <button key={index} disabled={answered}
        className={`option ${answered && index === block.answer ? "right" : answered && index === picked ? "wrong" : ""}`}
        onClick={() => setPicked(index)}>{option}</button>
    ))}</div>
    {!answered && <small className="muted">אין ציון כאן. הניחוש עוזר לך לראות אם האינטואיציה שלך נכונה.</small>}
    {answered && <div className={`explain ${correct ? "good" : "bad"}`}>
      {correct ? "ניחשת נכון. " : "האינטואיציה הזאת נפוצה, אבל זה לא מה שקורה. "}
      {!correct && picked != null && block.hints?.[picked] && <>{block.hints[picked]} </>}
      {block.explain}
    </div>}
  </>;
}

/** A diagram or a story advanced one stage at a time. */
function StepsBlock({ block }: { block: LessonBlock }) {
  const stages = block.stages ?? [];
  const [index, setIndex] = useState(0);
  const stage = stages[index];
  if (!stage) return null;
  return (
    <div className="card steps">
      <h3>{block.title} <small className="muted">שלב {index + 1}/{stages.length}</small></h3>
      <h4>{stage.title}</h4>
      {stage.mermaid && <Diagram code={stage.mermaid} />}
      <Markdown>{stage.md}</Markdown>
      <div className="row">
        <button className="btn small" disabled={index === 0} onClick={() => setIndex(index - 1)}>→ הקודם</button>
        {index + 1 < stages.length
          ? <button className="btn small primary" onClick={() => setIndex(index + 1)}>הבא ←</button>
          : <button className="btn small" onClick={() => setIndex(0)}>מההתחלה</button>}
      </div>
    </div>
  );
}

/** Write your own explanation first; then compare it with the ideas it should hold and a model explanation. */
function ExplainBlock({ block }: { block: LessonBlock }) {
  const [draft, setDraft] = useState("");
  const [compared, setCompared] = useState(false);
  const [checked, setChecked] = useState<number[]>([]);
  const ideas = block.ideas ?? [];
  const toggle = (index: number) => setChecked(checked.includes(index) ? checked.filter((other) => other !== index) : [...checked, index]);
  return (
    <div className="card explain-yourself">
      <h3>{block.title || "הסבר במילים שלך"}</h3>
      <p className="q-title">{block.question}</p>
      <textarea dir="auto" rows={5} value={draft} onChange={(event) => setDraft(event.target.value)}
        placeholder="כתוב כאילו אתה מסביר למהנדס שלא מכיר את הנושא. כמה משפטים מספיקים." />
      {!compared
        ? <button className="btn primary" disabled={draft.trim().length < 30} onClick={() => setCompared(true)}>השווה להסבר לדוגמה</button>
        : <>
          <h4>סמן אילו רעיונות ההסבר שלך כולל:</h4>
          <div className="ideas">{ideas.map((idea, index) => (
            <label key={index} className="check-row"><input type="checkbox" checked={checked.includes(index)} onChange={() => toggle(index)} />{idea}</label>
          ))}</div>
          <p className="muted">{checked.length}/{ideas.length} רעיונות. {checked.length < ideas.length ? "את מה שלא סימנת, קרא שוב בשיעור לפני המבחן." : "הסבר שלם."}</p>
          <details open><summary>הסבר לדוגמה</summary><Markdown>{block.md}</Markdown></details>
        </>}
    </div>
  );
}

function ScenarioBlock({ block }: { block: LessonBlock }) {
  const [stepIndex, setStepIndex] = useState(0);
  const [pickedChoice, setPickedChoice] = useState<number | null>(null);
  const step = block.steps[stepIndex];
  if (!step) return null;
  const chosen = pickedChoice != null ? step.choices[pickedChoice] : null;
  const hasNextStep = stepIndex + 1 < block.steps.length;
  return (
    <div className="card scenario">
      <h3>{block.title || "תרחיש"} <small className="muted">שלב {stepIndex + 1}/{block.steps.length}</small></h3>
      <p>{step.situation}</p>
      <div className="options">{step.choices.map((choice, index) => (
        <button key={index} disabled={pickedChoice != null} className={`option ${pickedChoice === index ? (choice.good ? "right" : "wrong") : ""}`} onClick={() => setPickedChoice(index)}>{choice.label}</button>
      ))}</div>
      {chosen && <div className={`explain ${chosen.good ? "good" : "bad"}`}>{chosen.outcome}
        <div className="row">
          {!chosen.good && <button className="btn small" onClick={() => setPickedChoice(null)}>נסו בחירה אחרת</button>}
          {hasNextStep && <button className="btn small primary" onClick={() => { setStepIndex(stepIndex + 1); setPickedChoice(null); }}>המשך</button>}
        </div>
      </div>}
    </div>
  );
}

function Flashcard({ question, answer }: { question: string; answer: string }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <button className={`flash ${revealed ? "open" : ""}`} onClick={() => setRevealed(!revealed)}>
      <b>{question}</b>{revealed ? <span>{answer}</span> : <small className="muted">הצגת תשובה</small>}
    </button>
  );
}
