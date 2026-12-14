/** The island page: the viewer on the island scene, with the cozy survival loop on top (build.mjs bundles this into island/index.html). */
import { start } from "../farm/viewer";
import { islandScene } from "./island-scene";
import { withGame } from "../game/game";
import { CURRENT_ISLAND } from "../game/layout";

start(withGame(islandScene, CURRENT_ISLAND));
