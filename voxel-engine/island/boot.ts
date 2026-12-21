/**
 * Runs before anything else on the island page reads the save: a page opened while a friend's world was still being
 * visited online (closed or reloaded while away, farm/online.ts) puts your own game back first.
 */
import { endVisit } from "../game/saves";
/** (used by island/app.ts, so the bundler keeps this file, and runs it first) */
export const booted = endVisit();
