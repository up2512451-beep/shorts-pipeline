"""Sprint stride, side-on, muscles coloured by muscle-tendon length change.

    BP=/opt/bvenv/bin/python
    $BP scene.py still 0.0 0.1 0.86            # key poses at 1080x1920
    $BP scene.py loop 96 0 48 720 1280 24      # frames 0..47 of a 96-frame loop, w h samples
    $BP scene.py keys 32                       # .blend with one shape key per pose

Amber = muscle-tendon unit lengthening, ice blue = shortening, grey = nearly constant.
This is length change only. It is NOT how hard a muscle is working.
"""
import os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..")]
import bpy
import numpy as np
import kl_common as kl
import bp3d, rig as R, stride

OUT = "/home/user/anat/out/motion"
# length-change rate, in rest lengths per stride: grey below LO, full colour above HI
LO, HI = .10, .55
CONTEXT = ([f"{o} lumbar vertebra" for o in ("first", "second", "third", "fourth", "fifth")])


def bone_mat(name, col, rough=.55, emit=0., alpha=1.):
    m = kl.principled(name, col, rough)
    b = m.node_tree.nodes["Principled BSDF"]
    if emit:
        b.inputs["Emission Color"].default_value = kl.rgba(col)
        b.inputs["Emission Strength"].default_value = emit
    return m


def muscle_mat(name, bump_k=.35):
    """Belly colour is set per frame through the 'state' node; tendon ends stay pale; faint fibre streaks."""
    m = kl.principled(name, "slate", .42)
    nt = m.node_tree
    N, K = nt.nodes, nt.links
    b = N["Principled BSDF"]
    b.inputs["Coat Weight"].default_value = .25
    b.inputs["Coat Roughness"].default_value = .3
    state = N.new("ShaderNodeRGB"); state.name = "state"
    ten = N.new("ShaderNodeAttribute"); ten.attribute_name = "belly"
    fib = N.new("ShaderNodeAttribute"); fib.attribute_name = "fibre"
    noise = N.new("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value = 1.; noise.inputs["Detail"].default_value = 2.
    K.new(fib.outputs["Vector"], noise.inputs["Vector"])
    dark = N.new("ShaderNodeMapRange")
    dark.inputs["From Min"].default_value, dark.inputs["From Max"].default_value = .35, .65
    dark.inputs["To Min"].default_value, dark.inputs["To Max"].default_value = .55, 1.
    K.new(noise.outputs["Fac"], dark.inputs["Value"])
    mul = N.new("ShaderNodeVectorMath"); mul.operation = "SCALE"
    K.new(state.outputs[0], mul.inputs[0]); K.new(dark.outputs[0], mul.inputs["Scale"])
    mix = N.new("ShaderNodeMix"); mix.data_type = "RGBA"
    K.new(ten.outputs["Fac"], mix.inputs[0])
    mix.inputs[6].default_value = kl.rgba("#AEB9C8")
    K.new(mul.outputs[0], mix.inputs[7]); K.new(mix.outputs[2], b.inputs["Base Color"])
    bump = N.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = bump_k; bump.inputs["Distance"].default_value = .0012
    K.new(noise.outputs["Fac"], bump.inputs["Height"]); K.new(bump.outputs[0], b.inputs["Normal"])
    K.new(mix.outputs[2], b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value = .06
    return m


class Scene:
    def __init__(self, w=540, h=960, samples=16, threads=2, tris=14000):
        self.sc = kl.reset()
        kl.setup_render(self.sc, w, h, samples, threads)
        self.rig = g = R.Leg(tris)
        near, far = bone_mat("bone", "#AEB8C6"), bone_mat("far", "#18222F", .8)
        self.far = {}
        for n, o in g.obj.items():
            me = o.data
            me.materials.clear()
            if n in g.seg:
                me.materials.append(near)
                fo = o.copy(); fo.data = me.copy(); fo.name = "far " + n
                fo.data.materials.clear(); fo.data.materials.append(far)
                if n != "sacrum":
                    self.sc.collection.objects.link(fo)
                    fo.data.flip_normals()
                    self.far[n] = fo
            elif n == R.ACH:
                me.materials.append(bone_mat("tendon", "#AEB9C8", .38))
            else:
                self._muscle(g.key[n], o)
        self.spine = {}
        for n in [x for x in CONTEXT if x in bp3d.parts()]:
            o = bp3d.load(n, 5000)
            o.data.materials.clear(); o.data.materials.append(bone_mat("spine", "#3A4656", .7))
            self.spine[n] = (o, R.coords(o.data))
        g.obj["sacrum"].data.materials.clear(); g.obj["sacrum"].data.materials.append(bone_mat("sac", "#5B6879", .7))
        # colour signal on a fine phase grid
        ph = np.linspace(0, 1, 241)[:-1]
        L0 = g.lengths({k: np.array([v]) for k, v in g.rest_q.items()})
        L = g.lengths(stride.angles(ph, np.degrees(g.rest_q["ankle"])))
        k = np.exp(-.5 * (np.arange(-9, 10) / 3.) ** 2); k /= k.sum()
        self.ph, self.strain, self.rate = ph, {}, {}
        for m in L:
            e = L[m] / L0[m][0] - 1
            e = np.convolve(np.r_[e[-9:], e, e[:9]], k, "valid")
            self.strain[m] = e
            self.rate[m] = (np.roll(e, -1) - np.roll(e, 1)) / (2 / len(ph))
        self._stage()

    def _muscle(self, k, o):
        g, me = self.rig, o.data
        me.materials.append(muscle_mat(k, .12 if k == "GMAX" else .3))
        v = g.v[o.name]
        if k == "GMAX":
            belly = np.clip((1 - g.g["u"]) / .12, 0, 1)
            d = np.array([-.55, -.1, -.83]); d /= np.linalg.norm(d)
            fib = np.c_[(v - np.outer(v @ d, d)) * 260 @ np.eye(3)] + np.outer(v @ d, d) * 12
        else:
            m = g.m[k]
            belly = np.interp(m["s"], m["a"], m["soft"])
            fib = m["off"] * 260 + np.outer(m["s"] * 12, [0, 0, 1.])
        a = me.attributes.new("belly", "FLOAT", "POINT"); a.data.foreach_set("value", belly.astype(np.float32))
        a = me.attributes.new("fibre", "FLOAT_VECTOR", "POINT"); a.data.foreach_set("vector", fib.astype(np.float32).ravel())

    def _stage(self):
        sc, X = self.sc, self.rig.hip[0]
        cam = kl.add_camera(sc, (-6, -.10, .63), (0, -.10, .63), 100)
        cam.data.type = "ORTHO"; cam.data.ortho_scale = 2.10
        c = (X, -.1, .5)
        # key from front-above on the near side, soft fill, ice rim from behind
        kl.add_area(sc, (-2.2, -1.6, 2.2), c, 1.3, 85)
        kl.add_area(sc, (-2.4, 1.4, .3), c, 2.0, 22)
        kl.add_area(sc, (1.6, 1.8, 1.6), c, 1.2, 110, "ice")
        kl.add_area(sc, (1.4, -1.8, .9), c, 1.0, 45, "ice")
        # faint ground with marks that pass under the foot
        me = bpy.data.meshes.new("ground")
        me.from_pydata([(-.4, -3, -.004), (.4, -3, -.004), (.4, 3, -.004), (-.4, 3, -.004)], [], [(0, 1, 2, 3)])
        gr = bpy.data.objects.new("ground", me); sc.collection.objects.link(gr)
        me.materials.append(bone_mat("grid", "#1E293B", .9))
        me2 = bpy.data.meshes.new("line")
        me2.from_pydata([(-.41, -3, -.012), (-.41, 3, -.012), (-.41, 3, -.005), (-.41, -3, -.005)], [], [(0, 1, 2, 3)])
        ln = bpy.data.objects.new("line", me2); sc.collection.objects.link(ln)
        me2.materials.append(bone_mat("line", "#1E293B", .9, .8))

    def pose(self, ph):
        """Set every mesh to one phase of the stride."""
        g = self.rig
        q, z, _ = stride.place(g, [ph, ph + .5])
        near = g.solve({k: v[:1] for k, v in q.items()})[0]
        self.report = g.report[0]
        self.sc.camera.location.y = -.10 + .11 * np.cos(2 * np.pi * (ph - .33))   # slow pan keeps the near foot in frame
        self.last = near
        F = g.frames(q)
        up = np.array([0, 0, z[0]])

        def put(o, v):
            o.data.vertices.foreach_set("co", v.astype(np.float32).ravel()); o.data.update()
        for n, v in near.items():
            put(g.obj[n], v + up)
        for n, o in self.far.items():
            s = g.seg[n]
            put(o, (g.v[n] @ F[s][0][1].T + F[s][1][1]) * [-1, 1, 1] + up)
        for o, v in self.spine.values():
            put(o, v @ F["pelvis"][0][0].T + F["pelvis"][1][0] + up)
        col = {}
        amber, ice, grey = [np.array(kl.rgba(c)[:3]) for c in ("amber", "ice", "#7C8798")]
        for k in g.key.values():
            r = np.interp(ph % 1, np.r_[self.ph, 1], np.r_[self.rate[k], self.rate[k][0]])
            w = R.ss((abs(r) - LO) / (HI - LO))
            c = grey * (1 - w) + (amber if r > 0 else ice) * w
            g.obj[R.SHORT[k]].data.materials[0].node_tree.nodes["state"].outputs[0].default_value = (*c, 1)
            col[k] = round(float(r), 2)
        return col

    def render(self, path):
        self.sc.render.filepath = path
        bpy.ops.render.render(write_still=True)


def main(a):
    os.makedirs(OUT, exist_ok=True)
    if a[0] in ("still", "draft"):
        s = Scene(1080, 1920, 48) if a[0] == "still" else Scene(540, 960, 10)
        for p in map(float, a[1:]):
            t = time.time(); c = s.pose(p); t1 = time.time()
            s.render(f"{OUT}/{a[0]}_{int(round(p * 100)):03d}.png")
            print("pose", p, round(t1 - t, 1), "s render", round(time.time() - t1, 1), "s", c,
                  {k: round(v[0], 3) for k, v in s.report.items()}, flush=True)
    elif a[0] == "loop":
        n, i0, i1, w, h, sm = map(int, a[1:7])
        s = Scene(w, h, sm)
        os.makedirs(f"{OUT}/frames", exist_ok=True)
        t = time.time()
        for i in range(i0, i1):
            f = f"{OUT}/frames/{i:04d}.png"
            if not os.path.exists(f):
                s.pose(i / n); s.render(f)
        print("frames", i0, i1, round(time.time() - t, 1), "s", flush=True)
    elif a[0] == "keys":
        n = int(a[1])
        s = Scene(1080, 1920, 48, tris=8000)
        obs = [*s.rig.obj.values(), *s.far.values(), *[o for o, _ in s.spine.values()]]
        rows = {o: [] for o in obs}
        cols = []
        for i in range(n):
            s.pose(i / n)
            for o in obs:
                rows[o].append(R.coords(o.data).astype(np.float32))
            cols.append({k: tuple(s.rig.obj[R.SHORT[k]].data.materials[0].node_tree.nodes["state"].outputs[0].default_value) for k in s.rig.key.values()})
        F = 96
        s.sc.frame_start, s.sc.frame_end = 1, F
        for o in obs:
            o.data.vertices.foreach_set("co", rows[o][0].ravel())
            o.shape_key_add(name="Basis", from_mix=False)
            for i, v in enumerate(rows[o] + rows[o][:1]):
                if i in (0, n):
                    continue
                kb = o.shape_key_add(name=f"p{i:02d}", from_mix=False)
                kb.data.foreach_set("co", v.ravel())
                for j, val in ((i - 1, 0), (i, 1), (i + 1, 0)):
                    kb.value = val; kb.keyframe_insert("value", frame=1 + j * F / n)
        for i in range(n + 1):
            for k, c in cols[i % n].items():
                x = s.rig.obj[R.SHORT[k]].data.materials[0].node_tree.nodes["state"].outputs[0]
                x.default_value = c; x.keyframe_insert("default_value", frame=1 + i * F / n)
        # straight lines between keys, so the blend always sums to one
        for act in bpy.data.actions:
            for lay in act.layers:
                for st in lay.strips:
                    for bag in st.channelbags:
                        for fc in bag.fcurves:
                            for kp in fc.keyframe_points:
                                kp.interpolation = "LINEAR"
        bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/sprint_stride.blend", compress=True)


if __name__ == "__main__":
    main(sys.argv[1:])
