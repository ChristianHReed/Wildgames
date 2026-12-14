/**
 * Everything a player can do, as plain data. The same list is used by a player at this
 * screen and by one playing from another device, whose requests are checked here.
 */
import { BUILDINGS, BUILD_KINDS, GOODS, SEATS, TECHS, UNIT_KINDS, AGES, type BuildingKind, type Good, type TechKind, type UnitKind } from "./content";
import {
  IDS, ageOf, commandTap, demolish, diplomacy, enlarge, hallsOf, research, trade, selectGroup, setPlace, toggleHunt, toggleSentry, trainUnit, unloadSelected, finishRoute, takeShelter, ringBell, letOutAll, findCrew, crewAshore,
  type PlayerId, type Sim, type TapAim,
} from "./sim";

const GROUPS = ["folk", "host", "idle", "fleet"] as const;
export type Group = (typeof GROUPS)[number];

export type Cmd =
  /** reach: how far a fingertip spans, in tiles; aim: what the screen saw under it */
  | { t: "tap"; x: number; y: number; reach?: number; aim?: TapAim }
  /** with a mouse: a left click picks (add: Shift), a right click sends, a dragged box picks these people */
  | { t: "pick"; x: number; y: number; add?: boolean }
  | { t: "order"; x: number; y: number }
  | { t: "select"; ids: number[]; add?: boolean }
  | { t: "build"; kind: BuildingKind | null }
  | { t: "locked"; kind: BuildingKind }
  | { t: "newline" }
  | { t: "group"; which: Group }
  | { t: "hunt" }
  | { t: "demolish" }
  | { t: "sentry" }
  /** finish marking a sentry route (keep it, or drop it) */
  | { t: "route"; keep: boolean }
  /** Folk (or the chosen people) into the nearest shelter */
  | { t: "shelter" }
  /** the bell at a Hall or Castle: Folk round about run for shelter */
  | { t: "bell" }
  /** everyone out of the chosen building */
  | { t: "letout" }
  /** call crew for the chosen ships, or set their crews ashore */
  | { t: "findcrew" }
  | { t: "ashore" }
  | { t: "enlarge" }
  | { t: "trade"; good: Good; buy: boolean }
  | { t: "research"; tech: TechKind }
  | { t: "train"; kind: UnitKind }
  | { t: "hall" }
  | { t: "clear" }
  | { t: "unload" }
  | { t: "ally"; who: number };

export function act(sim: Sim, p: PlayerId, c: Cmd) {
  if (sim.phase !== "play" || sim.out[p] || p >= sim.count + sim.partners || !c) return;
  const isBuilding = (k: unknown): k is BuildingKind => BUILD_KINDS.includes(k as BuildingKind) && !!BUILDINGS[k as BuildingKind].place;
  switch (c.t) {
    case "tap":
      if (Number.isFinite(c.x) && Number.isFinite(c.y)) {
        const aim = c.aim && typeof c.aim === "object" && ["unit", "building", "node", "animal", "ground"].includes(c.aim.kind) ? { kind: c.aim.kind, id: Number.isFinite(c.aim.id) ? c.aim.id : undefined } : undefined;
        commandTap(sim, p, c.x, c.y, "tap", false, Number.isFinite(c.reach) ? Number(c.reach) : 0, aim);
      }
      break;
    case "pick":
      if (Number.isFinite(c.x) && Number.isFinite(c.y)) commandTap(sim, p, c.x, c.y, "pick", !!c.add);
      break;
    case "order":
      if (Number.isFinite(c.x) && Number.isFinite(c.y)) commandTap(sim, p, c.x, c.y, "order");
      break;
    case "select": {
      if (!Array.isArray(c.ids) || sim.place[p]) break;
      const mine = new Set(sim.units.filter((u) => u.owner === sim.lead[p] && u.hp > 0 && !u.aboard).map((u) => u.id));
      const ids = c.ids.filter((id) => mine.has(id)).slice(0, 500);
      sim.sel[p] = { units: c.add ? [...new Set([...sim.sel[p].units, ...ids])] : ids, building: null };
      break;
    }
    case "build":
      if (c.kind === null || isBuilding(c.kind)) setPlace(sim, p, c.kind);
      break;
    case "locked": {
      if (!isBuilding(c.kind)) break;
      const spec = BUILDINGS[c.kind];
      const text = spec.age > ageOf(sim, p) ? `Reach the ${AGES[spec.age]} age at your Hall first` : spec.need ? `Build a ${BUILDINGS[spec.need].name} first` : "";
      sim.note[p] = { text, t: 2.4 };
      break;
    }
    case "newline":
      sim.anchor[p] = null;
      break;
    case "group":
      if (!GROUPS.includes(c.which)) break;
      setPlace(sim, p, null);
      selectGroup(sim, p, c.which);
      break;
    case "hunt":
      toggleHunt(sim, p);
      break;
    case "sentry":
      toggleSentry(sim, p);
      break;
    case "route":
      finishRoute(sim, p, !!c.keep);
      break;
    case "shelter":
      takeShelter(sim, p);
      break;
    case "bell":
      ringBell(sim, p);
      break;
    case "letout":
      letOutAll(sim, p);
      break;
    case "findcrew":
      findCrew(sim, p);
      break;
    case "ashore":
      crewAshore(sim, p);
      break;
    case "enlarge":
      enlarge(sim, p);
      break;
    case "trade":
      if (GOODS.includes(c.good)) trade(sim, p, c.good, !!c.buy);
      break;
    case "demolish":
      demolish(sim, p);
      break;
    case "research":
      if (Object.hasOwn(TECHS, c.tech)) research(sim, p, c.tech);
      break;
    case "train":
      if (UNIT_KINDS.includes(c.kind)) trainUnit(sim, p, c.kind);
      break;
    case "hall": {
      // the first Hall, then the next each time
      const halls = hallsOf(sim, p);
      if (!halls.length || sim.place[p]) break;
      const now = halls.findIndex((b) => b.id === sim.sel[p].building);
      sim.sel[p] = { units: [], building: halls[(now + 1) % halls.length]!.id };
      break;
    }
    case "clear":
      setPlace(sim, p, null);
      sim.sel[p] = { units: [], building: null };
      break;
    case "unload":
      unloadSelected(sim, p);
      break;
    case "ally":
      // alliances are made between kingdoms, whoever of its crew asks
      if (IDS.includes(c.who as PlayerId) && SEATS[c.who]) diplomacy(sim, sim.lead[p], c.who as PlayerId);
      break;
  }
  sim.uiDirty = true;
}
