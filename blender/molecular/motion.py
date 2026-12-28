"""Measured rigid-body motions of the cross-bridge cycle. No bpy. Lengths in nm.

One atomic model (rabbit skeletal actomyosin, 5H53) is cut into four rigid bodies:
N-terminal, upper 50K, lower 50K, and converter + lever + light chains. Each body has a
measured pose in the actin frame for every state:
  primed  8R9V (myosin-5 pose on actin) + 5N69 (cardiac pre-powerstroke shape)
  adp     5H53 moved by the 8EFI -> 8EFH difference (human cardiac, rigor -> ADP)
  rigor   5H53 itself
Between states a body moves along the single screw that joins its two poses, so nothing
is stretched and no vertex is blended between states. (Within the motor domain the
surface mesh is skinned across the seams between the three bodies.)

SOURCES (R = full text searched by us, S = read through a page summary, Q = quoted by another paper)
R Klebl 2025 Nature PMC12158783: myosin-5 lever swings 93 deg, 4 deg sideways; primed at 10 ms,
  post-stroke at 120 ms, no abundant intermediate; 6 deg more on ADP release
S Doran 2023 JGP pubmed 36633586: human cardiac ADP release = 16 deg lever swing (8EFH, 8EFI)
S Capitanio 2006 PNAS PMC1324983: trap steps 3.4 + 1.0 nm (mouse 2B), 5.2 + 1.3 nm (rat slow)
S Caremani 2015 J Physiol PMC4553055: 11 nm, 70 deg full stroke; about 6 nm at moderate and
  high load; 0.33 of heads attached isometrically; detachment 8/s isometric, 240/s at top speed
S Linari 2010 PMC2842631: 0.3 attached, 3.1 ATP per head per s, isometric rabbit fibres
S Fusi 2017 J Physiol PMC5309372: 0.22 isometric, about 0.05 unloaded (frog); 294 heads per half filament
S Tsaturyan 2011 PMC3136785: 41-43 % isometric, rabbit, near body temperature
S Brunello 2014 PMC4192709: attached number falls in proportion to load
S Reconditi 2021 PMC8532561: at rest heads are folded and unavailable to actin
S Gokhin 2012 PMC3287155: human thin filaments 1.19-1.37 um
S Trombitas 1998 PMC2141751: human soleus titin, elastic part 130 nm at slack, PEVK 730 nm at 4.2 um
S Luther 2009 s10974-009-9189-6: Z-disc 30-50 nm fast, 100-140 nm slow; layers 19 nm apart (not human)
"""
import functools

import numpy as np

import assembly as A
import pdbmesh as pm

SEED = {"N": [(1, 204), (668, 709)], "U50": [(205, 465), (601, 646)],
        "L50": [(466, 600), (647, 667)], "lever": [(710, 845)]}
BODIES = tuple(SEED)


def log_screw(T):
    """(axis, point, angle rad, rise) of a rigid transform."""
    a, p, ang, rise = pm.screw(T)
    return a, p, np.radians(ang), rise


def about(axis, point, ang, rise=0.0):
    """Rotation by ang (rad) about the line (point, axis) plus a slide along it."""
    a = np.asarray(axis) / np.linalg.norm(axis)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    R = np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K
    p = np.asarray(point)
    return pm.rigid(R, p - R @ p + rise * a)


def between(T0, T1, t):
    """Pose a fraction t of the way along the screw from T0 to T1."""
    D = T1 @ np.linalg.inv(T0)
    if np.allclose(D, np.eye(4), atol=1e-7):
        return T0
    a, p, ang, rise = log_screw(D)
    return about(a, p, ang * t, rise * t) @ T0


def fit(ref, target, residues):
    """Rigid transform of ref's residues onto target (other isoform), trimmed."""
    keep = set(residues)
    pr = [(i, j) for i, j in pm.seq_pairs(ref, target) if i in keep]
    P = np.array([ref.ca[i] for i, _ in pr])
    Q = np.array([target.ca[j] for _, j in pr])
    T, rms = pm.kabsch(P, Q)
    ok = np.ones(len(P), bool)
    for _ in range(4):
        d = np.linalg.norm(pm.apply(T, P) - Q, axis=1)
        ok = d < max(0.2, 2.5 * np.median(d))
        T, rms = pm.kabsch(P[ok], Q[ok])
    return T, rms, int(ok.sum()), len(P)


@functools.lru_cache(None)
def model():
    """{'chains','body','pose','info'}: see the module docstring."""
    st, _ = A.states()
    r = st["rigor"]
    H = r["heavy"]
    body = {b: [k for k in H.ca if any(lo <= k <= hi for lo, hi in SEED[b])] for b in BODIES}
    info = {}
    # primed shape on actin (heavy chain past the converter not used for the fit)
    p = A.entry("8r9v")
    T, *_ = A.dock(p["A"], [p[c] for c in "BCD"])
    m = A.entry("5n69")["A"]
    Tm, rms, n = pm.superpose(m, p["A"].moved(T), hi=A.MOTOR_CORE, trim=4)
    pps = m.moved(Tm)
    info["5N69 motor on 8R9V"] = (rms, n)
    # ADP and rigor, human cardiac, both on actin
    e, f = A.entry("8efh"), A.entry("8efi")
    TA, *_ = A.dock(e["A"], [e[c] for c in "BCDEF"])
    TR, *_ = A.dock(f["M"], [f[c] for c in "BCDEF"])
    adp, rig = e["A"].moved(TA), f["M"].moved(TR)
    pose = {"primed": {}, "adp": {}, "rigor": {b: np.eye(4) for b in BODIES}}
    for b in BODIES:
        res = [k for k in body[b] if k <= 775]        # the converter defines the lever's pose
        T, rms, n, tot = fit(H, pps, res)
        pose["primed"][b] = T
        D, rms2, *_ = fit(rig, adp, res)
        pose["adp"][b] = D
        info[b] = dict(primed_rms=rms, n=f"{n}/{tot}", adp_rms=rms2)
    return dict(chains=r, body=body, pose=pose, info=info, primed_xtal=pps, adp=adp, rig=rig)


def pose(body, phase):
    """Pose of a body; phase 0 = primed, 1 = ADP-bound (first stroke done), 2 = rigor."""
    P = model()["pose"]
    if phase <= 1:
        return between(P["primed"][body], P["adp"][body], phase)
    return between(P["adp"][body], P["rigor"][body], phase - 1)


def report():
    m = model()
    H, P = m["chains"]["heavy"], m["pose"]
    for k, v in m["info"].items():
        print(k, v)
    v0 = H.ca[838] - H.ca[782]
    tip = H.ca[838]
    ang = lambda v: np.degrees(np.arccos(v[2] / np.linalg.norm(v)))
    for s in P:
        L = P[s]["lever"]
        v = L[:3, :3] @ v0
        t = pm.apply(L, tip)
        print("%-7s lever axis %.0f deg from pointed-end direction, azimuth %.0f, tip" %
              (s, ang(v), np.degrees(np.arctan2(v[1], v[0]))), t.round(2))
    for a, b in (("primed", "adp"), ("adp", "rigor"), ("primed", "rigor")):
        for d in BODIES:
            ax, pt, an, rise = log_screw(P[b][d] @ np.linalg.inv(P[a][d]))
            print(f"{a}->{b} {d:6s} rot {np.degrees(an):5.1f} deg slide {rise:5.2f} nm axis", ax.round(2),
                  "passes", pt.round(1), end=" ")
            if d == "lever":
                x, y = pm.apply(P[a][d], tip), pm.apply(P[b][d], tip)
                u, w = P[a][d][:3, :3] @ v0, P[b][d][:3, :3] @ v0
                print("tip axial %.2f total %.2f nm; lever direction change %.0f deg" % (
                    (y - x)[2], np.linalg.norm(y - x),
                    np.degrees(np.arccos(u @ w / np.linalg.norm(u) / np.linalg.norm(w)))), end="")
            print()
    # same swing seen without grafting, inside the crystal structure that has its own lever
    x = m["primed_xtal"]
    pr = [(i, j) for i, j in pm.seq_pairs(H, x) if 780 <= i <= 808]
    d = [np.linalg.norm(pm.apply(P["primed"]["lever"], H.ca[i]) - x.ca[j]) for i, j in pr]
    print("grafted skeletal lever vs 5N69's own lever, res 780-808: mean gap %.2f nm" % np.mean(d))


if __name__ == "__main__":
    report()
