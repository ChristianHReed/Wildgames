# Player animation: approach and resources

The player (`farm/character.ts`) is rigid voxel parts on an 11-bone skeleton, posed in code every frame. There is no
skinning, so no file format, retargeting or clip blending is needed. That fits a zero-dependency WebGL2 engine on
iPhone, and the plan is to keep it procedural and add the techniques below, not to import clips.

## Done
- Planted feet (walk, jog, run): each foot is down for a share of the stride (the duty) and slides back under the
  body at exactly the ground speed, then lifts and swings to the next footfall. The legs reach for those points with
  the existing two-bone IK. Stride and cadence follow speed. Hips ride the planted leg (high mid-step when walking,
  low mid-step when running), the weight shifts over the planted foot, and the pelvis turns and drops.
  Measured: the planted foot slips under 0.1 m/s (it was sliding 1-4 m/s before).

## Next steps, in order of value
1. Ground-aware feet: raycast each footfall into the world grid so feet land on steps, slopes and boat decks
   (Hagdahl's walker, Rosen's talk). The game's STEP is 0.36 m, so stairs on the high island need it.
2. A separate foot part (split the shin model at the ankle) so a planted foot stays flat and rolls heel to toe.
3. Springs instead of plain easing: critically damped springs on the root and chest give weight, overshoot on stops,
   and a heavier gait for the burly old man (lower cadence, wider stance, more hip sway).
4. Lean into turns and acceleration, and a look-at for the head toward things nearby.
5. Key poses per action (contact, down, passing, up) eased with curves, for the hand-made actions (cast, reel, haul a
   crate, climb steps), the way David Rosen built Overgrowth's animation from a few poses.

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
