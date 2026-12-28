"""Load named body parts from BodyParts3D into Blender, in metres, Z up.

Licence: BodyParts3D, (c) The Database Center for Life Science, CC BY 4.0. Every video
using these meshes needs the credit line in blender/README.md.
Get the meshes once:
    git clone --depth 1 https://github.com/Kevin-Mattheus-Moerman/BodyParts3D <folder>
    export BP3D_DIR=<folder>/assets/BodyParts3D_data
"""
import os
import bpy

DATA = os.environ.get("BP3D_DIR", "/home/user/kevin-mattheus-moerman/bodyparts3d/assets/BodyParts3D_data")
_names = None


def parts():
    """{english name: FMA id} for every part that has a mesh."""
    global _names
    if _names is None:
        _names = {}
        with open(f"{DATA}/parts_list_e.txt", encoding="utf-8") as f:
            for line in f:
                pid, _, name = line.rstrip("\n").partition("\t")
                if name and os.path.exists(f"{DATA}/stl/{pid}.stl"):
                    _names[name] = pid
    return _names


def load(name, triangles=None):
    """Import one part by exact name, e.g. "right soleus". `triangles` caps the mesh size."""
    pid = parts().get(name)
    if pid is None:
        near = [n for n in parts() if name.split()[-1] in n][:8]
        raise KeyError(f"no mesh called {name!r}; similar: {near}")
    bpy.ops.wm.stl_import(filepath=f"{DATA}/stl/{pid}.stl", global_scale=0.001)
    obj = bpy.context.object
    obj.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    n = len(obj.data.polygons)
    if triangles and n > triangles:
        mod = obj.modifiers.new("Decimate", "DECIMATE")
        mod.ratio = triangles / n
        bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.shade_smooth()
    return obj
