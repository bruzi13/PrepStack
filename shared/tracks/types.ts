// Authored tracks: courses written in advance (no AI generation), served through the normal lesson, test and
// progress flow. A track's lessons become ordinary topics in the learner's plan, keyed by `topic_key`.
import type { TopicKind } from "../catalog";

/** Every authored lesson's topic_key starts with this, so the server knows to serve it from the library. */
export const AUTHORED_KEY_PREFIX = "authored/";

export interface TrackLesson {
  /** Stable id inside the track; the topic_key is `authored/<track>/<key>`. Never rename one: progress hangs on it. */
  key: string;
  title: string;
  description: string;
  kind: TopicKind;
  minutes: number;
  /** 1 = must know for the interview. */
  priority: 1 | 2 | 3;
}

export interface TrackModule { id: string; title: string; why: string; lessons: TrackLesson[] }

export type SprintItemKind = "lesson" | "exercise" | "interview" | "review" | "exam" | "cheatsheet" | "break";

export interface SprintItem {
  kind: SprintItemKind;
  label: string;
  minutes: number;
  /** A lesson key, or an interview type id. */
  ref?: string;
}

export interface SprintDay { date: string; title: string; goal: string; items: SprintItem[] }

export interface CheatSection { title: string; md: string }

export interface AuthoredTrack {
  id: string;
  /** Stored as the topics' `track` column. */
  trackColumn: "guardio";
  title: string;
  subtitle: string;
  modules: TrackModule[];
  sprint: { title: string; note: string; days: SprintDay[] };
  /** Interview type ids from the catalog. */
  interviews: string[];
  /** Lesson key of the final exam. */
  examKey: string;
  cheatSheet: CheatSection[];
}

export const authoredKey = (trackId: string, lessonKey: string) => `${AUTHORED_KEY_PREFIX}${trackId}/${lessonKey}`;

export function isAuthoredKey(topicKey: string | null | undefined): boolean {
  return !!topicKey && topicKey.startsWith(AUTHORED_KEY_PREFIX);
}

/** "authored/guardio/rl-algorithms" → { trackId: "guardio", lessonKey: "rl-algorithms" } */
export function parseAuthoredKey(topicKey: string): { trackId: string; lessonKey: string } | null {
  if (!isAuthoredKey(topicKey)) return null;
  const [trackId, lessonKey] = topicKey.slice(AUTHORED_KEY_PREFIX.length).split("/");
  return trackId && lessonKey ? { trackId, lessonKey } : null;
}
