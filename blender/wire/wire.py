"""Wireframe anatomy renderer: dark solid fills that hide back lines, thin rings and fibre lines, one glowing part.

    import wire
    S = wire.Scene(["right semitendinosus", "right femur"], highlight=["right semitendinosus"], color="ice")
    cam = wire.Cam(target=(-.08, 0, .6), direction=(0.2, 1, 0.1), height=0.55)   # metres shown top to bottom
    S.render("out.png", cam, 1080, 1920)

Line widths are pixels at 1080 wide, whatever the zoom. Front of the body is -Y, the model's right side is -X.
"""
import os
import tempfile
import time
import numpy as np
from scipy import ndimage as ndi
import bpy
from mathutils import Vector
import geo
import kl_common as kl

PX = {"ring": 1.5, "fibre": 1.5, "hl_ring": 2.0, "hl_fibre": 2.9, "bone": 1.7, "outline": 2.0, "hl_outline": 4.0, "bone_outline": 2.2}
GAP = {"ring": 46, "fibre": 24, "hl_ring": 40, "hl_fibre": 17, "bone": 30}      # line spacing, px at 1080 wide
ALPHA = {"ring": .30, "fibre": .50, "hl_ring": .50, "hl_fibre": 1.0, "bone": .42, "outline": .75, "hl_outline": 1.0, "bone_outline": .62}
HL = {"ice": "#38BDF8", "amber": "#F59E0B"}
HL_FILL = {"ice": np.array([.05, .30, .85]), "amber": np.array([.85, .36, .03])}
CONTEXT, FILL, BG = "#2F86B8", "#070F1B", "#05070B"
BONE, BONE_FILL, TENDON = "#CBD5E1", "#10151D", "#94A3B8"


def lin(c):
    return np.array(kl.rgba(c)[:3])


class Cam:
    """Perspective camera framed by how many metres it shows from top to bottom at the target."""
    def __init__(self, target, direction, height, lens=85.0, shift=(-60, -105)):
        self.target, self.lens, self.height = np.array(target, float), lens, height
        self.shift = shift                              # px at 1080 wide: puts the target inside the safe area
        d = np.array(direction, float)
        self.dir = d / np.linalg.norm(d)
        self.dist = height * lens / 36.0
        self.loc = self.target + self.dir * self.dist

    def spun(self, degrees, zoom=1.0, lift=0.0):
        a = np.radians(degrees)
        x, y, z = self.dir
        return Cam(self.target + [0, 0, lift], (x * np.cos(a) - y * np.sin(a), x * np.sin(a) + y * np.cos(a), z), self.height * zoom, self.lens, self.shift)

    def depth(self, p):
        return (self.loc - p) @ self.dir

    def metres_per_px(self, depth, res_y):
        return depth * 36.0 / self.lens / res_y


def _emission(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    e, o = t.nodes.new("ShaderNodeEmission"), t.nodes.new("ShaderNodeOutputMaterial")
    t.links.new(e.outputs[0], o.inputs[0])
    return m, t, e


class Scene:
    def __init__(self, names, highlight=(), color="ice", density=1.0, quiet=(), px=None, gap=None, alpha=None,
                 fibres=True, near_far=None, extra=(), coarse=False):
        """names: parts to draw. highlight: the parts that glow, or {part: "ice"/"amber"}. density: 2 = twice the
        lines. quiet: parts drawn as outlines only. extra: ready-made parts (dicts like geo.part gives, optionally
        with their own `lines`). coarse: lighter surfaces, for whole-body shots."""
        self.hl = highlight if isinstance(highlight, dict) else {n: color for n in highlight}
        self.quiet, self.density, self.fibres = set(quiet), density, fibres
        self.px, self.gap, self.alpha = {**PX, **(px or {})}, {**GAP, **(gap or {})}, {**ALPHA, **(alpha or {})}
        self.scene = kl.reset()
        self.parts = [geo.part(n, coarse=coarse) for n in dict.fromkeys([*names, *self.hl]) if n not in {x["name"] for x in extra}]
        self.parts += list(extra)
        self.near_far = near_far
        self.curves, self.curve_key = None, None
        self._fills()

    def role(self, p):
        if p["name"] in self.hl:
            return "hl"
        return {"bone": "bone", "tendon": "tendon", "sheet": "sheet"}.get(p["kind"], "muscle")

    # -------- solid fills, almost the ground colour, a touch lighter towards the edges so volumes read
    def _fills(self):
        self.objs = []
        for i, p in enumerate(self.parts):
            me = geo.make_mesh(p["name"], p["v"], p["f"])
            me.shade_smooth()
            o = bpy.data.objects.new(p["name"], me)
            self.scene.collection.objects.link(o)
            role = self.role(p)
            m, t, e = _emission("fill " + p["name"])
            base = lin(BONE_FILL if role == "bone" else FILL)
            rim = lin("#1B2430" if role == "bone" else "#0B2134")
            if role == "hl":
                c = HL_FILL[self.hl[p["name"]]]
                base, rim = lin(BG) + c * 0.035, lin(BG) + c * 0.13
            lw = t.nodes.new("ShaderNodeLayerWeight")
            lw.inputs["Blend"].default_value = 0.35
            mix = t.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.inputs[6].default_value, mix.inputs[7].default_value = (*base, 1), (*rim, 1)
            t.links.new(lw.outputs["Facing"], mix.inputs[0])
            t.links.new(mix.outputs[2], e.inputs[0])
            me.materials.append(m)
            p["fill_rgb"] = base
            self.objs.append(o)

    # -------- lines, spaced in pixels for this camera
    def _spacing(self, key, cam, res_y=1920):
        return self.gap[key] / self.density * cam.metres_per_px(cam.dist, res_y)

    def lines(self, cam):
        """[(part, role key, Line)] for a camera distance; reused while the camera only turns."""
        out = []
        step = 2.5 * cam.metres_per_px(cam.dist, 1920) + 0.0004
        for p in self.parts:
            role = self.role(p)
            if p["name"] in self.quiet:
                continue
            if "lines" in p:
                out += [(p, k, l) for k, l in p["lines"]]
                continue
            if role == "bone":
                out += [(p, "bone", l) for l in geo.rings(p, self._spacing("bone", cam), step)]
            elif role != "sheet":
                a = "hl_" if role == "hl" else ""
                out += [(p, a + "ring", l) for l in geo.rings(p, self._spacing(a + "ring", cam), step)]
                if self.fibres:
                    out += [(p, a + "fibre", l) for l in geo.fibres(p, self._spacing(a + "fibre", cam), step)]
        return out

    def _set_curves(self, cam, res_y):
        key = round(cam.dist, 3)
        if self.curve_key is None:
            self.data = self.lines(cam)
            L = self.data
            self.P = np.concatenate([l.p for _, _, l in L])
            self.N = np.concatenate([l.n for _, _, l in L])
            sizes = [len(l.p) for _, _, l in L]
            rep = lambda x: np.repeat(np.array(x), sizes, axis=0)
            self.W = rep([self.px[k] for _, k, _ in L])
            self.A = rep([self.alpha[k] for _, k, _ in L])
            self.F = rep([p["fill_rgb"] for p, _, _ in L])
            self.C = rep([self._rgb(p, k) for p, k, _ in L])
            hc = bpy.data.hair_curves.new("wires")
            hc.add_curves(sizes)
            hc.set_types(type="POLY")
            hc.attributes.new("radius", "FLOAT", "POINT")
            hc.attributes.new("wire", "FLOAT_COLOR", "POINT")
            self.curves = bpy.data.objects.new("wires", hc)
            self.scene.collection.objects.link(self.curves)
            m, t, e = _emission("wires")
            a = t.nodes.new("ShaderNodeAttribute")
            a.attribute_name = "wire"
            t.links.new(a.outputs["Color"], e.inputs[0])
            hc.materials.append(m)
            self.curve_key = key
        hc = self.curves.data
        view = cam.loc - self.P
        view /= np.linalg.norm(view, axis=1, keepdims=True)
        dep = cam.depth(self.P)
        mpp = cam.metres_per_px(dep, 1920)
        # lift off the surface so the tube is not half buried
        pos = self.P + view * (1.2 * mpp + 0.0002)[:, None] + self.N * (0.8 * mpp)[:, None]
        hc.position_data.foreach_set("vector", pos.astype(np.float32).ravel())
        r = 0.5 * self.W * mpp * max(1.0, 0.75 * 1920 / res_y if res_y < 1920 else 1.0)
        hc.attributes["radius"].data.foreach_set("value", r.astype(np.float32))
        facing = np.einsum("ij,ij->i", self.N, view)
        a = self.A * self._fade(dep, cam) * np.clip(0.25 + 1.6 * facing, 0.18, 1.0)    # calm the bunching at the edges
        col = self.F + (self.C - self.F) * a[:, None]
        hc.attributes["wire"].data.foreach_set("color", np.c_[col, np.ones(len(col))].astype(np.float32).ravel())
        hc.update_tag()

    def _rgb(self, p, k):
        if p["name"] in self.hl:
            return lin(HL[self.hl[p["name"]]])
        if k in HL:
            return lin(HL[k])
        return lin({"bone": BONE, "tendon": TENDON}.get(p["kind"], CONTEXT))

    def _range(self, cam):
        if self.near_far:
            return self.near_far
        d = np.concatenate([cam.depth(p["lv"]) for p in self.parts])
        return np.quantile(d, 0.02), np.quantile(d, 0.98)

    def _fade(self, depth, cam):
        lo, hi = self._range(cam)
        return np.interp(depth, [lo, hi], [1.0, 0.35])

    # -------- render
    def _camera(self, cam):
        s = self.scene
        c = s.camera or kl.add_camera(s, (0, 0, 0), (0, 1, 0))
        c.data.lens, c.data.clip_start = cam.lens, 0.001
        c.data.shift_x, c.data.shift_y = -cam.shift[0] / 1920, cam.shift[1] / 1920
        c.location = cam.loc
        kl.look_at(c, Vector(cam.target))
        bpy.context.view_layer.update()

    def _shoot(self, path, w, h, samples, fmt, threads):
        s = self.scene
        kl.setup_render(s, w, h, samples, threads)
        s.cycles.use_denoising = False
        s.cycles.max_bounces = 0
        s.cycles.use_adaptive_sampling = False
        s.cycles_curves.shape = "RIBBONS"
        s.render.image_settings.file_format = fmt
        s.render.image_settings.color_depth = "32" if fmt == "OPEN_EXR" else "16"
        s.render.filepath = path
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(path)
        im.colorspace_settings.name = "Non-Color"
        a = np.empty(im.size[0] * im.size[1] * im.channels, np.float32)
        im.pixels.foreach_get(a)
        a = a.reshape(im.size[1], im.size[0], im.channels)[::-1, :, :3].copy()
        bpy.data.images.remove(im)
        os.remove(path)
        return a

    def _ids(self, cam, w, h, threads):
        """Flat-colour pass: which part each pixel shows, and how deep it is (0 near .. 1 far)."""
        s = self.scene
        if not getattr(self, "idmat", None):
            self.idmat, t, e = _emission("id")
            oi, cd, mr = t.nodes.new("ShaderNodeObjectInfo"), t.nodes.new("ShaderNodeCameraData"), t.nodes.new("ShaderNodeMapRange")
            sep, com = t.nodes.new("ShaderNodeSeparateColor"), t.nodes.new("ShaderNodeCombineColor")
            t.links.new(oi.outputs["Color"], sep.inputs[0])
            t.links.new(sep.outputs[0], com.inputs[0])
            t.links.new(cd.outputs["View Z Depth"], mr.inputs[0])
            t.links.new(mr.outputs[0], com.inputs[2])
            t.links.new(com.outputs[0], e.inputs[0])
            self.mr = mr
        lo, hi = self._range(cam)
        self.mr.inputs[1].default_value, self.mr.inputs[2].default_value = lo, hi
        for i, o in enumerate(self.objs):
            o.color = (i + 1, 0, 0, 1)
        self.curves.hide_render = True
        bpy.context.view_layer.material_override = self.idmat
        fw = s.cycles.filter_width
        s.cycles.filter_width = 0.01
        a = self._shoot(tempfile.mktemp(suffix=".exr"), w, h, 1, "OPEN_EXR", threads)
        s.cycles.filter_width = fw
        bpy.context.view_layer.material_override = None
        self.curves.hide_render = False
        return np.rint(np.where(a[..., 0] > 0.5, a[..., 0], 0)).astype(int), a[..., 2]

    def _outlines(self, img, cam, w, h, threads):
        """Even-width outline wherever two parts, or a part and the ground, meet on screen."""
        up = 2
        ids, dep = self._ids(cam, w * up, h * up, threads)
        k = w / 1080 * up
        # groups that share an outline (heads of one muscle, vertebrae) keep a single one
        cls = np.array([0] + [{"hl": 3, "bone": 2, "tendon": 2, "sheet": 1, "muscle": 1}[self.role(p)] for p in self.parts])
        col = np.array([[0, 0, 0]] + [self._rgb(p, "") for p in self.parts])
        c = cls[ids]
        out = img
        fade = np.clip(1 - 0.65 * np.clip(dep, 0, 1), 0.35, 1)
        for level, key in ((1, "outline"), (2, "bone_outline"), (3, "hl_outline")):
            own = c == level
            if not own.any():
                continue
            lo, hi = np.where(own, ids, 0), ids
            edge = np.zeros_like(own)
            for ax in (0, 1):
                a = np.moveaxis(ids, ax, 0)
                d = a[1:] != a[:-1]
                ca = np.moveaxis(c, ax, 0)
                m = np.maximum(ca[1:], ca[:-1]) == level
                e = np.moveaxis(edge, ax, 0)
                e[1:] |= d & m & (ca[1:] == level)
                e[:-1] |= d & m & (ca[:-1] == level)
            dist, (iy, ix) = ndi.distance_transform_edt(~edge, return_indices=True)
            wid = max(self.px[key] * k, 1.5 * up * 0.8)
            al = np.clip(wid / 2 + 0.5 - np.maximum(dist - 0.5, 0), 0, 1)
            rgb, f = col[ids[iy, ix]], fade[iy, ix]
            strength = self.alpha[key] * f
            if level == 1:                                  # inner seams between muscles stay quieter than the figure's edge
                near_bg = ndi.binary_dilation(ids == 0, iterations=int(4 * k))
                strength = strength * np.where(near_bg[iy, ix], 1.0, 0.7)
            al = (al * strength)[..., None]
            al, rgb = (_down(x, up) for x in (al, rgb * al))
            out = out * (1 - al) + rgb
        return out

    def render(self, path, cam, w=1080, h=1920, samples=24, threads=2, glow=1.0, ids=True, backdrop=True):
        t = time.time()
        self._camera(cam)
        self._set_curves(cam, h)
        t1 = time.time()
        img = self._shoot(tempfile.mktemp(suffix=".exr"), w, h, samples, "OPEN_EXR", threads)
        if ids:
            img = self._outlines(img, cam, w, h, threads)
        if glow:
            img = bloom(img, w / 1080, glow)
        if backdrop:
            img = _backdrop(img, w, h)
        save(path, img)
        self.timing = dict(lines=round(t1 - t, 1), total=round(time.time() - t, 1), wires=len(self.data), points=len(self.P))
        print(os.path.basename(path), self.timing, flush=True)
        return img


def _down(a, k):
    h, w = a.shape[0] // k, a.shape[1] // k
    return a[:h * k, :w * k].reshape(h, k, w, k, -1).mean((1, 3))


def bloom(img, k, amount=1.0):
    """Soft halo from bright lines only."""
    top = img.max(-1, keepdims=True)
    hot = img * np.clip(1 - 0.16 / np.maximum(top, 1e-6), 0, None)      # same hue as the line
    out = img.copy()
    for sigma, g in ((4, 0.40), (14, 0.32), (40, 0.32)):
        out += amount * g * np.stack([ndi.gaussian_filter(hot[..., c], sigma * k) for c in range(3)], -1)
    return out


def _backdrop(img, w, h):
    """The channel's faint blue pool of light behind the subject."""
    y, x = np.mgrid[0:h, 0:w]
    r = np.hypot((x - w * 0.46) / (w * 0.62), (y - h * 0.44) / (h * 0.36))
    return img + np.exp(-2.2 * r ** 2)[..., None] * lin("#0A1C2C") * 0.55


def save(path, img):
    top = img.max(-1, keepdims=True)                    # over-bright pixels keep their hue instead of drifting to cyan
    img = np.clip(np.where(top > 1, img / np.maximum(top, 1e-6) + 0.03 * np.clip(top - 1, 0, 1), img), 0, 1)
    s = np.where(img <= 0.0031308, img * 12.92, 1.055 * img ** (1 / 2.4) - 0.055)
    s = s + (np.random.default_rng(1).random(s.shape) - 0.5) / 255          # dither: dark gradients band otherwise
    from PIL import Image
    Image.fromarray((np.clip(s, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path)
