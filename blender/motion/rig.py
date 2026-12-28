"""Right leg of BodyParts3D rigged for a sprint stride, with volume-keeping muscles.

    rig = Leg(); q = stride.angles(phase)      # phase 0..1, 0 = touchdown
    verts = rig.solve(q)                       # {part: vertices in metres, Z up, front -Y}

All joints turn about the global X axis (sagittal motion only). Angles are radians:
thigh and pelvis pitch from vertical (forward +), knee flexion, ankle (knee-ankle-toe angle).

Muscle method ("path deform", extended from gross/elbow.py):
 1. centreline of the mesh at rest, cut into nodes.
 2. each pose: end nodes ride on their bones, the rest is a taut string pulled round
    wrapping cylinders at the hip, knee and ankle. The rest-pose bow of the belly is added back.
 3. thin (tendon) slices keep their length, thick (belly) slices take all the change,
    offsets scale by stretch^-0.5, then one scalar is solved so mesh volume is exact.
Gluteus maximus is a sheet, so it is swept round the hip instead: every vertex turns by a
fraction of the hip angle that runs 0 (pelvis) to 1 (femur) along its fibres.
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import bpy
import numpy as np
import bp3d
from mathutils.bvhtree import BVHTree
from scipy.optimize import brentq
from scipy.spatial import cKDTree
import scipy.sparse as sp
import scipy.sparse.linalg as spl

TOES = ([f"{k} phalanx of right {t} toe" for t in ("second", "third", "fourth", "little") for k in ("proximal", "middle", "distal")]
        + ["proximal phalanx of right big toe", "distal phalanx of right big toe"])
FOOT = (["right talus", "right calcaneus", "navicular bone of right foot", "right cuboid bone"]
        + [f"right {k} cuneiform bone" for k in ("medial", "intermediate", "lateral")]
        + [f"right {k} metatarsal bone" for k in ("first", "second", "third", "fourth", "fifth")])
BONES = {"pelvis": ["right hip bone", "sacrum"], "femur": ["right femur"], "tibia": ["right tibia", "right fibula"],
         "patella": ["right patella"], "foot": FOOT, "toes": TOES}
ACH = "right calcaneal tendon"
SHORT = {"GMAX": "right gluteus maximus", "RF": "right rectus femoris", "VL": "right vastus lateralis",
         "BFLH": "long head of right biceps femoris", "ST": "right semitendinosus", "SM": "right semimembranosus",
         "MG": "medial head of right gastrocnemius", "LG": "lateral head of right gastrocnemius",
         "SOL": "right soleus", "TA": "right tibialis anterior"}
# origin bone, insertion bone
ENDS = {"RF": ("pelvis", "tibia"), "VL": ("femur", "tibia"), "BFLH": ("pelvis", "tibia"), "ST": ("pelvis", "tibia"),
        "SM": ("pelvis", "tibia"), "SOL": ("tibia", "foot"), "MG": ("femur", "foot"), "LG": ("femur", "foot"),
        "TA": ("tibia", "foot")}
# largest distance (m) a hamstring line may stand off the knee axis, from published peak moment arms
CAP = {"BFLH": .030, "ST": .050, "SM": .040}
N = 65


def rx(a):
    a = np.asarray(a, float)
    c, s, o, z = np.cos(a), np.sin(a), np.ones_like(a), np.zeros_like(a)
    return np.stack([np.stack([o, z, z], -1), np.stack([z, c, -s], -1), np.stack([z, s, c], -1)], -2)


def pitch(v):
    """Forward angle from straight down of a vector, radians (front is -Y)."""
    return np.arctan2(-v[..., 1], -v[..., 2])


def coords(me):
    v = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", v)
    return v.reshape(-1, 3).astype(float)


def triangles(me):
    me.calc_loop_triangles()
    t = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get("vertices", t)
    return t.reshape(-1, 3)


def volume(v, t):
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    return np.einsum("ij,ij->", a, np.cross(b, c)) / 6 * 1e6


def arclen(p):
    d = np.linalg.norm(np.diff(p, axis=-2), axis=-1)
    return np.concatenate([np.zeros(d.shape[:-1] + (1,)), np.cumsum(d, -1)], -1)


def tangents(p):
    t = np.gradient(p, axis=-2)
    return t / np.linalg.norm(t, axis=-1, keepdims=True)


def resample(p, n=N):
    a = arclen(p)
    return np.stack([np.interp(np.linspace(0, a[-1], n), a, p[:, k]) for k in range(3)], 1)


def smooth(x, n):
    for _ in range(n):
        x = np.concatenate([x[:1], .25 * x[:-2] + .5 * x[1:-1] + .25 * x[2:], x[-1:]])
    return x


def project(v, p):
    """Arc length of the nearest point on polyline p, for each v."""
    a, best, s = arclen(p), np.full(len(v), 1e9), np.zeros(len(v))
    for k in range(len(p) - 1):
        d = p[k + 1] - p[k]
        L = d @ d
        t = np.clip((v - p[k]) @ d / L, 0, 1)
        r = np.linalg.norm(v - p[k] - t[:, None] * d, axis=1)
        m = r < best
        best[m], s[m] = r[m], a[k] + t[m] * np.sqrt(L)
    return s


def centreline(v, tris):
    c = v[tris].mean(1)
    w = np.linalg.norm(np.cross(v[tris[:, 1]] - v[tris[:, 0]], v[tris[:, 2]] - v[tris[:, 0]]), axis=1)
    s = -c[:, 2]
    s = s - s.min()
    for it in range(3):
        e = np.linspace(s.min(), s.max(), 46)
        i = np.clip(np.digitize(s, e) - 1, 0, 44)
        W = np.bincount(i, w, 45)
        ok = W > 0
        p = np.stack([np.bincount(i, w * c[:, k], 45)[ok] / W[ok] for k in range(3)], 1)
        p = resample(smooth(p, 4), 45)
        s = project(c, p)
    return p


def circle_yz(m):
    q = np.linalg.lstsq(np.c_[2 * m[:, 1:], np.ones(len(m))], (m[:, 1:] ** 2).sum(1), rcond=None)[0]
    return q[:2], np.sqrt(q[2] + q[0] ** 2 + q[1] ** 2)


def _at(x, xs, y):
    return np.stack([np.interp(x, xs, y[:, j]) for j in range(3)], 1)


def ss(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


class Leg:
    def __init__(self, muscle_tris=14000, bone_tris=9000):
        self.obj, self.v, self.t = {}, {}, {}
        self.seg = {n: s for s, ns in BONES.items() for n in ns}
        for n in list(self.seg) + [*SHORT.values(), ACH]:
            o = bp3d.load(n, bone_tris if n in self.seg else muscle_tris)
            self.obj[n], self.v[n], self.t[n] = o, coords(o.data), triangles(o.data)
        self._joints()
        self.key = {v: k for k, v in SHORT.items()}
        self.m = {k: self._bind(k) for k in ENDS}
        self._bind_tendon()
        self._bind_glute()
        # rest string per muscle, so the natural bow can be put back
        z = {k: np.array([x]) for k, x in self.rest_q.items()}
        F = self.frames(z)
        for k, m in self.m.items():
            m["bow"] = m["p"] - self._string(k, F)[0]
        self.bvh = {s: BVHTree.FromPolygons(np.concatenate([self.v[n] for n in ns]).tolist(),
                    np.concatenate([self.t[n] + o for n, o in zip(ns, np.r_[0, np.cumsum([len(self.v[n]) for n in ns])[:-1]])]).tolist())
                    for s, ns in {"femur": ["right femur"], "tibia": ["right tibia", "right fibula"], "pelvis": BONES["pelvis"]}.items()}

    # ---- joints -------------------------------------------------------------
    def _joints(self):
        f = self.v["right femur"]
        # hip: sphere fit to the head, grown from its most medial point
        top = f[f[:, 2] > f[:, 2].max() - .09]
        c = top[top[:, 0].argmax()] - [.022, 0, 0]
        r = .024
        for _ in range(60):
            d = np.linalg.norm(top - c, axis=1)
            m = top[(abs(d - r) < .0025) & (top[:, 0] > c[0] - .008)]
            q = np.linalg.lstsq(np.c_[2 * m, np.ones(len(m))], (m ** 2).sum(1), rcond=None)[0]
            c, r = q[:3], np.sqrt(q[3] + q[:3] @ q[:3])
        self.hip, self.r_head = c, r
        # knee: circles through the posterior and distal condyles, medial and lateral
        lo = f[f[:, 2] < f[:, 2].min() + .05]
        xm = np.median(lo[:, 0])
        cs = []
        for side in (lo[lo[:, 0] < xm - .012], lo[lo[:, 0] > xm + .012]):
            # outline of each condyle: outermost points by angle, posterior half
            yz = side[:, 1:]
            cc, rr = np.array([yz[:, 0].max() - .021, side[:, 2].min() + .021]), .021
            for _ in range(40):
                d = yz - cc
                ang = np.arctan2(d[:, 1], d[:, 0])          # 0 = back, -90 = down
                b = np.digitize(ang, np.radians(np.arange(-90, 61, 10)))
                rad = np.linalg.norm(d, axis=1)
                pts = np.array([side[b == k][rad[b == k].argmax()] for k in range(1, 16) if (b == k).any()])
                cc, rr = circle_yz(pts)
            cs.append([side[:, 0].mean(), *cc, rr])
        cs = np.array(cs)
        self.cond = cs
        self.knee, self.r_cond = cs[:, :3].mean(0), cs[:, 3].mean()
        # ankle: midway between the malleolar tips (the talar dome is too shallow to fit safely)
        fi, ti = self.v["right fibula"], self.v["right tibia"]
        self.ankle = (fi[fi[:, 2] < fi[:, 2].min() + .008].mean(0) + ti[ti[:, 2] < ti[:, 2].min() + .006].mean(0)) / 2
        m1, m5 = [self.v[f"right {k} metatarsal bone"] for k in ("first", "fifth")]
        self.mtp = (m1[m1[:, 1] < m1[:, 1].min() + .012].mean(0) + m5[m5[:, 1] < m5[:, 1].min() + .012].mean(0)) / 2
        self.tuber = self.v["right rectus femoris"][self.v["right rectus femoris"][:, 2] < .352].mean(0)
        pt = pitch(self.knee - self.hip)
        ps = pitch(self.ankle - self.knee)
        pf = pitch(self.mtp - self.ankle)
        self.rest_q = dict(pelvis=0., thigh=pt, knee=pt - ps, ankle=np.pi - (pf - ps), mtp=0.)
        self.pat_c = self.v["right patella"].mean(0)
        pv = self.v["right patella"]
        self.pat_apex = pv[pv[:, 2] < pv[:, 2].min() + .004].mean(0)
        self._patella_table()

    def _patella_table(self):
        """Patella tilts by 0.7 of knee flexion and rides on the femur; the angle at which it sits
        is solved so the patellar ligament keeps its length."""
        fem = BVHTree.FromPolygons(self.v["right femur"].tolist(), self.t["right femur"].tolist())
        P, L0 = self.v["right patella"], np.linalg.norm(self.pat_apex - self.tuber)
        k0, r0 = self.rest_q["knee"], np.linalg.norm((self.pat_c - self.knee)[1:])
        P = P[::3]

        def gap(X):
            g = 1.
            for x in X:
                co, no, _, d = fem.find_nearest(x.tolist())
                g = min(g, -d if (x - np.array(co)) @ np.array(no) < 0 else d)
            return g
        gap0 = max(gap(P), .001)
        rows, a0 = [], 0.
        for kf in np.radians(np.arange(-5, 151, 5)):
            tub = (self.tuber - self.knee) @ rx(kf - k0).T + self.knee
            b = .7 * (kf - k0)

            def centre(a, d):
                u = rx(a) @ ((self.pat_c - self.knee) * [0, 1, 1]) / r0
                return self.knee + [self.pat_c[0] - self.knee[0], 0, 0] + (r0 + d) * u

            def depth(a):
                lo, hi = -.016, .012
                for _ in range(9):
                    d = (lo + hi) / 2
                    lo, hi = (d, hi) if gap((P - self.pat_c) @ rx(b).T + centre(a, d)) < gap0 else (lo, d)
                return d
            d = rows[-1][2] if rows else 0.
            for _ in range(4):
                err = lambda a: np.linalg.norm((self.pat_apex - self.pat_c) @ rx(b).T + centre(a, d) - tub) - L0
                g = a0 + np.radians(np.arange(-15, 25, 1.))
                e = np.array([err(x) for x in g])
                c = np.where((e[:-1] < 0) != (e[1:] < 0))[0]
                if len(c):
                    c = c[abs(g[c] - a0).argmin()]
                    a = brentq(err, g[c], g[c + 1])
                else:
                    a = g[abs(e).argmin()]
                d = .5 * d + .5 * depth(a)
            a0 = a
            rows.append([kf, a, d, err(a), b])
        r = np.array(rows)
        r[:, 1], r[:, 2] = smooth(r[:, 1], 2), smooth(r[:, 2], 2)
        self.pat = r

    def frames(self, q):
        """Per segment (R [F,3,3], t [F,3]) for x -> R x + t; hip centre stays at its rest place."""
        r = self.rest_q
        a = {"pelvis": q["pelvis"] - r["pelvis"], "femur": q["thigh"] - r["thigh"]}
        a["tibia"] = a["femur"] - (q["knee"] - r["knee"])
        a["foot"] = a["tibia"] - (q["ankle"] - r["ankle"])   # bigger angle = plantarflexed = toes down
        a["toes"] = a["foot"] + q["mtp"]
        F = {}

        def about(ang, c0, c1):
            R = rx(-ang)
            return R, c1 - np.einsum("fij,j->fi", R, c0)
        ap = lambda s, x: np.einsum("fij,j->fi", F[s][0], x) + F[s][1]
        hip = np.repeat(self.hip[None], len(q["knee"]), 0)
        F["pelvis"] = about(a["pelvis"], self.hip, hip)
        F["femur"] = about(a["femur"], self.hip, hip)
        F["tibia"] = about(a["tibia"], self.knee, ap("femur", self.knee))
        F["foot"] = about(a["foot"], self.ankle, ap("tibia", self.ankle))
        F["toes"] = about(a["toes"], self.mtp, ap("foot", self.mtp))
        pa, off, tilt = [np.interp(q["knee"], self.pat[:, 0], self.pat[:, j]) for j in (1, 2, 4)]
        u = np.einsum("fij,j->fi", rx(pa), (self.pat_c - self.knee) * [0, 1, 1])
        r0 = np.linalg.norm((self.pat_c - self.knee)[1:])
        cen = self.knee + [self.pat_c[0] - self.knee[0], 0, 0] + u * (1 + off / r0)[:, None]
        Rf = F["femur"][0]
        R = Rf @ rx(tilt)
        t = np.einsum("fij,fj->fi", Rf, cen - np.einsum("fij,j->fi", rx(tilt), self.pat_c)) + F["femur"][1]
        F["patella"] = (R, t)
        F["knee_c"], F["ankle_c"], F["hip_c"] = ap("femur", self.knee), ap("tibia", self.ankle), hip
        F["ang"] = a
        F["slack"] = .012 * ss((q["knee"] - 1.05) / 1.2)       # the line lifts off a little in deep flexion
        # "behind" direction of each joint, midway between its two segments
        for c, (s0, s1) in {"hip_c": ("pelvis", "femur"), "knee_c": ("femur", "tibia"), "ankle_c": ("tibia", "tibia")}.items():
            m = -(a[s0] + a[s1]) / 2
            F["b" + c] = np.stack([np.cos(m), np.sin(m)], -1)     # rest +Y turned with the bones
        return F

    # ---- muscles --------------------------------------------------------------
    def _bind(self, k):
        n = SHORT[k]
        v, t = self.v[n], self.t[n]
        p = centreline(v, t)
        # stretch ends out to the real tips
        for e, i in ((0, 1), (-1, -2)):
            d = p[e] - p[i]
            d /= np.linalg.norm(d)
            p[e] = p[e] + d * max(((v - p[e]) @ d)[np.linalg.norm(v - p[e], axis=1) < .03].max(initial=0) - .002, 0)
        if k in ("MG", "LG", "SOL"):
            a = centreline(self.v[ACH], self.t[ACH])
            if k == "SOL":
                self.ach_line = a
            a = a[a[:, 2] < p[-1, 2] - (.03 if k != "SOL" else .02)]
            p = np.concatenate([p, a])
            p = smooth(resample(p, 90), 70 if k != "SOL" else 12)
        p = resample(p)
        a = arclen(p)
        s = project(v, p)
        c = np.stack([np.interp(s, a, p[:, j]) for j in range(3)], 1)
        # slice area along the line -> how much of each slice is belly
        g = np.linspace(0, a[-1], N)
        d = np.linalg.norm(v - c, axis=1)
        h = .007
        w = np.exp(-.5 * ((g[:, None] - s) / h) ** 2)
        area = (w @ d ** 2) / (w.sum(1) + 1e-3)
        area[w.sum(1) < 1] = 0
        soft = ss((np.sqrt(area / area.max()) - .3) / .35)
        if k in ("MG", "LG", "SOL"):
            soft[p[:, 2] < v[:, 2].min() + .025] = 0
        soft = smooth(soft, 14 if k in ("MG", "LG") else 3)
        T = tangents(p)
        m = dict(name=n, p=p, a=a, s=s, soft=soft, T=T, off=v - c, vol=volume(v, t))
        # node -> bone attachment
        o, i = ENDS[k]
        fix = np.array([""] * N, dtype=object)
        fix[0], fix[-1] = o, i
        if k in ("RF", "VL"):
            z = self.v["right patella"][:, 2]
            fix[(p[:, 2] < z.max() - .004) & (p[:, 2] > z.min() + .006)] = "patella"
        if k == "TA":                                    # held down by the retinaculum
            fix[p[:, 2] > self.ankle[2] + .035] = "tibia"
        if k == "VL":
            fix[p[:, 2] > .70] = "femur"
        if k == "SOL":
            fix[p[:, 2] > .33] = "tibia"
        if k in ("MG", "LG"):                            # below the belly the line IS the Achilles, stuck to the soleus
            fix[p[:, 2] < v[:, 2].min() + .012] = "ach"
        m["fix"] = fix
        def side(c, sg):
            """Distance of the rest line from the joint, on its own side."""
            d = sg * (p - c)[:, 1]
            near = abs(p[:, 2] - c[2]) < .015
            return d[near].min()
        ob = []
        if o == "pelvis" and (abs(p[:, 2] - self.hip[2]) < .015).any():
            sg = -1 if k == "RF" else 1
            ob.append(("hip_c", sg, min(side(self.hip, sg), self.r_head + .012), 1.))
        if k in CAP:
            ob.append(("knee_c", 1, max(min(side(self.knee, 1), self.r_cond + .008), .005), CAP[k]))
        if k in ("MG", "LG"):
            ob.append(("knee_c", 1, max(min(side(self.knee, 1), self.r_cond + .010), .005), 1.))
        if k == "TA":
            ob.append(("ankle_c", -1, np.linalg.norm((p - self.ankle)[:, 1:], axis=1).min() * .97, 1.))
        if k in ("RF", "VL"):
            ob.append(("knee_c", -1, np.linalg.norm((self.pat_c - self.knee)[1:]) * .8, 1.))
        m["ob"] = ob
        self.v_arc = None
        return m

    def _string(self, k, F):
        m, nF = self.m[k], len(F["knee_c"])
        p, fix = m["p"], m["fix"]
        pos = {s: np.einsum("fij,nj->fni", F[s][0], p) + F[s][1][:, None] for s in ("pelvis", "femur", "tibia", "patella", "foot")}
        order = {"RF": ("pelvis", "femur", "tibia"), "VL": ("femur", "tibia"), "SOL": ("tibia", "foot"), "TA": ("tibia", "foot"),
                 "MG": ("femur", "tibia", "foot"), "LG": ("femur", "tibia", "foot")}.get(k, ("pelvis", "femur", "tibia"))
        w = {s: np.zeros(N) for s in order}
        zc = {"pelvis": self.hip[2], "femur": self.knee[2], "tibia": self.ankle[2]}
        left = np.ones(N)
        for s in order[:-1]:
            x = ss((p[:, 2] - zc[s]) / .06 + .5)
            w[s] = left * x
            left = left * (1 - x)
        w[order[-1]] = left
        q = sum(w[s][None, :, None] * pos[s] for s in order)
        f = fix != ""
        if (fix == "ach").any():
            if "sol" not in F:
                F["sol"] = self.paths("SOL", F)
            i, S = fix == "ach", self.m["SOL"]
            sr = np.clip(S["a"][-1] - (m["a"][-1] - m["a"][i]), 0, S["a"][-1])     # same distance from the heel
            off = p[i] - _at(sr, S["a"], S["p"])
            pos["ach"] = np.zeros_like(q)
            for fr in range(nF):
                pos["ach"][fr, i] = self._on_soleus(F["sol"][fr], sr, off)
        for s in set(fix[f]):
            i = fix == s
            q[:, i] = pos[s][:, i]
        tar = q.copy()
        step = 16
        while step >= 1:
            idx = np.unique(np.r_[np.arange(0, N, step), np.where(f)[0]])
            x = q[:, idx]
            g = idx.astype(float)
            wl = ((g[2:] - g[1:-1]) / (g[2:] - g[:-2]))[None, :, None]
            ff = f[idx]
            for _ in range(220):
                x[:, 1:-1] = .15 * x[:, 1:-1] + .85 * (wl * x[:, :-2] + (1 - wl) * x[:, 2:])
                x[:, ff] = tar[:, idx[ff]]
                for c, sg, r, cap in m["ob"]:
                    d = (x - F[c][:, None])[..., 1:]
                    b = sg * F["b" + c][:, None]
                    al = (d * b).sum(-1)
                    pe = np.abs(d[..., 0] * b[..., 1] - d[..., 1] * b[..., 0])
                    need = np.sqrt(np.maximum(r * r - pe * pe, 0))
                    mv = np.where(pe < r, np.maximum(need - al, 0), 0)
                    if cap < 1:                             # held in by fascia: no free bowstringing
                        mv = mv - np.where(pe < .012, np.maximum(al - cap - F["slack"][:, None], 0), 0)
                    x[..., 1:] += np.where(ff, 0, mv)[..., None] * b
            for j in range(3):
                for fr in range(nF):
                    q[fr, :, j] = np.interp(np.arange(N), g, x[fr, :, j])
            step //= 2
        return q

    def paths(self, k, F):
        """Line of action per frame [F,N,3], bow included."""
        m = self.m[k]
        q = self._string(k, F)
        for _ in range(2):
            th = pitch(tangents(q)) - pitch(m["T"])
            th = (th + np.pi) % (2 * np.pi) - np.pi
            out = q + np.einsum("fnij,nj->fni", rx(-th), m["bow"])
        f = m["fix"] == ""
        x = out.copy()
        for _ in range(2):
            x[:, 1:-1] = np.where(f[None, 1:-1, None], .25 * x[:, :-2] + .5 * x[:, 1:-1] + .25 * x[:, 2:], x[:, 1:-1])
        return x

    def lengths(self, q):
        """Muscle-tendon length per frame in metres, {muscle: [F]}."""
        F = self.frames(q)
        L = {k: arclen(self.paths(k, F))[:, -1] for k in self.m}
        pts = self.glute_pts(q)
        L["GMAX"] = np.linalg.norm(np.diff(pts, axis=2), axis=-1).sum(-1).mean(1)
        return L

    def _map(self, k, P):
        """New arc position of each node after the belly has taken the length change."""
        m = self.m[k]
        A = arclen(P)
        a, so = m["a"], m["soft"] ** 2
        W = np.r_[0, np.cumsum(.5 * (so[1:] + so[:-1]) * np.diff(a))]
        dL = A[-1] - a[-1]
        na = a + dL * W / W[-1]
        lam = 1 + dL * so / W[-1]
        return A, na, np.maximum(lam, .25)

    def _skin(self, k, P):
        """Function g -> vertices, for one frame."""
        m = self.m[k]
        A, na, lam = self._map(k, P)
        c = np.stack([np.interp(na, A, P[:, j]) for j in range(3)], 1)
        T = tangents(c)
        a = m["a"]
        s, off = m["s"], m["off"]
        at = lambda y: np.stack([np.interp(s, a, y[:, j]) for j in range(y.shape[1])], 1)
        C, T1, T0 = at(c), at(T), at(m["T"])
        th = pitch(T1) - pitch(T0)
        R = rx(-((th + np.pi) % (2 * np.pi) - np.pi))
        o = np.einsum("nij,nj->ni", R, off)
        t0 = np.einsum("nij,nj->ni", R, T0)
        ax = np.cross(t0, T1)                             # small leftover sideways tilt
        o = o + np.cross(ax, o)
        lam, so = np.interp(s, a, lam), np.interp(s, a, m["soft"])
        al = np.einsum("ni,ni->n", o, T1)[:, None] * T1
        return lambda g: C + al + (o - al) * (lam ** -.5 * (1 + g * so))[:, None]

    def _bind_tendon(self):
        """The Achilles mesh rides on the soleus line as a stiff strip measured from the heel."""
        m, v = self.m["SOL"], self.v[ACH]
        s = project(v, m["p"])
        c = np.stack([np.interp(s, m["a"], m["p"][:, j]) for j in range(3)], 1)
        self.ten = dict(s=s, off=v - c)

    def _on_soleus(self, P, sr, off):
        """Points at rest arc sr (offset off) on the soleus line, kept at a fixed distance from the heel."""
        m, A = self.m["SOL"], arclen(P)
        s1 = np.maximum(A[-1] - (m["a"][-1] - sr), 0)
        th = pitch(_at(s1, A, tangents(P))) - pitch(_at(sr, m["a"], m["T"]))
        R = rx(-((th + np.pi) % (2 * np.pi) - np.pi))
        return _at(s1, A, P) + np.einsum("nij,nj->ni", R, off)

    def _tendon(self, P):
        return self._on_soleus(P, self.ten["s"], self.ten["off"])

    def _bind_glute(self):
        n = SHORT["GMAX"]
        v, t = self.v[n], self.t[n]
        e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
        A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(v),) * 2).tocsr()
        A = ((A + A.T) > 0).astype(float)
        L = sp.diags(np.asarray(A.sum(1)).ravel()) - A
        pel = cKDTree(np.concatenate([self.v[x] for x in BONES["pelvis"]])).query(v)[0]
        fem = cKDTree(self.v["right femur"]).query(v)[0]
        d = np.array([-.55, -.1, -.83])                    # fibre direction: down and out
        x = v @ d / np.linalg.norm(d)
        x = (x - x.min()) / np.ptp(x)
        o = (pel < .012) & (x < .5)
        i = (x > .88) | ((fem < .008) & (x > .6) & (v[:, 2] < self.hip[2] - .04))
        fixd = o | i
        u = np.where(i, 1., 0.)
        fr = ~fixd
        u[fr] = spl.spsolve((L[fr][:, fr] + 1e-9 * sp.eye(fr.sum())).tocsc(), -L[fr][:, fixd] @ u[fixd])
        self.g = dict(u=u, w=ss(u), A=A, deg=np.asarray(A.sum(1)).ravel(), vol=volume(v, t), n=(int(o.sum()), int(i.sum())))
        # three fibre lines: upper, middle, lower
        cr = np.cross(d, [1, 0, 0])
        y = v @ (cr / np.linalg.norm(cr)) * -np.sign(cr[2]) if False else v[:, 2] + .66 * v[:, 0]
        lines = []
        for q0, q1 in ((.66, 1), (.33, .66), (0, .33)):
            pts, us = [], []
            for a, b in zip(np.linspace(0, 1, 9)[:-1], np.linspace(0, 1, 9)[1:]):
                j = np.where((u >= a) & (u <= b))[0]
                if len(j) < 9:
                    continue
                yy = y[j]
                j = j[(yy >= np.quantile(yy, q0)) & (yy <= np.quantile(yy, q1))]
                pts.append(v[j].mean(0)); us.append(u[j].mean())
            lines.append((np.array(pts), np.array(us)))
        k = min(len(a) for a, _ in lines)
        self.g["pts"] = np.stack([a[np.linspace(0, len(a) - 1, k).round().astype(int)] for a, _ in lines])
        self.g["pu"] = np.stack([b[np.linspace(0, len(b) - 1, k).round().astype(int)] for _, b in lines])

    def _sweep(self, X, w, pel, fem):
        R = rx(-(pel * (1 - w) + fem * w))
        return np.einsum("...ij,...j->...i", R, X - self.hip) + self.hip

    def _turn(self, w, F, f):
        return rx(-(F["ang"]["pelvis"][f] * (1 - w) + F["ang"]["femur"][f] * w))

    def glute_pts(self, q):
        r = self.rest_q
        return np.stack([self._sweep(self.g["pts"], ss(self.g["pu"]), a, b)
                         for a, b in zip(q["pelvis"] - r["pelvis"], q["thigh"] - r["thigh"])])

    def _normals(self, v, t):
        f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        n = np.zeros_like(v)
        for j in range(3):
            np.add.at(n, t[:, j], f)
        return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)

    def solve(self, q, collide=True, only=None):
        """List of {part: vertices}, one dict per frame; volumes in self.report."""
        F = self.frames(q)
        P = {k: self.paths(k, F) for k in self.m}
        out, self.report = [], []
        for f in range(len(q["knee"])):
            tr = lambda s, x: x @ F[s][0][f].T + F[s][1][f]
            fr = {n: tr(s, self.v[n]) for n, s in self.seg.items()}
            rep = {}
            for k, m in self.m.items():
                n, t = m["name"], self.t[m["name"]]
                skin = self._skin(k, P[k][f])
                o, i = ENDS[k]
                d1 = m["a"][-1] - m["s"]
                h0, h1 = ss(1 - m["s"] / .02)[:, None], ss(1 - d1 / .02)[:, None]
                e0, e1 = tr(o, self.v[n]), tr(i, self.v[n])

                def build(g):
                    x = skin(g)
                    return x + h0 * (e0 - x) + h1 * (e1 - x)
                fix = 0
                for it in range(3 if collide else 1):
                    lo, hi = -.45, .45
                    for _ in range(16):
                        g = (lo + hi) / 2
                        lo, hi = (g, hi) if volume(build(g) + fix, t) < m["vol"] else (lo, g)
                    x = build(g) + fix
                    if collide and it < 2:
                        fix = fix + self._push(k, x, F, f)
                x = build(g) + fix
                fr[n] = x
                rep[k] = (volume(x, t) / m["vol"], g)
            fr[ACH] = self._tendon(P["SOL"][f])
            fr[SHORT["GMAX"]], rep["GMAX"] = self._glute(F, f)
            out.append(fr)
            self.report.append(rep)
        return out

    def _glute(self, F, f):
        n = SHORT["GMAX"]
        v, t, g = self.v[n], self.t[n], self.g
        x = self._sweep(v, g["w"], F["ang"]["pelvis"][f], F["ang"]["femur"][f])
        x = x + self._push("GMAX", x, F, f)
        nn = self._normals(x, t)
        A = self._adj(n)
        for _ in range(12):                               # smooth direction, so thickening does not roughen the sheet
            nn = .5 * nn + .5 * (A @ nn)
        lap = .3 * (A @ v - v)                            # keep a third of the grooves: compressed sheets otherwise look rough
        for _ in range(14):                               # relax folds towards the rest surface detail
            y = x + .5 * ((A @ x - x) - np.einsum("nij,nj->ni", self._turn(g["w"], F, f), lap))
            x = np.where((np.minimum(g["u"], 1 - g["u"]) > .01)[:, None], y, x)
        area = np.linalg.norm(np.cross(x[t[:, 1]] - x[t[:, 0]], x[t[:, 2]] - x[t[:, 0]]), axis=1).sum() / 2 * 1e4
        for _ in range(5):
            x = x + nn * ((g["vol"] - volume(x, t)) / area / 100) * (.25 + 1.5 * (4 * g["u"] * (1 - g["u"])))[:, None]
        return x, (volume(x, t) / g["vol"], 0)

    def _push(self, k, x, F, f):
        """Displacement that lifts vertices out of the bones, spread to the neighbours."""
        n = SHORT[k]
        d = np.zeros_like(x)
        for s in {"GMAX": ("pelvis", "femur"), "RF": ("femur", "pelvis"), "VL": ("femur",), "SOL": ("tibia",), "TA": ("tibia",),
                  "MG": ("femur", "tibia"), "LG": ("femur", "tibia")}.get(k, ("femur", "tibia")):
            R, t0 = F[s][0][f], F[s][1][f]
            y = (x + d - t0) @ R
            r = self.v[n]
            dd = np.zeros_like(y)
            B = self.bvh[s]
            for i, p in enumerate(y.tolist()):
                co, no, _, dist = B.find_nearest(p, .03)
                if co is not None and (p[0] - co[0]) * no[0] + (p[1] - co[1]) * no[1] + (p[2] - co[2]) * no[2] < 0:
                    dd[i] = [co[0] - p[0] + no[0] * 5e-4, co[1] - p[1] + no[1] * 5e-4, co[2] - p[2] + no[2] * 5e-4]
            d = d + dd @ R.T
        if not d.any():
            return d
        A = self._adj(n)
        for _ in range(6):
            sm = A @ d
            d = np.where((np.linalg.norm(sm, axis=1) > np.linalg.norm(d, axis=1))[:, None], sm, d)
        return d

    def _adj(self, n):
        self.__dict__.setdefault("adj", {})
        if n not in self.adj:
            t, N_ = self.t[n], len(self.v[n])
            e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
            A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (N_, N_)).tocsr()
            A = ((A + A.T) > 0).astype(float)
            self.adj[n] = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
        return self.adj[n]
