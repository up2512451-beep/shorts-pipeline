"""Geometry and materials shared by the muscle scenes. Pure numpy until make_mesh()."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np
import bpy
import kl_common as kl

# ---------- 2D cross-sections ----------

def ellipse(rx=1.0, ry=1.0, n=64, wobble=0.0, seed=0):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    r = np.ones(n)
    rng = np.random.default_rng(seed)
    for k in (2, 3, 4):
        r += wobble / k * np.cos(k * t + rng.uniform(0, 6.28))
    return np.c_[rx * r * np.cos(t), ry * r * np.sin(t)]


def _clip(poly, p, n):
    """Keep the part of a convex polygon where (x-p).n <= 0."""
    d = (poly - p) @ n
    out = []
    for i in range(len(poly)):
        j = (i + 1) % len(poly)
        if d[i] <= 0:
            out.append(poly[i])
        if (d[i] < 0) != (d[j] < 0) and d[i] != d[j]:
            out.append(poly[i] + (poly[j] - poly[i]) * d[i] / (d[i] - d[j]))
    return np.array(out) if len(out) > 2 else np.zeros((0, 2))


def area_centroid(p):
    q = np.roll(p, -1, 0)
    c = p[:, 0] * q[:, 1] - q[:, 0] * p[:, 1]
    a = c.sum() / 2
    return abs(a), ((p + q) * c[:, None]).sum(0) / (6 * a)


def cells(boundary, n, seed=0, relax=3):
    """Tightly packed convex cells in a convex outline: Voronoi, partly Lloyd relaxed.
    Few relax steps keep the size variation real fibres have."""
    rng = np.random.default_rng(seed)
    lo, hi = boundary.min(0), boundary.max(0)
    nxt = np.roll(boundary, -1, 0)
    e = nxt - boundary
    normals = np.c_[e[:, 1], -e[:, 0]]
    pts = []
    while len(pts) < n:
        p = rng.uniform(lo, hi)
        if (((p - boundary) * normals).sum(1) < 0).all():
            pts.append(p)
    pts = np.array(pts)
    for it in range(relax + 1):
        polys = []
        for i, p in enumerate(pts):
            poly = boundary
            for j in np.argsort(((pts - p) ** 2).sum(1))[1:22]:
                poly = _clip(poly, (p + pts[j]) / 2, pts[j] - p)
            polys.append(poly)
        if it < relax:
            pts = np.array([area_centroid(q)[1] for q in polys])
    return polys


def soften(poly, inset, n=24, roundness=3):
    """Shrink by a fixed gap, round the corners, resample to n points."""
    c = area_centroid(poly)[1]
    p = poly
    q = np.roll(poly, -1, 0)
    for a, b in zip(poly, q):
        e = b - a
        L = np.hypot(*e)
        if L < 1e-9:
            continue
        nrm = np.array([e[1], -e[0]]) / L
        p = _clip(p, a - nrm * inset, nrm)
        if len(p) < 3:
            return None
    for _ in range(roundness):
        r = np.roll(p, -1, 0)
        p = np.stack([p * .78 + r * .22, p * .22 + r * .78], 1).reshape(-1, 2)
    ang = np.unwrap(np.arctan2(*(p - c).T[::-1]))
    rad = np.hypot(*(p - c).T)
    if ang[-1] < ang[0]:
        ang, rad = ang[::-1], rad[::-1]
    t = np.linspace(0, 2 * np.pi, n, endpoint=False) + ang[0]
    r = np.interp(t, np.r_[ang, ang[0] + 2 * np.pi], np.r_[rad, rad[0]])
    return c + np.c_[r * np.cos(t), r * np.sin(t)]

# ---------- paths and sweeps ----------

class Path:
    """A curve with a twist-free frame. u runs 0..1."""
    def __init__(self, pts, up=(0, 0, 1.0), n=160):
        P = np.array(pts, float)
        t = np.linspace(0, 1, n)[:, None]
        if len(P) == 4:
            C = (1-t)**3*P[0] + 3*(1-t)**2*t*P[1] + 3*(1-t)*t*t*P[2] + t**3*P[3]
        else:
            C = P if len(P) > 4 else P[0] + (P[-1] - P[0]) * t
        self.C = C
        T = np.gradient(C, axis=0)
        self.T = T / np.linalg.norm(T, axis=1)[:, None]
        self.len = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
        self.L = self.len[-1]
        v = np.array(up, float)
        N = []
        for k in self.T:
            v = v - k * (v @ k)
            v /= np.linalg.norm(v)
            N.append(v)
        self.N = np.array(N)                 # "up" axis of the section
        self.B = np.cross(self.N, self.T)    # sideways axis

    def at(self, s):
        f = lambda A: np.stack([np.interp(s, self.len, A[:, i]) for i in range(3)], -1)
        c = f(self.C) + np.maximum(np.asarray(s) - self.L, 0)[..., None] * self.T[-1]   # run on straight past the end
        return c, f(self.B), f(self.N), f(self.T)

    def world(self, s, xy):
        c, b, n, _ = self.at(np.array([s]))
        return c[0] + b[0] * xy[0] + n[0] * xy[1]


def sweep(path, s, loop, scale=None, offset=None, bevel=0.0, cap0=False, cap1=True):
    """Sweep a 2D loop. s: stations; scale, offset(len(s),2): per-station. Returns verts, faces, s."""
    s = np.asarray(s, float)
    scale = np.ones(len(s)) if scale is None else np.asarray(scale, float) * np.ones(len(s))
    offset = np.zeros((len(s), 2)) if offset is None else np.asarray(offset)
    if bevel:                                # rounded lip at the cut end
        c = loop.mean(0)
        k = np.array([.35, .75, 1.0])
        s = np.r_[s, s[-1] + bevel * np.array([.6, .9, 1.0])]
        sh = np.r_[np.zeros(len(scale)), k]
        rad = np.mean(np.hypot(*(loop - c).T)) * scale[-1]
        shrink = 1 - np.minimum(sh * bevel / max(rad, 1e-6), .6)
        scale = np.r_[scale, [scale[-1]] * 3]
        offset = np.r_[offset, [offset[-1]] * 3]
    else:
        shrink = np.ones(len(s))
        c = loop.mean(0)
    C, B, N, _ = path.at(s)
    n, m = len(loop), len(s)
    xy = (c + (loop[None] - c) * shrink[:, None, None]) * scale[:, None, None] + offset[:, None]
    V = C[:, None] + B[:, None] * xy[..., :1] + N[:, None] * xy[..., 1:]
    i, j = np.meshgrid(np.arange(m - 1), np.arange(n), indexing="ij")
    a, b = i * n + j, i * n + (j + 1) % n
    F = np.stack([a, b, b + n, a + n], -1).reshape(-1, 4).tolist()
    V = V.reshape(-1, 3)
    S = np.c_[xy.reshape(-1, 2), np.repeat(s, n)]      # section x, y and length: fibre-aligned texture space
    for flag, row, rev in ((cap0, 0, True), (cap1, m - 1, False)):
        if flag:                             # separate verts keep the cut edge crisp
            k0 = len(V)
            V = np.r_[V, V[row * n:row * n + n]]
            S = np.r_[S, S[row * n:row * n + n]]
            f = list(range(k0, k0 + n))
            F.append(f[::-1] if rev else f)
    return V, F, S


def join(parts):
    V, F, S, R, k = [], [], [], [], 0
    for i, (v, f, s) in enumerate(parts):
        V.append(v); S.append(s); R.append(np.full(len(v), (i * 0.61803) % 1))
        F += [[q + k for q in g] for g in f]
        k += len(v)
    return np.concatenate(V), F, np.concatenate(S), np.concatenate(R)


def make_mesh(name, parts, mat, smooth=True):
    """parts: list of sweep() results. Attributes: 's' length along, 'rnd' per part."""
    V, F, S, R = join(parts)
    me = bpy.data.meshes.new(name)
    me.from_pydata(V.tolist(), [], F)
    for key, d in (("s", S[:, 2]), ("rnd", R)):
        me.attributes.new(key, "FLOAT", "POINT").data.foreach_set("value", d.astype(np.float32))
    me.attributes.new("loc", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", S.astype(np.float32).ravel())
    if smooth:
        me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def ellipsoid(centre, axes, radii, n=10):
    """Closed ellipsoid as a (verts, faces, s) part. axes: 3 unit rows."""
    u = np.linspace(0, np.pi, n)
    v = np.linspace(0, 2 * np.pi, 2 * n, endpoint=False)
    U, W = np.meshgrid(u, v, indexing="ij")
    p = np.stack([np.cos(U), np.sin(U) * np.cos(W), np.sin(U) * np.sin(W)], -1).reshape(-1, 3)
    V = np.array(centre) + (p * np.array(radii)) @ np.array(axes)
    m = 2 * n
    F = [[i*m+j, i*m+(j+1) % m, (i+1)*m+(j+1) % m, (i+1)*m+j] for i in range(n-1) for j in range(m)]
    return V, F, p.copy()


def tube(points, radius, n=10):
    P = Path(points) if len(points) > 4 else Path(points)
    return sweep(P, np.linspace(0, P.L, max(12, len(points))), ellipse(n=n) * radius, cap0=True)

# ---------- materials ----------
MUSCLE, MUSCLE_DEEP = "#B23A48", "#5E1420"

def material(name, color, rough=.45, sss=0.0, var=0.0, bands=None, bump=0.0, bump_scale=8, stretch=1.0, bump_dist=.03, streak=0.0, **kw):
    """Principled with optional per-part value variation, bands along 's' and noise bump.
    bands: (period, [(pos, colour), ...]) repeated along the length."""
    mat = kl.principled(name, color, rough, **kw)
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    N, L = nt.nodes.new, nt.links.new
    if sss:
        bsdf.inputs["Subsurface Weight"].default_value = sss
        bsdf.inputs["Subsurface Scale"].default_value = .06
        bsdf.inputs["Subsurface Radius"].default_value = (1, .3, .2)
    out = None
    if bands:
        period, stops = bands
        a = N("ShaderNodeAttribute"); a.attribute_name = "s"
        m = N("ShaderNodeMath"); m.operation = "DIVIDE"; m.inputs[1].default_value = period
        f = N("ShaderNodeMath"); f.operation = "FRACT"
        r = N("ShaderNodeValToRGB")
        while len(r.color_ramp.elements) < len(stops):
            r.color_ramp.elements.new(.5)
        for e, (p, c) in zip(r.color_ramp.elements, stops):
            e.position = p; e.color = kl.rgba(c)
        L(a.outputs["Fac"], m.inputs[0]); L(m.outputs[0], f.inputs[0]); L(f.outputs[0], r.inputs[0])
        out = r.outputs[0]
    if var:
        a = N("ShaderNodeAttribute"); a.attribute_name = "rnd"
        mr = N("ShaderNodeMapRange")
        mr.inputs[3].default_value, mr.inputs[4].default_value = 1 - var, 1 + var
        hs = N("ShaderNodeHueSaturation"); hs.inputs["Color"].default_value = kl.rgba(color)
        L(a.outputs["Fac"], mr.inputs[0]); L(mr.outputs[0], hs.inputs["Value"])
        if out:
            L(out, hs.inputs["Color"])
        out = hs.outputs[0]
    if bump or streak:
        at = N("ShaderNodeAttribute"); at.attribute_name = "loc"
        mp = N("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1, 1, 1 / stretch)
        L(at.outputs["Vector"], mp.inputs["Vector"])
    if streak:                              # fibre-aligned light and dark streaks
        n2 = N("ShaderNodeTexNoise"); n2.inputs["Scale"].default_value = bump_scale * .6
        m2 = N("ShaderNodeMapRange"); m2.inputs[1].default_value, m2.inputs[2].default_value = .3, .7
        m2.inputs[3].default_value, m2.inputs[4].default_value = 1 - streak, 1 + streak
        h2 = N("ShaderNodeHueSaturation"); h2.inputs["Color"].default_value = kl.rgba(color)
        L(mp.outputs[0], n2.inputs["Vector"]); L(n2.outputs[0], m2.inputs[0]); L(m2.outputs[0], h2.inputs["Value"])
        if out:
            L(out, h2.inputs["Color"])
        out = h2.outputs[0]
    if out:
        L(out, bsdf.inputs["Base Color"])
    if bump:
        nz = N("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = bump_scale
        nz.inputs["Detail"].default_value = 4
        b = N("ShaderNodeBump"); b.inputs["Strength"].default_value = bump; b.inputs["Distance"].default_value = bump_dist
        L(mp.outputs[0], nz.inputs["Vector"]); L(nz.outputs[0], b.inputs["Height"]); L(b.outputs[0], bsdf.inputs["Normal"])
    return mat


def sheath_material(name, color="bone", face=.25, edge=.9, rough=.3):
    """Thin membrane: see-through face-on, milky at grazing angles."""
    mat = kl.principled(name, color, rough)
    nt = mat.node_tree
    lw = nt.nodes.new("ShaderNodeLayerWeight"); lw.inputs["Blend"].default_value = .45
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs[3].default_value, mr.inputs[4].default_value = face, edge
    nt.links.new(lw.outputs["Facing"], mr.inputs[0])
    nt.links.new(mr.outputs[0], nt.nodes["Principled BSDF"].inputs["Alpha"])
    return mat


def start(width=540, height=960, samples=24):
    sc = kl.reset()
    kl.setup_render(sc, width, height, samples, 2)
    sc.cycles.transparent_max_bounces = 8
    return sc


def render(path):
    import time
    t = time.time()
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print(f"RENDER {path} {time.time() - t:.1f}s")


def lights(c, r, key=1.0):
    """Like kl.studio_lights but brighter and warmer on the key, for wet dark-red tissue."""
    from mathutils import Vector as Vc
    sc, c = bpy.context.scene, Vc(c)
    kl.add_area(sc, c + Vc((-2.2 * r, -2.6 * r, 2.4 * r)), c, 1.4 * r, 230 * key * r * r, "#FFF1E4")
    kl.add_area(sc, c + Vc((2.8 * r, -2.4 * r, .2 * r)), c, 2.5 * r, 55 * key * r * r, "#DCEBFF")
    kl.add_area(sc, c + Vc((2.0 * r, 2.4 * r, 1.4 * r)), c, 1.2 * r, 330 * key * r * r, "ice")
    kl.add_area(sc, c + Vc((-2.4 * r, 2.0 * r, .3 * r)), c, 1.2 * r, 160 * key * r * r, "ice")
