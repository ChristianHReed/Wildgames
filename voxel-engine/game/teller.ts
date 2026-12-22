/**
 * The market teller: an islander who stands behind the stall's counter (property.ts marketStall), calls out now and
 * then, and talks with you when you come up (talk.ts tellerTalk: a greeting, what sells well here, what to save for,
 * what the other islands want, and "let's trade", which opens the market).
 *
 * It is a Folk crowd of one, so it is drawn, posed and talked to exactly like every other islander.
 */
import { Folk, islander, type Look } from "../island/chain/folk";
import { dressed } from "../island/chain/wardrobe";
import type { Market } from "./economy";
import { TELLERS, tellerTalk } from "./talk";

const hx = (h: string) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255] as const;
/** each island's teller dresses their own way (a striped-awning red, the fish quay's blue...) */
const LOOK: Record<string, Look> = {
  porto: islander({ sex: "f", age: "young", outfit: 2, hatKind: "scarf", top: hx("#c0452f"), legs: hx("#3b3a4a"), skin: 2, hair: 4, hairColour: 1, lips: 1, blush: true, brows: 0, nose: 0 }),
  skerry: islander({ sex: "m", age: "old", outfit: 0, hatKind: "cap", top: hx("#2f4f78"), legs: hx("#3a3633"), beard: 5, hairColour: 7, skin: 3 }),
  highfield: islander({ sex: "f", age: "old", outfit: 2, hatKind: "scarf", top: hx("#6f8a4a"), legs: hx("#4a3f35"), hair: 6, hairColour: 6, blush: true }),
  vinara: islander({ sex: "m", age: "young", outfit: 1, hatKind: "straw", top: hx("#7a3b5c"), legs: hx("#4a3f35"), beard: 5, hair: 3, hairColour: 0, skin: 3 }),
};

/** the teller at this market: behind the counter, facing out over it (the stall's front is its +z) */
export function teller(m: Market, isle: string, heightAt: (x: number, z: number) => number): Folk {
  const yaw = m.yaw ?? 0, back = 1.05, x = m.x - Math.sin(yaw) * back, z = m.z - Math.cos(yaw) * back, y = heightAt(m.x, m.z);
  const at: [number, number, number] = [x, y, z];
  return new Folk(heightAt, [{
    look: dressed(isle, 0, LOOK[isle] ?? LOOK.porto!), name: TELLERS[isle]?.name ?? "Teller", talk: tellerTalk,
    steps: [{ go: [at], act: "stand", secs: 9, face: yaw }, { go: [at], act: "talk", secs: 2.5, face: yaw }, { go: [at], act: "stand", secs: 6, face: yaw - 0.4 }],
  }]);
}
