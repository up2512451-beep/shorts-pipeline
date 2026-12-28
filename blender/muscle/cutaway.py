"""Belly > fascicle > fibre > myofibrils, each drawn out of the level before.
python cutaway.py out.png [width height samples]
EXAGGERATION: every pulled-out element widens as it leaves its parent (factors printed)."""
import sys
from geo import *
import anatomy as A

N_FASC, N_FIB, N_MYO = 26, 42, 60
R_BELLY, R_FASC, R_FIB, R_MYO = 1.75, 0.80, 0.42, 0.115    # drawn radii

def grow(s, s_out, r0, r1, L=.9):
    """Drawn radius along a pulled-out element: r0 inside the parent, easing to r1."""
    x = np.clip((np.asarray(s) - s_out) / L, 0, 1)
    return r0 + (r1 - r0) * x * x * (3 - 2 * x)

def pick(polys, target):
    return min(range(len(polys)), key=lambda i: np.hypot(*(area_centroid(polys[i])[1] - target)))

def cut_face(path, s, outline, radius, n, seed, inset, depth, short, bev, skip=None):
    """Child ends filling a cut face. Returns parts, polys (unit outline space)."""
    polys = cells(outline, n, seed)
    parts = []
    for i, p in enumerate(polys):
        q = soften(p, inset, 20)
        if q is None or i == skip:
            continue
        e = short * np.random.default_rng(seed * 997 + i).uniform(-1, 1)
        parts.append(sweep(path, [s - depth, s - depth / 2, s + e], q * radius, bevel=bev))
    return parts, polys

def build():
    m_fasc = material("fascicle", MUSCLE, .40, .12, var=.18, bump=.8, bump_scale=16, stretch=9, streak=.35)
    m_fib = material("fibre", "#C24A55", .42, .12, var=.2, bump=.4, bump_scale=60, bump_dist=.01, Specular_IOR_Level=.2)
    m_fibL = material("fibre_long", "#C24A55", .36, .1, var=.14, bump=.5, bump_scale=45, stretch=20, bump_dist=.02, streak=.2, Specular_IOR_Level=.25,
                      bands=(.055, [(0, "#8E2A36"), (.18, "#D0606A"), (.6, "#D0606A"), (1, "#8E2A36")]))
    # one sarcomere: Z line, I band, A band, H zone, A band, I band
    m_myo = material("myofibril", "#DD6666", .38, bump=.8, bump_scale=60, stretch=30, bump_dist=.015, streak=.18, bands=(2 * R_MYO * A.SARCOMERE / A.MYOFIBRIL_DIAM, [
        (0, "#F8E7D8"), (.03, "#F8E7D8"), (.045, "#D88B84"), (.20, "#D88B84"), (.23, "#7A1826"),
        (.46, "#A83242"), (.50, "#C25560"), (.54, "#A83242"), (.77, "#7A1826"), (.80, "#D88B84"), (.96, "#D88B84"), (.975, "#F8E7D8")]))
    m_ct = material("connective", "#D9CFC4", .55, .1, bump=.4, bump_scale=30)
    m_sarc = material("sarcoplasm", MUSCLE_DEEP, .5)
    m_epi = sheath_material("epimysium", face=.16, edge=.85)
    m_peri = sheath_material("perimysium", face=.12, edge=.8)
    m_endo = sheath_material("endomysium", "ice", face=.06, edge=.55)
    m_nuc = material("nucleus", "ice", .3, Emission_Color=kl.rgba("ice"), Emission_Strength=.25)
    m_cap = material("capillary", "amber", .35)

    # ---- belly
    bp = Path([(-1.3, .9, -8.2), (-1.3, .8, -6.0), (-1.0, .5, -4.4), (-.6, -.25, -2.9)], up=(0, .3, 1))
    s1 = bp.L
    out0 = ellipse(1.0, .86, 64, .05, 3)
    polys = cells(out0, N_FASC, 5)
    kf = pick(polys, np.array([.25, .30]))
    st = np.linspace(0, s1, 60)
    taper = 1 - .30 * (1 - st / s1) ** 2
    parts, ends, mats = [], [], []
    for i, p in enumerate(polys):
        q = soften(p, .018, 40)
        rng = np.random.default_rng(i)
        lift = rng.uniform(-.05, .05)
        wob = np.c_[np.sin(st * 1.1 + rng.uniform(0, 6)), np.cos(st * .9 + rng.uniform(0, 6))] * .012
        if i != kf:
            parts.append(sweep(bp, st + lift * (st / s1), q * R_BELLY, taper, wob, cap1=True))
            c = area_centroid(q)[1]; r = 1.0
            e, _ = cut_face(bp, s1 + lift + .05, q, R_BELLY, N_FIB, 100 + i, .0035, .09, .012, .008)
            ends += e
    make_mesh("fascicles", parts, m_fasc)
    make_mesh("fibre_ends", ends, m_fib)
    make_mesh("belly_matrix", [sweep(bp, np.linspace(0, s1 - .12, 50), out0 * R_BELLY * .90,
                                    1 - .30 * (1 - np.linspace(0, s1 - .12, 50) / s1) ** 2)], m_ct)
    # epimysium: cut back below the face with a ragged edge
    v = sweep(bp, np.linspace(0, s1 - .95, 50), out0 * R_BELLY * 1.025,
              1 - .30 * (1 - np.linspace(0, s1 - .95, 50) / s1) ** 2, cap1=False)
    V = v[0]; n = 64; T = bp.T[-1]
    w = np.linspace(0, 1, 50).repeat(n) ** 6
    a = np.tile(np.linspace(0, 2 * np.pi, n, endpoint=False), 50)
    V += T * (w * (.16 * np.sin(3 * a + 1) + .07 * np.sin(7 * a)))[:, None]
    ep = make_mesh("epimysium", [v], m_epi)

    # ---- one fascicle drawn out
    qf = soften(polys[kf], .018, 40)
    cf = area_centroid(qf)[1]
    af = np.sqrt(area_centroid(qf)[0] / np.pi) * R_BELLY       # true drawn radius inside belly
    uf = (qf - cf) * R_BELLY / af                              # unit-radius shape
    p0, T0 = bp.world(s1, cf * R_BELLY), bp.T[-1]
    fp = Path([p0 - T0 * .3, p0 + T0 * 1.2, (.95, -.5, -.9), (.80, -1.05, .30)], up=bp.N[-1])
    st = np.linspace(0, fp.L - .05, 70)
    make_mesh("fascicle_out", [sweep(fp, st, uf * .93, grow(st, .3, af, R_FASC), cap1=True)], m_ct)
    fpolys = cells(uf, N_FIB, 21)
    kb = pick(fpolys, np.array([-.30, .34]))
    parts = []
    st2 = np.linspace(0, fp.L + .06, 70)
    for i, p in enumerate(fpolys):
        q = soften(p, .011, 28)
        if i != kb:
            parts.append(sweep(fp, st2 + np.random.default_rng(i).uniform(-.03, .03) * st2 / fp.L, q,
                               grow(st2, .3, af, R_FASC), bevel=.015))
    make_mesh("fibres", parts, m_fibL)
    st3 = np.linspace(0, fp.L - .75, 50)
    v = sweep(fp, st3, uf * 1.05, grow(st3, .3, af, R_FASC), cap1=False)
    a = np.tile(np.linspace(0, 2 * np.pi, 40, endpoint=False), 50)
    v[0][:] += fp.T[-1] * (np.linspace(0, 1, 50).repeat(40) ** 6 * (.09 * np.sin(2 * a) + .04 * np.sin(5 * a)))[:, None]
    make_mesh("perimysium", [v], m_peri)

    # ---- one fibre drawn out
    qb = soften(fpolys[kb], .016, 36)
    cb = area_centroid(qb)[1]
    ab = np.sqrt(area_centroid(qb)[0] / np.pi) * R_FASC
    ub = (qb - cb) * R_FASC / ab
    p0, T0 = fp.world(fp.L, cb * R_FASC), fp.T[-1]
    bpth = Path([p0 - T0 * .3, p0 + T0 * 1.3, (-.55, -1.0, 2.1), (-.55, -1.5, 3.25)], up=fp.N[-1])
    LB = bpth.L
    st = np.linspace(0, LB, 80)
    gb = lambda s: grow(s, .3, ab, R_FIB)
    make_mesh("fibre_out", [sweep(bpth, st, ub * .985, gb(st), cap1=False), ], m_fibL)
    make_mesh("sarcoplasm", [sweep(bpth, [LB - .1, LB - .005], ub * .98 * R_FIB)], m_sarc)
    mp = cells(ub, N_MYO, 33)
    keep = [pick(mp, np.array(t)) for t in ((.40, .30), (.14, .45), (-.16, .30), (-.42, .40), (.05, .05))]
    ends = []
    for i, p in enumerate(mp):
        q = soften(p, .030, 18)
        if q is not None and i not in keep:
            ends.append(sweep(bpth, [LB - .1, LB, LB + .09 + .025 * np.sin(i * 7)], q * R_FIB, bevel=.01))
    make_mesh("myo_ends", ends, material("myo_end", "#E08A86", .5, var=.2, Specular_IOR_Level=.2))
    st3 = np.linspace(.1, LB - .5, 50)
    make_mesh("endomysium", [sweep(bpth, st3, ub * 1.05, gb(st3), cap1=False)], m_endo)
    # peripheral nuclei, flattened against the membrane
    nuc = []
    rng = np.random.default_rng(4)
    for k, s in enumerate(np.linspace(1.0, LB - .18, 11)):
        ang = -np.pi / 2 + 1.25 * np.sin(k * 2.4) + rng.uniform(-.2, .2)
        j = int(np.argmin(np.abs(np.angle(np.exp(1j * (np.arctan2(ub[:, 1], ub[:, 0]) - ang))))))
        xy = ub[j] * gb(np.array([s]))[0]
        c, b, n_, t = [x[0] for x in bpth.at(np.array([s]))]
        o = b * xy[0] + n_ * xy[1]; o /= np.linalg.norm(o)
        nuc.append(ellipsoid(c + b * xy[0] + n_ * xy[1], [t, o, np.cross(t, o)], (.105, .022, .042)))
    make_mesh("nuclei", nuc, m_nuc)
    # capillaries: about three per fibre, wandering along its surface, with a cross-link
    caps, lines = [], []
    for k, a0 in enumerate((-2.35, -1.45, -.35)):
        s = np.linspace(.45, LB - .55 - .15 * k, 60)
        ang = a0 + .28 * np.sin(s * 3.1 + k * 2) + .12 * np.sin(s * 7 + k)
        c, b, n_, t = bpth.at(s)
        j = np.array([np.argmin(np.abs(np.angle(np.exp(1j * (np.arctan2(ub[:, 1], ub[:, 0]) - x))))) for x in ang])
        rr = np.hypot(*ub[j].T) * gb(s) * 1.09 + .012
        rr = np.convolve(np.pad(rr, 4, "edge"), np.ones(9) / 9, "valid")
        P = c + b * (rr * np.cos(ang))[:, None] + n_ * (rr * np.sin(ang))[:, None]
        lines.append(P); caps.append(tube(P, .030))
    a, b = lines[0][30], lines[1][36]
    mid = (a + b) / 2 + np.array([0, -.06, 0])
    caps.append(tube([a, a * .4 + mid * .6, b * .4 + mid * .6, b], .026))
    make_mesh("capillaries", caps, m_cap)

    # ---- three myofibrils drawn out
    parts = []
    tips = [(1.05, -2.0, 5.15), (.45, -1.9, 5.75), (-.22, -1.9, 5.45), (-.80, -1.8, 5.65), (.30, -2.2, 4.75)]
    for k, tip in zip(keep, tips):
        q = soften(mp[k], .022, 24); c = area_centroid(q)[1]
        r = np.sqrt(area_centroid(q)[0] / np.pi) * R_FIB
        p0 = bpth.world(LB, c * R_FIB); T0 = bpth.T[-1]
        tip = np.array(tip)
        P = Path([p0 - T0 * .15, p0 + T0 * .45, tip * .6 + p0 * .4, tip], up=bpth.N[-1])
        s = np.linspace(0, P.L, 160)
        u = (q - c) * R_FIB / r
        period = 2 * R_MYO * A.SARCOMERE / A.MYOFIBRIL_DIAM
        parts.append(sweep(P, s, u, grow(s, .1, r, R_MYO, .8) * (1 - .035 * np.cos(2 * np.pi * s / period)), bevel=.02))
    make_mesh("myofibrils", parts, m_myo)
    print("EXAGGERATION as drawn relative to its size inside the parent: fascicle x%.1f, fibre x%.1f, myofibril x%.1f"
          % (R_FASC / af, R_FIB / ab, R_MYO / r))
    d = A.diameter(A.FIBRE_CSA_PRE)
    print("COUNTS drawn vs real per parent: fibres/fascicle %d vs ~%d (1 mm fascicle); myofibrils/fibre %d vs ~%d"
          % (N_FIB, .785 * A.FASCICLE_DIAM ** 2 / A.FIBRE_CSA_PRE, N_MYO, .85 * A.FIBRE_CSA_PRE / (.785 * A.MYOFIBRIL_DIAM ** 2)))
    print("NUCLEI and CAPILLARIES: capillary drawn %.0f um wide on a %.0f um fibre" % (.06 / (2 * R_FIB) * d, d))

if __name__ == "__main__":
    out = sys.argv[1]; w, h, sp = (int(x) for x in (sys.argv[2:5] or (540, 960, 24)))
    sc = start(w, h, sp)
    build()
    lights((0, -.5, 0.5), 4.5)
    kl.add_camera(sc, (0, -21, 6.6), (0, -.6, .75), 66)
    render(out)
