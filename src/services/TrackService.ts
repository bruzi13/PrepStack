// Authored tracks (shared/tracks): joining one creates a plan whose topics are the track's lessons, so the normal
// lesson page, grading, spaced repetition, mistakes notebook and dashboard all work on them unchanged.
// Joining again only adds lessons that are new in the track; progress on existing topics is never touched.
import type { AuthoredTrack, TrackLesson } from "@shared/tracks/types";
import { authoredKey } from "@shared/tracks/types";
import type { PlanRepository } from "@/data/repositories/PlanRepository";
import type { TopicRepository } from "@/data/repositories/TopicRepository";
import type { StudyPlan } from "@/domain/StudyPlan";
import type { Topic } from "@/domain/Topic";

export interface TrackProgress {
  plan: StudyPlan;
  /** Topic per lesson key. */
  topicsByLesson: Map<string, Topic>;
}

export class TrackService {
  constructor(private readonly plans: PlanRepository, private readonly topics: TopicRepository) {}

  /** The learner's progress on the track, or null if they have not joined it. */
  async load(userId: string, track: AuthoredTrack): Promise<TrackProgress | null> {
    const plan = await this.plans.findActive(userId, track.trackColumn);
    if (!plan) return null;
    return { plan, topicsByLesson: TrackService.byLesson(track, await this.topics.listForPlan(plan.id)) };
  }

  /** Calls already running, so a page that asks twice at once (two effects, a double click) joins once. */
  private readonly joining = new Map<string, Promise<TrackProgress>>();

  /** Join the track (or bring an existing enrollment up to date with lessons added since). */
  join(userId: string, track: AuthoredTrack): Promise<TrackProgress> {
    const key = `${userId}|${track.id}`;
    const running = this.joining.get(key);
    if (running) return running;
    const work = this.joinOnce(userId, track).catch(async (failure) => {
      // Another tab joined at the same moment and the database's unique index stopped the duplicate: use theirs.
      const loaded = await this.load(userId, track).catch(() => null);
      if (loaded && loaded.topicsByLesson.size) return loaded;
      throw failure;
    }).finally(() => this.joining.delete(key));
    this.joining.set(key, work);
    return work;
  }

  private async joinOnce(userId: string, track: AuthoredTrack): Promise<TrackProgress> {
    const plan = await this.plans.findActive(userId, track.trackColumn)
      ?? await this.plans.create(userId, track.trackColumn, { roleKey: "backend", title: track.title, details: { summary: track.subtitle } });
    const existing = await this.topics.listForPlan(plan.id);
    const existingKeys = new Set(existing.map((topic) => topic.catalogKey));
    const ordered = track.modules.flatMap((module) => module.lessons.map((lesson) => ({ module, lesson })));
    const missing = ordered
      .map((entry, order) => ({ ...entry, order }))
      .filter(({ lesson }) => !existingKeys.has(authoredKey(track.id, lesson.key)));
    if (!existing.length) {
      // First join: one insert for the whole track, in order.
      await this.topics.addToPlan(plan, missing.map(({ module, lesson }) => TrackService.suggestion(track, module.title, lesson)), 0);
    } else {
      // Lessons added to the track later keep their place in the track's order.
      for (const { module, lesson, order } of missing) {
        await this.topics.addToPlan(plan, [TrackService.suggestion(track, module.title, lesson)], order);
      }
    }
    const topics = missing.length ? await this.topics.listForPlan(plan.id) : existing;
    return { plan, topicsByLesson: TrackService.byLesson(track, topics) };
  }

  private static suggestion(track: AuthoredTrack, moduleTitle: string, lesson: TrackLesson) {
    return {
      module: moduleTitle, title: lesson.title, description: lesson.description, kind: lesson.kind,
      priority: lesson.priority, est_minutes: lesson.minutes, topic_key: authoredKey(track.id, lesson.key),
    };
  }

  private static byLesson(track: AuthoredTrack, topics: Topic[]): Map<string, Topic> {
    const byKey = new Map(topics.map((topic) => [topic.catalogKey, topic]));
    const result = new Map<string, Topic>();
    for (const module of track.modules) {
      for (const lesson of module.lessons) {
        const topic = byKey.get(authoredKey(track.id, lesson.key));
        if (topic) result.set(lesson.key, topic);
      }
    }
    return result;
  }
}
