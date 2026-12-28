"""Elbow flexion with volume-preserving muscles.

    rig = Elbow(parts)          # parts from atlas.load("arm", "shoulder", side="r")
    rig.pose(90)                # degrees of true flexion; rewrites mesh coordinates in place
    rig.bake(range(15, 136, 15))# or store the range as shape keys, for animating in one file

Method, per muscle ("path deform"):
 1. The rest centreline is a chain of points. Its part above the joint stays with
    the humerus, its part below turns with the forearm, and a Hermite curve
    bridges the gap, pushed out of the condyles. That curve is the new line of action.
 2. Tendon is stiff, so all of the length change goes to the red belly. Each
    vertex keeps its offset from the line, and is slid to its new arc length.
 3. Offsets are scaled by stretch^-0.5, which conserves volume locally; one
    scalar per muscle is then solved so that the closed mesh volume is exact.
"""
import sys
import bpy
import numpy as np
import atlas
from scipy.spatial import cKDTree

LONG, SHORT = "Long head of biceps brachii", "Short head of biceps brachii"
# start and end of the bridge as fractions of the line of action; mode
SPAN = {
    "Long head of biceps brachii": (0.55, 1.0), "Short head of biceps brachii": (0.40, 1.0),
    "Brachialis muscle": (0.35, 1.0), "Brachioradialis muscle": (0.08, 0.75),
    "Extensor carpi radialis longus": (0.05, 0.42),
    "Long head of triceps brachii": (0.72, 1.0), "Lateral head of triceps brachii": (0.72, 1.0),
    "Medial head of triceps brachii": (0.70, 1.0),
}
FROM_EPICONDYLE = ["Extensor carpi radialis brevis", "Extensor digitorum", "Extensor digiti minimi",
                   "Humeral head of extensor carpi ulnaris", "Superficial head of pronator teres",
                   "Flexor carpi radialis", "Palmaris longus muscle", "Humeral head of flexor carpi ulnaris",
                   "Humero-ulnar head of flexor digitorum superficialis"]
SPAN.update({n: (0.0, 0.35) for n in FROM_EPICONDYLE})
BOWSTRING = ("Brachioradialis muscle", "Extensor carpi radialis longus")
RIGID = ["Radius", "Ulna", "Interosseous membrane of forearm", "Supinator", "Deep head of pronator teres",
         "Ulnar head of flexor carpi ulnaris", "Radial head of flexor digitorum superficialis",
         "Flexor digitorum profundus", "Ulnar head of extensor carpi ulnaris", "Anconeus muscle"]


def rot(axis, a):
    K = np.array([[0, -axis[2], axis[1]], [axis[2], 0, -axis[0]], [-axis[1], axis[0], 0]])
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K


def tangents(p):
    t = np.gradient(p, axis=0)
    return t / np.linalg.norm(t, axis=1)[:, None]


def frames(p, u0):
    T = tangents(p)
    U = np.zeros_like(p)
    u = u0
    for k in range(len(p)):
        u = u - T[k] * (u @ T[k])
        u = u / np.linalg.norm(u)
        U[k] = u
    return T, U, np.cross(T, U)


def arclen(p):
    return np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]


class Elbow:
    def __init__(self, parts):
        self.parts = parts
        hum = parts["Humerus"].data
        v = atlas.coords(hum)
        car = np.empty(len(v), np.float32)
        hum.attributes["tendon"].data.foreach_get("value", car)
        low = v[(car > 0.5) & (v[:, 2] < v[:, 2].min() + 0.045)]
        # circle fits on sagittal slices of the joint cartilage; their centres lie on the hinge axis
        cs, rs = [], []
        edges = np.linspace(*np.quantile(low[:, 0], [0.08, 0.98]), 6)
        for x0, x1 in zip(edges[:-1], edges[1:]):
            m = low[(low[:, 0] >= x0) & (low[:, 0] <= x1)]
            q = np.linalg.lstsq(np.c_[2 * m[:, 1:], np.ones(len(m))], (m[:, 1:] ** 2).sum(1), rcond=None)[0]
            cs.append([m[:, 0].mean(), q[0], q[1]])
            rs.append(np.sqrt(q[2] + q[0] ** 2 + q[1] ** 2))
        cs = np.array(cs)
        self.c = cs.mean(0)
        ax = np.linalg.svd(cs - self.c)[2][0]
        self.axis, self.radius = ax, float(np.mean(rs))
        if (rot(ax, 0.5) @ np.array([0, 0, -1.0]))[1] > 0:
            self.axis = -ax
        # rest flexion: angle between the shafts in the flexion plane
        f = lambda w: w - self.axis * (w @ self.axis)
        head = v[v[:, 2] > v[:, 2].max() - 0.03].mean(0)
        a = f(self.c - head)
        u = atlas.coords(parts["Radius"].data)
        b = f(u[u[:, 2] < u[:, 2].min() + 0.02].mean(0) - self.c)
        self.rest_deg = float(np.degrees(np.arctan2(np.cross(a, b) @ self.axis, a @ b)))
        self.rest, self.info = {}, {}
        for n, o in parts.items():
            me = o.data
            v = atlas.coords(me)
            if n in SPAN:
                self.rest[n] = self._bind(n, me, v)
            elif n in RIGID or any(k in n for k in ("finger", "metacarpal", " bone")):
                self.rest[n] = {"v": v, "rigid": True}

    def _bind(self, n, me, v):
        p, T, idx, arc, s = atlas.centreline(v)
        T, U, W = frames(p, np.cross(T[0], [0, 1.0, 0.1]))
        d = v - p[idx]
        ten = np.empty(len(v), np.float32)
        me.attributes["tendon"].data.foreach_get("value", ten)
        a = arclen(p)
        # tendon share of the cross-section along the line, i.e. how stiff each slice is
        w = np.exp(-0.5 * ((a[:, None] - a[idx]) / 0.006) ** 2) + 1e-9
        soft = np.clip(1 - (w @ ten) / w.sum(1), 0, 1)
        me.calc_loop_triangles()
        tris = np.empty(len(me.loop_triangles) * 3, np.int32)
        me.loop_triangles.foreach_get("vertices", tris)
        tris = tris.reshape(-1, 3)
        return dict(v=v, p=p, a=a, arc=arc, soft=soft, over=arc - a[idx], idx=idx, u0=U[0], tris=tris,
                    x=np.einsum("ij,ij->i", d, U[idx]), y=np.einsum("ij,ij->i", d, W[idx]),
                    vol=atlas.volume_cm3(v, tris))

    def _move(self, n, R):
        """Rigid motion (R, t) of a muscle's lower end: x -> R x + t."""
        t = self.c - R @ self.c
        if n != SHORT:
            return R, t
        # in the atlas the short head stops above the elbow, on the long head's tendon: follow it
        src = self.rest[LONG]["v"]
        i = cKDTree(src).query(self.rest[n]["p"][-1], k=60)[1]
        X, Y = src[i], self.deform(LONG, R)[i]
        U, _, V = np.linalg.svd((X - X.mean(0)).T @ (Y - Y.mean(0)))
        Q = V.T @ np.diag([1, 1, np.sign(np.linalg.det(V.T @ U.T))]) @ U.T
        return Q, Y.mean(0) - Q @ X.mean(0)

    def path(self, n, R):
        r = self.rest[n]
        p, N = r["p"], len(r["p"])
        ia, ib = [int(round(f * (N - 1))) for f in SPAN[n]]
        R, t = self._move(n, R)
        q = p @ R.T + t
        T = tangents(p)
        ta, tb = T[ia], R @ T[ib]
        if ia == 0:
            ta = ta + tb                                     # free to swing at the epicondyle
            ta = ta / np.linalg.norm(ta)
        th = np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1))
        if n in (LONG, SHORT):
            # a loaded biceps tendon runs straight to the radius instead of hugging the joint
            w, ch = np.sin(th / 2) ** 0.7, q[ib] - p[ia]
            ch = ch / np.linalg.norm(ch)
            ta, tb = (1 - 0.6 * w) * ta + 0.6 * w * ch, (1 - w) * tb + w * ch
            ta, tb = ta / np.linalg.norm(ta), tb / np.linalg.norm(tb)
        if n in BOWSTRING:
            w, ch = np.sin(th / 2), q[ib] - p[ia]
            ta = (1 - w) * ta + w * ch / np.linalg.norm(ch)
            ta = ta / np.linalg.norm(ta)
        t = np.linspace(0, 1, 120)[:, None]
        rest_mid = p[ia:ib + 1]

        def hermite(a, b, ta, tb):
            m = np.linalg.norm(b - a)
            return ((2 * t**3 - 3 * t**2 + 1) * a + (t**3 - 2 * t**2 + t) * m * ta
                    + (-2 * t**3 + 3 * t**2) * b + (t**3 - t**2) * m * tb)
        mid = hermite(p[ia], q[ib], ta, tb)
        # keep the true rest shape at 0 degrees: add back the rest residual
        base = hermite(p[ia], p[ib], T[ia] if ia else 2 * T[0] / np.linalg.norm(2 * T[0]), T[ib])
        ra = arclen(rest_mid); ra /= ra[-1]
        res = np.stack([np.interp(t[:, 0], ra, rest_mid[:, k]) for k in range(3)], 1) - base
        mid = mid + res * np.cos(th / 2) ** 4
        # push out of the condyles: never closer to the axis than at rest
        lim = min(np.linalg.norm((x := rest_mid - self.c) - np.outer(x @ self.axis, self.axis), axis=1).min(),
                  self.radius + 0.008)
        for _ in range(30):
            x = mid - self.c
            x = x - np.outer(x @ self.axis, self.axis)
            l = np.linalg.norm(x, axis=1)
            push = np.maximum(lim - l, 0)
            push[[0, -1]] = 0
            mid = mid + x / l[:, None] * push[:, None]
            mid[1:-1] = 0.25 * mid[:-2] + 0.5 * mid[1:-1] + 0.25 * mid[2:]
        return np.concatenate([p[:ia], mid, q[ib + 1:]])

    def deform(self, n, R, radial=True):
        r = self.rest[n]
        P = self.path(n, R)
        A = arclen(P)
        a = r["a"]
        dL = A[-1] - a[-1]
        # distribute the length change over the soft slices only
        ds = np.gradient(a)
        w = r["soft"] ** 2 * ds
        lam = 1 + dL * r["soft"] ** 2 / w.sum()
        na = np.r_[0, np.cumsum(0.5 * (lam[1:] + lam[:-1]) * np.diff(a))]
        na *= A[-1] / na[-1]
        c = np.stack([np.interp(na, A, P[:, k]) for k in range(3)], 1)
        k = np.ones(5) / 5
        c[2:-2] = np.stack([np.convolve(c[:, j], k, "valid") for j in range(3)], 1)
        T, U, W = frames(c, r["u0"])
        i = r["idx"]

        # attachments stay glued to their bones over the first and last centimetres
        Q, t = self._move(n, R)
        h0, h1 = [np.clip(1 - d / 0.022, 0, 1)[:, None] for d in (r["arc"] - r["arc"].min(), r["arc"].max() - r["arc"])]
        h0, h1 = [h * h * (3 - 2 * h) for h in (h0, h1)]
        end = r["v"] @ Q.T + t

        def build(g):
            free = skin(g)
            return free + h0 * (r["v"] - free) + h1 * (end - free)

        def skin(g):
            sc = (np.maximum(lam, 0.2) ** -0.5 * (1 + g * r["soft"]))[i][:, None] if radial else 1.0
            return c[i] + sc * (r["x"][:, None] * U[i] + r["y"][:, None] * W[i]) + r["over"][:, None] * T[i]
        g = 0.0
        if radial:
            lo, hi = -0.4, 0.4
            for _ in range(22):
                g = (lo + hi) / 2
                if atlas.volume_cm3(build(g), r["tris"]) < r["vol"]:
                    lo = g
                else:
                    hi = g
        v = build(g)
        belly = r["soft"] > 0.5
        self.info[n] = dict(length_cm=A[-1] * 100, belly_cm=float(np.ptp(na[belly])) * 100,
                            vol_cm3=atlas.volume_cm3(v, r["tris"]), vol0=r["vol"], fix=g)
        return v

    def pose(self, flexion_deg):
        R = rot(self.axis, np.radians(flexion_deg - self.rest_deg))
        for n, r in self.rest.items():
            v = (r["v"] - self.c) @ R.T + self.c if r.get("rigid") else self.deform(n, R)
            me = self.parts[n].data
            me.vertices.foreach_set("co", v.astype(np.float32).ravel())
            me.update()
        return self.info

    def bake(self, angles):
        """One shape key per angle on every moving part; animate values linearly between neighbours."""
        keys = {}
        for a in angles:
            R = rot(self.axis, np.radians(a - self.rest_deg))
            for n, r in self.rest.items():
                o = self.parts[n]
                if not o.data.shape_keys:
                    o.shape_key_add(name="rest", from_mix=False)
                v = (r["v"] - self.c) @ R.T + self.c if r.get("rigid") else self.deform(n, R)
                k = o.shape_key_add(name=f"flex{a:03d}", from_mix=False)
                k.data.foreach_set("co", v.astype(np.float32).ravel())
                keys.setdefault(a, []).append(k)
        return keys


if __name__ == "__main__":
    import json, time
    bpy.ops.wm.read_factory_settings(use_empty=True)
    P = atlas.load("arm", side="r", subdiv=0)
    e = Elbow(P)
    print("axis", e.axis.round(3), "centre", e.c.round(4), "condyle radius mm", round(e.radius * 1000, 1), "rest flexion", round(e.rest_deg, 1))
    B = "Long head of biceps brachii"
    out, prev = {}, None
    for deg in range(15, 136, 15):
        t = time.time(); info = e.pose(deg); t = time.time() - t
        row = {n: {k: round(x, 2) for k, x in d.items()} for n, d in info.items()}
        out[deg] = row
        ma = "" if prev is None else {n[:14]: round(-(info[n]["length_cm"] - prev[n]) / np.radians(15), 1) for n in ("Long head of biceps brachii", "Brachialis muscle", "Brachioradialis muscle", "Lateral head of triceps brachii")}
        prev = {n: d["length_cm"] for n, d in info.items()}
        print(deg, f"{t:.2f}s", {n[:14]: (round(d["belly_cm"], 1), round(d["vol_cm3"] / d["vol0"], 4), round(d["fix"], 3)) for n, d in info.items() if n in list(SPAN)[:8]}, "moment arms cm", ma)
    # what the simpler methods do to the biceps volume at 130 degrees
    r = e.rest[B]; R = rot(e.axis, np.radians(130 - e.rest_deg))
    v = e.deform(B, R, radial=False)
    print("curve deform without radial scaling: volume", round(atlas.volume_cm3(v, r["tris"]) / r["vol"], 3))
    h = (r["v"] - e.c)[:, 2]; w = np.clip(0.5 - h / 0.08, 0, 1); w = (w * w * (3 - 2 * w))[:, None]
    lbs = (1 - w) * r["v"] + w * ((r["v"] - e.c) @ R.T + e.c)
    print("linear blend skinning (armature): volume", round(atlas.volume_cm3(lbs, r["tris"]) / r["vol"], 3))
    json.dump(out, open("/home/user/anat/out/gross/elbow_metrics.json", "w"), indent=1)
