# Player animation: approach and resources

The player (`farm/character.ts`) is rigid voxel parts on an 11-bone skeleton, posed in code every frame. There is no
skinning. Fair Shores is procedural throughout. The Realm lays an animator's clips over that ("Clips", below).

## How it works
- `farm/player.ts` moves the walker: speed is gathered and lost over a few frames, a jump pressed just before landing
  or just after an edge still counts, and going down steps or a hillside keeps you on the ground instead of falling
  from ledge to ledge.
- `farm/mover.ts` turns that into the pose state (speed, heading, where the head looks) for every player at this
  screen. What a boat's deck carries you along (`Player.carried`) is left out, so standing on a sailing ship is standing.
  `groundAt` finds what a foot would stand on (ground, stair, deck as it is drawn).
- `farm/feet.ts` places the feet. A foot that is down stays put on the ground. Moving, the two take turns by the stride's
  clock; stopped or turned on the spot, a foot left behind steps back under the body.
  Turning about fast, a planted foot turns no further than an ankle does, and one the new stride has no use for (too far
  off, or on the other leg's side) takes a quick step to where it should be. A step in the air always goes on from where
  the foot is, so a new direction never makes a leg jump. `mover.ts` caps how fast the body turns, so the feet keep up.
- `farm/character.ts` hangs the body over the feet: hips ride the legs' reach, a base height glides between the two
  feet on stairs, springs take a landing, and the body leans into speeding up, stopping and turning. The foot turns at the
  ankle and bends at the toes by bending the shin's mesh (`bendFoot`), so no model had to be cut. Limbs ease in and out
  of reaching (`hold`).
- Footsteps sound when a foot comes down (`Player.footfalls`).

Measured (60 fps simulation, the default fisherman): planted feet slip 0.02 m/s walking and 0.05 m/s jogging (median).
In the game, over a walk on the home isle, the head's worst frame-to-frame jolt went from 154 to 29 mm. Posing costs about
0.25 ms more a frame on a computer (0.51 to 0.75 ms); not measured on a phone.

## Clips (The Realm)
`farm/clips.ts` plays 18 moves from Quaternius' Universal Animation Library 1 and 2 (CC0): walk, jog, run, three sword cuts,
chop, dig, reap, plant, water, a blow taken, a fall, two fighting stances, a parry, a shove with the shield, a roll. A page switches them on by handing over `farm/clips.bin` (`useMoves`,
`medieval/app.ts`); one that does not moves exactly as before.
- **Baking.** `tools/bake-clips.py` turns the packs' GLBs into 42 kB: each part's turn away from the T-pose is given to our
  part, legs are kept as where the ankle is and how the foot is turned. `tools/clips.json` says which clips, cut where, and
  when the blow lands. The packs are not in the repository; the script says where to get them.
- **Walking.** `feet.ts` still plants the feet, on stairs and slopes too. The clip, run by the stride's clock, moves the hips,
  chest and arms over them (`Character.strides`).
- **Tools.** `USES` in `clips.ts` says which move a tool has and how long it takes; its blow lands at `IMPACT` like any swing.
  Standing, the move has the legs too; on the go only the upper body. The spade, scythe, bow and rod keep poses of their own.
- **Weapons.** With `AvatarState.kit` a weapon is held one of three ways between blows: at ease, ready (danger near) and on guard
  (`Character.carryArms`; the stances are the clips `ready`, `readyS` and `parry`). Drawing and putting away is `hands`, what hangs
  on belt and back is `hang` with the places in `farm/slung.ts`, and the light behind a blade is `streak`.
  Everything is worked out for the right hand. For a thing in the left one (`kit.left`) `changeHands` turns the body above the
  hips round, left for right, after the pose is solved; the stride's arms run half a step on so they still cross the legs.
- **A new move:** add it to `tools/clips.json`, bake, and name it in `USES` or `AvatarState.move`.

## Next steps
1. Key poses per action (contact, down, passing, up) eased with curves, for the hand-made actions (cast, reel, haul a
   crate, climb), the way David Rosen built Overgrowth's animation from a few poses.
2. The islanders (`island/chain/folk.ts`) have a simpler pose of their own: a walk fitted to their pace, but no ankles
   and no feet placed on steps.

## Learning resources
- David Rosen, "An Indie Approach to Procedural Animation", GDC 2014: https://gdcvault.com/play/1020049/Animation-Bootcamp-An-Indie-Approach
- Joakim Hagdahl, realtime animation tips (procedural walker, foot IK, details): https://sites.google.com/view/realtime-animation-tips/tutorials/xcom-the-bureau-walker
- Rune Skovbo Johansen, semi-procedural locomotion thesis: https://runevision.com/thesis/rune_skovbo_johansen_thesis.pdf
- "Fitting the World: A Biomechanical Approach to Foot IK", GDC: https://gdcvault.com/play/1023009/Fitting-the-World-A-Biomechanical

## Motion reference (to copy timing and poses from by eye or by sampling angles)
- Quaternius Universal Animation Library 1 and 2: CC0, 120+ clips each on one humanoid rig, GLB/FBX; free Standard
  part. https://quaternius.com/packs/universalanimationlibrary.html
- CMU Graphics Lab mocap (BVH conversions exist): free for all uses, may ship in commercial products, may not be
  resold as data. https://paperswithcode.com/dataset/cmu-motion-capture
- Mixamo: free with an Adobe account, usable in games, but the clips may not be redistributed as files.
- Not usable: Ubisoft LAFAN1 is CC BY-NC-ND (no commercial use).

## Animals

The sheep, lambs, goats and hens (`island/chain/beasts.ts`) are procedural too. `moveBeast` is told only where an animal is now, and works out its steps from that:

- **Planted feet.** A foot stays at one point of the ground until its turn to lift, then swings to where the body will be. So nothing slides, also in a turn or a stop, whoever moves the animal (a pen ashore, a boat's deck).
- **Gait from speed.** Left hind, left fore, right hind, right fore at a walk; diagonal pairs from about 1 m/s (`WALK`, `TROT`). A hen holds its head still while the body goes on under it.
- **Layers on top.** Neck (grazing, looking, watching you), lying down fore end first and getting up hind end first, breathing, blinking, ears, tail, wings. Each is one eased number in `Rig`.

A new kind needs a `Build` (its measures), a `...Parts` function and coats. Check it with `npm run asset -- animals all --budget 2000`. Seals and beach turtles are in `island/chain/wildlife.ts`; dolphins, whales and the swimming turtle in `game/sea-bodies.ts`.
