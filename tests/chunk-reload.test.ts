import { describe, expect, it, vi } from "vitest";
import { isChunkLoadError, reloadForNewVersion } from "../src/app/lazyPage";

function memoryStorage() {
  const map = new Map<string, string>();
  return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value) };
}

describe("a screen file that disappeared after a deploy", () => {
  it("recognizes the browsers' missing-module errors, and nothing else", () => {
    expect(isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: https://x/assets/LessonPage-VGY9PR1s.js"))).toBe(true);
    expect(isChunkLoadError(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isChunkLoadError(new TypeError("error loading dynamically imported module"))).toBe(true);
    expect(isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'title')"))).toBe(false);
  });

  it("reloads once, and not again within ten seconds, so a real failure never loops", () => {
    const storage = memoryStorage();
    const reload = vi.fn();
    expect(reloadForNewVersion(1_000_000, storage, reload)).toBe(true);
    expect(reloadForNewVersion(1_005_000, storage, reload)).toBe(false);
    expect(reloadForNewVersion(1_020_000, storage, reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
});
