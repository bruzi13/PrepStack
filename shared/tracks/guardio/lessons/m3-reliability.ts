// Module 3: Reliability.
// Every lesson is written to the lesson standard (shared/lessonStandard.ts), one file per lesson in ./m3.
import type { LessonContent } from "../../../../src/domain/records";
import { REL_DESIGN } from "./m3/rel-design";
import { REL_QUEUES } from "./m3/rel-queues";
import { REL_RESILIENCE } from "./m3/rel-resilience";
import { REL_RETRIES } from "./m3/rel-retries";

export const M3_LESSONS: Record<string, LessonContent> = {
  "rel-queues": REL_QUEUES,
  "rel-retries": REL_RETRIES,
  "rel-resilience": REL_RESILIENCE,
  "rel-design": REL_DESIGN,
};
