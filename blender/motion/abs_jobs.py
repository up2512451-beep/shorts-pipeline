"""Frame list for the six-pack Short: python3 abs_jobs.py <frames folder> <jobs.json>"""
import json
import sys
import math
out, path = sys.argv[1:3]
HOLD = .45
T = [0, -.17, 1.06]
FRONT = dict(target=T, dir=[-.28, -1, .06], height=.62)
SIDE = dict(target=[0, -.17, 1.085], dir=[-1, -.62, .10], height=.42)
lerp = lambda a, b, i, n: a + (b - a) * i / max(1, n - 1)
SETS = {  # name: (frames, bands, look, flex from-to, bulge from-to, camera)
    "six": (16, 3, "blocks", (0, HOLD), (.35, 1.15), FRONT),
    "four": (8, 2, "blocks", (0, HOLD), (.35, 1.15), FRONT),
    "eight": (8, 4, "blocks", (0, HOLD), (.35, 1.15), FRONT),
    "tape": (1, 3, "cords", (0, 0), (0, 0), FRONT),
    "grow": (12, 3, "blocks", (.15, .15), (.55, 1.35), SIDE),
}
jobs = []
for name, (n, bands, look, flex, bulge, cam) in SETS.items():
    for i in range(n):
        jobs.append(dict(out=f"{out}/{name}_{i:02d}.png", bands=bands, look=look, flex=lerp(*flex, i, n), bulge=lerp(*bulge, i, n), cam=cam, size=[1215, 2160], spp=8))
for i in range(12):                                     # the bare strap, turning to face us
    a = math.radians(lerp(-58, -math.degrees(math.atan2(.28, 1)), i, 12))
    jobs.append(dict(out=f"{out}/turn_{i:02d}.png", bands=3, look="strap", flex=0, bulge=0, cam=dict(FRONT, dir=[1.04 * math.sin(a), -1.04 * math.cos(a), .06]), size=[1215, 2160], spp=8))
json.dump(jobs, open(path, "w"))
print(len(jobs), "frames")
