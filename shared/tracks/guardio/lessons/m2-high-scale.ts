// Module 2: High Scale Architecture.
// Every lesson is written to the lesson standard (shared/lessonStandard.ts), one file per lesson in ./m2.
import type { LessonContent } from "../../../../src/domain/records";
import { HS_CACHING } from "./m2/hs-caching";
import { HS_DESIGN } from "./m2/hs-design";
import { HS_LATENCY_CAPACITY } from "./m2/hs-latency-capacity";
import { HS_OVERLOAD } from "./m2/hs-overload";
import { HS_SCALING_LB } from "./m2/hs-scaling-lb";

export const M2_LESSONS: Record<string, LessonContent> = {
  "hs-latency-capacity": HS_LATENCY_CAPACITY,
  "hs-scaling-lb": HS_SCALING_LB,
  "hs-caching": HS_CACHING,
  "hs-overload": HS_OVERLOAD,
  "hs-design": HS_DESIGN,
};
