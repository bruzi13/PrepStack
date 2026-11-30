// Fixed Window against Token Bucket, on a clock the learner controls: send requests, move time, and watch what gets
// through. The "worst 10 seconds" counter turns red when a limiter lets through more than its limit in a sliding span.
import { useState } from "react";
import { advance, allowedInLast, DEMO_CONFIG, initialState, send, sendMany, worstSpan, type Algorithm } from "./rateLimiter";

const ALGORITHMS: [Algorithm, string][] = [["fixed", "Fixed Window: עד 10 בקשות בכל 10 שניות"], ["bucket", "Token Bucket: דלי של 5, מתמלא ב-1 בשנייה"]];

export function RateLimiterSimulator() {
  const [state, setState] = useState(() => initialState("fixed"));
  const config = DEMO_CONFIG;
  const span = config.windowSeconds;
  const worst = worstSpan(state, span);
  const recent = state.log.slice(-14);

  const choose = (algorithm: Algorithm) => setState(initialState(algorithm));
  /** Jump to just before a window boundary, the moment where Fixed Window misbehaves. */
  const toBoundary = () => setState((current) => ({ ...current, now: Math.floor(current.now / span) * span + span - 0.5 }));

  return (
    <div className="simulator">
      <div className="seg">{ALGORITHMS.map(([algorithm, label]) => (
        <button key={algorithm} className={state.algorithm === algorithm ? "on" : ""} onClick={() => choose(algorithm)}>{label}</button>
      ))}</div>

      <div className="sim-state">
        <div><small className="muted">שעון</small><b dir="ltr">{state.now.toFixed(1)}s</b></div>
        {state.algorithm === "fixed"
          ? <div><small className="muted">מונה בחלון הנוכחי</small><b dir="ltr">{state.windowStart === Math.floor(state.now / span) * span ? state.count : 0} / {config.limit}</b></div>
          : <div><small className="muted">אסימונים בדלי (אחרי מילוי)</small><b dir="ltr">{Math.min(config.capacity, state.tokens + (state.now - state.lastRefill) * config.refillPerSecond).toFixed(1)} / {config.capacity}</b></div>}
        <div><small className="muted">עברו ב-10 השניות האחרונות</small><b dir="ltr">{allowedInLast(state, span)}</b></div>
        <div className={worst > config.limit ? "sim-alert" : ""}><small className="muted">הכי הרבה שעברו בחלון נע של 10 שניות</small>
          <b dir="ltr">{worst}{worst > config.limit ? " (מעל ההגבלה!)" : ""}</b></div>
      </div>

      <div className="row wrap">
        <button className="btn small primary" onClick={() => setState(send(state))}>שלח בקשה</button>
        <button className="btn small" onClick={() => setState(sendMany(state, 10))}>שלח 10 בבת אחת</button>
        <button className="btn small" onClick={() => setState(advance(state, 1))}>+1 שנייה</button>
        <button className="btn small" onClick={() => setState(advance(state, 0.5))}>+0.5 שנייה</button>
        {state.algorithm === "fixed" && <button className="btn small" onClick={toBoundary}>קפוץ לחצי שנייה לפני סוף החלון</button>}
        <button className="btn small ghost" onClick={() => setState(initialState(state.algorithm))}>איפוס</button>
      </div>

      <div className="sim-log" aria-label="הבקשות האחרונות">
        {recent.length === 0 && <small className="muted">עוד לא נשלחו בקשות.</small>}
        {recent.map((entry, index) => (
          <span key={index} className={`sim-req ${entry.allowed ? "ok" : "no"}`} title={`${entry.at.toFixed(1)}s`}>
            <span dir="ltr">{entry.at.toFixed(1)}s</span> {entry.allowed ? "עברה" : "429"}
          </span>
        ))}
      </div>
    </div>
  );
}
