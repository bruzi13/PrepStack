// Module 5: the system design method, defending a design, and the final exam.
// The two lessons are written to the lesson standard (shared/lessonStandard.ts); the exam tests the whole track.
import type { LessonContent } from "../../../../src/domain/records";
import { FINAL_EXAM } from "./m5/final-exam";
import { SD_DEFEND } from "./m5/sd-defend";
import { SD_METHOD } from "./m5/sd-method";

export const M5_LESSONS: Record<string, LessonContent> = {
  "sd-method": SD_METHOD,
  "sd-defend": SD_DEFEND,
  "final-exam": FINAL_EXAM,
};
