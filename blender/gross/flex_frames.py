"""Five frames of elbow flexion: python flex_frames.py [natural|highlight] [deg ...]"""
import sys
import bpy
from mathutils import Vector
import atlas, stills, materials as M, kl_common as kl
from elbow import Elbow

mode = sys.argv[1] if len(sys.argv) > 1 else "natural"
degs = [int(a) for a in sys.argv[2:] if a.isdigit()] or [15, 45, 75, 105, 130]
final = "final" in sys.argv
s = stills.SHOTS["arm"]
scene = kl.reset()
kl.setup_render(scene, *((1080, 1920, 24) if final else (540, 960, 20)))
P = atlas.load("arm", "shoulder", side="r", keep=lambda n, r: r == "arm" or n[:-2] in s["only_shoulder"])
if mode == "highlight":
    M.highlight(P, ["Long head of biceps brachii", "Short head of biceps brachii"], "ice")
else:
    M.apply(P)
stills.rig(scene, (-0.22, -0.105, 1.17), (-1, -0.30, 0.06), 0.74)
e = Elbow(P)
for d in degs:
    i = e.pose(d)["Long head of biceps brachii"]
    print(d, {k: round(v, 2) for k, v in i.items()})
    stills.render(scene, f"elbow_{mode}_{d:03d}")
