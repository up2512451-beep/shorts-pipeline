"""Whole-muscle materials driven by the attributes written by atlas.py.

    import materials as M
    M.apply(parts)                                   # anatomical look
    M.highlight(parts, ["Soleus muscle"], "ice")     # one glows, the rest dim
    M.ghost(objects)                                 # translucent body

Fibres are 4D noise on (fco, along): fco is constant along a fibre, so the
noise streaks follow it, STRETCH times longer than wide, with no seams.
"""
import bpy
import sys
sys.path.insert(0, __file__.rsplit("/", 2)[0])
import kl_common as kl

RED_DARK, RED, RED_LIGHT = "#3E0709", "#8E1B1A", "#B8433A"
TENDON, TENDON_DARK, BONE = "#E9E2D2", "#BDB09A", "#D9D3C4"
FINE = 0.0017        # metres, width of one visible striation
BUNDLE = 0.006       # metres, width of a fascicle bundle
STRETCH = 45.0       # how many times longer than wide a streak is


class _G:
    """Small node-graph helper."""
    def __init__(self, mat):
        mat.use_nodes = True
        self.t = mat.node_tree
        self.n, self.l = self.t.nodes, self.t.links
        self.bsdf = self.n["Principled BSDF"]
        self.out = self.n["Material Output"]

    def add(self, typ, inputs=(), **props):
        x = self.n.new(typ)
        for k, v in props.items():
            setattr(x, k, v)
        for k, v in dict(inputs).items():
            s = x.inputs[k]
            if hasattr(v, "is_output"):
                self.l.new(v, s)
            else:
                s.default_value = v
        return x

    def attr(self, name, out="Fac"):
        return self.add("ShaderNodeAttribute", attribute_name=name).outputs[out]

    def math(self, op, a, b=0.0, clamp=False):
        return self.add("ShaderNodeMath", {0: a, 1: b}, operation=op, use_clamp=clamp).outputs[0]

    def mix(self, fac, a, b):
        x = self.add("ShaderNodeMix", data_type="RGBA")
        for sock, v in ((x.inputs[0], fac), (x.inputs[6], a), (x.inputs[7], b)):
            if hasattr(v, "is_output"):
                self.l.new(v, sock)
            else:
                sock.default_value = v
        return x.outputs[2]

    def ramp(self, fac, stops):
        x = self.add("ShaderNodeValToRGB", {0: fac})
        r = x.color_ramp
        while len(r.elements) < len(stops):
            r.elements.new(0.5)
        for e, (p, c) in zip(r.elements, stops):
            e.position, e.color = p, c
        return x.outputs[0]


def _fibre_noise(g):
    """Fine striations plus broader fascicle bundles, both 0..1 around 0.5."""
    co, along = g.attr("fco", "Vector"), g.attr("along")

    def layer(pitch, detail):
        n = g.add("ShaderNodeTexNoise", {"Vector": co, "Scale": 1 / pitch, "Detail": detail, "Roughness": 0.55},
                  noise_dimensions="4D")
        # Scale also multiplies W, so along / STRETCH gives streaks STRETCH times longer than wide
        g.l.new(g.math("DIVIDE", along, STRETCH), n.inputs["W"])
        return n.outputs[0]
    return layer(FINE, 3.0), layer(BUNDLE, 1.0)


def muscle(name="KL muscle", base=None, emission=None, strength=0.0, dim=1.0):
    """Red muscle blending to glossy tendon. dim < 1 darkens and desaturates."""
    m = bpy.data.materials.new(name)
    g = _G(m)
    fine, bundle = _fibre_noise(g)
    dark, mid, light = (base or (RED_DARK, RED, RED_LIGHT))
    red = g.ramp(g.math("ADD", g.math("MULTIPLY", fine, 0.6), g.math("MULTIPLY", bundle, 0.4)),
                 [(0.34, kl.rgba(dark)), (0.50, kl.rgba(mid)), (0.68, kl.rgba(light))])
    # the boundary is feathered along the fibres, like a real aponeurosis
    t = g.math("ADD", g.attr("tendon"), g.math("MULTIPLY", g.math("SUBTRACT", fine, 0.5), 0.9))
    fac = g.add("ShaderNodeMapRange", {0: t, 1: 0.32, 2: 0.68}, interpolation_type="SMOOTHSTEP").outputs[0]
    pale = g.mix(fine, kl.rgba(TENDON_DARK), kl.rgba(TENDON))
    col = g.mix(fac, red, pale)
    if dim < 1:
        hsv = g.add("ShaderNodeHueSaturation", {"Saturation": 0.35, "Value": dim, "Color": col})
        col = hsv.outputs[0]
    b = g.bsdf
    g.l.new(col, b.inputs["Base Color"])
    g.l.new(g.add("ShaderNodeMapRange", {0: fac, 3: 0.42, 4: 0.24}).outputs[0], b.inputs["Roughness"])
    b.inputs["Subsurface Weight"].default_value = 0.12
    b.inputs["Subsurface Radius"].default_value = (1.0, 0.25, 0.15)
    b.inputs["Subsurface Scale"].default_value = 0.004
    b.inputs["Coat Weight"].default_value = 0.25 if dim == 1 else 0.05     # wet fascia sheen
    b.inputs["Coat Roughness"].default_value = 0.22
    h = g.math("ADD", g.math("MULTIPLY", fine, 0.5), bundle)
    bump = g.add("ShaderNodeBump", {"Strength": 0.35, "Distance": 0.0012, "Height": h})
    g.l.new(bump.outputs[0], b.inputs["Normal"])
    if emission:
        g.l.new(g.mix(fac, kl.rgba(emission), kl.rgba("white")), b.inputs["Emission Color"])
        fres = g.add("ShaderNodeLayerWeight", {"Blend": 0.35}).outputs["Facing"]
        g.l.new(g.math("ADD", strength * 0.35, g.math("MULTIPLY", fres, strength)), b.inputs["Emission Strength"])
    return m


def bone(dim=1.0):
    m = bpy.data.materials.new("KL bone")
    g = _G(m)
    geo = g.add("ShaderNodeNewGeometry")
    n = g.add("ShaderNodeTexNoise", {"Vector": geo.outputs["Position"], "Scale": 130.0, "Detail": 4.0}).outputs[0]
    col = g.mix(n, kl.rgba("#B4AA95"), kl.rgba(BONE))
    if dim < 1:
        col = g.add("ShaderNodeHueSaturation", {"Saturation": 0.4, "Value": dim, "Color": col}).outputs[0]
    g.l.new(col, g.bsdf.inputs["Base Color"])
    g.bsdf.inputs["Roughness"].default_value = 0.55
    g.l.new(g.add("ShaderNodeBump", {"Strength": 0.15, "Distance": 0.0008, "Height": n}).outputs[0],
            g.bsdf.inputs["Normal"])
    return m


def fascia(alpha=0.35):
    m = kl.principled("KL fascia", TENDON, 0.3)
    m.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = alpha
    return m


def ghost_material(color="ice", strength=0.55, power=2.6):
    """Transparent centre, glowing silhouette: reads as an x-ray body on black."""
    m = bpy.data.materials.new("KL ghost")
    g = _G(m)
    lw = g.add("ShaderNodeLayerWeight", {"Blend": 0.5}).outputs["Facing"]
    f = g.math("POWER", lw, power)
    em = g.add("ShaderNodeEmission", {"Color": kl.rgba(color), "Strength": strength})
    tr = g.add("ShaderNodeBsdfTransparent")
    mix = g.add("ShaderNodeMixShader", {0: f, 1: tr.outputs[0], 2: em.outputs[0]})
    g.l.new(mix.outputs[0], g.out.inputs["Surface"])
    return m


def assign(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def apply(parts, dim=1.0):
    mu, bo, fa = muscle(dim=dim), bone(dim), fascia(0.35 * dim)
    ca = kl.principled("KL cartilage", "#AEBBC4" if dim == 1 else "#3A4048", 0.3)
    for o in parts.values():
        assign(o, {"bone": bo, "fascia": fa, "cartilage": ca}.get(o["kind"], mu))


def highlight(parts, names, color="ice", dim=0.22, strength=0.35):
    """Brand-colour the named muscles, grey out everything else."""
    apply(parts, dim=dim)
    tone = {"ice": ("#075985", "#0EA5E9", "#7DD3FC"), "amber": ("#7A3E04", "#F59E0B", "#FCD34D")}[color]
    hot = muscle(f"KL highlight {color}", base=tone, emission=color, strength=strength)
    for n in names:
        assign(parts[n], hot)


def body_shell(objects, scene, voxel=0.005, inflate=0.004):
    """One smooth closed skin around the given parts (voxel remesh of their union)."""
    dg = bpy.context.evaluated_depsgraph_get()
    vs, fs, n = [], [], 0
    for o in objects:
        me = o.evaluated_get(dg).to_mesh()
        vs += [o.matrix_world @ v.co for v in me.vertices]
        fs += [[i + n for i in p.vertices] for p in me.polygons]
        n = len(vs)
        o.evaluated_get(dg).to_mesh_clear()
    me = bpy.data.meshes.new("body shell")
    me.from_pydata(vs, [], fs)
    ob = bpy.data.objects.new("body shell", me)
    scene.collection.objects.link(ob)
    for name, typ, kw in (("grow", "DISPLACE", dict(strength=inflate, mid_level=0)),
                          ("skin", "REMESH", dict(mode="VOXEL", voxel_size=voxel, use_smooth_shade=True)),
                          ("soft", "SMOOTH", dict(factor=0.6, iterations=25))):
        md = ob.modifiers.new(name, typ)
        for k, v in kw.items():
            setattr(md, k, v)
    return ob


def ghost(objects, color="ice", strength=0.55):
    g = ghost_material(color, strength)
    for o in objects:
        assign(o, g)
        o.visible_shadow = False
