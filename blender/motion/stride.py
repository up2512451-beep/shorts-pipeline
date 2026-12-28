"""One stride of maximal sprinting as joint angles over phase 0..1 (0 = right foot touchdown).

Key values are published, the curve between them is a smooth interpolation (lowest-jerk Fourier fit).
  A  Mean leg-cycle positions of elite sprinters at 10.6 m/s (Table 5), knee and ankle:
     https://jhk.termedia.pl/Kinematic-Stride-Characteristics-of-Maximal-Sprint-Running-of-Elite-Sprinters-Verification,158511,0,2.html
     contact 96 ms, step rate 4.56/s -> stride 0.439 s, stance 22 % of stride
  B  Thigh angle to vertical, men at 10.59 m/s (Table 1): https://pmc.ncbi.nlm.nih.gov/articles/PMC8580521
Not published there, so chosen here: time of peak swing knee flexion (47 %), pelvis held 10 deg
forward of standing, ankle near neutral in swing, toe bend.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator

STRIDE_S = 2 / 4.56
STANCE = .096 / STRIDE_S
PELVIS = 10.
# phase, value, is it a turning point?
THIGH = [(0, 29.8, 0), (STANCE, -24.5, 0), (.265, -25.5, 1), (1 - .11 / STRIDE_S, 76.4, 1)]
KNEE = [(0, 24, 0), (.09, 31, 1), (STANCE, 17, 0), (.47, 140, 1), (.75, 95, 0), (.96, 26, 0)]
# None = neutral. Toe-off knee uses A's stance gain (149 + 14 = 163 deg), not its 155 deg take-off row.
ANKLE = [(0, 127), (.10, 103), (.225, 147), (.33, 131), (.45, None), (.62, None), (.80, None), (.92, 119)]


def fit(keys, H, neutral=None):
    """Periodic curve through every key with least third-derivative energy."""
    rows, rhs = [], []
    k = np.arange(1, H + 1)
    for t, v, flat in keys:
        w = 2 * np.pi * k * t
        rows.append(np.r_[1, np.cos(w), np.sin(w)]); rhs.append(neutral if v is None else v)
        if flat:
            rows.append(np.r_[0, -k * np.sin(w), k * np.cos(w)]); rhs.append(0)
    A, b = np.array(rows), np.array(rhs, float)
    W = np.r_[1e-3, k ** 3., k ** 3.]
    c = (np.linalg.pinv(A / W) @ b) / W

    def f(t):
        w = 2 * np.pi * np.outer(np.asarray(t), k)
        return np.c_[np.ones(len(w)), np.cos(w), np.sin(w)] @ c
    return f


def angles(ph, neutral_ankle=113.):
    ph = np.atleast_1d(np.asarray(ph, float)) % 1
    th, kn = fit(THIGH, 12)(ph), fit(KNEE, 14)(ph)
    kt = np.array([t for t, _ in ANKLE]); kv = np.array([neutral_ankle if v is None else v for _, v in ANKLE])
    g = np.arange(-400, 1400) / 1000
    an = PchipInterpolator(np.r_[kt - 1, kt, kt + 1], np.tile(kv, 3))(g)
    k = np.exp(-.5 * (np.arange(-60, 61) / 14.) ** 2)
    an = np.interp(ph, g, np.convolve(an, k / k.sum(), "same"))
    q = dict(pelvis=np.full(len(ph), PELVIS), thigh=th, knee=kn, ankle=an, mtp=np.zeros(len(ph)))
    return {k: np.radians(v) for k, v in q.items()}


def place(rig, ph):
    """Angles plus toe bend and pelvis height, so the forefoot stays on the ground in stance.
    Returns q, z offset per frame (m); ground is z = 0."""
    ph = np.atleast_1d(ph) % 1
    grid = np.linspace(0, 1, 201)[:-1]
    q = angles(grid, np.degrees(rig.rest_q["ankle"]))
    foot = [n for n in rig.v if rig.seg.get(n) == "foot"]
    toes = [n for n in rig.v if rig.seg.get(n) == "toes"]
    vf, vt = np.concatenate([rig.v[n] for n in foot]), np.concatenate([rig.v[n] for n in toes])
    F = rig.frames(q)
    down = -F["ang"]["foot"]                             # how far the heel is above the toes
    bend = np.clip(down, 0, np.radians(50))
    st = np.where(grid < .5, 1, 0) * np.clip(1 - (grid - STANCE + .02) / .09, 0, 1)
    st = np.where(grid > .94, (grid - .94) / .06, st)
    q["mtp"] = bend * st
    F = rig.frames(q)
    lo = np.minimum(*[(np.einsum("fj,nj->fn", F[s][0][:, 2], v) + F[s][1][:, 2:]).min(1) for s, v in (("foot", vf), ("toes", vt))])
    # pelvis height: contact fixes it in stance, a free-fall arc carries it through flight; repeats each step
    h = -lo
    on = grid <= STANCE
    c0, c1 = h[on][0], h[on][-1]
    tf = (.5 - STANCE) * STRIDE_S
    x = np.clip((grid % .5 - STANCE) / (.5 - STANCE), 0, 1)
    z = np.where(grid % .5 <= STANCE, np.interp(grid % .5, grid[on], h[on]), c1 + (c0 - c1) * x + 4 * (9.81 * tf ** 2 / 8) * x * (1 - x))
    k = np.exp(-.5 * (np.arange(-12, 13) / 4.) ** 2); k /= k.sum()
    zs = np.convolve(np.r_[z[-12:], z, z[:12]], k, "valid")
    ip = lambda y: np.interp(ph, np.r_[grid, 1], np.r_[y, y[0]])
    info = dict(raw=z, contact=h[on], sink_mm=((zs - h)[on]) * 1000, clear=(zs + lo) * 1000)
    qq = {k: ip(v) for k, v in q.items()}
    return qq, ip(zs), info
