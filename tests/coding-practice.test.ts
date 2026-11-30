import { describe, expect, it } from "vitest";
import { testTypeFor, wantsCodingPractice } from "../shared/catalog";
import { lessonAbout } from "../netlify/functions/_lib/jobs";

describe("coding exercises are opt-in", () => {
  it("only an explicit yes turns them on", () => {
    expect(wantsCodingPractice({ coding_practice: "yes" })).toBe(true);
    expect(wantsCodingPractice({ coding_practice: "no" })).toBe(false);
    expect(wantsCodingPractice({})).toBe(false);
    expect(wantsCodingPractice(null)).toBe(false);
  });

  it("without them a coding topic gets a written exercise, and other kinds keep their test", () => {
    expect(testTypeFor("coding", false)).toBe("practical");
    expect(testTypeFor("coding", true)).toBe("code");
    expect(testTypeFor("design", false)).toBe("architecture");
    expect(testTypeFor("concept", false)).toBe("quiz");
  });

  it("a personal lesson follows the learner's choice", () => {
    const topic = { title: "LRU cache", kind: "coding" };
    expect(lessonAbout(topic, { learner: { coding_practice: "no" } }).testType).toBe("practical");
    expect(lessonAbout(topic, { learner: { coding_practice: "yes" } }).testType).toBe("code");
  });
});
