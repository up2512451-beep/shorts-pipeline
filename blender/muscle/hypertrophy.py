"""One type II fibre before and after 24 weeks of training, to true scale, with the real
number of myofibrils on the cut face. python hypertrophy.py out.png [w h samples]
Before 5150 um2, after 6719 um2 (PMC5377411). Myofibrils: 1 um across, 85 % of the area,
and growth drawn as more myofibrils of the same size (illustrative: see PMC10928493)."""
import sys
from geo import *
import anatomy as A

UNIT = 34.0                                   # um per Blender unit
FILL = .85                                    # share of the area that is myofibril, PMC10912282

def build():
    d0, d1 = A.diameter(A.FIBRE_CSA_PRE), A.diameter(A.FIBRE_CSA_POST)
    shape = ellipse(1, .93, 72, .05, 6)
    shape /= math.sqrt(area_centroid(shape)[0] / math.pi)         # unit-area-radius outline
    old = material("myofibril_old", "#C4525C", .5, .1, var=.28, Specular_IOR_Level=.25)
    new = material("myofibril_new", "amber", .5, .1, var=.22, Specular_IOR_Level=.25,
                   Emission_Color=kl.rgba("amber"), Emission_Strength=.35)
    period = A.SARCOMERE / UNIT
    skin = material("fibre", "#B23A48", .4, .1, bump=.4, bump_scale=30, stretch=20, bump_dist=.01, streak=.15,
                    bands=(period, [(0, "#8E2A36"), (.25, "#D0606A"), (.7, "#D0606A"), (1, "#8E2A36")]))
    endo = sheath_material("endomysium", "ice", face=.03, edge=.45)
    nuc = material("nucleus", "ice", .3, Emission_Color=kl.rgba("ice"), Emission_Strength=.2)
    cap = material("capillary", "amber", .35)
    ring = material("ring", "white", .4, Emission_Color=kl.rgba("white"), Emission_Strength=1.0)
    T = np.array([0, -.60, .80])
    for k, (area, xc) in enumerate(((A.FIBRE_CSA_PRE, -1.42), (A.FIBRE_CSA_POST, 1.30))):
        R = A.diameter(area) / 2 / UNIT
        top = np.array([xc, -1.0, .75])
        P = Path([top - T * 9, top], up=(0, .8, .6))
        s = np.linspace(0, P.L, 40)
        make_mesh("fibre%d" % k, [sweep(P, s, shape * R)], skin)
        n = int(area * FILL / (math.pi / 4 * A.MYOFIBRIL_DIAM ** 2))
        polys = cells(shape * .985, n, 50 + k, relax=1)
        a_, b_ = [], []
        r_old = math.sqrt(A.FIBRE_CSA_PRE / area)
        lim = np.hypot(*(shape * r_old).T); ang = np.arctan2(shape[:, 1], shape[:, 0]); o = np.argsort(ang)
        for i, p in enumerate(polys):
            q = soften(p, .0022, 8, 1)
            if q is None: continue
            c = area_centroid(p)[1]
            z = .012 + .012 * math.sin(i * 1.7)
            part = sweep(P, [P.L - .01, P.L + z], q * R)
            out = k and np.hypot(*c) > np.interp(np.arctan2(c[1], c[0]), ang[o], lim[o], period=2 * np.pi)
            (b_ if out else a_).append(part)
        make_mesh("myofibrils%d" % k, a_, old)
        if b_:
            make_mesh("added", b_, new)
            Q = [P.world(P.L, v) + T * .045 for v in np.r_[shape, shape[:1]] * R * r_old]
            make_mesh("old_outline", [tube(np.array(Q), .011, 8)], ring)
        make_mesh("endomysium%d" % k, [sweep(P, np.linspace(0, P.L - .45, 30), shape * (R + .035), cap1=False)], endo)
        ns = []
        for j, (ss, an) in enumerate(((.35, -1.9), (.62, -.9), (1.25, -2.3), (1.55, -1.35), (2.2, -.7), (2.5, -1.95), (3.2, -1.2), (3.9, -2.2), (4.3, -1.0), (5.1, -1.7))):
            i = int(np.argmin(np.abs(np.angle(np.exp(1j * (ang - an))))))
            c, b, nn, t = [x[0] for x in P.at(np.array([P.L - ss]))]
            o_ = b * shape[i, 0] + nn * shape[i, 1]; o_ /= np.linalg.norm(o_)
            ns.append(ellipsoid(c + (b * shape[i, 0] + nn * shape[i, 1]) * R, [t, o_, np.cross(t, o_)], (6 / UNIT, 1.0 / UNIT, 2.4 / UNIT)))
        make_mesh("nuclei%d" % k, ns, nuc)
        cs = []
        for a0 in (-2.2, -.95, 1.4):                 # about three contacts per section, before and after
            s = np.linspace(.2, P.L - .5, 60)
            aa = a0 + .10 * np.sin(s * 1.3 + a0 * 3)
            r = np.interp(aa, ang[o], np.hypot(*shape.T)[o], period=2 * np.pi) * R + .08
            c, b, nn, _ = P.at(s)
            cs.append(tube(c + b * (r * np.cos(aa))[:, None] + nn * (r * np.sin(aa))[:, None], 2.5 / UNIT))
        make_mesh("capillaries%d" % k, cs, cap)
        print("INFO area %.0f um2  diameter %.1f um  myofibrils drawn %d" % (area, 2 * R * UNIT, len(a_) + len(b_)))
    print("INFO area +%.0f%%, diameter only +%.0f%%" % ((A.FIBRE_CSA_POST / A.FIBRE_CSA_PRE - 1) * 100, (d1 / d0 - 1) * 100))

if __name__ == "__main__":
    out = sys.argv[1]; w, h, sp = (int(x) for x in (sys.argv[2:5] or (540, 960, 24)))
    sc = start(w, h, sp)
    build()
    lights((0, -1, -.6), 4.4, .8)
    kl.add_camera(sc, (0, -20, 6.5), (0, -.2, -1.15), 73)
    render(out)
