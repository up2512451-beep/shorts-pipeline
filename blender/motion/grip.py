"""Hand and forearm in the channel's wireframe look: wrist curl, fist, and holding a bar.

    export BP3D_DIR=...
    python3 grip.py jobs.json worker n_workers

A job is {"out": path, "wrist": 0..70, "grip": 0..1, "hold": "fist"|"bar", "look": name, "cam": {...}, "size": [w, h], "spp": n, "hide": [...]}.
wrist = degrees of flexion (palm towards the forearm). grip 0 = open hand, 1 = closed ("bar" closes round a 1.1 in bar).
The arm hangs down as in a deadlift: elbow at the top, palm facing -Y. The forearm never moves.
The finger tendons are rebuilt as clean tubes along the source mesh (cord()), because the mesh clean-up is too coarse for them.
look: "none", "flex" (finger flexors: muscle bellies amber, their tendons pale), "palm" (muscles in the palm ice blue), "cords" (tendons only, pale).
A side file <out>.json holds pixel positions: joints, fingertips, the bar's centre, the muscle belly and the tendon paths.

What is modelled: joint angles are ours (a normal closed fist), joint centres come from the bones, the finger flexor bellies
shorten by tendon travel = moment arm x joint angle with moment arms of about 1.0 / 0.8 / 0.5 cm at the three finger joints and 1.5 cm at
the wrist (round textbook-scale values, NOT measured): show it, never quote it as a number.
"""
import json
import os
import sys
import time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, ".."), os.path.join(HERE, "..", "wire")]
import numpy as np
import bpy  # noqa: F401  (must load before mathutils)
import geo
import groups as G
import wire
from wire_stride import pin, normals

FDP = "right flexor digitorum profundus"
FDS = ["humeroulnar head of right flexor digitorum superficialis", "radial head of right flexor digitorum superficialis"]
FPL = "right flexor pollicis longus"
CORDS = [f"cord {i}" for i in range(5)]                 # rebuilt finger tendons: index, middle, ring, little, thumb
FLEX = [FDP, *FDS, FPL, *CORDS]
SURFACE = ["right brachioradialis", "humeral head of right pronator teres", "right flexor carpi radialis", "right palmaris longus",
           "humeral head of right flexor carpi ulnaris", "ulnar head of right flexor carpi ulnaris"]
BACKSIDE = ["right extensor digitorum", "right extensor digiti minimi", "right extensor carpi radialis longus", "right extensor carpi radialis brevis",
            "humeral head of right extensor carpi ulnaris"]
PALM = ["right abductor pollicis brevis", "superficial head of right flexor pollicis brevis", "right opponens pollicis",
        "abductor digiti minimi of right hand", "flexor digiti minimi brevis of right hand", "set of lumbricals of right hand"]
FINGERS = ["index finger", "middle finger", "ring finger", "little finger"]
MC = ["right second metacarpal bone", "right third metacarpal bone", "right fourth metacarpal bone", "right fifth metacarpal bone"]
CARPAL = [f"right {b}" for b in ("scaphoid", "lunate", "triquetral", "pisiform", "trapezium", "trapezoid", "capitate", "hamate")]
AMBER, ICE, CORD = wire.lin(wire.HL["amber"]), wire.lin(wire.HL["ice"]), wire.lin("#E8EEF5")
CTX = wire.lin(wire.CONTEXT)
# bend at knuckle, middle and end joint, measured from a straight finger
OPEN, FIST, BAR = (8, 12, 6), (82, 100, 62), (64, 96, 56)
ARMS = (.010, .008, .005)
BELLY = (.885, .965)                                   # height (m): below this it is all tendon, above it all muscle


def rot(axis, a):
    x, y, z = np.asarray(axis, float) / np.linalg.norm(axis)
    c, s = np.cos(a), np.sin(a)
    K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + s * K + (1 - c) * K @ K


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def ends(v, toward):
    """The two end points of a long bone; the first is the one nearer `toward`."""
    c = v.mean(0)
    ax = np.linalg.eigh(np.cov((v - c).T))[1][:, 2]
    t = (v - c) @ ax
    a, b = v[t < np.quantile(t, .06)].mean(0), v[t > np.quantile(t, .94)].mean(0)
    return (a, b) if np.linalg.norm(a - toward) < np.linalg.norm(b - toward) else (b, a)


class Hand:
    """Joint centres and axes from the bones; pose(wrist, bends, thumb) gives one rigid move per segment."""
    def __init__(self, V):
        cap = V["right capitate"]
        self.wrist = np.array([cap[:, 0].mean(), cap[:, 1].mean(), cap[:, 2].max() - .004])
        self.rays = []
        for f, m in zip(FINGERS, MC):
            b0, b1 = ends(V[m], self.wrist)
            p = [V[f"{k} phalanx of right {f}"] for k in ("proximal", "middle", "distal")]
            e = [ends(p[0], b1)]
            e.append(ends(p[1], e[0][1]))
            e.append(ends(p[2], e[1][1]))
            j = [b0, (b1 + e[0][0]) / 2, (e[0][1] + e[1][0]) / 2, (e[1][1] + e[2][0]) / 2, e[2][1]]
            d = [(j[i + 1] - j[i]) / np.linalg.norm(j[i + 1] - j[i]) for i in range(4)]
            ax = np.cross(d[1], d[2] + d[3])
            ax /= np.linalg.norm(ax)
            ax *= np.sign(ax @ [-1, 0, 0])              # turning about it by + curls towards the palm (-Y)
            mc_ax = ax * .55 + np.array([-1., 0, 0]) * .45
            mc_ax /= np.linalg.norm(mc_ax)
            ang = lambda a, b, n: np.arctan2(np.cross(a, b) @ n, a @ b)
            rest = [ang(d[i], d[i + 1], mc_ax if i == 0 else ax) for i in range(3)]
            self.rays.append(dict(j=np.array(j), ax=[mc_ax, ax, ax], rest=rest, names=[f"{k} phalanx of right {f}" for k in ("proximal", "middle", "distal")]))
        b0, b1 = ends(V["right first metacarpal bone"], V["right trapezium"].mean(0))
        e0 = ends(V["proximal phalanx of right thumb"], b1)
        e1 = ends(V["distal phalanx of right thumb"], e0[1])
        self.thumb = np.array([b0, (b1 + e0[0]) / 2, (e0[1] + e1[0]) / 2, e1[1]])

    def pose(self, wrist, bends, thumb):
        """{segment: (R, t)}; segments: arm, hand, f<ray><0..2>, t0..t2"""
        out = {"arm": (np.eye(3), np.zeros(3))}

        def turn(parent, c, ax, a):
            R, t = parent
            Q = rot(ax, a)
            return R @ Q, R @ (c - Q @ c) + t
        H = out["hand"] = turn(out["arm"], self.wrist, (-1, 0, 0), np.radians(wrist))
        for i, r in enumerate(self.rays):
            p = H
            for k in range(3):
                p = out[f"f{i}{k}"] = turn(p, r["j"][k + 1], r["ax"][k], np.radians(bends[k]) - r["rest"][k])
        T, p = self.thumb, H
        d = T[1] - T[0]
        for k, (ax, a) in enumerate(thumb):
            p = out[f"t{k}"] = turn(p, T[k], ax, np.radians(a))
        return out


def weights(v, hand):
    """(n, segments) smooth weights for soft tissue: nearest finger ray, blended across each joint."""
    segs = ["arm", "hand"] + [f"f{i}{k}" for i in range(4) for k in range(3)] + ["t0", "t1", "t2"]
    W = np.zeros((len(v), len(segs)))
    chains = [(r["j"], [1] + [2 + 3 * i + k for k in range(3)]) for i, r in enumerate(hand.rays)] + \
             [(np.vstack([hand.wrist, hand.thumb]), [1, 14, 15, 16])]
    best, U = np.full(len(v), 1e9), np.zeros((len(v), 5))
    for ci, (j, _) in enumerate(chains):
        d, u, run = np.full(len(v), 1e9), np.zeros(len(v)), 0.
        for a, b in zip(j[:-1], j[1:]):
            L = np.linalg.norm(b - a)
            t = np.clip((v - a) @ (b - a) / L ** 2, 0, 1)
            e = np.linalg.norm(v - a - t[:, None] * (b - a), axis=1)
            k = e < d
            d[k], u[k] = e[k], run + t[k] * L
            run += L
        U[:, ci] = u
        k = d < best
        best[k] = d[k]
        chains[ci] = (*chains[ci], d)
    D = np.stack([c[2] for c in chains], 1)
    near = D.argmin(1)
    for ci, (j, ids, _) in enumerate(chains):
        m = near == ci
        u = U[m, ci]
        cum = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(j, axis=0), axis=1))])
        w = np.zeros((m.sum(), 4))
        w[:, 0] = 1
        for k in range(3):
            s = smooth((u - cum[k + 1]) / .014 + .5)[:, None]
            nxt = np.zeros(4)
            nxt[k + 1] = 1
            w = w * (1 - s) + nxt * s
        W[np.ix_(np.flatnonzero(m), ids)] += w
    a = smooth((v[:, 2] - hand.wrist[2]) / .030 + .5)[:, None]      # wrist blend, 3 cm long
    W *= 1 - a
    W[:, 0] += a[:, 0]
    return segs, W


def raw(name):
    """The source mesh as it is. geo.part's clean-up is too coarse for finger tendons and eats them."""
    o = geo.bp3d.load(name)
    v = np.empty(len(o.data.vertices) * 3, np.float32)
    o.data.vertices.foreach_get("co", v)
    bpy.data.objects.remove(o)
    return v.reshape(-1, 3).astype(float)


def cord(name, src, belly, chain, wrist, spread, r=.0019):
    """One tendon as a clean tube through the middle of the source mesh's own tendon, from above the wrist to the last finger bone."""
    j = np.asarray(chain)
    way = []
    cum = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(j, axis=0), axis=1))])
    u, d = np.zeros(len(src)), np.full(len(src), 1e9)
    for a, b, c in zip(j[:-1], j[1:], cum):
        L = np.linalg.norm(b - a)
        t = np.clip((src - a) @ (b - a) / L ** 2, 0, 1)
        e = np.linalg.norm(src - a - t[:, None] * (b - a), axis=1)
        k = e < d
        d[k], u[k] = e[k], c + t[k] * L
    last = cum[-2] + .45 * (cum[-1] - cum[-2])
    for a in np.arange(cum[1] * .5, last, .004):
        m = (np.abs(u - a) < .003) & (d < .013)
        if m.sum() > 5:
            way.append(src[m].mean(0))
    top = []                                            # up the forearm it lies on the palm side of the muscle it comes from
    for z in np.arange(.900, .808, -.007):
        q = belly[np.abs(belly[:, 2] - z) < .003]
        g = smooth((z - .812) / .065)
        x = (1 - g) * wrist[0] + g * q[:, 0].mean() + spread * (1 + .5 * g)
        near = q[np.abs(q[:, 0] - x) < .004]
        y = np.quantile((near if len(near) > 5 else q)[:, 1], .08)
        top.append(np.array([x, y - .0005, z]))
    P = np.array(top + way)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    x = np.arange(0, s[-1], .002)
    P = np.stack([geo.ndi.gaussian_filter1d(np.interp(x, s, P[:, i]), 3, mode="nearest") for i in range(3)], 1)
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    A = np.cross(T, [0, 1., 0]); A /= np.linalg.norm(A, axis=1, keepdims=True)
    B = np.cross(T, A)
    K = 10
    th = np.arange(K) * 2 * np.pi / K
    N = np.cos(th)[None, :, None] * A[:, None] + np.sin(th)[None, :, None] * B[:, None]
    v = P[:, None] + r * N
    i, k = np.meshgrid(np.arange(len(P) - 1), np.arange(K), indexing="ij")
    q = np.stack([i * K + k, i * K + (k + 1) % K, (i + 1) * K + (k + 1) % K, (i + 1) * K + k], -1).reshape(-1, 4)
    f = np.concatenate([q[:, [0, 2, 1]], q[:, [0, 3, 2]]]).astype(np.int32)
    lines = [("hl_fibre", geo.Line(v[:, c], N[:, c])) for c in range(0, K, 2)] + \
            [("hl_ring", geo.Line(v[a][[*range(K), 0]], N[a][[*range(K), 0]])) for a in range(2, len(P), 3)]
    v = v.reshape(-1, 3)
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    if (n * N.reshape(-1, 3)[f[:, 0]]).sum(1).mean() < 0:
        f = f[:, ::-1].copy()
    return dict(name=name, kind="tendon", v=v, f=f, lv=v, lines=lines)


CUT = .818                                              # the cleaned muscle meshes end here; the rebuilt cords carry on


def trimmed(s):
    """Drop everything below the wrist from a flexor mesh."""
    keep = s["v"][:, 2] > CUT
    ix = np.cumsum(keep) - 1
    out = {k: s[k][keep] for k in ("v", "n", "t", "s", "g")}
    out["f"] = ix[s["f"][keep[s["f"]].all(1)]].astype(np.int32)
    return out


class Grip(wire.Scene):
    def __init__(self, gap_height=.62):
        bones = [n for n in G.HAND() + ["right radius", "right ulna", "right humerus"]]
        names = bones + G.exists(FLEX[:4] + SURFACE + BACKSIDE + PALM + ["flexor retinaculum of right wrist"])
        cam = wire.Cam((0, 0, 0), (-1, 0, 0), gap_height, 200.0)
        mpp = cam.metres_per_px(cam.dist, 1920)
        gaps, step = {"ring": 34, "fibre": 13, "bone": 24}, 2.5 * mpp + .0002
        parts, V = [], {}
        for n in names:
            s = geo.part(n)
            if n in FLEX:
                s = trimmed(s)
            kind = geo.kind_of(n)
            kind = "bone" if n in bones else "tendon" if "retinaculum" in n else "muscle"
            V[n] = s["v"].astype(float)
            a = "hl_" if n in FLEX + PALM else ""
            if kind == "bone":
                lines = [("bone", l) for l in geo.rings(s, gaps["bone"] * mpp, step)]
            else:
                lines = [(a + "ring", l) for l in geo.rings(s, gaps["ring"] * mpp, step)] + \
                        [(a + "fibre", l) for l in geo.fibres(s, gaps["fibre"] * mpp * (1 if a else 1.8), step)]
            parts.append(dict(name=n, kind=kind, v=V[n], f=s["f"], lv=V[n], lines=lines))
        self.hand = h = Hand(V)
        deep, thumb = raw(FDP), raw(FPL)
        both = np.vstack([deep, *(raw(n) for n in FDS)])
        for i in range(5):
            w = h.wrist + [-.004, 0, 0]
            c = cord(CORDS[i], deep if i < 4 else thumb, both if i < 4 else thumb, h.rays[i]["j"] if i < 4 else h.thumb, w, (-.0065, -.002, .0025, .007, -.008)[i], .0019 if i < 4 else .0017)
            parts.append(c)
            V[c["name"]] = c["v"]
        names += CORDS
        super().__init__([], highlight={n: "ice" for n in names if n in FLEX + PALM}, extra=parts,
                         px=dict(hl_fibre=2.2, hl_ring=1.4, bone=1.5, ring=1.1, fibre=1.1, hl_outline=3.0, bone_outline=2.4),
                         alpha=dict(hl_ring=.45, hl_fibre=.95, bone=.5, bone_outline=.8))
        self.tint = {}
        self.rest = {n: v.copy() for n, v in V.items()}
        self.rigid = {n: "hand" for n in CARPAL + MC}
        self.rigid.update({n: "arm" for n in ("right radius", "right ulna", "right humerus")})
        for i, r in enumerate(h.rays):
            self.rigid.update({n: f"f{i}{k}" for k, n in enumerate(r["names"])})
        self.rigid.update({"right first metacarpal bone": "t0", "proximal phalanx of right thumb": "t1", "distal phalanx of right thumb": "t2"})
        self.soft = {n: weights(self.rest[n], h) for n in names if n not in self.rigid}
        self._set_curves(cam, 1920)
        self.pins, a = [], 0
        for p in self.parts:
            k = sum(len(l.p) for _, l in p["lines"])
            if k:
                sl = slice(a, a + k)
                self.pins.append((p, sl, *pin(self.P[sl], p["v"], p["f"]), self.P[sl, 2].copy()))
            a += k
        self.A0, self.W0, self.at = self.A.copy(), self.W.copy(), None

    def _rgb(self, p, k):
        t = self.tint.get(p["name"]) if hasattr(self, "tint") else None
        return t[0] if t is not None else super()._rgb(p, k)

    def hide(self, names):
        gone = set(names)
        self.W[:] = self.W0
        for p, sl, *_ in self.pins:
            if p["name"] in gone:
                self.W[sl] = 0
        for p, o in zip(self.parts, self.objs):
            o.hide_render = p["name"] in gone

    def look(self, name):
        self.tint = {n: (CTX, .5) for n in FLEX + PALM}
        if name in ("flex", "cords"):
            self.tint.update({n: (CORD * .75, 1.) for n in FLEX})
        if name == "palm":
            self.tint.update({n: (ICE, 1.) for n in PALM})
        for p, sl, tri, w, h, z in self.pins:
            if p["name"] not in self.tint:
                continue
            c, a = self.tint[p["name"]]
            if p["name"] in FLEX and name == "flex":
                k = smooth((z - BELLY[0]) / .03)[:, None]
                self.C[sl] = CORD * .8 * (1 - k) + AMBER * k
            else:
                self.C[sl] = c
            self.A[sl] = self.A0[sl] * a
            if p["name"] in FLEX and name == "cords":
                self.A[sl] *= 1 - .8 * smooth((z - BELLY[0]) / .03)
        for p, o in zip(self.parts, self.objs):
            if p["name"] not in self.tint:
                continue
            c, a = self.tint[p["name"]]
            lit = a == 1
            if p["name"] in FLEX and name == "flex":
                c = AMBER
            base = wire.lin(wire.BG) + c * .05 if lit else wire.lin(wire.FILL)
            rim = wire.lin(wire.BG) + c * .16 if lit else wire.lin("#0B2134")
            m = next(x for x in o.data.materials[0].node_tree.nodes if x.type == "MIX")
            m.inputs[6].default_value, m.inputs[7].default_value = (*base, 1), (*rim, 1)
            for q, sl, *_ in self.pins:
                if q is p:
                    self.F[sl] = base

    def slide(self, n, v, travel):
        """Belly shortens towards the elbow by `travel` metres and gets thicker; its tendon follows."""
        if n not in FLEX[:4] or abs(travel) < 1e-5:
            return v
        z, top = v[:, 2], v[:, 2].max()
        out = v.copy()
        wr = self.hand.wrist[2]
        k = np.where(z < BELLY[0], smooth((z - wr - .005) / (BELLY[0] - wr - .005)), np.clip((top - z) / (top - BELLY[0]), 0, 1))
        out[:, 2] += travel * k
        g = 1 + .9 * travel / (top - BELLY[0]) * smooth((z - BELLY[0]) / .03) * smooth((top - z) / .03)
        b = np.digitize(z, np.linspace(z.min(), top, 40))
        cx = np.array([v[b == i, :2].mean(0) if (b == i).any() else [0, 0] for i in range(42)])
        out[:, :2] = cx[b] + (v[:, :2] - cx[b]) * g[:, None]
        return out

    def move(self, wrist, grip, hold="fist"):
        if self.at == (wrist, grip, hold):
            return
        shut = FIST if hold == "fist" else BAR
        g = smooth(grip) if 0 <= grip <= 1 else grip
        bends = [o + (s - o) * g for o, s in zip(OPEN, shut)]
        k = g * (1. if hold == "fist" else .8)
        thumb = [((.25, -.55, .8), 34 * k), ((.1, -.5, .85), 30 * k), ((.1, -.5, .85), 48 * k)]
        M = self.hand.pose(wrist, bends, thumb)
        travel = sum(a * np.radians(b - o) for a, b, o in zip(ARMS, bends, OPEN)) + .015 * np.radians(wrist)
        for p, o in zip(self.parts, self.objs):
            n, v = p["name"], self.rest[p["name"]]
            if n in self.rigid:
                R, t = M[self.rigid[n]]
                v = v @ R.T + t
            else:
                segs, W = self.soft[n]
                s = self.slide(n, v, travel)
                v = sum(W[:, [i]] * (s @ M[q][0].T + M[q][1]) for i, q in enumerate(segs) if W[:, i].any())
            p["v"] = p["lv"] = v
            o.data.vertices.foreach_set("co", v.astype(np.float32).ravel())
            o.data.update()
        for p, sl, tri, w, h, _ in self.pins:
            nv = normals(p["v"], p["f"])
            nn = np.einsum("ij,ijk->ik", w, nv[tri])
            nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
            self.P[sl] = np.einsum("ij,ijk->ik", w, p["v"][tri]) + nn * h[:, None]
            self.N[sl] = nn
        ap = lambda s, x: M[s][0] @ x + M[s][1]
        mid = self.hand.rays[1]["j"]
        self.marks = {"wrist": self.hand.wrist, "knuckle": ap("hand", mid[1]), "pip": ap("f10", mid[2]), "dip": ap("f11", mid[3]), "tip": ap("f12", mid[4]),
                      "belly": np.array([self.rest[FDP][self.rest[FDP][:, 2] > .93].mean(0)]), "elbow": self.rest["right ulna"][self.rest["right ulna"][:, 2].argmax()],
                      "thumb": ap("t2", self.hand.thumb[3])}
        self.marks["palm"] = ap("hand", mid[0] * .35 + mid[1] * .65 + np.array([0, -.022, 0]))
        a, b, c = self.marks["palm"], self.marks["pip"], self.marks["tip"]
        self.marks["bar"] = (self.marks["knuckle"] + b + c + a) / 4
        top, low = self.rest[FDP][self.rest[FDP][:, 2] > .99].mean(0), self.rest[FDP][np.abs(self.rest[FDP][:, 2] - .905) < .004].mean(0)
        self.marks["bellyTop"], self.marks["bellyLow"] = top, low + [0, 0, travel]
        self.travel, self.at = travel, (wrist, grip, hold)

    def pixels(self, cam, w, h):
        d = cam.dir
        right = np.cross(-d, [0, 0, 1]); right /= np.linalg.norm(right)
        up = np.cross(right, -d)
        out = {}
        for k, p in self.marks.items():
            p = np.atleast_2d(p)
            mpp = cam.metres_per_px(cam.depth(p), h)
            out[k] = np.round(np.c_[w / 2 + ((p - cam.target) @ right) / mpp + cam.shift[0] * h / 1920,
                                    h / 2 - ((p - cam.target) @ up) / mpp + cam.shift[1] * h / 1920], 1)[0].tolist()
        return out


def main(path, i, n):
    jobs = [j for j in json.load(open(path))[int(i)::int(n)] if not os.path.exists(j["out"])]
    if not jobs:
        return
    t = time.time()
    S = Grip()
    print("ready", round(time.time() - t, 1), "s", len(jobs), "jobs", flush=True)
    for j in jobs:
        S.move(j["wrist"], j["grip"], j.get("hold", "fist"))
        S.look(j["look"])
        S.hide(j.get("hide", SURFACE))
        c = j["cam"]
        cam = wire.Cam(c["target"], c["dir"], c["height"], 200.0, shift=c.get("shift", (0, 0)))
        S.near_far = (cam.dist - .08, cam.dist + .12)
        w, h = j["size"]
        os.makedirs(os.path.dirname(j["out"]), exist_ok=True)
        S.render(j["out"], cam, w, h, j.get("spp", 12), threads=j.get("threads", 1))
        json.dump(dict(px=S.pixels(cam, w, h), travel=S.travel, wrist=j["wrist"], grip=j["grip"]), open(j["out"][:-4] + ".json", "w"))


if __name__ == "__main__":
    main(*sys.argv[1:4])
