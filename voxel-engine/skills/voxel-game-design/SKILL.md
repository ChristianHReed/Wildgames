---
name: voxel-game-design
description: Use when designing, tuning or checking gameplay in Christian's cozy island game (voxel-engine/game/): the gather-cook-sell ladder, hunger and the day clock, recipes, juice and haptics, the camera, island layout, seeded generation, frame rate on phones, and browser playtests.
---

# Game design for the cozy island game

Engine-neutral game-design practice (from *awesome-gamedev-agent-skills*, see `NOTICE.md`), mapped onto this game's code and numbers. The game is a **cozy survival** loop on an island chain:
- **Loop:** fish → cook → eat or sell → buy boats, deeds and tools.
- **Ladder:** start fishing from land, then a fishing boat, then bigger boats carrying crates, then a merchant vessel with crew.
- **Look:** gentle and storybook. Nothing punishes hard: pass out from hunger and the ferryman carries you home.

Read the code before changing it. `game/game.ts` is the hub; `game/items.ts` (recipes, food), `game/economy.ts` (prices, shops), `game/trade.ts` (goods to buy, stock, easing prices), `game/progress.ts` (the upgrades: a shared start, three paths, the house), `game/ranks.ts` (fisherman, farmer and trader ranks: points, names, perks; `npm run loops` prints the days each takes), `game/catches.ts` (species, rods), `game/crops.ts` (the garden's crops: seasons, seeds, prices, fine grades), `game/fleet.ts` (the boats, their nets and docks), `game/net.ts` (towing a net), `game/running.ts` (which season, hour and weather each kind likes), `game/tutorial.ts` (the tour) hold the data.

## 1. The ladder (survival-crafting)

Each tier of tools must open the next tier of resources. When that ladder breaks, the game turns into chores.
- **Draw the ladder as a graph:** resource → tool → new place or catch → station → next resource. Each step should need one new trip outward from home: the near islet, then the town, then the far islands by bigger boat.
- **Recipes are data** (`RECIPES`: out, n, station, needs, secs). Show a recipe once the player holds one of its ingredients, so the menu teaches the next goal.
- **Anything cooks with anything:** `game/cook.ts` turns any mix in the pot or oven into a dish whose name says what is in it. A new food needs a line in `WORDS` there; look up what things fill, fetch and keep with `fillOf`, `priceOf` and `keepsOf`, not the tables directly.
- **Check it:** `npm run recipes` (game/recipe-check.ts). It proves every recipe, food and priced item can be had from the game's sources: shops, catches, garden, trees, olives, the axe, spoilage. It also catches a recipe that needs its own output, prints how deep the chains go, and flags anything that sells for less than its ingredients. Add a new source of items to its `SOURCES` the day the game gains one. Run it after touching items, prices, shops or catches.
- **Logistics:** carrying is by boxes (barrels for fish, crates for produce, jars for oil and preserves: `game/storage.ts`). Crates pay a premium on far islands (`CRATE_BONUS`), which is the reason to own a bigger boat.

## 2. Needs and the clock

- The hunger bar runs 0..100 and empties in **15 min**. A day is about **24 min** (`game/seasons.ts`), so a day takes about 160 points of food: 2.5 fish stews, or 6.4 bread. `npm run recipes` prints this.
- Tone rules: hunger is attrition but never death (the ferryman). Warn at about 25%. Activity (rowing, carrying) may speed the drain; a night in your own bed slows it.
- Spoilage moves food through freshness tiers (`game/pantry.ts` KEEPS). Preserving (jars, the drying rack) is the answer, and it sells best. When tuning, print the minutes from fresh to spoiled against the day length.

## 3. Game feel (juice) and haptics

Give every event a tier and fire that tier's bundle from one place, so the whole game stays in proportion:

| Tier | Haptic (`buzz`, game/haptics.ts) | Sound | Visual | Events |
| --- | --- | --- | --- | --- |
| small | 8–12 ms | tick, rustle | a pop on the counter | coin, pick a tomato, footstep |
| medium | 15–25 ms | splash, thunk | small bump, a few bits | bite, catch, landing a box, a door |
| large | 40 ms or a pattern | fanfare | a banner, a camera nudge | felling a tree, a big fish, buying a boat |

Ease everything that moves: overshoot for pops, ease-out for settling. Never shake the camera for the small tier. Keep juice off the collision bodies. With sound muted and haptics off (iPhone Safari has no `navigator.vibrate`; the switch-click trick is in haptics.ts), the outcome must still read on screen.

## 4. Camera

- Third person: the five-ray pull-in stops short of walls. It pulls in at once and eases back out with `1 − exp(−rate·dt)`, which behaves the same at every frame rate. Never use a fixed `lerp(a, b, 0.1)` a frame: it lags twice as much at 30 fps as at 60, and phones run at 30.
- It never goes under the sea or the ground (`heightAt`). It hides the character when it is closer than 0.55 m.
- Test follow code by stepping it at dt = 1/30 and 1/60 and comparing the lag.

## 5. Island layout (level design)

**Measure the player from the code, not from memory** (farm/player.ts):

| Measure | Value |
| --- | --- |
| Walk / run | 4.2 / 7.5 m/s |
| Step up | 0.36 m |
| Jump | 7.2 m/s against gravity 22, so a 1.18 m apex, 0.65 s in the air and ~4.9 m running reach |
| Body | radius 0.3 m, height 1.7 m |
| Water | wades to 1.15 m, floats at 1.32 m, swims 2.2 / 3.4 m/s |

Stairs need risers of 19 cm or less, at least 1 m of width and a 1.3 m stairwell (`npm run walk` floods every building).
- Lay the golden path first: house → garden → shore → boat → market. Then add optional branches that rejoin it (beach finds, the cliff path).
- Teach each mechanic where failure is cheap, before it is tested: the tutorial tour has a step per feature (game/tutorial.ts). Add one with every new feature.
- Guide with landmarks, light and leading lines (lamps along the quay, the windmill on the ridge), not walls.

## 6. Generation (procedural-gen)

- **Own the randomness.** Use one seeded generator per system (`rng(seed)` in farm/farm-scene.ts, `hash(i, j, s)` in island/chain/kit.ts), never `Math.random` for anything that shapes the world. One seed then reproduces one island, so a bug replays.
- Derive a child seed per system (layout, plants, decorations), so adding a decoration roll does not reshuffle the trees.
- Generate into plain data (heights, spots, placements), then validate: can the player reach every door (`npm run walk`), is the spawn dry and flat, is the dock reachable by boat? Reject or repair, never ship a broken roll.

## 7. Frame rate (performance-optimization)

The loop is: set a budget, measure, find the one bottleneck, fix it, measure again, report the numbers.
- **Budget:** 30 fps on an iPhone 11 is 33 ms. Keep 20–30% headroom for heat throttling.
- **Separate working from waiting.** The island is pixel-bound: a quarter of the pixels draws 2.3x faster, and only ~32k triangles are in view. Cheaper pixels and fewer of them win (graphics tiers and Auto in farm/quality.ts; PERFORMANCE.md "Phones"). Our JS is ~7 ms a frame on desktop Chrome. The builder stats line shows the JS ms, the tier and the pixel ratio.
- Headless Chromium (SwiftShader) gives ratios, not phone numbers. Say which measurements were headless and what still needs Christian's phone.

## 8. Playtest in a browser

Prove a short journey in the built page with Playwright (chromium.launch with SwiftShader flags, a file:// URL, `?creator=0&tutorial=0`).
1. Pick an observable before → input → after, such as the bag shows 0 fish, tap to cast and reel, the bag shows 1.
2. Drive real taps and keys. Never mutate the state under test to force a pass.
3. Capture the opening, the play and the outcome. Check the whole viewport on a phone size in both orientations: controls over the player, clipped text, a blank canvas.
4. Read page errors and console errors.
5. Wait with fixed timeouts: `window.__ready` is not reliable.

Touch emulation cannot measure a phone's GPU.
