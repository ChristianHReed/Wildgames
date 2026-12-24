/**
 * What the loading screens share (farm/loader.ts rows a boat, medieval/loader.ts drives a cart): pixel-art parts turned
 * by CSS alone, the sky, the line of text and the game's name. It is bundled into each screen's own small script.
 */

export type Rect = [x: number, y: number, w: number, h: number, colour: string];

const rad = Math.PI / 180;
/** the CSS rotation that points a part drawn down its +y axis along (x, y) */
export const aim = (x: number, y: number) => Math.atan2(-x, y) / rad;
export const unwrap = (a: number, was: number | undefined) => { if (was === undefined) return a; while (a - was > 180) a -= 360; while (a - was < -180) a += 360; return a; };

/** one art pixel, in screen pixels */
export const px = Math.max(3, Math.min(8, Math.floor(Math.min(innerWidth / 72, innerHeight / 60))));
const NAME = Math.max(30, Math.min(64, 9 * px)); // the game's name, in screen pixels
/** a part: a box at `at` (its pivot) holding its picture, and any child parts */
export const part = (at: [number, number], rects: Rect[], cls = "") => {
  const el = document.createElement("div");
  el.className = `lr-part ${cls}`;
  el.style.left = `${at[0] * px}px`; el.style.top = `${at[1] * px}px`;
  if (rects.length) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y, w, h] of rects) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h); }
    const cv = document.createElement("canvas");
    cv.width = Math.ceil((x1 - x0) * px); cv.height = Math.ceil((y1 - y0) * px);
    cv.style.left = `${x0 * px}px`; cv.style.top = `${y0 * px}px`;
    const c = cv.getContext("2d")!;
    for (const [x, y, w, h, col] of rects) { c.fillStyle = col; c.fillRect(Math.round((x - x0) * px), Math.round((y - y0) * px), Math.round(w * px), Math.round(h * px)); }
    el.appendChild(cv);
  }
  return el;
};

export const baseCss = `
#loader{position:fixed;inset:0;z-index:9000;overflow:hidden;background:linear-gradient(#f7dcb0 0%,#cfe3e8 46%,#9fcbe0 64%);transition:opacity .6s ease;font:600 16px system-ui,-apple-system,"Segoe UI",sans-serif;color:#3b2f25}
#loader.gone{opacity:0;pointer-events:none}
#loader canvas{width:auto;height:auto;display:block;touch-action:auto}
#loader .lr-part{position:absolute;width:0;height:0;transform-origin:0 0;will-change:transform}
#loader .lr-part>canvas{position:absolute;image-rendering:pixelated}
#loader .lr-text{position:absolute;left:0;right:0;text-align:center;padding:0 16px;color:#fffbea;text-shadow:0 1px 2px #0006}
#loader .lr-name{position:absolute;left:0;right:0;text-align:center;padding:0 16px;font:700 ${NAME}px/1.1 Georgia,"Times New Roman",serif;color:#3b2f25;text-shadow:0 1px 0 #fff8}
#loader .lr-name.low{color:#fffbea;text-shadow:0 1px 2px #0006}
#loader .lr-text i{display:inline-block;width:1.2em;text-align:left;font-style:normal}
#loader .lr-text i:after{content:"";animation:lr-dots 1.6s steps(4) infinite}
@keyframes lr-dots{0%{content:""}25%{content:"."}50%{content:".."}75%{content:"..."}}`;

/**
 * the line of text, its top at `textY`, and the game's name in the sky (a page without one, such as the farm test, shows none).
 * `top` is the picture's top; where the name would reach down past `clear`, it goes under the text instead
 */
export function words(root: HTMLElement, fallback: string, top: number, textY: number, clear: number) {
  const text = document.createElement("div"); text.className = "lr-text"; text.style.top = `${textY}px`;
  text.innerHTML = `<span id="loader-text">${root.dataset.text || fallback}</span><i></i>`;
  root.append(text);
  if (!root.dataset.name) return;
  const name = document.createElement("div"); name.className = "lr-name"; name.textContent = root.dataset.name;
  const y = Math.max(8, Math.round(top * 0.5)), low = y + NAME > clear;
  name.classList.toggle("low", low);
  name.style.top = low ? `${textY + 34}px` : `max(calc(8px + env(safe-area-inset-top,0px)),${y}px)`;
  root.appendChild(name);
}
