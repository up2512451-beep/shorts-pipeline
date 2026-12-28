"""Write a wire model as compact JSON for drawing live as SVG (live_svg.mjs).
    /opt/bvenv/bin/python export_json.py OUT.json
Axes match src/video/visuals/wire.ts: +x screen right from the front, +y down, +z towards the viewer. Units: 0.25 mm.
{unit, parts: [{name, kind, v, f, lines: [[kind, points, normals]]}]}
v, points: x,y,z whole numbers, each stored as the change from the one before. normals: x,y,z in -9..9. v/f is a light
solid used only to hide back lines; f indexes v."""
import json
import os
import sys
import numpy as np
import bpy
import bp3d_path  # noqa: F401
import geo
import groups as G
import wire

UNIT = 0.00025


def axes(a):
    a = np.asarray(a, float)
    return np.stack([a[:, 0], -a[:, 2], -a[:, 1]], 1)


def delta(q):
    return np.diff(q, axis=0, prepend=np.zeros((1, 3), int)).ravel().tolist()


def simplify(p, tol):
    keep = np.zeros(len(p), bool)
    keep[[0, -1]] = True
    todo = [(0, len(p) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2:
            continue
        d = p[b] - p[a]
        w = p[a + 1:b] - p[a]
        L = d @ d
        t = np.clip(w @ d / L, 0, 1) if L > 1e-14 else np.zeros(len(w))
        e = np.linalg.norm(w - t[:, None] * d, axis=1)
        i = int(e.argmax())
        if e[i] > tol or b - a > 14:
            i = a + 1 + (i if e[i] > tol else (b - a) // 2 - 1)
            keep[i] = True
            todo += [(a, i), (i, b)]
    return np.flatnonzero(keep)


def export(path, names, highlight, cam, centre, tol=0.0004, **kw):
    S = wire.Scene(names, highlight, **kw)
    by = {}
    for p, k, l in S.lines(cam):
        i = simplify(l.p, tol)
        n = np.rint(axes(l.n[i]) * 9).astype(int)
        by.setdefault(p["name"], []).append([k.replace("hl_", ""), delta(np.rint(axes(l.p[i] - centre) / UNIT).astype(int)), n.ravel().tolist()])
    parts = [dict(name=p["name"], kind=p["kind"], v=delta(np.rint(axes(p["lv"] - centre) / UNIT).astype(int)), f=p["lf"].ravel().tolist(), lines=by.get(p["name"], []))
             for p in S.parts]
    with open(path, "w") as f:
        json.dump(dict(unit=UNIT * 1000, credit="BodyParts3D, (c) The Database Center for Life Science, CC BY 4.0", parts=parts), f, separators=(",", ":"))
    pts = sum(len(l[1]) // 3 for p in parts for l in p["lines"])
    print(f"{path}: {os.path.getsize(path) / 1024:.0f} KB, {len(parts)} parts, {sum(len(p['lines']) for p in parts)} lines, {pts} points, {sum(len(p['f']) // 3 for p in parts)} hiding triangles")


if __name__ == "__main__":
    c = np.array([-.09, -.05, .585])
    names = G.exists([n for n in G.LEG() if n not in G.FOOT()])
    export(sys.argv[1], names, G.HAMSTRINGS(), wire.Cam(c, (0, 1, 0), .72), c)
