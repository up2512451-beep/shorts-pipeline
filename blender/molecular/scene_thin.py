"""Thin filament, calcium off / on.   --mode hero | shift | bare     [--final]
hero:  Ca-bound filament on a diagonal. shift: off and on side by side, binding sites lit.
bare:  plain F-actin built from ONE subunit with the helical symmetry."""
import numpy as np

import assembly as A
import molib as M
import pdbmesh as pm
from molib import kl

S = 10.0            # nm per Blender unit
SIG, TRIS = 0.28, {"actin": 5000, "tropomyosin": 5000, "troponin_t": 4000,
                   "troponin_i": 4000, "troponin_c": 3500}


def thin_objects(state, repeats, X=np.eye(4), fog=None, sites=False, sig=SIG,
                 only=None, color=None, emit=0.0):
    roles, T, _, _ = A.thin(state)
    for role, chains in roles.items():
        if only and role not in only:
            continue
        for i, c in enumerate(chains):
            r = role
            if role == "actin" and i % 2:
                r = "actin_alt"
            v, f = M.surf(c.xyz, sig, TRIS[role] * (4 if sites and role == "actin" else 1))
            parts = [(v, f, M.protein(r, fog=fog, color=color, emit=emit))]
            me = M.mesh(f"{state}_{role}{i}", parts, S)
            if sites and role == "actin":     # myosin footprint (from 5H53) in amber
                M.paint(me, v, c.xyz, np.isin(c.res, A.site_residues()).astype(float), parts[0][2], "amber")
            for k in repeats:
                M.add(me, X @ np.linalg.matrix_power(T, k) if k >= 0 else
                      X @ np.linalg.matrix_power(np.linalg.inv(T), -k), S)




def main():
    mode = M.arg("mode", "hero")
    w, h, spp = M.final()
    sc = kl.reset()
    kl.setup_render(sc, w, h, spp)
    if mode == "hero":
        tilt = pm.rigid(pm.kabsch(np.eye(3), np.eye(3))[0][:3, :3])
        a = np.radians(28)
        tilt[:3, :3] = [[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]]
        thin_objects("on", range(-2, 3), tilt @ pm.rigid(t=(0, 0, -19)), fog=(17, 27))
        kl.studio_lights(sc, (0, 0, 0), 3.2)
        kl.add_camera(sc, (0, -17, 3), (0, 0, 0), 110)
    elif mode == "bare":
        a, rise, twist = A.ref_actin()
        v, f = M.surf(a.xyz, 0.25, 9000)
        me = [M.mesh("a%d" % i, [(v, f, M.protein(r))], S) for i, r in enumerate(("actin", "actin_alt"))]
        for k in range(-20, 21):
            M.add(me[k % 2], A.helix(k, rise, twist), S)
        kl.studio_lights(sc, (0, 0, 0), 2.5)
        kl.add_camera(sc, (0, -16, 0), (0, 0, 0), 90)
    elif mode == "track":               # three tropomyosin positions on one filament
        X = pm.rotz(M.arg("spin", 62.0)) @ pm.rigid(t=(0, 0, -40))
        thin_objects("off", range(-1, 4), X, sites=True, only=("actin",))
        for state, col, e in (("off", "#475569", 0), ("on", "bone", 0), ("myosin", "white", 0.35)):
            thin_objects(state, range(-1, 4), X, only=("tropomyosin",), color=col, emit=e)
        M.lights(sc, (0, 0, 0), 2.2, rim_gain=0.5)
        kl.add_camera(sc, (0, -18, 0), (0, 0, 0), 170)
    else:
        spin = pm.rotz(M.arg("spin", 52.0))
        for state, x in (("off", -7.2), ("on", 7.2)):
            thin_objects(state, range(-1, 4), pm.rigid(t=(x, 0, -40)) @ spin, sites=True)
        M.lights(sc, (0, 0, 0), 2.6, rim_gain=0.6)
        kl.add_camera(sc, (0, -18, 0), (0, 0, 0), 125)
    M.render(sc, "thin_" + mode)


if __name__ == "__main__":
    main()
