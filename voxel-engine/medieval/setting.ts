/**
 * The realm's setting (game/setting.ts): the same game as Fair Shores, told in a medieval land. Its page imports this
 * first, before any of the game, so the saves it reads and writes are its own.
 */
import { useSetting } from "../game/setting";
import { M, timbered } from "./kit";

/** the islands' words in the realm's terms, in the order they are tried */
const WORDS: [RegExp, string][] = [
  [/\b([Yy]our) islander\b/g, "$1 character"], [/\bSave & set sail ⛵/g, "Save & set off 🐎"],
  [/\bChart of the isles\b/g, "Map of the realm"], [/\btap the sea to set a course\b/g, "tap the map to mark a place"],
  [/🏝️?/g, "🏰"], [/📜 Jobs\b/g, "📜 Town work"],
  [/\bIsland upgrades\b/g, "Upgrades"], [/\bisland upgrades\b/g, "upgrades"],
  [/\bat Carthage town's market\b/g, "at the town market"], [/\bCarthage town\b/g, "the town"], [/\bharbour town\b/g, "town"],
  [/\b[Oo]n your home isle\b/g, "By your house"], [/\b(your|the) home isle\b/gi, "your homestead"], [/\bhome isle\b/g, "homestead"], [/\bYour island\b/g, "Your land"],
  [/\bon any island\b/g, "anywhere"], [/\bwhat (do )?the other islands want\b/gi, "what's the news about"], [/\bon other islands\b/g, "elsewhere"], [/\bat a market's\b/g, "at the market's"],
  [/\bIslanders\b/g, "Townsfolk"], [/\bislanders\b/g, "townsfolk"], [/\bIslander\b/g, "Townsfolk"], [/\bislander\b/g, "traveller"],
  [/\bround the island\b/g, "in the lake"], [/\bthe islands\b/g, "the realm"], [/\bthe island\b/g, "the realm"], [/\bisland\b/g, "land"],
  [/\b(on|at) the harbour quay\b/g, "in the square"],
  [/\b[Ff]erryman\b/g, "carter"], [/\bthe sea\b/g, "the lake"],
  [/\bJars? of sardines\b/g, "Potted fish"], [/\bjars? of sardines\b/g, "potted fish"], [/\bsardines\b/g, "potted fish"],
  [/\bPizza\b/g, "Tomato flatbread"], [/\bpizza\b/g, "tomato flatbread"], [/\bPassata\b/g, "Tomato relish"], [/\bpassata\b/g, "tomato relish"],
  [/\bBoiled crab\b/g, "Boiled crayfish"], [/(?<![Ss]hore )\bcrabs?\b/g, "crayfish"], [/\bCrabs?\b/g, "Crayfish"], [/🦀/g, "🦞"],
  [/\bFair winds!/g, "Safe roads!"], [/\bfull hold\b/g, "full cart"], [/\bthe gulls\b/g, "the jackdaws"],
];

/** (package.json says nothing here has side effects, so the page must use what it imports) */
export const TITLE = "The Realm";
useSetting({
  title: TITLE, save: "realm-", sounds: "../island/audio/", lake: true, map: true, together: false,
  words: (s) => WORDS.reduce((a, [re, to]) => a.replace(re, to), s),
  house: { style: timbered("thatch", M.daub), plaster: M.daub },
  tourIcon: "🏰", tourText: "It shows you how to get about, grow and grind food, fish the lake, hunt with a bow, and trade at the market.",
  tourSkips: ["Shoot a net", "Sign a standing contract", "Hire a helper", "Take on a great order", "Keep animals", "Ride a bike", "Pick olives", "Press olive oil", "Row to another island", "Save up for a boat", "Go sailing", "Swim",
    "Take a job", "Buy and carry goods", "Shape the land", "Move your island about", "Call a boat", "Take the ferry"],
});
