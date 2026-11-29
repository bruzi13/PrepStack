import { describe, expect, it } from "vitest";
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

  it("keeps a long interview under the server's 60-message limit, with the opening and the latest turns", () => {
    const sent = new InterviewTranscript([...conversation(40), { role: "user", content: "answer 41" }]).forInterviewer();
    expect(sent.length).toBeLessThanOrEqual(InterviewTranscript.MAX_INTERVIEWER_MESSAGES);
    expect(sent.slice(0, 2).map((turn) => turn.content)).toEqual([START_MESSAGE, "the problem"]);
    expect(sent[sent.length - 1].content).toBe("answer 41");
    // Roles still alternate, starting with the candidate, and the model is told turns were left out.
    sent.forEach((turn, index) => expect(turn.role).toBe(index % 2 === 0 ? "user" : "assistant"));
    expect(sent[2].content.startsWith("[Earlier turns")).toBe(true);
  });

  it("does not count or show the time-up marker as an answer", () => {
    const transcript = new InterviewTranscript([...conversation(2), { role: "user", content: TIME_UP_MESSAGE }]);
    expect(transcript.answerCount).toBe(2);
    expect(transcript.visibleMessages.some((message) => message.content === TIME_UP_MESSAGE)).toBe(false);
  });
});

describe("MockInterview clock", () => {
  const started = Date.parse("2026-12-02T10:00:00Z");
  const interview = MockInterview.fromRecord({
    id: "i1", user_id: "u1", type: "guardio_rate_limiter", config: { minutes: 45 }, transcript: [], workspace: null,
    scorecard: null, score: null, status: "live", created_at: new Date(started).toISOString(),
  } as InterviewRecord);

  it("counts from when the interview started, so a reload does not reset it", () => {
    expect(interview.elapsedMinutes(started + 10 * 60_000)).toBe(10);
    expect(interview.secondsLeft(started + 10 * 60_000)).toBe(35 * 60);
  });

  it("never goes below zero", () => {
    expect(interview.secondsLeft(started + 60 * 60_000)).toBe(0);
  });
});
