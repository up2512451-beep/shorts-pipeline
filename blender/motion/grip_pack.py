"""Turn finished hand frames into what Remotion reads: python3 grip_pack.py <frames folder> <episode>/grip <gripMarks.json>"""
import glob
import json
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
src, dst, marks = sys.argv[1:4]
os.makedirs(dst, exist_ok=True)


def one(p):
    q = f"{dst}/{os.path.basename(p)[:-4]}.jpg"
    if not os.path.exists(q):
        Image.open(p).convert("RGB").save(q, quality=92, subsampling=0)


with ThreadPoolExecutor(4) as ex:
    list(ex.map(one, sorted(glob.glob(f"{src}/*.png"))))
out = {}
for p in sorted(glob.glob(f"{src}/*.json")):
    name, look, i = re.match(r"([a-z]+)_([a-z]+)_(\d+)\.json", os.path.basename(p)).groups()
    k = 1920 / Image.open(p[:-5] + ".png").size[1]          # positions in the 1080x1920 frame, whatever the picture size
    px = {a: [round(v * k, 1) for v in b] for a, b in json.load(open(p))["px"].items()}
    out.setdefault(name, {})[int(i)] = px                   # every look of a pose shares its positions
json.dump({n: [d[i] for i in sorted(d)] for n, d in out.items()}, open(marks, "w"), separators=(",", ":"))
print({n: len(d) for n, d in out.items()})
