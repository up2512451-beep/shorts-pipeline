"""Muscle close-ups: python stills.py <shot> [final]"""
import sys
import time
import bpy
import numpy as np
from mathutils import Vector
import atlas
import materials as M
import kl_common as kl

OUT = "/home/user/anat/out/gross"

# target (x, y, z) in metres, camera direction, visible height, lens
SHOTS = {
    "posterior_leg": dict(regions=("thigh", "calf"), skip=("Iliotibial tract", "Interosseous membrane of leg"),
                          target=(-0.085, 0.03, 0.50), view=(-0.30, 1, 0.05), height=1.02),
    "quads_knee": dict(regions=("thigh", "calf"), skip=("Interosseous membrane of leg",),
                       target=(-0.10, -0.01, 0.62), view=(-0.35, -1, 0.10), height=0.62),
    "arm": dict(regions=("arm", "shoulder"), only_shoulder=("Scapula", "Clavicle", "Clavicular part of deltoid muscle",
                "Acromial part of deltoid muscle", "Scapular spinal part of deltoid muscle", "Teres major muscle",
                "Teres minor muscle", "Infraspinatus muscle", "Supraspinatus muscle", "Subscapularis muscle"),
                target=(-0.215, 0.005, 1.215), view=(-1, -0.12, 0.05), height=0.50),
    "chest_shoulder": dict(regions=("arm", "shoulder"), side="lr",
                           skip_words=("finger", "metacarpal", " bone.", "Latissimus", "intercostal",
                                       "Sternocleido", "Descending"),
                           # the frame only shows a strip of the left side; loading all of it ran out of memory
                           left=("pectoralis major", "Clavicle", " rib", "Rectus abd"),
                           target=(-0.105, -0.03, 1.285), view=(-0.35, -1, 0.10), height=0.46),
}


def rig(scene, target, view, height, lens=100, aspect=9 / 16):
    t, d = Vector(target), Vector(view).normalized()
    fov_h = 2 * np.arctan(18 / lens)                        # 36 mm sensor on the long (vertical) side
    dist = height / 2 / np.tan(fov_h / 2)
    cam = kl.add_camera(scene, t + d * dist, t, lens)
    cam.data.clip_start = 0.01
    right = d.cross(Vector((0, 0, 1))).normalized() * -1
    up = Vector((0, 0, 1))
    r = height
    kl.add_area(scene, t + d * 1.2 * r - right * 1.1 * r + up * 0.9 * r, t, 0.7 * r, 26 * r * r)
    kl.add_area(scene, t + d * 1.3 * r + right * 1.2 * r - up * 0.2 * r, t, 1.4 * r, 5 * r * r, "#C7E3F5")
    kl.add_area(scene, t - d * 1.0 * r + right * 1.0 * r + up * 0.5 * r, t, 0.6 * r, 45 * r * r, "ice")
    kl.add_area(scene, t - d * 1.0 * r - right * 1.0 * r + up * 0.7 * r, t, 0.6 * r, 28 * r * r, "#FFE3C2")
    return cam


def render(scene, name):
    scene.render.filepath = f"{OUT}/{name}.png"
    t = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"RENDER {name} {time.time() - t:.1f}s")


def setup(shot, final=False):
    s = SHOTS[shot]
    scene = kl.reset()
    kl.setup_render(scene, *((1080, 1920, 24) if final else (540, 960, 24)))
    parts = atlas.load(*s["regions"], side=s.get("side", "r"), skip=s.get("skip", ()), keep=lambda n, r: not (
        any(w in n for w in s.get("skip_words", ())) or
        (n.endswith(".l") and s.get("left") and not any(w in n for w in s["left"])) or
        (r == "shoulder" and "only_shoulder" in s and n[:-2] not in s["only_shoulder"])))
    M.apply(parts)
    rig(scene, s["target"], s["view"], s["height"])
    return scene, parts


def highlight_shot(final=False):
    """Hamstrings in ice blue, everything else dimmed."""
    scene, P = setup("posterior_leg", final)
    M.highlight(P, ["Long head of biceps femoris", "Short head of biceps femoris", "Semitendinosus muscle",
                    "Semimembranosus muscle"], "ice")
    render(scene, "highlight_hamstrings" + ("_final" if final else ""))


def ghost_shot(final=False):
    """X-ray leg: glowing body shell, dim bones, calf complex in amber."""
    s = SHOTS["posterior_leg"]
    scene = kl.reset()
    kl.setup_render(scene, *((1080, 1920, 24) if final else (540, 960, 24)))
    scene.cycles.transparent_max_bounces = 24
    P = atlas.load("thigh", "calf", side="r", skip=s["skip"] + ("Sacrum", "Coccyx"))
    shell = M.body_shell(P.values(), scene)
    keep = ("Medial head of gastrocnemius", "Lateral head of gastrocnemius", "Soleus muscle", "Calcaneal tendon")
    for n in [n for n, o in P.items() if o["kind"] != "bone" and n not in keep]:
        bpy.data.objects.remove(P.pop(n))
    M.highlight(P, keep, "amber", dim=0.35)
    M.ghost([shell])
    rig(scene, s["target"], s["view"], s["height"])
    render(scene, "ghost_calf" + ("_final" if final else ""))


if __name__ == "__main__":
    final = "final" in sys.argv
    for shot in [a for a in sys.argv[1:] if a != "final"]:
        if shot in ("highlight", "ghost"):
            (highlight_shot if shot == "highlight" else ghost_shot)(final)
            continue
        scene, parts = setup(shot, final)
        render(scene, shot + ("_final" if final else ""))
