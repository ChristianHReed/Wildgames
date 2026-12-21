# Island sounds: sources and licences

Every recorded file in this folder is **CC0 1.0** (public domain dedication, https://creativecommons.org/publicdomain/zero/1.0/):
free to use, change and share for any purpose, with no credit required. We credit the makers anyway.
All files were converted to mono MP3 (44.1 kHz, 48-64 kbps) so the whole folder stays under 1 MB for phones; the
wave crashes were joined into one loop. Nothing else was changed.

The **music is not a file**: it is composed and played in code by `game/music.ts` (original tunes, part of this repo,
MIT like the rest of voxel-engine). The sea's swell, the wind, the drizzle under the rain loop, the songbirds, the
crickets when the night loop is missing, the owl, the oars, swimming, watering, digging and some footsteps are also
made in code (`game/ambience.ts`, `game/audio.ts`) and need no credit.

| File | What it is in the game | Source | Maker | Licence |
|---|---|---|---|---|
| cast.mp3 | rod cast | SFX Kit `whoosh-medium-soft` | Wyzowl | CC0 |
| splash.mp3 | bobber lands, bite, fish out of the water, jumping in | SFX Kit `props-splash` | Wyzowl | CC0 |
| plop.mp3 | nibble at the bobber | SFX Kit `pop-small-bubble` | Wyzowl | CC0 |
| reel.mp3 | reeling in | SFX Kit `mechanical-ratchet-light` | Wyzowl | CC0 |
| reel-heavy.mp3 | the fish pulls line out | SFX Kit `mechanical-ratchet-heavy` | Wyzowl | CC0 |
| caught.mp3 | a fish in the bag | SFX Kit `notification-success-pluck` | Wyzowl | CC0 |
| coins.mp3 | selling | SFX Kit `money-coins-pour` | Wyzowl | CC0 |
| coin.mp3 | buying | SFX Kit `money-coin-drop` | Wyzowl | CC0 |
| bell.mp3 | opening a market stall | SFX Kit `props-shop-bell` | Wyzowl | CC0 |
| wood-slide.mp3 | lifting a crate or barrel | SFX Kit `foley-wood-slide` | Wyzowl | CC0 |
| thud.mp3 | setting a crate down | SFX Kit `impact-medium-soft` | Wyzowl | CC0 |
| wood-knock.mp3 | deck footsteps, loading aboard, sitting | SFX Kit `foley-wood-touch` | Wyzowl | CC0 |
| rustle.mp3 | picking, planting, olives | SFX Kit `foley-fabric-touch` | Wyzowl | CC0 |
| done.mp3 | cooking finished | SFX Kit `notification-success-warm` | Wyzowl | CC0 |
| thunder.mp3 | thunder | SFX Kit `cinematic-thunder-big` | Wyzowl | CC0 |
| thunder-far.mp3 | thunder | SFX Kit `cinematic-thunder-massive` | Wyzowl | CC0 |
| click.mp3 | (spare interface click) | SFX Kit `click-tap-soft` | Wyzowl | CC0 |
| waves.mp3 | the shore | [Beach Ocean Waves](https://opengameart.org/content/beach-ocean-waves), cut from [freesound 18363](https://freesound.org/people/jasinski/sounds/18363/) | jasinski (recording), qubodup (cuts) | CC0 |
| gull-1.mp3, gull-2.mp3, gull-3.mp3 | gulls over the water ("Seagull Ambient 2, 3, 5") | [Solo Seagull Sound Effects](https://opengameart.org/content/solo-seagull-sound-effects) | rango-mango | CC0 |
| birds.mp3 | birdsong by day | [Ambient Bird Sounds](https://opengameart.org/content/ambient-bird-sounds) | isaiah658 | CC0 |
| night.mp3 | crickets at night | [Crickets Ambient Noise - loopable](https://opengameart.org/content/crickets-ambient-noise-loopable) | wolfgang | CC0 |
| rain.mp3 | rain ("1.mp3") | [Rain (loopable)](https://opengameart.org/content/rain-loopable) | ylmir | CC0 |
| step-sand-1..3.mp3 | footsteps on sand and grass (SandL1, SandR1, SandL2) | [Fantozzi's Footsteps (Grass/Sand & Stone)](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone), from [freesound pack 10338](https://freesound.org/people/Fantozzi/packs/10338/) | Fantozzi (recording), qubodup (cuts) | CC0 |
| step-stone-1..3.mp3 | footsteps on stone (StoneL1, StoneR1, StoneL2) | same as above | Fantozzi, qubodup | CC0 |

SFX Kit by Wyzowl: https://github.com/wyzowl/sfx-kit (CC0 1.0), taken from the npm package `@fastmotion/sfx` 0.7.0,
whose `LICENSE-SOUNDS` file is the CC0 1.0 text.

Adding a sound: use only CC0 (or, if you must, CC-BY with the credit added here). No "non-commercial" (NC) or
"no derivatives" (ND) licences, and nothing ripped from games or films. Add a row to this table in the same commit.
