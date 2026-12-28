"""Cross-bridge cycle, four states docked on one real actin site.
--state 1..4   1 detached, primed   2 attached, primed   3 stroke done, rigor
               4 released (new ATP) with a ghost of the head's start position
--overlay 1    primed (ghost) and rigor together, to show the lever swing."""
import numpy as np

import assembly as A
import molib as M
import pdbmesh as pm
import scene_thin as thin
from molib import kl

S = 10.0


def head(state, T=np.eye(4), name="", ghost=False):
    for part, tris in (("heavy", 14000), ("elc", 3500), ("rlc", 3500)):
        c = state[part]
        mat = M.protein(part) if not ghost else ghost_mat()
        M.add(M.mesh(name + part, [(*M.surf(c.xyz, 0.27, tris), mat)], S), T, S)


def ghost_mat():
    m = M.protein("heavy", color="#7C4A03", emit=0.02)
    m.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.22
    return m


def rot_y(deg):
    a = np.radians(deg)
    return pm.rigid(np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]]))


def main():
    st, _ = A.states()
    w, h, spp = M.final()
    sc = kl.reset()
    kl.setup_render(sc, w, h, spp)
    # M-line up (+z). World turned about z so the lever swing lies in the picture plane
    V = pm.rotz(-28)
    roles, T14, _, _ = A.thin("on")
    # put the actin that myosin holds at z = 0: a subunit clear of troponin
    a7 = roles["actin"][12]
    D = pm.superpose(a7, A.ref_actin()[0], trim=0)[0]
    k, over = M.arg("state", 1), M.arg("overlay", 0)
    thin.thin_objects("on" if k == 1 and not over else "myosin", range(-2, 3), V @ D)
    # detached: primed shape lifted 4 nm off actin and tipped (pose is illustrative)
    away = pm.rigid(t=(4.5, 1.5, 1.5)) @ rot_y(-8)
    if over:
        head(st["rigor"], V, "r_")
        head(st["primed"], V, "p_", ghost=True)
    elif k == 1:
        head(st["primed"], V @ away)
    elif k == 2:
        head(st["primed"], V)
    elif k == 3:
        head(st["rigor"], V)
    else:
        head(st["rigor"], V @ away)
        head(st["rigor"], V, "g_", ghost=True)
    M.lights(sc, (0.6, 0, 0), 2.2, rim_gain=0.6)
    kl.add_camera(sc, (1.0, -17, 0.8), (1.0, 0, -0.1), 114)
    M.render(sc, "cycle_overlay" if over else f"cycle_{k}")


if __name__ == "__main__":
    main()
