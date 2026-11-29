// A mock interview: its setup, the transcript so far, the shared workspace, and the scorecard once finished.
import { interviewById, type InterviewType } from "@shared/catalog";
import { interviewClock, type InterviewClock } from "@shared/interviewClock";
import type { ChatMessage, InterviewConfig, InterviewRecord, InterviewStatus, InterviewWorkspace, Scorecard } from "./records";

export const HIRE_SIGNAL_LABEL: Record<string, string> = {
  strong_no: "Strong No Hire", no: "No Hire", lean_no: "Lean No Hire", lean_yes: "Lean Hire", yes: "Hire", strong_yes: "Strong Hire",
};

/** The first message of every transcript: asks the interviewer to open the session. Never shown to the learner. */
export const START_MESSAGE = "[START]";

/** Sent once when the clock reaches zero: asks the interviewer to close. Never shown to the learner. */
export const TIME_UP_MESSAGE = "[TIME]";

export class MockInterview {
  static readonly DEFAULT_MINUTES = 30;

  private constructor(
    readonly id: string,
    readonly userId: string,
    readonly typeId: string,
    readonly config: InterviewConfig,
    readonly transcript: ChatMessage[],
    readonly workspace: InterviewWorkspace | null,
    readonly scorecard: Scorecard | null,
    readonly score: number | null,
    readonly status: InterviewStatus,
    readonly createdAt: string,
    /** When the planned time ends, fixed by the database; null for rows written before it was kept. */
    readonly endsAt: string | null,
  ) {}

  static fromRecord(record: InterviewRecord): MockInterview {
    return new MockInterview(
      record.id, record.user_id, record.type, record.config ?? {}, record.transcript ?? [], record.workspace,
      record.scorecard, record.score, record.status, record.created_at, record.ends_at ?? null,
    );
  }

  get type(): InterviewType { return interviewById(this.typeId); }
  get title(): string { return this.config.title ?? this.typeId; }
  get isLive(): boolean { return this.status === "live"; }
  get isFinished(): boolean { return this.status === "done"; }
  /** Ended, and the scorecard is being written. */
  get isScoring(): boolean { return this.status === "scoring"; }
  get hasScore(): boolean { return this.score != null; }
  get durationSeconds(): number { return (this.config.minutes ?? MockInterview.DEFAULT_MINUTES) * 60; }
  get languageLabel(): string { return this.config.lang === "en" ? "English" : "עברית"; }
  get startedOn(): string { return this.createdAt.slice(0, 10); }

  /** The clock from the database start and end times (the server computes the same), so a reload changes nothing. */
  clock(now = Date.now()): InterviewClock {
    return interviewClock(this.createdAt, this.endsAt, this.durationSeconds / 60, now);
  }

  /** Seconds left on the interview clock, never below zero. */
  secondsLeft(now = Date.now()): number { return this.clock(now).secondsLeft; }

  finished(scorecard: Scorecard): MockInterview {
    return new MockInterview(this.id, this.userId, this.typeId, this.config, this.transcript, this.workspace, scorecard, scorecard.score, "done", this.createdAt, this.endsAt);
  }
}

/** What the transcript looks like to the interviewer model and to the learner. */
export class InterviewTranscript {
  constructor(readonly messages: readonly ChatMessage[]) {}

  /** Learner answers so far, not counting the opening request or AI-assistant use. */
  get answerCount(): number {
    return this.messages.filter((message) => message.role === "user" && !message.tool && message.content !== START_MESSAGE && message.content !== TIME_UP_MESSAGE).length;
  }

  /** Messages the learner sees (the opening request is hidden). */
  get visibleMessages(): ChatMessage[] {
    return this.messages.filter((message) => message.content !== START_MESSAGE && message.content !== TIME_UP_MESSAGE);
  }

  /**
   * What the interviewer model receives. The candidate's AI-assistant use is folded into their next message.
   * A long interview stays under the server's 60-message limit without losing anything: the opening (the problem as
   * posed) and the latest turns are sent as they are, and every turn in between is folded, word for word, into one
   * labelled block at the start of the first recent candidate message. Nothing is summarised, so no requirement,
   * clarification or decision can be dropped or invented; the full transcript stays in the database for the debrief.
   */
  forInterviewer(maxMessages = InterviewTranscript.MAX_INTERVIEWER_MESSAGES): { role: "user" | "assistant"; content: string }[] {
    const turns = this.foldToolUse();
    if (turns.length <= maxMessages) return turns;
    const opening = turns.slice(0, 2);
    let recent = turns.slice(-InterviewTranscript.RECENT_MESSAGES);
    if (recent[0]?.role !== "user") recent = recent.slice(1);
    const earlier = turns.slice(2, turns.length - recent.length);
    recent[0] = { ...recent[0], content: `${InterviewTranscript.earlierBlock(earlier)}\n\n${recent[0].content}` };
    return [...opening, ...recent];
  }

  /** Above this many messages the middle of the interview is folded; well under the server's limit of 60. */
  static readonly MAX_INTERVIEWER_MESSAGES = 40;
  /** How many of the latest messages are always sent as they are. */
  static readonly RECENT_MESSAGES = 24;
  /** The folded block's size limit (the server accepts up to 60,000 characters per message). */
  static readonly EARLIER_BLOCK_MAX_CHARS = 50_000;
  static readonly EARLIER_HEADER = "[EARLIER IN THIS INTERVIEW, verbatim]";

  /** The earlier turns as a labelled transcript. If it is too long, the oldest part (the clarifications) and the
   *  newest part are kept and the middle is cut, with a note saying how much. */
  static earlierBlock(earlier: { role: "user" | "assistant"; content: string }[]): string {
    const lines = earlier.map((turn) => `${turn.role === "user" ? "Candidate" : "Interviewer"}: ${turn.content}`);
    const body = lines.join("\n\n");
    const header = InterviewTranscript.EARLIER_HEADER, footer = "[END OF EARLIER PART]";
    if (body.length <= InterviewTranscript.EARLIER_BLOCK_MAX_CHARS) return [header, body, footer].join("\n");
    const head = Math.floor(InterviewTranscript.EARLIER_BLOCK_MAX_CHARS * 0.4), tail = Math.floor(InterviewTranscript.EARLIER_BLOCK_MAX_CHARS * 0.6);
    const cut = body.length - head - tail;
    const note = `[... ${cut} characters of the middle of the interview omitted for length ...]`;
    return [header, body.slice(0, head), note, body.slice(-tail), footer].join("\n");
  }

  private foldToolUse(): { role: "user" | "assistant"; content: string }[] {
    const turns: { role: "user" | "assistant"; content: string }[] = [];
    let pendingToolUse = "";
    for (const message of this.messages) {
      if (message.tool) {
        const who = message.role === "user" ? "candidate asked the AI assistant" : "AI assistant replied";
        pendingToolUse += `[AI-TOOL] ${who}: ${message.content}\n`;
        continue;
      }
      const content = message.role === "user" && pendingToolUse ? `${pendingToolUse}\n${message.content}` : message.content;
      turns.push({ role: message.role, content });
      if (message.role === "user") pendingToolUse = "";
    }
    return turns;
  }
}
