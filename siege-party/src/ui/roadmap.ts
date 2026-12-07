// The road through the ages: what to do in each age, what moving up needs, and what each age
// opens. The lists and costs come from the game's own rules, so they stay right as the game changes.
// Given a game in play, it also shows where that kingdom is and what it still needs.

import { AGES, BUILDINGS, TECHS, UNITS, type BuildingKind, type Cost, type TechKind, type UnitKind, HALL_KEEPS, KEEPS, STORE_STEPS } from "../game/content";
import { ageOf, hasComplete, type PlayerId, type Sim } from "../game/sim";

const RES = ["food", "wood", "gold", "stone"] as const;
const costText = (c: Cost) => RES.filter((r) => c[r]).map((r) => `${c[r]} ${r}`).join(", ");
const list = (names: string[]) => (names.length ? names.join(", ") : "—");

/** What to do in each age, in order: the plan, then the aim. */
const PLAN: Record<1 | 2 | 3, { aim: string; steps: string[] }> = {
  1: {
    aim: "Grow your town and get ready for the Town age.",
    steps: [
      "Keep the Hall training Folk the whole time; aim for about 15.",
      "Folk on berries and hunting first, then Fields (they never run out) as the bushes are picked bare.",
      "A Storehouse by the nearest wood; send most new Folk to chop.",
      "Build a Cottage whenever you are within 2 of your people limit.",
      "Research Tools at the Storehouse: everyone gathers faster.",
      `Watch your stores: the Hall keeps ${HALL_KEEPS[1]} of each good; each Storehouse adds ${KEEPS.store}, or ${STORE_STEPS[0]!.keeps} once enlarged.`,
      "Build a Barracks (or a Dock on a water map), train a few Levies, and save up for the Town age.",
    ],
  },
  2: {
    aim: "Start on gold, build an army that answers theirs, and get ready for the Castle age.",
    steps: [
      "Put Folk on gold (and on stone for towers, stone walls and, later, a Castle). Build a Mine on a gold vein or stone seam at a mountain's foot: it never runs out, and its upgrades speed it up.",
      "Keep food coming in: every dawn each of the Folk eats, and soldiers want food and gold.",
      "Build a Smithy and research Blades and Armor; the Castle age needs the Smithy.",
      "Add a Range and a Stable, and mix Levies, Archers and Riders.",
      "Guard the way in with Towers and Stone walls: a Tower shoots only with Archers in it, and one built along a wall is part of it. Send a Sentry along the walls.",
      "Enlarge Cottages into Manors for room.",
      "Raise a second Hall (Expand) by far-off wood, gold or stone: more Folk at once, a shorter walk, and a spare should one fall.",
      "On a water map, Galleys hold the sea and Oak hulls toughen them; each needs two Levies or Archers aboard to sail.",
      `Save up for the Castle age (the Hall now keeps ${HALL_KEEPS[2]} of each; enlarge Storehouses into Warehouses if you need room).`,
    ],
  },
  3: {
    aim: "Break their defences and finish it.",
    steps: [
      "Build a Workshop: Rams (and Bombard ships) are what break walls, towers and Halls.",
      "Research the top upgrades: Blades II, Armor II, Longbows, Lancers, Fire shot.",
      "A Castle keeps you in the game even if your Hall falls.",
      "A Market turns spare food, wood or stone into gold, but the more you sell at once the less it fetches: sell a little at a time.",
      "March with Rams in front, Levies guarding them and Archers and Riders behind.",
    ],
  },
};

/** What an age opens: buildings Folk can raise, units, upgrades. */
function opens(age: number) {
  const buildings = (Object.keys(BUILDINGS) as BuildingKind[]).filter((k) => BUILDINGS[k].age === age).map((k) => BUILDINGS[k].name);
  const units = (Object.keys(UNITS) as UnitKind[]).filter((k) => (UNITS[k].age ?? 1) === age).map((k) => UNITS[k].name);
  const techs = (Object.keys(TECHS) as TechKind[]).filter((k) => TECHS[k].age === age && k !== "age2" && k !== "age3").map((k) => `${TECHS[k].name} (${TECHS[k].effect})`);
  return { buildings, units, techs };
}

const tick = (done: boolean) => (done ? `<b class="yes">✓</b>` : `<b class="no">○</b>`);

/**
 * The road map as HTML. With a game and a player, each age says whether it is behind you, where
 * you are, or ahead, and the next step up lists what is still needed.
 */
export function roadmap(sim?: Sim, p?: PlayerId) {
  const now = sim && p !== undefined ? ageOf(sim, p) : 0;
  const up: Record<number, TechKind> = { 1: "age2", 2: "age3" };
  const parts: string[] = [`<div class="road">`];
  for (const age of [1, 2, 3] as const) {
    const plan = PLAN[age];
    const o = opens(age);
    const where = !now ? "" : age < now ? ` <span class="tag done">done ✓</span>` : age === now ? ` <span class="tag here">you are here</span>` : "";
    parts.push(`<details${(!now && age === 1) || age === now ? " open" : ""}><summary>${age} · ${AGES[age]} age${where}</summary>`);
    parts.push(`<p class="aim">${plan.aim}</p><ol>${plan.steps.map((s) => `<li>${s}</li>`).join("")}</ol>`);
    parts.push(`<p class="opens"><b>Opens:</b> ${list(o.buildings)}${o.units.length ? ` · <b>Units:</b> ${list(o.units)}` : ""}${o.techs.length ? ` · <b>Upgrades:</b> ${list(o.techs)}` : ""}</p>`);
    const step = up[age];
    if (step) {
      const t = TECHS[step];
      const needs = t.needs ?? [];
      if (sim && p !== undefined && age === now) {
        // what is still missing, ticked off as it comes
        const res = sim.res[sim.lead[p]];
        const built = !needs.length || needs.some((k) => hasComplete(sim, p, k));
        const busy = sim.buildings.some((b) => b.owner === sim.lead[p] && b.research?.tech === step);
        const rows = [
          ...(needs.length ? [`${tick(built)} a ${needs.map((k) => BUILDINGS[k].name).join(" or a ")}`] : []),
          ...RES.filter((r) => t.cost[r]).map((r) => `${tick(Math.floor(res[r]) >= t.cost[r]!)} ${Math.min(Math.floor(res[r]), t.cost[r]!)} / ${t.cost[r]} ${r}`),
        ];
        parts.push(`<div class="next"><b>Next: ${t.name}</b>${busy ? " — under way at your Hall" : ""}<ul>${rows.map((r) => `<li>${r}</li>`).join("")}</ul><p>Then tap your Hall and choose ${t.name} (${t.time} s).</p></div>`);
      } else {
        parts.push(`<div class="next"><b>To reach the ${t.name}:</b> ${needs.length ? `a ${needs.map((k) => BUILDINGS[k].name).join(" or a ")}, ` : ""}${costText(t.cost)}; then ${t.time} s at your Hall.</div>`);
      }
    } else if (!sim || age === now) {
      parts.push(`<div class="next"><b>To win:</b> be the last kingdom with a Hall or Castle standing.</div>`);
    }
    parts.push(`</details>`);
  }
  parts.push(`</div>`);
  return parts.join("");
}
