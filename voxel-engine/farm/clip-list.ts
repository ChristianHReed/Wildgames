/** Made by tools/bake-clips.py: where each move is in clips.bin (its first frame, how many), how long it takes (s) and when in it the
 * blow lands (0..1). From Quaternius' Universal Animation Library 1 and 2, CC0. */
export const CLIP_LIST = {
  walk: { at: 0, n: 28, secs: 1.333, hit: 0 }, // Walk_Loop
  jog: { at: 28, n: 23, secs: 0.933, hit: 0 }, // Jog_Fwd_Loop
  run: { at: 51, n: 17, secs: 0.667, hit: 0 }, // Sprint_Loop
  slashA: { at: 68, n: 14, secs: 0.433, hit: 0.554 }, // Sword_Regular_A
  slashB: { at: 82, n: 17, secs: 0.533, hit: 0.487 }, // Sword_Regular_B
  slashC: { at: 99, n: 25, secs: 0.8, hit: 0.387 }, // Sword_Attack
  chop: { at: 124, n: 30, secs: 0.967, hit: 0.755 }, // TreeChopping_Loop
  dig: { at: 154, n: 9, secs: 0.25, hit: 0.68 }, // Sword_Regular_C
  reap: { at: 163, n: 30, secs: 1.95, hit: 0.282 }, // Farm_Harvest
  plant: { at: 193, n: 35, secs: 2.25, hit: 0.613 }, // Farm_PlantSeed
  water: { at: 228, n: 43, secs: 3.5, hit: 0.334 }, // Farm_Watering
  hurt: { at: 271, n: 9, secs: 0.333, hit: 0 }, // Hit_Chest
  fall: { at: 280, n: 49, secs: 2.4, hit: 0 }, // Death01
  ready: { at: 329, n: 11, secs: 1.667, hit: 0 }, // Sword_Idle
  readyS: { at: 340, n: 16, secs: 2.5, hit: 0 }, // Idle_Shield_Loop
  parry: { at: 356, n: 9, secs: 0.5, hit: 0 }, // Sword_Block
  bash: { at: 365, n: 18, secs: 0.833, hit: 0.36 }, // Shield_OneShot
  roll: { at: 383, n: 25, secs: 1.0, hit: 0 }, // Roll
} as const;
