/**
 * The market teller: an islander who stands behind the stall's counter (property.ts marketStall), calls out now and
 * then, and talks with you when you come up (talk.ts tellerTalk: a greeting, what sells well here, what to save for,
 * what the other islands want, and "let's trade", which opens the market).
 *
 * It is a Folk crowd of one, so it is drawn, posed and talked to exactly like every other islander.
 */
import { Folk, type Look } from "../island/chain/folk";
import type { Market } from "./economy";
import { TELLERS, tellerTalk } from "./talk";

const hx = (h: string) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255] as const;
/** each island's teller dresses their own way (a striped-awning red, the fish quay's blue...) */
const LOOK: Record<string, Look> = {
  porto: { shirt: hx("#c0452f"), legs: hx("#3b3a4a"), hat: "scarf", hatRgb: hx("#e9e2d0"), apron: hx("#f1ede2"), skirt: true, skin: hx("#d4a07c"), hair: hx("#3a2418") },
  skerry: { shirt: hx("#2f4f78"), legs: hx("#3a3633"), hat: "cap", hatRgb: hx("#1e2a3a"), apron: hx("#d8d2c0"), beard: true, hair: hx("#d8d4cc"), skin: hx("#c48a66") },
  highfield: { shirt: hx("#6f8a4a"), legs: hx("#4a3f35"), hat: "scarf", hatRgb: hx("#e0b43c"), apron: hx("#efe7d4"), skirt: true },
  vinara: { shirt: hx("#7a3b5c"), legs: hx("#4a3f35"), hat: "straw", apron: hx("#6b4a30"), beard: true, hair: hx("#2a2018") },
};

/** the teller at this market: behind the counter, facing out over it (the stall's front is its +z) */
export function teller(m: Market, isle: string, heightAt: (x: number, z: number) => number): Folk {
  const yaw = m.yaw ?? 0, back = 1.05, x = m.x - Math.sin(yaw) * back, z = m.z - Math.cos(yaw) * back, y = heightAt(m.x, m.z);
  const at: [number, number, number] = [x, y, z];
  return new Folk(heightAt, [{
    look: LOOK[isle] ?? LOOK.porto!, name: TELLERS[isle]?.name ?? "Teller", talk: tellerTalk,
    steps: [{ go: [at], act: "stand", secs: 9, face: yaw }, { go: [at], act: "talk", secs: 2.5, face: yaw }, { go: [at], act: "stand", secs: 6, face: yaw - 0.4 }],
  }]);
}
