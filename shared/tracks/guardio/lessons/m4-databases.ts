// Module 4: Databases under load.
// Every lesson is written to the lesson standard (shared/lessonStandard.ts), one file per lesson in ./m4.
import type { LessonContent } from "../../../../src/domain/records";
import { DB_DESIGN } from "./m4/db-design";
import { DB_MODELING } from "./m4/db-modeling";
import { DB_SCALE } from "./m4/db-scale";
import { DB_TRANSACTIONS } from "./m4/db-transactions";

export const M4_LESSONS: Record<string, LessonContent> = {
  "db-modeling": DB_MODELING,
  "db-transactions": DB_TRANSACTIONS,
  "db-scale": DB_SCALE,
  "db-design": DB_DESIGN,
};
