// The Guardio interview track: the 4-day sprint, the full track by module, the mock interviews and the cheat sheet.
// Lessons open in the normal lesson page; progress comes from the learner's topics for this track.
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { GUARDIO_INTERVIEW_TYPES, type InterviewType } from "@shared/catalog";
import { GUARDIO_TRACK } from "@shared/tracks/guardio/track";
import type { SprintDay, SprintItem } from "@shared/tracks/types";
import { useLearner, useServices } from "@/app/AppContext";
import { Calendar } from "@/domain/Calendar";
import type { Topic } from "@/domain/Topic";
import type { TrackProgress } from "@/services/TrackService";
import { InterviewService } from "@/services/InterviewService";
import { ErrorMessage, Loading, Markdown, ProgressBar } from "@/components/ui";

const TABS = [["sprint", "Sprint"], ["track", "המסלול המלא"], ["interviews", "סימולציות"], ["cheatsheet", "Cheat Sheet"]] as const;
type TabId = (typeof TABS)[number][0];

const ITEM_ICON: Record<SprintItem["kind"], string> = {
  lesson: "📘", exercise: "✍️", interview: "🎙️", review: "🔁", exam: "🧪", cheatsheet: "📄", break: "☕",
};

export default function GuardioPage() {
  const { user } = useLearner();
  const { tracks } = useServices();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: TabId = (TABS.find(([id]) => id === searchParams.get("tab"))?.[0]) ?? "sprint";
  const [progress, setProgress] = useState<TrackProgress | null>(null);
  const [error, setError] = useState("");

  // Opening the page joins the track (once) and adds lessons that were added to it since; progress is kept.
  useEffect(() => {
    let mounted = true;
    tracks.join(user.id, GUARDIO_TRACK)
      .then((loaded) => mounted && setProgress(loaded))
      .catch((failure: Error) => mounted && setError(failure.message));
    return () => { mounted = false; };
  }, [tracks, user.id]);

  if (error) return <div className="page"><ErrorMessage message={error} /></div>;
  if (!progress) return <Loading label="טוען את המסלול…" />;

  const topics = [...progress.topicsByLesson.values()];
  const studied = topics.filter((topic) => topic.isStudied);
  const averageMastery = studied.length ? Math.round(studied.reduce((sum, topic) => sum + topic.mastery, 0) / studied.length) : 0;
  const exam = progress.topicsByLesson.get(GUARDIO_TRACK.examKey);

  return (
    <div className="page guardio">
      <div className="page-head">
        <h1 dir="ltr" className="track-title">{GUARDIO_TRACK.title}</h1>
        <p className="muted">{GUARDIO_TRACK.subtitle}</p>
      </div>
      <div className="stats">
        <div className="card"><small className="muted">שיעורים שנלמדו</small><div className="stat-value">{studied.length}/{topics.length}</div></div>
        <div className="card"><small className="muted">שליטה ממוצעת</small><div className="stat-value">{studied.length ? averageMastery : "—"}</div></div>
        <div className="card"><small className="muted">מבחן מסכם</small><div className="stat-value">{exam?.lastScore != null ? Math.round(exam.lastScore) : "עוד לא"}</div></div>
      </div>
      <p><Link className="link" to="/tests">המבחנים שלי: ציונים, משוב ובדיקה מחדש ←</Link></p>
      <nav className="track-tabs" aria-label="חלקי המסלול">
        {TABS.map(([id, label]) => (
          <Link key={id} to={`/guardio?tab=${id}`} aria-current={tab === id ? "page" : undefined} onClick={() => setSearchParams({ tab: id })}>{label}</Link>
        ))}
      </nav>
      {tab === "sprint" && <SprintView progress={progress} />}
      {tab === "track" && <TrackView progress={progress} />}
      {tab === "interviews" && <InterviewsView />}
      {tab === "cheatsheet" && <CheatSheetView />}
    </div>
  );
}

function SprintView({ progress }: { progress: TrackProgress }) {
  const today = Calendar.today();
  const firstLesson = GUARDIO_TRACK.sprint.days[0].items.find((item) => item.kind === "lesson");
  const firstTopic = firstLesson?.ref ? progress.topicsByLesson.get(firstLesson.ref) : undefined;
  return <>
    <section className="card">
      <div className="row between"><h3>{GUARDIO_TRACK.sprint.title}</h3>
        {firstTopic && !firstTopic.isStudied && <Link className="btn primary" to={`/lesson/${firstTopic.id}`}>להתחיל: {firstTopic.title}</Link>}</div>
      <p className="muted">{GUARDIO_TRACK.sprint.note}</p>
    </section>
    {GUARDIO_TRACK.sprint.days.map((day) => <SprintDayCard key={day.date} day={day} progress={progress} isToday={day.date === today} />)}
  </>;
}

function SprintDayCard({ day, progress, isToday }: { day: SprintDay; progress: TrackProgress; isToday: boolean }) {
  const studyMinutes = day.items.filter((item) => item.kind !== "break").reduce((sum, item) => sum + item.minutes, 0);
  const lessonTopics = day.items.map((item) => (item.ref ? progress.topicsByLesson.get(item.ref) : undefined)).filter((topic): topic is Topic => !!topic);
  const done = lessonTopics.filter((topic) => topic.isStudied).length;
  return (
    <section className={`card sprint-day ${isToday ? "today" : ""}`} aria-label={day.title}>
      <div className="row between card-head">
        <h3>{day.title} <small className="muted">· {formatDay(day.date)}{isToday ? " · היום" : ""}</small></h3>
        <span className="pill">{Math.floor(studyMinutes / 60)}:{String(studyMinutes % 60).padStart(2, "0")} שעות{lessonTopics.length ? ` · ${done}/${lessonTopics.length}` : ""}</span>
      </div>
      <p className="muted">{day.goal}</p>
      <ul className="list sprint-items">{day.items.map((item, index) => <li key={index}><SprintItemRow item={item} progress={progress} /></li>)}</ul>
    </section>
  );
}

function SprintItemRow({ item, progress }: { item: SprintItem; progress: TrackProgress }) {
  const label = <span><span aria-hidden>{ITEM_ICON[item.kind]} </span>{item.label} <small className="muted">· {item.minutes} דק׳</small></span>;
  const topic = item.ref ? progress.topicsByLesson.get(item.ref) : undefined;
  if (topic) return <Link to={`/lesson/${topic.id}`}>{label}<TopicStatus topic={topic} /></Link>;
  if (item.kind === "interview" && item.ref) return <Link to={`/guardio?tab=interviews#${item.ref}`}>{label}<span className="pill">סימולציה</span></Link>;
  if (item.kind === "review") return <Link to="/practice">{label}<span className="pill">תרגול</span></Link>;
  if (item.kind === "cheatsheet") return <Link to="/guardio?tab=cheatsheet">{label}<span className="pill">דף סיכום</span></Link>;
  return <div className="muted">{label}</div>;
}

function TopicStatus({ topic }: { topic: Topic }) {
  if (topic.isDueForReview()) return <span className="pill warn">לחזרה</span>;
  if (topic.lastScore != null) return <span className={`pill ${topic.masteryLevel.tone}`}>{Math.round(topic.lastScore)}</span>;
  return <span className="pill">{topic.testLabel}</span>;
}

function TrackView({ progress }: { progress: TrackProgress }) {
  return <>{GUARDIO_TRACK.modules.map((module) => (
    <section key={module.id} className="card">
      <h3>{module.title}</h3>
      <p className="muted">{module.why}</p>
      <div className="topics">{module.lessons.map((lessonMeta) => {
        const topic = progress.topicsByLesson.get(lessonMeta.key);
        if (!topic) return null;
        return (
          <Link key={lessonMeta.key} to={`/lesson/${topic.id}`} className="topic">
            <div className="topic-main">
              <b>{lessonMeta.title}</b>
              {lessonMeta.priority === 1 && <span className="pill hot">קריטי לראיון</span>}
              {topic.isDueForReview() && <span className="pill warn">לחזרה</span>}
              <small className="muted">{lessonMeta.description}</small>
              <small className="muted">{topic.testLabel} · {lessonMeta.minutes} דק׳</small>
            </div>
            <div className="topic-side">
              <span className={`pill ${topic.masteryLevel.tone}`}>{topic.masteryLevel.label}</span>
              {topic.isStudied && <ProgressBar value={topic.mastery} />}
            </div>
          </Link>
        );
      })}</div>
    </section>
  ))}</>;
}

function InterviewsView() {
  const { profile } = useLearner();
  const { interviews } = useServices();
  const navigate = useNavigate();
  const [level, setLevel] = useState(profile.targetLevel === "senior" ? "senior" : "mid");
  const [lang, setLang] = useState<string>(profile.interviewLanguage);
  const [startError, setStartError] = useState("");
  const [starting, setStarting] = useState("");

  async function start(type: InterviewType, short: boolean) {
    setStarting(type.id); setStartError("");
    try {
      const interview = await interviews.start(profile, type, { level, lang, company: "security", short });
      navigate(`/interview/${interview.id}`);
    } catch (failure) { setStartError((failure as Error).message); setStarting(""); }
  }

  return <>
    <section className="card">
      <h3>איך הסימולציות עובדות</h3>
      <p>המראיין מציג בעיה בכוונה לא מוגדרת עד הסוף, ומחכה לשאלות ההבהרה שלכם. הוא לא נותן פתרון ולא מציע רכיבים. באמצע הוא משנה דרישה, ואחר כך מאתגר את ה-bottlenecks ואת תרחישי הכשל. בסוף מקבלים כרטיס ציונים לפי קריטריונים, עם ציטוטים ממה שאמרתם ואיך היה אפשר לנסח טוב יותר. נקודות חלשות נכנסות למחברת הטעויות.</p>
      <div className="setup-grid">
        <label>רמה<select value={level} onChange={(event) => setLevel(event.target.value)}>
          <option value="mid">Mid</option><option value="senior">Senior (שאלות המשך קשות יותר)</option>
        </select></label>
        <label>שפת הראיון<select value={lang} onChange={(event) => setLang(event.target.value)}>
          <option value="he">עברית</option><option value="en">English</option>
        </select></label>
      </div>
      <small className="muted">הסימולציות היפותטיות לחלוטין: הן לא מתארות את הארכיטקטורה של Guardio.</small>
    </section>
    <ErrorMessage message={startError} />
    <div className="grid3">{GUARDIO_INTERVIEW_TYPES.map((type) => (
      <section key={type.id} id={type.id} className="card">
        <h3><span aria-hidden>{type.icon} </span>{type.title}</h3>
        <p className="muted">{type.blurb}</p>
        <small className="muted">קריטריונים: {type.rubric.join(" · ")}</small>
        <div className="row">
          <button className="btn primary" disabled={!!starting} onClick={() => start(type, false)}>{starting === type.id ? "פותח…" : `מלא (${type.minutes} דק׳)`}</button>
          <button className="btn" disabled={!!starting} onClick={() => start(type, true)}>קצר ({InterviewService.minutesFor(type, true)} דק׳)</button>
        </div>
      </section>
    ))}</div>
  </>;
}

function CheatSheetView() {
  return <>
    <section className="card row between">
      <p className="muted">דף אחד לקרוא ביום שלפני הראיון ובבוקר שלו. קראו פעם אחת בשקט ופעם שנייה בקול.</p>
      <button className="btn" onClick={() => window.print()}>הדפסה</button>
    </section>
    {GUARDIO_TRACK.cheatSheet.map((section) => (
      <section key={section.title} className="card cheat"><h3>{section.title}</h3><Markdown>{section.md}</Markdown></section>
    ))}
  </>;
}

/** "2026-12-01" → "1.12" */
function formatDay(isoDate: string): string {
  const [, month, day] = isoDate.split("-");
  return `${Number(day)}.${Number(month)}`;
}
