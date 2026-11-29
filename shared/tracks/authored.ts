// The library of authored lessons, looked up by topic_key. Imported by the server (lesson start) and by the
// demo engine; the browser loads it lazily, so the lesson text is not in the main bundle.
import type { LessonContent } from "../../src/domain/records";
import { M1_LESSONS } from "./guardio/lessons/m1-rate-limiting";
import { M2_LESSONS } from "./guardio/lessons/m2-high-scale";
import { M3_LESSONS } from "./guardio/lessons/m3-reliability";
import { M4_LESSONS } from "./guardio/lessons/m4-databases";
import { M5_LESSONS } from "./guardio/lessons/m5-system-design";
import { parseAuthoredKey } from "./types";

const LIBRARY: Record<string, Record<string, LessonContent>> = {
  guardio: { ...M1_LESSONS, ...M2_LESSONS, ...M3_LESSONS, ...M4_LESSONS, ...M5_LESSONS },
};

/** The authored lesson for a topic_key such as "authored/guardio/rl-algorithms", or null. */
export function authoredLesson(topicKey: string | null | undefined): LessonContent | null {
  const parsed = topicKey ? parseAuthoredKey(topicKey) : null;
  return parsed ? LIBRARY[parsed.trackId]?.[parsed.lessonKey] ?? null : null;
}

/** All lessons of a track, keyed by lesson key (for tests and checks). */
export const authoredTrackLessons = (trackId: string): Record<string, LessonContent> => LIBRARY[trackId] ?? {};
