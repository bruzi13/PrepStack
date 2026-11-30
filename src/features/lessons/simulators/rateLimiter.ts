// The logic behind the rate-limiter simulator: Fixed Window and Token Bucket on a simulated clock (seconds).
// Pure functions, so the lesson's claims ("Fixed Window lets through twice the limit at the boundary") are tested.

export type Algorithm = "fixed" | "bucket";

export interface LimiterConfig {
  /** Fixed Window: requests allowed per window. */
  limit: number;
  windowSeconds: number;
  /** Token Bucket: bucket size (the burst) and tokens added per second (the average rate). */
  capacity: number;
  refillPerSecond: number;
}

/** Scaled down so a learner can click through it: 10 requests per 10 seconds, or a bucket of 5 refilled at 1/s. */
export const DEMO_CONFIG: LimiterConfig = { limit: 10, windowSeconds: 10, capacity: 5, refillPerSecond: 1 };

export interface LimiterState {
  algorithm: Algorithm;
  now: number;
  windowStart: number;
  count: number;
  tokens: number;
  lastRefill: number;
  /** Every request so far, with whether it was allowed. */
  log: { at: number; allowed: boolean }[];
}

export const initialState = (algorithm: Algorithm, config = DEMO_CONFIG): LimiterState =>
  ({ algorithm, now: 0, windowStart: 0, count: 0, tokens: config.capacity, lastRefill: 0, log: [] });

/** Move the clock forward. */
export function advance(state: LimiterState, seconds: number): LimiterState {
  return { ...state, now: Math.round((state.now + seconds) * 10) / 10 };
}

/** Send one request at the current time. */
export function send(state: LimiterState, config = DEMO_CONFIG): LimiterState {
  if (state.algorithm === "fixed") {
    const windowStart = Math.floor(state.now / config.windowSeconds) * config.windowSeconds;
    const count = windowStart === state.windowStart ? state.count : 0;     // a new window starts from zero
    const allowed = count < config.limit;
    return { ...state, windowStart, count: allowed ? count + 1 : count, log: [...state.log, { at: state.now, allowed }] };
  }
  const tokens = Math.min(config.capacity, state.tokens + (state.now - state.lastRefill) * config.refillPerSecond);
  const allowed = tokens >= 1;
  return { ...state, tokens: allowed ? tokens - 1 : tokens, lastRefill: state.now, log: [...state.log, { at: state.now, allowed }] };
}

export const sendMany = (state: LimiterState, count: number, config = DEMO_CONFIG) =>
  Array.from({ length: count }).reduce<LimiterState>((current) => send(current, config), state);

/** How many requests got through in the last `seconds` (a sliding view, whatever the algorithm counts). */
export function allowedInLast(state: LimiterState, seconds: number): number {
  return state.log.filter((entry) => entry.allowed && entry.at > state.now - seconds && entry.at <= state.now).length;
}

/** The most requests allowed in any `seconds`-long span so far: shows the Fixed Window boundary burst. */
export function worstSpan(state: LimiterState, seconds: number): number {
  const allowed = state.log.filter((entry) => entry.allowed).map((entry) => entry.at);
  return allowed.reduce((best, start) => Math.max(best, allowed.filter((at) => at >= start && at < start + seconds).length), 0);
}
