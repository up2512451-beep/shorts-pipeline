"""Muscle fibres as streamlines of a Laplace (heat-flow) field between two attachment patches.

Method of Choi & Blemker 2013 (PLoS One 8:e77576): solve div(grad u)=0 inside the muscle, with even flow in through the
origin patch, even flow out through the insertion patch and no flow through the rest of the skin. Fibres follow the flow.
Finite volumes on voxels; streamlines use the face flows directly, so they cannot leak through the skin.
Patches: the origin sheet covers the first `a` of the belly on one side, the insertion sheet the last `a` on the other.
    python fibres.py            all muscles -> <OUT>/fibres.json and <OUT>/fibres_<key>.npz
"""
import anat as A, sys, json, time
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import cg, LinearOperator
from scipy.spatial import cKDTree
T = json.load(open(f"{A.HERE}/muscle_table.json"))["muscles"]

def patches(v, t, kind, deep_dir, a, sl, bz):
    """Per-vertex side and belly position (0 proximal, 1 distal)."""
    n = A.normals(v,t); S = A.smoother(v,t)
    for _ in range(6): n = S@n
    n /= np.linalg.norm(n,axis=1,keepdims=True); u = (sl["s"]-bz[0])/(bz[1]-bz[0]); side = np.einsum("ij,ij->i",n,deep_dir)
    if kind == "pennate": return n, u, (side < -0.25)&(u < a), (side > 0.25)&(u > 1-a)
    return n, u, u < a, u > 1-a

def field(v, t, org, ins, n, h):
    lo = v.min(0)-2.5*h; shape = tuple(np.ceil((v.max(0)-lo)/h).astype(int)+3); m = A.voxels(v,t,lo,h,shape)
    from scipy.ndimage import label
    lab,k = label(m); m = lab == np.bincount(lab.ravel())[1:].argmax()+1
    idx = np.full(shape,-1); N = m.sum(); idx[m] = np.arange(N); c = np.argwhere(m); tr = cKDTree(v)
    F = [np.zeros(tuple(np.array(shape)+np.eye(3,dtype=int)[ax])) for ax in range(3)]          # face flow, + along the axis
    rhs = np.zeros(N); I=[];J=[]; ext = []
    for ax in range(3):
        for sg in (-1,1):
            nb = c.copy(); nb[:,ax] += sg; j = idx[tuple(nb.T)]; inn = j >= 0
            if sg == 1: I.append(np.flatnonzero(inn)); J.append(j[inn])
            o = np.flatnonzero(~inn); p = lo+h*(c[o]+0.0); p[:,ax] += sg*h/2; _,q = tr.query(p); w = np.maximum(sg*n[q,ax],0)
            ext.append((ax,sg,o,q,w))
    tot = [sum(w[M[q]].sum() for _,_,_,q,w in ext) for M in (org,ins)]; seeds = []
    for ax,sg,o,q,w in ext:
        f = np.where(org[q], w/tot[0], 0)-np.where(ins[q], w/tot[1], 0); np.add.at(rhs,o,f)     # + = inflow
        cc = c[o].copy(); cc[:,ax] += (sg==1); F[ax][tuple(cc.T)] = -sg*f
        g = np.flatnonzero(f>0); pp = c[o[g]].astype(float); pp[:,ax] += sg*0.499; seeds.append(np.c_[pp,f[g]])
    I = np.concatenate(I); J = np.concatenate(J); deg = np.bincount(np.r_[I,J],minlength=N).astype(float)
    L = coo_matrix((np.r_[-np.ones(2*len(I)),deg],(np.r_[I,J,np.arange(N)],np.r_[J,I,np.arange(N)]))).tocsr()
    u,info = cg(L,rhs-rhs.mean(),rtol=1e-7,maxiter=6000,M=LinearOperator((N,N),lambda x:x/np.maximum(deg,1)))
    k0 = 0
    for ax in range(3):
        nb = c.copy(); nb[:,ax] += 1; j = idx[tuple(nb.T)]; i = np.flatnonzero(j>=0); F[ax][tuple(nb[i].T)] = u[i]-u[j[i]]
    return dict(lo=lo,h=h,mask=m,F=F,seeds=np.vstack(seeds),residual=float(np.linalg.norm(L@u-rhs+rhs.mean())/np.linalg.norm(rhs)),cells=int(N),cg=info)

def trace(fl, count, seed=1, step=0.25, maxn=9000):
    r = np.random.default_rng(seed); s = fl["seeds"]; p = s[r.choice(len(s),count,p=s[:,3]/s[:,3].sum()),:3].copy()
    p += r.uniform(-0.3,0.3,p.shape)*(np.abs(p-np.round(p))<0.49); m,F = fl["mask"],fl["F"]; path = [p.copy()]; live = np.ones(count,bool); out = np.zeros(count,bool)
    for _ in range(maxn):
        i = np.flatnonzero(live)
        if not len(i): break
        c = np.round(p[i]).astype(int); f = p[i]-c+0.5; vel = np.empty((len(i),3))
        for ax in range(3):
            c1 = c.copy(); c1[:,ax] += 1; vel[:,ax] = (1-f[:,ax])*F[ax][tuple(c.T)]+f[:,ax]*F[ax][tuple(c1.T)]
        sp = np.linalg.norm(vel,axis=1); q = p[i]+vel/np.maximum(sp,1e-30)[:,None]*step; d = np.round(q).astype(int); inside = m[tuple(d.T)]
        bad = np.flatnonzero(~inside); stop = sp < 1e-14
        if len(bad):                                                                                 # through a patch face = finished; else slide
            cb,db = c[bad],d[bad]; ax = np.abs(db-cb).argmax(1); r_ = np.arange(len(bad)); hi = db[r_,ax]>cb[r_,ax]; fc = cb.copy(); fc[r_,ax] += hi
            fv = np.choose(ax,[F[k_][tuple(np.minimum(fc,np.array(F[k_].shape)-1).T)] for k_ in range(3)])*np.where(hi,1,-1); ex = fv>1e-14
            out[i[bad[ex]]] = True; stop[bad[ex]] = True; sl_ = bad[~ex]; q[sl_] = np.clip(q[sl_],c[sl_]-0.499,c[sl_]+0.499)
        p[i] = q; live[i[stop]] = False; path.append(p.copy())
    P = np.stack(path,1); res = []
    for k in np.flatnonzero(out):
        x = P[k]; mv = np.r_[True,np.linalg.norm(np.diff(x,axis=0),axis=1)>1e-9]; x = x[mv]*fl["h"]+fl["lo"]
        if len(x) < 8: continue
        s_ = np.r_[0,np.cumsum(np.linalg.norm(np.diff(x,axis=0),axis=1))]; g = np.linspace(0,s_[-1],41); y = np.stack([np.interp(g,s_,x[:,a]) for a in range(3)],1)
        for _ in range(6): y[1:-1] = 0.25*y[:-2]+0.5*y[1:-1]+0.25*y[2:]
        res.append(y)
    return np.array(res), out.mean()

def stats(fib, v, n, sl, ins_side):
    L = np.linalg.norm(np.diff(fib,axis=1),axis=2).sum(1)*1000; ch = fib[:,-1]-fib[:,0]; ch /= np.linalg.norm(ch,axis=1,keepdims=True)
    # local pull direction: tangent of the centreline at the fibre's middle
    mid = fib[:,20]; s = (mid-v.mean(0))@sl["axis"]-((v-v.mean(0))@sl["axis"]).min(); tg = np.gradient(sl["cen"],axis=0); tg = np.stack([np.interp(s,sl["z"],tg[:,k]) for k in range(3)],1); tg /= np.linalg.norm(tg,axis=1,keepdims=True)
    loc = np.gradient(fib,axis=1); loc /= np.linalg.norm(loc,axis=2,keepdims=True)                    # and the same angle point by point (needed for curved muscles)
    al = (fib-v.mean(0))@sl["axis"]-((v-v.mean(0))@sl["axis"]).min(); cg_ = np.gradient(sl["cen"],axis=0); tl = np.stack([np.interp(al,sl["z"],cg_[:,k]) for k in range(3)],2); tl /= np.linalg.norm(tl,axis=2,keepdims=True)
    lang = np.degrees(np.arccos(np.clip((loc*tl).sum(2),-1,1)))[:,4:-4].mean(1)
    act = np.degrees(np.arccos(np.clip(np.einsum("ij,ij->i",ch,tg),-1,1)))
    ang = []
    for e in (0,-1):
        _,q = cKDTree(v).query(fib[:,e]); ang.append(np.degrees(np.arcsin(np.clip(np.abs(np.einsum("ij,ij->i",ch,n[q])),0,1))))
    ms = lambda x: [round(float(np.mean(x)),1), round(float(np.std(x)),1)]
    return dict(length_mm=ms(L), length_median=round(float(np.median(L)),1), angle_to_pull=ms(act), local_angle_to_pull=ms(lang), angle_to_origin_sheet=ms(ang[0]), angle_to_insertion_sheet=ms(ang[1]))

def pick(m, f, s): return next((x["value"] for x in T[m][f] if x["source"]==s), None)
JOBS = {  # key: mesh, file, kind, table, published fibre/muscle length ratio, published pennations
 "gastrocnemius_medial": ("medial head of right gastrocnemius","leg","pennate"),
 "vastus_lateralis": ("right vastus lateralis","leg","pennate"),
 "sartorius": ("right sartorius","leg","parallel")}
if __name__ == "__main__":
    import kl_common as kl; kl.reset(); out = {}
    fem,_ = A.load("right femur",4000); fem = fem[(fem[:,2]>fem[:,2].min()+0.08)&(fem[:,2]<fem[:,2].max()-0.08)]
    fz = np.polyfit(fem[:,2],fem[:,:2],1)
    for key,(mesh,reg,kind) in JOBS.items():
        if len(sys.argv)>1 and key not in sys.argv[1:]: continue
        t0 = time.time(); z = np.load(f"{A.OUT}/{reg}_corrected.npz"); v,t = z[f"new|{mesh}"],z[f"tri|{mesh}"]; sl = A.slices(v,t)
        g = sl["z"][sl["area"]>0.10*sl["area"].max()]; bz = (g.min(),g.max()); LB = (bz[1]-bz[0])*1000
        if key == "vastus_lateralis": d = np.c_[np.stack([np.polyval(fz[:,k],v[:,2]) for k in (0,1)],1)-v[:,:2],np.zeros(len(v))]; d /= np.linalg.norm(d,axis=1,keepdims=True)
        else: d = np.tile([0,-1.0,0],(len(v),1))                                              # deep = towards the shin
        h = 0.0011 if key=="sartorius" else 0.00135 if key!="vastus_lateralis" else 0.0016
        if key == "sartorius": pub = dict(ward_length=403, ward_ratio=40.3/44.81, ward_penn=1.3)
        else:
            m = key.replace("_"," "); pub = dict(ward_length=pick(m,"fibre_length_mm","ward2009"), ward_ratio=pick(m,"fibre_length_mm","ward2009")/pick(m,"muscle_length_mm","ward2009"), ward_penn=pick(m,"pennation_deg","ward2009"),
              charles_length=pick(m,"fibre_length_mm","charles_males"), charles_ratio=pick(m,"fibre_length_mm","charles_males")/pick(m,"muscle_length_mm","charles_males"), charles_penn=pick(m,"pennation_deg","charles_males"))
            if key=="vastus_lateralis": pub |= dict(ultrasound_length=111.1, ultrasound_penn=15.9)
        want = LB*pub["ward_ratio"]
        def run(a, h, count):
            n,u,o,i = patches(v,t,kind,d,a,sl,bz); fl = field(v,t,o,i,n,h); f,ok = trace(fl,count); s = stats(f,v,n,sl,i); s |= dict(coverage=round(a,3),finished=round(float(ok),3),cells=fl["cells"],residual=fl["residual"]); return f,s
        rec = dict(mesh=mesh, belly_mm=round(LB), published=pub, target_length_mm=round(want,1))
        a0 = 0.5 if kind=="pennate" else 0.10; f,s = run(a0,h*1.4,300); rec["untuned"] = s; print(key, round(LB), "want", round(want), "untuned", s, flush=True)
        if kind == "pennate":
            def fit(goal,lo=0.35,hi=0.97):
                for _ in range(6):
                    a = (lo+hi)/2; f,s = run(a,h*1.4,250); lo,hi = (a,hi) if s["length_mm"][0]>goal else (lo,a)
                return (lo+hi)/2
            f,s = run(fit(LB*pub["charles_ratio"]),h*1.4,400); rec["tuned_to_dti_ratio"] = dict(target=round(LB*pub["charles_ratio"],1))|s
            a = fit(want)
        else: a = a0
        f,s = run(a,h,1600); rec["tuned"] = s; print("   tuned", s, round(time.time()-t0),"s", flush=True)
        # same muscle with the naive parallel assumption used before: every fibre runs along the pull line, end to end
        rec["naive_along_axis"] = dict(length_mm=round(LB), pennation=0)
        np.savez_compressed(f"{A.OUT}/fibres_{key}.npz", fibres=f, v=v, t=t); out[key] = rec
        old = {}
        try: old = json.load(open(f"{A.OUT}/fibres.json"))
        except FileNotFoundError: pass
        json.dump(old|out, open(f"{A.OUT}/fibres.json","w"), indent=1, default=float)
