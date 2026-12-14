/** The island page: the viewer on the island scene, with the cozy survival loop on top (build.mjs bundles this into island/index.html). */
import { start } from "../farm/viewer";
import { islandScene, ISLAND_LAYOUT } from "./island-scene";
import { withGame } from "../game/game";

start(withGame(islandScene, ISLAND_LAYOUT));
Object.assign(window, { __island: ISLAND_LAYOUT });
