"""Frame list for the bent-wrist grip Short: python3 grip_jobs.py <frames folder> <jobs.json>. Key poses come first, so they can be checked early."""
import json
import sys
out, path = sys.argv[1:3]
BENT = 55
SIDE = dict(target=[-.262, -.142, .808], dir=[-1, -.25, 0], height=.64)
FRONT = dict(target=[-.262, -.115, .80], dir=[-.15, -1, 0], height=.56)
NEAR = dict(target=[-.272, -.150, .705], dir=[-.45, -1, -.1], height=.31)
lerp = lambda a, b, i, n: a + (b - a) * i / (n - 1)
SETS = {  # name: (frames, wrist from-to, grip from-to, hold, looks, camera, size)
    "bar": (14, (0, BENT), (1, 1), "bar", ("none", "flex"), SIDE, (1215, 2160)),
    "drop": (10, (BENT, BENT), (1, .1), "bar", ("none",), SIDE, (1215, 2160)),
    "curl": (14, (0, BENT), (.1, .1), "fist", ("none",), SIDE, (1215, 2160)),
    "bent": (10, (BENT, BENT), (.1, .8), "fist", ("none", "flex"), SIDE, (1215, 2160)),
    "close": (14, (0, 0), (0, 1), "fist", ("flex",), SIDE, (1215, 2160)),
    "fist": (14, (0, BENT), (1, 1), "fist", ("flex",), SIDE, (1215, 2160)),
    "near": (14, (0, 0), (0, .8), "fist", ("cords",), NEAR, (1080, 1920)),
    "front": (12, (0, 0), (0, .9), "fist", ("flex",), FRONT, (1620, 2880)),
}
keys, rest = [], []
for name, (n, w, g, hold, looks, cam, size) in SETS.items():
    for look in looks:
        for i in range(n):
            j = dict(out=f"{out}/{name}_{look}_{i:02d}.png", wrist=lerp(*w, i, n), grip=lerp(*g, i, n), hold=hold, look=look, cam=cam, size=list(size), spp=8)
            (keys if i in (0, n - 1) else rest).append(j)
keys.append(dict(out=f"{out}/front_palm_00.png", wrist=0, grip=0, look="palm", cam=FRONT, size=[1620, 2880], spp=8))
json.dump(keys + rest, open(path, "w"))
print(len(keys), "key +", len(rest), "frames")
