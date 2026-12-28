"""Geometry for wireframe anatomy: BodyParts3D part -> clean surface -> contour rings + fibre lines.

Each muscle gets a smooth scalar field that runs from origin (0) to insertion (1): steady heat
flow over its own surface. Lines of equal value are cross-section rings; lines that climb the
gradient run from origin to insertion like the muscle's line of action. Nothing here depends on the camera.

    p = part("right soleus")              # cached in CACHE
    rings(p, 0.02), fibres(p, 0.008)      # lists of Line(points, normals), metres
"""
import os
import sys
from collections import namedtuple
import numpy as np
from scipy import sparse
from scipy import ndimage as ndi
from scipy.sparse import csgraph, linalg
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import bpy
import bp3d

CACHE = os.environ.get("WIRE_CACHE", "/home/user/anat/out/wire/cache")
VERSION = 6
SIZES = os.environ.get("WIRE_SIZES", "")         # e.g. accuracy/out/leg_corrected.npz; empty = raw mesh sizes
if SIZES:
    CACHE += "_" + os.path.splitext(os.path.basename(SIZES))[0]
Line = namedtuple("Line", "p n")

BONE_WORDS = ("femur", "tibia", "fibula", "patella", "talus", "calcaneus", "bone", "phalanx", "humerus", "radius", "ulna",
              "scapula", "clavicle", "sternum", "manubrium", "rib", "vertebra", "sacrum", "mandible", "maxilla", "coccyx",
              "scaphoid", "lunate", "triquetral", "pisiform", "trapezium", "trapezoid", "capitate", "hamate", "tooth", "xiphoid")
TENDON_WORDS = ("calcaneal tendon", "ligament", "retinaculum", "linea alba", "intermediate tendon", "aponeurosis")
SHEET_WORDS = ("iliotibial tract", "membrane", "disk", "cartilage")

# Broad muscles: where the lines start and end. "{s}" is right/left. Bones are matched by nearness.
# "mid" = the body's midline; (axis, sign) = the extreme of that axis, x counted outwards from the midline.
FANS = {
    "gluteus maximus": (("sacrum", "{s} hip bone"), ("{s} femur",)),
    "gluteus medius": (("z", 1), ("{s} femur",)),
    "gluteus minimus": (("z", 1), ("{s} femur",)),
    "adductor magnus": (("{s} hip bone",), ("{s} femur",)),
    "deltoid": (("{s} clavicle", "{s} scapula"), ("z", -1)),
    "clavicular part of {s} pectoralis major": (("{s} clavicle",), ("{s} humerus",)),
    "sternocostal part of {s} pectoralis major": ("mid", ("{s} humerus",)),
    "abdominal part of {s} pectoralis major": (("z", -1), ("{s} humerus",)),
    "pectoralis minor": (("z", -1), ("{s} scapula",)),
    "latissimus dorsi": ("mid", ("{s} humerus",)),
    "trapezius": ("mid", ("{s} scapula", "{s} clavicle")),
    "infraspinatus": (("x", -1), ("{s} humerus",)),
    "subscapularis": (("x", -1), ("{s} humerus",)),
    "serratus anterior": (("y", -1), ("{s} scapula",)),
    "external oblique": (("z", 1), ("z", -1)),
}


def kind_of(name):
    n = name.lower()
    if any(w in n for w in SHEET_WORDS):
        return "sheet"
    if any(w in n for w in TENDON_WORDS):
        return "tendon"
    return "bone" if any(w in n.split() for w in BONE_WORDS) else "muscle"


# ---------------------------------------------------------------- surfaces

def _arrays(me):
    me.calc_loop_triangles()
    v = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", v)
    f = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get("vertices", f)
    return v.reshape(-1, 3).astype(float), f.reshape(-1, 3)


def edges_of(f):
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1)
    return np.unique(e, axis=0)


def vertex_normals(v, f):
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    n = np.zeros_like(v)
    for k in range(3):
        np.add.at(n, f[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def _adj(n, e):
    a = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr()
    return a + a.T


def _taubin(v, e, it):
    a = _adj(len(v), e)
    d = sparse.diags(1 / np.maximum(np.asarray(a.sum(1)).ravel(), 1)) @ a
    for _ in range(it):
        v = v + 0.5 * (d @ v - v)
        v = v - 0.53 * (d @ v - v)
    return v


def make_mesh(name, v, f):
    """Mesh from arrays without building Python lists (whole bodies run to millions of corners)."""
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(v))
    me.vertices.foreach_set("co", np.asarray(v, np.float32).ravel())
    me.loops.add(len(f) * 3)
    me.loops.foreach_set("vertex_index", np.asarray(f, np.int32).ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set("loop_start", np.arange(0, len(f) * 3, 3, dtype=np.int32))
    me.update(calc_edges=True)
    return me


def _open_sheath(name, v, f):
    """The external oblique's flat tendon covers the abs; open it so the rectus shows, as anatomy plates do."""
    side = "left" if "left" in name else "right"
    rect = part(f"{side} rectus abdominis")["v"]
    out = np.abs(v[:, 0])
    lo, hi = rect[:, 2].min(), rect[:, 2].max()
    k = np.linspace(lo, hi, 40)
    i = np.digitize(rect[:, 2], k)
    edge = np.array([np.abs(rect[i == j, 0]).max() if (i == j).any() else 0 for j in range(1, 40)])
    edge = ndi.gaussian_filter1d(edge, 2)
    cut = (v[:, 1] < -0.02) & (out < np.interp(v[:, 2], k[:-1], edge, left=edge[0], right=edge[-1]) + 0.004)
    keep = ~cut
    idx = np.cumsum(keep) - 1
    return v[keep], idx[f[keep[f].all(1)]].astype(np.int32)


_shifts = {}


def _resize(name, obj):
    """Move the raw surface to the muscle sizes in SIZES (made by accuracy/correct.py for the right side; mirrored for the left)."""
    if SIZES not in _shifts:
        _shifts[SIZES] = np.load(SIZES)
    z, left = _shifts[SIZES], "left" in name.split()
    key = name.replace("left", "right") if left else name
    if f"new|{key}" not in z.files:
        return
    rest, new = z[f"rest|{key}"], z[f"new|{key}"]
    flip = np.array([-1.0, 1, 1]) if left else np.ones(3)
    v = np.empty(len(obj.data.vertices) * 3, np.float32)
    obj.data.vertices.foreach_get("co", v)
    v = v.reshape(-1, 3)
    d, i = cKDTree(rest * flip).query(v, k=8)
    w = 1 / (d + 5e-4) ** 2
    move = ((new - rest)[i] * (w / w.sum(1, keepdims=True))[..., None]).sum(1) * flip
    obj.data.vertices.foreach_set("co", (v + move).astype(np.float32).ravel())
    obj.data.update()


def _surface(name, coarse=False, smooth=25):
    """Voxel remesh (joins shells, evens the triangles), then a volume-keeping smooth."""
    obj = bp3d.load(name)
    if SIZES:
        _resize(name, obj)
    dims = np.array(obj.dimensions)
    d = np.linalg.norm(dims)
    voxel = float(np.clip(d / 110, 0.0008, 0.0026) if coarse else np.clip(d / 260, 0.0004, 0.0016))
    m = obj.modifiers.new("r", "REMESH")
    m.mode, m.voxel_size = "VOXEL", voxel
    bpy.ops.object.modifier_apply(modifier=m.name)
    v, f = _arrays(obj.data)
    e = edges_of(f)
    nc, lab = csgraph.connected_components(_adj(len(v), e), directed=False)
    if nc > 1:                                          # drop specks and inner shells
        keep = np.isin(lab, np.flatnonzero(np.bincount(lab) > 0.12 * np.bincount(lab).max()))
        idx = np.cumsum(keep) - 1
        f = idx[f[keep[f].all(1)]].astype(np.int32)
        v = v[keep]
        e = edges_of(f)
    v = _taubin(v, e, smooth)
    # light version for occlusion in other renderers
    if "external oblique" in name:
        v, f = _open_sheath(name, v, f)
    me = make_mesh("low", v, f)
    low = bpy.data.objects.new("low", me)
    bpy.context.collection.objects.link(low)
    bpy.context.view_layer.objects.active = low
    d = low.modifiers.new("d", "DECIMATE")
    d.ratio = min(1.0, 700 / len(f))
    bpy.ops.object.modifier_apply(modifier=d.name)
    lv, lf = _arrays(low.data)
    for o in (obj, low):
        bpy.data.objects.remove(o)
    return v, f, lv, lf


# ---------------------------------------------------------------- origin -> insertion field

def _far_ends(v, e, q=0.045):
    """The two far ends measured over the surface, so curved muscles (sartorius) work too."""
    w = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1)
    g = sparse.coo_matrix((w, (e[:, 0], e[:, 1])), (len(v),) * 2).tocsr()

    def far(i):
        d = csgraph.dijkstra(g, directed=False, indices=i)
        return np.where(np.isfinite(d), d, -1)
    a = int(np.argmax(far(0)))
    da = far(a)
    b = int(np.argmax(da))
    db = far(b)
    A, B = db > (1 - q) * db.max(), da > (1 - q) * da.max()
    return (A, B) if v[A, 2].mean() > v[B, 2].mean() else (B, A)


def _bone_cloud(names):
    return np.concatenate([_arrays_of(n) for n in names])


_bones = {}


def _arrays_of(n):
    if n not in _bones:
        o = bp3d.load(n, 6000)
        _bones[n] = _arrays(o.data)[0]
        bpy.data.objects.remove(o)
    return _bones[n]


def _fan_end(v, spec, side, q=0.07):
    out = -1.0 if side == "right" else 1.0
    if spec == "mid":
        score = np.abs(v[:, 0])
    elif spec[0] in ("x", "y", "z"):
        c = v[:, "xyz".index(spec[0])] * (out if spec[0] == "x" else 1)
        score = -spec[1] * c
    else:
        score = cKDTree(_bone_cloud([s.format(s=side) for s in spec])).query(v)[0]
    return score <= np.quantile(score, q)


def _field(name, v, f, e):
    side = "left" if "left" in name.split() else "right"
    spec = next((sp for k, sp in FANS.items() if k.format(s=side) in name), None)
    if spec:
        A, B = (_fan_end(v, sp, side) for sp in spec)
        B &= ~A
    else:
        A, B = _far_ends(v, e)
    n = len(v)
    a = _adj(n, e)
    L = sparse.diags(np.asarray(a.sum(1)).ravel() + 1e-9) - a
    fixed = A | B
    s = np.where(B, 1.0, 0.0)
    free = ~fixed
    s[free] = linalg.spsolve(L[free][:, free].tocsc(), -L[free][:, fixed] @ s[fixed])
    # stretch so equal steps are equal distances along the muscle
    g = np.linalg.norm(_grad(v, f, s), axis=1)
    fs = s[f].mean(1)
    ok = g > 0.02 * np.median(g[g > 1e-9])              # the held ends are flat
    fs, g = fs[ok], g[ok]
    edges = np.quantile(fs, np.linspace(0, 1, 61))
    edges = np.unique(np.concatenate([[0], edges, [1]]))
    ln = np.zeros(len(edges))
    for i in range(1, len(edges)):
        k = (fs >= edges[i - 1]) & (fs <= edges[i])
        ln[i] = ln[i - 1] + (edges[i] - edges[i - 1]) / max(np.median(g[k]) if k.any() else 1.0, 1e-3)
    return s, np.interp(s, edges, ln)


def _grad(v, f, s):
    a, b, c = (v[f[:, i]] for i in range(3))
    nn = np.cross(b - a, c - a)
    A2 = np.maximum((nn ** 2).sum(1, keepdims=True), 1e-20)
    return (s[f[:, [0]]] * np.cross(nn, c - b) + s[f[:, [1]]] * np.cross(nn, a - c) + s[f[:, [2]]] * np.cross(nn, b - a)) / A2


def part(name, force=False, coarse=False):
    """dict: v, f, n, t (metres from origin), s (0..1), g (unit direction of travel), lv/lf (light mesh), kind."""
    os.makedirs(CACHE, exist_ok=True)
    path = f"{CACHE}/{name.replace(' ', '_')}{'_c' if coarse else ''}.npz"
    if not force and os.path.exists(path):
        z = np.load(path)
        if int(z["version"]) == VERSION:
            d = {k: z[k] for k in z.files}
            d.update(name=name, kind=kind_of(name))
            return d
    v, f, lv, lf = _surface(name, coarse, 10 if coarse else 25)
    kind, e = kind_of(name), edges_of(f)
    if kind in ("muscle", "tendon"):
        s, t = _field(name, v, f, e)
    else:                                               # bones: flat slices across the long axis
        c = v - v.mean(0)
        ax = np.linalg.eigh(np.cov(c.T))[1][:, 2]
        t = c @ (ax * np.sign(ax[2] or 1))
        t = t - t.min()
        s = t / t.max()
    g = np.zeros_like(v)
    gf = _grad(v, f, t)
    for k in range(3):
        np.add.at(g, f[:, k], gf)
    g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-12)
    d = dict(v=v.astype(np.float32), f=f, n=vertex_normals(v, f).astype(np.float32), t=t.astype(np.float32),
             s=s.astype(np.float32), g=g.astype(np.float32), lv=lv.astype(np.float32), lf=lf, version=VERSION)
    np.savez(path, **d)
    d.update(name=name, kind=kind)
    return d


# ---------------------------------------------------------------- lines

def contour(v, f, n, val, level):
    """Closed/open polylines where the per-vertex value crosses `level`."""
    h = val - level
    h = np.where(h == 0, 1e-12, h)
    up = h[f] > 0
    k = up.sum(1)
    tri = f[(k == 1) | (k == 2)]
    if not len(tri):
        return []
    up = h[tri] > 0
    lone = np.where(up.sum(1) == 1, up.argmax(1), (~up).argmax(1))
    r = np.arange(len(tri))
    a, b, c = tri[r, lone], tri[r, (lone + 1) % 3], tri[r, (lone + 2) % 3]
    E = np.sort(np.concatenate([np.stack([a, b], 1), np.stack([a, c], 1)]), 1)
    ue, inv = np.unique(E, axis=0, return_inverse=True)
    inv = inv.ravel()
    w = (h[ue[:, 0]] / (h[ue[:, 0]] - h[ue[:, 1]]))[:, None]
    P = v[ue[:, 0]] * (1 - w) + v[ue[:, 1]] * w
    N = n[ue[:, 0]] * (1 - w) + n[ue[:, 1]] * w
    m = len(tri)
    nb = [[] for _ in ue]
    for i, j in zip(inv[:m].tolist(), inv[m:].tolist()):
        nb[i].append(j)
        nb[j].append(i)
    seen, out = np.zeros(len(ue), bool), []
    for st in sorted(range(len(ue)), key=lambda i: len(nb[i]) != 1):
        if seen[st]:
            continue
        chain, cur = [st], st
        seen[st] = True
        while True:
            nx = next((j for j in nb[cur] if not seen[j]), None)
            if nx is None:
                break
            seen[nx] = True
            chain.append(nx)
            cur = nx
        if len(chain) > 3:
            if chain[0] in nb[chain[-1]]:
                chain.append(chain[0])
            out.append(Line(P[chain], N[chain]))
    return out


def resample(line, step):
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line.p, axis=0), axis=1))])
    if d[-1] < step:
        return None
    x = np.linspace(0, d[-1], max(3, int(round(d[-1] / step)) + 1))
    p = np.stack([np.interp(x, d, line.p[:, i]) for i in range(3)], 1)
    n = np.stack([np.interp(x, d, line.n[:, i]) for i in range(3)], 1)
    return Line(p, n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9))


def rings(p, spacing, step=0.0015, margin=0.35):
    """Cross-section rings every `spacing` metres from origin to insertion."""
    T = float(p["t"].max())
    k = max(1, int(round(T / spacing)))
    out = []
    for i in range(k):
        for l in contour(p["v"], p["f"], p["n"], p["t"], T * (i + 0.5) / k):
            l = resample(l, step)
            if l is not None and len(l.p) * step > 0.004:
                out.append(l)
    return out


def _trace(p, tree, seeds, sign, step, s_lim):
    """March all seeds along the field together. Returns (steps, seeds, 3) points, normals and a live mask."""
    v, n, g, s = p["v"], p["n"], p["g"], p["s"]
    x, live = seeds.copy(), np.ones(len(seeds), bool)
    X, N, M = [], [], []
    for _ in range(int(1.4 * p["t"].max() / step) + 4):
        d, i = tree.query(x, k=6)
        w = 1 / (d + 1e-5)
        w /= w.sum(1, keepdims=True)
        nn = (n[i] * w[..., None]).sum(1)
        nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
        c = (v[i] * w[..., None]).sum(1)
        x = x - ((x - c) * nn).sum(1, keepdims=True) * nn          # stay on the surface
        sv = (s[i] * w).sum(1)
        live = live & ((sv < 1 - s_lim) if sign > 0 else (sv > s_lim))
        X.append(x), N.append(nn), M.append(live.copy())
        if not live.any():
            break
        dirn = (g[i] * w[..., None]).sum(1)
        dirn -= (dirn * nn).sum(1, keepdims=True) * nn
        x = x + sign * step * dirn / np.maximum(np.linalg.norm(dirn, axis=1, keepdims=True), 1e-9)
    return np.array(X), np.array(N), np.array(M)


def fibres(p, spacing, step=0.002, crowd=0.5, s_lim=0.004, min_len=0.12):
    """Lines from origin to insertion, about `spacing` apart; one stops where neighbours crowd together."""
    T, tree = float(p["t"].max()), cKDTree(p["v"])
    done_p, done_n, out, kd = np.empty((0, 3)), np.empty((0, 3)), [], None

    def clear(P, N, dist):
        if kd is None:
            return np.ones(len(P), bool)
        near = kd.query_ball_point(P, dist)
        return np.array([not len(j) or (done_n[j] @ n).max() < 0.2 for j, n in zip(near, N)])
    for frac in (0.5, 0.3, 0.7, 0.15, 0.85):
        for loop in contour(p["v"], p["f"], p["n"], p["t"], T * frac):
            ln = np.linalg.norm(np.diff(loop.p, axis=0), axis=1).sum()
            k = int(round(ln / spacing))
            if k < 2:
                continue
            l = resample(loop, ln / k)
            if l is None:
                continue
            seeds, sn = l.p[:-1], l.n[:-1]
            ok = clear(seeds, sn, 0.85 * spacing)
            seeds = seeds[ok]
            if not len(seeds):
                continue
            up, dn = _trace(p, tree, seeds, 1, step, s_lim), _trace(p, tree, seeds, -1, step, s_lim)
            order = np.argsort(-(up[2].sum(0) + dn[2].sum(0)))
            for r, j in enumerate(order[np.argsort(np.arange(len(order)) % 2, kind="stable")]):
                halves = []
                for X, N, M in (dn, up):
                    m = M[:, j]
                    P, Q = X[m, j], N[m, j]
                    good = clear(P, Q, crowd * spacing)
                    stop = len(P) if good.all() else int(np.argmin(good))
                    halves.append((P[:stop], Q[:stop]))
                P = np.concatenate([halves[0][0][::-1], halves[1][0][1:]])
                Q = np.concatenate([halves[0][1][::-1], halves[1][1][1:]])
                if len(P) * step < min_len * T or len(P) < 4:
                    continue
                out.append(Line(_smooth(P), Q))
                done_p, done_n = np.concatenate([done_p, P]), np.concatenate([done_n, Q])
                kd = cKDTree(done_p)
    return out


def _smooth(P, it=6):
    P = P.copy()
    for _ in range(it):
        P[1:-1] = 0.25 * P[:-2] + 0.5 * P[1:-1] + 0.25 * P[2:]
    return P
