"""Channel wireframe look for molecular meshes: thin glowing edges, hidden lines removed.

A closed surface is remeshed to even quads (QuadriFlow). Each quad edge becomes a thin
three-sided tube of pure emission; the surface itself is drawn in the ground colour and
sits just inside the edges, so it hides whatever is behind it. Everything is emission,
so 1 bounce and few samples are enough.
"""
import hashlib
import os

import bpy
import numpy as np

import molib as M
import pdbmesh as pm
from molib import kl


def _largest(v, f):
    """Drop loose islands, QuadriFlow needs one clean closed surface."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.vstack([f[:, :2], f[:, 1:]])
    n, lab = connected_components(coo_matrix((np.ones(len(e)), e.T), shape=(len(v),) * 2), directed=False)
    if n == 1:
        return v, f
    big = np.argmax(np.bincount(lab))
    keep = lab == big
    idx = np.cumsum(keep) - 1
    return v[keep], idx[f[keep[f[:, 0]]]]


def quads(xyz, sigma, faces, tag=""):
    """Cached (verts nm, quads) of the surface of a set of atoms. faces = target quads."""
    key = hashlib.md5(np.round(xyz, 3).tobytes() + repr((sigma, faces, "quad1", tag)).encode()).hexdigest()
    path = os.path.join(M.CACHE, "q" + key + ".npz")
    if os.path.exists(path):
        d = np.load(path)
        return d["v"], d["f"]
    for k in range(8):                              # a slightly wider blur fixes the odd refusal
        v, f = _largest(*pm.surface(xyz, sigma + 0.03 * k, max(0.14, sigma * 0.55)))
        me = bpy.data.meshes.new("q")
        me.from_pydata(v.tolist(), [], f.tolist())
        ob = bpy.data.objects.new("q", me)
        bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        m = ob.modifiers.new("r", "REMESH")         # guarantees a closed manifold for QuadriFlow
        m.mode, m.voxel_size = "VOXEL", max(0.12, sigma * 0.5)
        bpy.ops.object.modifier_apply(modifier="r")
        try:
            done = "FINISHED" in bpy.ops.object.quadriflow_remesh(
                mode="FACES", target_faces=faces, seed=1, use_preserve_sharp=False, use_preserve_boundary=False)
        except RuntimeError:
            done = False
        if done:
            break
        bpy.data.objects.remove(ob)
    else:
        raise RuntimeError("QuadriFlow refused this surface")
    me = ob.data
    nv = np.array([x.co for x in me.vertices])
    nf = np.array([list(p.vertices) if len(p.vertices) == 4 else [*p.vertices, p.vertices[-1]]
                   for p in me.polygons])
    bpy.data.objects.remove(ob)
    os.makedirs(M.CACHE, exist_ok=True)
    np.savez_compressed(path, v=nv, f=nf)
    return nv, nf


def edges(f):
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 3]], f[:, [3, 0]]])
    e = np.unique(np.sort(e, 1), axis=0)
    return e[e[:, 0] != e[:, 1]]


def normals(v, f):
    n = np.cross(v[f[:, 2]] - v[f[:, 0]], v[f[:, 3]] - v[f[:, 1]])
    N = np.zeros_like(v)
    for k in range(4):
        np.add.at(N, f[:, k], n)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)


def tubes(v, e, r):
    """Three-sided prisms along the edges: (verts, quads)."""
    a, b = v[e[:, 0]], v[e[:, 1]]
    d = b - a
    d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
    ref = np.where(np.abs(d[:, 2:3]) < 0.9, [[0, 0, 1.0]], [[1.0, 0, 0]])
    x = np.cross(d, ref)
    x /= np.linalg.norm(x, axis=1, keepdims=True)
    y = np.cross(d, x)
    ring = [np.cos(t) * x + np.sin(t) * y for t in (0, 2.0944, 4.18879)]
    V = np.stack([a + r * q for q in ring] + [b + r * q for q in ring], 1).reshape(-1, 3)
    base = 6 * np.arange(len(e))[:, None]
    F = np.concatenate([base + [i, (i + 1) % 3, 3 + (i + 1) % 3, 3 + i] for i in range(3)])
    return V, F


def line_mat(color, strength=1.0, fog=None):
    """Emission that fades towards the background with distance (depth cue)."""
    name = f"line_{color}_{strength}_{fog}"
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    em, out = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(em.outputs[0], out.inputs["Surface"])
    c, g = np.array(kl.rgba(color)), np.array(kl.rgba("ground"))
    if fog:
        cam, mp = nt.nodes.new("ShaderNodeCameraData"), nt.nodes.new("ShaderNodeMapRange")
        mp.inputs["From Min"].default_value, mp.inputs["From Max"].default_value = fog[:2]
        mp.inputs["To Max"].default_value = fog[2] if len(fog) > 2 else 0.9
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        s = [i for i in mix.inputs if i.type == "RGBA"]
        s[0].default_value, s[1].default_value = tuple(c * strength), tuple(g)
        nt.links.new(cam.outputs["View Distance"], mp.inputs["Value"])
        nt.links.new(mp.outputs["Result"], mix.inputs[0])
        nt.links.new([o for o in mix.outputs if o.type == "RGBA"][0], em.inputs["Color"])
    else:
        em.inputs["Color"].default_value = tuple(c * strength)
    mat.cycles.emission_sampling = "NONE"
    return mat


def hull_mat(color, rim=0.10):
    """Near-black body with a faint rim of the line colour, so forms separate."""
    name = f"hull_{color}_{rim}"
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    em, out = nt.nodes.new("ShaderNodeEmission"), nt.nodes.new("ShaderNodeOutputMaterial")
    lw, mix = nt.nodes.new("ShaderNodeLayerWeight"), nt.nodes.new("ShaderNodeMix")
    lw.inputs["Blend"].default_value = 0.25
    mix.data_type = "RGBA"
    s = [i for i in mix.inputs if i.type == "RGBA"]
    s[0].default_value = kl.rgba("ground")
    g, c = np.array(kl.rgba("ground")), np.array(kl.rgba(color))
    s[1].default_value = tuple(g + (c - g) * rim)
    nt.links.new(lw.outputs["Facing"], mix.inputs[0])
    nt.links.new([o for o in mix.outputs if o.type == "RGBA"][0], em.inputs["Color"])
    nt.links.new(em.outputs[0], out.inputs["Surface"])
    mat.cycles.emission_sampling = "NONE"
    return mat


def parts(v, f, color, r=0.016, strength=1.0, fog=None, rim=0.10):
    """[(verts, faces, material)] for molib.mesh: hidden-line hull + edge tubes (nm)."""
    n = normals(v, f)
    tv, tf = tubes(v, edges(f), r)
    return [(v - n * r * 1.2, f, hull_mat(color, rim)), (tv, tf, line_mat(color, strength, fog))]


def setup(scene, w, h, spp, threads=2):
    kl.setup_render(scene, w, h, spp, threads)
    scene.cycles.max_bounces = 0
    scene.cycles.use_denoising = False          # denoisers eat hairlines
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.pixel_filter_type = "BLACKMAN_HARRIS"
    scene.cycles.filter_width = 1.5
