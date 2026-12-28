"""Shared Blender helpers for Kinetic Lab anatomy scenes.

Run any scene with the bpy wheel (no Blender install needed):
    python3 -m venv .bvenv && .bvenv/bin/pip install bpy numpy
    .bvenv/bin/python blender/<folder>/<scene>.py
Cycles on CPU is the engine: EEVEE needs a GPU and is far slower in the cloud.
"""
import math
import bpy
from mathutils import Vector

PALETTE = {
    "ground": "#05070B", "panel": "#0B1220", "grid": "#1E293B",
    "bone": "#CBD5E1", "slate": "#94A3B8", "white": "#FFFFFF",
    "ice": "#38BDF8", "ice_deep": "#0284C7", "amber": "#F59E0B",
}


def rgba(hex_or_name, alpha=1.0):
    """sRGB hex (or palette name) to the linear RGBA Blender expects."""
    h = PALETTE.get(hex_or_name, hex_or_name).lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (alpha,)


def reset():
    """Empty the file and return the scene."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def setup_render(scene, width=540, height=960, samples=32, threads=2, fps=30):
    """Vertical, dark, denoised Cycles render. Use 1080x1920 for final frames."""
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.render.use_persistent_data = True
    scene.render.threads_mode = "FIXED"
    scene.render.threads = threads
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.fps = fps
    scene.view_settings.view_transform = "Standard"  # keeps brand colours exact
    world = scene.world or bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background") or world.node_tree.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = rgba("ground")
    bg.inputs["Strength"].default_value = 1.0


def look_at(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def add_camera(scene, location, target, lens=100):
    cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    cam.data.lens = lens
    cam.location = location
    scene.collection.objects.link(cam)
    look_at(cam, target)
    scene.camera = cam
    return cam


def add_area(scene, location, target, size, energy, color="white"):
    light = bpy.data.objects.new("Area", bpy.data.lights.new("Area", "AREA"))
    light.data.size, light.data.energy = size, energy
    light.data.color = rgba(color)[:3]
    light.location = location
    scene.collection.objects.link(light)
    look_at(light, target)
    return light


def studio_lights(scene, centre, radius):
    """Soft key, dim fill and an ice-blue rim, scaled to the subject radius."""
    c, r = Vector(centre), radius
    add_area(scene, c + Vector((-2 * r, -3 * r, 2.5 * r)), c, 2 * r, 90 * r * r)
    add_area(scene, c + Vector((3 * r, -2 * r, 0)), c, 3 * r, 20 * r * r)
    add_area(scene, c + Vector((1.5 * r, 3 * r, 2 * r)), c, 1.5 * r, 160 * r * r, "ice")


def principled(name, color, roughness=0.45, **inputs):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgba(color)
    bsdf.inputs["Roughness"].default_value = roughness
    for key, value in inputs.items():
        bsdf.inputs[key.replace("_", " ")].default_value = value
    return mat
