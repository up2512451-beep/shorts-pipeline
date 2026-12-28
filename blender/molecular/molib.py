"""Blender side of the molecular kit: cached low-poly surfaces, materials, instancing.

1 Blender unit = SCALE nanometres in close-ups (see each scene). Import after pdbmesh.
"""
import hashlib
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import kl_common as kl  # noqa: E402
import pdbmesh as pm  # noqa: E402

CACHE = os.environ.get("KL_MESH_CACHE", "/home/user/anat/pdb/mesh")
OUT = os.environ.get("KL_OUT", "/home/user/anat/out/molecular")

# role -> (palette name or hex, brightness note)
ROLE = {
    "actin": "ice", "actin_alt": "ice_deep", "tropomyosin": "bone",
    "troponin_t": "#64748B", "troponin_i": "#475569", "troponin_c": "white",
    "heavy": "amber", "elc": "#FCD9A0", "rlc": "#B45309",
    "heads": "amber", "light": "#FCD9A0", "tails": "#A8660F",
    "titin": "white", "mybpc": "slate", "zdisc": "slate", "mline": "bone",
}


def decimated(v, f, tris):
    """Collapse-decimate a triangle mesh to about `tris` triangles."""
    if len(f) <= tris:
        return v, f
    me = bpy.data.meshes.new("tmp")
    me.from_pydata(v.tolist(), [], f.tolist())
    ob = bpy.data.objects.new("tmp", me)
    bpy.context.scene.collection.objects.link(ob)
    mod = ob.modifiers.new("d", "DECIMATE")
    mod.ratio = tris / len(f)
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    m2 = ev.to_mesh()
    m2.calc_loop_triangles()
    nv = np.empty(len(m2.vertices) * 3, np.float32)
    m2.vertices.foreach_get("co", nv)
    nf = np.empty(len(m2.loop_triangles) * 3, np.int32)
    m2.loop_triangles.foreach_get("vertices", nf)
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return nv.reshape(-1, 3), nf.reshape(-1, 3)


def surf(xyz, sigma, tris, voxel=None):
    """Cached decimated surface of a set of atoms (nm)."""
    key = hashlib.md5(np.round(xyz, 3).tobytes() + repr((sigma, tris, voxel, 2)).encode()).hexdigest()
    path = os.path.join(CACHE, key + ".npz")
    if os.path.exists(path):
        d = np.load(path)
        return d["v"], d["f"]
    os.makedirs(CACHE, exist_ok=True)
    v, f = decimated(*pm.surface(xyz, sigma, voxel), tris)
    np.savez_compressed(path, v=v, f=f)
    return v, f


def mesh(name, parts, scale=1.0, smooth=True):
    """Mesh from [(verts nm, faces, material)], scaled to Blender units."""
    me = bpy.data.meshes.new(name)
    V, F, M, mats, off = [], [], [], [], 0
    for v, f, mat in parts:
        if mat not in mats:
            mats.append(mat)
        V.append(np.asarray(v) / scale)
        F.append(np.asarray(f) + off)
        M.append(np.full(len(f), mats.index(mat)))
        off += len(v)
    me.from_pydata(np.vstack(V).tolist(), [], np.vstack(F).tolist())
    for m in mats:
        me.materials.append(m)
    me.polygons.foreach_set("material_index", np.concatenate(M).astype(np.int32))
    me.polygons.foreach_set("use_smooth", np.full(len(me.polygons), smooth))
    me.update()
    return me


def paint(me, verts, xyz, mask, base, over, blur=0.35):
    """Blend material `base` towards colour `over` near the masked atoms, with a clean
    edge: a per-vertex weight, thresholded in the shader."""
    d, i = pm.cKDTree(xyz).query(verts, k=24)
    w = np.exp(-(d / blur) ** 2)
    val = (w * mask[i]).sum(1) / w.sum(1)
    me.attributes.new("site", "FLOAT", "POINT").data.foreach_set("value", val.astype(np.float32))
    mat = base.copy()
    nt = mat.node_tree
    at = nt.nodes.new("ShaderNodeAttribute")
    at.attribute_name = "site"
    mp = nt.nodes.new("ShaderNodeMapRange")
    mp.inputs["From Min"].default_value, mp.inputs["From Max"].default_value = 0.46, 0.54
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    b = nt.nodes["Principled BSDF"]
    [s for s in mix.inputs if s.name == "A" and s.type == "RGBA"][0].default_value = b.inputs["Base Color"].default_value
    [s for s in mix.inputs if s.name == "B" and s.type == "RGBA"][0].default_value = kl.rgba(over)
    nt.links.new(at.outputs["Fac"], mp.inputs["Value"])
    nt.links.new(mp.outputs["Result"], mix.inputs[0])
    nt.links.new([o for o in mix.outputs if o.type == "RGBA"][0], b.inputs["Base Color"])
    me.materials[0] = mat


def add(me, T=None, scale=1.0, coll=None, name=None):
    ob = bpy.data.objects.new(name or me.name, me)
    (coll or bpy.context.scene.collection).objects.link(ob)
    if T is not None:
        ob.matrix_world = bmat(T, scale)
    return ob


def bmat(T, scale=1.0):
    T = np.array(T, float)
    T[:3, 3] = T[:3, 3] / scale
    return Matrix(T.tolist())


def protein(role, roughness=0.42, fog=None, color=None, emit=0.0):
    """Soft clay-like protein material. fog=(near, far) fades to the background
    colour with camera distance, which separates dense layers without volumetrics."""
    name = f"{role}_{fog}_{color}_{emit}"
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    col = color or ROLE[role]
    mat = kl.principled(name, col, roughness)
    nt = mat.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Coat Weight"].default_value = 0.15
    b.inputs["Coat Roughness"].default_value = 0.35
    if emit:
        b.inputs["Emission Color"].default_value = kl.rgba(col)
        b.inputs["Emission Strength"].default_value = emit
    if fog:
        cam = nt.nodes.new("ShaderNodeCameraData")
        mp = nt.nodes.new("ShaderNodeMapRange")
        mp.inputs["From Min"].default_value, mp.inputs["From Max"].default_value = fog
        em = nt.nodes.new("ShaderNodeEmission")
        em.inputs["Color"].default_value = kl.rgba("ground")
        mix = nt.nodes.new("ShaderNodeMixShader")
        out = nt.nodes["Material Output"]
        nt.links.new(cam.outputs["View Distance"], mp.inputs["Value"])
        nt.links.new(mp.outputs["Result"], mix.inputs[0])
        nt.links.new(b.outputs[0], mix.inputs[1])
        nt.links.new(em.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], out.inputs["Surface"])
    return mat


def instance(name, me, pos, rot, scale=1.0, flip=None):
    """Geometry-nodes instancer: one copy of mesh `me` per row of pos (nm).
    rot is an (n,3) array of XYZ Euler angles in radians."""
    src = bpy.data.objects.new(name + "_src", me)          # not linked, so not rendered
    pts = bpy.data.meshes.new(name + "_pts")
    pos = np.asarray(pos, np.float32) / scale
    pts.vertices.add(len(pos))
    pts.vertices.foreach_set("co", pos.ravel())
    at = pts.attributes.new("rot", "FLOAT_VECTOR", "POINT")
    at.data.foreach_set("vector", np.asarray(rot, np.float32).ravel())
    ob = bpy.data.objects.new(name, pts)
    bpy.context.scene.collection.objects.link(ob)
    ng = bpy.data.node_groups.new(name, "GeometryNodeTree")
    ng.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    n = ng.nodes
    gi, go = n.new("NodeGroupInput"), n.new("NodeGroupOutput")
    inst = n.new("GeometryNodeInstanceOnPoints")
    info = n.new("GeometryNodeObjectInfo")
    info.inputs["Object"].default_value = src
    attr = n.new("GeometryNodeInputNamedAttribute")
    attr.data_type = "FLOAT_VECTOR"
    attr.inputs["Name"].default_value = "rot"
    e2r = n.new("FunctionNodeEulerToRotation")
    L = ng.links.new
    L(gi.outputs[0], inst.inputs["Points"])
    L(info.outputs["Geometry"], inst.inputs["Instance"])
    L([o for o in attr.outputs if o.enabled][0], e2r.inputs[0])
    L(e2r.outputs[0], inst.inputs["Rotation"])
    L(inst.outputs[0], go.inputs[0])
    ob.modifiers.new("inst", "NODES").node_group = ng
    return ob


def tube(name, points, radius, mat, scale=1.0, res=4):
    """Smooth tube through points (nm), for flexible links not in any structure."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution = "3D", radius / scale, res
    cu.use_fill_caps = True
    lines = points if isinstance(points[0][0], (list, tuple, np.ndarray)) else [points]
    for p in lines:
        s = cu.splines.new("POLY")
        s.points.add(len(p) - 1)
        for q, w in zip(s.points, p):
            q.co = (*(np.asarray(w) / scale), 1)
    cu.materials.append(mat)
    ob = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def lights(scene, centre, radius, rim="ice", rim_gain=1.0):
    """kl studio lights, with a rim colour choice: an ice rim turns amber green."""
    before = set(bpy.data.objects)
    kl.studio_lights(scene, centre, radius)
    new = [o for o in bpy.data.objects if o not in before]
    new[2].data.color = kl.rgba(rim)[:3]
    new[2].data.energy *= rim_gain


def render(scene, name, **kw):
    import time
    os.makedirs(OUT, exist_ok=True)
    scene.render.filepath = os.path.join(OUT, name + ".png")
    scene.render.image_settings.file_format = "PNG"
    t = time.time()
    bpy.ops.render.render(write_still=True)
    import resource
    print(f"RENDER {name} {scene.render.resolution_x}x{scene.render.resolution_y} "
          f"{scene.cycles.samples}spp {time.time() - t:.1f}s peak {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1e6:.1f}GB", flush=True)


def arg(name, default):
    """--name value from the command line, typed like the default."""
    k = "--" + name
    if k in sys.argv:
        v = sys.argv[sys.argv.index(k) + 1]
        return type(default)(v)
    return default


def final():
    """(width, height, samples): draft unless --final is given."""
    return (1080, 1920, arg("spp", 16)) if "--final" in sys.argv else (540, 960, 24)
