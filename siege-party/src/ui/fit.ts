// Big screens: the menus, the top bar and each player's controls grow to suit the screen. A phone
// stays just as it is; a tablet or a computer gets bigger buttons and type in proportion. On a
// shared screen each player's controls suit that player's own part of the screen, so four people
// round a tablet keep small controls and their share of the map.

/** how much bigger things get in an area w×h (CSS pixels) meant for a phone-sized bw×bh: 1 to `most` */
export const scaleFor = (w: number, h: number, bw: number, bh: number, most = 1.6) =>
  Math.round(Math.max(1, Math.min(most, w / bw, h / bh)) * 100) / 100;

/**
 * Sets the sizes the page's styles grow by: `--menu` for the menu cards, `--ui` for the top bar,
 * and `--hud` on each player's panel for its controls. Call it once the stage has its size, and
 * before measuring the maps (the controls take their share of each panel).
 */
export function fitUi(stage: HTMLElement, panels: HTMLElement[]) {
  const w = stage.offsetWidth;
  const h = stage.offsetHeight;
  const root = document.documentElement.style;
  root.setProperty("--menu", String(scaleFor(w, h, 520, 560)));
  root.setProperty("--ui", String(scaleFor(w, h, 600, 640, 1.5)));
  for (const el of panels) {
    if (el.hidden) continue;
    el.style.setProperty("--hud", String(scaleFor(el.clientWidth, el.clientHeight, 600, 600, 1.5)));
  }
}
