/** The island page: the viewer on the island scene (build.mjs bundles this into island/index.html). */
import { start } from "../farm/viewer";
import { islandScene } from "./island-scene";

start(islandScene);
