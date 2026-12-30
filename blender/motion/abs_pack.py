"""Turn finished torso frames into what Remotion reads: python3 abs_pack.py <frames folder> <episode>/abs <absMarks.json>"""
import glob
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
src, dst, marks = sys.argv[1:4]
os.makedirs(dst, exist_ok=True)


def one(p):
    q = f"{dst}/{os.path.basename(p)[:-4]}.jpg"
    if not os.path.exists(q):
        Image.open(p).convert("RGB").save(q, quality=92, subsampling=0)


with ThreadPoolExecutor(2) as ex:
    list(ex.map(one, sorted(glob.glob(f"{src}/*.png"))))
out = {}
for p in sorted(glob.glob(f"{src}/*.json")):
    name, i = os.path.basename(p)[:-5].split("_")
    k = 1920 / Image.open(p[:-5] + ".png").size[1]          # positions in the 1080x1920 frame, whatever the picture size
    d = json.load(open(p))
    sc = lambda v: [sc(x) for x in v] if isinstance(v, list) else round(v * k, 1)
    out.setdefault(name, {})[int(i)] = {g: {a: sc(v) for a, v in d[g].items()} for g in ("blocks", "cords")}
json.dump({n: [d[i] for i in sorted(d)] for n, d in out.items()}, open(marks, "w"), separators=(",", ":"))
print({n: len(d) for n, d in out.items()})
