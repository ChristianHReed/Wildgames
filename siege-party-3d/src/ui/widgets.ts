/** Small pieces shared by the home page and the lobby. */
import { STYLES } from "../game/content";
import { peoplePicture } from "./peoplecard";

export type Button = (label: string, fn: () => void, sub?: string, cls?: string) => HTMLButtonElement;

/** A labelled row where exactly one choice is lit. */
export function chips(button: Button, label: string, names: string[], on: number, pick: (i: number) => void) {
  const box = document.createElement("div");
  box.className = "chips";
  const title = document.createElement("h3");
  title.textContent = label;
  const row = document.createElement("div");
  // many choices wrap onto two rows
  if (names.length > 6) row.className = "wrap";
  row.append(...names.map((n, i) => button(n, () => pick(i), "", i === on ? "on" : "")));
  box.append(title, row);
  return box;
}

/** The four peoples to choose from, each a card with a painted picture of its Hall in its own country (in the seat's colour). */
export function stylePicker(button: Button, on: number, pick: (i: number) => void, label = "Your people", seat = 0) {
  const box = document.createElement("div");
  box.className = "styles";
  const title = document.createElement("h3");
  title.textContent = label;
  const grid = document.createElement("div");
  const ratio = Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1)));
  grid.append(
    ...STYLES.map((s, i) => {
      const b = button(s.name, () => pick(i), "", i === on ? "on" : "");
      const pic = document.createElement("canvas");
      const src = peoplePicture(i, seat, ratio);
      pic.width = src.width;
      pic.height = src.height;
      pic.getContext("2d")!.drawImage(src, 0, 0);
      pic.setAttribute("aria-hidden", "true");
      b.prepend(pic);
      return b;
    }),
  );
  const bonus = document.createElement("p");
  bonus.textContent = STYLES[on]!.bonus;
  box.append(title, grid, bonus);
  return box;
}
