"""Tendon > fascicle > fibre > fibrils, crimped, each drawn out of the level before.
python tendon.py out.png [w h samples]"""
import sys
from geo import *
import anatomy as A
from cutaway import grow, pick, cut_face
from crimp import slope, A0, collagen_mats

R_T, R_FASC, R_FIB, R_FIBRIL = 1.55, .72, .40, .10
N_FASC, N_FIB, N_FIBRIL = 30, 34, 55

def crimp_offset(s, L, a=A0, tail=None):
    y = np.cumsum(slope(s, a, L)) * (s[1] - s[0])
    y -= y.mean()
    if tail is not None:
        y = y * tail
    return np.c_[y, np.zeros(len(s))]

def build():
    m_f, m_hot, m_endo = collagen_mats()
    m_big = material("tendon_fascicle", "#E6D2B0", .36, .1, var=.12, bump=.9, bump_scale=30, stretch=16, bump_dist=.03, streak=.25)
    m_end = material("fibre_ends", "#F1E6D3", .5, .1, var=.15, Specular_IOR_Level=.2)
    m_mat = material("matrix", "#6B5F55", .6)
    m_epi = sheath_material("epitenon", "bone", face=.07, edge=.6)
    d = 2 * R_FIBRIL
    m_fibril = material("fibril", "#E9DCC6", .35, bands=(d * 67 / 200, [(0, "#8FB6CC"), (.40, "#8FB6CC"), (.5, "#F4EADB"), (.93, "#F4EADB"), (1, "#8FB6CC")]))

    bp = Path([(-1.2, .9, -8.2), (-1.2, .8, -6.0), (-.95, .5, -4.4), (-.55, -.25, -2.9)], up=(0, .3, 1))
    out0 = ellipse(1, .80, 64, .03, 8)
    polys = cells(out0, N_FASC, 12)
    kf = pick(polys, np.array([.25, .28]))
    st = np.linspace(0, bp.L, 260)
    off = crimp_offset(st, .62, .16)
    parts, ends = [], []
    for i, p in enumerate(polys):
        if i == kf: continue
        q = soften(p, .020, 36)
        parts.append(sweep(bp, st, q * R_T, None, off))
        o = off[-1]
        e, _ = cut_face(bp, bp.L + .05, q, R_T, 26, 300 + i, .005, .09, .012, .01)
        for v in e: v[0][:] += bp.B[-1] * o[0]
        ends += e
    make_mesh("fascicles", parts, m_big); make_mesh("ends", ends, m_end)
    make_mesh("matrix", [sweep(bp, st[:-6], out0 * R_T * .90, None, off[:-6])], m_mat)
    make_mesh("epitenon", [sweep(bp, st[:-45], out0 * R_T * 1.03, None, off[:-45], cap1=False)], m_epi)

    def drawn(parent, polys, k, R_par, inset, off_end, r1, tip, mid, mat, L_cr, children, seed, target, core, sleeve):
        """One crimped child pulled out and split into its own children."""
        q = soften(polys[k], inset, 36); c = area_centroid(q)[1]
        r0 = np.sqrt(area_centroid(q)[0] / np.pi) * R_par
        u = (q - c) * R_par / r0
        T0 = parent.T[-1]
        p0 = parent.world(parent.L, c * R_par) + parent.B[-1] * off_end[0]
        P = Path([p0 - T0 * .3, p0 + T0 * 1.2, mid, tip], up=parent.N[-1])
        s = np.linspace(0, P.L, 280)
        g = grow(s, .3, r0, r1)
        o = crimp_offset(s, L_cr, tail=np.clip(s / .6, 0, 1))
        make_mesh(mat.name + "_core", [sweep(P, s[:-6], u * .92, g[:-6], o[:-6])], core)
        pl = cells(u, children, seed)
        kk = [pick(pl, np.array(t)) for t in target]
        ps = []
        for i, p in enumerate(pl):
            h = soften(p, .018, 20)
            if h is not None and i not in kk:
                ps.append(sweep(P, s, h, g, o, bevel=.014))
        make_mesh(mat.name, ps, mat)
        if sleeve:
            make_mesh(mat.name + "_sleeve", [sweep(P, s[:-70], u * 1.05, g[:-70], o[:-70], cap1=False)], sleeve)
        print("INFO %s widened x%.1f" % (mat.name, r1 / r0))
        return P, pl, kk, o[-1]

    fp, fpl, kb, o1 = drawn(bp, polys, kf, R_T, .020, off[-1], R_FASC, (.78, -1.05, .30), (.95, -.5, -.9), m_f, .62, N_FIB, 41, [(-.28, .32)], m_mat, m_endo)
    m_fib2 = material("fibre_of_fibrils", "#E6D6BC", .4, .1, var=.14, bump=.5, bump_scale=60, stretch=30, bump_dist=.01)
    gp, gpl, kk, o2 = drawn(fp, fpl, kb[0], R_FASC, .018, o1, R_FIB, (-.5, -1.5, 3.0), (-.35, -1.0, 1.9), m_fib2, .80, N_FIBRIL, 43,
                            [(.45, .25), (.16, .48), (-.14, .28), (-.42, .36), (.05, .02)], m_mat, None)
    ps = []
    for k, tip in zip(kk, [(1.0, -2.0, 4.9), (.45, -1.9, 5.6), (-.2, -1.9, 5.25), (-.85, -1.8, 5.45), (.25, -2.2, 4.4)]):
        q = soften(gpl[k], .018, 20); c = area_centroid(q)[1]
        r = np.sqrt(area_centroid(q)[0] / np.pi) * R_FIB
        T0 = gp.T[-1]; p0 = gp.world(gp.L, c * R_FIB) + gp.B[-1] * o2[0]; tip = np.array(tip)
        P = Path([p0 - T0 * .15, p0 + T0 * .45, tip * .6 + p0 * .4, tip], up=gp.N[-1])
        s = np.linspace(0, P.L, 420)
        per = d * 67 / 200
        ps.append(sweep(P, s, ellipse(n=24), grow(s, .1, r, R_FIBRIL, .8) * (1 + .02 * np.cos(2 * np.pi * (s / per - .72))), bevel=.02))
    make_mesh("fibrils", ps, m_fibril)
    print("INFO fibril widened x%.1f; D-band drawn at 67 nm on a 200 nm fibril (true ratio)" % (R_FIBRIL / r))

if __name__ == "__main__":
    out = sys.argv[1]; w, h, sp = (int(x) for x in (sys.argv[2:5] or (540, 960, 24)))
    sc = start(w, h, sp)
    build()
    lights((0, -.5, .5), 4.5, .72)
    kl.add_camera(sc, (0, -21, 6.6), (0, -.6, .70), 66)
    render(out)
