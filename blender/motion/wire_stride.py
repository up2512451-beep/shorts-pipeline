"""The sprint stride drawn in the channel's wireframe look, side-on.

    BP=/opt/bvenv/bin/python
    $BP wire_stride.py still 0.1 0.86                  # 1080x1920 key poses
    $BP wire_stride.py loop 72 0 72 720 1280 16        # frames 0..71 of a 72-frame loop, w h samples

Lines are drawn once on the resting leg, pinned to the rig's surface triangles, then carried by every pose.
Amber = muscle-tendon unit lengthening, ice blue = shortening, dim = nearly constant. That is length change
only, NOT how hard a muscle is working. The far leg is an outline.
"""
import os
import sys
import time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, ".."), os.path.join(HERE, "..", "wire")]
import numpy as np
import bpy  # noqa: F401  (must load before mathutils)
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import geo
import kl_common as kl
import rig as R
import stride
import wire

OUT = os.environ.get("KL_OUT", "/home/user/anat/out/motion")
LO, HI = .10, .55                 # rest lengths per stride: dim below LO, full colour above HI
HEIGHT = 2.02                     # metres shown top to bottom
AMBER, ICE = wire.lin(wire.HL["amber"]), wire.lin(wire.HL["ice"])


def pin(line_pts, v, t):
    """Barycentric address of each point on the mesh: (triangle vertex ids, weights, height above surface)."""
    tree = BVHTree.FromPolygons(v.tolist(), t.tolist())
    tri, w, h = np.empty((len(line_pts), 3), int), np.empty((len(line_pts), 3)), np.empty(len(line_pts))
    for i, p in enumerate(line_pts):
        q, n, f, _ = tree.find_nearest(Vector(p))
        a, b, c = v[t[f]]
        m = np.linalg.lstsq(np.stack([b - a, c - a], 1), np.array(q) - a, rcond=None)[0]
        tri[i], w[i], h[i] = t[f], (1 - m.sum(), *m), (p - np.array(q)) @ np.array(n)
    return tri, w, np.clip(h, -.001, .001)


def normals(v, t):
    f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    n = np.zeros_like(v)
    for j in range(3):
        np.add.at(n, t[:, j], f)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)


def length_rates(g):
    ph = np.linspace(0, 1, 241)[:-1]
    L0 = g.lengths({k: np.array([v]) for k, v in g.rest_q.items()})
    L = g.lengths(stride.angles(ph, np.degrees(g.rest_q["ankle"])))
    k = np.exp(-.5 * (np.arange(-9, 10) / 3.) ** 2)
    k /= k.sum()
    out = {}
    for m in L:
        e = L[m] / L0[m][0] - 1
        e = np.convolve(np.r_[e[-9:], e, e[:9]], k, "valid")
        out[m] = (np.roll(e, -1) - np.roll(e, 1)) / (2 / len(ph))
    return ph, out


class Stride(wire.Scene):
    def __init__(self):
        self.g = g = R.Leg(14000)
        self.ph, self.rate = length_rates(g)
        cam = self.cam(0)
        parts, self.tri = [], {}
        for n in g.v:
            kind = "bone" if n in g.seg else ("tendon" if n == R.ACH else "muscle")
            parts.append(dict(name=n, kind=kind, v=g.v[n], f=g.t[n], lv=g.v[n], source=n, far=False))
            if n in g.seg and n != "sacrum":
                parts.append(dict(name="far " + n, kind="bone", v=g.v[n], f=g.t[n][:, ::-1], lv=g.v[n], source=n, far=True))
        muscles = {n: "ice" for n in g.key}
        step = 2.5 * cam.metres_per_px(cam.dist, 1920) + .0004
        gap = lambda key: {"ring": 34, "fibre": 13, "bone": 24}[key] * cam.metres_per_px(cam.dist, 1920)
        for p in parts:
            p["lines"] = []
            if p["far"]:
                continue
            s = geo.part(p["name"])
            if p["kind"] == "bone":
                p["lines"] = [("bone", l) for l in geo.rings(s, gap("bone"), step)]
            else:
                a = "hl_" if p["kind"] == "muscle" else ""
                p["lines"] = [(a + "ring", l) for l in geo.rings(s, gap("ring"), step)] + [(a + "fibre", l) for l in geo.fibres(s, gap("fibre"), step)]
        near = [p for p in parts if not p["far"]]
        super().__init__([], highlight=muscles, extra=parts, near_far=(cam.dist - .35, cam.dist + .75),
                         px=dict(hl_fibre=1.9, hl_ring=1.2, bone=1.2, ring=1.1, fibre=1.2, hl_outline=2.6, bone_outline=1.7),
                         alpha=dict(hl_ring=.34, hl_fibre=.85))
        self.shade = {n: (wire.lin(wire.CONTEXT), .5) for n in muscles}
        self._set_curves(cam, 1920)
        self.pins, a = [], 0
        for p in near:
            k = sum(len(l.p) for _, l in p["lines"])
            if k:
                self.pins.append((p, slice(a, a + k), *pin(self.P[a:a + k], p["v"], p["f"])))
            a += k
        self.A0 = self.A.copy()

    def cam(self, ph):
        pan = .11 * np.cos(2 * np.pi * (ph - .33))          # slow pan keeps the near foot in frame
        return wire.Cam((-.08, -.10 + pan, .60), (-1, 0, 0), HEIGHT, 200.0, shift=(0, -105))

    def _rgb(self, p, k):
        shade = getattr(self, "shade", {}).get(p["name"])
        if shade is not None:
            return shade[0]
        return super()._rgb(p, k) * (.35 if p.get("far") else 1)

    def pose(self, ph):
        g = self.g
        q, z, _ = stride.place(g, [ph, ph + .5])
        near = g.solve({k: v[:1] for k, v in q.items()})[0]
        F, up = g.frames(q), np.array([0, 0, z[0]])
        for n, k in g.key.items():
            r = np.interp(ph % 1, np.r_[self.ph, 1], np.r_[self.rate[k if k in self.rate else n], self.rate[k if k in self.rate else n][0]])
            w = float(R.ss((abs(r) - LO) / (HI - LO)))
            self.shade[n] = (wire.lin(wire.CONTEXT) * (1 - w) + (AMBER if r > 0 else ICE) * w, .5 + .5 * w)
        for p, o in zip(self.parts, self.objs):
            n = p["source"]
            if p["far"]:
                s = g.seg[n]
                v = (g.v[n] @ F[s][0][1].T + F[s][1][1]) * [-1, 1, 1] + up
            else:
                v = near[n] + up
            p["v"] = p["lv"] = v
            o.data.vertices.foreach_set("co", v.astype(np.float32).ravel())
            o.data.update()
        for p, sl, tri, w, h in self.pins:
            nv = normals(p["v"], p["f"])
            nn = np.einsum("ij,ijk->ik", w, nv[tri])
            nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
            self.P[sl] = np.einsum("ij,ijk->ik", w, p["v"][tri]) + nn * h[:, None]
            self.N[sl] = nn
            if p["name"] in self.shade:
                self.C[sl], self.A[sl] = self.shade[p["name"]][0], self.A0[sl] * self.shade[p["name"]][1]

    def _outlines(self, img, cam, w, h, threads):
        img = super()._outlines(img, cam, w, h, threads)
        y = int(round(h / 2 + (cam.target[2] - 0) / cam.metres_per_px(cam.dist, h) + cam.shift[1] * h / 1920))
        t = max(1, round(2 * w / 1080))                      # ground line, only where nothing stands on it
        row = img[y:y + t]
        row[:] = np.maximum(row, wire.lin("#1E293B") * 1.6)
        return img


def main(a):
    os.makedirs(OUT, exist_ok=True)
    t = time.time()
    S = Stride()
    print("ready", round(time.time() - t, 1), "s", flush=True)
    if a[0] in ("still", "draft"):
        size = (1080, 1920, 32) if a[0] == "still" else (540, 960, 8)
        for ph in map(float, a[1:]):
            S.pose(ph)
            S.render(f"{OUT}/wire_{a[0]}_{round(ph * 100):03d}.png", S.cam(ph), *size)
        return
    n, i0, i1, w, h, spp = map(int, a[1:7])
    os.makedirs(f"{OUT}/wire_frames", exist_ok=True)
    for i in range(i0, i1):
        path = f"{OUT}/wire_frames/{i:04d}.png"
        if not os.path.exists(path):
            S.pose(i / n)
            S.render(path, S.cam(i / n), w, h, spp)


if __name__ == "__main__":
    main(sys.argv[1:])
