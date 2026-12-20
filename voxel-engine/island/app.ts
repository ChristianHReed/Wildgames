/**
 * The island page: a chain of islands (island/chain/), the cozy survival loop on each. You start on the small home
 * isle (or the island in ?isle=home|skerry|porto|highfield|vinara); sailing into another island's waters builds
 * the world afresh for it (build.mjs bundles this into island/index.html).
 */
import { start } from "../farm/viewer";
import type { Scene } from "../farm/scene";
import { withGame } from "../game/game";
import { setOpenSea } from "../game/boat";
import { ISLES, isle, lastIsle, takeArrival, type Isle } from "./chain/chart";
import { Voyage, setPlayable, CHAIN_SEA } from "./chain/voyage";
import { ISLANDERS } from "./chain/islanders";
import { Seas } from "./chain/seas";
import { Fair } from "./chain/fair";

setOpenSea(CHAIN_SEA);
const made = new Map<Isle, Scene>();
const playable = (i: Isle) => {
  let s = made.get(i);
  if (!s) {
    s = withGame(i.scene, { ...i.layout, isle: i.id, extras: () => [new Voyage(i), new Seas(i), ISLANDERS[i.id](i.scene.heightAt), ...(i.layout.fair ? [new Fair(i.id, i.layout.fair, i.scene.heightAt)] : [])], arrive: () => takeArrival(i.id) });
    made.set(i, s);
  }
  return s;
};
setPlayable(playable);
const q = new URLSearchParams(location.search).get("isle");
start(playable(isle(q && ISLES.some((i) => i.id === q) ? q : lastIsle())));
Object.assign(window, { __chain: ISLES });
