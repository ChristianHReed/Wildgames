/** The loading screen (farm/loader.ts draws the rower, medieval/loader.ts the realm's cart; it is in the page from the first paint). */
const el = () => document.getElementById("loader");

/** show the loading screen with this line under it ("Rowing to Gull Skerry"), then run `then` once it has painted */
export function loading(text: string, then?: () => void) {
  const l = el();
  if (l) {
    const t = document.getElementById("loader-text");
    if (t) t.textContent = text;
    l.classList.remove("gone"); l.style.display = "block";
  }
  // two frames: the screen and its animations reach the compositor before a world build holds the page
  if (then) requestAnimationFrame(() => requestAnimationFrame(then));
}

/** fade the loading screen out (the world's first frame is drawn) */
export function loaded() {
  const l = el();
  if (!l || l.classList.contains("gone") || l.style.display === "none") return;
  l.classList.add("gone");
  setTimeout(() => { if (l.classList.contains("gone")) l.style.display = "none"; }, 650);
}

/** take it away at once (another screen, such as the character creator, comes first) */
export function hideLoading() { const l = el(); if (l) l.style.display = "none"; }

/** the line under the rower for walking on into the next part of an island */
export const walkingTo = (label: string) => `On to ${label}`;
/** the line under the rower for sailing to a scene */
export const rowingTo = (label: string) => (/^home/i.test(label) ? "Rowing home" : `Rowing to ${label}`);
