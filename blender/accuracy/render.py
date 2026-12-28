"""Stills. python render.py correction|fibres|lifter|sprinter [final]   -> <OUT>/<name>.png (1080x1920 when final)
Every side-by-side uses one orthographic camera, so both bodies are at the same true scale."""
import anat as A, sys, json
import numpy as np, bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
from PIL import Image, ImageDraw, ImageFont
import kl_common as kl
sys.path.insert(0, A.HERE.rsplit("/",1)[0]+"/gross")
import materials as MT
MODE = sys.argv[1]; FINAL = "final" in sys.argv; K = 2 if FINAL else 1
T = json.load(open(f"{A.HERE}/muscle_table.json")); REP = lambda s: json.load(open(f"{A.OUT}/leg_{s}_report.json"))["muscles"]
sc = kl.reset(); kl.setup_render(sc, 540*K, 960*K, samples=64 if FINAL else 14, threads=2)
FLAT = {"gluteus maximus","gluteus medius"}
BIP = {"rectus femoris","semimembranosus","tibialis anterior"}

def mesh(name, v, t, mat, off=(0,0,0), attrs=None):
    me = bpy.data.meshes.new(name); me.from_pydata((v+np.array(off)).tolist(), [], t.tolist())
    for k,(typ,val) in (attrs or {}).items():
        a = me.attributes.new(k, typ, "POINT"); a.data.foreach_set("vector" if typ=="FLOAT_VECTOR" else "value", np.asarray(val,np.float32).ravel())
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); me.materials.append(mat); me.shade_smooth(); return ob

def grain(name, v, t, rest):
    """Texture coordinates: streaks along the muscle, tilted by the published mean pennation angle (cosmetic, not the solved field)."""
    sl = A.slices(rest,t); s = np.clip(sl["s"],sl["z"][0],sl["z"][-1]); d = rest-np.stack([np.interp(s,sl["z"],sl["cen"][:,k]) for k in range(3)],1)
    ax = sl["axis"]; e1 = np.cross(ax,[0,1.0,0]); e1 /= np.linalg.norm(e1); e2 = np.cross(ax,e1); p = T["muscles"].get(name,{}).get("pennation_deg",[])
    ang = np.radians(next((x["value"] for x in p if x["source"]=="ward2009"),4) if name not in FLAT else 0)
    c = d@e1; c = np.abs(c) if name in BIP else c; ar = np.interp(s,sl["z"],sl["area"])/sl["area"].max()
    end = np.minimum(sl["s"],sl["length"]-sl["s"])/sl["length"]
    ten = 1-A.smoothstep(ar,0.05,0.22) if name not in FLAT else 0.8*(1-A.smoothstep(end,0.0,0.05))
    return dict(fco=("FLOAT_VECTOR", np.c_[c*np.cos(ang)-s*np.sin(ang), d@e2, np.zeros(len(v))]), along=("FLOAT", s*np.cos(ang)+c*np.sin(ang)), tendon=("FLOAT", np.clip(ten,0,1)))

BONES = {}
def body(state, off, tone=None, only=None, skip=()):
    """One leg. state: rest (raw atlas) or new (state file). tone(table_name) -> material."""
    f, key = (("corrected","rest") if state=="original" else (state,"new")); z = np.load(f"{A.OUT}/leg_{f}.npz"); obs = {}
    for n in [k[4:] for k in z.files if k.startswith("new|")]:
        tn = A.LEG.get(n,("neighbour",))[0]
        if n in skip or (only and not only(n)): continue
        v,t = z[f"{key}|{n}"], z[f"tri|{n}"]; obs[n] = mesh(n,v,t,tone(tn),off,grain(tn,v,t,z[f"rest|{n}"]))
    if not BONES:
        import bp3d
        for b in [*A.LEG_BONES,"right talus","right calcaneus","right calcaneal tendon"]:
            if b in bp3d.parts(): BONES[b] = A.load(b, 20000)
        BONES["mat"] = MT.bone(); BONES["ten"] = kl.principled("tendon", MT.TENDON, 0.35)
    for b,q in BONES.items():
        if isinstance(q,tuple): mesh(b,*q,BONES["ten"] if "tendon" in b else BONES["mat"],off)
    return obs

def ortho(centre, height, direction):
    cam = kl.add_camera(sc, Vector(centre)+Vector(direction)*3, centre); cam.data.type = "ORTHO"; cam.data.ortho_scale = height; return cam   # height of the frame in metres
def lights(c, d, r):
    c = Vector(c); d = Vector(d).normalized(); s = d.cross(Vector((0,0,1)))
    kl.add_area(sc, c+d*2.2*r-s*1.8*r+Vector((0,0,1.6*r)), c, 1.6*r, 95*r*r); kl.add_area(sc, c+d*2*r+s*2.4*r-Vector((0,0,.3*r)), c, 2*r, 26*r*r)
    kl.add_area(sc, c-d*1.8*r+s*1.6*r+Vector((0,0,1.2*r)), c, 1.2*r, 120*r*r, "ice"); kl.add_area(sc, c-d*1.8*r-s*1.6*r+Vector((0,0,.8*r)), c, 1.2*r, 60*r*r)
def shoot(path):
    sc.render.filepath = path; bpy.ops.render.render(write_still=True); bpy.context.view_layer.update()
    return Image.open(path).convert("RGB")
def px(p):
    q = world_to_camera_view(sc, sc.camera, Vector(p)); return (q.x*540*K, (1-q.y)*960*K)
F = lambda sz,w="Bold": ImageFont.truetype(f"/usr/share/fonts/opentype/inter/Inter-{w}.otf", int(sz*K))
def text(d, xy, s, size, col="white", w="Bold", anchor="mm"): d.text((xy[0],xy[1]), s, font=F(size,w), fill=kl.PALETTE.get(col,col), anchor=anchor)
def tag(d, at, to, head, sub, col, anchor):
    """Leader line from the muscle to a two-line label."""
    wd = max(d.textlength(head,font=F(12,"SemiBold")),d.textlength(sub,font=F(13,"Bold")))+11*K; e = (to[0]+(wd if anchor=="l" else -wd),to[1])
    d.line([at,e], fill=kl.PALETTE["slate"], width=max(1,int(1.2*K))); r = 3*K; d.ellipse([at[0]-r,at[1]-r,at[0]+r,at[1]+r], fill=kl.PALETTE[col])
    dx = (5 if anchor=="l" else -5)*K; text(d,(to[0]+dx,to[1]-7*K),head,12,"white","SemiBold",anchor+"m"); text(d,(to[0]+dx,to[1]+8*K),sub,13,col,"Bold",anchor+"m")
def mid(ob, side):
    """A visible point near the middle of a muscle belly, on the camera side."""
    v,_ = A.arrays(ob); d = np.array(side); c = v.mean(0); near = v[np.linalg.norm((v-c)-np.outer((v-c)@d,d),axis=1)<0.02]; return (near if len(near) else v)[np.argmax((near if len(near) else v)@d)]

def tones():
    natural = MT.muscle("natural"); dimm = MT.muscle("near",dim=0.55)
    big = MT.muscle("too big",base=("#5A2D03","#D98308","#FBBF4D"),emission="amber",strength=0.06); small = MT.muscle("too small",base=("#06405F","#1C93CC","#7CCDF5"),emission="ice",strength=0.05)
    return natural,dimm,big,small

if MODE == "correction":
    r = REP("corrected"); err = {}
    for q in r.values(): err[q["table"]] = q["err_before_pct"]
    nat,dimm,big,small = tones(); X = 0.135; d = (0.0,1.0,0.0)                             # from behind; +x is on the left of the picture
    body("original",( X,0,0),lambda t: dimm if t=="neighbour" else big if err[t]>10 else small if err[t]<-10 else nat)
    new = body("corrected",(-X,0,0),lambda t: dimm if t=="neighbour" else nat)
    cx = np.vstack([A.arrays(o)[0] for o in new.values()])[:,0]; cx = (cx.min()+cx.max())/2+X
    c = (cx,0,0.505); ortho(c,1.27,d); lights(c,d,0.62); im = shoot(f"{A.OUT}/correction.png"); D = ImageDraw.Draw(im); W,H = im.size
    text(D,(W/2,46*K),"The free model's muscles were the wrong size",19); text(D,(W/2,72*K),"Same leg, same scale, seen from behind",12.5,"slate","Medium")
    text(D,(W*0.27,103*K),"ORIGINAL",14,"slate"); text(D,(W*0.73,103*K),"CORRECTED",14,"white")
    Z = np.load(f"{A.OUT}/leg_corrected.npz")
    def lab(n,key,off,head,sub,col,xt,dy,anchor):
        v = Z[f"{key}|{n}"]+np.array([off,0,0]); c0 = v.mean(0); m = v[np.abs(v[:,2]-c0[2])<0.02]; at = px(m[np.argmax(m[:,1])]); tag(D,at,(xt*W,at[1]+dy*K),head,sub,col,anchor)
    for n,h,dy in (("right gluteus maximus","Glute max",62),("long head of right biceps femoris","Biceps femoris",-6),("right semimembranosus","Semimembranosus",38),("medial head of right gastrocnemius","Inner calf",0)):
        e = err[A.LEG[n][0]]; lab(n,"rest",X,h,f"{abs(e):.0f}% too {'big' if e>0 else 'small'}","amber" if e>0 else "ice",0.03 if False else 0.045,dy,"l")
        q = r[n]; lab(n,"new",-X,h,f"{q['before']:.0f} to {q['after']:.0f} cm³","white",0.955,dy,"r")
    text(D,(W/2,H-52*K),"Amber: too big.  Blue: too small.  Grey: not checked.",12.5,"slate","Medium")
    text(D,(W/2,H-32*K),"Targets: MRI shares, Handsfield 2014 via Rajagopal 2016",10.5,"slate","Regular"); im.save(f"{A.OUT}/correction.png")

elif MODE in ("lifter","sprinter"):
    nat,dimm,big,small = tones(); hot = MT.muscle("grown",base=("#4A1604","#C2410C","#F59E0B")); G = T["growth"][MODE]
    front = MODE=="lifter"; d = (0.35,-0.94,0) if front else (0,1.0,0); d = tuple(np.array(d)/np.linalg.norm(d))
    sx = -1 if front else 1; X = 0.125; side = np.cross(d,[0,0,1.0])                      # screen left is -side
    drop = ("calf",) ; calf = {"medial head of right gastrocnemius","lateral head of right gastrocnemius","right soleus","right tibialis anterior",*A.LEG_NEAR[13:20]}
    L = body("corrected",tuple(-(-side)*-X if False else np.array(side)*X),lambda t: nat if t in G else dimm)
    R_ = body(MODE,tuple(-np.array(side)*X),lambda t: hot if t in G else dimm)
    pts = np.vstack([A.arrays(o)[0] for o in [*L.values(),*R_.values()]]); u = pts@side; c = np.array(side)*(u.min()+u.max())/2; c[2] = 0.505
    ortho(c,1.27,d); lights(c,d,0.62); im = shoot(f"{A.OUT}/trained_{MODE}.png"); D = ImageDraw.Draw(im); W,H = im.size
    xl = np.mean([px(p)[0] for p in A.arrays(next(iter(L.values())))[0][::200]]); first,second = ("UNTRAINED", "4 YEARS OF LIFTING" if front else "ELITE SPEED ATHLETE"); flip = xl>W/2
    text(D,(W/2,46*K),"What years of heavy leg training add" if front else "What elite sprinters and jumpers build",20); text(D,(W/2,72*K),"Same skeleton, same scale",12.5,"slate","Medium")
    text(D,(W*(0.73 if flip else 0.27),103*K),first,14,"slate"); text(D,(W*(0.27 if flip else 0.73),103*K),second,14,"amber")
    names = {"rectus femoris":"Rectus femoris","vastus lateralis":"Vastus lateralis","vastus medialis":"Vastus medialis"} if front else {"gluteus maximus":"Glute max","semitendinosus":"Semitendinosus","biceps femoris long head":"Biceps femoris"}
    place = {"rectus femoris":-60,"vastus lateralis":-18,"vastus medialis":45,"gluteus maximus":0,"semitendinosus":0,"biceps femoris long head":52}
    for n,o in R_.items():
        t = A.LEG.get(n,("",))[0]
        if t in names:
            v,_ = A.arrays(o); c0 = v.mean(0); m = v[np.abs(v[:,2]-c0[2]-0.02)<0.02]; at = px(m[np.argmax(m@np.array(d))]); right = not flip
            tag(D,at,(W*(0.955 if right else 0.045),at[1]+place[t]*K),names[t],f"+{100*(G[t]-1):.0f}%","amber","r" if right else "l")
    foot = ("16 lifters vs 52 untrained men, MRI: Maden-Wilkinson 2020",) if front else ("Hamstrings: elite vs active adults, PMC12552802","Glute: long jumpers vs untrained men, PMC6863557 (cross-section)")
    for i,s in enumerate(foot): text(D,(W/2,H-(48-18*i)*K),s,11,"slate","Regular")
    im.save(f"{A.OUT}/trained_{MODE}.png")

elif MODE == "fibres":
    J = json.load(open(f"{A.OUT}/fibres.json")); ghost = MT.ghost_material("bone",0.35,2.2)
    amber = kl.principled("pennate","#F59E0B",0.4,Emission_Color=kl.rgba("amber"),Emission_Strength=0.25); ice = kl.principled("parallel","#38BDF8",0.4,Emission_Color=kl.rgba("ice"),Emission_Strength=0.25)
    a_dim = kl.principled("pd","#8A4B08",0.6); i_dim = kl.principled("id","#0B4F78",0.6); sheet = kl.principled("sheet",MT.TENDON,0.35,Alpha=0.55)
    def curves(name, P, mat, r):
        cu = bpy.data.curves.new(name,"CURVE"); cu.dimensions = "3D"; cu.bevel_depth = r; cu.bevel_resolution = 2
        for p in P:
            s = cu.splines.new("POLY"); s.points.add(len(p)-1); s.points.foreach_set("co",np.c_[p,np.ones(len(p))].ravel())
        o = bpy.data.objects.new(name,cu); cu.materials.append(mat); sc.collection.objects.link(o); return o
    where = {"sartorius":-0.125,"vastus_lateralis":0.0,"gastrocnemius_medial":0.125}; CZ = 0.03
    for key,x in where.items():
        z = np.load(f"{A.OUT}/fibres_{key}.npz"); f,v,t = z["fibres"],z["v"],z["t"]; sl = A.slices(v,t); a = sl["axis"]; c = v.mean(0)
        thick = np.array([0,1.0,0]) if key=="gastrocnemius_medial" else np.array([1.0,0,0]); e1 = thick-a*(thick@a); e1 /= np.linalg.norm(e1)      # thickness goes across the picture
        Rm = np.stack([e1,np.cross(-a,e1),-a]); go = lambda p: (p-c)@Rm.T+np.array([x,0,CZ]); V,P = go(v),go(f)
        pen = key!="sartorius"; dep = P[:,:,1].mean(1); cl = (sl["cen"]-c)@Rm.T; o_ = np.argsort(cl[:,2]); loc = np.interp(P[:,20,2],cl[o_,2],cl[o_,1]); sel = np.abs(dep-loc)<(0.006 if pen else 1); g = mesh(key,V,t,ghost); g.visible_shadow = False
        if pen:                                                   # pale beads mark where each fibre meets its tendon sheet
            for e in (0,-1):
                q = P[sel][::2][:,e]; curves(key+"end",np.stack([q-[0,0,.0011],q+[0,0,.0011]],1),sheet,0.0011)
        curves(key,P[sel][:: (2 if pen else 6)],amber if pen else ice,0.0006)
        if pen: pass
        J[key]["x"] = x
    d = (0,-1.0,0); c = (0,0,0); ortho(c,0.80,d); lights(c,d,0.34); im = shoot(f"{A.OUT}/fibres.png"); D = ImageDraw.Draw(im); W,H = im.size
    text(D,(W/2,46*K),"Muscle fibres are not all the same length",20); text(D,(W/2,72*K),"Three muscles, same scale. Slice through the two on the right.",12,"slate","Medium")
    for key,(nm,k2,col) in {"sartorius":("Sartorius","long, parallel","ice"),"vastus_lateralis":("Outer quad","angled","amber"),"gastrocnemius_medial":("Inner calf","short, angled","amber")}.items():
        X_ = px((where[key],0,0))[0]; text(D,(X_,H-168*K),nm,15); text(D,(X_,H-148*K),k2,12,"slate","Medium"); text(D,(X_,H-120*K),f"{J[key]['tuned']['length_mm'][0]/10:.0f} cm",22,col)
    text(D,(W/2,H-60*K),"Fibre paths: heat-flow model (Choi & Blemker 2013),",11,"slate","Regular"); text(D,(W/2,H-44*K),"length matched to Ward 2009 for the two angled muscles",11,"slate","Regular"); im.save(f"{A.OUT}/fibres.png")
