"""A real muscle cut across its belly, opened to show the fascicle bundles, in the wireframe style.
The outer shape is the BodyParts3D rectus femoris. The bundles are drawn: fewer and larger than life.
    /opt/bvenv/bin/python cut.py [--draft]"""
import sys
import numpy as np
import bpy  # noqa: F401  (must come before bmesh)
import bmesh
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
import bp3d_path  # noqa: F401
import geo
import wire

NAME, N_FASC, HERO_UP = "right rectus femoris", 62, 0.021
rng = np.random.default_rng(4)


def cut_belly(p, frac):
    """Lower part of the muscle below a plane square to its long axis. Returns part, plane point, axis, two in-plane axes."""
    v = p["v"].astype(float)
    ax = np.linalg.eigh(np.cov((v - v.mean(0)).T))[1][:, 2]
    ax = ax * np.sign(ax[2])
    h = v @ ax
    level = np.quantile(h, frac)
    me = geo.make_mesh("m", v, p["f"])
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=ax * level, plane_no=ax, clear_outer=True)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    cv, cf = geo._arrays(me)
    c = cv[cv @ ax > level - 1e-5].mean(0)
    a = np.cross(ax, [0, 1, 0])
    a /= np.linalg.norm(a)
    return dict(p, v=cv, f=cf, n=geo.vertex_normals(cv, cf), lv=cv), c, ax, a, np.cross(ax, a)


def cells(poly, n):
    """Relaxed Voronoi bundles inside the cut outline, as smooth closed loops with a gap between them."""
    from skimage import measure
    lo, hi = poly.min(0) - .002, poly.max(0) + .002
    px = 0.00012
    nx, ny = ((hi - lo) / px).astype(int)
    X, Y = np.meshgrid(lo[0] + np.arange(nx) * px, lo[1] + np.arange(ny) * px)
    G = np.c_[X.ravel(), Y.ravel()]
    inside = measure.points_in_poly(G, poly).reshape(ny, nx)
    inside = ndi.binary_erosion(inside, iterations=int(.0007 / px))
    P = G[inside.ravel()]
    s = P[rng.choice(len(P), n, replace=False)]
    for _ in range(7):
        lab = cKDTree(s).query(P)[1]
        s = np.stack([np.bincount(lab, P[:, k], n) / np.bincount(lab, minlength=n) for k in (0, 1)], 1)
    L = np.full(inside.size, -1)
    L[inside.ravel()] = cKDTree(s).query(P)[1]
    L = L.reshape(ny, nx)
    out = []
    for i in range(n):
        m = ndi.gaussian_filter((ndi.binary_erosion(L == i, iterations=3)).astype(float), 5)
        cs = measure.find_contours(m, 0.5)
        if not cs:
            continue
        c = max(cs, key=len)[:, ::-1] * px + lo
        q = geo.resample(geo.Line(np.c_[c, 0 * c[:, 0]], np.c_[c, 0 * c[:, 0]] + 1), 0.0004)
        if q is not None:
            out.append(q.p[:-1, :2])
    return out


def hexagons(loop, pitch):
    from skimage import measure
    lo, hi = loop.min(0), loop.max(0)
    c = loop.mean(0)
    pts = [(x + (j % 2) * pitch / 2, y) for j, y in enumerate(np.arange(lo[1], hi[1], pitch * .866)) for x in np.arange(lo[0], hi[0], pitch)]
    return np.array(pts)[measure.points_in_poly(np.array(pts), c + (loop - c) * (1 - .62 * pitch / np.linalg.norm(loop - c, axis=1).mean()))]


def prism(name, loop, lo, hi, frame, uprights=4, dots=0.0, kinds=("ring", "fibre")):
    """A bundle: side wall, flat end, rim line, a few long lines and the ends of its fibres."""
    c, ax, a, b = frame
    k = len(loop)
    W = lambda q, h: c + np.asarray(q)[:, :1] * a + np.asarray(q)[:, 1:2] * b + h * ax
    lv, tv = W(loop, lo), W(loop, hi)
    v = np.concatenate([lv, tv, tv, [tv.mean(0)]])                  # the end has its own corners so it shades flat
    i, j = np.arange(k), (np.arange(k) + 1) % k
    f = np.concatenate([np.stack([i, j, j + k], 1), np.stack([i, j + k, i + k], 1), np.stack([i + 2 * k, j + 2 * k, np.full(k, 3 * k)], 1)])
    d = loop - loop.mean(0)
    d = d / np.linalg.norm(d, axis=1, keepdims=True)
    side = d[:, :1] * a + d[:, 1:] * b
    n = np.concatenate([side, side, np.tile(ax, (k + 1, 1))])
    ring, fib = kinds
    lines = [("rim_" + ring if ring in ("ice", "amber") else "rim", geo.Line(tv[np.r_[i, 0]] , np.tile(ax, (k + 1, 1)) * .8 + side[np.r_[i, 0]] * .2))]
    for h in np.arange(hi - .004, lo, -.004):
        lines.append((ring, geo.Line(W(loop, h)[np.r_[i, 0]], side[np.r_[i, 0]])))
    for q in np.linspace(0, k, uprights, endpoint=False).astype(int):
        z = np.linspace(lo, hi, 12)
        lines.append((fib, geo.Line(lv[q] + (z - lo)[:, None] * ax, np.tile(side[q], (12, 1)))))
    if dots:
        th = np.linspace(0, 2 * np.pi, 9)
        for q in hexagons(loop, dots):
            r = dots * .33
            lines.append(("dot_hl" if ring.startswith("hl") else "dot", geo.Line(W(q + r * np.c_[np.cos(th), np.sin(th)], hi), np.tile(ax, (9, 1)))))
    return dict(name=name, kind="muscle", v=v, f=f, n=n, lv=v, lines=lines)


def _spread(q):
    print("fibre ends on the hero bundle:", len(q))
    return q[[len(q) // 5, len(q) // 2, 4 * len(q) // 5]]


def build():
    p = geo.part(NAME)
    shell, c, ax, a, b = cut_belly(p, .56)
    frame = (c, ax, a, b)
    rim = max(geo.contour(shell["v"], shell["f"], shell["n"], shell["v"] @ ax, c @ ax - 1e-4), key=lambda l: len(l.p))
    poly = np.c_[(rim.p - c) @ a, (rim.p - c) @ b]
    loops = cells(poly, N_FASC)
    keep = lambda l: [geo.Line(l.p[s], l.n[s]) for s in np.split(np.arange(len(l.p)), np.flatnonzero(np.diff(((l.p - c) @ ax < -.0002).astype(int))) + 1) if len(s) > 3 and (l.p[s[1]] - c) @ ax < -.0002]
    L = [("fibre", q) for l in geo.fibres(p, .0021, .001) for q in keep(l)]
    h = -(shell["v"] - c) @ ax
    for z in np.arange(.006, .2, .006):
        L += [("ring", geo.resample(l, .0006)) for l in geo.contour(shell["v"], shell["f"], shell["n"], h, z) if len(l.p) > 10]
    L.append(("rim", geo.resample(rim, .0004)))
    shell["lines"] = L
    cen = np.array([l.mean(0) for l in loops])
    # the hero sits near the middle, towards the viewer; bundles step down around it
    view = np.array([.18, -1, 0])
    vv = np.array([view @ a, view @ b])
    hero = int(np.argmin(np.linalg.norm(cen - (.0035 * vv / np.linalg.norm(vv)), axis=1)))
    parts = [shell]
    for i, l in enumerate(loops):
        if i == hero:
            parts.append(prism("hero bundle", l, -.004, HERO_UP, frame, 7, .00078, ("hl_ring", "hl_fibre")))
            for j, q in enumerate(_spread(hexagons(l, .00078))):
                th = np.linspace(0, 2 * np.pi, 12, endpoint=False)
                parts.append(prism(f"fibre {j}", q + .00027 * np.c_[np.cos(th), np.sin(th)], HERO_UP - .001, HERO_UP + (.006, .011, .008)[j], frame, 2, 0, ("hl_ring", "hl_fibre")))
        else:
            behind = -(cen[i] - cen[hero]) @ vv / np.linalg.norm(vv)           # taller at the back, so nothing hides the hero
            parts.append(prism(f"bundle {i}", l, -.004, float(np.clip(.0015 + .45 * behind, .0008, .009)) + rng.uniform(0, .0012), frame, 5, .00095))
    return parts, frame


if __name__ == "__main__":
    parts, (c, ax, a, b) = build()
    hl = {"hero bundle": "amber", "fibre 0": "amber", "fibre 1": "amber", "fibre 2": "amber"}
    S = wire.Scene([], hl, extra=parts, px=dict(rim=2.4, dot=1.1, dot_hl=1.6, outline=1.8, hl_outline=3.4, hl_fibre=2.0, hl_ring=1.4),
                   alpha=dict(rim=1.0, dot=.55, dot_hl=1.0, ring=.35, fibre=.55, hl_fibre=.8, hl_ring=.4))
    cam = wire.Cam(c - ax * .002, (.18, -1, .78), .14)
    d = "--draft" in sys.argv
    S.render("/tmp/cut.png" if d else "/home/user/anat/out/wire/stills/cut.png", cam, *((540, 960, 12) if d else (1080, 1920, 32)))
