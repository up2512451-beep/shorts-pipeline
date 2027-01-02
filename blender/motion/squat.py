"""Squat, hip hinge and seated leg curl, hamstrings or quads + glute lit, in the channel's wireframe look (side-on).

    export BP3D_DIR=... WIRE_SIZES=/mnt/project-files/shorts-pipeline/anatomy-models/accuracy/leg_corrected.npz
    /opt/bvenv/bin/python squat.py jobs   <out folder> <jobs.json> [draft]
    /opt/bvenv/bin/python squat.py render <jobs.json> worker n_workers
    /opt/bvenv/bin/python squat.py pack   <out folder> <episode>/squat <squatMarks.json>

Frames are SQUARE (1600 px) on the channel background, so the same set fits a 9:16 Short and a 16:9 long video.
Moves: squat (0 standing .. 23 deep), hinge (0 standing .. 13 folded at the hip), curl (0 legs straight .. 15 knees bent, sitting).
Looks: none, hams (three long hamstrings amber), front (two quads and the big glute ice).
Joint angles are our own round values: show, never quote. The side file holds the modelled hamstring length against standing.
"""
import glob
import json
import os
import sys
import time
HERE = os.path.dirname(os.path.abspath(__file__))
SIZE = 1600
N = dict(squat=24, hinge=14, curl=16)
LOOKS = dict(squat=("none", "hams", "front"), hinge=("hams",), curl=("hams",))


def angles(move, t):
    """Pelvis tip forward, knee bend, shin lean forward, in degrees."""
    if move == "squat":
        return 36 * t, 3 + 99 * t, 31 * min(1, t * 1.15)
    if move == "hinge":
        return 66 * t, 3 + 15 * t, 0
    return 0, 4 + 92 * t, None        # curl: thigh level, hips at 90 degrees


def jobs(out, path, draft=False):
    J = []
    for m, n in N.items():
        for i in ((0, n // 2, n - 1) if draft else range(n)):
            for look in LOOKS[m][-1:] if draft else LOOKS[m]:
                J.append(dict(out=f"{out}/{m}_{look}_{i:02d}.png", move=m, t=round(i / (n - 1), 4), look=look))
    json.dump(J, open(path, "w"))


def pack(src, dst, marks):
    from PIL import Image
    os.makedirs(dst, exist_ok=True)
    for p in sorted(glob.glob(f"{src}/*.png")):
        Image.open(p).convert("RGB").save(f"{dst}/{os.path.basename(p)[:-4]}.jpg", quality=92, subsampling=0)
    out = {m: [json.load(open(p)) for p in sorted(glob.glob(f"{src}/{m}_hams_*.json"))] for m in N}
    json.dump(out, open(marks, "w"), separators=(",", ":"))


def render(path, i, n):
    sys.path[:0] = [HERE]
    import numpy as np
    import calf_raise as cr
    import wire
    S, HAMS = cr.R.SHORT, ("BFLH", "ST", "SM")
    cr.BIG, cr.DEEP = [S[k] for k in HAMS], [S[k] for k in ("RF", "VL", "GMAX")]

    def pose(g, move, t):
        tip, kn, lean = (x if x is None else np.radians(x) for x in angles(move, t))
        r = g.rest_q
        thigh = np.radians(90) if lean is None else kn - lean
        shin = thigh - kn
        q = dict(pelvis=-tip, thigh=thigh, knee=kn, ankle=r["ankle"] + shin - (r["thigh"] - r["knee"]), mtp=0.)
        if lean is None:
            q["ankle"] = r["ankle"] - np.radians(4)
        return {k: np.array([float(v)]) for k, v in q.items()}
    cr.pose = pose
    J = [j for j in json.load(open(path))[int(i)::int(n)] if not os.path.exists(j["out"])]
    C = cr.Calf()
    C.lengths0 = {k: float(C.g.lengths(pose(C.g, "squat", 0))[k][0]) for k in HAMS}
    for j in J:
        t0 = time.time()
        C.move(j["move"], j["t"])
        C.look(dict(none="none", hams="big", front="deep")[j["look"]])
        F = C.g.frames(pose(C.g, j["move"], j["t"]))
        off = C.marks["knee"] - F["knee_c"][0]
        for k in HAMS:
            C.marks[k] = C.g.paths(k, F)[0][::4] + off
        hip = C.marks["hip"]
        at = hip + np.array([0, -.42, -.20]) if j["move"] == "curl" else np.array([hip[0], .06, .47])
        cam = wire.Cam(at, (-1, 0, 0), 1.24 if j["move"] == "curl" else 1.22, 200.0)
        C.near_far = (cam.dist - .30, cam.dist + .45)
        os.makedirs(os.path.dirname(j["out"]), exist_ok=True)
        C.render(j["out"], cam, SIZE, SIZE, 12, threads=1)
        px = C.pixels(cam, SIZE, SIZE)
        L = C.g.lengths(pose(C.g, j["move"], j["t"]))
        json.dump(dict(hip=px["hip"][0], knee=px["knee"][0], heel=px["heel"][0], ball=px["ball"][0], ham=px["SM"], out=px["BFLH"],
                       len=round(float(np.mean([L[k][0] / C.lengths0[k] for k in HAMS])), 4)), open(j["out"][:-4] + ".json", "w"))
        print(os.path.basename(j["out"]), round(time.time() - t0, 1), flush=True)


if __name__ == "__main__":
    dict(jobs=jobs, render=render, pack=pack)[sys.argv[1]](*sys.argv[2:])
