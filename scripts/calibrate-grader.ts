// Runs the real grader on the calibration set (scripts/grader-calibration) and checks each score against its
// expected range (content/GRADER-SPEC.md, section 7). Run before changing the grader's prompt.
//
//   npm run calibrate:grader              one run
//   npm run calibrate:grader -- --twice   two runs, to see how consistent the grader is
//
// Needs ANTHROPIC_API_KEY in your environment (the same key the site uses). Each run costs one grader call per case.
import { grade } from "../netlify/functions/_lib/jobs";
import { lessonScope, scoreByLevels } from "../netlify/functions/_services/gradingService";
import { authoredTrackLessons } from "../shared/tracks/authored";
import { MODULE_1_CASES, type CalibrationCase } from "./grader-calibration/module1";
import { MODULE_1_EXERCISES } from "./grader-calibration/module1-exercises";

/** The grader input for one case, exactly as the grading service builds it. */
export function graderInput(item: CalibrationCase) {
  const lesson = authoredTrackLessons("guardio")[item.lesson];
  if (!lesson) throw new Error(`no lesson ${item.lesson}`);
  return {
    kind: "practical",
    topic: { title: lesson.title },
    profile: { level: "mid", role_title: "Backend developer" },
    lesson: lessonScope(lesson as never),
    test: MODULE_1_EXERCISES[item.lesson],
    submission: { answer: item.answer },
  };
}

async function main() {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("ANTHROPIC_API_KEY is not set. Set it in your own terminal, then run again.");
    process.exit(2);
  }
  const runs = process.argv.includes("--twice") ? 2 : 1;
  let failures = 0;
  for (const item of MODULE_1_CASES) {
    const scores: number[] = [];
    for (let run = 0; run < runs; run++) {
      const review = scoreByLevels("practical", await grade(graderInput(item)));
      scores.push(Number(review.score));
      if (run === 0) console.log(`  levels: ${(review.dimensions ?? []).map((d: { level?: number }) => d.level).join(" ")}`);
    }
    const [min, max] = item.expected;
    const ok = scores.every((score) => score >= min && score <= max);
    if (!ok) failures++;
    console.log(`${ok ? "OK  " : "FAIL"} ${item.id.padEnd(40)} ${scores.join(" / ").padEnd(10)} expected ${min}-${max}`);
  }
  console.log(failures ? `\n${failures} of ${MODULE_1_CASES.length} out of range.` : `\nAll ${MODULE_1_CASES.length} in range.`);
  process.exit(failures ? 1 : 0);
}

if (process.argv[1]?.includes("calibrate-grader")) void main();
