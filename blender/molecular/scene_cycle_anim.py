"""Animated cross-bridge cycle on real structures.   --look clay | wire
--a 0 --b 150 --step 1   frame range      --final  1080x1920 (else 540x960)
--spp N    --still NAME  single frame at --a    --dir NAME  frame folder

The junction of the lever arm with the thick filament stays at one height; actin is what
moves, by exactly the axial distance the lever tip travels in motion.py.
"""
import os
import time

import bpy
import numpy as np

import assembly as A
import fast as F
import molib as M
import motion as mo
import pdbmesh as pm
import scene_thin as thin
import wire as W
from molib import kl

S = 10.0
FPS, FRAMES = 24, 120
VIEW = pm.rotz(-20)
JUMP = 13                    # the next actin subunit facing the same way, 35.8 nm along
QUADS_PER_ATOM = 0.16       # even mesh density on every protein, about 2.7k atoms per actin
WHITE = "#CBD5E1"

# seconds: (start, end) of each step
T_BIND, T_ST1, T_ST2, T_OFF, T_REC, T_ON = (0.0, 0.45), (0.8, 1.45), (2.05, 2.45), (2.85, 3.3), (3.2, 4.2), (4.15, 4.8)


def ease(t, span):
    x = np.clip((t - span[0]) / (span[1] - span[0]), 0, 1)
    return x * x * x * (x * (6 * x - 15) + 10)


def noise(t, seed, tau=0.12):
    """Smooth band-limited unit noise, a fixed function of time."""
    r = np.random.default_rng(seed)
    k = np.arange(1, 9)
    return float((r.normal(size=8) * np.sin(2 * np.pi * k * t / (8 * tau) + r.uniform(0, 6.28, 8))).sum() / 2)


def tip_z(phase):
    return pm.apply(mo.pose("lever", phase), mo.model()["chains"]["heavy"].ca[838])[2]


def state(t):
    """(poses of the four bodies in the lab frame, actin offset nm, phase, free 0-1)"""
    z0 = tip_z(0)
    total = JUMP * A.RISE
    if t < T_OFF[0]:
        ph = ease(t, T_ST1) + ease(t, T_ST2)
        off = z0 - tip_z(ph)
        G = pm.rigid(t=(0, 0, off))
        free = 1 - ease(t, T_BIND)
    else:
        off0 = z0 - tip_z(2)
        rec = ease(t, T_REC)
        ph = -rec                                     # recovery stroke, handled below
        off = off0 + (total - off0) * ease(t, (T_OFF[0] + 0.1, T_ON[0] + 0.3))
        # whole head goes back so that its lever end stays level with its anchor
        G1 = pm.rotz(-JUMP * (A.TWIST + 360) % 360 * 1.0)
        G = mo.between(pm.rigid(t=(0, 0, off0)), G1, rec)
        free = ease(t, T_OFF) * (1 - ease(t, T_ON))
    P = mo.model()["pose"]
    body = {}
    for b in mo.BODIES:
        body[b] = mo.pose(b, ph) if t < T_OFF[0] else mo.between(P["rigor"][b], P["primed"][b], -ph)
    # free head: lifted off actin, and jittering more than a bound one
    c = pm.apply(body["U50"], np.array([6.0, 1.0, 0.0]))
    j = 0.12 + 1.0 * free
    lift = pm.rigid(t=(2.6 * free + 0.25 * j * noise(t, 1), 0.8 * free + 0.25 * j * noise(t, 2),
                       0.3 * j * noise(t, 3)))
    tilt = mo.about([0, 1, 0], c, np.radians(-6 * free + 2.5 * j * noise(t, 4)) * (free > 0)) @ \
        mo.about([0, 0, 1], c, np.radians(2.5 * j * noise(t, 5)) * (free > 0))
    if free == 0:
        lift = np.eye(4)
    a, p, _, _ = mo.log_screw(P["primed"]["lever"])
    wob = mo.about(a, p, np.radians(0.7 * noise(t, 6)))   # bending wobble about the swing axis
    out = {b: VIEW @ G @ lift @ tilt @ T for b, T in body.items()}
    out["lever"] = VIEW @ G @ lift @ tilt @ wob @ body["lever"]
    return out, off, free


class Head:
    """Motor domain skinned to its three measured rigid bodies, plus the rigid lever."""

    def __init__(self, look):
        m = mo.model()
        H = m["chains"]["heavy"]
        self.look, self.obs = look, []
        motor = np.isin(H.res, m["body"]["N"] + m["body"]["U50"] + m["body"]["L50"])
        lab = np.array([0 if k in set(m["body"]["N"]) else 1 if k in set(m["body"]["U50"]) else 2
                        for k in H.res[motor]])
        xyz = H.xyz[motor]
        if look == "clay":
            v, f = M.surf(xyz, 0.27, 16000)
        else:
            v, f = W.quads(xyz, 0.28, 2000)
        d, i = pm.cKDTree(xyz).query(v, k=48)
        w = np.exp(-(d / 0.5) ** 2) + 1e-9
        self.w = np.stack([(w * (lab[i] == b)).sum(1) for b in range(3)], 1)
        self.w /= self.w.sum(1, keepdims=True)
        self.v, self.f = v, f
        self.e = W.edges(f) if look == "wire" else None
        if look == "clay":
            self.motor = M.mesh("motor", [(v, f, M.protein("heavy"))], S)
        else:
            self.motor = M.mesh("motor", W.parts(v, f, "amber", 0.02, 1.0), S)
        M.add(self.motor)
        # converter + lever + light chains: rigid
        lev = np.isin(H.res, m["body"]["lever"])
        for part, x, q in (("heavy", H.xyz[lev], 520), ("elc", m["chains"]["elc"].xyz, 520),
                           ("rlc", m["chains"]["rlc"].xyz, 520)):
            if look == "clay":
                ps = [(*M.surf(x, 0.27, 5000), M.protein(part))]
            else:
                col = {"heavy": "amber", "elc": "#FCD9A0", "rlc": "#D97706"}[part]
                ps = W.parts(*W.quads(x, 0.28, q), col, 0.02)
            self.obs.append(M.add(M.mesh("lev_" + part, ps, S)))

    def set(self, T):
        v = sum(self.w[:, k:k + 1] * pm.apply(T[b], self.v) for k, b in enumerate(("N", "U50", "L50")))
        if self.look == "wire":
            n = W.normals(v, self.f)
            v = np.vstack([v - n * 0.024, W.tubes(v, self.e, 0.02)[0]])
        self.motor.vertices.foreach_set("co", (v / S).astype(np.float32).ravel())
        self.motor.update()
        for o in self.obs:
            o.matrix_world = M.bmat(T["lever"], S)


def wire_thin(repeats, X, fog):
    roles, T, _, _ = A.thin("myosin")
    col = {"actin": "ice", "tropomyosin": "slate", "troponin_t": "#64748B",
           "troponin_i": "#64748B", "troponin_c": "bone"}
    act = A.ref_actin()[0]
    q = W.quads(act.xyz, 0.28, 520)
    am = [M.mesh("wa%d" % k, W.parts(*q, "ice", 0.016, s, fog), S) for k, s in ((0, 1.0), (1, 0.62))]
    for role, chains in roles.items():
        for i, c in enumerate(chains):
            if role == "actin":
                me, L = am[i % 2], pm.superpose(act, c, trim=0)[0]
            else:
                me = M.mesh(f"w{role}{i}", W.parts(*W.quads(c.xyz, 0.32, int(len(c.xyz) * QUADS_PER_ATOM * 1.5)), col[role], 0.014, 0.8, fog), S)
                L = np.eye(4)
            for k in repeats:
                R = np.linalg.matrix_power(T if k >= 0 else np.linalg.inv(T), abs(k))
                M.add(me, X @ R @ L, S)


def build(look, final_size, spp):
    sc = kl.reset()
    w, h = final_size
    fog = (18.2, 21.5)
    if look == "wire":
        W.setup(sc, w, h, spp)
    else:
        kl.setup_render(sc, w, h, spp)
    sc.render.fps = FPS
    act = A.thin("on")[0]["actin"][12]
    D = pm.superpose(act, A.ref_actin()[0], trim=0)[0]
    before = set(bpy.data.objects)
    if look == "clay":
        thin.thin_objects("myosin", range(-3, 2), VIEW @ D)
    else:
        wire_thin(range(-3, 2), VIEW @ D, (19.55, 20.7, 0.85))
    root = bpy.data.objects.new("actin_root", None)
    sc.collection.objects.link(root)
    for o in set(bpy.data.objects) - before:
        if o is not root and o.users_collection:
            o.parent = root
    # thick filament backbone
    th = A.thick()
    cat = lambda r: np.vstack([c.xyz for c in th[r]])
    win = lambda x: x[(x[:, 2] > -6.0) & (x[:, 2] < 42.9)]
    cx = np.array([24.0, 11.0])          # 26.4 nm from the actin axis, set behind the head
    if look == "clay":
        core = [(*M.surf(win(cat("tails")), 0.32, 60000), M.protein("tails", color="#6B4210")),
                (*M.surf(cat("titin"), 0.32, 24000), M.protein("titin", color="#94A3B8"))]
    else:
        core = []
        for x in tail_pairs([c for c in th["tails"]]):
            core += W.parts(*W.quads(x, 0.36, 420), "#B8741A", 0.014, 0.55)
        for c in th["titin"]:
            core += W.parts(*W.quads(c.xyz, 0.36, 900), "slate", 0.014, 0.45)
    me = M.mesh("core", core, S)
    for k in range(-1, 2):
        M.add(me, pm.rigid(t=(*cx, k * 42.9 - 16)), S)
    kl.add_camera(sc, (1.02, -20, 0.62), (1.02, 0, 0.30), 142)
    head = Head(look)
    if look == "clay":
        for m in bpy.data.materials:             # pure white would clip under the key light
            if m.name.startswith("troponin_c"):
                m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = kl.rgba(WHITE)
        F.setup(sc, S, spp, ambient=0.2, key=1.55, rim=1.3)
    return sc, root, head, cx


def tail_pairs(chains):
    """Atoms of each two-chain coiled coil, cut to one 42.9 nm repeat."""
    win = [c.xyz[(c.xyz[:, 2] > -6.0) & (c.xyz[:, 2] < 42.9)] for c in chains]
    win = [w for w in win if len(w) > 200]
    out, left = [], list(range(len(win)))
    while left:
        i = left.pop(0)
        t = pm.cKDTree(win[i])
        d = [np.median(t.query(win[j][::20])[0]) for j in left]
        if d and min(d) < 0.9:
            out.append(np.vstack([win[i], win[left.pop(int(np.argmin(d)))]]))
        else:
            out.append(win[i])
    return out


def s2(old, tip, cx, look):
    """Flexible S2 tail from the lever end to the backbone, running towards the M-line."""
    if old:
        cu = old.data
        bpy.data.objects.remove(old)
        (bpy.data.curves if look == "clay" else bpy.data.meshes).remove(cu)
    u = (tip[:2] - cx) / np.linalg.norm(tip[:2] - cx)
    p = [tip, tip + [1.0, 0.2, 0.6], np.array([*(cx + 8.0 * u), 9.0]), np.array([*(cx + 5.2 * u), 19.0])]
    t = np.linspace(0, 1, 24)[:, None]
    q = (1 - t) ** 3 * p[0] + 3 * (1 - t) ** 2 * t * p[1] + 3 * (1 - t) * t ** 2 * p[2] + t ** 3 * p[3]
    if look == "wire":
        d = np.gradient(q, axis=0)
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        x = np.cross(d, [0, 1.0, 0])
        x /= np.linalg.norm(x, axis=1, keepdims=True)
        y = np.cross(d, x)
        a = np.arange(10) * 2 * np.pi / 10
        v = (q[:, None] + 0.8 * (np.cos(a)[:, None] * x[:, None] + np.sin(a)[:, None] * y[:, None])).reshape(-1, 3)
        f = np.array([[k * 10 + i, (k + 1) * 10 + i, (k + 1) * 10 + (i + 1) % 10, k * 10 + (i + 1) % 10]
                      for k in range(23) for i in range(10)])
        n = W.normals(v, f)
        flip = np.sign(((v - np.repeat(q, 10, 0)) * n).sum(1).mean())
        return M.add(M.mesh("s2", W.parts(v, f if flip > 0 else f[:, ::-1], "#D97706", 0.018, 0.9), S))
    return M.tube("s2", q, 0.85, M.protein("tails", emit=0.22), S, res=3)


def main():
    look = M.arg("look", "clay")
    size = (1080, 1920) if "--final" in M.sys.argv else (540, 960)
    if M.arg("w", 0):
        size = (M.arg("w", 0), M.arg("w", 0) * 16 // 9)
    sc, root, head, cx = build(look, size, M.arg("spp", 12))
    out = os.path.join(os.environ.get("KL_FRAMES", "/home/user/anat/work2"), M.arg("dir", "cycle_" + look))
    os.makedirs(out, exist_ok=True)
    link, tip0 = None, mo.model()["chains"]["heavy"].ca[842]
    still = M.arg("still", "")
    for fr in [M.arg("a", 0)] if still else range(M.arg("a", 0), M.arg("b", FRAMES), M.arg("step", 1)):
        T, off, free = state(fr / FPS)
        head.set(T)
        root.location = (0, 0, off / S)
        link = s2(link, pm.apply(T["lever"], tip0), cx, look)
        sc.render.filepath = os.path.join(M.OUT.replace("molecular", "molecular2"), still + ".png") if still \
            else os.path.join(out, "%04d.png" % fr)
        t = time.time()
        bpy.ops.render.render(write_still=True)
        print("FRAME", fr, "%.1fs" % (time.time() - t), "off %.1f free %.2f" % (off, free),
              "tip z", pm.apply(T["lever"], tip0).round(1), flush=True)


if __name__ == "__main__":
    main()
