"""Do the pieces come out facet for facet the same at every build? python slide_check.py race-sex ...  (so the game can slide between builds)"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bases as B, wardrobe as W

SETS = [["shirt", "trousers", "boots", "gloves", "jerkin", "belt", "pelt"], ["tunic", "breeches", "furboots", "bracers", "breastplate", "warbelt", "pauldrons", "ironhelm"], ["bodice", "skirts", "wraps", "steelbracers", "cloak"], ["robe", "kilt", "coat", "hood"], ["shirt", "kilt", "hornhelm"], []]
bad = 0
for who in sys.argv[1:] or [f"{r}-{s}" for r in B.RACES for s in "mf"]:
    r, s = who.split("-")
    for wear in SETS:
        sig = [[(p, len(q)) for p, q, _ in B.base(r, s, wear, build=b, weight=w, pose=False).m.faces] for b, w in ((0, 0), (-1, 0), (1, 0), (0, 1), (1, 1))]
        for k, g in enumerate(sig[1:]):
            if g != sig[0]: bad += 1; i = next((i for i, (a, b) in enumerate(zip(sig[0], g)) if a != b), -1); print(who, wear, "build", k + 1, "differs:", len(sig[0]), len(g), "at", i, sig[0][i])
print("all the same" if not bad else f"{bad} differ")
