// Spaced repetition: after every test, how well the topic is known and when to practise it again.
import { Calendar } from "./Calendar";
import type { Topic, TopicProgress } from "./Topic";

export class SpacedRepetitionScheduler {
  static readonly MAX_INTERVAL_DAYS = 60;
  /** How much the previous mastery counts against the new score once a topic has been tested before. */
  static readonly MEMORY_WEIGHT = 0.55;
  static readonly MASTERED_AT = 70;

  progressAfterTest(topic: Topic, score: number): TopicProgress {
    const mastery = topic.isStudied
      ? Math.round(SpacedRepetitionScheduler.MEMORY_WEIGHT * topic.mastery + (1 - SpacedRepetitionScheduler.MEMORY_WEIGHT) * score)
      : score;
    const intervalDays = Math.min(this.nextInterval(topic.reviewIntervalDays || 0, score), SpacedRepetitionScheduler.MAX_INTERVAL_DAYS);
    return {
      mastery,
      lastScore: score,
      reviewCount: topic.reviewCount + 1,
      reviewIntervalDays: intervalDays,
      nextReviewDate: Calendar.daysFromToday(intervalDays),
      status: mastery >= SpacedRepetitionScheduler.MASTERED_AT ? "done" : "learning",
    };
  }

  /**
   * A test was graded again and its score changed (content/GRADER-SPEC.md). The topic's progress moves as if the
   * test had scored the new score: mastery by the share that test had in it, which later tests have diluted
   * (laterTests); when it is the topic's latest test, the next review is also set again from the test's date.
   */
  progressAfterRegrade(topic: Topic, change: { oldScore: number; newScore: number; laterTests: number; testedAt: string }): TopicProgress {
    const { oldScore, newScore, laterTests, testedAt } = change;
    const testsBefore = Math.max(0, topic.reviewCount - 1 - laterTests);
    const share = (testsBefore === 0 ? 1 : 1 - SpacedRepetitionScheduler.MEMORY_WEIGHT) * SpacedRepetitionScheduler.MEMORY_WEIGHT ** laterTests;
    const mastery = Math.max(0, Math.min(100, Math.round(topic.mastery + share * (newScore - oldScore))));
    const status = mastery >= SpacedRepetitionScheduler.MASTERED_AT ? "done" : "learning";
    const current = { mastery, lastScore: topic.lastScore ?? newScore, reviewCount: topic.reviewCount, reviewIntervalDays: topic.reviewIntervalDays, nextReviewDate: topic.nextReviewDate ?? Calendar.today(), status } as const;
    if (laterTests > 0) return current;
    const previousDays = testsBefore === 0 ? 0 : this.previousInterval(topic.reviewIntervalDays || 0, oldScore);
    const intervalDays = Math.min(this.nextInterval(previousDays, newScore), SpacedRepetitionScheduler.MAX_INTERVAL_DAYS);
    return { ...current, lastScore: newScore, reviewIntervalDays: intervalDays, nextReviewDate: Calendar.daysFrom(testedAt, intervalDays) };
  }

  /** The gap before a test, from the gap it produced (the inverse of nextInterval; a weak score leaves no trace). */
  private previousInterval(intervalDays: number, score: number): number {
    if (score >= 85) return intervalDays / 2.5;
    if (score >= 70) return intervalDays / 1.6;
    return 0;
  }

  /** A strong result stretches the gap, a passing one grows it a little, a weak one brings the topic back tomorrow. */
  private nextInterval(previousDays: number, score: number): number {
    if (score >= 85) return Math.max(4, previousDays * 2.5);
    if (score >= 70) return Math.max(2, previousDays * 1.6);
    return 1;
  }
}
