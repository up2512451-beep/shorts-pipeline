"""Muscle filaments and cross-bridge states in one shared frame (nanometres).

Actin frame: filament axis = z, POINTED end (towards the M-line) = +z,
subunit 0 centred at z = 0 on the +x side.
"""
import functools

import numpy as np

import pdbmesh as pm

MOTOR_CORE = 700        # residues past this are converter + lever arm (muscle myosin)


@functools.lru_cache(None)
def entry(pdb_id):
    return pm.load(pdb_id)


def actin_frame(chains):
    """Transform to the actin frame, and the subunit-to-subunit screw, from an
    ordered list of actin chains."""
    Ts = [pm.superpose(a, b, trim=0)[0] for a, b in zip(chains, chains[1:])]
    s = [pm.screw(T) for T in Ts]
    ref = s[0][0]
    axis = np.mean([x[0] if x[0] @ ref > 0 else -x[0] for x in s], axis=0)
    axis /= np.linalg.norm(axis)
    point = np.mean([x[1] for x in s], axis=0)
    c0 = chains[0]
    # DNase loop (res ~45) faces the pointed end, C-terminal foot (~350) the barbed end
    if (c0.ca[45 if 45 in c0.ca else 55] - c0.ca[350]) @ axis < 0:
        axis = -axis
    F = pm.to_z(axis, point)
    com = pm.apply(F, np.mean(list(c0.ca.values()), axis=0))
    F = pm.rotz(-np.degrees(np.arctan2(com[1], com[0]))) @ pm.rigid(t=(0, 0, -com[2])) @ F
    G = F @ Ts[0] @ np.linalg.inv(F)
    twist = [np.degrees(np.arctan2((F @ T @ np.linalg.inv(F))[1, 0],
                                   (F @ T @ np.linalg.inv(F))[0, 0])) for T in Ts]
    rise = [(F @ T @ np.linalg.inv(F))[2, 3] for T in Ts]
    return F, float(np.mean(rise)), float(np.mean([t % 360 for t in twist]) - 360), G


def ordered(chains):
    """Actin chains sorted along the filament axis."""
    C = np.array([np.mean(list(c.ca.values()), axis=0) for c in chains])
    ax = np.linalg.svd(C - C.mean(0))[2][0]
    return [chains[i] for i in np.argsort(C @ ax)]


# mean actin helix, used to place everything
RISE, TWIST = 2.75, -166.7


def helix(k, rise=RISE, twist=TWIST):
    return pm.rigid(t=(0, 0, k * rise)) @ pm.rotz(k * twist)


@functools.lru_cache(None)
def ref_actin():
    """One actin subunit (8A2T, F-actin Mg-ADP) in the actin frame."""
    e = entry("8a2t")
    ch = ordered(list(e.values()))
    F, rise, twist, _ = actin_frame(ch)
    if rise < 0:
        F, rise, twist, _ = actin_frame(ch[::-1])
    return ch[0].moved(F) if rise > 0 else None, rise, twist


@functools.lru_cache(None)
def thin(state="on"):
    """state 'myosin' = Ca-bound filament with tropomyosin turned a further -12.9 deg,
    the position measured in 8EFI when heads are bound.
    14-actin thin filament repeat: 6KN8 (Ca bound, 'on') or 6KN7 (Ca free, 'off').
    Returns ({role: [chains]}, repeat transform). Tile with the repeat transform."""
    if state == "myosin":
        roles, T, rise, twist = thin("on")
        R = pm.rotz(-12.9)
        return {k: [c.moved(R) for c in v] if k == "tropomyosin" else v
                for k, v in roles.items()}, T, rise, twist
    e = entry({"on": "6kn8", "off": "6kn7"}[state])
    act = ordered([e[c] for c in "ABCDEFGHIJKLMNO"])
    F, rise, twist, _ = actin_frame(act)
    if rise < 0:
        act = act[::-1]
        F, rise, twist, _ = actin_frame(act)
    g = lambda names: [e[c].moved(F) for c in names]
    roles = {"actin": [c.moved(F) for c in act[:14]], "tropomyosin": g("PQWXRSYZ"),
             "troponin_t": g("Ta"), "troponin_i": g("Ub"), "troponin_c": g("Vc")}
    return roles, pm.helix_T(14 * rise, 14 * twist), rise, twist


pm.helix_T = lambda z, a: pm.rigid(t=(0, 0, z)) @ pm.rotz(a)


def dock(motor, actins, partner=None):
    """Transform taking a myosin-actin complex to the actin frame with the actin
    that carries most of the motor's contacts on subunit 0."""
    n = [pm.contacts(a, motor) for a in actins]
    a = actins[int(np.argmax(n))] if partner is None else partner
    T, rms, _ = pm.superpose(a, ref_actin()[0])
    return T, rms, n


@functools.lru_cache(None)
def states():
    """Cross-bridge key states, all docked on actin subunit 0.

    Each is {'heavy','elc','rlc'} Chains plus 'source'. The pre-powerstroke lever
    beyond the converter is grafted from 5H53 (see simplifications)."""
    out, info = {}, {}
    # rigor / end of stroke: rabbit skeletal actomyosin, seen directly
    r = entry("5h53")
    T, rms, n = dock(r["A"], [r["D"], r["E"]])
    rigor = {"heavy": r["A"].moved(T), "rlc": r["B"].moved(T), "elc": r["C"].moved(T)}
    info["5h53 contacts/rms"] = (n, rms)
    # primed on actin: myosin-5 primed complex gives the pose, cardiac 5N69 the shape
    p = entry("8r9v")
    T, rms, n = dock(p["A"], [p["B"], p["C"], p["D"]])
    pose = p["A"].moved(T)
    info["8r9v contacts/rms"] = (n, rms)
    q = entry("8rbf")
    T, rms, n = dock(q["A"], [q["B"], q["C"], q["D"]])
    info["8rbf contacts/rms"] = (n, rms)
    post = q["A"].moved(T)
    m = entry("5n69")["A"]
    T, rms, k = pm.superpose(m, pose, hi=MOTOR_CORE, trim=4)
    info["5n69 on 8r9v motor"] = (rms, k)
    pps = m.moved(T)
    # graft converter + lever + light chains from the skeletal structure
    T, rms, k = pm.superpose(rigor["heavy"].part(712, 775), pps, trim=2)
    info["lever graft"] = (rms, k)
    lev = {c: rigor[c].moved(T) for c in rigor}
    out["rigor"] = rigor
    out["primed"] = {"heavy": join(pps.part(1, 775), lev["heavy"].part(776, 2000)),
                     "elc": lev["elc"], "rlc": lev["rlc"]}
    out["_myo5"] = {"primed": pose, "post": post}
    return out, info


def join(a, b):
    return pm.Chain(a.name, np.vstack([a.xyz, b.xyz]), np.concatenate([a.res, b.res]),
                    {**a.ca, **b.ca}, {**a.seq, **b.seq})


def move_state(s, T):
    return {k: c.moved(T) for k, c in s.items()}


@functools.lru_cache(None)
def site_residues(cut=0.5):
    """Actin residues within cut nm of the rigor (5H53) motor: the footprint that
    tropomyosin covers and uncovers."""
    st, _ = states()
    act = ref_actin()[0]
    d, _ = pm.cKDTree(st["rigor"]["heavy"].xyz).query(act.xyz, distance_upper_bound=cut)
    return np.unique(act.res[np.isfinite(d)])


# ---------------------------------------------------------------- thick filament
@functools.lru_cache(None)
def thick():
    """One 42.9 nm C-zone repeat of the relaxed human cardiac thick filament (8G4L),
    axis = z, M-line towards +z, first crown near z = 0. {role: [chains]}"""
    e = entry("8g4l")
    ax = np.array([44.17, 44.17])
    A = np.mean([np.mean(list(e[c].ca.values()), 0)[:2] for c in ("G", "AG", "BG")], 0)
    F = pm.rigid(t=(-A[0], -A[1], -20.0))
    roles = {"heads": [], "tails": [], "light": [], "titin": [], "mybpc": [], "s2": []}
    for name, c in e.items():
        c = c.moved(F)
        first, last = min(c.ca), max(c.ca)
        k = name[-1]
        if k in "mn" and last == 1084:
            roles["titin"].append(c)
        elif first == 658:
            roles["mybpc"].append(c)
        elif last <= 200:
            roles["light"].append(c)
        elif first < 100:
            roles["heads"].append(c.part(1, 845))
            roles["s2"].append(c.part(846, 960))       # links that follow the folded heads
            roles["tails"].append(c.part(961, 2000))
        else:
            roles["tails"].append(c)
    return roles


if __name__ == "__main__":
    a, rise, twist = ref_actin()
    print("8A2T rise %.3f nm twist %.2f deg" % (rise, twist))
    for s in ("off", "on"):
        r, T, rise, twist = thin(s)
        print(s, "rise %.3f twist %.2f" % (rise, twist), "Tm radius",
              [round(float(np.hypot(*np.mean(c.xyz, 0)[:2])), 2) for c in r["tropomyosin"]])
    # tropomyosin shift between states, on the same actin
    ro, rf = thin("on")[0], thin("off")[0]
    for i in range(4):
        x, y = ro["tropomyosin"][i], rf["tropomyosin"][i]
        k = sorted(set(x.ca) & set(y.ca))
        d = np.array([np.linalg.norm(x.ca[j][:2] - y.ca[j][:2]) for j in k])
        ang = np.array([np.degrees(np.arctan2(*x.ca[j][1::-1]) - np.arctan2(*y.ca[j][1::-1])) for j in k])
        ang = (ang + 180) % 360 - 180
        print("Tm", i, "lateral shift nm mean %.2f max %.2f; azimuth mean %.1f" % (d.mean(), d.max(), ang.mean()))
    st, info = states()
    for k, v in info.items():
        print(k, v)
    P, R = st["primed"]["heavy"], st["rigor"]["heavy"]
    for res in (760, 800, 840):
        if res in P.ca and res in R.ca:
            print("lever res", res, "primed", P.ca[res].round(2), "rigor", R.ca[res].round(2),
                  "axial move %.2f nm" % (R.ca[res] - P.ca[res])[2])
    a5, b5 = st["_myo5"]["primed"], st["_myo5"]["post"]
    k = [r for r in sorted(a5.ca) if r in b5.ca][-1]
    print("myo5 res", k, "axial move %.2f" % (b5.ca[k] - a5.ca[k])[2], "motor shift",
          pm.kabsch([a5.ca[r] for r in range(200, 600) if r in a5.ca and r in b5.ca],
                    [b5.ca[r] for r in range(200, 600) if r in a5.ca and r in b5.ca])[1])
    print({k: len(v) for k, v in thick().items()})
