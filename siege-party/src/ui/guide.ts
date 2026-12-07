// The two help pages: how to play, and how to add the game to a phone, tablet or computer.

import { CREW, HALL_GAP, HALL_KEEPS, KEEPS, SHELTER, STORE_STEPS, UPKEEP } from "../game/content";
import { ROUTE_POINTS } from "../game/sim";
import { CROP_YIELD } from "../game/wild";

/** a season's crop yield, as a share of the usual */
const pct = (i: number) => `${Math.round(CROP_YIELD[i]! * 100)}%`;
import { roadmap } from "./roadmap";
// Shared by the painted and the 3D game; each passes in its own web address and name.

type Button = (label: string, onClick: () => void, sub?: string, kind?: string) => HTMLButtonElement;

/** The how-to-play guide. zoom: what the game calls zooming with + and − ("zoom", or "near or far"). */
export function howToPlay(zoom: string) {
  // the controls for this device open, the others folded away
  const touch = matchMedia("(pointer: coarse)").matches;
  return `<div class="guide">
<p class="lead">Build a town, gather what it needs, raise an army and be the last kingdom with a <b>Hall</b> or <b>Castle</b> still standing.</p>
<details open><summary>Your first minutes</summary>
<ol>
<li>Press <b>All Folk</b>, then tap a berry bush or a tree. They gather it and carry it home to the Hall.</li>
<li>Tap your <b>Hall</b> and train more Folk. Keep it busy: more Folk means more of everything.</li>
<li>Watch the people count at the top. Before it is full, build a <b>Cottage</b> (each houses 5).</li>
<li>Build a <b>Storehouse</b> by trees, gold or stone so Folk walk less, and <b>Fields</b> for food that never runs out.</li>
<li>Build a <b>Barracks</b> and train Levies. Then tap the Hall and move up to the <b>Town</b> age.</li>
<li>Send a soldier to find the enemy, build a mixed army, and march on their Hall.</li>
</ol></details>
<h3 class="road-title">The road through the ages</h3>
${roadmap()}
<details${touch ? " open" : ""}><summary>Touch controls</summary>
<ul>
<li><b>Tap</b> one of your people or buildings to pick it; tap the ground, a resource or an enemy to send what you picked.</li>
<li><b>Double-tap</b> a unit to also pick the others of its kind close by; tap a third time for every one of them.</li>
<li><b>Drag</b> the map to look around, or touch the minimap to jump. <b>−</b> and <b>+</b> zoom.</li>
<li>The buttons along the bottom change with what you picked: train, build, upgrade, Sentry, Demolish and more.</li>
</ul></details>
<details${touch ? "" : " open"}><summary>Mouse and keyboard</summary>
<ul>
<li>Left-click to pick; drag a box to pick a group; Shift-click to add or take one away; double-click for the others of its kind close by, a third click for every one.</li>
<li>Right-click to send the picked ones: to move, gather, hunt, build, repair or attack. Right-click while placing a building puts it away.</li>
<li>Drag with the right or middle button, or use WASD or the arrow keys, to move the view; the wheel zooms.</li>
<li>Keys: <b>F</b> all Folk, <b>I</b> idle Folk, <b>M</b> army, <b>B</b> fleet, <b>H</b> Hall, <b>Space</b> go to the picked ones, <b>1</b>–<b>9</b> the buttons along the bottom, <b>Esc</b> cancel, <b>P</b> pause, <b>+</b> / <b>−</b> ${zoom}.</li>
</ul></details>
<details><summary>Your town</summary>
<ul>
<li><b>Gather.</b> Folk gather food (berries, hunting, farms, fish), wood, gold and stone, and carry it to the Hall, a Storehouse, a Dock (fish) or a Castle.</li>
<li><b>Room to store it.</b> Your stores keep only so much of each good. A Hall keeps ${HALL_KEEPS[1]} of each (enough for the Town age), ${HALL_KEEPS[2]} in the Town age and ${HALL_KEEPS[3]} in the Castle age; a Castle keeps ${KEEPS.castle} more and every Storehouse ${KEEPS.store} more. A Storehouse can be enlarged three times, like a Cottage, to keep ${STORE_STEPS.map((s) => s.keeps).join(", then ")} (one step in each age). A good turns gold in the bar as it fills and red when full: then Folk wait at the drop-off with their load until there is room, so build a Storehouse or spend some.</li>
<li><b>Build.</b> With Folk picked, choose a building and tap the map where you want it. You can build on ground you have explored, including where trees or rocks have been used up, but not within 8 tiles of a rival's Hall or Castle (unless it is nearer one of yours).</li>
<li><b>Housing.</b> Your Hall houses 5 Folk and each Cottage 5; in the Town age a Cottage can be enlarged into a <b>Manor</b> for 12. Soldiers and warships live in Barracks, 10 to each.</li>
<li><b>Gathering point.</b> Tap a building that makes units, then tap the map: a flag shows where new units go. Tap a resource or a field and new Folk start work there.</li>
<li><b>Repair</b> by picking Folk and tapping a damaged building. Repairs cost about half of what the lost health cost to build.</li>
<li><b>Demolish</b> something you no longer want: tap it, then press Demolish twice.</li>
<li><b>Market</b> (Castle age): buy and sell food, wood and stone for gold, handy when the map runs short of something. Its prices follow what it holds: every sale fills it and fetches less, every purchase empties it and costs more, and it sells on or brings in stock over about a day. Food is dearer in winter, when crops are poor.</li>
<li><b>Upkeep.</b> Every dawn your people must be kept: each of the Folk eats ${UPKEEP.villager.food} food; Levies and Archers ${UPKEEP.militia.food} food and ${UPKEEP.militia.gold} gold, Riders ${UPKEEP.rider.food} food and ${UPKEEP.rider.gold} gold, Rams and warships gold. Whoever can't be kept goes hungry and loses a quarter of their health (Folk are fed first). Pick your Hall to see what a day costs.</li>
<li><b>Mines</b> (Town age). At the feet of mountains are <b>gold veins</b> (glittering streaks in dark rock) and <b>stone seams</b> (pale cracks in the ground). A Mine built on one never runs out, and its miners can leave what they dig at the Mine itself, but they dig slowly at first: its upgrades (Iron picks, Shoring and a Winch) each make them 40% faster. While you place a Mine, the veins and seams light up.</li>
</ul></details>
<details><summary>Ages and upgrades</summary>
<ul>
<li>Tap your Hall to move from the <b>Village</b> to the <b>Town</b> age (needs a Barracks or Dock), then to the <b>Castle</b> age (needs a Smithy). Each age opens new buildings, units and upgrades.</li>
<li>Upgrades are at the Storehouse, Smithy, Barracks, Range, Stable, Dock and Mine.</li>
<li>From the Town age Folk can raise another <b>Hall</b> (Expand ▸), at least ${HALL_GAP} tiles from any other: it trains Folk, takes in what is gathered, houses 5 more and keeps you in the game. Press <b>Hall</b> again to go round your Halls.</li>
<li>In the Castle age Folk can build a <b>Castle</b>: a fortress that trains Folk and soldiers, takes in what is gathered and keeps you in the game even if your Hall falls.</li>
</ul></details>
<details><summary>Armies and who beats whom</summary>
<ul>
<li><b>Barracks</b>: Levy. Town age: <b>Range</b> (Archer) and <b>Stable</b> (fast Rider). Castle age: <b>Workshop</b> (Ram, to break walls and buildings).</li>
<li><b>Levies beat Riders, Archers beat Levies, Riders beat Archers.</b> A mixed army is safest. Arrows barely scratch a Ram, but Levies, Riders and even Folk can hack one apart.</li>
<li>Pick a group of one kind to see what it is good against. Soldiers go for what they beat.</li>
<li>Soldiers fight back against whatever hurts them. Press <b>Sentry</b>, tap the map for up to ${ROUTE_POINTS} points, then <b>Done</b>: they walk that route there and back and run to defend anything near it. Press Done with no points and they guard where they stand. Ships do the same at sea.</li>
<li><b>Sieges.</b> When enemy soldiers come near, Folk run into the nearest Hall or Castle, each one adding an arrow to its fire, and go back to work once all is quiet. If it falls, they run for the next shelter. To get them in sooner, pick a Hall or Castle and <b>Ring the bell</b> to call everyone near; those stay in until you press <b>Let out</b>. Tapping a Hall or Castle with Folk picked never sends them in. A Hall holds ${SHELTER.town!.room}, a Castle ${SHELTER.castle!.room}. When those near are full, Folk hide in <b>Cottages</b> and <b>Manors</b> (as many as each houses), which shoot no arrows.</li>
<li>A <b>Tower</b> shoots only with <b>Archers</b> in it: tap it with Archers picked (${SHELTER.tower!.room} at most), and each adds its arrows to the Tower's own. Archers can also go up onto a finished <b>Stone wall</b> or <b>Gate</b>: tap it with Archers picked. Up there they shoot a little further, only other shooters can reach them, and they can walk a sentry route along the top.</li>
<li>A Tower built along a stone wall, or on it in place of the wall, is part of the wall: archers walk across its top, and those a full Tower has no room for go up on top.</li>
<li><b>Walls.</b> Pick Palisade or Stone wall, tap a start, then tap again: the wall runs to that spot. Put a <b>Gate</b> in it so only your people pass. Walls, gates, towers and castles shrug off most of what soldiers throw at them; Rams and Bombard ships break them.</li>
</ul></details>
<details><summary>Water, ships and islands</summary>
<ul>
<li>Build a <b>Dock</b> on any shore. Fishing boats bring fish to it. <b>Galleys</b> (Town age) fight ships and the shore; <b>Bombard ships</b> (Castle age) smash buildings from far off.</li>
<li>Every boat but a Transport needs a <b>crew</b> to sail: a Fishing boat ${CREW.fisher!.need} villager, a Galley ${CREW.galley!.need} and a Bombard ship ${CREW.bombard!.need} Levies or Archers. A new boat calls the nearest (Folk even from their work); otherwise pick them and tap the boat, or pick it and press <b>Find crew</b>. <b>Crew ashore</b> sets them down again. A crew counts toward your people and goes down with its ship.</li>
<li><b>Transports</b> carry 10 (a Ram takes 3). Pick your people, tap the Transport to board, then pick the Transport and tap a far shore to land them.</li>
<li><b>Bridges</b>: Folk can build one out from the shore over narrow water, a few tiles at a time.</li>
<li>In <b>Settings</b>, <b>Islands</b> gives every kingdom its own island; with <b>Land</b>, the map keeps whatever rivers and lakes it has.</li>
</ul></details>
<details><summary>The wild, seasons and night</summary>
<ul>
<li>Deer and rabbits are food: send Folk to hunt them, then gather the meat. They watch you from a distance and bolt if you come close; a long chase tires them out.</li>
<li>A <b>boar</b> gives a lot of food but fights back. <b>Wolves</b> attack anyone near their ground, and hunt deer at night and in winter.</li>
<li>A day lasts six minutes and a season an hour. Rain can bring back berries and trees.</li>
<li><b>Fields</b> yield with the seasons: ${pct(1)} in summer, ${pct(0)} in spring, ${pct(2)} in autumn and only ${pct(3)} in winter. The bar between the views shows how they do now.</li>
</ul></details>
<details><summary>Friends, allies and winning</summary>
<ul>
<li>Play the computer, share one screen with up to 4, or play online on your own devices with friends anywhere.</li>
<li>In an online game, <b>💬 Chat</b> (or Enter on a computer) sends a message or a quick word to the players in that game: to everyone, or to your allies only. There is no chat anywhere else, and nothing said is kept after the game.</li>
<li>With 3 or more players, press <b>Allies</b> to ask, accept or end an alliance. Allies don't fight, share what they see, pass each other's gates and can win together.</li>
<li><b>Win</b> by being the last side with a Hall or Castle standing. The end screen shows how each kingdom did.</li>
<li>Your game is kept as you play: <b>Resume game</b> on the home page picks it up again. Pause to save a game of your own.</li>
</ul></details>
<p class="credits">Sounds: Kenney (kenney.nl), "Medieval sound effects" by Ben Jaszczak &amp; Brian Nelson, and tinysized SFX (OpenGameArt), all free to use (CC0).</p>
</div>`;
}

// ── adding the game to a device

/** the browser's own install offer, where it has one (Chrome and Edge, and Android) */
let offer: (Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }) | null = null;
let added = false;
let changed: (() => void) | null = null;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  offer = e as typeof offer;
  changed?.();
});
addEventListener("appinstalled", () => {
  added = true;
  offer = null;
  changed?.();
});

/** Called when the install offer comes or goes, so the page can be drawn again. */
export function onInstallChange(f: () => void) {
  changed = f;
}

/** Whether the game is running from its own icon, outside the browser. */
export function standalone() {
  return matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: fullscreen)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

type Device = "ios" | "android" | "mac" | "desktop" | "firefox";
function device(): Device {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  if (/Firefox\//.test(ua)) return "firefox";
  if (/Macintosh/.test(ua) && !/Chrome\/|Edg\//.test(ua)) return "mac";
  return "desktop";
}

const STEPS: Record<Device, [string, string[]]> = {
  ios: ["iPhone and iPad", [
    "Open the game in <b>Safari</b> (the address is below).",
    "Tap <b>•••</b> by the address bar, then <b>Share</b>. (On older iPhones and iPads, tap the Share button, a square with an arrow, straight away.)",
    "Scroll down and tap <b>Add to Home Screen</b>. Leave <b>Open as Web App</b> on.",
    "Tap <b>Add</b>. Siege Party is now an icon on your Home Screen.",
  ]],
  android: ["Android", [
    "Open the game in <b>Chrome</b> (the address is below).",
    "Tap <b>⋮</b> at the top right, then <b>Add to Home screen</b>.",
    "Choose <b>Install</b> and confirm. The game appears on your Home screen and with your apps.",
  ]],
  desktop: ["Windows, Mac, Linux or Chromebook, in Chrome or Edge", [
    "Open the game in <b>Chrome</b> or <b>Edge</b> (the address is below).",
    "Click the <b>install</b> icon at the right end of the address bar. Or open the <b>⋮</b> menu and choose <b>Cast, save, and share</b> → <b>Install page as app</b> (in Edge: <b>…</b> → <b>Apps</b> → <b>Install this site as an app</b>).",
    "Click <b>Install</b>. The game gets its own window and an icon in your Start menu, Dock or shelf.",
  ]],
  mac: ["Mac, in Safari", [
    "Open the game in <b>Safari</b> (the address is below).",
    "Choose <b>File</b> → <b>Add to Dock</b> (or the Share button → <b>Add to Dock</b>).",
    "Click <b>Add</b>. The game opens from its own icon in the Dock and Launchpad.",
  ]],
  firefox: ["Firefox", [
    "Firefox on a computer can't add web games as apps. Open the game in <b>Chrome</b> or <b>Edge</b> and follow their steps, or keep a bookmark.",
  ]],
};

/**
 * The page on adding the game: steps for this device first, then the others, and the browser's own
 * Install button where it offers one. address: this version's web address; name: what it is called.
 */
export function installPage(card: HTMLElement, button: Button, address: string, name: string, redraw: () => void) {
  onInstallChange(redraw);
  const p = (html: string, cls = "") => {
    const el = document.createElement("p");
    el.innerHTML = html;
    if (cls) el.className = cls;
    card.append(el);
    return el;
  };
  const guide = document.createElement("div");
  guide.className = "guide";
  if (standalone() || added) {
    p(`<b>You're playing the added game</b> ✓ It opens full screen from its own icon. To add it to another device, open the address below there.`, "lead");
  } else {
    p(`Add ${name} to your home screen or computer and it opens full screen from its own icon, without the browser around it. After the first visit it plays without an internet connection too; only online games with friends need one.`, "lead");
  }
  card.append(guide);
  if (offer && !standalone()) {
    const go = offer;
    card.insertBefore(button(`Add ${name} now`, () => {
      void go.prompt();
      void go.userChoice.then((c) => {
        if (c.outcome === "accepted") added = true;
        offer = null;
        redraw();
      });
    }, "your browser can add it in one step", "go"), guide);
  }
  // this device's steps open, the others folded away
  const here = device();
  const order: Device[] = [here, ...(["ios", "android", "desktop", "mac", "firefox"] as Device[]).filter((d) => d !== here)];
  for (const d of order) {
    const [title, steps] = STEPS[d];
    const box = document.createElement("details");
    box.open = d === here;
    box.innerHTML = `<summary>${d === here ? `On this device: ${title}` : title}</summary><ol>${steps.map((s) => `<li>${s}</li>`).join("")}</ol>`;
    guide.append(box);
  }
  // inside another page (such as a preview) the game can't be added: it needs its own address
  const away = window.top !== window.self || !location.hostname.endsWith("github.io");
  const link = document.createElement("p");
  link.className = "address";
  link.innerHTML = `${away ? "Open the game at its own address first: " : "The game's address: "}<a href="${address}" target="_blank" rel="noopener">${address.replace(/^https:\/\//, "")}</a>`;
  guide.append(link);
  const notes = document.createElement("details");
  notes.innerHTML = `<summary>Good to know</summary><ul>
<li>Saved games are kept in this browser on this device. Safari can clear a website's saved data if you haven't opened it for about a week of using Safari; an added game is spared that, so adding it is the surest way to keep your saves.</li>
<li>On iPhone and iPad the added game keeps its own saves and settings, apart from the ones in Safari.</li>
<li>The painted game and the 3D game are separate: add either or both.</li>
<li>It updates itself: each time it opens with a connection, it fetches the newest version.</li>
<li>To remove it, remove the icon like any app (on a computer, open it and choose Uninstall from its menu).</li>
</ul>`;
  guide.append(notes);
}
