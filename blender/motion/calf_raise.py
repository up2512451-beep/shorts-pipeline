"""Standing and seated calf raises in the channel's wireframe look (side-on or from behind).

    export BP3D_DIR=... WIRE_SIZES=/mnt/project-files/shorts-pipeline/anatomy-models/accuracy/leg_corrected.npz
    /opt/bvenv/bin/python calf_raise.py jobs.json worker n_workers

A job is {"out": path, "knee": 0..90, "heel": -20..30, "look": name, "cam": {...}, "size": [w, h], "spp": n}.
knee = 0 stands, 90 sits; heel = foot pitch in degrees (- heel dropped, + heel raised), the range of the calf raise
study (PMC10753835). The ball of the foot never moves: it stands on the block, at the world origin.
hide: rig keys to leave out. look: which muscle glows. "big" = gastrocnemius amber, "deep" = soleus ice, "none", "both", "outer" = the outer head only.
A side file <out>.json holds pixel positions of the knee, ankle, heel, hip and the big calf muscle's line.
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
import rig as R
import wire
from wire_stride import pin, normals

BIG, DEEP = [R.SHORT["MG"], R.SHORT["LG"]], [R.SHORT["SOL"]]
AMBER, ICE, DIM = (wire.lin(c) for c in (wire.HL["amber"], wire.HL["ice"], wire.CONTEXT))


def pose(g, knee, heel):
    """Joint angles (radians). Standing: the hip stays over the forefoot. Sitting: the hip stays on the bench, so the
    thigh tips up as the heel lifts. Toes stay flat."""
    r, seat = g.rest_q, knee / 90
    foot = np.radians(heel)                 # pitch of the foot away from flat; + = heel up
    up = (heel + 18) / 46                   # 0 bottom .. 1 top
    shin = np.radians(-(4.5 - 3.0 * up)) * (1 - seat)
    kn = np.radians(max(knee, 2) + seat * 11 * (up - .5))
    a_tib = shin - (r["thigh"] - r["knee"])
    q = dict(pelvis=0., thigh=shin + kn, knee=kn, ankle=r["ankle"] + a_tib + foot, mtp=foot)
    return {k: np.array([v]) for k, v in q.items()}


def corrected_load(name, triangles=None, _load=R.bp3d.load):
    """The rig's meshes at the MRI-corrected muscle sizes (WIRE_SIZES), so the calf muscles have true proportions."""
    o = _load(name, triangles)
    if geo.SIZES and geo.kind_of(name) != "bone":
        geo._resize(name, o)
    return o


class Calf(wire.Scene):
    def __init__(self, gap_height=1.1):
        R.bp3d.load, plain = corrected_load, R.bp3d.load
        self.g = g = R.Leg(12000)
        R.bp3d.load = plain
        cam = wire.Cam((0, 0, 0), (-1, 0, 0), gap_height, 200.0)
        mpp = cam.metres_per_px(cam.dist, 1920)
        gaps, step = {"ring": 40, "fibre": 15, "bone": 28}, 2.5 * mpp + .0004
        parts = []
        for n in g.v:
            kind = "bone" if n in g.seg else ("tendon" if n == R.ACH else "muscle")
            s = geo.part(n)
            if kind == "bone":
                lines = [("bone", l) for l in geo.rings(s, gaps["bone"] * mpp, step)]
            else:
                a = "hl_" if n in BIG + DEEP else ""
                lines = [(a + "ring", l) for l in geo.rings(s, gaps["ring"] * mpp, step)] + \
                        [(a + "fibre", l) for l in geo.fibres(s, gaps["fibre"] * mpp * (1 if a else 1.7), step)]
            parts.append(dict(name=n, kind=kind, v=g.v[n], f=g.t[n], lv=g.v[n], lines=lines))
        super().__init__([], highlight={n: "ice" for n in BIG + DEEP}, extra=parts,
                         px=dict(hl_fibre=2.3, hl_ring=1.4, bone=1.4, ring=1.2, fibre=1.2, hl_outline=3.4, bone_outline=2.0),
                         alpha=dict(hl_ring=.40, hl_fibre=.95))
        self.tint = {n: (DIM, .5) for n in BIG + DEEP}
        self._set_curves(cam, 1920)
        self.pins, a = [], 0
        for p in self.parts:
            k = sum(len(l.p) for _, l in p["lines"])
            if k:
                self.pins.append((p, slice(a, a + k), *pin(self.P[a:a + k], p["v"], p["f"])))
            a += k
        self.A0, self.W0, self.at = self.A.copy(), self.W.copy(), None

    def _ids(self, cam, w, h, threads):
        """The outline pass is the same for every look of a pose, so draw it once."""
        key = (self.at, tuple(cam.loc), w, h, tuple(o.hide_render for o in self.objs))
        if getattr(self, "idkey", None) != key:
            self.idkey, self.idout = key, super()._ids(cam, w, h, threads)
        return self.idout

    def hide(self, keys):
        """Leave muscles out (rig keys such as "ST"), to show what is behind them."""
        gone = {R.SHORT[k] for k in keys}
        self.W[:] = self.W0
        for p, sl, *_ in self.pins:
            if p["name"] in gone:
                self.W[sl] = 0
        for p, o in zip(self.parts, self.objs):
            o.hide_render = p["name"] in gone

    def _rgb(self, p, k):
        t = getattr(self, "tint", {}).get(p["name"])
        return t[0] if t is not None else super()._rgb(p, k)

    def look(self, name):
        on = {"big": {n: (AMBER, 1.) for n in BIG}, "outer": {BIG[1]: (AMBER, 1.)}, "deep": {n: (ICE, 1.) for n in DEEP}, "none": {},
              "both": {**{n: (AMBER, 1.) for n in BIG}, **{n: (ICE, 1.) for n in DEEP}}}[name]
        self.tint = {n: on.get(n, (DIM, .42)) for n in BIG + DEEP}
        for p, sl, *_ in self.pins:
            if p["name"] in self.tint:
                self.C[sl], self.A[sl] = self.tint[p["name"]][0], self.A0[sl] * self.tint[p["name"]][1]
        for p, o in zip(self.parts, self.objs):         # solid fill follows the glow
            if p["name"] not in self.tint:
                continue
            c, w = self.tint[p["name"]]
            base = wire.lin(wire.FILL) if w < 1 else wire.lin(wire.BG) + c * .05
            rim = wire.lin("#0B2134") if w < 1 else wire.lin(wire.BG) + c * .20
            m = next(x for x in o.data.materials[0].node_tree.nodes if x.type == "MIX")
            m.inputs[6].default_value, m.inputs[7].default_value = (*base, 1), (*rim, 1)
            for q, sl, *_ in self.pins:
                if q is p:
                    self.F[sl] = base

    def move(self, knee, heel):
        if self.at == (knee, heel):
            return
        g, q = self.g, pose(self.g, knee, heel)
        F, near = g.frames(q), g.solve(q)[0]
        ap = lambda s, x: F[s][0][0] @ x + F[s][1][0]
        off = -ap("foot", g.mtp) * [0, 1, 1]
        for p, o in zip(self.parts, self.objs):
            v = near[p["name"]] + off
            p["v"] = p["lv"] = v
            o.data.vertices.foreach_set("co", v.astype(np.float32).ravel())
            o.data.update()
        for p, sl, tri, w, h in self.pins:
            nv = normals(p["v"], p["f"])
            nn = np.einsum("ij,ijk->ik", w, nv[tri])
            nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
            self.P[sl] = np.einsum("ij,ijk->ik", w, p["v"][tri]) + nn * h[:, None]
            self.N[sl] = nn
        heelpt = g.v["right calcaneus"][g.v["right calcaneus"][:, 1].argmax()]
        self.marks = {"knee": F["knee_c"][0] + off, "ankle": F["ankle_c"][0] + off, "hip": F["hip_c"][0] + off,
                      "heel": ap("foot", heelpt) + off, "ball": np.array([g.mtp[0], 0, 0.])}
        for k in ("MG", "LG", "SOL"):
            self.marks[k] = g.paths(k, F)[0][::4] + off
        L = g.lengths(q)
        self.len = {k: float(L[k][0]) for k in ("MG", "LG", "SOL")}
        self.report_ = g.report[0]
        self.at = (knee, heel)

    def pixels(self, cam, w, h):
        d = cam.dir
        right = np.cross(-d, [0, 0, 1]); right /= np.linalg.norm(right)
        up = np.cross(right, -d)
        out = {}
        for k, p in self.marks.items():
            p = np.atleast_2d(p)
            mpp = cam.metres_per_px(cam.depth(p), h)
            x = w / 2 + ((p - cam.target) @ right) / mpp + cam.shift[0] * h / 1920
            y = h / 2 - ((p - cam.target) @ up) / mpp + cam.shift[1] * h / 1920
            out[k] = np.round(np.c_[x, y], 1).tolist()
        return out


def main(path, i, n):
    jobs = json.load(open(path))[int(i)::int(n)]
    jobs = [j for j in jobs if not os.path.exists(j["out"])]
    t = time.time()
    S = Calf()
    print("ready", round(time.time() - t, 1), "s", len(jobs), "jobs", flush=True)
    for j in jobs:
        S.move(j["knee"], j["heel"])
        S.look(j["look"])
        S.hide(j.get("hide", []))
        c = j["cam"]
        cam = wire.Cam(c["target"], c["dir"], c["height"], 200.0, shift=c.get("shift", (0, 0)))
        S.near_far = (cam.dist - .30, cam.dist + .45)
        w, h = j["size"]
        os.makedirs(os.path.dirname(j["out"]), exist_ok=True)
        S.render(j["out"], cam, w, h, j.get("spp", 12), threads=j.get("threads", 2))
        json.dump(dict(px=S.pixels(cam, w, h), length=S.len, knee=j["knee"], heel=j["heel"]), open(j["out"][:-4] + ".json", "w"))


if __name__ == "__main__":
    main(*sys.argv[1:4])
