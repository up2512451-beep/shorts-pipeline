"""Turn finished calf raise frames into what Remotion reads: python3 calf_pack.py <frames folder> <episode>/calf <calfMarks.json>"""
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
        Image.open(p).convert("RGB").save(q, quality=93, subsampling=0)


with ThreadPoolExecutor(4) as ex:
    list(ex.map(one, sorted(glob.glob(f"{src}/*.png"))))
out = {}
for name, stem in (("sit", "sit_big"), ("stand", "stand_big"), ("bend", "bend_big"), ("above", "above_big"), ("back", "back_big")):
    out[name] = []
    for p in sorted(glob.glob(f"{src}/{stem}*.json")):
        k = json.load(open(p))["px"]
        out[name].append(dict(knee=k["knee"][0], heel=k["heel"][0], ball=k["ball"][0], outer=k["LG"][0], inner=k["MG"][0], deep=k["SOL"][0]))
json.dump(out, open(marks, "w"), separators=(",", ":"))
print({k: len(v) for k, v in out.items()})
