"""Print bone lengths, belly lengths, tendon lengths and volumes from the atlas."""
import json
import bpy
import numpy as np
from scipy.sparse.csgraph import connected_components
import atlas

R = {}
bpy.ops.wm.read_factory_settings(use_empty=True)
P = atlas.load("thigh", "calf", "arm", "shoulder", side="r", subdiv=0)
for n, o in P.items():
    me = o.data
    v = atlas.coords(me)
    if o["kind"] == "bone":
        if n in ("Femur", "Tibia", "Humerus", "Radius", "Ulna", "Fibula"):
            from scipy.spatial import ConvexHull
            from scipy.spatial.distance import pdist
            R[n] = {"max_len_cm": round(pdist(v[ConvexHull(v).vertices]).max() * 100, 1)}
        continue
    if o["kind"] not in ("muscle", "tendon"):
        continue
    ten = np.empty(len(v)); me.attributes["tendon"].data.foreach_get("value", ten)
    arc = atlas.centreline(v)[3]
    m = ten < 0.5
    import collections
    ec = collections.Counter(e for p in me.polygons for e in p.edge_keys)
    R[n] = {"total_cm": round(float(np.ptp(arc)) * 100, 1), "belly_cm": round(float(np.ptp(arc[m])) * 100, 1) if m.any() else 0,
            "vol_cm3": round(atlas.volume_cm3(me), 1), "islands": int(atlas.islands(me)),
            "open_edges": sum(c == 1 for c in ec.values()), "nonmanifold": sum(c > 2 for c in ec.values()), "tris": len(me.loop_triangles)}
hv = [o for o in P.values()]
json.dump(R, open("/home/user/anat/out/gross/measurements.json", "w"), indent=1)
for k, d in R.items():
    print(k, d)
