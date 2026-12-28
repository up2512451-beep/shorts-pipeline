"""Cross-bridges in the overlap zone: one thick filament between thin ones, with real
heads docked on real actin sites.  [--final]  Lower half-sarcomere: M-line is up."""
import numpy as np

import assembly as A
import molib as M
import pdbmesh as pm
import scene_cycle as C
import scene_thin as T
from molib import kl

S = 10.0
SPACING = 23.0          # thick-thin centre distance, nm (d10 = 34.5 nm)


def main():
    w, h, spp = M.final()
    sc = kl.reset()
    kl.setup_render(sc, w, h, spp)
    fog = (20, 30)
    th = A.thick()
    win = lambda x: x[(x[:, 2] > -6.0) & (x[:, 2] < 42.9)]   # overlap hides the joins
    cat = lambda r: np.vstack([c.xyz for c in th[r]])
    core = M.mesh("core", [(*M.surf(win(cat("tails")), 0.32, 60000), M.protein("tails", fog=fog)),
                           (*M.surf(cat("titin"), 0.32, 24000), M.protein("titin", fog=fog))], S)
    for k in range(-2, 3):
        M.add(core, pm.rigid(t=(0, 0, k * 42.9 - 16)), S)
    st, _ = A.states()
    act0 = A.ref_actin()[0]
    roles, T14, _, _ = A.thin("myosin")
    Tinv = np.linalg.inv(T14)
    n = 0
    for i, deg in enumerate((0, 180, 60, 120)):          # two in the picture plane, two behind
        a = np.radians(deg)
        X = pm.rigid(t=(SPACING * np.cos(a), SPACING * np.sin(a), -14 + 9 * i)) @ pm.rotz((0, 150, 200, 330)[i])
        T.thin_objects("myosin", range(-3, 3), X, fog=fog)
        cand = []
        for k in range(-3, 3):
            W = np.linalg.matrix_power(T14 if k >= 0 else Tinv, abs(k))
            for c in roles["actin"]:
                D = X @ W @ pm.superpose(act0, c, trim=0)[0]
                for name in ("primed", "rigor"):
                    tip = st[name]["heavy"].ca[840]
                    cand.append((D, name, pm.apply(D, tip)))
        for crown in range(-4, 5):                       # one head per crown per thin filament
            z = crown * 14.3
            want = "primed" if (crown + i) % 2 else "rigor"
            goal = np.array([10.5 * np.cos(a), 10.5 * np.sin(a), z])
            best = min((c for c in cand if c[1] == want), key=lambda c: np.linalg.norm(c[2] - goal))
            tip = best[2]
            if np.linalg.norm(tip - goal) > 9.0 or np.hypot(*tip[:2]) < 8.0:
                continue                                  # no actin site in reach: head stays off
            C.head(st[best[1]], best[0], f"b{n}_")
            u = tip[:2] / np.hypot(*tip[:2])
            p = [tip, np.array([*(u * 9.0), tip[2] + 5]), np.array([*(u * 7.6), tip[2] + 13]),
                 np.array([*(u * 6.5), tip[2] + 20])]
            t = np.linspace(0, 1, 20)[:, None]            # Bezier for the flexible S2 link
            q = (1 - t) ** 3 * p[0] + 3 * (1 - t) ** 2 * t * p[1] + 3 * (1 - t) * t ** 2 * p[2] + t ** 3 * p[3]
            M.tube(f"s2_{n}", q, 0.9, M.protein("tails", fog=fog), S)
            n += 1
            print(i, best[1], 'miss %.1f nm' % np.linalg.norm(tip - goal))
    print("attached heads", n)
    M.lights(sc, (0, 0, 0), 4.0, rim_gain=0.5)
    kl.add_camera(sc, (4, -22, 3), (0, 0, 0), 84)
    M.render(sc, "crossbridges")


if __name__ == "__main__":
    main()
