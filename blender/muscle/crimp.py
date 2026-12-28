"""Collagen crimp straightening under stretch, drawn to true scale.
python crimp.py compare out.png [w h samples]      four fascicles at 0, 1, 3, 8 % strain
python crimp.py single STRAIN out.png [w h samples] one fascicle, for sequences
Model: each fibre is a rounded zigzag of fixed path length. Stretch flattens the wave first;
only when it is flat does the fibre itself have to lengthen."""
import sys
from geo import *
import anatomy as A

UNIT = 150.0                 # um per Blender unit
FIBRE_UM, FASC_UM = 26.0, 170.0
LENGTH_UM = 1200.0
ROUND = .55                  # 0 sharp zigzag, large = sine-like corners

def slope(z, a, L):
    """Rounded zigzag slope with peak tan(angle)=a."""
    return a * np.tanh(np.sin(2 * np.pi * z / L) / ROUND) / np.tanh(1 / ROUND)

def path_ratio(a):
    """Path length over straight length, minus one."""
    z = np.linspace(0, 1, 4001)[:-1]
    return np.sqrt(1 + slope(z, a, 1) ** 2).mean() - 1

A0 = math.tan(math.radians(A.CRIMP_ANGLE))
TOE = path_ratio(A0)         # strain at which the crimp is used up

def crimp_state(strain):
    """Return (slope amplitude, fibre's own strain) at this tissue strain."""
    want = (1 + TOE) / (1 + strain) - 1
    if want <= 0:
        return 0.0, (1 + strain) / (1 + TOE) - 1
    lo, hi = 0.0, A0
    for _ in range(50):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if path_ratio(mid) < want else (lo, mid)
    return hi, 0.0

def fascicle(x0, strain, mats, seed=2, broken=0, z0=-4.0):
    a, own = crimp_state(strain)
    H = LENGTH_UM / UNIT * (1 + strain)
    Lw = A.CRIMP_LENGTH / UNIT * (1 + strain)
    P = Path([(x0, 0, z0), (x0, 0, z0 + H)], up=(0, 1, 0))
    R = FASC_UM / UNIT / 2 * (1 - .4 * strain)
    n = round((FASC_UM / FIBRE_UM) ** 2 * .9)
    polys = cells(ellipse(1, .8, 48, .04, seed), n, seed)
    st = np.linspace(0, H, 420)
    parts, hot = [], []
    front = sorted(range(n), key=lambda i: area_centroid(polys[i])[1][1])[2:2 + broken]
    for i, p in enumerate(polys):
        q = soften(p, .022, 16)
        rng = np.random.default_rng(seed * 100 + i)
        ph = rng.normal(0, .035) * Lw
        def wave(z, a):
            y = np.cumsum(slope(z + ph, a, Lw)) * (z[1] - z[0])
            return np.c_[y - y.mean(), .25 * (y - y.mean())]
        trim = H - rng.uniform(0, .05)
        if i in front:                       # snapped fibre: both ends spring back into crimp
            zb = H * rng.uniform(.42, .62)
            a2 = A0 * .9
            for s0, s1, d in ((0, zb - .22, 1), (zb + .22, trim, -1)):
                s = np.linspace(s0, s1, 220)
                far = np.clip(1 - np.abs(s - zb) / 1.5, 0, 1)
                w = wave(s, a2) * far[:, None] ** .7
                w[:, 1] -= .10 * far ** 2 + .02
                sc_ = 1 - .75 * np.clip(1 - np.abs(s - zb + (.22 if d > 0 else -.22)) / .22, 0, 1) ** 2
                c = q.mean(0) * R
                hot.append(sweep(P, s, (q * R - c), sc_, w + c, cap0=True, cap1=True))
            continue
        parts.append(sweep(P, st * trim / H, q * R, None, wave(st * trim / H, a), bevel=.015))
    make_mesh("fibres", parts, mats[0])
    if hot:
        make_mesh("snapped", hot, mats[1])
    # endotenon sleeve over the lower half
    make_mesh("endotenon", [sweep(P, np.linspace(0, H * .30, 90), ellipse(1, .8, 48, .04, seed) * R * 1.09, None,
              np.c_[(lambda y: y - y.mean())(np.cumsum(slope(np.linspace(0, H * .30, 90), a, Lw)) * H * .30 / 89), np.zeros(90)] * .8, cap1=False)], mats[2])
    print("INFO strain %4.1f%%  crimp angle %4.1f deg  fibre's own stretch %3.1f%%  length %.0f um"
          % (strain * 100, math.degrees(math.atan(a)), own * 100, H * UNIT))

def collagen_mats():
    f = material("collagen", "#E9DCC6", .38, .12, var=.16, bump=.9, bump_scale=70, stretch=26, bump_dist=.02, streak=.22)
    h = material("collagen_hot", "amber", .4, .1, bump=.9, bump_scale=70, stretch=26, bump_dist=.02, streak=.2)
    return f, h, sheath_material("endotenon", "bone", face=.10, edge=.6)

if __name__ == "__main__":
    print("INFO crimp is used up at %.2f%% strain (sharp zigzag limit %.2f%%)" % (TOE * 100, (1 / math.cos(math.radians(A.CRIMP_ANGLE)) - 1) * 100))
    mode = sys.argv[1]
    rest = sys.argv[2:] if mode == "compare" else sys.argv[3:]
    w, h, sp = (int(x) for x in (rest[1:4] or (540, 960, 24)))
    sc = start(w, h, sp)
    m = collagen_mats()
    if mode == "compare":
        for k, e in enumerate((0, .01, .03, .08)):
            fascicle((k - 1.5) * 1.36, e, m, broken=5 if e >= A.TENDON_FAIL_STRAIN[0] else 0)
        lights((0, 0, .3), 4.6, .55)
        kl.add_camera(sc, (0, -24, 3.4), (0, 0, .25), 82)
    else:
        e = float(sys.argv[2])
        fascicle(0, e, m, broken=5 if e >= A.TENDON_FAIL_STRAIN[0] else 0)
        lights((0, 0, .3), 4.0, .55)
        kl.add_camera(sc, (0, -14, 2.2), (0, 0, .2), 82)
    render(rest[0])
