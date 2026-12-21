/** The farm page: the viewer on the farm scene (build.mjs bundles this into index.html). */
import { start } from "./viewer";
import { farmScene } from "./farm-scene";
import { loading } from "./loading";

loading("Rowing out to the farm", () => start(farmScene));
