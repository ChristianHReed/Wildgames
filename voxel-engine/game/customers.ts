/**
 * The customers: three regulars at every island's market, each after something of their own. What an island lacks is
 * what its people ask for (the fishing skerry wants bread and vegetables, the farm wants fish, the vineyard wants
 * bread, seafood and pizza, the harbour town its restaurants' suppers), and they pay half as much again as the
 * stall. Each has one order a day, the same all day; you hand it over when you talk to them, and it is a new one
 * tomorrow. The market's teller knows who is buying today.
 */
import type { Market } from "./economy";
import { lotAt } from "./economy";
import type { Job, Look } from "../island/chain/folk";
import { islander } from "../island/chain/folk";
import { dressed } from "../island/chain/wardrobe";
import type { Talk, TalkCtx } from "./talk";
import { label } from "./cook";

export type Want = { item: string; n: number };
export type Customer = { name: string; role: string; icon: string; /** (made when first drawn: these files load each other) */ look: () => Look; wants: Want[]; /** why they ask, before the order */ why: string; thanks: string };
/** they pay this much more than the stall */
export const REGULAR = 1.5;

const man = (age: "young" | "old", o: Partial<Look> = {}) => islander({ sex: "m", age, outfit: 1, hair: 1, hairColour: age === "old" ? 6 : 1, beard: age === "old" ? 5 : 2, ...o });
const woman = (age: "young" | "old", o: Partial<Look> = {}) => islander({ sex: "f", age, outfit: 1, hair: 6, hairColour: age === "old" ? 7 : 1, lashes: true, ...o });

export const CUSTOMERS: Record<string, Customer[]> = {
  porto: [
    { name: "Hanno", role: "Innkeeper", icon: "🍲", look: () => man("old", { beard: 7 }), why: "My inn's full of sailors, and they're hungry.", thanks: "They'll be singing about this supper tonight!", wants: [{ item: "Fish stew", n: 2 }, { item: "Grilled fish", n: 5 }, { item: "Pizza", n: 2 }, { item: "Bread", n: 4 }] },
    { name: "Sapanibal", role: "Ship's quartermaster", icon: "⚓", look: () => woman("young", { hair: 12 }), why: "We sail on the tide, and the stores are bare.", thanks: "That'll see us across the open water. My thanks.", wants: [{ item: "Dried fish", n: 3 }, { item: "Bread", n: 5 }, { item: "Pickled onions", n: 3 }, { item: "Jar of sardines", n: 2 }] },
    { name: "Aris", role: "Glass merchant", icon: "🏺", look: () => man("young", { beard: 5, earrings: 2 }), why: "I've guests from three islands at my table.", thanks: "Splendid. Tell your friends where the good coin is.", wants: [{ item: "Octopus", n: 2 }, { item: "Grapes", n: 12 }, { item: "Boiled crab", n: 2 }, { item: "Peach", n: 4 }, { item: "Pizza", n: 1 }] },
  ],
  skerry: [
    { name: "Ingrid", role: "Fishwife", icon: "🐟", look: () => woman("old", { hair: 6 }), why: "Fish, fish, fish. If I see one more fish pie I'll scream.", thanks: "Something green at last! Bless you.", wants: [{ item: "Tomato", n: 8 }, { item: "Onion", n: 8 }, { item: "Bread", n: 3 }, { item: "Apple", n: 4 }] },
    { name: "Sigurd", role: "Net maker", icon: "🪢", look: () => man("old", { beard: 6 }), why: "Cold hands want warm bread.", thanks: "Ah, that smell. Worth every coin.", wants: [{ item: "Bread", n: 3 }, { item: "Flour", n: 5 }, { item: "Pizza", n: 1 }, { item: "Pickled onions", n: 2 }] },
    { name: "Little Maren", role: "Lighthouse keeper's girl", icon: "🔦", look: () => woman("young", { hair: 13, blush: true }), why: "Father keeps the light all night, and he sent me with the purse.", thanks: "He'll be so pleased! The lamp says thank you too.", wants: [{ item: "Olive oil", n: 1 }, { item: "Olives", n: 6 }, { item: "Wood", n: 8 }, { item: "Bread", n: 2 }] },
  ],
  highfield: [
    { name: "Alder", role: "Miller", icon: "🌾", look: () => man("old", { beard: 9 }), why: "All the bread a man could want, and nothing from the sea to put on it.", thanks: "Fresh from the sea! It never gets up those stairs this quickly.", wants: [{ item: "Fish", n: 6 }, { item: "Grilled fish", n: 4 }, { item: "Dried fish", n: 2 }, { item: "Crab", n: 3 }] },
    { name: "Bryony", role: "Dairywoman", icon: "🧀", look: () => woman("young", { hair: 12 }), why: "I'm making the harvest supper for the whole farm.", thanks: "The lads will lick the plates.", wants: [{ item: "Fish stew", n: 1 }, { item: "Olive oil", n: 2 }, { item: "Jar of sardines", n: 1 }, { item: "Olives", n: 8 }] },
    { name: "Old Tobias", role: "Drover", icon: "🐑", look: () => man("old", { beard: 5, brows: 3 }), why: "Taking the flock round the rim, three days out.", thanks: "That'll keep in a saddlebag. Good trade.", wants: [{ item: "Dried fish", n: 3 }, { item: "Passata", n: 1 }, { item: "Salt", n: 6 }, { item: "Sun-dried tomatoes", n: 2 }] },
  ],
  vinara: [
    { name: "Calliope", role: "Taverna cook", icon: "🍷", look: () => woman("old", { hair: 6 }), why: "The wine I have. It's what goes beside it that I'm short of.", thanks: "Perfect with the white. Come and eat with us!", wants: [{ item: "Octopus", n: 2 }, { item: "Squid", n: 3 }, { item: "Grilled fish", n: 5 }, { item: "Fish", n: 8 }] },
    { name: "Petros", role: "Cooper", icon: "🛢️", look: () => man("young", { beard: 4 }), why: "Barrels don't make themselves on an empty stomach.", thanks: "Now I can finish the vintage.", wants: [{ item: "Wood", n: 10 }, { item: "Bread", n: 4 }, { item: "Pizza", n: 1 }, { item: "Fish stew", n: 1 }] },
    { name: "Daphne", role: "Painter", icon: "🎨", look: () => woman("young", { hair: 16 }), why: "I'm painting a still life, and then I'm eating it.", thanks: "Oh, the colours! Hold still while I sketch you.", wants: [{ item: "Tomato", n: 10 }, { item: "Lobster", n: 1 }, { item: "Bread", n: 3 }, { item: "Passata", n: 1 }, { item: "Orange", n: 4 }] },
  ],
};

const hash = (a: number, b: number) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
export type Order = Want & { id: string; who: string; role: string; icon: string; pay: number };
/** today's orders on an island */
export function ordersOn(isle: string, day: number, m: Market | null): Order[] {
  return (CUSTOMERS[isle] ?? []).map((c, i) => {
    // (never the same thing two days running: a step of 1 or more through the list each day)
    const start = Math.floor(hash(i + 3, isle.length * 7 + i) * c.wants.length), w = c.wants[(start + Math.floor(day)) % c.wants.length]!;
    return { ...w, id: `${isle}:${i}`, who: c.name, role: c.role, icon: c.icon, pay: Math.max(2, Math.round(lotAt(m, w.item, w.n) * REGULAR)) };
  });
}
export const orderText = (o: Want) => `${o.n} × ${label(o.item)}`;

function talkOf(c: Customer, i: number) {
  return (x: TalkCtx): Talk => {
    const o = ordersOn(x.isle, x.dayN ?? 0, x.market)[i]!, done = !!x.served?.(o.id), have = Math.floor(x.bag[o.item] ?? 0);
    const bye = { label: "👋 Goodbye", act: "close" as const };
    return {
      name: c.name, role: c.role, icon: c.icon, start: done ? "done" : "hi",
      nodes: {
        hi: {
          text: `${c.why} Bring me ${orderText(o)} and there's ${o.pay} coins in it for you, better than the stall will give.${have >= o.n ? "" : have ? ` You've only ${have} so far.` : ""}`,
          choices: have >= o.n ? [{ label: `🧺 Here you are (${o.pay} 🪙)`, act: "deliver", order: o }, { label: "🤔 Not now", act: "close" }] : [{ label: "👍 I'll see what I can do", act: "close" }],
        },
        done: { text: `${c.thanks} I've all I need today. Ask me again tomorrow.`, choices: [bye] },
      },
    };
  };
}

/** the three of them standing about in front of an island's market (`at`: where, on the ground) */
export function customerJobs(isle: string, at: readonly (readonly [number, number])[], m: Market): Job[] {
  return (CUSTOMERS[isle] ?? []).slice(0, at.length).map((c, i) => {
    const [x, z] = at[i]!, to = Math.atan2(m.x - x, m.z - z);
    return {
      look: dressed(isle, i + 1, c.look()), name: c.name, talk: talkOf(c, i), start: i % 2,
      steps: [{ go: [[x, z]], act: i === 1 ? "talk" : "stand", secs: 9 + i * 2, face: to }, { go: [[x, z]], act: "stand", secs: 6, face: to + (i - 1) * 1.1 + 0.6 }, { go: [[x, z]], act: "talk", secs: 4, face: to }],
    };
  });
}
