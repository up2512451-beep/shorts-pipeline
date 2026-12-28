"""Shared geometry helpers: loading, volumes, voxel masks, belly weights, neighbour lists."""
import sys, os, json
for _k in ("OMP_NUM_THREADS","OPENBLAS_NUM_THREADS"): os.environ.setdefault(_k, "1")     # more threads fight on the shared CPU: 100x slower
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
OUT = "/home/user/anat/out/accuracy"
# mesh name: (table name, mode). "rod" scales about the centreline, "sheet" about the mid-surface.
LEG = {"right gluteus maximus":("gluteus maximus","sheet"),"right gluteus medius":("gluteus medius","sheet"),
 "right rectus femoris":("rectus femoris","rod"),"right vastus lateralis":("vastus lateralis","sheet"),"right vastus medialis":("vastus medialis","sheet"),
 "right vastus intermedius":("vastus intermedius","sheet"),"long head of right biceps femoris":("biceps femoris long head","rod"),
 "short head of right biceps femoris":("biceps femoris short head","rod"),"right semitendinosus":("semitendinosus","rod"),
 "right semimembranosus":("semimembranosus","rod"),"medial head of right gastrocnemius":("gastrocnemius medial","rod"),
 "lateral head of right gastrocnemius":("gastrocnemius lateral","rod"),"right soleus":("soleus","sheet"),"right tibialis anterior":("tibialis anterior","rod")}
LEG_NEAR = ["right gluteus minimus","right adductor magnus","right adductor longus","right adductor brevis","right adductor minimus","right gracilis","right sartorius",
 "right tensor fasciae latae","right pectineus","right piriformis","right quadratus femoris","right obturator internus","right obturator externus",
 "right tibialis posterior","right flexor hallucis longus","right flexor digitorum longus","right fibularis longus","right fibularis brevis",
 "right extensor digitorum longus","right extensor hallucis longus","right popliteus"]
LEG_BONES = ["right hip bone","sacrum","right femur","right patella","right tibia","right fibula"]
ARM = {"clavicular part of right pectoralis major":("pectoralis major","sheet"),"sternocostal part of right pectoralis major":("pectoralis major","sheet"),
 "abdominal part of right pectoralis major":("pectoralis major","sheet"),"clavicular part of right deltoid":("deltoid","sheet"),
 "acromial part of right deltoid":("deltoid","sheet"),"spinal part of right deltoid":("deltoid","sheet"),
 "long head of right biceps brachii":("biceps brachii","rod"),"short head of right biceps brachii":("biceps brachii","rod"),
 "long head of right triceps brachii":("triceps brachii","rod"),"lateral head of right triceps brachii":("triceps brachii","rod"),
 "medial head of right triceps brachii":("triceps brachii","sheet"),"right brachialis":("brachialis","sheet"),"right latissimus dorsi":("latissimus dorsi","sheet")}
ARM_NEAR = ["right coracobrachialis","right brachioradialis","right extensor carpi radialis longus","right teres major","right teres minor","right infraspinatus muscle",
 "right subscapularis","right serratus anterior","right pectoralis minor"]
ARM_BONES = ["right humerus","right scapula","right clavicle","right radius","right ulna"] + [f"right {k} rib" for k in "second third fourth fifth sixth seventh eighth ninth tenth".split()]


def arrays(obj):
    me = obj.data; v = np.empty(len(me.vertices)*3); me.vertices.foreach_get("co", v)
    me.calc_loop_triangles(); t = np.empty(len(me.loop_triangles)*3, np.int64); me.loop_triangles.foreach_get("vertices", t)
    return v.reshape(-1,3), t.reshape(-1,3)


def main_island(v, t):
    """Keep real pieces (latissimus is three sheets); drop import crumbs and inside-out cavities."""
    n, lab = connected_components(coo_matrix((np.ones(len(t)*2),(np.r_[t[:,0],t[:,1]],np.r_[t[:,1],t[:,2]])),shape=(len(v),)*2), False)
    size = np.bincount(lab); good = [k for k in range(n) if size[k] > max(100, 0.01*len(v)) and volume(v, t[lab[t[:,0]]==k]) > 1] or [size.argmax()]
    keep = np.isin(lab, good); idx = np.cumsum(keep)-1
    return v[keep], idx[t[keep[t].all(1)]]


def load(name, triangles=12000):
    """(v, t) in metres from BodyParts3D, cleaned and decimated."""
    import bpy, bp3d
    o = bp3d.load(name, triangles); v, t = main_island(*arrays(o))
    bpy.data.objects.remove(o)
    return v, t


def volume(v, t):
    w = v - v.mean(0)
    return np.einsum("ij,ij->", w[t[:,0]], np.cross(w[t[:,1]], w[t[:,2]]))/6*1e6     # cm3


def normals(v, t):
    f = np.cross(v[t[:,1]]-v[t[:,0]], v[t[:,2]]-v[t[:,0]]); n = np.zeros_like(v)
    for k in range(3): np.add.at(n, t[:,k], f)
    return n/np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-20)


def smoother(v, t):
    """Row-normalised neighbour averaging matrix."""
    i = np.r_[t[:,0],t[:,1],t[:,2]]; j = np.r_[t[:,1],t[:,2],t[:,0]]
    A = coo_matrix((np.ones(len(i)*2),(np.r_[i,j],np.r_[j,i])),shape=(len(v),)*2).tocsr(); A.data[:] = 1
    return diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1)) @ A


def smoothstep(x, a, b):
    x = np.clip((x-a)/(b-a), 0, 1); return x*x*(3-2*x)


def slices(v, t, n=60):
    """Centreline, cross-section area and arc length along the long axis. Returns s per vertex too."""
    c = v.mean(0); ax = np.linalg.svd(v-c, full_matrices=False)[2][0]; ax *= -np.sign(ax[2]) if ax[2] else 1  # points down
    mids = v[t].mean(1); fn = np.cross(v[t[:,1]]-v[t[:,0]], v[t[:,2]]-v[t[:,0]])/2
    s = (v-c)@ax; e = np.linspace(s.min(), s.max(), n+1); h = e[1]-e[0]; sm = (mids-c)@ax
    # divergence theorem per slab: use radial field perpendicular to the axis
    cen = np.zeros((n,3)); area = np.zeros(n); b = np.clip(((s-e[0])/h).astype(int),0,n-1)
    for k in range(n):
        m = b == k; cen[k] = v[m].mean(0) if m.any() else np.nan
    for a in range(3):
        g = np.isnan(cen[:,a]); cen[g,a] = np.interp(np.flatnonzero(g), np.flatnonzero(~g), cen[~g,a])
    from scipy.ndimage import gaussian_filter1d
    cen = gaussian_filter1d(cen, 1.5, axis=0, mode="nearest")
    fb = np.clip(((sm-e[0])/h).astype(int),0,n-1); r = mids-cen[fb]; r -= (r@ax)[:,None]*ax
    np.add.at(area, fb, np.einsum("ij,ij->i", r, fn)/2/h)
    area = np.maximum(gaussian_filter1d(area,1),0)
    return dict(axis=ax, s=s-e[0], length=e[-1]-e[0], z=(e[:-1]+e[1:])/2-e[0], cen=cen, area=area)


def belly_length(sl, frac=0.10):
    """Length of the part whose cross-section is above `frac` of the maximum."""
    z = sl["z"][sl["area"] > frac*sl["area"].max()]
    return z.max()-z.min()


def voxels(v, t, origin, h, shape):
    """Solid mask by counting surface crossings along z. Works for any closed mesh."""
    p = (v-origin)/h + np.array([1.3e-4, 2.7e-4, 0]); a, b, c = p[t[:,0]], p[t[:,1]], p[t[:,2]]
    lo = np.ceil(np.minimum(np.minimum(a,b),c)[:,:2]).astype(int); hi = np.floor(np.maximum(np.maximum(a,b),c)[:,:2]).astype(int)
    lo = np.maximum(lo,0); hi = np.minimum(hi, np.array(shape[:2])-1)
    cross = np.zeros((shape[0],shape[1],shape[2]+1), np.int16)
    d = (b[:,1]-c[:,1])*(a[:,0]-c[:,0])+(c[:,0]-b[:,0])*(a[:,1]-c[:,1])
    ext = hi-lo+1
    for dx in range(int(max(ext[:,0].max(),0))):
        for dy in range(int(max(ext[:,1].max(),0))):
            m = (dx<ext[:,0])&(dy<ext[:,1])&(d!=0)
            if not m.any(): continue
            x = lo[m,0]+dx; y = lo[m,1]+dy; A,B,C,D = a[m],b[m],c[m],d[m]
            l1 = ((B[:,1]-C[:,1])*(x-C[:,0])+(C[:,0]-B[:,0])*(y-C[:,1]))/D
            l2 = ((C[:,1]-A[:,1])*(x-C[:,0])+(A[:,0]-C[:,0])*(y-C[:,1]))/D
            ok = (l1>=0)&(l2>=0)&(l1+l2<1)
            z = l1*A[:,2]+l2*B[:,2]+(1-l1-l2)*C[:,2]
            k = np.clip(np.ceil(z[ok]).astype(int),0,shape[2])
            np.add.at(cross,(x[ok],y[ok],k),1)
    return (np.cumsum(cross,2)[:,:,:-1] % 2).astype(bool)


def overlaps(meshes, bones, h=0.0015):
    """Total overlapped volume (cm3) and the worst pairs, on one shared grid."""
    allv = np.vstack([v for v,_ in meshes.values()]); o = allv.min(0)-3*h; shape = tuple(np.ceil((allv.max(0)-o)/h).astype(int)+3)
    count = np.zeros(shape, np.uint8); masks = {}
    for n,(v,t) in {**meshes, **bones}.items():
        lo = np.maximum(((v.min(0)-o)/h).astype(int)-1,0); hi = np.minimum(((v.max(0)-o)/h).astype(int)+2, shape)
        if (hi<=lo).any(): continue
        m = voxels(v,t,o+lo*h,h,tuple(hi-lo)); masks[n] = (lo,hi,m)
        sl = tuple(slice(a,b) for a,b in zip(lo,hi)); count[sl] += m
    cm = h**3*1e6; pairs = []
    N = list(masks)
    for i,a in enumerate(N):
        for b in N[i+1:]:
            if a in bones and b in bones: continue
            la,ha,ma = masks[a]; lb,hb,mb = masks[b]; l = np.maximum(la,lb); u = np.minimum(ha,hb)
            if (u<=l).any(): continue
            k = (ma[tuple(slice(p,q) for p,q in zip(l-la,u-la))] & mb[tuple(slice(p,q) for p,q in zip(l-lb,u-lb))]).sum()*cm
            if k > 0.05: pairs.append((round(float(k),2),a,b))
    return round(sum(p[0] for p in pairs),1), sorted(pairs, reverse=True)
