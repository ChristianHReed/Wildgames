/**
 * The medieval page: Fair Shores' game (game/) in a land of its own, 8 km of it, streamed round you as you travel
 * (land.ts), with one small town by a lake to try it in (town.ts). build.mjs bundles it into medieval/index.html.
 */
import { TITLE } from "./setting"; // (first: whose saves the game reads)
import { booted } from "../island/boot"; // (then: your own game back, if the page was left while visiting a friend online)
import { start } from "../farm/viewer";
import { useMoves } from "../farm/clips";
import moves from "../farm/clips.bin";
import { withGame } from "../game/game";
import { useMusic } from "../game/music";
import { setSeaChart } from "../game/helm";
import { savedLook } from "../farm/looks";
import { openCreator } from "../farm/creator";
import { loading, hideLoading } from "../farm/loading";
import { setOnlineIsles } from "../farm/online";
import type { Scene } from "../farm/scene";
import { Fair } from "../island/chain/fair";
import { MILLFORD, SALTMOUTH, TOWN, TOWN2, TOWN3, REALM } from "./terms";
import { loadRealm } from "./realm";
import { HALF, MAPPED, heightAt, makeLand, realmScene, rocksBy, waterAt, WILD, woodland } from "./land";
import { PATHS, townLayout } from "./town";
import { townsfolk } from "./folk";
import { lakeside, PACK, TRADES } from "./lakeside";
import { MARKET_NOW, millford, MILLFORD_TRADES } from "./millford-life";
import { DEPOT, LANDING as RIVER, O, millfordBoxes } from "./millford";
import { PORT_MARKET, saltmouth, SALTMOUTH_TRADES } from "./saltmouth-life";
import { DEPOT as PORT_DEPOT, HARBOUR as PORT, O as P, saltmouthBoxes } from "./saltmouth";
import { castle, CASTLE_TRADES } from "./castle-life";
import { bergel, giantsPass } from "./giants-pass-life";
import { dwarfHall, smiths } from "./dwarfhall-life";
import { SOLD } from "./shown";
import { SHOP } from "../game/economy";
import { DOOR_AT as HALL_DOOR } from "./dwarfhall";
import { MOOT } from "./giants-pass";
import { C } from "./castle";
import { DEN, FLOOR, POT_AT } from "./crags";
import { elvenGrove } from "./grove-life";
import { G, RING } from "./grove";
import { CarterWagon } from "./carter";
import { ALDERMERE, FAIRS, feasts } from "./feasts";
import { Campfires } from "../game/campfire";
import { INNS, inStreets, noFireAt, siteKeeps } from "./towns";
import { PIECES } from "./pieces";
import { Diggings } from "./diggings";
import { Trolls } from "./trolls";
import { Wildlife, huntingNow } from "./wildlife";
import { Den } from "./den";
import { IRON } from "./ironwood";
import { RealmMusic } from "./music";
import { Quests, type Wild } from "../game/quests";
import { KEEP, LAKE, MILL, QUAY, QUESTS, VOWS } from "./quests";
import { DEEP, Deep, groundAt, roughOf } from "./deep";
import { Valkyrie } from "./valkyrie";
import { ASH } from "./ash";
import { theAsh } from "./land-spirits";
import { Ravens } from "./ravens";
import { SerpentBones, SHELTER, SKULL } from "./serpent";

import { barrows } from "./barrow-life";
import { B as BARROW, BARROWS } from "./barrows";
import { Drops, Solid, found } from "./spoils";
import { OnShow } from "../game/shown";

/** why a campfire can't be laid at a place */
const noFire = (x: number, z: number) => (Math.hypot(x - G.x, z - G.z) < 60 ? "Not here. Everything round you seems to be holding its breath" : noFireAt(x, z) ? noFireAt(x, z) : BARROWS.some((o) => Math.hypot(x - o.x, z - o.z) < o.m.R) ? "Not on a grave. There are fire rings by the doors" : WILD.trunk(x, z, 1.3) ? "Too close to a tree" : null);

/** the game looks for shores and moorings this far round the town, not over the whole realm */
const NEAR = 560;

/** which of the realm's places is nearest: Lakeby, Millwath, the castle or Saltwick */
const nearest = (x: number, z: number) => [[0, 0], [O.x, O.z], [C.x, C.z], [P.x, P.z]].map(([a, b], i) => [Math.hypot(a! - x, b! - z), i] as const).sort((p, q) => p[0] - q[0])[0]![1];

/** the realm as the save in place has it (yours, or online the friend's you visit), to start at `at` */
function build(at?: Partial<Scene["spawn"]>): Scene {
  const phone = matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 600;
  const land = realmScene(phone), layout = townLayout(heightAt);
  layout.schools = [[2, 74], [-46, 84], [38, 92], [-20, 120], [-120, 130], [90, 170], [-230, 180], [10, 200], [-900, 1800], [-880, 1880], [-930, 1960], [-860, 1990], [-760, 560], ...SHELTER].map(([x, z]) => ({ x: x!, z: z! })).filter((p) => heightAt(p.x, p.z) < -1);
  layout.water = waterAt; layout.ground = groundAt;
  layout.voyages = [{ harbour: SALTMOUTH, name: DEEP.name, icon: "🌊", about: "Rough water, rich fishing, sunken gold", hours: 4, rough: 3, at: [DEEP.x, DEEP.z], r: 1500, to: { x: DEEP.x, z: DEEP.z + 520, yaw: Math.PI / 2 },
    out: "You clear the river's mouth and stand west, till the land goes down behind you and the swell gets up", home: "You put her stern to the swell and run east for Saltwick, with the gulls behind you" }];
  layout.finds = { kind: "wood", spots: woodland(), perDay: 8 };
  // (building pieces go up anywhere out of the towns' streets and off the roads, and on your own ground)
  const yours = layout.homestead!;
  layout.noClimb = (x, z) => (Math.hypot(x - G.x, z - G.z) < RING + 2.5 ? "Nothing but thorns: there is no holding on to that" : Math.abs(x - DEN.x) < DEN.hz + 1.5 && Math.abs(z - DEN.z) < DEN.hz + 1.5 ? "Great smooth stones, and not a crack to hold on to" : null);
  layout.pieces = { defs: PIECES, no: (x, z) => (x > yours.x0 && x < yours.x1 && z > yours.z0 && z < yours.z1 ? null : inStreets(x, z) ? "Not in the town's streets" : PATHS.dist(x, z) < 3 ? "Keep the road clear" : null) };
  const town = lakeside(heightAt), second = millford(heightAt, town.teams), hill = castle(heightAt, town.teams), port = saltmouth(heightAt, town.teams), giants = giantsPass(heightAt), all = [town, second, hill, port];
  layout.harbours = [...layout.harbours!, PORT(heightAt), RIVER(heightAt)];
  layout.towns = [{ isle: MILLFORD, market: MARKET_NOW, depot: { ...DEPOT, y: heightAt(DEPOT.x, DEPOT.z) } }, { isle: SALTMOUTH, market: PORT_MARKET, depot: { ...PORT_DEPOT, y: heightAt(PORT_DEPOT.x, PORT_DEPOT.z) } }]; layout.townJobs = (isle) => (isle === REALM ? town.work.done : isle === MILLFORD ? second.work.done : isle === SALTMOUTH ? port.work.done : 0);
  layout.inns = INNS;
  layout.fairs = FAIRS; layout.hunting = huntingNow;
  layout.stations = [...[...all, giants].flatMap((t) => t.stations), { at: "pot", x: POT_AT[0], y: FLOOR, z: POT_AT[1], yaw: DEN.yaw }]; // (and the trolls' cauldron)
  const boxes = layout.boxes!; layout.boxes = () => [...boxes(), ...millfordBoxes(heightAt), ...saltmouthBoxes(heightAt)];
  // (the work of the place you are in, and any you have in hand from the others)
  layout.work = (c) => { const here = nearest(c.me.x, c.me.z); return all.filter((t, i) => i === here || t.work.busy()).flatMap((t) => t.work.rows(c, false)); };
  // (what people ask of you, counted as work for their town and told at the foot of its board)
  // (what can be bought somewhere, which the Speech rune adds nothing to: what lies priced on shelves and stalls, and what trades and markets sell)
  let bought: Set<string> | null = null;
  layout.sold = (k) => k in SOLD || (bought ??= new Set([...PACK, ...[REALM, MILLFORD, SALTMOUTH].flatMap((t) => (SHOP[t] ?? []).map((o) => o.item)), ...[...TRADES, ...MILLFORD_TRADES, ...CASTLE_TRADES, ...SALTMOUTH_TRADES, bergel, smiths].flatMap((t) => (t.sells ?? []).map((o) => o.item))])).has(k);
  const boards = [[LAKE, town.work], [MILL, second.work], [KEEP, hill.work], [QUAY, port.work]] as const;
  layout.extras = () => {
    const wild = new Wildlife(WILD), trolls: Trolls = new Trolls(heightAt, (c) => quests.felled(["troll"], { cls: "waraxe", saddle: false }, c)), eco = wild.ecology, camp = new Campfires(heightAt, noFire), ravens = new Ravens({ ...WILD, kept: (x, z) => siteKeeps(x, z, 4) }, [[0, 0], [O.x, O.z], [C.x, C.z], [P.x, P.z], [ASH.x, ASH.z], [ASH.x, ASH.z]]), mounds = barrows(heightAt, () => camp.hearths, (kind, c) => quests.felled([kind === "king" ? "king" : "dead"], { cls: "sword", saddle: false }, c)), { dead } = mounds;
    layout.fishery = { stock: (x, z) => eco.stock(x, z), took: (x, z, n, big) => wild.fished(x, z, n, big), waters: (x, z) => eco.waters(x, z), seals: (x, z, r) => wild.swimmers(x, z, r), seized: (id) => wild.seized(id), orcas: (x, z) => wild.orcasAt(x, z) };
    // (the dead and the trolls are where they are: nobody has to bring them)
    const prey: Wild = { bring: (kind, x, z) => kind !== "troll" && kind !== "dead" && kind !== "king" && wild.bring(kind, x, z), nearest: (kind, x, z, r) => { if (kind === "troll") return trolls.nearest(x, z); if (kind !== "dead" && kind !== "king") return wild.nearest(kind, x, z, r); const o = dead.nearest(kind === "king"); return o && Math.hypot(o.x - x, o.z - z) < r ? o : null; } };
    const drops = new Drops(() => [...dead.fallen, ...trolls.fallen, ...giants.giants.fallen], heightAt), arms = new OnShow("arms-found", found(heightAt)); dead.robbed = (k) => drops.robbed(k);
    const quests: Quests = new Quests(QUESTS, heightAt, prey, (id) => boards.find(([k]) => k === id)?.[1].credit());
    for (const [id, w] of boards) w.asks = (c) => quests.asks(c, id);
    return [quests, townsfolk(heightAt, layout), ...[REALM, MILLFORD, SALTMOUTH, ALDERMERE].flatMap((id) => new Fair(id, FAIRS[id]!, heightAt).split()), ...feasts(heightAt, VOWS, (id, c) => quests.swear(id, c)), new Valkyrie(heightAt), new Deep(land.waterY ?? 0), ...theAsh(heightAt, (c) => { ravens.seen(); return [ravens.sight(c), { icon: "🦴", name: "The serpent's bones", sub: "in the sea off Saltwick, by boat", ...SKULL }, ...wild.about(ASH)].filter((s) => s !== null); }), ravens, new SerpentBones(heightAt), ...all.flatMap((t) => t.extras()), ...mounds.extras(), ...giants.extras(), ...elvenGrove().extras(), ...dwarfHall().extras(), wild, new Den(heightAt), ...trolls.split(), drops, arms, arms.mark, new Solid(heightAt), new Diggings(rocksBy), camp, new CarterWagon(town.ground)]; };
  setSeaChart({ close: MAPPED, roads: PATHS.lines, places: [{ name: TOWN, at: [0, 0] }, { name: TOWN2, at: [O.x, O.z] }, { name: TOWN3, at: [P.x, P.z] }, { name: "Aldermere Castle", at: [C.x, C.z], castle: true }, { name: "The Ash", at: [ASH.x, ASH.z], wood: true }, { name: "Ironwood", at: [IRON.x, IRON.z], wood: true }, { name: "Troll crags", at: [DEN.x, DEN.z], crag: true }, { name: DEEP.name, at: [DEEP.x, DEEP.z], sea: true }, { name: "The barrows", at: [BARROW.x, BARROW.z] }, { name: "The giants' pass", at: [(MOOT.x0 + MOOT.x1) / 2, (MOOT.z0 + MOOT.z1) / 2] }, { name: "Dwarves' hall", at: HALL_DOOR, crag: true }], here: REALM, rough: roughOf, seas: [DEEP.x, DEEP.z, DEEP.none + 40], isles: [{ id: REALM, name: TOWN, at: [0, 0], r: 60, half: HALF, near: true, heightAt, groundColor: (x, z) => {
    // (painted with the light from the north-west, so the hills and the mountain wall stand out)
    const c = land.stream!.farColor(x, z, heightAt(x, z), 32), k = Math.max(0.6, Math.min(1.35, 1 + (heightAt(x + 14, z + 14) - heightAt(x - 14, z - 14)) * 0.016));
    return [c[0] * k, c[1] * k, c[2] * k];
  } }] });
  const scene = withGame({ ...land, half: NEAR, reach: HALF }, layout);
  // (the land lists what stands in each tile from the whole scene's kinds: the town's and the game's)
  land.kinds = scene.kinds; land.spawn = { ...land.spawn, ...at };
  return Object.assign(land, { game: scene.game });
}

async function go() {
  document.title = TITLE; void booted;
  useMoves(moves); useMusic(new RealmMusic());
  await loadRealm();
  makeLand();
  setOnlineIsles((id, at) => id === REALM && (at ? build(at) : true)); // (joining a friend online: their realm)
  loading(`On the road to ${TOWN}`, () => start(build()));
}

const ask = new URLSearchParams(location.search).get("creator");
if (ask === "1" || (!savedLook() && ask !== "0")) { hideLoading(); void openCreator({ first: true }).then(go); } else void go();
