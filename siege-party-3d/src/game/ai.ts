import { BUILDINGS, COLS, ROWS, GOODS, MINE_TECHS, STORE_STEPS, TECHS, UNITS, canAfford, central, type BuildingKind, type TechKind, type UnitKind } from "./content";
import { prey } from "./wild";
import { IDS, ageOf, aiTryBuild, farmOwner, callCrew, manned, shelters, keepOf, landOf, seaOf, shoresOf, orderBoard, orderUnload, allied, armyCap, armyUsed, canReachNode, enlarge, hallOf, quote, techBlock, trade, hasComplete, orderGather, popCap, popUsed, research, trainUnit, type Node, type PlayerId, type Sim } from "./sim";

type Kind = Node["kind"];

/**
 * How each difficulty plays. `think` is the seconds between decisions and `gather` its work
 * speed. Times are seconds into the game; NEVER means not at that level. `early` and `late`
 * are when it first marches and with how many soldiers, and `rest` the breather it gives
 * after each attack. Easy stays in the first two ages with a small army, no ships or towers,
 * and leaves a person about twelve minutes to get going.
 */
const NEVER = 1e9;
export const LEVEL = [
  { think: 3.5, gather: 0.6, folk: 8, army: 6, farms: 1, town: 420, castle: NEVER, tower: NEVER, navy: NEVER, upgrades: 900, early: [720, 5], late: [1080, 4], rest: 300, fishers: 1 },
  { think: 1.8, gather: 0.85, folk: 10, army: 12, farms: 1, town: 240, castle: 600, tower: 480, navy: 600, upgrades: 480, early: [540, 6], late: [840, 5], rest: 180, fishers: 2 },
  { think: 1.1, gather: 1.05, folk: 14, army: 20, farms: 2, town: 160, castle: 360, tower: 300, navy: 360, upgrades: 260, early: [360, 8], late: [600, 5], rest: 90, fishers: 3 },
] as const;

function strength(sim: Sim, p: PlayerId) {
  const army = sim.units.filter((u) => u.owner === p && u.hp > 0 && u.kind !== "villager" && u.kind !== "fisher" && u.kind !== "transport").length;
  return army + sim.buildings.filter((b) => b.owner === p && !BUILDINGS[b.kind].wall).length * 0.5 + ageOf(sim, p) * 3;
}

/**
 * Whether computer `p` takes up an alliance. It keeps to one ally. On Easy it says yes; on
 * Normal it joins anyone not far ahead of it; on Hard only to face a third player who leads.
 */
export function aiAnswer(sim: Sim, p: PlayerId, from: PlayerId) {
  if (sim.allies[p]) return false;
  if (sim.level === 0) return true;
  const rivals = IDS.slice(0, sim.count).filter((q) => q !== p && q !== from && !sim.out[q]);
  const top = Math.max(0, ...rivals.map((q) => strength(sim, q)));
  const mine = strength(sim, p);
  const theirs = strength(sim, from);
  if (sim.level === 2) return top > Math.max(mine, theirs);
  return theirs <= mine * 1.4 + 6 || top > mine;
}

/** The nearest shore of home on the water that leads to the enemy, for a dock to ferry from. */
function portSpot(at: { x: number; y: number }, land: number, crossing: number[]) {
  for (let r = 2; r < Math.max(COLS, ROWS); r++)
    for (let y = Math.floor(at.y) - r; y <= at.y + r; y++)
      for (let x = Math.floor(at.x) - r; x <= at.x + r; x++) {
        if (Math.max(Math.abs(x - Math.floor(at.x)), Math.abs(y - Math.floor(at.y))) !== r || landOf(x, y) !== land) continue;
        if ([[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].some(([nx, ny]) => crossing.includes(seaOf(nx!, ny!)))) return { x, y };
      }
  return undefined;
}

export function aiThink(sim: Sim, p: PlayerId) {
  if (sim.phase !== "play") return;
  const level = LEVEL[sim.level]!;
  const foes = IDS.slice(0, sim.count).filter((q) => !sim.out[q] && !allied(sim, p, q));
  const mine = sim.buildings.filter((b) => b.owner === p && b.hp > 0);
  const folks = sim.units.filter((u) => u.owner === p && u.hp > 0 && u.kind === "villager");
  const military = sim.units.filter((u) => u.owner === p && u.hp > 0 && u.kind !== "villager" && !UNITS[u.kind].naval);
  const fishers = sim.units.filter((u) => u.owner === p && u.hp > 0 && u.kind === "fisher");
  const warships = sim.units.filter((u) => u.owner === p && u.hp > 0 && (u.kind === "galley" || u.kind === "bombard"));
  const age = ageOf(sim, p);
  // Normal and Hard watch what the other side fields and answer it: Archers for Levies,
  // Riders for Archers, Levies for Riders. Easy keeps its plain mix.
  const theirs = { militia: 0, archer: 0, rider: 0 };
  if (sim.level > 0) {
    for (const u of sim.units) if (u.hp > 0 && foes.includes(u.owner) && (u.kind === "militia" || u.kind === "archer" || u.kind === "rider")) theirs[u.kind]++;
  }
  const seen = theirs.militia + theirs.archer + theirs.rider;
  const share = seen < 4
    ? { rider: 0.2, archer: 0.3, militia: 0.4 }
    : { rider: 0.1 + (0.6 * theirs.archer) / seen, archer: 0.15 + (0.6 * theirs.militia) / seen, militia: 0.2 + (0.6 * theirs.rider) / seen };
  const archerHeavy = seen >= 4 && theirs.archer / seen > 0.4;
  const hall = hallOf(sim, p);
  if (!hall) return;
  const home = { x: hall.tx + 1.5, y: hall.ty + 1.5 };
  // the nearest enemy Hall or Castle, and whether the sea lies between
  const enemy = sim.buildings
    .filter((b) => foes.includes(b.owner) && central(b.kind) && b.hp > 0)
    .sort((a, b) => Math.hypot(a.tx - home.x, a.ty - home.y) - Math.hypot(b.tx - home.x, b.ty - home.y))[0];
  const myLand = landOf(home.x, home.y);
  const overSea = !!enemy && landOf(enemy.tx + 1.5, enemy.ty + 1.5) !== myLand;
  // the water that joins the two shores, and a dock on it
  const crossing = overSea ? [...shoresOf(myLand)].filter((w) => shoresOf(landOf(enemy!.tx + 1.5, enemy!.ty + 1.5)).has(w)) : [];
  const onCrossing = (b: { tx: number; ty: number; kind: BuildingKind }) => {
    const { w, h } = BUILDINGS[b.kind];
    for (let y = b.ty - 1; y <= b.ty + h; y++) for (let x = b.tx - 1; x <= b.tx + w; x++) if (crossing.includes(seaOf(x, y))) return true;
    return false;
  };
  const port = mine.find((b) => b.kind === "dock" && onCrossing(b));
  const ferries = sim.units.filter((u) => u.owner === p && u.hp > 0 && u.kind === "transport" && crossing.includes(seaOf(u.x, u.y)));
  const aboard = ferries.reduce((n, u) => n + (u.cargo?.length ?? 0), 0);

  const nearestNode = (kind: Kind, x: number, y: number) => {
    let best: Node | null = null;
    let bd = 1e9;
    for (const n of sim.nodes) {
      if (n.kind !== kind || n.sea || (!n.farm && n.amount <= 0) || (n.farm && farmOwner(sim, n) !== p)) continue;
      const d = Math.hypot(n.x + 0.5 - x, n.y + 0.5 - y);
      // stay near home, and skip anything walled in by forest or water
      if (d < bd && d < 38 && (!folks[0] || canReachNode(sim, folks[0], n))) {
        bd = d;
        best = n;
      }
    }
    return best;
  };

  // mines: a vein or seam near home with nothing on it yet
  const mineOf = (ore: "gold" | "stone") => mine.some((b) => b.kind === "mine" && b.ore === ore);
  const freeSeam = (ore: "gold" | "stone") => {
    let best: Node | null = null;
    let bd = 40;
    for (const n of sim.nodes) {
      if (!n.seam || n.kind !== ore) continue;
      const d = Math.hypot(n.x - hall.tx, n.y - hall.ty);
      if (d >= bd || sim.buildings.some((b) => b.hp > 0 && n.x >= b.tx && n.y >= b.ty && n.x < b.tx + BUILDINGS[b.kind].w && n.y < b.ty + BUILDINGS[b.kind].h)) continue;
      if (folks[0] && !canReachNode(sim, folks[0], n)) continue;
      bd = d;
      best = n;
    }
    return best;
  };

  const tally: Record<Kind, number> = { food: 0, wood: 0, gold: 0, stone: 0 };
  const job = (u: (typeof folks)[number]) => {
    if (u.order.t === "attack" && u.order.kind === "animal") return "food";
    if (u.order.t !== "gather" && u.order.t !== "drop") return null;
    const id = u.order.node;
    return sim.nodes.find((n) => n.id === id)?.kind ?? null;
  };
  for (const u of folks) {
    const k = job(u);
    if (k) tally[k] += 1;
  }
  const want: Record<Kind, number> = { food: 4, wood: 4, gold: 3, stone: 1 };
  const crew = level.folk;
  // a good whose store is full is no use gathering: those Folk go to something else
  const limit = keepOf(sim, p);
  const full = (k: Kind) => sim.res[p][k] >= limit - 15;
  for (const u of folks) {
    const k = job(u);
    if (k && full(k) && (u.order.t === "gather" || (u.order.t === "drop" && u.carryType === k))) {
      u.order = { t: "idle" };
      tally[k] -= 1;
    }
  }
  const order: Kind[] = ["wood", "food", "gold", "stone"].filter((k) => !full(k as Kind)) as Kind[];
  if (!order.length) order.push("wood");
  const shortest = () => order.reduce((a, b) => (tally[a] / want[a] <= tally[b] / want[b] ? a : b));
  const lacking = order.find((k) => tally[k] === 0);
  if (lacking && folks.length >= 4 && !folks.some((u) => u.order.t === "idle")) {
    const spare = folks.find((u) => u.carry < 1 && u.order.t === "gather" && tally[job(u) ?? lacking] > 1);
    if (spare) spare.order = { t: "idle" };
  }
  for (const u of folks) {
    if (u.order.t !== "idle") continue;
    const need = shortest();
    // deer and rabbits near home are quick food
    const game = need === "food" && Math.random() < 0.5 ? sim.animals.find((a) => prey(a) && a.hp > 0 && Math.hypot(a.x - home.x, a.y - home.y) < 14) : undefined;
    if (game) {
      u.order = { t: "attack", kind: "animal", id: game.id, resume: null };
      tally.food += 1;
      continue;
    }
    const node = nearestNode(need, home.x, home.y) ?? nearestNode("wood", home.x, home.y);
    if (!node) continue;
    orderGather(sim, [u], node.id);
    tally[need] += 1;
  }

  const count = (k: BuildingKind) => mine.filter((b) => b.kind === k).length;
  /** with a couple of Storehouses already, enlarge one (the smallest) rather than build yet another */
  const enlargeStore = () => {
    if (count("store") < 2) return false;
    const st = mine.filter((b) => b.kind === "store" && b.progress >= 1 && !b.upgrade && (b.level ?? 0) < STORE_STEPS.length).sort((a, b) => (a.level ?? 0) - (b.level ?? 0))[0];
    const next = st && STORE_STEPS[st.level ?? 0];
    if (!st || !next || next.age > age || !canAfford(sim.res[p], next.cost)) return false;
    const keepSel = sim.sel[p];
    sim.sel[p] = { units: [], building: st.id };
    enlarge(sim, p);
    sim.sel[p] = keepSel;
    return true;
  };

  // The next age comes first: once it is due, stop spending food until it is paid for.
  const nextAge: TechKind | null = age === 1 && sim.clock > level.town && folks.length >= Math.min(8, crew) ? "age2" : age === 2 && sim.clock > level.castle && folks.length >= Math.min(10, crew) ? "age3" : null;
  const wanted = nextAge && !techBlock(sim, p, nextAge) ? nextAge : null;
  const saving = !!wanted && !canAfford(sim.res[p], TECHS[wanted].cost);

  // the closest fishing water to home decides where a dock goes
  const shoal = sim.nodes
    .filter((n) => n.sea && n.amount > 0)
    .map((n) => ({ n, d: Math.hypot(n.x - home.x, n.y - home.y) }))
    .filter((o) => o.d < 30)
    .sort((a, b) => a.d - b.d)[0]?.n;
  if (!mine.some((b) => b.progress < 1)) {
    const wood = sim.res[p].wood;
    // a storehouse beside any resource that has become a long walk
    let far: Node | null = null;
    if (wood >= 80 && count("store") < 3) {
      for (const k of ["wood", "gold"] as const) {
        const n = nearestNode(k, home.x, home.y);
        if (!n) continue;
        const walk = Math.min(...mine.filter((b) => central(b.kind) || b.kind === "store").map((b) => Math.hypot(b.tx - n.x, b.ty - n.y)));
        if (walk > 12) far = n;
      }
    }
    const navyRoom = 5;
    // a store close to full: another Storehouse by home
    // (only as much room as its plans need: more food than it can spend is no reason to keep building)
    const crowded = limit < [0, 700, 1300, 2200][age]! && (["food", "wood", "gold", "stone"] as const).some((k) => sim.res[p][k] >= limit * 0.85);
    if (popUsed(sim, p) >= popCap(sim, p) - 2 && popCap(sim, p) < crew + 8) aiTryBuild(sim, p, "house");
    else if (crowded && enlargeStore()) {
      // a Storehouse made bigger
    } else if (crowded && wood >= 80 && count("store") < 8) aiTryBuild(sim, p, "store");
    // more barracks when the soldiers have run out of room
    else if (count("barracks") && !mine.some((b) => b.kind === "barracks" && b.progress < 1) && armyUsed(sim, p) >= armyCap(sim, p) - 1 && armyCap(sim, p) < level.army + navyRoom && wood >= 190) aiTryBuild(sim, p, "barracks");
    else if (far) aiTryBuild(sim, p, "store", far);
    else if (count("farm") < level.farms && folks.length >= 5) aiTryBuild(sim, p, "farm");
    else if (!count("barracks") && folks.length >= 6) aiTryBuild(sim, p, "barracks");
    else if (!count("dock") && shoal && sim.clock > 120 && wood >= 120 && aiTryBuild(sim, p, "dock", shoal)) {
      // placed
    } else if (crossing.length && !port && sim.clock > 150 && wood >= 120 && aiTryBuild(sim, p, "dock", portSpot(home, myLand, crossing))) {
      // across the sea: a dock for the transports
    } else if (age >= 2 && hasComplete(sim, p, "barracks") && !count("range")) aiTryBuild(sim, p, "range");
    else if (age >= 2 && hasComplete(sim, p, "range") && !count("smithy")) aiTryBuild(sim, p, "smithy");
    // a mine on the nearest free gold vein, then stone seam
    else if (age >= 2 && wood >= 180 && !mineOf("gold") && freeSeam("gold") && aiTryBuild(sim, p, "mine", freeSeam("gold")!)) {
      // placed
    } else if (age >= 2 && wood >= 180 && !mineOf("stone") && freeSeam("stone") && aiTryBuild(sim, p, "mine", freeSeam("stone")!)) {
      // placed
    }
    else if (age >= 2 && archerHeavy && !count("stable") && wood >= 200) aiTryBuild(sim, p, "stable");
    else if (age >= 2 && sim.clock > level.tower && !count("tower")) aiTryBuild(sim, p, "tower");
    else if (age >= 2 && sim.clock > level.tower + 20 && !count("stable") && wood >= 200) aiTryBuild(sim, p, "stable");
    else if (sim.level === 2 && count("barracks") < 2 && wood >= 260) aiTryBuild(sim, p, "barracks");
    else if (age >= 3 && !count("workshop") && wood >= 220) aiTryBuild(sim, p, "workshop");
    else if (age >= 3 && !count("market") && wood >= 260) aiTryBuild(sim, p, "market");
    else if (age >= 3 && !count("castle") && sim.level > 0 && sim.res[p].stone >= 520 && wood >= 260) aiTryBuild(sim, p, "castle");
  }

  for (const u of fishers) {
    // with no room for more food the boats rest
    if (full("food")) {
      if (u.order.t === "gather" || u.order.t === "drop") u.order = { t: "idle" };
      continue;
    }
    if (u.order.t !== "idle") continue;
    let best: Node | null = null;
    let bd = 1e9;
    for (const n of sim.nodes) {
      if (!n.sea || n.amount <= 0) continue;
      const d = Math.hypot(n.x - u.x, n.y - u.y);
      if (d < bd && canReachNode(sim, u, n)) {
        bd = d;
        best = n;
      }
    }
    if (best) orderGather(sim, [u], best.id);
  }

  // ships wait for their crews: call them (Folk from work for a fishing boat, free soldiers for a warship)
  for (const u of [...fishers, ...warships]) if (!manned(u)) callCrew(sim, u, true);
  // archers man the towers, which shoot only with archers in them
  for (const t of mine) {
    if (t.kind !== "tower" || t.progress < 1) continue;
    const coming = military.filter((u) => u.order.t === "shelter" && u.order.id === t.id).length;
    const want = (sim.level === 2 ? 3 : 2) - (t.inside?.length ?? 0) - coming;
    if (want <= 0) continue;
    const at = { x: t.tx + 0.5, y: t.ty + 0.5 };
    const free = military
      .filter((u) => u.kind === "archer" && u.order.t === "idle" && !u.onWall && shelters(t, u) && Math.hypot(u.x - at.x, u.y - at.y) < 30)
      .sort((m, n) => Math.hypot(m.x - at.x, m.y - at.y) - Math.hypot(n.x - at.x, n.y - at.y));
    for (const u of free.slice(0, want)) {
      u.order = { t: "shelter", id: t.id };
      u.path = [];
      u.goalKey = "";
    }
  }

  const keep = sim.sel[p];
  const train = (kind: BuildingKind, unit: UnitKind) => {
    const b = mine.find((o) => o.kind === kind && o.progress >= 1 && o.queue.length < 2);
    if (!b) return;
    sim.sel[p] = { units: [], building: b.id };
    trainUnit(sim, p, unit);
  };
  const research1 = (at: BuildingKind, tech: TechKind) => {
    const b = mine.find((o) => o.kind === at && o.progress >= 1 && !o.research);
    if (!b || techBlock(sim, p, tech) || !canAfford(sim.res[p], TECHS[tech].cost)) return;
    sim.sel[p] = { units: [], building: b.id };
    research(sim, p, tech);
  };
  if (wanted) research1("town", wanted);
  // a mine digs faster with each of its upgrades
  if (!saving && mine.some((o) => o.kind === "mine" && o.progress >= 1)) for (const t of MINE_TECHS) research1("mine", t);
  // at the market: sell what there is far too much of for what is running short
  if (mine.some((o) => o.kind === "market" && o.progress >= 1)) {
    const res = sim.res[p];
    const rich = GOODS.filter((g) => res[g] > Math.min(900, limit * 0.85)).sort((x, y) => res[y] - res[x])[0];
    const poor = GOODS.filter((g) => res[g] < 150).sort((x, y) => res[x] - res[y])[0];
    if (rich) trade(sim, p, rich, false);
    if (poor && res.gold > quote(sim, p, poor).buy + 150) trade(sim, p, poor, true);
  }
  // short of room in the Town age: enlarge a cottage rather than build another
  const cottage = mine.find((o) => o.kind === "house" && o.progress >= 1 && !o.upgrade);
  if (cottage && age >= 2 && !mine.some((o) => o.upgrade) && popUsed(sim, p) >= popCap(sim, p) - 3 && canAfford(sim.res[p], { wood: 160, stone: 110 })) {
    sim.sel[p] = { units: [], building: cottage.id };
    enlarge(sim, p);
  }
  if (folks.length + hall.queue.length < crew && !(saving && folks.length >= 9)) train(hall.kind, "villager");
  const have = (k: UnitKind) => military.filter((u) => u.kind === k).length;
  // (one ship at a time waits for its crew)
  const queued = (kinds: UnitKind[]) => mine.some((b) => b.queue.some((q) => kinds.includes(q.kind)));
  if (fishers.length < level.fishers && fishers.every(manned) && !queued(["fisher"])) train("dock", "fisher");
  // across the sea, a transport is ready by the time the first wave is
  if (port && port.progress >= 1 && !ferries.length && !port.queue.some((q) => q.kind === "transport") && military.length >= Math.min(level.early[1], level.army) - 2) {
    sim.sel[p] = { units: [], building: port.id };
    trainUnit(sim, p, "transport");
  }
  if (!saving || military.length < 4) {
    if (military.length < level.army) {
      if (have("ram") < (sim.level === 0 ? 0 : 2)) train("workshop", "ram");
      if (have("rider") < level.army * share.rider) train("stable", "rider");
      if (have("archer") < level.army * share.archer) train("range", "archer");
      if (have("militia") < level.army * share.militia) train("barracks", "militia");
      // the answer it wants may not be open yet: Levies rather than nothing
      const top = share.rider > share.archer && share.rider > share.militia ? "stable" : share.archer > share.militia ? "range" : "barracks";
      if (sim.level > 0 && military.length < level.army * 0.6 && !hasComplete(sim, p, top)) train("barracks", "militia");
    }
    if (sim.clock > level.navy && warships.every(manned) && !queued(["galley", "bombard"])) {
      if (warships.filter((u) => u.kind === "bombard").length < 2) train("dock", "bombard");
      else if (warships.filter((u) => u.kind === "galley").length < 3) train("dock", "galley");
    }
    if (sim.clock > level.upgrades) {
      for (const t of Object.keys(TECHS) as TechKind[]) if (t !== "age2" && t !== "age3") research1(TECHS[t].at, t);
    }
  }
  sim.sel[p] = keep;

  // Warships hunt enemy docks and boats, wherever the water lets them go.
  if (warships.length >= 2) {
    const prey = sim.buildings.find((b) => foes.includes(b.owner) && b.kind === "dock" && b.hp > 0 && b.seen & (1 << p)) ?? null;
    const boat = sim.units.find((u) => foes.includes(u.owner) && u.hp > 0 && UNITS[u.kind].naval);
    const goal = prey ? { x: prey.tx + 1, y: prey.ty + 1 } : boat ? { x: boat.x, y: boat.y } : null;
    if (goal) {
      for (const u of warships) {
        if (u.order.t !== "idle") continue;
        u.order = { t: "move", ...goal, hunt: true };
        u.goalKey = "";
      }
    }
  }

  // Attack in waves: gather a group, then commit it until it is spent.
  const due = ([after, size]: readonly [number, number]) => sim.clock > after && military.length >= size;
  if (!sim.aiAttack[p] && sim.clock >= sim.aiRest[p] && (due(level.early) || due(level.late))) sim.aiAttack[p] = true;
  if (sim.aiAttack[p] && military.length + aboard <= 2) {
    // the wave is spent: catch breath before the next
    sim.aiAttack[p] = false;
    sim.aiRest[p] = sim.clock + level.rest;
  }
  if (sim.aiAttack[p] && enemy && overSea) {
    // ferry the wave across: load whoever waits at home, sail when they are all on board
    for (const boat of ferries) {
      if (boat.order.t === "unload") continue;
      const coming = military.filter((u) => u.order.t === "board" && u.order.id === boat.id).length;
      if (boat.cargo?.length && !coming) {
        orderUnload(sim, p, boat, enemy.tx + 1.5, enemy.ty + 1.5);
        continue;
      }
      const waiting = military.filter((u) => landOf(u.x, u.y) === myLand && (u.order.t === "idle" || (u.order.t === "move" && u.order.hunt)));
      if (waiting.length && !coming) orderBoard(sim, p, boat, waiting);
    }
  }
  if (sim.aiAttack[p]) {
    // march on the nearest enemy hall
    if (!enemy) return;
    const side = home.y < enemy.ty ? -0.5 : BUILDINGS.town.h + 0.5;
    for (const u of military) {
      if (u.order.t !== "idle") continue;
      // those still at home wait for the transport
      if (overSea && landOf(u.x, u.y) === myLand) continue;
      u.order = { t: "move", x: enemy.tx + BUILDINGS.town.w / 2, y: enemy.ty + side, hunt: true };
      if (Math.hypot(enemy.tx - u.x, enemy.ty - u.y) < 6 || u.kind === "ram") u.order = { t: "attack", kind: "building", id: enemy.id, resume: null };
      u.goalKey = "";
    }
  }
}
