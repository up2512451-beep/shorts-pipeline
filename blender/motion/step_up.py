"""Stepping up onto and down off a step, front thigh muscles lit, in the channel's wireframe look (side-on).

    export BP3D_DIR=... WIRE_SIZES=/mnt/project-files/shorts-pipeline/anatomy-models/accuracy/leg_corrected.npz
    /opt/bvenv/bin/python step_up.py jobs   <out folder> <jobs.json> [draft]
    /opt/bvenv/bin/python step_up.py render <jobs.json> worker n_workers
    /opt/bvenv/bin/python step_up.py pack   <out folder> <episode>/step <stepMarks.json>

Frame i of N runs from the knee bent 74 degrees (0) to standing on the step (N - 1). Played forwards it is the way up, backwards the
way down. The foot stays flat on the step, at the world origin. Looks: none, ice (working), hot (amber).
Knee and shin angles are our own round values: show, never quote. The rig has two of the four front thigh muscles.
"""
import glob
import json
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
N, BENT = 30, 74
SIDE = dict(target=[-.08, -.02, .47], dir=[-1, 0, 0], height=1.42)


def jobs(out, path, draft=False):
    size, spp = ([1080, 1920], 12)
    idx = (0, 15, 29) if draft else range(N)
    J = [dict(out=f"{out}/{look}_{i:02d}.png", knee=round(BENT + (3 - BENT) * i / (N - 1), 2), heel=0, look=look, cam=SIDE, size=size, spp=spp, threads=1)
         for i in idx for look in (("hot",) if draft else ("none", "ice", "hot"))]
    json.dump(J, open(path, "w"))


def pack(src, dst, marks):
    from PIL import Image
    os.makedirs(dst, exist_ok=True)
    for p in sorted(glob.glob(f"{src}/*.png")):
        Image.open(p).convert("RGB").save(f"{dst}/{os.path.basename(p)[:-4]}.jpg", quality=93, subsampling=0)
    out = []
    for p in sorted(glob.glob(f"{src}/none_*.json")):
        k = json.load(open(p))["px"]
        out.append(dict(knee=k["knee"][0], hip=k["hip"][0], ball=k["ball"][0], heel=k["heel"][0], quad=k["RF"]))
    json.dump(out, open(marks, "w"), separators=(",", ":"))


def render(path, i, n):
    sys.path[:0] = [HERE]
    import numpy as np
    import calf_raise as cr
    S = cr.R.SHORT
    cr.BIG, cr.DEEP, amber = [S["RF"], S["VL"]], [], cr.AMBER

    def pose(g, knee, heel):
        r, kn = g.rest_q, np.radians(knee)
        shin = -.36 * kn
        q = dict(pelvis=0., thigh=shin + kn, knee=kn, ankle=r["ankle"] + shin - (r["thigh"] - r["knee"]), mtp=0.)
        return {k: np.array([float(v)]) for k, v in q.items()}
    cr.pose = pose

    class Step(cr.Calf):
        def look(self, name):
            cr.AMBER = amber if name == "hot" else cr.ICE
            super().look("none" if name == "none" else "big")

        def move(self, knee, heel):
            if self.at == (knee, heel):
                return
            super().move(knee, heel)
            F = self.g.frames(pose(self.g, knee, heel))
            off = self.marks["knee"] - F["knee_c"][0]
            self.marks["RF"] = self.g.paths("RF", F)[0][::4] + off
    cr.Calf = Step
    cr.main(path, i, n)


if __name__ == "__main__":
    dict(jobs=jobs, render=render, pack=pack)[sys.argv[1]](*sys.argv[2:])
