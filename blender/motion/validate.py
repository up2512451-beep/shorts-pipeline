"""Compare the rig with published lengths and moment arms, and count geometry faults. Writes metrics.json."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
import rig as R, stride

bpy.ops.wm.read_factory_settings(use_empty=True)
g = R.Leg()
out = {"joints_m": {k: getattr(g, k).round(4).tolist() for k in ("hip", "knee", "ankle")},
       "femoral_head_radius_mm": round(g.r_head * 1000, 1), "condyle_radius_mm": (g.cond[:, 3] * 1000).round(1).tolist()}
rest = {k: np.array([v]) for k, v in g.rest_q.items()}
neutral = np.degrees(g.rest_q["ankle"])
L0 = g.lengths(rest)
ph = np.linspace(0, 1, 201)[:-1]
L = g.lengths(stride.angles(ph, neutral))
out["mtu"] = {}
for k in L:
    s = (L[k] / L0[k][0] - 1) * 100
    r = dict(rest_cm=round(L0[k][0] * 100, 1), max_pct=round(s.max(), 1), max_at=int(ph[s.argmax()] * 100),
             min_pct=round(s.min(), 1), min_at=int(ph[s.argmin()] * 100), strike=round(s[0], 1), toeoff=round(s[44], 1), late_swing=round(s[176], 1))
    out["mtu"][k] = r; print(k, r)


def arm(k, joint, deg, **base):
    q = {a: np.full(len(deg) * 2, b) for a, b in g.rest_q.items()}
    for a, b in base.items():
        q[a][:] = np.radians(b)
    d, h = np.repeat(np.radians(deg), 2), np.tile([-.05, .05], len(deg))
    q[joint] = d + h
    x = g.lengths(q)[k]
    return ((x[1::2] - x[::2]) / .1 * 1000).round(0).tolist()


out["arms_mm"] = {}
kd, hd, ad = [10, 30, 55, 80, 110, 135], [0, 30, 60, 85], [-15, 0, 15, 30]
for k in ("BFLH", "ST", "SM", "MG", "LG", "RF", "VL"):
    out["arms_mm"][k + " knee"] = dict(zip(kd, arm(k, "knee", kd, thigh=30)))
for k in ("BFLH", "ST", "SM", "GMAX", "RF"):
    out["arms_mm"][k + " hip"] = dict(zip(hd, arm(k, "thigh", hd, knee=20)))
for k in ("SOL", "MG", "TA"):
    out["arms_mm"][k + " ankle (- = dorsiflexed)"] = dict(zip(ad, arm(k, "ankle", [neutral + a for a in ad])))
for k, v in out["arms_mm"].items():
    print(k, v)

# geometry: vertices inside bone (rest against stride), stretched edges, volume
poses = np.arange(0, 1, .05)
q, z, info = stride.place(g, poses)
fr = g.solve(q); rep = g.report
F, F0 = g.frames(q), g.frames(rest)
near = {"RF": ("femur", "pelvis"), "GMAX": ("femur", "pelvis"), "SOL": ("tibia",), "TA": ("tibia",), "MG": ("femur", "tibia"), "LG": ("femur", "tibia")}


def inside(n, v, F, f, k):
    c = 0
    for s in near.get(k, ("femur", "tibia")):
        y = (v - F[s][1][f]) @ F[s][0][f]
        for p in y[::3]:
            co, no, _, d = g.bvh[s].find_nearest(p.tolist(), .03)
            c += co is not None and d > .001 and (p - np.array(co)) @ np.array(no) < 0
    return 100 * c / len(v[::3])


out["geometry"] = {}
for k, n in R.SHORT.items():
    t = g.t[n]; e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]]])
    l0 = np.linalg.norm(g.v[n][e[:, 0]] - g.v[n][e[:, 1]], axis=1)
    keep = l0 > .0015
    st = [np.linalg.norm(x[n][e[:, 0]] - x[n][e[:, 1]], axis=1)[keep] / l0[keep] for x in fr]
    ins = [inside(n, x[n], F, f, k) for f, x in enumerate(fr)]
    r = dict(vol_err_pct=round(max(abs(x[k][0] - 1) for x in rep) * 100, 3), width_fix=round(max(abs(x[k][1]) for x in rep), 2),
             edge_p999=round(max(np.quantile(s, .999) for s in st), 2), worst_pose=float(poses[int(np.argmax([np.quantile(s, .999) for s in st]))].round(2)),
             inside_bone_rest_pct=round(inside(n, g.v[n], F0, 0, k), 2), inside_bone_max_pct=round(max(ins), 2))
    out["geometry"][k] = r; print(k, r)
# forward speed implied by the planted toes
toe = np.stack([x["distal phalanx of right big toe"].mean(0) for x in g.solve({k: v[:0] for k, v in q.items()})]) if False else None
qs, zs, info = stride.place(g, np.linspace(.03, .19, 9))
FF = g.frames(qs)
m = np.einsum("fij,j->fi", FF["foot"][0], g.mtp) + FF["foot"][1]
out["ball_of_foot_speed_m_s"] = round(float(np.ptp(m[:, 1]) / (.16 * stride.STRIDE_S)), 1)
out["ground_error_mm"] = [round(float(info["sink_mm"].min()), 1), round(float(info["sink_mm"].max()), 1)]
out["pelvis_bob_mm"] = round(float(np.ptp(info["raw"]) * 1000), 0)
print({k: out[k] for k in ("ball_of_foot_speed_m_s", "ground_error_mm", "pelvis_bob_mm")})
json.dump(out, open("/home/user/anat/out/motion/metrics.json", "w"), indent=1)
