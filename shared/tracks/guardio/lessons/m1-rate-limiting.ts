// Module 1: Rate Limiting. The topic the recruiter named, so it gets the most depth.
// Every lesson is written to the lesson standard (shared/lessonStandard.ts), one file per lesson in ./m1.
import type { LessonContent } from "../../../../src/domain/records";
import { RL_ALGORITHMS } from "./m1/rl-algorithms";
import { RL_DESIGN } from "./m1/rl-design";
import { RL_DISTRIBUTED } from "./m1/rl-distributed";
import { RL_SCALE_FAILURE } from "./m1/rl-scale-failure";
import { RL_WHY } from "./m1/rl-why";

export const M1_LESSONS: Record<string, LessonContent> = {
  "rl-why": RL_WHY,
  "rl-algorithms": RL_ALGORITHMS,
  "rl-distributed": RL_DISTRIBUTED,
  "rl-scale-failure": RL_SCALE_FAILURE,
  "rl-design": RL_DESIGN,
};
