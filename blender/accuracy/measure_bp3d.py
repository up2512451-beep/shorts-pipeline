"""Raw size check of the BodyParts3D meshes: volume by three methods, watertightness, lengths."""
import sys, json, collections
sys.path.insert(0, "/home/user/shorts-pipeline/blender")
import bpy, numpy as np, bp3d, kl_common as kl
from scipy.spatial import ConvexHull
from scipy.spatial.distance import pdist
M = """right gluteus maximus|right gluteus medius|right rectus femoris|right vastus lateralis|right vastus medialis|right vastus intermedius|long head of right biceps femoris|short head of right biceps femoris|right semitendinosus|right semimembranosus|medial head of right gastrocnemius|lateral head of right gastrocnemius|right soleus|right tibialis anterior|clavicular part of right pectoralis major|sternocostal part of right pectoralis major|abdominal part of right pectoralis major|clavicular part of right deltoid|acromial part of right deltoid|spinal part of right deltoid|long head of right biceps brachii|short head of right biceps brachii|long head of right triceps brachii|lateral head of right triceps brachii|medial head of right triceps brachii|right brachialis|right latissimus dorsi|right adductor magnus|right adductor longus|right gracilis|right sartorius|right calcaneal tendon|right femur|right tibia|right humerus|right calcaneus|right patella|right hip bone""".split("|")
kl.reset(); R = {}
for n in M:
    try: o = bp3d.load(n)
    except KeyError as e: print(e); continue
    me = o.data; v = np.empty(len(me.vertices)*3); me.vertices.foreach_get("co", v); v = v.reshape(-1,3)
    me.calc_loop_triangles(); t = np.empty(len(me.loop_triangles)*3, int); me.loop_triangles.foreach_get("vertices", t); t = t.reshape(-1,3)
    c = v.mean(0); w = v-c
    vol = np.einsum("ij,ij->i", w[t[:,0]], np.cross(w[t[:,1]], w[t[:,2]])).sum()/6*1e6
    ec = collections.Counter(tuple(sorted(e)) for f in t for e in ((f[0],f[1]),(f[1],f[2]),(f[2],f[0])))
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    nc,_ = connected_components(coo_matrix((np.ones(len(t)*2),(np.r_[t[:,0],t[:,1]],np.r_[t[:,1],t[:,2]])),shape=(len(v),)*2),False)
    L = pdist(v[ConvexHull(v).vertices]).max()*1000
    R[n] = dict(vol=round(vol,1), maxlen=round(L), open=sum(k==1 for k in ec.values()), nonman=sum(k>2 for k in ec.values()), islands=int(nc), verts=len(v), z=[round(float(v[:,2].min()),3), round(float(v[:,2].max()),3)])
    print(n, R[n])
names=[n for n in bp3d.parts() if "parietal" in n or "phalanx of right big toe" in n or 'frontal bone' in n]
print(names)
for n in ("right parietal bone","frontal bone","right calcaneus"):
    if n in bp3d.parts():
        o=bp3d.load(n); z=[x.co.z for x in o.data.vertices]; print(n,min(z),max(z))
json.dump(R, open("/home/user/anat/out/accuracy/mesh_raw.json","w"), indent=1)
