"""Write the frame list for the calf raise Short: python3 calf_jobs.py <out folder> <jobs.json> [draft]"""
import json
import math
import sys
out, path, draft = sys.argv[1], sys.argv[2], len(sys.argv) > 3
SIZE, SPP = ([540, 960], 6) if draft else ([1080, 1920], 12)
SIDE = dict(target=[-.08, .057, .109], dir=[-1, 0, 0], height=1.10)
HAMS = ["ST", "SM", "BFLH", "GMAX"]
J = []


def add(name, knee, heel, look, cam, hide=()):
    J.append(dict(out=f"{out}/{name}.png", knee=round(knee, 2), heel=round(heel, 2), look=look, cam=cam, hide=list(hide), size=SIZE, spp=SPP, threads=1))


N, B, U = 36, 45, 48
for look in ("big", "none", "deep"):
    for i in range(N):
        h = -18 + 46 * i / (N - 1)
        add(f"sit_{look}_{i:02d}", 90, h, look, SIDE)
        add(f"stand_{look}_{i:02d}", 0, h, look, SIDE)
for look in ("big", "none"):
    for i in range(B):
        add(f"bend_{look}_{i:02d}", 90 * i / (B - 1), -18, look, SIDE)


def behind(t):
    """From the whole calf up to where the big muscle hooks on above the knee."""
    m = lambda a, b: a + (b - a) * t
    ang = math.radians(m(12, 34))
    return dict(target=[-.085, m(.09, .06), m(.235, .475)], dir=[-math.sin(ang), math.cos(ang), m(.05, .10)], height=m(1.0, .52))


for i in range(U):
    x = i / (U - 1)
    add(f"above_big_{i:02d}", 0, 5, "big", behind(x * x * (3 - 2 * x)), HAMS)
add("back_big", 0, 5, "big", behind(0), HAMS)
add("back_outer", 0, 5, "outer", behind(0), HAMS)
add("back_none", 0, 5, "none", behind(0), HAMS)
add("back_deep", 0, 5, "deep", behind(0), HAMS + ["MG", "LG"])
# neighbours in time stay together per worker so a pose is solved once for its three looks
J.sort(key=lambda j: (j["knee"], j["heel"], j["out"]))
if draft:
    J = [j for j in J if any(j["out"].endswith(k + ".png") for k in ("sit_big_00", "sit_deep_35", "stand_big_00", "stand_big_35", "bend_none_22", "above_big_00", "above_big_24", "above_big_47", "back_deep"))]
json.dump(J, open(path, "w"))
print(len(J), "frames")
