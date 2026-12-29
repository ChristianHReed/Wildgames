/** What the blueprint is made of: things, and the links between them, each read from its source to its use. */
export type Status = "live" | "building" | "planned" | "leftover";
export type Node = {
  id: string; kind: Kind; name: string; sys: Sys; st: Status;
  /** what it is, in a sentence or two */ d?: string;
  /** what else is known of it */ f?: [string, string][];
  /** an icon of the game's (an emoji it has a drawing for), and the place of its picture among the pictures */ ic?: string; im?: number;
  /** coins a market gives for it, when it is goods */ price?: number;
};
/** from, to, how, what more there is to say of it, and its state where that isn't "live" */
export type Edge = [string, string, Rel, string?, Status?];

export const SYSTEMS = {
  land: ["Land and seasons", "Eleven kinds of country, four seasons, and everything that grows wild."],
  wild: ["Wild animals", "Herds to hunt, and the few animals that hunt you."],
  fish: ["Fishing", "Lake, river and sea, four rods, creels and a net."],
  farm: ["Farm and garden", "Crops, animals, fruit trees and what stands in the yard."],
  food: ["Cooking and food", "Everything made to eat, and where it is made."],
  craft: ["Materials and making", "What you gather, what the workshops make of it, and the benches."],
  arms: ["Weapons and armor", "Four classes of weapon, armor for each part of you, and five skills."],
  town: ["Towns and trade", "Three towns and a castle, their shops, contracts and great orders."],
  rise: ["Upgrades and home", "What your coins and ranks buy, and what goes in your house."],
  move: ["Boats, horses and wagons", "How you get about, and how much you can bring."],
  body: ["Staying alive", "Health, food, water and sleep, and fighting."],
  quest: ["People and quests", "Who asks you for what, and what they give for it."],
  feast: ["Feasts and church", "One feast at the end of each season, and the church in Millwath."],
  norse: ["The Norse wilds", "The old peoples, monsters and places out past the roads."],
  story: ["The main story", "Three chapters: rebuilding, the bell, and the wolf's revenge."],
  look: ["Sound and looks", "Music, models and drawings."],
} as const;
export type Sys = keyof typeof SYSTEMS;

export const KINDS = {
  mech: "Way to play", place: "Place", country: "Kind of country", season: "Season", person: "Person", trade: "Shop or trade", station: "Cooking spot", bench: "Workbench",
  animal: "Wild animal", farmbeast: "Farm animal", plant: "Wild plant", tree: "Tree or bush", rock: "Rock", fish: "Fish", crop: "Crop", item: "Goods", food: "Food", seed: "Seeds", gear: "Weapon or armor",
  tool: "Tool", skill: "Skill", need: "Need", rank: "Rank", upgrade: "Upgrade", boat: "Boat", ride: "Horse or wagon", yard: "For the garden", decor: "For the house", quest: "Quest", daily: "Daily job", feast: "Feast",
  contest: "Contest", order: "Great order", contract: "Contracts", helper: "Hired hand", music: "Music", look: "Looks", people: "Norse people", monster: "Monster", rune: "Rune", sign: "Sign in the world", chapter: "Story chapter", blessing: "Blessing",
} as const;
export type Kind = keyof typeof KINDS;

/** each way two things can be joined: how it reads from the first (looking on), and from the second (looking back) */
export const RELS = {
  into: ["Used to make", "Made from"], made: ["Makes", "Made at"], gives: ["Gives", "Comes from"], sells: ["Sells", "Sold by"], buys: ["Can be sold to", "Buys"],
  wanted: ["Wanted for", "Asks for"], home: ["Has", "Found in"], runs: ["Runs", "Run by"], asks: ["Asks you for", "Asked by"], then: ["Opens the way to", "Comes after"], pays: ["Pays you with", "Won from"],
  hunt: ["Hunted for", "Hunt"], eats: ["Eaten by", "Eats"], helps: ["Good for", "Helped by"], needs: ["Needed for", "Needs"], trains: ["Raises", "Raised by"], time: ["Time for", "In season"], leads: ["Leads to", "Follows from"], meets: ["You will meet", "Part of"],
} as const;
export type Rel = keyof typeof RELS;
