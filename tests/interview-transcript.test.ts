import { describe, expect, it } from "vitest";
import { interviewClock, TIME_UP_GRACE_SECONDS } from "../shared/interviewClock";
import { InterviewTranscript, MockInterview, START_MESSAGE, TIME_UP_MESSAGE } from "../src/domain/MockInterview";
import type { ChatMessage, InterviewRecord } from "../src/domain/records";

/** [START], the interviewer's opening, then `answers` candidate/interviewer exchanges. */
function conversation(answers: number): ChatMessage[] {
  const messages: ChatMessage[] = [{ role: "user", content: START_MESSAGE }, { role: "assistant", content: "the problem" }];
  for (let i = 1; i <= answers; i++) messages.push({ role: "user", content: `answer ${i}` }, { role: "assistant", content: `question ${i}` });
  return messages;
}

describe("InterviewTranscript.forInterviewer", () => {
  it("sends a short interview whole", () => {
    expect(new InterviewTranscript(conversation(5)).forInterviewer()).toHaveLength(12);
  });

  it("keeps a 45-answer interview under the server's 60-message limit without losing a word", () => {
    const transcript = [...conversation(45), { role: "user" as const, content: "answer 46" }];
    const sent = new InterviewTranscript(transcript).forInterviewer();

    expect(sent.length).toBeLessThanOrEqual(InterviewTranscript.MAX_INTERVIEWER_MESSAGES);
    expect(sent.slice(0, 2).map((turn) => turn.content)).toEqual([START_MESSAGE, "the problem"]);
    expect(sent[sent.length - 1].content).toBe("answer 46");
    sent.forEach((turn, index) => expect(turn.role).toBe(index % 2 === 0 ? "user" : "assistant"));

    // Every original turn is still there, word for word: early clarifications live in the folded block.
    const everything = sent.map((turn) => turn.content).join("\n");
    for (const message of transcript) expect(everything).toContain(message.content);
    expect(sent[2].content).toContain("[EARLIER IN THIS INTERVIEW, verbatim]");
    expect(sent[2].content).toContain("Interviewer: question 1");
    expect(sent[2].content).toContain("Candidate: answer 1");
  });

  it("keeps the conversation going past 60 messages: each later turn still fits", () => {
    for (const answers of [29, 30, 31, 50, 80]) {
      const sent = new InterviewTranscript([...conversation(answers), { role: "user", content: "next" }]).forInterviewer();
      expect(sent.length).toBeLessThanOrEqual(60);
      expect(sent[0].role).toBe("user");
    }
  });

  it("cuts only the middle of a huge earlier part, and says so", () => {
    const longTurns = Array.from({ length: 40 }, (_, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", content: `${i} ${"x".repeat(3000)}` }));
    const block = InterviewTranscript.earlierBlock(longTurns);
    expect(block.length).toBeLessThan(InterviewTranscript.EARLIER_BLOCK_MAX_CHARS + 500);
    expect(block).toContain("Candidate: 0 ");
    expect(block).toContain("Interviewer: 39 ");
    expect(block).toContain("omitted for length");
  });

  it("does not count or show the time-up marker as an answer", () => {
    const transcript = new InterviewTranscript([...conversation(2), { role: "user", content: TIME_UP_MESSAGE }]);
    expect(transcript.answerCount).toBe(2);
    expect(transcript.visibleMessages.some((message) => message.content === TIME_UP_MESSAGE)).toBe(false);
  });
});

describe("interview clock", () => {
  const started = Date.parse("2026-12-02T10:00:00Z");
  const createdAt = new Date(started).toISOString(), endsAt = new Date(started + 45 * 60_000).toISOString();

  it("counts from the database start and end times, so a reload does not reset it", () => {
    const clock = interviewClock(createdAt, endsAt, 45, started + 10 * 60_000);
    expect(clock.elapsedMinutes).toBe(10);
    expect(clock.secondsLeft).toBe(35 * 60);
    expect(clock.over).toBe(false);
  });

  it("is over at the end, and closes on the server only after the grace period", () => {
    expect(interviewClock(createdAt, endsAt, 45, started + 45 * 60_000).over).toBe(true);
    expect(interviewClock(createdAt, endsAt, 45, started + 45 * 60_000).overWithGrace).toBe(false);
    expect(interviewClock(createdAt, endsAt, 45, started + 45 * 60_000 + (TIME_UP_GRACE_SECONDS + 1) * 1000).overWithGrace).toBe(true);
    expect(interviewClock(createdAt, endsAt, 45, started + 90 * 60_000).secondsLeft).toBe(0);
  });

  it("uses the stored end time over the planned minutes, and the planned minutes for old rows", () => {
    expect(interviewClock(createdAt, endsAt, 999, started).totalMinutes).toBe(45);
    expect(interviewClock(createdAt, null, 30, started).totalMinutes).toBe(30);
  });

  it("is what MockInterview shows", () => {
    const interview = MockInterview.fromRecord({
      id: "i1", user_id: "u1", type: "guardio_rate_limiter", config: { minutes: 45 }, transcript: [], workspace: null,
      scorecard: null, score: null, status: "live", created_at: createdAt, ends_at: endsAt,
    } as InterviewRecord);
    expect(interview.secondsLeft(started + 44 * 60_000)).toBe(60);
  });
});
