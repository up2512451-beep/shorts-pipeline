"""Five ways to draw the same leg: raw triangles, quad remesh, outlines only, Freestyle, rings + fibre lines.
    /opt/bvenv/bin/python compare.py [raw quad outline freestyle rings]"""
import os
import sys
import time
import numpy as np
import bpy
import bp3d_path  # noqa: F401  (sets sys.path)
import geo
import groups as G
import wire
import kl_common as kl

OUT = "/home/user/anat/out/wire/compare"
NAMES = G.exists(G.HAMSTRINGS() + G.QUADS() + G.THIGH_OTHER() + G.HIP()[:2] + G.CALF() + ["right femur", "right tibia", "right fibula"])
HL = G.HAMSTRINGS()
CAM = wire.Cam((-.085, -.05, .62), (-.25, 1, .05), .62)
W, H = 540, 960


def edge_lines(v, n, e):
    return [geo.Line(v[i], n[i]) for i in e]


def quad_edges(name, faces):
    """QuadriFlow; it refuses surfaces that are not perfectly manifold, so retry coarser, then use plain voxel quads."""
    def attempt(voxel, flow):
        o = bp3d_path.bp3d.load(name)
        m = o.modifiers.new("r", "REMESH")
        m.mode, m.voxel_size = "VOXEL", voxel
        bpy.ops.object.modifier_apply(modifier=m.name)
        ok = True
        if flow:
            try:
                ok = "FINISHED" in bpy.ops.object.quadriflow_remesh(target_faces=faces) and len(o.data.polygons) < 4 * faces
            except RuntimeError:
                ok = False
        v = np.array([x.co for x in o.data.vertices])
        n = np.array([x.normal for x in o.data.vertices])
        e = np.array([x.vertices[:] for x in o.data.edges])
        bpy.data.objects.remove(o)
        return ok, (geo._taubin(v, e, 3) if not flow else v), n, e
    for voxel in (0.0015, 0.002, 0.003, 0.004):
        ok, v, n, e = attempt(voxel, True)
        if ok:
            return v, n, e, "quadriflow"
    return (*attempt(0.007, False)[1:], "voxel")


def run(kind):
    t = time.time()
    if kind == "rings":
        S = wire.Scene(NAMES, HL)
    elif kind == "outline":
        S = wire.Scene(NAMES, HL, quiet=NAMES)
        S.quiet.discard(NAMES[0])                      # the curves object cannot be empty
        S.alpha.update(hl_ring=0, hl_fibre=0)
    elif kind == "freestyle":
        S = wire.Scene(NAMES, HL, quiet=NAMES)
        s = S.scene
        S._camera(CAM)
        kl.setup_render(s, W, H, 8, 2)
        s.cycles.use_denoising = False
        s.render.use_freestyle = True
        s.render.line_thickness_mode = "ABSOLUTE"
        fs = bpy.context.view_layer.freestyle_settings
        fs.crease_angle = np.radians(134)
        ls = fs.linesets[0] if fs.linesets else fs.linesets.new("a")
        ls.linestyle = ls.linestyle or bpy.data.linestyles.new("a")
        ls.select_silhouette = ls.select_external_contour = ls.select_border = ls.select_suggestive_contour = ls.select_ridge_valley = True
        ls.select_crease = False
        ls.linestyle.thickness, ls.linestyle.color = 1.4, kl.rgba("ice")[:3]
        s.render.filepath = f"{OUT}/freestyle.png"
        bpy.ops.render.render(write_still=True)
        print("freestyle total", round(time.time() - t, 1))
        return
    else:
        extra = []
        for n in NAMES:
            p = dict(geo.part(n))
            k = "hl_ring" if n in HL else ("bone" if p["kind"] == "bone" else "ring")
            if kind == "raw":
                o = bp3d_path.bp3d.load(n)
                v, f = geo._arrays(o.data)
                bpy.data.objects.remove(o)
                p.update(v=v, f=f, n=geo.vertex_normals(v, f))
                L = edge_lines(v, p["n"], geo.edges_of(f))
            else:
                v, nn, e, how = quad_edges(n, max(250, int(len(p["f"]) / 38)))
                print(how)
                L = edge_lines(v, nn, e)
            p["lines"] = [(k, l) for l in L]
            extra.append(p)
            print(n, "wires", len(L), flush=True)
        S = wire.Scene([], HL, extra=extra, alpha=dict(hl_ring=1.0, ring=.45))
    S.render(f"{OUT}/{kind}.png", CAM, W, H, 16)
    print(kind, "total", round(time.time() - t, 1), flush=True)


for k in sys.argv[1:] or ["rings", "outline", "quad", "raw", "freestyle"]:
    run(k)
