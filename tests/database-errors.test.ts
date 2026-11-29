import { describe, expect, it, vi } from "vitest";
import { friendlyDatabaseError, UNEXPECTED_DATABASE_ERROR } from "../src/data/Database";

describe("friendlyDatabaseError", () => {
  it("never shows raw database text for errors the learner cannot fix", () => {
    const result = friendlyDatabaseError({ code: "23503", message: 'insert or update on table "prep_topics" violates foreign key constraint "prep_topics_topic_key_fkey"' }, () => {});
    expect(result).toEqual({ message: UNEXPECTED_DATABASE_ERROR, expected: false });
  });

  it("signs out locally on an expired session and says so", () => {
    const signOut = vi.fn();
    expect(friendlyDatabaseError({ message: "JWT expired" }, signOut).expected).toBe(true);
    expect(signOut).toHaveBeenCalledOnce();
  });

  it("explains permission and duplicate errors in Hebrew", () => {
    expect(friendlyDatabaseError({ code: "42501", message: "new row violates row-level security policy" }, () => {}).message).toContain("הרשאה");
    expect(friendlyDatabaseError({ code: "23505", message: "duplicate key value" }, () => {}).message).toContain("כבר קיים");
  });
});
