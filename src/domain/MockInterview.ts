// A mock interview: its setup, the transcript so far, the shared workspace, and the scorecard once finished.
import { interviewById, type InterviewType } from "@shared/catalog";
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
  ) {}

  static fromRecord(record: InterviewRecord): MockInterview {
    return new MockInterview(
      record.id, record.user_id, record.type, record.config ?? {}, record.transcript ?? [], record.workspace,
      record.scorecard, record.score, record.status, record.created_at,
    );
  }

  get type(): InterviewType { return interviewById(this.typeId); }
  get title(): string { return this.config.title ?? this.typeId; }
  get isLive(): boolean { return this.status === "live"; }
  get isFinished(): boolean { return this.status === "done"; }
  get hasScore(): boolean { return this.score != null; }
  get durationSeconds(): number { return (this.config.minutes ?? MockInterview.DEFAULT_MINUTES) * 60; }
  get languageLabel(): string { return this.config.lang === "en" ? "English" : "עברית"; }
  get startedOn(): string { return this.createdAt.slice(0, 10); }

  /** Minutes since the interview started, measured from when it was created (survives a page reload). */
  elapsedMinutes(now = Date.now()): number {
    const started = Date.parse(this.createdAt);
    return Number.isFinite(started) ? Math.max(0, (now - started) / 60_000) : 0;
  }

  /** Seconds left on the interview clock, never below zero. */
  secondsLeft(now = Date.now()): number {
    return Math.max(0, Math.round(this.durationSeconds - this.elapsedMinutes(now) * 60));
  }

  finished(scorecard: Scorecard): MockInterview {
    return new MockInterview(this.id, this.userId, this.typeId, this.config, this.transcript, this.workspace, scorecard, scorecard.score, "done", this.createdAt);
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
   * A long interview keeps the opening (the problem as posed) and the most recent turns, so it never exceeds
   * what the server accepts (60 messages) and the interviewer keeps the current thread of the discussion.
   */
  forInterviewer(maxMessages = InterviewTranscript.MAX_INTERVIEWER_MESSAGES): { role: "user" | "assistant"; content: string }[] {
    const turns = this.foldToolUse();
    if (turns.length <= maxMessages) return turns;
    const opening = turns.slice(0, 2);
    let recent = turns.slice(-(maxMessages - 2));
    if (recent[0]?.role !== "user") recent = recent.slice(1);
    recent[0] = { ...recent[0], content: `${InterviewTranscript.TRIMMED_NOTE}\n\n${recent[0].content}` };
    return [...opening, ...recent];
  }

  /** Under the server's limit of 60, with room to spare. */
  static readonly MAX_INTERVIEWER_MESSAGES = 50;
  static readonly TRIMMED_NOTE = "[Earlier turns of this interview were omitted for length; the candidate's design so far is in the workspace.]";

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
