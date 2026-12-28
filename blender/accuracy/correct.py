"""Resize muscles to target volumes with attachments fixed and neighbours pushed, not penetrated.

    python correct.py leg corrected        shares from the table, total muscle volume kept
    python correct.py leg lifter|sprinter 1 3   (then 2 3, 3 3)  published trained/untrained ratios on top of `corrected`
    python correct.py arm corrected
Saves <OUT>/<region>_<state>.npz with rest and new vertex positions (same topology, so they work as shape keys).
"""
import sys, json, time
import numpy as np
import anat as A
from scipy.spatial import cKDTree
region, state = sys.argv[1], sys.argv[2]
STAGE, STAGES = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (1, 1)     # big growth goes in small steps
SETS = {"leg":(A.LEG,A.LEG_NEAR,A.LEG_BONES),"arm":(A.ARM,A.ARM_NEAR,A.ARM_BONES)}
main, near, bones = SETS[region]
tab = json.load(open(f"{A.HERE}/muscle_table.json"))
import kl_common as kl; kl.reset()
import bp3d
M = {n: A.load(n, 14000) for n in [*main, *near] if n in bp3d.parts()}
B = {n: A.load(n, 8000) for n in bones if n in bp3d.parts()}
raw = {n: A.volume(*m) for n, m in M.items()}
orig = {n: m[0].copy() for n, m in M.items()}
if state != "corrected":                                   # grow from the corrected body, not from the raw mesh
    z = np.load(f"{A.OUT}/{region}_{'corrected' if STAGE == 1 else state}.npz"); M = {n: (z[f"new|{n}"], M[n][1]) for n in M}
    raw = {n: A.volume(*m) for n, m in M.items()}
total = sum(raw[n] for n in main)
group = {}
for n,(m,_) in main.items(): group[m] = group.get(m,0)+raw[n]
target = dict(raw)
for n,(m,_) in main.items(): target[n] = raw[n]*tab["muscles"][m]["target_share"]*total/group[m]
if state != "corrected":
    for n,(m,_) in main.items(): target[n] = raw[n]*tab["growth"][state].get(m,1)**(1/STAGES)

rest = {n: m[0].copy() for n,m in M.items()}; tri = {n: m[1] for n,m in M.items()}
S = {n: A.smoother(rest[n],tri[n]) for n in M}
bone_v = np.vstack([v for v,_ in B.values()]); bone_n = np.vstack([A.normals(*b) for b in B.values()]); bone_t = cKDTree(bone_v)
base = {}; info = {}
for n in M:
    v, t = rest[n], tri[n]; sl = A.slices(v,t); s = np.clip(sl["s"],sl["z"][0],sl["z"][-1])
    ar = np.interp(s, sl["z"], sl["area"])/sl["area"].max()
    end = np.minimum(sl["s"], sl["length"]-sl["s"])/sl["length"]
    w = A.smoothstep(ar,0.06,0.30)*A.smoothstep(end,0.0,0.10)                        # 0 in tendon and at both ends
    if main.get(n,("","sheet"))[1] == "rod":
        d = v-np.stack([np.interp(s,sl["z"],sl["cen"][:,k]) for k in range(3)],1); d -= (d@sl["axis"])[:,None]*sl["axis"]
    else:                                                                              # half local thickness along the normal
        nr = A.normals(v,t); tr = cKDTree(v); th = np.full(len(v),0.0); L = np.arange(0.002,0.07,0.002)
        done = np.zeros(len(v),bool)
        for q in L:                                                                    # march inwards until the far wall
            x = v-nr*q; dd,i = tr.query(x); out = np.einsum("ij,ij->i",x-v[i],nr[i])>-0.0002
            far = np.einsum("ij,ij->i",nr,nr[i])<0.3
            hit = (~done)&out&far; th[hit]=q; done|=hit
        th[~done] = 0
        for _ in range(8): th = S[n]@th
        d = nr*th[:,None]/2
    # attachment to bone: vertices touching bone hardly move
    db,_ = bone_t.query(v); w = w*A.smoothstep(db,0.0005,0.004)
    for _ in range(4): w = np.minimum(w, S[n]@w)
    base[n] = d*w[:,None]; info[n] = dict(w=w, belly=A.belly_length(sl))
# --- resize each muscle freely, then share out contested space with signed distances on a voxel grid ---
from scipy.ndimage import distance_transform_edt, map_coordinates, gaussian_filter
H = 0.002; PAD = 6 if state == 'corrected' else 9; CAP = PAD*H
allv = np.vstack([rest[n] for n in M]); org = allv.min(0)-0.05; dims = np.ceil((allv.max(0)+0.05-org)/H).astype(int)
def sdf(v, t):
    """Signed distance on a local block: exact-ish plane distance near the surface, voxel distance elsewhere."""
    lo = np.maximum(((v.min(0)-org)/H).astype(int)-PAD,0); hi = np.minimum(((v.max(0)-org)/H).astype(int)+PAD+1, dims)
    m = A.voxels(v,t,org+lo*H,H,tuple(hi-lo)); d = np.where(m, 0.5*H-distance_transform_edt(m)*H, distance_transform_edt(~m)*H-0.5*H)
    band = np.argwhere(np.abs(d)<2.2*H); x = org+(band+lo)*H; q,i = cKDTree(v).query(x); pl = np.einsum("ij,ij->i",x-v[i],A.normals(v,t)[i]); e = d[tuple(band.T)]
    ok = np.sign(pl)==np.sign(e); d[tuple(band.T)] = np.where(ok & (np.abs(pl-e)<1.5*H), pl, e)
    return lo, hi, gaussian_filter(d,0.6).astype(np.float32)
def put(G, S_, op=np.minimum):
    lo,hi,d = S_; sl = tuple(slice(a,b) for a,b in zip(lo,hi)); G[sl] = op(G[sl], d)
bs = np.full(dims, CAP, np.float32)
for b_ in B.values():
    v,t = b_; g = (v>org+0.02).all(1)&(v<org+dims*H-0.02).all(1)
    if not g.all():                                       # bone sticks out of the grid: rasterise on its own block, then crop
        lo = np.floor((v.min(0)-org)/H).astype(int)-PAD; hi = np.ceil((v.max(0)-org)/H).astype(int)+PAD
        m = A.voxels(v,t,org+lo*H,H,tuple(hi-lo)); d = np.where(m,0.5*H-distance_transform_edt(m)*H,distance_transform_edt(~m)*H-0.5*H).astype(np.float32)
        l2 = np.maximum(lo,0); h2 = np.minimum(hi,dims)
        if (h2>l2).all(): put(bs,(l2,h2,d[tuple(slice(p-q,r-q) for p,q,r in zip(l2,lo,h2))]))
    else: put(bs, sdf(v,t))
def solve(n, vol):
    lo, hi = -0.95, 8.0
    for _ in range(20):
        mid = (lo+hi)/2; lo,hi = (mid,hi) if A.volume(rest[n]+base[n]*mid,tri[n])<vol else (lo,mid)
    return (lo+hi)/2
want = dict(target); t0 = time.time(); best = None
for it in range(9):
    k = {n: solve(n, want[n]) for n in M}; free = {n: rest[n]+base[n]*k[n] for n in M}
    P = {n: sdf(free[n],tri[n]) for n in M}
    m1 = np.full(dims,CAP,np.float32); m2 = m1.copy(); who = np.full(dims,-1,np.int8)
    for j,n in enumerate(M):
        lo,hi,d = P[n]; sl = tuple(slice(a,b) for a,b in zip(lo,hi)); a,b,w_ = m1[sl],m2[sl],who[sl]
        first = d<a; b[:] = np.where(first,a,np.minimum(b,d)); w_[first] = j; a[:] = np.where(first,d,a)
    cur = {}
    for j,n in enumerate(M):
        lo,hi,d = P[n]; sl = tuple(slice(a,b) for a,b in zip(lo,hi)); other = np.where(who[sl]==j, m2[sl], m1[sl])
        psi = np.maximum(np.maximum(d, (d-other)/2), -bs[sl]); psi = np.maximum(psi, -CAP); G = np.stack(np.gradient(psi,H))
        x = free[n].copy(); mv = info[n]["w"]>0.02
        for r in range(8):
            c = ((x-org)/H-lo).T; f = map_coordinates(psi,c,order=1,mode="nearest"); g = np.stack([map_coordinates(q,c,order=1,mode="nearest") for q in G],1)
            step = -np.maximum(f-0.0001,0)[:,None]*g/np.maximum((g*g).sum(1),0.15)[:,None]; step[~mv] = 0
            ln = np.linalg.norm(step,axis=1,keepdims=True); x += step*np.minimum(1,0.003/np.maximum(ln,1e-9))
            if r in (2,5):                                 # relax the displacement so pushed skin stays smooth
                D = x-rest[n]
                for _ in range(2): D = 0.6*D+0.4*(S[n]@D)
                x = np.where(mv[:,None], rest[n]+D, x)
        cur[n] = x
    err = {n: A.volume(cur[n],tri[n])/target[n] for n in M}; e = max(abs(err[n]-1) for n in main)
    print(it, "worst volume error %.1f%%" % (100*e), round(time.time()-t0), "s", flush=True)
    if best is None or e < best[0]: best = (e, cur, k)
    for n in M: want[n] = np.clip(want[n]*np.clip(1/err[n],0.8,1.3), 0.3*target[n], 3*target[n])
_, cur, k = best
np.savez_compressed(f"{A.OUT}/{region}_{state}.npz", **{f"{q}|{n}": x for n in M for q,x in (("rest",orig[n]),("base",rest[n]),("new",cur[n]),("tri",tri[n]))})
o0,p0 = A.overlaps({n:(rest[n],tri[n]) for n in M},B); o1,p1 = A.overlaps({n:(cur[n],tri[n]) for n in M},B)
rep = dict(total_main_cm3=round(total,1), overlap_before_cm3=o0, overlap_after_cm3=o1, worst_before=p0[:8], worst_after=p1[:8], muscles={})
for n in M:
    v1 = A.volume(cur[n],tri[n]); w = info[n]["w"]; mv = np.linalg.norm(cur[n]-rest[n],axis=1)*1000
    ends = w==0
    rep["muscles"][n] = dict(table=main.get(n,("neighbour",))[0], before=round(raw[n],1), target=round(target[n],1), after=round(v1,1), err_before_pct=round(100*(raw[n]/target[n]-1),1), err_after_pct=round(100*(v1/target[n]-1),1),
        belly_mm=round(info[n]["belly"]*1000), max_move_mm=round(mv.max(),1), attachment_move_mm=round(float(mv[ends].max()) if ends.any() else 0,2), scale=round(1+k[n],2))
json.dump(rep, open(f"{A.OUT}/{region}_{state}_report.json","w"), indent=1)
print("overlap cm3", o0, "->", o1); print(p1[:6])
for n in main: print(n, {k:v for k,v in rep["muscles"][n].items() if k!="table"})
print(round(time.time()-t0),"s")
