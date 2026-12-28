"""Write muscle_table.json and MUSCLE_TABLE.md. Every number carries how it was obtained:
  read      = parsed by script from the paper's own full-text XML or supplement
  fetched   = read from the paper's page/PDF through a page-reading tool (transcribed, not parsed)
  quoted    = a different paper quoting the original (second hand)
  derived   = arithmetic on the above (formula given)
"""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = {
 "ward2009": dict(url="https://pmc.ncbi.nlm.nih.gov/articles/PMC2650051/", how="fetched", who="21 embalmed cadaver legs, 83±9 y, 9 M 12 F, 168 cm, 83 kg"),
 "charles_males": dict(url="https://pmc.ncbi.nlm.nih.gov/articles/PMC6793854/", how="read", who="5 men in Charles 2019 (S1,S2,S3,S9,S10 tables, averaged here), 28 y, 84 kg, 183 cm, MRI + diffusion tensor"),
 "charles_all": dict(url="https://pmc.ncbi.nlm.nih.gov/articles/PMC6793854/", how="read", who="all 10 adults, 5 M 5 F, 27 y, 76 kg, Table 3"),
 "handsfield_f": dict(url="https://pmc.ncbi.nlm.nih.gov/articles/PMC7707470/", how="quoted", who="ONLY the 8 WOMEN of Handsfield 2014, quoted in PMC7707470 Table 2"),
 "handsfield_model": dict(url="https://pmc.ncbi.nlm.nih.gov/articles/PMC5507211/", how="derived", who="Handsfield 2014 mean volume shares (24 healthy young adults) scaled to a 75 kg, 170 cm man, back-calculated from Rajagopal 2016 Table II: volume = force x fibre length / 60 N/cm2"),
 "maden_ut": dict(url="https://pmc.ncbi.nlm.nih.gov/articles/PMC7191505/", how="read", who="52 untrained men, 25 y, MRI (volume) and ultrasound (fascicle length, pennation)"),
 "maden_ltt": dict(url="https://pmc.ncbi.nlm.nih.gov/articles/PMC7191505/", how="read", who="16 men, 4±1 y heavy quadriceps training about 3x/week"),
 "frazer_rec": dict(url="https://pmc.ncbi.nlm.nih.gov/articles/PMC12552802/", how="read", who="15 recreationally active adults (4 F), 176 cm, 76 kg, supplement S5.1"),
 "frazer_elite": dict(url="https://pmc.ncbi.nlm.nih.gov/articles/PMC12552802/", how="read", who="15 elite sprinters/jumpers (3 F), 181 cm, 72 kg, supplement S5.1"),
 "sugisaki": dict(url="https://pmc.ncbi.nlm.nih.gov/articles/PMC8021153/", how="derived", who="26 male sprinters, 20 y, 174 cm, 66 kg; per-athlete cm3/kg from S1 file x body mass, averaged"),
 "holzbaur2007": dict(url="https://mobl.wordpress.ncsu.edu/files/2018/06/Holzbaur2007b.pdf", how="fetched", who="10 healthy adults, 5 M 5 F, 24-37 y, 158-188 cm, MRI; deltoid, triceps etc. are whole muscles"),
 "murray2000": dict(url="https://swap.stanford.edu/was/20151211033644mp_/http://nmbl.stanford.edu/publications/pdf/Murray2000.pdf", how="fetched", who="10 unembalmed cadaver arms, 5 M 5 F"),
 "shoulder_model": dict(url="https://pmc.ncbi.nlm.nih.gov/articles/PMC6856649/", how="quoted", who="model parameters, no named experimental source on the page: treat as weak"),
}
# muscle: [mass g, sd, length cm, sd, fibre cm, sd, pennation, sd, PCSA cm2, sd]  Ward 2009
W = {
 "gluteus maximus": [547.2,162.2,26.95,6.42,15.69,2.57,21.9,26.2,33.4,8.8],
 "gluteus medius": [273.5,76.9,19.99,2.86,7.33,1.57,20.5,17.3,33.8,14.4],
 "rectus femoris": [110.6,43.3,36.28,4.73,7.59,1.28,13.9,3.5,13.5,5.0],
 "vastus lateralis": [375.9,137.2,27.34,4.62,9.94,1.76,18.4,6.8,35.1,16.1],
 "vastus medialis": [239.4,94.8,43.90,9.85,9.68,2.30,29.6,6.9,20.6,7.2],
 "vastus intermedius": [171.9,72.9,41.20,8.17,9.93,2.03,4.5,4.5,16.7,6.9],
 "biceps femoris long head": [113.4,48.5,34.73,3.65,9.76,2.62,11.6,5.5,11.3,4.8],
 "biceps femoris short head": [59.8,22.6,22.39,2.50,11.03,2.06,12.3,3.6,5.1,1.7],
 "semitendinosus": [99.7,37.8,29.67,3.86,19.30,4.12,12.9,4.9,4.8,2.0],
 "semimembranosus": [134.3,57.6,29.34,3.42,6.90,1.83,15.1,3.4,18.4,7.5],
 "gastrocnemius medial": [113.5,32.0,26.94,4.65,5.10,.98,9.9,4.4,21.1,5.7],
 "gastrocnemius lateral": [62.2,24.6,22.35,3.70,5.88,.95,12.0,3.1,9.7,3.3],
 "soleus": [275.8,98.5,40.54,8.32,4.40,.99,28.3,10.1,51.8,14.9],
 "tibialis anterior": [80.1,26.6,25.98,3.25,6.83,.79,9.6,3.1,10.9,3.0],
}
HF = {"gluteus maximus":(747.3,92.7),"gluteus medius":(286.1,25.2),"rectus femoris":(216.5,28.5),"vastus lateralis":(699.1,102.0),
 "vastus medialis":(354.6,45.4),"vastus intermedius":(230.6,46.6),"biceps femoris long head":(195.6,36.9),"biceps femoris short head":(78.3,20.8),
 "semitendinosus":(146.4,26.6),"semimembranosus":(218.8,34.3),"gastrocnemius medial":(242.8,36.8),"gastrocnemius lateral":(134.9,17.6),
 "soleus":(409.8,70.4),"tibialis anterior":(120.6,22.2)}
RJ = {"gluteus maximus":[(984,14.7),(1406,15.7),(948,16.7)],"gluteus medius":[(1093,7.3),(765,7.3),(871,7.3)],"rectus femoris":[(2192,7.6)],
 "vastus lateralis":[(5149,9.9)],"vastus medialis":[(2748,9.7)],"vastus intermedius":[(1697,9.9)],"biceps femoris long head":[(1313,9.8)],
 "biceps femoris short head":[(557,11.0)],"semitendinosus":[(591,19.3)],"semimembranosus":[(2201,6.9)],"gastrocnemius medial":[(3116,5.1)],
 "gastrocnemius lateral":[(1575,5.9)],"soleus":[(6195,4.4)],"tibialis anterior":[(1227,6.8)]}
CH = {"rectus femoris":"Rectus femoris","vastus lateralis":"Vastus lateralis","vastus medialis":"Vastus medialis","vastus intermedius":"Vastus intermedius",
 "biceps femoris long head":"Biceps femoris- long head","biceps femoris short head":"Biceps femoris- short head","semitendinosus":"Semitendinosus",
 "semimembranosus":"Semimembranosus","gastrocnemius medial":"Medial gastrocnemius","gastrocnemius lateral":"Lateral gastrocnemius","soleus":"Soleus","tibialis anterior":"Tibialis anterior"}
CM = json.load(open("/home/user/anat/out/accuracy/charles_males.json"))
MU = {"vastus medialis":[441.4,67.8,104.6,16.4,19.2,3.9, 691.2,87.0,117.1,17.4,20.8,3.4],"vastus intermedius":[546.9,104,100.9,8.1,12.9,2.6, 846.4,124.0,107.5,7.8,14.5,2.2],
 "vastus lateralis":[609.8,98.4,111.1,11.5,15.9,2.6, 964.3,90.6,125.7,16.8,18.2,3.3],"rectus femoris":[240.2,46.7,109.0,14.8,13.5,2.5, 374.6,72.0,121.6,17.8,15.6,2.4]}
FR = {"biceps femoris long head":(282.80,46.93,221.50,55.58),"biceps femoris short head":(171.28,44.69,113.67,33.30),"semimembranosus":(318.83,69.90,265.53,66.15),"semitendinosus":(349.04,85.41,217.38,57.59)}
HZ = {"deltoid":[380.5,157.7,25.0,8.7,18.1,1.8],"pectoralis major":[290.0,169.0,15.9,8.3,20.2,2.2],"latissimus dorsi":[262.3,147.2,13.9,6.5,19.3,3.3],
 "biceps brachii":[143.7,68.7,8.2,3.4,27.0,2.6],"triceps brachii":[372.1,177.3,40.0,15.4,27.0,3.2],"brachialis":[143.7,63.7,14.4,5.9,22.3,2.1]}
def q(v, sd, s, how=None, note=None):
    d = dict(value=round(v,2), sd=sd, source=s, how=how or SRC[s]["how"])
    if note: d["note"] = note
    return d
T = {}
for m, w in W.items():
    r = T.setdefault(m, {k: [] for k in ("volume_cm3","pcsa_cm2","fibre_length_mm","pennation_deg","muscle_length_mm")})
    r["volume_cm3"].append(q(sum(f*l for f,l in RJ[m])/60, None, "handsfield_model"))
    r["volume_cm3"].append(q(HF[m][0], HF[m][1], "handsfield_f"))
    if m in CH:
        a = CM[CH[m]]; mu, sd = a["mean"], a["sd"]
        r["volume_cm3"].append(q(mu[0], sd[0], "charles_males"))
        r["pcsa_cm2"].append(q(mu[5]/100, round(sd[5]/100,1), "charles_males"))
        r["fibre_length_mm"].append(q(mu[2], sd[2], "charles_males"))
        r["pennation_deg"].append(q(mu[4], sd[4], "charles_males"))
        r["muscle_length_mm"].append(q(mu[1], sd[1], "charles_males"))
    if m in MU:
        u = MU[m]
        for s, o in (("maden_ut",0),("maden_ltt",6)):
            r["volume_cm3"].append(q(u[o],u[o+1],s)); r["fibre_length_mm"].append(q(u[o+2],u[o+3],s)); r["pennation_deg"].append(q(u[o+4],u[o+5],s))
    if m in FR:
        e, es, c, cs = FR[m]
        r["volume_cm3"] += [q(c,cs,"frazer_rec"), q(e,es,"frazer_elite")]
    r["volume_cm3"].append(q(w[0]/1.056, round(w[1]/1.056,1), "ward2009", "derived", "mass / 1.056 g/cm3; old embalmed donors, too small for an athlete"))
    r["pcsa_cm2"].append(q(w[8],w[9],"ward2009")); r["fibre_length_mm"].append(q(w[4]*10,w[5]*10,"ward2009")); r["pennation_deg"].append(q(w[6],w[7],"ward2009")); r["muscle_length_mm"].append(q(w[2]*10,w[3]*10,"ward2009"))
import zipfile, re, xml.etree.ElementTree as ET
z = zipfile.ZipFile("/home/user/anat/out/accuracy/src/sugisaki_s1.xlsx"); N = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
rows = [[c.find(N+"v").text for c in r if c.find(N+"v") is not None and c.get("t")!="s"] for r in ET.fromstring(z.read("xl/worksheets/sheet1.xml")).iter(N+"row")]
rows = [[float(x) for x in r] for r in rows if len(r) > 10]
import statistics as st
for i, m in ((4,"gluteus maximus"),(5,"semitendinosus"),(6,"semimembranosus"),(7,"biceps femoris long head"),(8,"biceps femoris short head")):
    v = [r[3]*r[i] for r in rows]; T[m]["volume_cm3"].append(q(st.mean(v), round(st.stdev(v),1), "sugisaki"))
print("sprinters", len(rows))
for m, h in HZ.items():
    T[m] = dict(volume_cm3=[q(h[0],h[1],"holzbaur2007")], pcsa_cm2=[q(h[2],h[3],"holzbaur2007")], muscle_length_mm=[q(h[4]*10,h[5]*10,"holzbaur2007")],
                fibre_length_mm=[q(h[0]/h[2]*10,None,"holzbaur2007","derived","volume / PCSA")], pennation_deg=[])
for m, f, p in (("biceps brachii",[("long head",128,32),("short head",145,32)],[("both heads",0,None)]),("triceps brachii",[("long head",127,21),("lateral head",93,28)],[("long head",10,3),("lateral head",8,2)]),("brachialis",[("",99,16)],[("",0,None)])):
    T[m]["fibre_length_mm"] += [q(v,s,"murray2000",note=n) for n,v,s in f]; T[m]["pennation_deg"] += [q(v,s,"murray2000",note=n) for n,v,s in p]
for m, p, f in (("pectoralis major",0,(109,150,183)),("deltoid",5,(94,75,95)),("latissimus dorsi",0,(211,266,306))):
    T[m]["pennation_deg"].append(q(p,None,"shoulder_model")); T[m]["fibre_length_mm"] += [q(x,None,"shoulder_model",note="one of three parts") for x in f]

# Shares used as targets: each muscle's part of the 14-muscle (leg) or 6-muscle (arm) total.
leg = {m: T[m]["volume_cm3"][0]["value"] for m in W}
pair = leg["vastus lateralis"] + leg["vastus intermedius"]
vlsh = {"handsfield_model": leg["vastus lateralis"]/pair, "maden_ut": 609.8/(609.8+546.9), "charles_males": 706.0/(706.0+620.6)}
mean = sum(vlsh.values())/3
leg["vastus lateralis"], leg["vastus intermedius"] = pair*mean, pair*(1-mean)
tot = sum(leg.values()); atot = sum(h[0] for h in HZ.values())
share = {m: v/tot for m, v in leg.items()} | {m: h[0]/atot for m, h in HZ.items()}
for m in T: T[m]["target_share"] = round(share[m], 4)
growth = {"lifter": {m: round(u[6]/u[0],3) for m,u in MU.items()},
          "sprinter": {m: round(f[0]/f[2],3) for m,f in FR.items()} | {"gluteus maximus": round(3.98/2.98,3)}}
json.dump(dict(sources=SRC, muscles=T, target_reference_total_cm3=round(tot,1), vl_share_of_vl_plus_vi=vlsh | {"used_mean": mean}, growth=growth,
   growth_notes="lifter: Maden-Wilkinson 2020 LTT/UT volumes (read). sprinter hamstrings: PMC12552802 S5.1 elite/recreational volumes (read; the paper's printed percentages divide by the elite value, so they look smaller). sprinter gluteus maximus: long jumpers vs untrained men, body-mass-normalised cross-section 3.98 vs 2.98 (PMC6863557, read), used as a stand-in for volume."),
   open(f"{HERE}/muscle_table.json","w"), indent=1, ensure_ascii=False)
F = lambda L: "; ".join(f"{x['value']:g}{'±%g'%x['sd'] if x['sd'] else ''} [{x['source']}{'' if x['how']=='read' else ', '+x['how']}{', '+x['note'] if x.get('note') else ''}]" for x in L) or "not found"
md = ["# Muscle size and architecture table","", "`read` = parsed by script from the paper's full text or supplement (unmarked below). `fetched` = transcribed from the paper through a page reader. `quoted` = second hand. `derived` = arithmetic.","", "## Sources",""]
md += [f"- **{k}** ({v['how']}): {v['who']}. {v['url']}" for k,v in SRC.items()]
md += ["", "Warning: the numbers 747, 699, 217 and 196 cm3 used in round 1 (glute max, vastus lateralis, rectus femoris, biceps femoris long head) are the averages of Handsfield's 8 women only, second hand. They were compared with a male mesh.", "Warning: papers disagree on where vastus lateralis ends and intermedius begins: lateralis is %.0f%% of the pair in Handsfield, %.0f%% in Maden-Wilkinson, %.0f%% in Charles. The mean (%.0f%%) is used." % tuple(100*x for x in [*vlsh.values(), mean]), ""]
for m in T:
    md += [f"## {m}", "", f"Target share of the {'arm' if m in HZ else 'leg'} set: {100*share[m]:.1f}%", ""] + [f"- {k}: {F(T[m][k])}" for k in ("volume_cm3","pcsa_cm2","fibre_length_mm","pennation_deg","muscle_length_mm")] + [""]
open(f"{HERE}/MUSCLE_TABLE.md","w").write("\n".join(md))
print(tot, vlsh, mean, growth); [print(m, share[m]) for m in T]
