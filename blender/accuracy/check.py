"""Independent check: size shares against Charles 2019 men (12 muscles), and three ways to normalise body size."""
import json, numpy as np, anat as A
R = json.load(open(f"{A.OUT}/leg_corrected_report.json"))["muscles"]; T = json.load(open(f"{A.HERE}/muscle_table.json"))["muscles"]
ref = {m: next(x["value"] for x in d["volume_cm3"] if x["source"]=="charles_males") for m,d in T.items() if any(x["source"]=="charles_males" for x in d["volume_cm3"])}
hf = {m: next(x["value"] for x in d["volume_cm3"] if x["source"]=="handsfield_model") for m,d in T.items() if d["volume_cm3"][0]["source"]=="handsfield_model"}
def share(d, keys): s = sum(d[k] for k in keys); return {k: d[k]/s for k in keys}
for lab, rf in (("Charles men",ref),("Handsfield shares, unmerged",hf)):
    rs = share(rf, rf); out = {}
    for st in ("before","after"):
        g = share({r["table"]: r[st] for r in R.values() if r["table"] in rf}, rf); out[st] = {k: 100*(g[k]/rs[k]-1) for k in rf}
    print(lab, "mean |share error| %.0f%% -> %.0f%%" % tuple(np.mean(np.abs(list(out[s].values()))) for s in ("before","after")))
    for k in rf: print("   %-28s %+5.0f%% -> %+5.0f%%" % (k,out["before"][k],out["after"][k]))
tot = sum(r["before"] for r in R.values() if r["table"] in hf)
print("mesh 14-muscle total", round(tot), " reference (75 kg, 170 cm man)", round(sum(hf.values())), " ratio %.2f"%(tot/sum(hf.values())))
print("stature: skeleton 1.640 m; (1.64/1.70)^3 = %.2f ; mass-height rule at BMI 22 (59 kg): %.2f" % ((1.64/1.70)**3, (47*59.2*1.64+1285)/(47*75.3*1.70+1285)))
t12 = sum(r["before"] for r in R.values() if r["table"] in ref); print("12-muscle total %.0f vs Charles men %.0f ratio %.2f; femur-length rule (442/472)^3 -> see text; height rule (1.64/1.832)^3 = %.2f" % (t12,sum(ref.values()),t12/sum(ref.values()),(1.64/1.832)**3))
