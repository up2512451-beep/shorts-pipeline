"""Torso and abs in the channel's wireframe look: any number of tendon bands, a crunch, and thicker or thinner blocks.

    export BP3D_DIR=...
    python3 abs.py jobs.json worker n_workers

A job is {"out": path, "bands": 0..4, "flex": 0..1, "bulge": 0..2, "look": "blocks"|"strap"|"cords", "cam": {...}, "size": [w, h], "spp": n}.
bands = tendon bands per side (0 = none drawn). flex = how far the torso curls forward. bulge = block height, 1 = normal flexed.
"strap" lights the whole muscle with no bands, "cords" adds the bands on top of it, "blocks" shows the bulges between the bands.
A side file <out>.json holds pixel positions of every block centre and band.

What is modelled: the torso and the long muscle are BodyParts3D. That model has no bands, so the bands and blocks are ours, placed
where anatomy reviews put them (near the breastbone's tip, at the navel, halfway between, and sometimes below the navel).
Heights, block depth and the curl are our own round values: show them, never quote them.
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
from scipy import ndimage as ndi

BOTH = lambda f: f("right") + f("left")
RECT = ["right rectus abdominis", "left rectus abdominis"]
TOP, NAVEL, LOW = 1.186, 1.000, .845
BANDS = {0: [], 2: [1.098, NAVEL], 3: [1.128, 1.066, NAVEL], 4: [1.128, 1.066, NAVEL, .936]}
TILT = .10                                              # bands rise a little towards the outside
DEEP = .013                                             # block height at bulge 1, metres
CORD = wire.lin("#C9D6E4") * .8
SPINE = .0
CURL = np.radians(38)


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


_z = np.linspace(.6, 1.7, 2201)


def curl(p, n, flex):
    """Bend everything above the pelvis forward (towards -Y) along a smooth spine curve."""
    if flex <= 0:
        return p, n
    th = CURL * flex * smooth((_z - .93) / .30)
    dz = _z[1] - _z[0]
    cy, cz = np.cumsum(-np.sin(th)) * dz, _z[0] + np.cumsum(np.cos(th)) * dz
    a = np.interp(p[:, 2], _z, th)
    c, s = np.cos(a), np.sin(a)
    out, m = p.copy(), n.copy()
    d = p[:, 1] - SPINE
    # local axes: "up" = (-sin, cos), "back" = (cos, sin) in (y, z)
    out[:, 1] = SPINE + np.interp(p[:, 2], _z, cy) + d * c
    out[:, 2] = np.interp(p[:, 2], _z, cz) + d * s
    m[:, 1], m[:, 2] = n[:, 1] * c - n[:, 2] * s, n[:, 1] * s + n[:, 2] * c
    return out, m


class Front:
    """Smooth front face of one long muscle: inner and outer edge and depth at any height."""
    def __init__(self, v):
        self.sign = np.sign(v[:, 0].mean())
        x, z = np.abs(v[:, 0]), v[:, 2]
        self.k = np.arange(.82, 1.20, .004)
        rows = [np.abs(z - h) < .004 for h in self.k]
        g = lambda a, s=5: ndi.gaussian_filter1d(np.array(a), s, mode="nearest")
        self.a = g([np.quantile(x[r], .01) for r in rows]) + .002
        self.b = g([np.quantile(x[r], .985) for r in rows], 7) - .003
        W = np.linspace(0, 1, 15)
        D = []
        for r, a, b in zip(rows, self.a, self.b):
            u = (x[r] - a) / (b - a)
            D.append([v[r, 1][np.abs(u - w) < .08].min() if (np.abs(u - w) < .08).any() else np.nan for w in W])
        D = np.array(D)
        D = np.where(np.isnan(D), np.nanmedian(D, axis=1, keepdims=True), D)
        self.D, self.W = ndi.gaussian_filter(D, (4, 1.5), mode="nearest"), W

    def at(self, w, z):
        """Points for across-fraction w (0 = midline) and height z."""
        i = np.interp(z, self.k, np.arange(len(self.k)))
        a, b = np.interp(z, self.k, self.a), np.interp(z, self.k, self.b)
        y = ndi.map_coordinates(self.D, [np.broadcast_to(i, w.shape).ravel(), (w * (len(self.W) - 1)).ravel()], order=1, mode="nearest").reshape(w.shape)
        return np.stack([self.sign * (a + (b - a) * w), y, z], -1)


def grid_part(name, P, D, kind="muscle", rows=7, cols=9, a="hl_"):
    """A surface patch (m x k grid) with its own grid lines. P + bulge * D gives the points."""
    m, k = P.shape[:2]
    i, j = np.meshgrid(np.arange(m - 1), np.arange(k - 1), indexing="ij")
    q = np.stack([i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j], -1).reshape(-1, 4)
    f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]).astype(np.int32)
    v = P.reshape(-1, 3)
    n = geo.vertex_normals((P + D).reshape(-1, 3), f)
    if n[:, 1].mean() > 0:
        f, n = f[:, ::-1].copy(), -n
    ix = np.arange(m * k).reshape(m, k)
    runs = [(a + "ring", ix[r]) for r in np.linspace(0, m - 1, rows + 2).astype(int)[1:-1]] + [(a + "fibre", ix[:, c]) for c in np.linspace(0, k - 1, cols + 2).astype(int)[1:-1]]
    lines = [(t, geo.Line(v[r], n[r])) for t, r in runs]
    return dict(name=name, kind=kind, v=v, f=f, lv=v, lines=lines, D=D.reshape(-1, 3), ix=np.concatenate([r for _, r in runs]))


def block(name, fr, z0, z1, scale=1.0, gap=.0030):
    """One bulge between two bands: a rounded patch that swells forward and falls to nothing at its rim."""
    M = 45
    t = np.linspace(-1, 1, M)
    A, B = np.meshgrid(t, t)
    r = np.maximum(np.abs(A), np.abs(B))
    q = np.maximum(r, 1e-9)
    k = np.power(np.abs(A / q) ** 5 + np.abs(B / q) ** 5 + 1e-12, -.2)  # rounded rectangle, not an oval
    k[r < 1e-9] = 0
    u, w = A * k, B * k
    across = .5 + .5 * u * .97
    mid, half = (z0 + z1) / 2, (z1 - z0) / 2 - gap
    z = mid + half * w + TILT * (across - .5) * .068
    P = fr.at(across, np.clip(z, .822, 1.198))
    P[..., 1] -= .0025
    h = (1 - r ** 3.2) ** .75 * scale
    D = np.zeros_like(P)
    D[..., 1] = -DEEP * h
    D[..., 0] = fr.sign * DEEP * .25 * h * (across - .3)
    p = grid_part(name, P, D)
    return p


def cord(name, fr, z):
    """One tendon band: a slightly wavy ribbon across the muscle."""
    M, K = 9, 60
    w, s = np.meshgrid(np.linspace(0, 1, K), np.linspace(-1, 1, M))
    line = z + TILT * (w - .5) * .068 + .0016 * np.sin(w * 11 + z * 90)
    P = fr.at(w, line + s * .0029)
    P[..., 1] -= .0022 + .0032 * (1 - s ** 2)
    return grid_part(name, P, np.zeros_like(P), rows=1, cols=14)


class Torso(wire.Scene):
    def __init__(self, bands, look):
        side = lambda s: G.PEC(s) + G.DELTOID(s) + G.UPPER_ARM(s) + G.CORE(s) + [f"{s} humerus", f"{s} clavicle", f"{s} hip bone", f"{s} latissimus dorsi"] + G.RIBS(s)
        names = G.exists([n for n in BOTH(side) if n not in RECT] + G.STERNUM + ["linea alba"])
        names = [n for n in names if not any(w in n for w in ("seventh rib", "eighth", "ninth", "tenth"))]   # they poke through the side wall
        base = {n: geo.part(n) for n in RECT}
        fine = [n for n in names if "external oblique" in n or "hip bone" in n]     # these two touch, so the light meshes fight
        extra, hl = [geo.part(n) for n in fine], {}
        self.centres, self.lines_at = {}, {}
        for n, p in base.items():
            fr = Front(p["v"])
            s = n.split()[0][0]
            if look == "strap" or look == "cords":
                hl[n] = "amber"
            else:
                q = dict(p)
                q["v"] = p["v"] + np.array([0, .004, 0], np.float32)
                q["lv"] = q["v"]
                extra.append(q)
                ends = [TOP, *BANDS[bands], None]
                for i in range(len(BANDS[bands])):
                    b = block(f"{s} block {i}", fr, ends[i + 1], ends[i], 1 - .06 * i)
                    extra.append(b)
                    hl[b["name"]] = "amber"
                    self.centres[f"{s}{i}"] = b
            if look in ("cords", "blocks"):
                for i, z in enumerate(BANDS[bands]):
                    c = cord(f"{s} cord {i}", fr, z)
                    extra.append(c)
                    hl[c["name"]] = "ice"
                    self.lines_at[f"{s}{i}"] = c
        self.cordy = {c["name"] for c in self.lines_at.values()}
        super().__init__(names + [n for n in RECT if n in hl], highlight=hl, extra=extra, coarse=True,
                         px=dict(hl_fibre=2.2, hl_ring=1.5, ring=1.1, fibre=1.2, bone=1.3, hl_outline=3.4),
                         alpha=dict(hl_ring=.45, hl_fibre=.75, ring=.24, fibre=.36, bone=.3, outline=.6, bone_outline=.4))
        for p, o in zip(self.parts, self.objs):
            if p["name"] in self.cordy:
                m = next(x for x in o.data.materials[0].node_tree.nodes if x.type == "MIX")
                c = wire.lin(wire.BG) + CORD * .30
                m.inputs[6].default_value = m.inputs[7].default_value = (*c, 1)
                p["fill_rgb"] = c
        self.near_far = None

    def _rgb(self, p, k):
        return CORD if p["name"] in getattr(self, "cordy", ()) else super()._rgb(p, k)

    def start(self, cam):
        self._set_curves(cam, 1920)
        self.rest = [(p["v"].astype(float), geo.vertex_normals(p["v"].astype(float), p["f"])) for p in self.parts]
        self.P0, self.N0 = self.P.copy(), self.N.copy()
        self.Dp = np.zeros_like(self.P)
        a = 0
        done = {}
        for p, k, l in self.data:                       # lines come part by part, in order
            n = len(l.p)
            if "D" in p:
                j = done.get(p["name"], 0)
                self.Dp[a:a + n] = p["D"][p["ix"][j:j + n]]
                done[p["name"]] = j + n
            a += n

    def move(self, flex, bulge):
        for (v, n), p, o in zip(self.rest, self.parts, self.objs):
            q = v + bulge * p["D"] if "D" in p else v
            q, _ = curl(q, n, flex)
            p["v"] = p["lv"] = q
            o.data.vertices.foreach_set("co", q.astype(np.float32).ravel())
            o.data.update()
        self.P, self.N = curl(self.P0 + bulge * self.Dp, self.N0, flex)

    def pixels(self, cam, w, h):
        d = cam.dir
        right = np.cross(-d, [0, 0, 1]); right /= np.linalg.norm(right)
        up = np.cross(right, -d)

        def px(p):
            p = np.atleast_2d(p)
            mpp = cam.metres_per_px(cam.depth(p), h)
            return np.round(np.c_[w / 2 + ((p - cam.target) @ right) / mpp + cam.shift[0] * h / 1920, h / 2 - ((p - cam.target) @ up) / mpp + cam.shift[1] * h / 1920], 1)
        at = {p["name"]: p["v"] for p in self.parts}
        out = {"blocks": {}, "cords": {}}
        for k, b in self.centres.items():
            v = at[b["name"]].reshape(45, 45, 3)
            out["blocks"][k] = px(v[22, 22])[0].tolist()
        for k, c in self.lines_at.items():
            v = at[c["name"]].reshape(9, 60, 3)
            out["cords"][k] = px(v[4, [0, 30, 59]]).tolist()
        r = at[RECT[0]] if RECT[0] in at else None
        if r is not None:
            out["top"], out["bottom"] = px(r[r[:, 2].argmax()])[0].tolist(), px(r[r[:, 2].argmin()])[0].tolist()
        return out


def main(path, i, n):
    jobs = [j for j in json.load(open(path)) if not os.path.exists(j["out"])]
    sets = sorted({(j["bands"], j["look"], json.dumps(j["cam"]["height"])) for j in jobs})
    order = sorted(jobs, key=lambda j: sets.index((j["bands"], j["look"], json.dumps(j["cam"]["height"]))))
    mine = order[int(i) * len(order) // int(n):(int(i) + 1) * len(order) // int(n)]
    key = S = None
    for j in mine:
        c = j["cam"]
        cam = wire.Cam(c["target"], c["dir"], c["height"], 200.0, shift=c.get("shift", (0, 0)))
        k = (j["bands"], j["look"], c["height"])
        if k != key:
            t = time.time()
            S, key = Torso(j["bands"], j["look"]), k
            S.start(cam)
            print("ready", k, round(time.time() - t, 1), flush=True)
        S.move(j["flex"], j["bulge"])
        S.near_far = (cam.dist - .10, cam.dist + .22)
        w, h = j["size"]
        os.makedirs(os.path.dirname(j["out"]), exist_ok=True)
        S.render(j["out"], cam, w, h, j.get("spp", 8), threads=j.get("threads", 1))
        json.dump(S.pixels(cam, w, h), open(j["out"][:-4] + ".json", "w"))


if __name__ == "__main__":
    main(*sys.argv[1:4])
