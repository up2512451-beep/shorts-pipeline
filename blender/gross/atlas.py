"""Named-anatomy loader for Kinetic Lab, built on the Z-Anatomy atlas (BodyParts3D).

    import atlas
    atlas.build_cache("arm")                    # once per region, a few seconds
    parts = atlas.load("arm", side="r")         # {"Brachialis muscle": object, ...}

The cached meshes are in world metres (Z up, body faces -Y), unparented, smooth
shaded, and carry these extra attributes:
  tendon  (point float)   0 = red muscle, 1 = tendon, blurred over a few mm
  fibre   (point vector)  unit tangent of the muscle's line of action
  fco     (point vector)  constant along each fibre, metres: noise on it draws striations
  along   (point float)   distance along the fibre, metres
  s       (point float)   0..1 position from the top to the bottom end
Spindle muscles take their fibres from a curved centreline. Broad, fan-shaped
muscles (FANS) take them from a heat-flow field between origin and insertion.
Object property "kind" is one of muscle, tendon, bone, cartilage, fascia.
The atlas marks tendon per face through its material slots, which is where
`tendon` comes from. Atlas scripts are never enabled.
"""
import os
import bpy
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

ATLAS = "/home/user/anat/z/Z-Anatomy/Startup.blend"
CACHE = "/home/user/anat/cache"

_FOOT = ["Calcaneus", "Talus", "Navicular bone", "Cuboid bone", "Medial cuneiform bone",
         "Intermediate cuneiform bone", "Lateral cuneiform bone"] + \
        [f"{n} metatarsal bone" for n in ("First", "Second", "Third", "Fourth", "Fifth")] + \
        [f"{p} phalanx of {n} finger of foot" for p in ("Proximal", "Middle", "Distal")
         for n in ("first", "second", "third", "fourth", "fifth")]
_HAND = ["Capitate bone", "Hamate bone", "Lunate bone", "Scaphoid bone", "Triquetrum bone", "Pisiform bone",
         "Trapezium bone", "Trapezoid bone"] + \
        [f"{n} metacarpal bone" for n in ("First", "Second", "Third", "Fourth", "Fifth")] + \
        [f"{p} phalanx of {n} finger of hand" for p in ("Proximal", "Middle", "Distal")
         for n in ("first", "second", "third", "fourth", "fifth")]
_RIBS = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth",
         "Eleventh", "Twelfth"]

REGIONS = {
    "thigh": ["Long head of biceps femoris", "Short head of biceps femoris", "Semitendinosus muscle",
              "Semimembranosus muscle", "Gluteus maximus muscle", "Gluteus medius muscle", "Rectus femoris muscle",
              "Vastus lateralis muscle", "Vastus medialis muscle", "Vastus intermedius muscle", "Sartorius muscle",
              "Gracilis muscle", "Adductor magnus", "Adductor longus", "Adductor brevis", "Pectineus muscle",
              "Tensor fasciae latae", "Iliotibial tract", "Iliacus muscle", "Psoas major",
              "Femur", "Patella", "Hip bone", "Sacrum", "Coccyx"],
    "calf": ["Medial head of gastrocnemius", "Lateral head of gastrocnemius", "Soleus muscle", "Calcaneal tendon",
             "Plantaris muscle", "Popliteus muscle", "Tibialis anterior muscle", "Tibialis posterior muscle",
             "Fibularis longus muscle", "Fibularis brevis muscle", "Extensor digitorum longus",
             "Tendon of extensor digitorum longus", "Extensor hallucis longus", "Flexor digitorum longus",
             "Flexor hallucis longus", "Tibia", "Fibula", "Medial meniscus", "Lateral meniscus",
             "Fibular collateral ligament", "Superficial part of tibial collateral ligament", "Interosseous membrane of leg"] + _FOOT,
    "arm": ["Long head of biceps brachii", "Short head of biceps brachii", "Brachialis muscle",
            "Coracobrachialis muscle", "Long head of triceps brachii", "Lateral head of triceps brachii",
            "Medial head of triceps brachii", "Anconeus muscle", "Brachioradialis muscle",
            "Extensor carpi radialis longus", "Extensor carpi radialis brevis", "Superficial head of pronator teres",
            "Deep head of pronator teres", "Flexor carpi radialis", "Palmaris longus muscle",
            "Humeral head of flexor carpi ulnaris", "Ulnar head of flexor carpi ulnaris",
            "Humero-ulnar head of flexor digitorum superficialis", "Radial head of flexor digitorum superficialis",
            "Flexor digitorum profundus", "Extensor digitorum", "Extensor digiti minimi",
            "Humeral head of extensor carpi ulnaris", "Ulnar head of extensor carpi ulnaris", "Supinator",
            "Humerus", "Radius", "Ulna", "Interosseous membrane of forearm"] + _HAND,
    "shoulder": ["Clavicular head of pectoralis major muscle", "Sternocostal head of pectoralis major muscle",
                 "(Abdominal part of pectoralis major muscle)", "Pectoralis minor muscle",
                 "Clavicular part of deltoid muscle", "Acromial part of deltoid muscle",
                 "Scapular spinal part of deltoid muscle", "Supraspinatus muscle", "Infraspinatus muscle",
                 "Teres major muscle", "Teres minor muscle", "Subscapularis muscle", "Latissimus dorsi muscle",
                 "Serratus anterior muscle", "Ascending part of trapezius muscle", "Descending part of trapezius muscle",
                 "Transverse part of trapezius muscle", "Subclavius muscle", "Sternocleidomastoid muscle",
                 "Rectus abdominis muscle", "External abdominal oblique muscle", "External intercostal muscles",
                 "Scapula", "Clavicle", "Manubrium of sternum", "Body of sternum", "Xiphoid process"] +
                [f"{r} rib" for r in _RIBS] +
                [f"Costal cartilage of {r.lower()} rib" for r in _RIBS[:10]],
}

# broad muscles: (origin bones, insertion bones); "midline" is the plane x = 0
_LINEA = ("midline",)
FANS = {
    "Sternocostal head of pectoralis major muscle": (("Manubrium of sternum", "Body of sternum"), ("Humerus",)),
    "(Abdominal part of pectoralis major muscle)": (_LINEA, ("Humerus",)),
    "Clavicular head of pectoralis major muscle": (("Clavicle",), ("Humerus",)),
    "Clavicular part of deltoid muscle": (("Clavicle",), "low"),
    "Acromial part of deltoid muscle": (("Scapula",), "low"),
    "Scapular spinal part of deltoid muscle": (("Scapula",), "low"),
    "Latissimus dorsi muscle": (_LINEA, ("Humerus",)),
    "Serratus anterior muscle": ("front", ("Scapula",)),
    "Ascending part of trapezius muscle": (_LINEA, ("Scapula",)),
    "Transverse part of trapezius muscle": (_LINEA, ("Scapula",)),
    "Descending part of trapezius muscle": (_LINEA, ("Clavicle", "Scapula")),
    "Infraspinatus muscle": ("medial", ("Humerus",)),
    "Subscapularis muscle": ("medial", ("Humerus",)),
    "External abdominal oblique muscle": ("lateral_high", "medial_low"),
    "Gluteus maximus muscle": (("Sacrum", "Coccyx", "Hip bone"), "lateral_low"),
    "Gluteus medius muscle": ("high", "low"),
}

_FASCIA = ("Iliotibial", "membrane", "meniscus")
_TENDON = ("Calcaneal tendon", "ligament", "Tendon of")


_BONES = {"Femur", "Patella", "Hip bone", "Sacrum", "Coccyx", "Tibia", "Fibula", "Calcaneus", "Talus", "Humerus",
          "Radius", "Ulna", "Scapula", "Clavicle", "Manubrium of sternum", "Body of sternum", "Xiphoid process"}


def _kind(name, mats):
    if "ostal cartilage" in name or "meniscus" in name:
        return "cartilage"
    if any(k in name for k in _FASCIA):
        return "fascia"
    if any(k in name for k in _TENDON):
        return "tendon"
    return "bone" if name in _BONES or any(k in name for k in (" bone", "phalanx", " rib")) else "muscle"


def adjacency(mesh):
    e = np.empty(len(mesh.edges) * 2, np.int32)
    mesh.edges.foreach_get("vertices", e)
    e = e.reshape(-1, 2)
    n = len(mesh.vertices)
    i, j = np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]]
    a = coo_matrix((np.ones(len(i)), (i, j)), (n, n)).tocsr()
    return diags(1 / np.maximum(np.asarray(a.sum(1)).ravel(), 1)) @ a


def coords(mesh):
    v = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get("co", v)
    return v.reshape(-1, 3).astype(float)


def centreline(v, bins=24, smooth=2.0):
    """Line of action: PCA axis, slice centroids along it, re-sliced by nearest point."""
    c = v.mean(0)
    axis = np.linalg.svd(v - c, full_matrices=False)[2][0]
    if axis[2] > 0:
        axis = -axis                                    # run from top to bottom
    t = (v - c) @ axis
    s = (t - t.min()) / max(np.ptp(t), 1e-9)
    grid = np.linspace(0, 1, bins)
    for _ in range(3):
        w = np.exp(-0.5 * ((s[:, None] - grid) * (bins - 1) / smooth) ** 2) + 1e-9
        line = (w.T @ v) / w.sum(0)[:, None]
        # extend the ends, which Gaussian averaging pulls inward
        seg = np.linalg.norm(np.diff(line, axis=0), axis=1)
        arc = np.r_[0, np.cumsum(seg)]
        fine = np.linspace(0, arc[-1], 200)
        pts = np.stack([np.interp(fine, arc, line[:, k]) for k in range(3)], 1)
        idx = cKDTree(pts).query(v)[1]
        tan = np.gradient(pts, axis=0)
        tan /= np.linalg.norm(tan, axis=1)[:, None]
        a = fine[idx] + np.einsum("ij,ij->i", v - pts[idx], tan[idx])   # unclamped past the ends
        s = (a - a.min()) / max(np.ptp(a), 1e-9)
    return pts, tan, idx, a, s


def _end_score(v, spec, bones):
    """Small where a vertex is likely to belong to that attachment."""
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]
    named = {"low": z, "high": -z, "medial": x, "lateral": -x, "front": y,
             "lateral_high": -x - 0.5 * z, "medial_low": x + 0.5 * z, "lateral_low": z - 2 * x}
    if isinstance(spec, str):
        return named[spec]
    if spec == _LINEA:
        return x
    side = np.sign(v[:, 0].mean())
    pts = np.concatenate([b[(b[:, 0] * side) > -0.03] for b in (bones[n] for n in spec)])
    return cKDTree(pts).query(v)[0]


def fan_fibres(me, v, spec, bones, q=0.05):
    """Heat flow from origin to insertion; every vertex inherits the origin point its streamline starts at."""
    from scipy.sparse.linalg import spsolve
    n = len(v)
    e = np.empty(len(me.edges) * 2, np.int32)
    me.edges.foreach_get("vertices", e)
    e = e.reshape(-1, 2)
    i, j = np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]]
    d = np.maximum(np.linalg.norm(v[i] - v[j], axis=1), 1e-5)
    W = coo_matrix((1 / d ** 2, (i, j)), (n, n)).tocsr()
    fix = np.full(n, np.nan)
    for val, sp in ((0.0, spec[0]), (1.0, spec[1])):
        sc = _end_score(v, sp, bones)
        fix[sc <= np.quantile(sc, q)] = val
    free = np.isnan(fix)
    L = diags(np.asarray(W.sum(1)).ravel() * (1 + 1e-6)) - W
    phi = np.where(free, 0, fix)
    rhs = -(L @ phi)[free] + 1e-6 * 0.5 * np.asarray(W.sum(1)).ravel()[free]
    phi[free] = spsolve(L[free][:, free].tocsc(), rhs)
    order = np.argsort(phi)
    foot, along = v.copy(), np.zeros(n)
    tangent = np.zeros((n, 3))
    ip, ix, w = W.indptr, W.indices, W.data
    for a in order:
        nb = ix[ip[a]:ip[a + 1]]
        g = phi[a] - phi[nb]
        dv = v[a] - v[nb]
        ln = np.linalg.norm(dv, axis=1) + 1e-9
        tangent[a] = ((g / ln ** 2)[:, None] * dv).sum(0)
        if fix[a] == 0:
            continue
        up = g > 0
        if up.any():
            c = (g[up] / ln[up]) ** 3                # favour the neighbour most directly upstream
            c /= c.sum() + 1e-30
            foot[a] = c @ foot[nb[up]]
            along[a] = c @ (along[nb[up]] + ln[up])
    tangent /= np.linalg.norm(tangent, axis=1)[:, None] + 1e-12
    return foot, along, tangent, phi


def _annotate(obj, base, bones):
    me = obj.data
    v = coords(me)
    n = len(v)
    names = [m.name.split(".")[0] if m else "" for m in me.materials]
    kind = _kind(base, names)
    obj["kind"] = kind
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    ten, cnt = np.zeros(n), np.zeros(n)
    for p in me.polygons:
        k = bool(names) and names[p.material_index] in ("Tendon", "Cartilage")
        for i in p.vertices:
            ten[i] += k
            cnt[i] += 1
    ten /= np.maximum(cnt, 1)
    if kind == "tendon":
        ten[:] = 1
    A = adjacency(me)
    for _ in range(6):
        ten = 0.5 * ten + 0.5 * (A @ ten)
    if base in FANS:
        fco, along, tangent, s = fan_fibres(me, v, FANS[base], bones)
    else:
        pts, T, idx, along, s = centreline(v)
        tangent = T[idx]
        U = np.zeros_like(T)                        # parallel-transported frame: no twist
        u = np.cross(T[0], [0.0, 1.0, 0.1])
        for k in range(len(T)):
            u = u - T[k] * (u @ T[k])
            u /= np.linalg.norm(u)
            U[k] = u
        d = v - pts[idx]
        ang = np.arctan2(np.einsum("ij,ij->i", d, np.cross(T, U)[idx]), np.einsum("ij,ij->i", d, U[idx]))
        R = np.quantile(np.linalg.norm(d, axis=1), 0.75)
        fco = np.stack([R * np.cos(ang), R * np.sin(ang), np.zeros(n)], 1)
    for name, typ, data in (("tendon", "FLOAT", ten), ("s", "FLOAT", s), ("along", "FLOAT", along),
                            ("fibre", "FLOAT_VECTOR", tangent), ("fco", "FLOAT_VECTOR", fco)):
        at = me.attributes.new(name, typ, "POINT")
        at.data.foreach_set("value" if typ == "FLOAT" else "vector", np.asarray(data, np.float32).ravel())


def build_cache(region, force=False):
    """Extract one region (both sides) from the 306 MB atlas into a small .blend."""
    path = f"{CACHE}/{region}.blend"
    if os.path.exists(path) and not force:
        return path
    os.makedirs(CACHE, exist_ok=True)
    keep = set(bpy.data.objects)
    with bpy.data.libraries.load(ATLAS, link=False) as (src, dst):
        have = set(src.objects)
        want, missing = [], []
        need = {b for n in REGIONS[region] if n in FANS for sp in FANS[n] if isinstance(sp, tuple) for b in sp}
        helpers = [n + x for n in need for x in (".l", ".r", "") if n + x in have]
        for n in REGIONS[region]:
            hit = [x for x in (n + ".l", n + ".r", n) if x in have]
            want += hit
            if not hit:
                missing.append(n)
        dst.objects = list(dict.fromkeys(want + helpers))
    if missing:
        print("not in atlas:", missing)
    got = [o for o in dst.objects if o.type == "MESH"]
    tmp = bpy.data.scenes.new("_extract")
    for o in got:
        tmp.collection.objects.link(o)
    for vl in tmp.view_layers:
        vl.update()
    dg = tmp.view_layers[0].depsgraph
    bones = {}
    for o in got:
        b = o.name[:-2] if o.name[-2:] in (".l", ".r") else o.name
        if _kind(b, []) == "bone":
            v = coords(o.data)
            m = np.array(o.matrix_world)
            bones.setdefault(b, []).append(v @ m[:3, :3].T + m[:3, 3])
    bones = {k: np.concatenate(x) for k, x in bones.items()}
    out = set()
    for o in got:
        if o.name not in want:
            continue
        mw = o.matrix_world.copy()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)) if o.modifiers else o.data.copy()
        me.transform(mw)
        if mw.determinant() < 0:
            me.flip_normals()
        name = o.name
        o.name = name + "__src"
        new = bpy.data.objects.new(name, me)
        me.name = name
        _annotate(new, name[:-2] if name[-2:] in (".l", ".r") else name, bones)
        me.materials.clear()
        out.add(new)
    bpy.data.libraries.write(path, out, compress=True, fake_user=False)
    for o in set(bpy.data.objects) - keep:
        bpy.data.objects.remove(o)
    bpy.data.scenes.remove(tmp)
    return path


def load(*regions, side="r", names=None, skip=(), keep=None, subdiv=1, coarse_edge=0.0035, scene=None):
    """Link parts into the scene. Subdivides only meshes whose mean edge exceeds coarse_edge metres.

    names: optional list of base names to keep; keep: optional test (full name, region). Returns {base name: object}, sides
    other than `side` are skipped (side="lr" keeps both and returns full names).
    """
    scene = scene or bpy.context.scene
    parts = {}
    for region in regions:
        path = build_cache(region)
        with bpy.data.libraries.load(path, link=False) as (src, dst):
            pick = []
            for n in src.objects:
                sfx = n[-1] if n[-2:] in (".l", ".r") else ""
                base = n[:-2] if sfx else n
                if (sfx and sfx not in side) or (names and base not in names) or base in skip or \
                        (keep and not keep(n, region)):
                    continue
                pick.append(n)
            dst.objects = list(pick)
        for want, o in zip(pick, dst.objects):
            scene.collection.objects.link(o)
            key = want if side == "lr" else (want[:-2] if want[-2:] in (".l", ".r") else want)
            parts[key] = o
            me = o.data
            ev = coords(me)
            e = np.empty(len(me.edges) * 2, np.int32)
            me.edges.foreach_get("vertices", e)
            e = e.reshape(-1, 2)
            if subdiv and np.linalg.norm(ev[e[:, 0]] - ev[e[:, 1]], axis=1).mean() > coarse_edge:
                m = o.modifiers.new("smooth", "SUBSURF")
                m.levels = m.render_levels = subdiv
    return parts


def volume_cm3(mesh_or_v, tris=None):
    """Signed-tetrahedra volume in cm3; exact for closed meshes."""
    if tris is None:
        me = mesh_or_v
        me.calc_loop_triangles()
        v = coords(me)
        tris = np.array([t.vertices for t in me.loop_triangles])
    else:
        v = mesh_or_v
    v = v - v.mean(0)
    a, b, c = v[tris[:, 0]], v[tris[:, 1]], v[tris[:, 2]]
    return float(np.einsum("ij,ij->i", a, np.cross(b, c)).sum() / 6 * 1e6)


def islands(mesh):
    A = adjacency(mesh)
    return connected_components(A, directed=False)[0]


if __name__ == "__main__":
    import sys, time
    for r in sys.argv[1:] or REGIONS:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        t = time.time()
        p = build_cache(r, force=True)
        t1 = time.time() - t
        bpy.ops.wm.read_factory_settings(use_empty=True)
        t = time.time()
        d = load(r)
        print(f"{r}: built {t1:.1f}s, {os.path.getsize(p)/1e6:.1f} MB, loaded {len(d)} parts in {time.time()-t:.2f}s")
        print("  kinds:", {k: sum(o['kind'] == k for o in d.values()) for k in ("muscle", "tendon", "bone", "cartilage", "fascia")})
