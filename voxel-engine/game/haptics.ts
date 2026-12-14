/**
 * A buzz in the hand. Android and desktop Chrome have navigator.vibrate; Safari on iPhone does not, but iOS 18 and
 * later give a light tap when a switch checkbox (<input type="checkbox" switch>) is toggled, also through its label,
 * so a hidden one is clicked instead. A pattern of several buzzes is played as several toggles.
 * Every buzz in the game is matched by something you can see (a dip of the bobber, a pulse round the screen), so
 * the game reads the same on a device with no haptics.
 */
let label: HTMLLabelElement | null = null;
const ios = () => {
  if (label) return label;
  const l = document.createElement("label"), i = document.createElement("input");
  i.type = "checkbox"; i.setAttribute("switch", "");
  l.style.cssText = "position:fixed;left:-99px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
  l.appendChild(i); document.body.appendChild(l);
  return (label = l);
};

/** one or more buzzes: a number is one buzz of that many ms; an array alternates buzz, pause, buzz... */
export function buzz(p: number | number[]) {
  const list = typeof p === "number" ? [p] : p;
  if (typeof navigator.vibrate === "function" && navigator.vibrate(list)) return;
  // iOS: one tap per buzz, spaced as the pattern says (a long buzz is two taps)
  let t = 0;
  for (let k = 0; k < list.length; k += 2) {
    const n = list[k]! > 60 ? 2 : 1;
    for (let j = 0; j < n; j++) setTimeout(() => ios().click(), t + j * 70);
    t += list[k]! + (list[k + 1] ?? 0);
  }
}
