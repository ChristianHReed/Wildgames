/**
 * The island page: a chain of islands (island/chain/), the cozy survival loop on each. You start on the small home
 * isle (or the island in ?isle=home|skerry|porto|porto-wood|porto-ridge|porto-bay|highfield|vinara|cay|wreck|ember|seals); sailing into another island's waters builds
 * the world afresh for it (build.mjs bundles this into island/index.html).
 */
import { booted } from "./boot"; // (first: your own game back, if the page was left while visiting a friend online)
import { start } from "../farm/viewer";
import type { Scene } from "../farm/scene";
import type { SectionScene } from "./island-scene";
import { withGame } from "../game/game";
import { setOpenSea } from "../game/boat";
import { ISLES, PARTS, isle, placeOf, lastIsle, takeArrival, takeCarried, type Isle } from "./chain/chart";
import { Voyage, Beyond, setPlayable, CHAIN_SEA } from "./chain/voyage";
import { ISLANDERS } from "./chain/islanders";
import { ISLETS } from "./chain/islets";
import { Wildlife } from "./chain/wildlife";
import { Seas } from "./chain/seas";
import { Fair } from "./chain/fair";
import { savedLook } from "../farm/looks";
import { openCreator } from "../farm/creator";
import { loading, hideLoading, rowingTo, walkingTo } from "../farm/loading";
import { setOnlineIsles } from "../farm/online";

setOpenSea(CHAIN_SEA);
const made = new Map<Isle, Scene>();
const playable = (i: Isle) => {
  let s = made.get(i);
  if (!s) {
    s = withGame(i.scene, { ...i.layout, isle: i.id, extras: () => [new Voyage(i), new Seas(i), ISLANDERS[i.id](i.scene.heightAt), ...(i.wild ? [new Wildlife(i.scene.heightAt, i.scene.waterY, ISLETS.find((o) => o.id === i.id)!.herds)] : []), ...(i.part ? [new Beyond(i.scene as SectionScene)] : []), ...(i.layout.fair ? [new Fair(i.id, i.layout.fair, i.scene.heightAt)] : [])], arrive: () => takeArrival(i.id), carryIn: takeCarried });
    made.set(i, s);
  }
  return s;
};
setPlayable(playable);
void booted;
setOnlineIsles((id) => { const i = placeOf(id); return i ? playable(i) : false; }); // (joining a friend online: their island)
const url = new URLSearchParams(location.search), q = url.get("isle");
const go = () => {
  const first = isle(placeOf(q)?.id ?? lastIsle());
  loading(first.layout.whole ? walkingTo(first.name) : rowingTo(first.name), () => start(playable(first))); // (the old man rows while the island is built)
};
// a new player names and makes their islander first, then enters the world (?creator=1 always asks, 0 never does)
const ask = url.get("creator");
if (ask === "1" || (!savedLook() && ask !== "0")) { hideLoading(); openCreator({ first: true }).then(go); } else go();
Object.assign(window, { __chain: [...ISLES, ...PARTS] });
