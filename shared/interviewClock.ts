// The mock-interview clock, computed the same way by the server (the source of truth) and the browser (the display).
// The start and end times come from the database (prep_interviews.created_at and ends_at, fixed by a trigger), so
// neither a page reload nor the browser's own clock changes how much time is left.

/** After the end time, how long the server still lets the candidate finish a sentence before it closes the interview. */
export const TIME_UP_GRACE_SECONDS = 90;

export interface InterviewClock {
  elapsedMinutes: number;
  totalMinutes: number;
  secondsLeft: number;
  /** The planned time has passed. */
  over: boolean;
  /** Past the end and the grace period: the server closes the interview on the next message. */
  overWithGrace: boolean;
}

export function interviewClock(createdAt: string, endsAt: string | null | undefined, plannedMinutes: number, now = Date.now()): InterviewClock {
  const start = Date.parse(createdAt);
  const parsedEnd = endsAt ? Date.parse(endsAt) : NaN;
  const end = Number.isFinite(parsedEnd) ? parsedEnd : start + plannedMinutes * 60_000;
  if (!Number.isFinite(start)) {
    return { elapsedMinutes: 0, totalMinutes: plannedMinutes, secondsLeft: plannedMinutes * 60, over: false, overWithGrace: false };
  }
  const secondsLeft = Math.max(0, Math.round((end - now) / 1000));
  return {
    elapsedMinutes: Math.max(0, (now - start) / 60_000),
    totalMinutes: Math.max(1, (end - start) / 60_000),
    secondsLeft,
    over: secondsLeft === 0,
    overWithGrace: now > end + TIME_UP_GRACE_SECONDS * 1000,
  };
}
