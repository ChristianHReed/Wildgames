/**
 * What the wild gives: every plant, bush and tree of the realm (undergrowth.ts, trees.ts) and what you have in your bag for
 * cutting it, season by season. Nothing grows here that is good for nothing: `npm run realm` goes through every plant in
 * every season, and through what each thing in `RAW` can be turned into (terms.ts: food, cloth, rope, arrows, poison, feed...).
 *
 *  - A plant gives what it bears now (`bears`): berries when they are ripe, mushrooms in autumn, down when the heads have
 *    opened. When it bears nothing its greenery is still good for the compost heap, or for a bed: `Leaves`.
 *  - What has gone from sight in a season (garlic in winter) gives nothing: there is nothing there to cut.
 *  - Every tree gives wood; a bush or a tree in fruit gives its fruit besides, once, when it is felled.
 *
 * The amounts are for a whole plant; farm/world.ts hands them out by the stalk. What is gathered goes in a pouch of its own
 * and takes no slot of the pack (game/pack.ts).
 */
import type { SeasonId as Season } from "../game/seasons";
import { PLANTS, type PlantName } from "./undergrowth";
import { treeName, treeNo, type TreeName } from "./trees";

export type Yield = { item: string; n: number };
/** what is gathered in the wild and nowhere else */
export const RAW = ["Leaves", "Hay", "Reeds", "Down", "Moss", "Nettles", "Heather", "Wild garlic", "Bane herbs", "Mushrooms", "Lingonberries", "Crowberries", "Cloudberries", "Hedge berries", "Hazelnuts"] as const;
type Item = (typeof RAW)[number] | "Flowers" | "Blueberries";
/** a letter a season, from spring: what it bears then, "-" when it is not to be seen, "." only leaves */
type Row = readonly [bears: string, n: number, gives: Item, other?: Item];
const YEAR: readonly Season[] = ["spring", "summer", "autumn", "winter"];
/** "x": the first thing named, "o": the other */
const WILD_PLANTS: Record<PlantName, Row> = {
  bracken: ["....", 1.5, "Leaves"], fern: ["....", 1.5, "Leaves"], litter: ["....", 1.5, "Leaves"],
  moss: ["xxxx", 1.5, "Moss"],
  bilberry: [".xx.", 2, "Blueberries"], lingonberry: ["..xx", 2, "Lingonberries"], crowberry: [".xxx", 2, "Crowberries"], cloudberry: [".xx.", 1.5, "Cloudberries"],
  cep: ["--x-", 2, "Mushrooms"], chanterelle: ["-xx-", 2, "Mushrooms"], agaric: ["--x-", 1.5, "Bane herbs"],
  garlic: ["xx.-", 1.5, "Wild garlic"], nettle: ["xxx.", 2, "Nettles"], foxglove: ["xxx.", 1.5, "Bane herbs"],
  heather: ["xxxx", 1.5, "Heather"],
  bluebells: ["x...", 1.5, "Flowers"], cowparsley: ["xx..", 1.5, "Flowers"], iris: ["xxoo", 1.5, "Flowers", "Reeds"], marigold: ["xx..", 1.5, "Flowers"], waterlily: [".x.-", 1.5, "Flowers"],
  thistle: [".xoo", 1.5, "Flowers", "Down"], cottongrass: ["xxoo", 2, "Down", "Hay"],
  cattail: ["xxxx", 2, "Reeds"], bulrush: ["xxxx", 2, "Reeds"], softrush: ["xxxx", 2, "Reeds"], horsetail: ["xxxx", 1.5, "Reeds"], marram: ["xxxx", 2, "Reeds"],
  seaholly: [".xx.", 1.5, "Flowers"], thrift: ["xxx.", 1.5, "Flowers"], avens: ["xx..", 1.5, "Flowers"], saxifrage: ["xx..", 1.5, "Flowers"],
};
/** what bushes and trees bear, and when it is ripe */
const FRUIT: Partial<Record<TreeName, Row>> = {
  hazel: ["..x.", 5, "Hazelnuts"], elder: ["..x.", 4, "Hedge berries"], dogrose: ["..xx", 3, "Hedge berries"], seabuckthorn: ["..xx", 4, "Hedge berries"],
  rowan: ["..x.", 6, "Hedge berries"], hawthorn: ["..x.", 6, "Hedge berries"], birdcherry: [".x..", 6, "Hedge berries"],
  holly: ["..xx", 3, "Bane herbs"], yew: ["..xx", 5, "Bane herbs"], gorse: ["xx..", 3, "Flowers"],
};
const read = ([when, n, item, other]: Row, season: Season): Yield | null => { const c = when[YEAR.indexOf(season)]; return c === "x" ? { item, n } : c === "o" ? { item: other!, n } : null; };
const plantOf = new Map((Object.keys(PLANTS) as PlantName[]).map((n) => [PLANTS[n].name, n])), treeOf = new Map((Object.keys(FRUIT) as TreeName[]).map((n) => [treeName(treeNo[n]), n]));

/** what a plant bears now: berries, mushrooms, flowers or stalks worth having (null: only leaves, or nothing at all) */
export const bears = (plant: PlantName, season: Season): Yield | null => read(WILD_PLANTS[plant], season);
/** can it be seen at all in this season */
export const seen = (plant: PlantName, season: Season) => WILD_PLANTS[plant][0][YEAR.indexOf(season)] !== "-";
/** the fruit on a bush or a tree now */
export const fruits = (tree: TreeName, season: Season): Yield | null => { const f = FRUIT[tree]; return f ? read(f, season) : null; };

/**
 * What a kind of thing in the world gives (Scene.gives): a whole plant's worth, or what a tree bears besides its wood.
 * undefined: it isn't one of the wild ones; null: there is nothing on it now.
 */
export function gives(kind: string, season: Season): Yield | null | undefined {
  if (kind === "grass" || (kind === "flower" && season === "winter")) return { item: "Hay", n: 1 / 14 }; // (no flower shows in winter)
  if (kind === "flower") return { item: "Flowers", n: 1 / 3 };
  const p = plantOf.get(kind); if (p) return seen(p, season) ? bears(p, season) ?? { item: "Leaves", n: 1.5 } : null;
  if (!/^tree-/.test(kind)) return undefined;
  const t = treeOf.get(kind); return t ? fruits(t, season) : null;
}
