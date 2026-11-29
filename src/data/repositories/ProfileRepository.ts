import { LearnerProfile } from "@/domain/LearnerProfile";
import type { OnboardingAnswers, ProfileRecord } from "@/domain/records";
import type { SignedInUser } from "../AuthService";
import { Repository } from "./Repository";

export interface ProfileChanges { displayName?: string; roleKey?: string | null; answers?: OnboardingAnswers }

const CURRENT_LEVELS = ["student", "junior", "mid", "senior", "staff"];
const TARGET_LEVELS = ["junior", "mid", "senior", "staff"];
const INTERVIEW_LANGS = ["he", "en", "both"];

const oneOf = (value: string | undefined, allowed: string[]) => (value && allowed.includes(value) ? value : null);

/**
 * The questionnaire facts that have their own columns, taken from `answers`.
 * Values the database would reject (unknown level, empty date) become null instead of failing the save.
 */
export function profileColumns(answers: OnboardingAnswers) {
  const hours = Math.round(Number(answers.hours_per_week));
  return {
    role_title: answers.role_title || null,
    current_level: oneOf(answers.level, CURRENT_LEVELS),
    target_level: oneOf(answers.target_level, TARGET_LEVELS),
    stack: answers.stack || null,
    interview_date: /^\d{4}-\d{2}-\d{2}$/.test(answers.interview_date ?? "") ? answers.interview_date! : null,
    weekly_hours: hours >= 1 && hours <= 80 ? hours : null,
    interview_lang: oneOf(answers.interview_lang, INTERVIEW_LANGS),
  };
}

export class ProfileRepository extends Repository<ProfileRecord, LearnerProfile> {
  protected readonly table = "prep_profiles";
  protected toModel(record: ProfileRecord): LearnerProfile { return LearnerProfile.fromRecord(record); }

  /** The profile row's id is the user's id. */
  findForUser(userId: string): Promise<LearnerProfile | null> {
    return this.findById(userId);
  }

  /**
   * Create or update the profile, keeping fields the change does not mention.
   * Email, photo and sign-in method are filled by the database from the auth account, so they are never sent from here.
   */
  async save(user: SignedInUser, current: LearnerProfile | null, changes: ProfileChanges): Promise<LearnerProfile> {
    const answers = changes.answers ?? current?.answers ?? {};
    const record = await this.database.upsert<ProfileRecord>(this.table, {
      id: user.id,
      user_id: user.id,
      display_name: changes.displayName ?? current?.displayName ?? user.name,
      role_key: changes.roleKey !== undefined ? changes.roleKey : current?.roleKey ?? null,
      answers,
      ...profileColumns(answers),
      // The first time the questionnaire is finished; retaking it keeps the original date.
      onboarded_at: answers.onboarded ? current?.onboardedAt ?? new Date().toISOString() : current?.onboardedAt ?? null,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || null,
      updated_at: new Date().toISOString(),
    });
    return this.toModel(record);
  }
}
