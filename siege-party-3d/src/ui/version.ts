// Which version of the game this is, and what changed lately. The build fills in __BUILD__ from the
// game's history: n counts the updates so far, at is when this one was made, news the latest changes.

type Build = { n: number; at: number; news: [number, string][] };
declare const __BUILD__: Build | undefined;

export const BUILD: Build = typeof __BUILD__ !== "undefined" ? __BUILD__ : { n: 0, at: 0, news: [] };

/** "1.29": the number goes up with every update */
export const VERSION = BUILD.n ? `1.${BUILD.n}` : "test build";

const day = (at: number) => new Date(at).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });

/** "Version 1.29 · Nov 29, 2026" */
export function versionLine() {
  return (BUILD.at ? `Version ${VERSION} · ${day(BUILD.at)}` : `Version ${VERSION}`) + " · voxel test";
}

/** The latest changes, newest first, as list items. */
export function newsList() {
  if (!BUILD.news.length) return "<p>No notes for this build.</p>";
  return `<ul class="news">${BUILD.news.map(([at, text]) => `<li><span>${day(at * 1000)}</span>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</li>`).join("")}</ul>`;
}

/**
 * Whether this version is newer than the one last played here (and so worth a word on the home
 * page). which: "2d" or "3d", as the two games keep count apart. seen() marks it as known.
 */
export function updated(which: string) {
  const key = `siege-seen-${which}`;
  let last = 0;
  try {
    last = Number(localStorage.getItem(key) ?? 0);
    // the first time here, nothing to tell
    if (!last && BUILD.n) localStorage.setItem(key, String(BUILD.n));
  } catch {
    /* not kept */
  }
  return {
    fresh: !!last && BUILD.n > last,
    seen: () => {
      try {
        if (BUILD.n) localStorage.setItem(key, String(BUILD.n));
      } catch {
        /* not kept */
      }
    },
  };
}
