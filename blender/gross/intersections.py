"""How far do atlas parts sink into each other? Depth of vertices of A inside closed mesh B."""
import bpy, itertools, sys
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector
import atlas

bpy.ops.wm.read_factory_settings(use_empty=True)
rows = []
for regs in (("thigh", "calf"), ("arm",)):
    P = {n: o for n, o in atlas.load(*regs, side="r", subdiv=0).items() if o["kind"] in ("muscle", "tendon", "bone")
         and not any(w in n for w in ("finger", "meta", " bone"))}
    V = {n: atlas.coords(o.data) for n, o in P.items()}
    T = {n: BVHTree.FromPolygons([tuple(x) for x in V[n]], [tuple(p.vertices) for p in o.data.polygons]) for n, o in P.items()}
    for a, b in itertools.permutations(P, 2):
        if P[a]["kind"] == "bone" and P[b]["kind"] == "bone":
            continue
        va, vb = V[a], V[b]
        m = np.all((va > vb.min(0)) & (va < vb.max(0)), 1)
        dep = []
        for x in va[m]:
            x = Vector(x)
            co, no, i, d = T[b].find_nearest(x)
            if d > 0.001 and (x - co).dot(no) < 0:
                # confirm by ray parity
                k, o = 0, x.copy()
                while k < 40:
                    h = T[b].ray_cast(o, Vector((0.31, 0.77, 0.56)))
                    if h[0] is None:
                        break
                    k += 1; o = h[0] + Vector((0.31, 0.77, 0.56)) * 1e-6
                if k % 2:
                    dep.append(d)
        if dep:
            rows.append((len(dep) / len(va), max(dep) * 1000, a, b))
rows.sort(reverse=True)
print(len(rows), "ordered pairs with >1 mm overlap")
for f, d, a, b in rows[:22]:
    print(f"{f*100:5.1f}% of {a} verts, max {d:.1f} mm deep in {b}")
print("deepest:"); [print(f"{d:.1f} mm {a} in {b}") for f, d, a, b in sorted(rows, key=lambda r: -r[1])[:10]]
