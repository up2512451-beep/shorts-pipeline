"""Finished stills. /opt/bvenv/bin/python stills.py <view ...> [--draft]"""
import sys
import bp3d_path  # noqa: F401
import groups as G
import wire

OUT = "/home/user/anat/out/wire/stills"
DRAFT = "--draft" in sys.argv


def both(f):
    return f("right") + f("left")


def hamstrings():
    return dict(names=G.LEG() + ["sacrum"], highlight=G.HAMSTRINGS()), wire.Cam((-.09, -.05, .585), (-.25, 1, .05), .72)


def quads():
    return dict(names=G.LEG(), highlight=G.QUADS()), wire.Cam((-.095, -.1, .605), (-.45, -1, .06), .66)


def biceps():
    return (dict(names=G.UPPER_ARM() + G.DELTOID() + G.FOREARM() + G.ARM_BONES() + G.HAND() + ["right teres major", "right infraspinatus muscle", "right subscapularis", "right supraspinatus"], highlight=G.BICEPS()),
            wire.Cam((-.215, -.08, 1.215), (-.15, -1, .05), .50))


def chest():
    return (dict(names=both(lambda s: G.PEC(s) + G.DELTOID(s) + G.UPPER_ARM(s) + G.FOREARM(s) + G.ARM_BONES(s) + G.CORE(s) + G.NECK(s) + G.RIBS(s) + G.BACK(s)) + G.STERNUM,
                 highlight=G.PEC()), wire.Cam((-.105, -.1, 1.29), (-.35, -1, .08), .60))


def body():
    side = lambda s: (G.HAMSTRINGS(s) + G.QUADS(s) + G.THIGH_OTHER(s) + G.HIP(s) + G.CALF(s) + G.SHANK(s)[:5] + G.LEG_BONES(s) + G.FOOT(s) + G.UPPER_ARM(s) + G.DELTOID(s)
                      + G.FOREARM(s) + G.ARM_BONES(s) + G.HAND(s) + G.PEC(s) + G.BACK(s) + G.CORE(s) + G.NECK(s)[:2] + G.FACE(s))
    return (dict(names=both(side) + G.STERNUM + G.SKULL + ["sacrum", "linea alba"], highlight=both(G.QUADS), px=dict(outline=1.6, hl_outline=2.6, bone_outline=1.5, ring=1.1, fibre=1.1, bone=1.1, hl_fibre=1.9, hl_ring=1.3),
                 gap=dict(ring=30, fibre=17, hl_ring=26, hl_fibre=12, bone=22), coarse=True), wire.Cam((0, -.05, .83), (-.35, -1, .05), 2.65))


if __name__ == "__main__":
    for v in [a for a in sys.argv[1:] if a[0] != "-"]:
        kw, cam = globals()[v]()
        kw["names"] = G.exists(kw["names"])
        S = wire.Scene(**kw)
        if DRAFT:
            S.render(f"/tmp/{v}.png", cam, 540, 960, 12)
        else:
            S.render(f"{OUT}/{v}.png", cam, 1080, 1920, 32)
