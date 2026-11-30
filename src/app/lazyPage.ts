// Screens are loaded on demand from hashed files (LessonPage-<hash>.js). After a deploy those files are replaced, so a
// tab that was open before the deploy asks for a file that no longer exists, and the screen crashed. Here a missing
// file reloads the page once: the reload brings the new version, and the screen opens. A second failure within
// a short time is a real error and goes to the error boundary as usual.
import { lazy, type ComponentType } from "react";

const RELOAD_KEY = "prepstack:chunk-reload-at";
const RELOAD_GUARD_MS = 10_000;

/** The browsers' messages for a dynamic import whose file is gone (Chrome, Safari, Firefox). */
export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i.test(message);
}

/** Reload once to pick up the new version. Returns false when it already reloaded a moment ago, so it never loops. */
export function reloadForNewVersion(now = Date.now(), storage: Pick<Storage, "getItem" | "setItem"> = sessionStorage, reload = () => location.reload()): boolean {
  try {
    if (now - Number(storage.getItem(RELOAD_KEY) ?? 0) < RELOAD_GUARD_MS) return false;
    storage.setItem(RELOAD_KEY, String(now));
  } catch {
    return false; // no storage, no guard against a loop: let the error show
  }
  reload();
  return true;
}

/** React.lazy that survives a deploy. */
export function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() => load().catch((error: unknown) => {
    if (isChunkLoadError(error) && reloadForNewVersion()) return new Promise<{ default: T }>(() => { /* the page is reloading */ });
    throw error;
  }));
}

/** Vite's own signal for a failed preload of a screen's dependencies: same treatment. */
export function installChunkReload(): void {
  addEventListener("vite:preloadError", (event) => { if (reloadForNewVersion()) event.preventDefault(); });
}
