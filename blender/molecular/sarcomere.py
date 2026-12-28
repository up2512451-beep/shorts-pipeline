"""One whole sarcomere, to scale, built from real filament repeats by instancing.

--sl 2.7       sarcomere length in micrometres; filament lengths never change
--rings 7      hexagonal rings of thick filaments
--view whole | cross | overlap      [--final]
Axis = z, M-line at z = 0, Z-discs at +-sl/2. Lengths in nm, S nm per Blender unit.
"""
import numpy as np

import assembly as A
import molib as M
import pdbmesh as pm
from molib import kl

S = 100.0
THICK_HALF, THIN_LEN = 800.0, 1270.0     # nm: human values, see sources in the report
CROWN, REPEAT = 14.3, 42.9
P1 = 77.0                                # first crown from the M-line (half the bare zone)
D10_REF, SL_REF = 34.5, 2300.0           # equatorial spacing d10 at its sarcomere length
Z_WIDTH = 50.0                           # fast-fibre Z-disc
UNITS = 16                               # 16 repeats x 3 crowns = 48 of the real 49 crowns
MYBPC = range(2, 11)                     # nine C-zone stripes


def d10(sl):
    """Constant lattice volume: the lattice narrows as the sarcomere lengthens."""
    return D10_REF * np.sqrt(SL_REF / sl)


def lattice(rings, sl, trim=True):
    a = d10(sl) * 2 / np.sqrt(3)         # thick-to-thick distance
    e1, e2 = np.array([a, 0]), np.array([a / 2, a * np.sqrt(3) / 2])
    hexes = [(i, j) for i in range(-rings, rings + 1) for j in range(-rings, rings + 1)
             if abs(i + j) <= rings]
    thick = np.array([i * e1 + j * e2 for i, j in hexes])
    tri = {}
    for i, j in hexes:                   # thin filaments sit at the trigonal points
        for u in (e1 + e2, 2 * e2 - e1, e2 - 2 * e1, -e1 - e2, e1 - 2 * e2, 2 * e1 - e2):
            p = i * e1 + j * e2 + u / 3
            tri[tuple(np.round(p, 2))] = p
    thin = np.array(list(tri.values()))
    if trim:                             # drop outer thin filaments so the bundle face shows thick ones
        near = (np.linalg.norm(thin[:, None] - thick[None], axis=2) < 1.05 * a / np.sqrt(3)).sum(1)
        thin = thin[near == 3]
    return thick, thin, a


def parts(fog, sigma, tris, quiet=False):
    """Meshes of the repeating units."""
    th = A.thick()
    # at whole-sarcomere scale pale regulatory proteins wash out the actin blue
    tm, tn = ("actin_alt", "actin_alt") if quiet else ("tropomyosin", "troponin_c")
    cat = lambda cs: np.vstack([c.xyz for c in cs])
    win = lambda x: x[(x[:, 2] > -6.0) & (x[:, 2] < REPEAT)]   # overlap hides the joins
    p = lambda role, xyz, n: (*M.surf(xyz, sigma, n), M.protein(role, fog=fog))
    heads = [p("heads", cat(th["heads"]), tris), p("light", cat(th["light"]), tris // 2),
             p("tails", cat(th["s2"]), tris // 5)]
    core = [p("tails", win(cat(th["tails"])), tris // 2), p("titin", cat(th["titin"]), tris // 3)]
    r = A.thin("on")[0]
    thin = [p("actin", cat(r["actin"]), tris // 2), p(tm, cat(r["tropomyosin"]), tris // 3),
            p(tn, cat(r["troponin_t"] + r["troponin_i"] + r["troponin_c"]), tris // 4)]
    return {"heads": M.mesh("heads", heads, S), "core": M.mesh("core", core, S),
            "mybpc": M.mesh("mybpc", [p("mybpc", cat(th["mybpc"]), tris // 5)], S),
            "thin": M.mesh("thin", thin, S)}


def rod(name, length, radius, mat):
    """Capsule along x, centred: M-bridges and alpha-actinin stand-ins."""
    xyz = np.array([[x, 0, 0] for x in np.linspace(-length / 2, length / 2, 40)])
    n, k = 40, 8
    v = [(x[0], radius * np.cos(2 * np.pi * i / k), radius * np.sin(2 * np.pi * i / k))
         for x in xyz for i in range(k)]
    f = [(a * k + i, a * k + (i + 1) % k, (a + 1) * k + (i + 1) % k) for a in range(n - 1) for i in range(k)]
    f += [(a * k + i, (a + 1) * k + (i + 1) % k, (a + 1) * k + i) for a in range(n - 1) for i in range(k)]
    return M.mesh(name, [(np.array(v), np.array(f), mat)], S)


class Placer:
    """Collects instance rows. half = -1 keeps the canonical direction (M-line = +z),
    half = +1 flips it by turning 180 degrees about x."""

    def __init__(self, zwin):
        self.rows, self.zwin = {}, zwin

    def put(self, kind, xy, z, az, half):
        if not (self.zwin[0] <= z * -half <= self.zwin[1]):
            return
        pos = (xy[0], xy[1], z if half < 0 else -z)
        rot = (0.0, 0.0, az) if half < 0 else (np.pi, 0.0, az)
        self.rows.setdefault(kind, []).append((*pos, *rot))


def build(sl_um, rings, zwin=(-1e9, 1e9), fog=None, sigma=0.7, tris=9000, seed=3, quiet=False):
    sl = sl_um * 1000
    rng = np.random.default_rng(seed)
    thick, thin, a = lattice(rings, sl)
    me = parts(fog, sigma, tris, quiet)
    P = Placer(zwin)
    top = -P1 - 31.7                      # origin of the unit whose innermost crown is P1
    for xy in thick:
        turn = np.radians(60.0) * rng.integers(0, 2)      # 0/60 degree superlattice disorder
        for h in (-1, 1):
            for u in range(-3, UNITS + 1):                # -3..-1 bare zone, last = tapered tip
                z = top - u * REPEAT
                if z > 0:
                    continue
                P.put("core", xy, z, turn, h)
                if 0 <= u < UNITS:
                    P.put("heads", xy, z, turn, h)
                    if u in MYBPC:
                        P.put("mybpc", xy, z, turn, h)
    # thin filaments: 33 repeats of 14 subunits, twisting by the repeat angle
    _, T, rise, twist = A.thin("on")
    dz, da = T[2, 3], np.arctan2(T[1, 0], T[0, 0])
    n = int(round(THIN_LEN / dz))
    clash = 2 * THIN_LEN > sl             # opposite thin filaments meet: side-step 5 nm each
    for xy in thin:
        az0, side = rng.uniform(0, 2 * np.pi), rng.uniform(0, 2 * np.pi)
        for h in (-1, 1):
            off = 5.0 * h * np.array([np.cos(side), np.sin(side)]) if clash else np.zeros(2)
            for k in range(n):
                P.put("thin", xy + off, -sl / 2 + k * dz, az0 + k * da, h)
    for kind, rows in P.rows.items():
        r = np.array(rows)
        M.instance(kind, me[kind], r[:, :3], r[:, 3:], S)
    extras(sl, thick, thin, a, zwin, fog, rng)
    print({k: len(v) for k, v in P.rows.items()}, "thick", len(thick), "thin", len(thin), "a %.1f nm" % a)
    return a


def extras(sl, thick, thin, a, zwin, fog, rng):
    """Z-discs, M-bridges and I-band titin: schematic, not from atomic models."""
    both = zwin[0] < -1e8
    if both or zwin[1] > -30:             # M-bridges at 0 and +-22 nm (M1, M4)
        rows = [((*((p + q) / 2), z), np.arctan2(*(q - p)[::-1]))
                for i, p in enumerate(thick) for q in thick[i + 1:]
                if np.linalg.norm(p - q) < 1.05 * a for z in (-22.0, 0.0, 22.0)]
        M.instance("mbridge", rod("mb", a - 12, 2.0, M.protein("mline", fog=fog)),
                   [r[0] for r in rows], [(0, 0, r[1]) for r in rows], S)
    if both:
        b = a / np.sqrt(3)
        rows = []
        for i, p in enumerate(thin):      # tilted alpha-actinin links between thin filaments
            for q in thin[i + 1:]:
                if np.linalg.norm(p - q) < 1.05 * b:
                    for lay in (-0.3, 0.0, 0.3):
                        sgn = rng.choice((-1, 1))
                        for s in (-1, 1):
                            rows.append((*((p + q) / 2), s * sl / 2 + lay * Z_WIDTH,
                                         0, sgn * 0.5, np.arctan2(*(q - p)[::-1])))
        r = np.array(rows)
        M.instance("actinin", rod("aa", 33, 2.6, M.protein("zdisc", fog=fog)), r[:, :3], r[:, 3:], S)
        slab(sl, thin, a, fog)
        lines = []
        gap = sl / 2 - THICK_HALF
        amp = 5.0 * np.clip((3400 - sl) / 1400, 0, 1)     # slack coils flatten with stretch
        for xy in thick:
            for s in (-1, 1):
                for k in range(6):        # six titins per half thick filament
                    ph = np.pi * k / 3 + 0.3
                    t = np.linspace(0, 1, 40)
                    r = 7.0 + 6.0 * t
                    w = amp * np.sin(np.pi * t)
                    x = xy[0] + r * np.cos(ph) + w * np.cos(t * 50 + k)
                    y = xy[1] + r * np.sin(ph) + w * np.sin(t * 50 + k)
                    z = s * (THICK_HALF - 15 + t * (gap + 15))
                    lines.append(np.c_[x, y, z])
        M.tube("titin_I", lines, 1.0, M.protein("titin", fog=fog, color="#64748B"), S, res=1)


def slab(sl, thin, a, fog):
    """Dense Z-disc body: blended blobs around every thin filament end."""
    g = np.linspace(-0.5, 0.5, 5) * (Z_WIDTH - 10)
    ang = np.arange(6) * np.pi / 3
    ring = np.vstack([[0, 0]] + [[a * 0.2 * np.cos(t), a * 0.2 * np.sin(t)] for t in ang])
    pts = np.array([(*(p + q), z) for p in thin for q in ring for z in g])
    pts = pts + np.random.default_rng(1).normal(0, 1.5, pts.shape)
    v, f, _, _ = pm.marching_cubes(*_grid(pts, 4.5, 3.0))
    v = v * 3.0 + pts.min(0) - 20
    v, f = M.decimated(v, f[:, ::-1], 60000)
    me = M.mesh("zslab", [(v, f, M.protein("zdisc", fog=fog, roughness=0.6))], S)
    for s in (-1, 1):
        M.add(me, pm.rigid(t=(0, 0, s * sl / 2)), S)


def _grid(pts, sig, vox):
    lo = pts.min(0) - 20
    n = np.ceil((pts.max(0) + 20 - lo) / vox).astype(int) + 1
    grid = np.zeros(n, np.float32)
    np.add.at(grid, tuple(np.round((pts - lo) / vox).astype(int).T), 1.0)
    grid = pm.gaussian_filter(grid, sig / vox)
    return grid, 0.18 * grid.max()


def main():
    sl, rings, view = M.arg("sl", 2.7), M.arg("rings", 7), M.arg("view", "whole")
    w, h, spp = M.final()
    sc = kl.reset()
    kl.setup_render(sc, w, h, spp)
    if view == "whole":
        a = build(sl, rings, quiet=True)
        for z in (-9, 0, 9):             # three light banks along the long axis
            M.lights(sc, (0, 0, z), 5.0, rim_gain=0.6)
        cam = kl.add_camera(sc, (26, -85, 17), (0, 0, 0), M.arg("lens", 88))
        cam.data.clip_end = 500
        M.render(sc, "sarcomere_%.1f" % sl)
    elif view == "hero":                 # low three-quarter view along the bundle
        build(sl, rings, quiet=True, sigma=0.5, tris=24000, fog=(26, 52))
        for z in (-9, 0, 9):
            M.lights(sc, (0, 0, z), 5.0, rim_gain=0.6)
        kl.add_camera(sc, (13, -22, -17), (0.6, 0, -2.5), 62).data.clip_end = 500
        M.render(sc, "sarcomere_hero")
    else:                                # cut through the overlap zone, seen from above
        build(sl, rings, zwin=(-560.0, -330.0), fog=(15.5, 21), sigma=0.4, tris=36000)
        M.lights(sc, (0, 0, -3.2), 3.0, rim="white", rim_gain=0.35)
        kl.add_camera(sc, (0, -5.5, 10.5), (0, 0.0, -3.7), 104)
        M.render(sc, "lattice_cross")


if __name__ == "__main__":
    main()
