"""A sliding sarcomere, every length in nm and to scale.
--view whole   3.0 -> 2.2 um, a slab cut from a myofibril about 1 um wide
--view hero    still: from the Z-disc along the whole length
--view zoom    the overlap zone close up, 27 nm of sliding, slower still
--look clay | wire    --a --b --step frames   --w WIDTH   --spp N   --still NAME

Filaments never change length. A head holds one actin subunit; as actin slides past, the
lever follows the measured path in motion.py (8.7 nm first stroke, 2.0 nm second), then
lets go. Attached heads are kept at FRACTION of the heads in the overlap zone.
"""
import os
import time

import bpy
import numpy as np
from scipy.spatial.transform import Rotation

import assembly as A
import fast as F
import molib as M
import motion as mo
import pdbmesh as pm
import sarcomere as SA
import wire as W
from molib import kl

S = 100.0
FPS = 24
FRACTION = 0.15          # about half of the isometric 0.3, that is a middling load
ON = 0.5                 # pairs of heads that have left the folded resting state
THICK_HALF, THIN_LEN, REPEAT, UNITS, P1 = SA.THICK_HALF, SA.THIN_LEN, SA.REPEAT, SA.UNITS, SA.P1
FLIP = pm.rigid(np.diag([1.0, -1.0, -1.0]))
VIEWS = {"whole": dict(frames=84, sl=(3000, 2200), nx=24, ny=3, zwin=(-1e9, 1e9), blend=0),
         "zoom": dict(frames=56, sl=(2630, 2576), nx=7, ny=3, zwin=(-560, -330), blend=5),
         "hero": dict(frames=2, sl=(2500, 2498), nx=6, ny=4, zwin=(-1e9, 1e9), blend=0)}


def slab_lattice(nx, ny, sl):
    a = SA.d10(sl) * 2 / np.sqrt(3)
    y = lambda j: (j - (ny - 1) / 2) * a * np.sqrt(3) / 2
    thick = np.array([[(i + 0.5 * (j % 2)) * a, y(j)] for j in range(ny) for i in range(nx)])
    c = thick.mean(0) * [1, 0]
    thick = thick - c
    pts = {}
    for p in thick:
        for k in range(6):
            g = np.radians(30 + 60 * k)
            q = p + a / np.sqrt(3) * np.array([np.cos(g), np.sin(g)])
            pts[tuple(np.round(q, 1))] = q
    thin = np.array(list(pts.values()))
    near = (np.linalg.norm(thin[:, None] - thick[None], axis=2) < 1.05 * a / np.sqrt(3)).sum(1)
    return thick, thin[near >= 2], a


def ihm_pairs():
    """[(atoms of the two folded heads, atoms of their light chains, azimuth, z)] per repeat."""
    th = A.thick()
    H = list(th["heads"])
    cen = [h.xyz.mean(0) for h in H]
    left, out = list(range(len(H))), []
    lt = [(c, c.xyz.mean(0)) for c in th["light"]]
    while left:
        i = left.pop(0)
        j = min(left, key=lambda k: np.linalg.norm(cen[k] - cen[i]))
        left.remove(j)
        out.append([i, j])
    owner = [min(range(len(out)), key=lambda q: min(pm.cKDTree(H[k].xyz[::5]).query(c.xyz[::20])[0].min()
                                                   for k in out[q])) for c, _ in lt]
    res = []
    for q, (i, j) in enumerate(out):
        x = np.vstack([H[i].xyz, H[j].xyz])
        m = x.mean(0)
        res.append((x, np.vstack([c.xyz for (c, _), o in zip(lt, owner) if o == q]),
                    np.arctan2(m[1], m[0]), m[2]))
    return res


def euler(R):
    return Rotation.from_matrix(R).as_euler("xyz")


class Swarm:
    """Geometry-nodes instancer whose points can be replaced every frame."""

    def __init__(self, name, me):
        self.ob = M.instance(name, me, np.zeros((1, 3)), np.zeros((1, 3)), S)

    def set(self, pos, rot):
        me = self.ob.data
        n = len(pos)
        if n != len(me.vertices):
            me.clear_geometry()
            me.vertices.add(n)
        if "rot" not in me.attributes:
            me.attributes.new("rot", "FLOAT_VECTOR", "POINT")
        me.vertices.foreach_set("co", (np.asarray(pos) / S).astype(np.float32).ravel())
        me.attributes["rot"].data.foreach_set("vector", np.asarray(rot, np.float32).ravel())
        me.update()


class Half:
    """One half sarcomere in its own frame: M-line at z = 0, Z-disc at -sl/2."""

    def __init__(self, thick, thin, a0, sign, zwin, seed, geo):
        r = np.random.default_rng(seed)
        self.sign, self.zwin, self.r, self.geo, self.a0 = sign, zwin, r, geo, a0
        m = np.array([1.0, 1.0 if sign < 0 else -1.0])
        self.thick, self.thin = thick * m, thin * m
        self.turn = np.radians(60.0) * r.integers(0, 2, len(thick))
        self.az0 = r.uniform(0, 2 * np.pi, len(thin))
        top = -P1 - 31.7
        self.units = [(i, top - u * REPEAT, u) for i in range(len(thick)) for u in range(-3, UNITS + 1)
                      if top - u * REPEAT <= 0]
        self.pairs = np.array([(i, j, self.turn[i] + geo["pairs"][j][2], z + geo["pairs"][j][3], z)
                               for i, z, u in self.units if 0 <= u < UNITS for j in range(9)
                               if zwin[0] <= z + geo["pairs"][j][3] <= zwin[1]])
        n = len(self.pairs)
        self.on = r.uniform(size=n) < ON
        self.site = {}                       # pair -> [thin, subunit, slide at grip, slide to let go, head]
        self.fade = {}                       # pair -> (last pose pair, frames since release, head)
        self.nb = [np.argsort(np.linalg.norm(self.thin - p, axis=1))[:6] for p in self.thick]
        self.nb = [[k for k in q if np.linalg.norm(self.thin[k] - self.thick[i]) < 1.1 * a0 / np.sqrt(3)]
                   for i, q in enumerate(self.nb)]
        self.ph = r.uniform(0, 6.28, (n, 6))

    def subunit(self, f, k, sl, scale):
        """Pose of actin subunit k of thin filament f."""
        return pm.rigid(t=(*(self.thin[f] * scale + self.step(f, sl)), -sl / 2)) @ \
            pm.rotz(np.degrees(self.az0[f])) @ self.geo["sub"][k]

    def step(self, f, sl):
        """Opposite thin filaments pass each other near the M-line: side-step 5 nm."""
        c = np.clip((2 * THIN_LEN + 40 - sl) / 60, 0, 1)
        return 5.0 * c * np.array([np.cos(self.az0[f] * 7), self.sign * np.sin(self.az0[f] * 7)])

    def grip(self, p, sl, scale):
        """Best free actin site for pair p, or None."""
        i, _, az, z, _ = self.pairs[p]
        i = int(i)
        T, best = self.geo["tip"], None
        for f in self.nb[i]:
            c, s = np.cos(self.az0[f]), np.sin(self.az0[f])
            dz = T[:, 2] - sl / 2 - z
            k = np.flatnonzero(np.abs(dz) < 9.0)
            if not len(k):
                continue
            xy = np.c_[c * T[k, 0] - s * T[k, 1], s * T[k, 0] + c * T[k, 1]] + (self.thin[f] - self.thick[i]) * scale
            rad = np.hypot(*xy.T)
            da = np.abs((np.arctan2(xy[:, 1], xy[:, 0]) - az + np.pi) % (2 * np.pi) - np.pi)
            cost = np.abs(rad - 10.5) + 6.0 * da + 0.4 * np.abs(dz[k])
            cost[(rad < 7.5) | (rad > 14.5) | (da > 1.0)] = 1e9
            b = int(np.argmin(cost))
            if cost[b] < 1e8 and (best is None or cost[b] < best[0]):
                best = (cost[b], f, int(k[b]))
        return best and best[1:]

    def free(self, p, head, scale, t):
        """Pose (actin-docking frame) of an unbound head: lever end on the backbone, swaying."""
        i, _, az, z, _ = self.pairs[p]
        w = self.ph[p]
        n = np.sin(2 * np.pi * (0.9 * t + head * 0.37) + w[:3])
        d = az + (0.32 if head else -0.32) + 0.10 * n[0]
        out = pm.rigid(t=(*(self.thick[int(i)] * scale), z + (5 if head else -5) + 1.2 * n[1]))
        g = self.geo
        return out @ pm.rotz(np.degrees(d)) @ pm.rigid(t=(27.5, 0, 0)) @ pm.rotz(180 - g["tipaz"]) @ \
            pm.rigid(t=(0, 0, -g["tipz"])) @ mo.about([0, 1, 0], [17, 5, 0.8], 0.10 * n[2])

    def advance(self, sl, slide, scale):
        for p in [q for q, s in self.site.items() if slide - s[2] > s[3]]:
            f, k, s0, _, h = self.site.pop(p)
            self.fade[p] = [(f, k, slide - s0), 0, h]
        for p in list(self.fade):
            self.fade[p][1] += 1
            if self.fade[p][1] > (6 if self.blend else 1):
                del self.fade[p]
        z = self.pairs[:, 3]
        tip = min(-sl / 2 + THIN_LEN, 0)
        inside = z < tip - 6
        want = int(round(FRACTION * 2 * inside.sum()))
        idle = np.flatnonzero(self.on & inside)
        self.r.shuffle(idle)
        taken = {(s[0], s[1]) for s in self.site.values()}
        first = not self.site
        for p in idle:
            if len(self.site) >= want:
                break
            if p in self.site or p in self.fade:
                continue
            g = self.grip(p, sl, scale)
            if g is None or any((g[0], g[1] + d) in taken for d in (-2, -1, 0, 1, 2)):
                continue
            taken.add(g)
            age = self.r.uniform(0, 8) if first else 0.0      # already mid-cycle at the start
            self.site[p] = [g[0], g[1], slide - age, self.r.uniform(6.0, 10.7), int(self.r.integers(0, 2))]
        return len(self.site), 2 * int(inside.sum())

    def rows_fast(self, sl, slide, scale):
        """rows() for the whole sarcomere: no sway or blending, so all but the attached
        heads are one cached array that only shifts sideways with the lattice."""
        if not hasattr(self, "cache"):
            stay = {"core": [], "mybpc": []}
            add = lambda k, i, T: stay.setdefault(k, []).append((i, T))
            for i, z, u in self.units:
                T = pm.rigid(t=(0, 0, z)) @ pm.rotz(np.degrees(self.turn[i]))
                add("core", i, T)
                if u in SA.MYBPC:
                    add("mybpc", i, T)
            m0, l0 = mo.pose("L50", 0.0), mo.pose("lever", 0.0)
            self.where = {}
            for p, (i, j, az, z, z0) in enumerate(self.pairs):
                i = int(i)
                if not self.on[p]:
                    add("ihm%d" % int(j), i, pm.rigid(t=(0, 0, z0)) @ pm.rotz(np.degrees(self.turn[i])))
                    continue
                for h in (0, 1):
                    X = self.free(p, h, 0.0, 0.0)
                    self.where[p, h] = len(stay.get("cold_m", []))
                    add("cold_m", i, X @ m0)
                    add("cold_l", i, X @ l0)
            self.cache = {k: (np.array([x[0] for x in v]), np.array([x[1] for x in v])) for k, v in stay.items()}
            n = int(round(THIN_LEN / self.geo["dz"]))
            self.fib = np.repeat(np.arange(len(self.thin)), n)
            self.thinT = np.array([pm.rigid(t=(0, 0, k * self.geo["dz"])) @
                                   pm.rotz(np.degrees(self.az0[f] + k * self.geo["da"]))
                                   for f in range(len(self.thin)) for k in range(n)])
        out = {}
        busy = [self.where[p, s[4]] for p, s in self.site.items()]
        for k, (i, T) in self.cache.items():
            T = T.copy()
            T[:, :2, 3] += self.thick[i] * scale
            out[k] = np.delete(T, busy, 0) if k.startswith("cold") else T
        T = self.thinT.copy()
        T[:, :2, 3] += np.array([self.thin[f] * scale + self.step(f, sl) for f in range(len(self.thin))])[self.fib]
        T[:, 2, 3] -= sl / 2
        out["thin"] = T
        hot = [(self.subunit(s[0], s[1], sl, scale), phase_at(slide - s[2])) for s in self.site.values()]
        out["hot_m"] = [x @ mo.pose("L50", ph) for x, ph in hot]
        out["hot_l"] = [x @ mo.pose("lever", ph) for x, ph in hot]
        return out

    def rows(self, sl, slide, scale, t, blend):
        out = {}
        put = lambda kind, T: out.setdefault(kind, []).append(T)
        inz = lambda z, m=45: self.zwin[0] - m <= z <= self.zwin[1] + m
        for i, z, u in self.units:
            if inz(z + 20):
                T = pm.rigid(t=(*(self.thick[i] * scale), z)) @ pm.rotz(np.degrees(self.turn[i]))
                put("core", T)
                if u in SA.MYBPC:
                    put("mybpc", T)
        for p, (i, j, az, z, z0) in enumerate(self.pairs):
            i = int(i)
            if not self.on[p]:
                put("ihm%d" % int(j), pm.rigid(t=(*(self.thick[i] * scale), z0)) @ pm.rotz(np.degrees(self.turn[i])))
                continue
            for h in (0, 1):
                s, fd = self.site.get(p), self.fade.get(p)
                if s and s[4] == h:
                    d = slide - s[2]
                    x, ph, kind = self.subunit(s[0], s[1], sl, scale), phase_at(d), "hot"
                    age = d / max(self.per_frame, 1e-6)
                    if blend and age < blend:
                        x = mo.between(self.free(p, h, scale, t), x, ease(age / blend))
                    put(kind + "_m", x @ mo.pose("L50", ph))
                    put(kind + "_l", x @ mo.pose("lever", ph))
                    continue
                x, ph = self.free(p, h, scale, t), 0.0
                if fd and fd[2] == h and blend and fd[1] < blend + 1:
                    q = ease(fd[1] / (blend + 1))
                    f, k, d = fd[0]
                    x = mo.between(self.subunit(f, k, sl, scale), x, q)
                    ph = phase_at(d) * (1 - q)
                put("cold_m", x @ mo.pose("L50", ph))
                put("cold_l", x @ mo.pose("lever", ph))
        dz, da = self.geo["dz"], self.geo["da"]
        for f in range(len(self.thin)):
            xy = self.thin[f] * scale + self.step(f, sl)
            for k in range(int(round(THIN_LEN / dz))):
                z = -sl / 2 + k * dz
                if inz(z + 19):
                    put("thin", pm.rigid(t=(*xy, z)) @ pm.rotz(np.degrees(self.az0[f] + k * da)))
        return out


def ease(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


PHASE = np.linspace(0, 2, 81)


def phase_at(d):
    """Lever phase at which its end has travelled d nm along the filament."""
    global TRAVEL
    if "TRAVEL" not in globals():
        z = np.array([pm.apply(mo.pose("lever", p), mo.model()["chains"]["heavy"].ca[838])[2] for p in PHASE])
        TRAVEL = np.maximum.accumulate(z[0] - z)
    return float(np.interp(d, TRAVEL, PHASE))


def geometry():
    act0 = A.ref_actin()[0]
    roles, T14, _, _ = A.thin("myosin")
    L = [pm.superpose(act0, c, trim=0)[0] for c in roles["actin"]]
    n = int(round(THIN_LEN / T14[2, 3]))
    sub, R = [], np.eye(4)
    for _ in range(n):
        sub += [R @ x for x in L]
        R = R @ T14
    tip0 = pm.apply(mo.pose("lever", 0), mo.model()["chains"]["heavy"].ca[838])
    return dict(sub=sub, tip=np.array([pm.apply(T, tip0) for T in sub]), dz=T14[2, 3],
                da=np.arctan2(T14[1, 0], T14[0, 0]), pairs=ihm_pairs(), roles=roles,
                tipaz=np.degrees(np.arctan2(tip0[1], tip0[0])), tipz=tip0[2])


def meshes(look, geo, view):
    """{kind: mesh} for every repeated piece."""
    near = view == "zoom"
    sig = 0.36 if near else 0.8
    th, m = A.thick(), mo.model()
    H = m["chains"]["heavy"]
    lev = np.isin(H.res, m["body"]["lever"])
    cat = lambda cs: np.vstack([c.xyz for c in cs])
    win = lambda x: x[(x[:, 2] > -6.0) & (x[:, 2] < REPEAT)]
    light = np.vstack([m["chains"]["elc"].xyz, m["chains"]["rlc"].xyz])
    ro = geo["roles"]
    tn = cat(ro["troponin_t"] + ro["troponin_i"] + ro["troponin_c"])
    if look == "clay":
        k = 6 if near else 1
        p = lambda x, n, col, e=0.0: (*M.surf(x, sig, n), M.protein("x", color=col, emit=e))
        out = {"core": [p(win(cat(th["tails"])), 9000 * k, "#6B4210"), p(cat(th["titin"]), 5000 * k, "#64748B")],
               "mybpc": [p(cat(th["mybpc"]), 900 * k, "#64748B")],
               "thin": [p(cat(ro["actin"][0::2]), 2500 * k, "ice"), p(cat(ro["actin"][1::2]), 2500 * k, "ice_deep"),
                        p(cat(ro["tropomyosin"]), 1500 * k, "slate" if near else "ice_deep"),
                        p(tn, 900 * k, "bone" if near else "slate")],
               "hot_m": [p(H.xyz[~lev], 900 * k, "#FFC04A", 1.0)],
               "hot_l": [p(np.vstack([H.xyz[lev], light]), 700 * k, "#FFC04A", 1.0)],
               "cold_m": [p(H.xyz[~lev], 900 * k, "#8A5A12")],
               "cold_l": [p(np.vstack([H.xyz[lev], light]), 700 * k, "#8A5A12")]}
        for j, q in enumerate(geo["pairs"]):
            out["ihm%d" % j] = [p(np.vstack(q[:2]), 1100 * k, "#7A4C12")]
    elif view == "hero":                     # coarse even cages: the eye reads lines, not mush
        fog, r, act = (13, 33, 0.93), 0.17, A.ref_actin()[0].xyz
        w = lambda x, n, col, s=1.0, r=r, sg=0.9: W.parts(*W.quads(x, sg, n), col, r, s, fog, 0.16)
        out = {"core": w(np.vstack([win(cat(th["tails"])), cat(th["titin"])]), 420, "#B8741A", 0.6, r, 1.7),
               "mybpc": w(th["mybpc"][0].xyz, 40, "slate", 0.6),
               "thin": sum([w(pm.apply(L, act), 46, "ice", s) for L, s in zip(geo["sub"][:14], (1.0, 0.6) * 7)], []),
               "hot_m": w(H.xyz[~lev], 150, "#FFB020", 1.3, 0.2),
               "hot_l": w(np.vstack([H.xyz[lev], light]), 110, "#FFB020", 1.3, 0.2),
               "cold_m": w(H.xyz[~lev], 90, "#B8741A", 0.55),
               "cold_l": w(np.vstack([H.xyz[lev], light]), 70, "#B8741A", 0.55)}
        for j, q in enumerate(geo["pairs"]):
            out["ihm%d" % j] = w(q[0], 110, "#8A5A12", 0.7)
    else:
        from scene_cycle_anim import tail_pairs
        fog = (13.0, 14.6, 0.9) if near else (14, 34, 0.93)
        r = 0.032 if near else 0.05
        w = lambda x, n, col, s=1.0, r=r: W.parts(*W.quads(x, 0.45, n), col, r, s, fog, 0.12)
        out = {"core": sum([w(x, 150, "#B8741A", 0.36) for x in tail_pairs(th["tails"])], []) +
               sum([w(c.xyz, 180, "slate", 0.5) for c in th["titin"]], []),
               "mybpc": sum([w(c.xyz, 120, "slate", 0.6) for c in th["mybpc"]], []),
               "thin": sum([w(pm.apply(L, A.ref_actin()[0].xyz), 150, "ice", s) for L, s in
                            zip(geo["sub"][:14], (1.0, 0.7) * 7)], []) +
               sum([w(c.xyz, 110, "slate", 0.7) for c in ro["tropomyosin"]], []) +
               sum([w(c.xyz, 90, "bone", 0.6) for c in ro["troponin_t"] + ro["troponin_i"] + ro["troponin_c"]], []),
               "hot_m": w(H.xyz[~lev], 620, "#FFB020", 1.25, 1.5 * r),
               "hot_l": w(H.xyz[lev], 150, "#FFB020", 1.25, 1.5 * r) +
               w(m["chains"]["elc"].xyz, 150, "#FCD9A0", 1.1, 1.4 * r) + w(m["chains"]["rlc"].xyz, 150, "#FFB020", 1.0, 1.4 * r),
               "cold_m": w(H.xyz[~lev], 420, "#B8741A", 0.6),
               "cold_l": w(H.xyz[lev], 120, "#B8741A", 0.6) + w(m["chains"]["elc"].xyz, 110, "#B8741A", 0.6) +
               w(m["chains"]["rlc"].xyz, 110, "#B8741A", 0.6)}
        for j, q in enumerate(geo["pairs"]):
            out["ihm%d" % j] = w(q[0], 520, "#8A5A12", 0.7)
    return {k: M.mesh("k_" + k, v, S) for k, v in out.items()}


def zdisc_rows(thin, sl, scale, a):
    """Alpha-actinin links between thin filaments, four layers 19.2 nm apart (schematic)."""
    rows, b = [], a / np.sqrt(3)
    for i, p in enumerate(thin):
        for q in thin[i + 1:]:
            if np.linalg.norm(p - q) < 1.08 * b:
                ang = np.arctan2(*(q - p)[::-1])
                for lay in range(4):
                    if (lay + int(np.degrees(ang) // 60)) % 2:
                        continue
                    for s in (-1, 1):
                        rows.append((*((p + q) / 2 * scale), s * sl / 2 + (lay - 1.5) * 19.2, 0, 0.35 * (-1) ** (lay // 2), ang))
    return np.array(rows)


def titin_lines(thick, sl, scale, smooth=False):
    gap, out = sl / 2 - THICK_HALF, []
    amp = 5.0 * np.clip((3400 - sl) / 1400, 0, 1)
    t = np.linspace(0, 1, 90 if smooth else 30)
    for xy in thick * scale:
        for s in (-1, 1):
            for k in range(6):
                ph = np.pi * k / 3 + 0.3
                r, w = 7.0 + 6.0 * t, amp * np.sin(np.pi * t)
                out.append(np.c_[xy[0] + r * np.cos(ph) + w * np.cos(t * 50 + k),
                                 xy[1] + r * np.sin(ph) + w * np.sin(t * 50 + k),
                                 s * (THICK_HALF - 15 + t * (gap + 15))])
    return out


def main():
    look, view = M.arg("look", "clay"), M.arg("view", "whole")
    V = dict(VIEWS[view])
    w = M.arg("w", 540)
    spp, n = M.arg("spp", 6), V["frames"]
    sl0, sl1 = V["sl"]
    sc = kl.reset()
    kl.setup_render(sc, w, w * 16 // 9, spp)
    if look == "wire":
        W.setup(sc, w, w * 16 // 9, spp)
    geo = geometry()
    ref = 2600.0
    thick, thin, a = slab_lattice(V["nx"], V["ny"], ref)
    halves = [Half(thick, thin, a, s, V["zwin"], 5 + s, geo) for s in ((-1, 1) if view != "zoom" else (-1,))]
    kinds = {k: Swarm(k, me) for k, me in meshes(look, geo, view).items()}
    if view != "zoom":
        mat = M.protein("mline", color="#64748B") if look == "clay" else W.line_mat("slate", 0.6)
        zm = M.protein("zdisc", color="#E2E8F0", emit=0.5) if look == "clay" else W.line_mat("bone", 0.7)
        mb, aa = Swarm("mbridge", SA.rod("mb", a - 12, 2.0 if look == "clay" else 0.6, mat)), Swarm("actinin", SA.rod("aa", 27, 6.0 if look == "clay" else 0.7, zm))
        ti = M.protein("titin", color="#475569") if look == "clay" else W.line_mat("slate", 0.45)
    if look == "clay":
        F.setup(sc, S, spp, reach=1.6 if view == "zoom" else 6.0, ambient=0.4, key=1.9, rim=0.9)
    if view == "hero":
        cam = kl.add_camera(sc, (6.5, -13.5, -22.5), (0.1, 0, -7.6), M.arg("lens", 68))
    elif view == "whole":
        cam = kl.add_camera(sc, (16.0, -88, 0.0), (0.0, 0, 0.0), M.arg("lens", 97))
    else:
        cam = kl.add_camera(sc, (2.4, -13.4, -5.6), (0.05, 0, -4.45), M.arg("lens", 225))
    cam.data.clip_end = 1000
    out = os.path.join(os.environ.get("KL_FRAMES", "/home/user/anat/work2"), M.arg("dir", f"sarc_{view}_{look}"))
    os.makedirs(out, exist_ok=True)
    still, a_, b_, tit, slide = M.arg("still", ""), M.arg("a", 0), M.arg("b", n), None, 0.0
    want = [a_] if still else list(range(a_, b_, M.arg("step", 1)))
    pace = lambda f: np.clip((f - 6) / (n - 13), 0, 1) if view != "zoom" else f / (n - 1)
    for fr in range(want[-1] + 1):
        sl = sl0 + (sl1 - sl0) * pace(fr)
        prev, slide = slide, (sl0 - sl) / 2
        scale = np.sqrt(ref / sl)
        for h in halves:
            h.blend = V["blend"]
            h.per_frame = max(slide - prev, 1e-3)
            na, nh = h.advance(sl, slide, scale)
        if fr not in want:
            continue
        t0, rows = time.time(), {k: [] for k in kinds}
        for h in halves:
            for k, Ts in (h.rows_fast(sl, slide, scale) if view != "zoom" else
                          h.rows(sl, slide, scale, fr / FPS, V["blend"])).items():
                Ts = np.array(Ts)
                rows[k].append(FLIP @ Ts if h.sign > 0 else Ts)
        for k, sw in kinds.items():
            if rows[k]:
                T = np.vstack(rows[k])
                sw.set(T[:, :3, 3], euler(T[:, :3, :3]))
            else:
                sw.set(np.array([[0, 1e5, 0]]), np.zeros((1, 3)))
        if view != "zoom":
            z = zdisc_rows(thin, sl, scale, a)
            aa.set(z[:, :3], z[:, 3:])
            r = [((*((p + q) / 2 * scale), zz), (0, 0, np.arctan2(*(q - p)[::-1]))) for i, p in enumerate(thick)
                 for q in thick[i + 1:] if np.linalg.norm(p - q) < 1.05 * a for zz in (-22.0, 0.0, 22.0)]
            mb.set([x[0] for x in r], [x[1] for x in r])
            if tit:
                cu = tit.data
                bpy.data.objects.remove(tit)
                bpy.data.curves.remove(cu)
            tit = M.tube("titin_I", titin_lines(thick, sl, scale, view == "hero"), 0.35 if view == "hero" else 1.0, ti, S, res=0)
        t1 = time.time()
        sc.render.filepath = os.path.join(M.OUT.replace("molecular", "molecular2"), still + ".png") if still else \
            os.path.join(out, "%04d.png" % fr)
        bpy.ops.render.render(write_still=True)
        print("FRAME %d SL %.0f attached %d/%d = %.3f of overlap heads, build %.1fs render %.1fs" % (
            fr, sl, na, nh, na / nh, t1 - t0, time.time() - t1), flush=True)


if __name__ == "__main__":
    main()
