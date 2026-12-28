"""Noise-free clay look for animation: two sun lights with hard-edged real shadows, plus an
ambient term baked per vertex from how buried each vertex is. No bounces and no denoiser,
so a 1080x1920 frame needs only a few samples and does not flicker."""
import bpy
import numpy as np

import pdbmesh as pm
from molib import kl


def sun(scene, direction, energy, color="white", angle=2.0, shadow=True):
    from mathutils import Vector
    d = bpy.data.lights.new("Sun", "SUN")
    d.energy, d.angle, d.color, d.use_shadow = energy, np.radians(angle), kl.rgba(color)[:3], shadow
    ob = bpy.data.objects.new("Sun", d)
    ob.rotation_euler = Vector(direction).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(ob)


def openness(me, scale, reach=1.5):
    """Per-vertex 0 (buried) to 1 (open): counts mesh vertices in front of the surface."""
    n = len(me.vertices)
    v, nor = np.empty(n * 3, np.float32), np.empty(n * 3, np.float32)
    me.vertices.foreach_get("co", v)
    me.vertex_normals.foreach_get("vector", nor)
    v, nor = v.reshape(-1, 3) * scale, nor.reshape(-1, 3)
    c = pm.cKDTree(v).query_ball_point(v + nor * reach * 0.8, reach, return_length=True, workers=1)
    c = c / np.percentile(c, 92)
    val = np.clip(1.15 - 0.85 * c, 0.12, 1.0)
    a = me.attributes.new("open", "FLOAT", "POINT")
    a.data.foreach_set("value", val.astype(np.float32))


def convert(scale, reach=1.5, ambient=0.42):
    """Turn every Principled material in the file into the fast look."""
    for me in list(bpy.data.meshes):
        if len(me.polygons) and "open" not in me.attributes:
            openness(me, scale, reach)
    for m in bpy.data.materials:
        nt = m.node_tree
        b = nt.nodes.get("Principled BSDF")
        if not b:
            continue
        b.inputs["Coat Weight"].default_value = 0
        b.inputs["Specular IOR Level"].default_value = 0.35
        at = nt.nodes.new("ShaderNodeAttribute")
        at.attribute_name = "open"
        mul = nt.nodes.new("ShaderNodeMath")
        mul.operation = "MULTIPLY"
        mul.inputs[1].default_value = ambient
        nt.links.new(at.outputs["Fac"], mul.inputs[0])
        b.inputs["Emission Color"].default_value = b.inputs["Base Color"].default_value
        nt.links.new(mul.outputs[0], b.inputs["Emission Strength"])
        m.cycles.emission_sampling = "NONE"


def setup(scene, scale, spp, reach=1.5, ambient=0.42, key=2.2, rim=1.6):
    scene.cycles.samples = spp
    scene.cycles.use_denoising = False
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.max_bounces = 0
    sun(scene, (0.55, 0.75, -0.6), key)
    sun(scene, (-0.75, -0.45, -0.35), rim, "ice", shadow=False)
    convert(scale, reach, ambient)
