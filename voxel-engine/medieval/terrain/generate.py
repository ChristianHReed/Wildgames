"""The realm's ground from Terrain Diffusion's detailed stage (one height every 90 m), as World Shard's islands were
made (WorldShard, branch islands-gen, tools/islands/islands.py), here following the realm's design (cond.json).

Run from inside the Terrain Diffusion checkout with it on PYTHONPATH, answering "y" on stdin:
  python generate.py <dir with cond.json> --part K --cols 4 --rows 2
Writes part-K.npz: `elev`, int16 real metres, and its corner (`r0`, `c0`) in the realm's pixels.
"""
import argparse, json, os, time
import numpy as np

MODEL, SEED, PAD = "xandergos/terrain-diffusion-90m", 20261223, 8
ap = argparse.ArgumentParser()
ap.add_argument("dir"); ap.add_argument("--part", type=int, default=0); ap.add_argument("--cols", type=int, default=4); ap.add_argument("--rows", type=int, default=2)
a = ap.parse_args()
d = json.load(open(os.path.join(a.dir, "cond.json")))
W, H, CELL = d["width"], d["height"], d["cell_px"]
import torch
from terrain_diffusion.inference.world_pipeline import WorldPipeline

torch.set_num_threads(os.cpu_count() or 4)
t0 = time.time()
world = WorldPipeline.from_pretrained(MODEL, seed=SEED, torch_compile=False, caching_strategy="direct", cache_limit=2 * 1024**3)
world.to("cpu"); world.bind(hdf5_file=None)
elev, temp = np.array(d["elevation"], np.float32), np.array(d["temperature"], np.float32)
# height; mean temperature (C); its spread over the year (C x 100); rain (mm a year); how much the rain varies (%)
chans = [elev, temp, np.full_like(elev, 600.0), np.full_like(elev, 850.0), np.full_like(elev, 25.0)]
world.set_cond_snr([1.0] * 5)
for ch, v in enumerate(chans):
    world.set_custom_conditioning_import(ch, np.pad(v, PAD, mode="edge"), 0, 0, default_value=float(v.mean()), rebuild=False)
world.rebuild()
r, c = divmod(a.part, a.cols)
r0, r1, c0, c1 = H * r // a.rows, H * (r + 1) // a.rows, W * c // a.cols, W * (c + 1) // a.cols
o = PAD * CELL
with world:
    e = world.get(o + r0, o + c0, o + r1, o + c1, with_climate=False)["elev"]
e = e.float().cpu().numpy() if hasattr(e, "cpu") else np.asarray(e, np.float32)
np.savez_compressed(os.path.join(a.dir, f"part-{a.part}.npz"), elev=np.clip(e, -32768, 32767).astype("<i2"), r0=r0, c0=c0)
print(f"part {a.part}: {e.shape} in {time.time() - t0:.0f} s, {e.min():.0f}..{e.max():.0f} m", flush=True)
