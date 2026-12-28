"""Parallel versus pennate muscle contracting, driven by the parallelogram equations.
python pennate.py FRAME(0..1) out.png [w h samples]     one frame
python pennate.py table [n]                             values only
Pennate: thickness t and volume fixed (measured, Maganaris/Narici: about 17 mm at rest and MVC), so
  sin(theta) = t / Lf,  aponeurosis length La = area / t is constant,
  and the tendon moves by Lf0*cos(theta0) - Lf*cos(theta).
Parallel: same fibre shortening; volume fixed, so width and depth both grow by sqrt(L0/L)."""
import sys
from geo import *
import anatomy as A

MM = 1 / 16.0                               # Blender units per millimetre
L0 = A.MG_FASCICLE_REST
T = L0 * math.sin(math.radians(A.MG_PENNATION_REST))    # 16.2 mm, from the measured length and angle
LA = 62.0                                   # aponeurosis length, mm: chosen for the frame
D = 14.0                                    # slab depth, mm: chosen for the frame
PAR_R = 6.5                                 # parallel muscle radius at rest, mm: chosen for the frame

def state(x):
    """x: 0 rest, 1 maximal contraction. Everything else follows from fibre length."""
    Lf = L0 + (A.MG_FASCICLE_MVC - L0) * x
    th = math.asin(T / Lf)
    k = Lf / L0
    return dict(Lf=Lf, theta=math.degrees(th), thick=Lf * math.sin(th), fibre_w=1 / math.sqrt(k),
                excursion=L0 * math.cos(math.radians(A.MG_PENNATION_REST)) - Lf * math.cos(th),
                shorten=L0 - Lf, vol=LA * T * D / 1000,
                parL=L0 * k, parR=PAR_R / math.sqrt(k), parV=math.pi * PAR_R ** 2 / k * L0 * k / 1000)

def table(xs):
    print("# x  fibre_mm  angle_deg  thickness_mm  tendon_travel_mm  gear  fibre_width_x  pennate_cm3 | parallel_len_mm  radius_mm  cm3")
    for x in xs:
        s = state(x)
        print("f%.2f %7.1f %9.1f %11.1f %14.1f %9.2f %9.2f %11.2f | %10.1f %10.1f %8.2f" % (x, s["Lf"], s["theta"], s["thick"], s["excursion"],
              s["excursion"] / s["shorten"] if s["shorten"] else 1 / math.cos(math.radians(s["theta"])), s["fibre_w"], s["vol"], s["parL"], s["parR"], s["parV"]))

def pcsa():
    """Physiological area = volume / fibre length (cm2), pennate then parallel."""
    s = state(0)
    return s["vol"] / (L0 / 10), s["parV"] / (L0 / 10)

def spindle(u, tip=.30):
    """Belly outline along the length, normalised so the mean area is 1."""
    f = lambda v: tip + (1 - tip) * np.sin(np.pi * np.clip(v, 0, 1)) ** .65
    v = np.linspace(0, 1, 400)
    return f(np.asarray(u)) / np.sqrt((f(v) ** 2).mean())

def build(x):
    s = state(x)
    act = lambda a, b: tuple(a[i] + (b[i] - a[i]) * x for i in range(3))
    m_fib = material("fibre", "#B23A48", .38, .12, var=.18, bump=.6, bump_scale=22, stretch=16, streak=.25)
    m_ten = material("tendon", "#E3D7C3", .35, .1, bump=.8, bump_scale=18, stretch=22, streak=.18)
    m_ref = material("ref", "ice", .5, Emission_Color=kl.rgba("ice"), Emission_Strength=1.2)
    # ---------------- parallel, left. Top fixed at z=+top, insertion rises
    X0, top = -1.55, 4.1
    Lm, R = s["parL"] * MM, s["parR"] * MM
    ztop = top - 1.1
    P = Path([(X0, 0, ztop), (X0, 0, ztop - Lm)], up=(0, 1, 0))
    polys = cells(ellipse(1, 1, 48), 34, 9)
    st = np.linspace(0, Lm, 70)
    prof = spindle(st / Lm) * R
    make_mesh("parallel_fibres", [sweep(P, st, soften(p, .012, 18), prof, bevel=.0, cap0=True) for p in polys], m_fib)
    make_mesh("parallel_core", [sweep(P, st, ellipse(n=32) * .93, prof, cap0=True)], material("core", MUSCLE_DEEP, .6))
    for z0, z1, a, b in ((ztop + 1.6, ztop - .28, 0, 1), (ztop - Lm + .28, ztop - Lm - 4.9, 1, 0)):
        Q = Path([(X0, 0, z0), (X0, 0, z1)], up=(0, 1, 0))
        q = np.linspace(0, Q.L, 60)
        near = np.clip(1 - (q if a else Q.L - q) / .75, 0, 1)
        r = .17 + (spindle(0) * R * 1.05 - .17) * near ** 1.5
        make_mesh("p_tendon", [sweep(Q, q, ellipse(1, .8, 32), r, cap0=True)], m_ten)
    # ---------------- pennate, right. Two parallel aponeuroses, fibres between them
    th = math.radians(s["theta"])
    t, la, lf = T * MM, LA * MM, s["Lf"] * MM
    xl, xr = 1.05 - t / 2, 1.05 + t / 2
    zt = top - .35                                    # proximal end of the left aponeurosis, fixed
    drop = lf * math.cos(th)                          # distal plate sits this far down
    nrow, ncol = 15, 4
    dz = la / nrow
    w = dz * math.sin(th)                             # fibre width across, in plane: area conserved
    parts = []
    for i in range(nrow):
        for j in range(ncol):
            rng = np.random.default_rng(i * 9 + j)
            z = zt - (i + .5) * dz
            y = (j - (ncol - 1) / 2) * D * MM / ncol
            a, b = np.array([xl, y, z]), np.array([xr, y, z - drop])
            F = Path([a, b], up=(0, 1, 0))
            cell = ellipse(w / 2 * .97, D * MM / ncol / 2 * .97, 24)
            e = np.sign(cell) * np.abs(cell / np.abs(cell).max(0)) ** .72 * np.abs(cell).max(0)   # squared-off, packed
            q = np.linspace(0, F.L, 14)
            part = sweep(F, q, e, None, None, cap0=True)
            V = part[0]                               # shear so the ends lie flat on the aponeuroses
            cx = xl + (part[2][:, 2] / F.L) * (xr - xl)
            V += F.T[0] * ((cx - V[:, 0]) / F.T[0][0])[:, None]
            parts.append(part)
    make_mesh("pennate_fibres", parts, m_fib)
    # aponeuroses and their tendons: flat plates tapering to a cord
    def plate(x, z0, z1, taper_at_start):
        Q = Path([(x, 0, z0), (x, 0, z1)], up=(0, 1, 0))
        q = np.linspace(0, Q.L, 90)
        d = q if taper_at_start else Q.L - q
        thick = np.interp(d, [0, la], [.030, .10])
        V = sweep(Q, q, ellipse(1, 1, 28), None, None, cap0=True)
        v = V[0]
        ax = np.r_[np.repeat(thick, 28), np.full(28, thick[0]), np.full(28, thick[-1])]
        dep = np.interp(d, [0, la * .97, la * 1.10], [D * MM / 2 * 1.04, D * MM / 2 * 1.04, .17])
        ay = np.r_[np.repeat(dep, 28), np.full(28, dep[0]), np.full(28, dep[-1])]
        ax = np.maximum(ax, np.interp(np.r_[np.repeat(d, 28), np.full(28, d[0]), np.full(28, d[-1])], [la, la * 1.10], [0, .17]))
        v[:, 0] = x + (v[:, 0] - x) * ax
        v[:, 1] *= ay
        return V
    make_mesh("apo_prox", [plate(xl - .05, zt + 1.4, zt - la, False)], m_ten)
    make_mesh("apo_dist", [plate(xr + .05, zt - drop, zt - drop - la - 1.9, True)], m_ten)
    # travel markers: a ring on each lower tendon and a fixed tick at its resting height
    s0 = state(0)
    zp0 = -4.25
    for xc, rise in ((X0, s["shorten"] * MM), (xr + .05, s["excursion"] * MM)):
        ring = Path([(xc, 0, zp0 + rise - .05), (xc, 0, zp0 + rise + .05)], up=(0, 1, 0))
        make_mesh("ring", [sweep(ring, [0, .1], ellipse(n=32) * .25, cap0=True)], material("ring", "amber", .4, Emission_Color=kl.rgba("amber"), Emission_Strength=.8))
        for k in np.arange(0, rise + 1e-6, .09) if rise > .1 else [0]:
            tk = Path([(xc + .34, 0, zp0 + k - .008), (xc + .34, 0, zp0 + k + .008)], up=(0, 1, 0))
            make_mesh("tick", [sweep(tk, [0, .016], ellipse(n=16) * (.10 if k == 0 else .03), cap0=True)], m_ref)

if __name__ == "__main__":
    if sys.argv[1] == "table":
        n = int(sys.argv[2]) if len(sys.argv) > 2 else 8
        table([i / (n - 1) for i in range(n)])
        print("INFO PCSA cm2 pennate %.2f, parallel %.2f" % pcsa())
    else:
        x, out = float(sys.argv[1]), sys.argv[2]
        w, h, sp = (int(v) for v in (sys.argv[3:6] or (540, 960, 24)))
        sc = start(w, h, sp)
        build(x); table([x])
        lights((0, 0, .3), 4.4, .8)
        kl.add_camera(sc, (3.6, -26, 2.4), (-.05, 0, -.2), 86)
        render(out)
