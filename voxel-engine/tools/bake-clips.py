#!/usr/bin/env python3
"""
Turns clips of Quaternius' Universal Animation Library 1 and 2 (CC0, free Standard versions) into farm/clips.bin and
farm/clip-list.ts: the moves of the player's 11-part skeleton (farm/character.ts), played by farm/clips.ts.

  python3 tools/bake-clips.py <AnimationLibrary_Godot_Standard.glb> <UAL2_Standard.glb>

The packs (not kept in the repository): https://opengameart.org/content/universal-animation-library and
https://opengameart.org/content/universal-animation-library-2. Needs numpy.

Both rigs are the same mannequin, facing +z in a T-pose. A part's turn away from the T-pose is given to our part, which
hangs from its joint and faces -z. Arms and body are turns; legs are where the ankle is and how the foot is turned (ours
reach for that), and the hips' place. A frame is 45 little-endian int16:
  10 quaternions x y z w (x 32767): hips, chest, head, upper arm and forearm R, L, and the tool in the right hand, each in
  its parent's space, then the feet R, L in the character's; the hips' joint, the ankles R, L (mm); the toes' bend R, L (mrad)
"""
import json, os, struct, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
# each move: the pack (1 or 2) and its clip, from and to (s; null: its end; past the end of a loop it goes round), the blow (s), frames a second.
# `lunge`: how much is kept of the way a clip travels from `back` (m, where it starts; the walker, not the clip, moves the player)
CLIPS = json.load(open(os.path.join(HERE, "clips.json")))

def load(f):
    b = open(f, "rb").read(); n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20:20 + n]), b[28 + n:]

def quat(q):
    x, y, z, w = np.asarray(q, float) / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)], [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]])

def toquat(m):
    K = np.array([[m[0, 0] - m[1, 1] - m[2, 2], 0, 0, 0], [m[0, 1] + m[1, 0], m[1, 1] - m[0, 0] - m[2, 2], 0, 0],
                  [m[0, 2] + m[2, 0], m[1, 2] + m[2, 1], m[2, 2] - m[0, 0] - m[1, 1], 0], [m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1], np.trace(m)]])
    v = np.linalg.eigh(K, UPLO="L")[1][:, -1]
    return v if v[3] >= 0 else -v

def between(a, b):
    """the least turn that takes direction a to b"""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); v, c = np.cross(a, b), a @ b
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)

def halfway(a, b):
    p, q = toquat(a), toquat(b); return quat(p + (q if p @ q > 0 else -q))

NAMES = {"hips": ("DEF-hips", "pelvis"), "chest1": ("DEF-spine.002", "spine_02"), "chest2": ("DEF-spine.003", "spine_03"), "head": ("DEF-head", "Head")}
for s, S in (("r", "R"), ("l", "L")):
    NAMES |= {"arm" + S: (f"DEF-upper_arm.{S}", f"upperarm_{s}"), "fore" + S: (f"DEF-forearm.{S}", f"lowerarm_{s}"), "hand" + S: (f"DEF-hand.{S}", f"hand_{s}"),
              "thigh" + S: (f"DEF-thigh.{S}", f"thigh_{s}"), "shin" + S: (f"DEF-shin.{S}", f"calf_{s}"), "foot" + S: (f"DEF-foot.{S}", f"foot_{s}"), "toe" + S: (f"DEF-toe.{S}", f"ball_{s}")}
FACE = np.diag([-1.0, 1.0, -1.0])  # (theirs face +z)
ROLL = lambda a: np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])

class Pack:
    def __init__(self, f, k):
        self.j, self.b = load(f); N = self.j["nodes"]; self.k = k
        self.par = {c: i for i, n in enumerate(N) for c in n.get("children", [])}; self.at = {n["name"]: i for i, n in enumerate(N)}
        self.clips = {a["name"]: a for a in self.j["animations"]}
        R, P = self.pose({}); self.rest = R; down = np.array([0, -1.0, 0]); self.off = {}
        for S, a in (("R", np.pi / 2), ("L", -np.pi / 2)):
            for up, low in (("arm", "fore"), ("fore", "hand")):
                O = ROLL(a); self.off[up + S] = between(O @ down, P[low + S] - P[up + S]) @ O
        self.legs = np.linalg.norm(P["shinR"] - P["thighR"]) + np.linalg.norm(P["footR"] - P["shinR"]); self.ankle = P["footR"][1]
    def acc(self, i):
        a = self.j["accessors"][i]; v = self.j["bufferViews"][a["bufferView"]]; n = {"SCALAR": 1, "VEC3": 3, "VEC4": 4}[a["type"]]
        assert a["componentType"] == 5126 and "byteStride" not in v
        return np.frombuffer(self.b, "<f4", a["count"] * n, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, n)
    def pose(self, sample):
        W = {}
        def world(i):
            if i not in W:
                n = self.j["nodes"][i]; s = sample.get(i, {})
                R, t = quat(s.get("rotation", n.get("rotation", [0, 0, 0, 1]))), np.array(s.get("translation", n.get("translation", [0, 0, 0])), float)
                if i in self.par: pr, pt = world(self.par[i]); R, t = pr @ R, pt + pr @ t
                W[i] = (R, t)
            return W[i]
        got = {k: world(self.at[v[self.k]]) for k, v in NAMES.items()}
        return {k: FACE @ g[0] for k, g in got.items()}, {k: FACE @ g[1] for k, g in got.items()}
    def at_time(self, name, t):
        out = {}; a = self.clips[name]
        for c in a["channels"]:
            path = c["target"]["path"]
            if path == "scale": continue
            s = a["samplers"][c["sampler"]]; T, V = self.acc(s["input"])[:, 0], self.acc(s["output"]); i = int(np.clip(np.searchsorted(T, t) - 1, 0, max(0, len(T) - 2)))
            if len(T) < 2: v = V[0]
            else:
                f = float(np.clip((t - T[i]) / (T[i + 1] - T[i]), 0, 1)); p, q = V[i], V[i + 1]
                if path == "rotation" and p @ q < 0: q = -q
                v = p + (q - p) * f
            out.setdefault(c["target"]["node"], {})[path] = v
        return out
    def length(self, name): a = self.clips[name]; return max(float(self.acc(s["input"])[-1, 0]) for s in a["samplers"])
    def frame(self, name, t, lunge=1, back=0):
        L = self.length(name); R, P = self.pose(self.at_time(name, t - L if t > L else t))
        T = {k: R[k] @ self.rest[k].T @ self.off.get(k, np.eye(3)) for k in R}
        T["chest"] = halfway(T["chest1"], T["chest2"]); hand = R["handR"] @ self.rest["handR"].T @ self.off["foreR"]
        loc = [T["hips"], T["hips"].T @ T["chest"], T["chest"].T @ T["head"]]
        for S in "RL": loc += [T["chest"].T @ T["arm" + S], T["arm" + S].T @ T["fore" + S]]
        loc += [T["foreR"].T @ hand, T["footR"], T["footL"]]
        k = 0.83 / self.legs; low = 0.075 - self.ankle * k
        pts = [(P["thighR"] + P["thighL"]) / 2 * k + [0, low, 0], P["footR"] * k + [0, low, 0], P["footL"] * k + [0, low, 0]]
        go = (pts[0][2] - back) * lunge - pts[0][2]
        if lunge < 1: pts = [p + [0, 0, go] for p in pts]
        toes = []
        for S in "RL": m = T["foot" + S].T @ T["toe" + S]; toes.append(np.arctan2(m[2, 1], m[1, 1]))
        return loc, pts, toes

def main():
    packs = [Pack(sys.argv[1], 0), Pack(sys.argv[2], 1)]; blob = b""; rows = []; at = 0
    for key, c in CLIPS.items():
        p = packs[c["pack"] - 1]; clip, t0, hit, fps = c["clip"], c["from"], c.get("hit"), c["fps"]; t1 = p.length(clip) if c["to"] is None else c["to"]; n = max(2, round((t1 - t0) * fps) + 1); prev = None
        for i in range(n):
            loc, pts, toes = p.frame(clip, t0 + (t1 - t0) * i / (n - 1), c.get("lunge", 1), c.get("back", 0)); q = [toquat(m) for m in loc]
            if prev: q = [a if a @ b >= 0 else -a for a, b in zip(q, prev)]
            prev = q
            v = np.r_[np.concatenate(q) * 32767, np.concatenate(pts) * 1000, np.array(toes) * 1000]
            blob += np.clip(np.round(v), -32767, 32767).astype("<i2").tobytes()
        rows.append(f'  {key}: {{ at: {at}, n: {n}, secs: {round(t1 - t0, 3)}, hit: {round((hit - t0) / (t1 - t0), 3) if hit is not None else 0} }}, // {clip}'); at += n
    out = os.path.join(HERE, "..", "farm")
    open(os.path.join(out, "clips.bin"), "wb").write(blob)
    open(os.path.join(out, "clip-list.ts"), "w").write("/** Made by tools/bake-clips.py: where each move is in clips.bin (its first frame, how many), how long it takes (s) and when in it the\n * blow lands (0..1). From Quaternius' Universal Animation Library 1 and 2, CC0. */\nexport const CLIP_LIST = {\n" + "\n".join(rows) + "\n} as const;\n")
    print(f"{len(rows)} clips, {at} frames, {len(blob)} bytes")

if __name__ == "__main__": main()
