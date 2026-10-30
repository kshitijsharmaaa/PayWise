"""Create a versioned female candidate scene and rig-pipeline source collection.

Starts from female-professional-manual-work.blend, edits only the loaded copy,
and refuses to replace any existing output. Geometry is adjusted in place;
the remaining sculpting/likeness limitations are documented in the final report.
"""
from pathlib import Path
import bpy, math
from mathutils import Vector

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / "blender_character_work"
SOURCE = WORK / "scenes" / "female-professional-manual-work.blend"
SCENE_OUT = WORK / "scenes" / "female-professional-production-candidate.blend"
ASSET_OUT = WORK / "assets" / "female_source.blend"

for path in (SOURCE, SCENE_OUT, ASSET_OUT):
    if not path.exists() and path == SOURCE:
        raise FileNotFoundError(path)
for path in (SCENE_OUT, ASSET_OUT):
    if path.exists():
        raise FileExistsError(f"Refusing to overwrite {path}")

bpy.ops.wm.open_mainfile(filepath=str(SOURCE))

def bell(x, c, w):
    return math.exp(-((x-c)/w)**2)

def deform(name, fn):
    o = bpy.data.objects.get(name)
    if not o or o.type != "MESH": return 0
    inv = o.matrix_world.inverted()
    for v in o.data.vertices:
        v.co = inv @ fn(o.matrix_world @ v.co)
    o.data.update()
    return len(o.data.vertices)

# Face: sculpt-like nonuniform edits to the existing head and facial meshes.
deform("Head_Sculpt_Base", lambda p: Vector((
    p.x*(1-.065*max(0,min(1,(1.555-p.z)/.105))),
    p.y-(.006*bell(p.z,1.535,.042)*bell(abs(p.x),.071,.056)+.005*bell(p.z,1.466,.025)*bell(abs(p.x),0,.036)+.0025*bell(p.z,1.615,.035)*bell(p.x,0,.09) if p.y<0 else 0),p.z)))
for side,cx in (("L",-.048),("R",.048)):
    for prefix in ("V2_Eye_Socket_","V2_Eye_White_"):
        def eye(p,cx=cx,socket=prefix.endswith("Socket_")):
            oldx=p.x; p.x=cx*.93+(oldx-cx)*1.035; p.y+=.0035
            corner=min(1,abs(oldx-cx)/.034); p.z=1.585+(p.z-1.585)*((.80 if socket else .76)+.2*corner)
            return p
        deform(prefix+side,eye)
    for prefix in ("V2_Iris_","V2_Pupil_","V2_Eye_Glint_"):
        deform(prefix+side,lambda p,cx=cx: Vector((cx*.93+(p.x-cx)*.98,p.y+.003,p.z)))
    for prefix in ("V2_Upper_Eyelid_","V2_Lower_Eyelid_"):
        deform(prefix+side,lambda p,cx=cx: Vector((cx*.93+(p.x-cx)*1.02,p.y+.0025,1.585+(p.z-1.585)*.91)))
    deform("V2_Expressive_Brow_"+side,lambda p,cx=cx: Vector((cx*.94+(p.x-cx)*.98,p.y+.002,p.z+.003)))
for n in ("V2_Smile_Mouth_Cavity","V2_Smile_Teeth","V2_Upper_Lip","V2_Lower_Lip","V2_Smile_Crease_L","V2_Smile_Crease_R"):
    deform(n,lambda p: Vector((p.x*.84,p.y+.002,p.z)))
deform("V2_Nose_Bridge",lambda p: Vector((p.x*1.06,p.y-.0015,p.z)))
deform("V2_Nose_Tip",lambda p: Vector((p.x*1.04,p.y-.002,p.z)))
for n in ("V2_Nostril_Wing_L","V2_Nostril_Wing_R"):
    deform(n,lambda p: Vector((p.x*1.04,p.y-.001,p.z)))

# Hair: lift the existing side-part surface, extend the cap rear edge, and
# reshape existing swept locks into wider, more visibly alternating waves.
deform("V3_Scalp_Cap_Fitted",lambda p: Vector((
    p.x*(1+.045*max(0,(p.y-.01)/.13)*max(0,min(1,(1.66-p.z)/.12))),
    p.y+.003*bell(p.z,1.61,.06)*(1 if p.y>0 else .25),
    p.z+.003*bell(p.z,1.72,.035)-.085*max(0,(p.y-.01)/.13)*max(0,min(1,(1.66-p.z)/.12)))))
fr=bpy.data.objects.get("V3_Swept_Side_Part_Fringeband")
if fr and len(fr.data.vertices)==30:
    for j in range(6):
        vs=fr.data.vertices[j*5:(j+1)*5]; cen=sum((fr.matrix_world@v.co for v in vs),Vector())/5
        for v in vs:
            q=fr.matrix_world@v.co; q.z+=.004+.003*math.sin(j*math.pi/5); q.y-=.002*bell(j,2.5,2)
            v.co=fr.matrix_world.inverted()@q
    fr.data.update()

def lock_group(prefix,kind):
    changed=0
    for o in sorted((x for x in bpy.data.objects if x.name.startswith(prefix)),key=lambda x:x.name):
        if o.type!='MESH' or len(o.data.vertices)!=84: continue
        sign=-1 if "_L_" in o.name else 1
        idx=int(o.name.rsplit("_",1)[-1])-1
        for r in range(7):
            vs=o.data.vertices[r*12:(r+1)*12]; old=sum((o.matrix_world@v.co for v in vs),Vector())/12; c=old.copy()
            if kind=="side":
                wx=(0,-.010,.014,-.015,.016,-.012,.002)[r]; dy=(0,.009,-.012,.014,-.014,.010,0)[r]
                c.x+=sign*wx; c.y+=dy-(.055*max(0,(4-r)/3)); top=1.629; factor=1.15+(idx-2)*.006; sx,sy=1.10,.80
                c.x+=sign*.025*max(0,(r-3)/3)
            else:
                wx=.010*math.sin(r*1.12+idx*.42); dy=.012*math.sin(r*1.15+idx*.58)
                c.x+=wx; c.y+=dy; top=1.57; factor=1.18+(idx-3)*.006; sx,sy=1.18,.78
            c.z=top-(top-old.z)*factor
            for v in vs:
                q=o.matrix_world@v.co; d=q-old
                v.co=o.matrix_world.inverted()@Vector((c.x+d.x*sx,c.y+d.y*sy,c.z+d.z*.94))
        o.data.update(); changed+=1
    return changed
print("FACE_HAIR_MESHES",lock_group("V3_Wavy_Side_Lock_","side"),lock_group("V3_Back_Wave_Lock_","back"))

# Tailor the existing blazer shell and sleeves, taper the trousers, and correct
# the side-projected shoe overlap. All edits are on the new in-memory copy.
shell=bpy.data.objects.get("Blazer_Main_Shell")
if shell:
    zmin=min(v.co.z for v in shell.data.vertices); zmax=max(v.co.z for v in shell.data.vertices)
    for v in shell.data.vertices:
        t=(v.co.z-zmin)/max(zmax-zmin,1e-6)
        # Slightly shaped shoulder, waist and hem instead of a uniform tube.
        scale=.93+.07*bell(t,.78,.22)-.075*bell(t,.42,.2)
        v.co.x*=scale
    shell.data.update()
for name in ("Blazer_Sleeve_L","Blazer_Sleeve_R"):
    o=bpy.data.objects.get(name)
    if o and len(o.data.vertices)%12==0:
        rings=len(o.data.vertices)//12
        for r in range(rings):
            vs=o.data.vertices[r*12:(r+1)*12]; c=sum((v.co for v in vs),Vector())/12
            t=r/max(rings-1,1); scale=.90+.10*t
            for v in vs: v.co.x=c.x+(v.co.x-c.x)*scale; v.co.y=c.y+(v.co.y-c.y)*scale
        o.data.update()
for name in ("Trouser_Leg_L","Trouser_Leg_R"):
    o=bpy.data.objects.get(name)
    if o:
        zmin=min(v.co.z for v in o.data.vertices); zmax=max(v.co.z for v in o.data.vertices)
        for v in o.data.vertices:
            t=(v.co.z-zmin)/max(zmax-zmin,1e-6)
            scale=.86+.14*bell(t,.78,.2)
            v.co.x*=scale
        o.data.update()

# The shoes were separate but overlapped in side projection. Stagger the right
# shoe set forward by 5.5 cm; keep the pair and their component topology.
for name in ("V2_Point_Toe_Pump_R","V2_Pump_Outsole_R","V2_Stiletto_Heel_R"):
    deform(name,lambda p: Vector((p.x,p.y-.055,p.z)))

# Give the bag a less rectangular lower profile and separate paired ring/buckle
# layers slightly in depth, preserving all editable parts.
def bag_shape(p):
    zmin,zmax=1.0,1.24; t=max(0,min(1,(p.z-zmin)/(zmax-zmin)))
    p.x*=.88+.12*t
    p.y*=.94+.06*t
    return p
deform("Handbag_Main_Body",bag_shape)
for name in ("V2_Bag_Buckle_0.31","V2_Bag_Buckle_0.47"):
    deform(name,lambda p: Vector((p.x+(0.007 if "0.31" in name else -.007),p.y+.012,p.z+.003)))

# PayWise clothing colors only; face, skin, hair and metal materials remain separate.
palette={"MAT_Outfit_Blazer_Navy":"#302D29","MAT_Outfit_Blazer_Edge":"#9A5545",
         "MAT_Outfit_Trousers_Navy":"#302D29","MAT_Outfit_Blouse_Ivory":"#FAF8F3"}
for name,color in palette.items():
    m=bpy.data.materials.get(name)
    if not m: continue
    c=tuple(int(color[i:i+2],16)/255 for i in (1,3,5))+(1.0,)
    m.diffuse_color=c
    if m.use_nodes and m.node_tree.nodes.get("Principled BSDF"):
        m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value=c

# Mark handbag components for a hand attachment in the export rig.
for o in bpy.data.objects:
    if o.name.startswith(("Handbag_","Bag_","V2_Bag_")):
        o["IS_RIGID_ACCESSORY"] = o.name not in ("Handbag_Shoulder_Strap",)
        o["ATTACH_BONE"] = "hand.L"

root=bpy.data.collections.get("CHARACTER_Female")
asset=bpy.data.collections.new("CHARACTER_ASSET")
asset["PAYWISE_FORWARD"]="-Y"; asset["PAYWISE_FLOOR_Z"]=0.0
bpy.context.scene.collection.children.link(asset)
names=("CHAR_Female_Skin","CHAR_Female_Face","CHAR_Female_Hair","CHAR_Female_Outfit","CHAR_Female_Shoes","CHAR_Female_Accessories")
for cname in names:
    c=bpy.data.collections.get(cname)
    if c:
        for o in c.objects:
            if o.name not in asset.objects: asset.objects.link(o)

bpy.context.scene["status"]="Female production candidate; locally modeled, still needs artist likeness and joint-weight review."
bpy.ops.wm.save_as_mainfile(filepath=str(SCENE_OUT))
ASSET_OUT.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(ASSET_OUT))
print("SAVED",SCENE_OUT,ASSET_OUT,"asset_meshes",sum(o.type=="MESH" for o in asset.objects))
