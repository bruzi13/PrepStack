// "המבחנים שלי": every submitted test, its score and feedback, and a re-check with the current grader for tests that
// were graded before the grader spec (content/GRADER-SPEC.md).
import { useState } from "react";
import { Link } from "react-router-dom";
import { useLearner, useServices } from "@/app/AppContext";
import { useAsyncData } from "@/app/useAsyncData";
import { ErrorMessage, GradingReviewView, Loading } from "@/components/ui";
import type { TestHistoryItem } from "@/services/StudyService";

const KIND_LABEL: Record<string, string> = { quiz: "מבחן ידע", practical: "מבחן מעשי", architecture: "תכנון", code: "קוד" };

export default function TestHistoryPage() {
  const { user } = useLearner();
  const { study } = useServices();
  const { data: items, error, reload } = useAsyncData(() => study.testHistory(user.id), [study, user.id]);

  if (error) return <div className="page"><ErrorMessage message={error} onRetry={() => void reload()} /></div>;
  if (!items) return <Loading label="טוען…" />;
  const oldGrader = items.filter((item) => item.canRegrade).length;
  return (
    <div className="page">
      <div className="page-head">
        <h1>המבחנים שלי</h1>
        <p className="muted">
          כל מבחן שהגשת, עם הציון והמשוב. {oldGrader > 0 && `${oldGrader} מבחנים נבדקו בבודק הקודם, והם מסומנים. אפשר לבדוק אותם מחדש בבודק החדש.`}
        </p>
      </div>
      {items.length === 0 && <p className="muted">עוד לא הגשת מבחנים.</p>}
      {items.map((item) => <AttemptCard key={item.id} item={item} />)}
    </div>
  );
}

function AttemptCard({ item }: { item: TestHistoryItem }) {
  const { study } = useServices();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<{ busy: boolean; error: string; result?: Awaited<ReturnType<typeof study.regrade>> }>({ busy: false, error: "" });
  const regrade = async () => {
    setState({ busy: true, error: "" });
    try { setState({ busy: false, error: "", result: await study.regrade(item.id) }); setOpen(true); } catch (failure) { setState({ busy: false, error: (failure as Error).message }); }
  };
  const score = state.result?.score ?? item.score;
  const review = state.result?.review ?? item.review;
  const previous = state.result?.previousScore ?? item.previousScore;

  return (
    <div className="card attempt">
      <div className="row wrap">
        <div style={{ flex: 1 }}>
          <b>{item.topicTitle || "שיעור"}</b>
          <div className="muted"><small>{new Date(item.createdAt).toLocaleDateString("he-IL")} · {KIND_LABEL[item.kind] ?? item.kind}</small></div>
        </div>
        <b className="attempt-score">{score}</b>
        {previous !== undefined && previous !== null && <span className="pill">קודם: {previous}</span>}
        {item.canRegrade && !state.result && <span className="pill warn">נבדק בבודק הקודם</span>}
      </div>
      <div className="row wrap">
        {review && <button className="btn small" onClick={() => setOpen(!open)}>{open ? "הסתרת המשוב" : "המשוב"}</button>}
        {item.canRegrade && !state.result && (
          <button className="btn small primary" disabled={state.busy} onClick={() => void regrade()}>{state.busy ? "בודק מחדש…" : "בדיקה מחדש בבודק החדש"}</button>
        )}
        {item.topicId && <Link className="btn small ghost" to={`/lesson/${item.topicId}`}>לשיעור</Link>}
      </div>
      <ErrorMessage message={state.error} />
      {open && review && <GradingReviewView review={review} score={score} extra={review.extra && <small className="muted">{review.extra}</small>} />}
    </div>
  );
}
