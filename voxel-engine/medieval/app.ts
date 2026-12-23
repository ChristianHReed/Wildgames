/**
 * The medieval page: Fair Shores' game (game/) in a land of its own, 8 km of it, streamed round you as you travel
 * (land.ts), with one small town by a lake to try it in (town.ts). build.mjs bundles it into medieval/index.html.
 */
import { TITLE } from "./setting"; // (first: whose saves the game reads)
import { start } from "../farm/viewer";
import { useMoves } from "../farm/clips";
import moves from "../farm/clips.bin";
import { withGame } from "../game/game";
import { setSeaChart } from "../game/helm";
import { savedLook } from "../farm/looks";
import { openCreator } from "../farm/creator";
import { loading, hideLoading } from "../farm/loading";
import { Fair } from "../island/chain/fair";
import { TOWN, REALM } from "./terms";
import { loadRealm } from "./realm";
import { HALF, heightAt, makeLand, realmScene, waterAt, WILD, woodland } from "./land";
import { townLayout } from "./town";
import { townsfolk } from "./folk";
import { lakeside } from "./lakeside";
import { Wildlife } from "./wildlife";

/** the game looks for shores and moorings this far round the town, not over the whole realm */
const NEAR = 560;

async function go() {
  document.title = TITLE;
  useMoves(moves);
  await loadRealm();
  makeLand();
  const phone = matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 600;
  const land = realmScene(phone), layout = townLayout(heightAt);
  layout.schools = [[2, 74], [-46, 84], [38, 92], [-20, 120], [-120, 130], [90, 170], [-230, 180], [10, 200]].map(([x, z]) => ({ x: x!, z: z! })).filter((p) => heightAt(p.x, p.z) < -1);
  layout.water = waterAt;
  layout.finds = { kind: "wood", spots: woodland(), perDay: 8 };
  const town = lakeside(heightAt);
  layout.stations = town.stations; layout.work = town.work;
  layout.extras = () => [townsfolk(heightAt, layout), new Fair(REALM, layout.fair!, heightAt), ...town.extras(), new Wildlife(WILD)];
  setSeaChart({ here: REALM, rough: () => 0, isles: [{ id: REALM, name: TOWN, at: [0, 0], r: 60, half: HALF, near: true, heightAt, groundColor: (x, z) => {
    // (painted with the light from the north-west, so the hills and the mountain wall stand out)
    const c = land.stream!.farColor(x, z, heightAt(x, z), 32), k = Math.max(0.6, Math.min(1.35, 1 + (heightAt(x + 14, z + 14) - heightAt(x - 14, z - 14)) * 0.016));
    return [c[0] * k, c[1] * k, c[2] * k];
  } }] });
  const scene = withGame({ ...land, half: NEAR, reach: HALF }, layout);
  // (the land lists what stands in each tile from the whole scene's kinds: the town's and the game's)
  land.kinds = scene.kinds;
  loading(`On the road to ${TOWN}`, () => start(Object.assign(land, { game: scene.game })));
}

const ask = new URLSearchParams(location.search).get("creator");
if (ask === "1" || (!savedLook() && ask !== "0")) { hideLoading(); void openCreator({ first: true }).then(go); } else void go();
