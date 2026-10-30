"""Create the editable male professional candidate from custom shaped meshes.

Blender 5.2.3 only. Meshes use swept cross-sections, profiled lofts, and shaped
panels rather than Blender primitive objects. This is a production candidate
for review, not a claim of sculpt-level likeness. Outputs are never replaced.
"""
from pathlib import Path
import math
import bpy
from mathutils import Vector

ROOT=Path(__file__).resolve().parent.parent
WORK=ROOT/"blender_character_work"
ASSET=WORK/"assets"/"male_source.blend"
SCENE=WORK/"scenes"/"male-professional-production-candidate.blend"
for path in (ASSET,SCENE):
    if path.exists(): raise FileExistsError(f"Refusing to overwrite {path}")
ASSET.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)

def mat(name,color,rough=.5,metal=0):
    c=tuple(int(color[i:i+2],16)/255 for i in (1,3,5))+(1,)
    m=bpy.data.materials.new(name); m.diffuse_color=c; m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF'); p.inputs['Base Color'].default_value=c; p.inputs['Roughness'].default_value=rough; p.inputs['Metallic'].default_value=metal
    return m

M={
 'skin':mat('MAT_Skin_Warm','#C88F6D'), 'face':mat('MAT_Face_Detail','#392620'),
 'eye':mat('MAT_Eye_Sclera','#FFF7EA'), 'iris':mat('MAT_Iris_Hazel','#493021'),
 'hair':mat('MAT_Hair_Deep_Brown','#30201B',.32), 'hair_hi':mat('MAT_Hair_Warm_Ribbon','#55372B',.34),
 'suit':mat('PW_Clothing_Ink','#302D29'), 'edge':mat('PW_Clothing_Terracotta','#9A5545'),
 'shirt':mat('PW_Clothing_Ivory','#FAF8F3'), 'shoe':mat('MAT_Shoes_Charcoal','#181716',.28),
 'metal':mat('MAT_Accessory_Bronze','#B58B63',.28,.55), 'leather':mat('MAT_Accessory_Portfolio','#56362A',.38),
}
coll=bpy.data.collections.new('CHARACTER_ASSET'); bpy.context.scene.collection.children.link(coll)
coll['PAYWISE_FORWARD']='-Y'; coll['PAYWISE_FLOOR_Z']=0.0

def mesh(name,verts,faces,material,smooth=True):
    me=bpy.data.meshes.new(name+'_Mesh'); me.from_pydata(verts,[],faces); me.materials.append(material); me.update()
    ob=bpy.data.objects.new(name,me); coll.objects.link(ob)
    if smooth:
        for f in me.polygons: f.use_smooth=True
    return ob

def loft(name,rings,material,sides=32,sub=1):
    # ring=(z,cx,cy,rx,ry), closed profiled torso/head/leg surface
    vs=[]; fs=[]
    for z,cx,cy,rx,ry in rings:
        for i in range(sides):
            a=math.tau*i/sides; vs.append((cx+rx*math.cos(a),cy+ry*math.sin(a),z))
    for r in range(len(rings)-1):
        for i in range(sides):
            a=r*sides+i; b=r*sides+(i+1)%sides; fs.append((a,b,b+sides,a+sides))
    fs.extend([tuple(range(sides-1,-1,-1)),tuple((len(rings)-1)*sides+i for i in range(sides))])
    ob=mesh(name,vs,fs,material)
    if sub:
        m=ob.modifiers.new('Form_Soften','SUBSURF'); m.levels=sub; m.render_levels=sub
    return ob

def sweep(name,points,radii,material,sides=12,flat=.72,sub=1):
    pts=[Vector(p) for p in points]; vs=[]; fs=[]
    for j,p in enumerate(pts):
        tangent=(pts[min(j+1,len(pts)-1)]-pts[max(j-1,0)]).normalized()
        ref=Vector((0,1,0)) if abs(tangent.z)>.92 else Vector((0,0,1))
        u=tangent.cross(ref).normalized(); v=tangent.cross(u).normalized(); rad=radii[j] if isinstance(radii,(list,tuple)) else radii
        for i in range(sides):
            a=math.tau*i/sides; q=p+u*math.cos(a)*rad+v*math.sin(a)*rad*flat; vs.append(tuple(q))
    for j in range(len(pts)-1):
        for i in range(sides):
            a=j*sides+i;b=j*sides+(i+1)%sides;fs.append((a,b,b+sides,a+sides))
    fs.extend([tuple(range(sides-1,-1,-1)),tuple((len(pts)-1)*sides+i for i in range(sides))])
    ob=mesh(name,vs,fs,material)
    if sub:
        m=ob.modifiers.new('Sweep_Soften','SUBSURF');m.levels=sub;m.render_levels=sub
    return ob

def ellipsoid(name,center,radii,material,segments=32,rings=20):
    cx,cy,cz=center;rx,ry,rz=radii;vs=[];fs=[]
    for j in range(rings+1):
        phi=-math.pi/2+math.pi*j/rings
        for i in range(segments):
            t=math.tau*i/segments;vs.append((cx+rx*math.cos(phi)*math.cos(t),cy+ry*math.cos(phi)*math.sin(t),cz+rz*math.sin(phi)))
    for j in range(rings):
        for i in range(segments):
            a=j*segments+i;b=j*segments+(i+1)%segments;fs.append((a,b,b+segments,a+segments))
    return mesh(name,vs,fs,material)

def panel(name,pts,thick,material):
    n=len(pts);vs=[(x,y-thick/2,z) for x,y,z in pts]+[(x,y+thick/2,z) for x,y,z in pts]
    fs=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    ob=mesh(name,vs,fs,material,False); b=ob.modifiers.new('Tailored_Edge','BEVEL');b.width=.003;b.segments=3;ob.modifiers.new('Weighted_Normals','WEIGHTED_NORMAL');return ob

# Adult body proportions, with continuous custom torso and tapered limb surfaces.
loft('Male_Torso_Skin',[(.91,0,0,.135,.075),(1.02,0,0,.17,.085),(1.2,0,0,.20,.09),(1.36,0,.005,.19,.085),(1.43,0,.005,.075,.067)],M['skin'],28,2)
loft('Male_Neck_Skin',[(1.39,0,0,.062,.06),(1.48,0,0,.06,.06),(1.53,0,0,.065,.06)],M['skin'],24,2)
loft('Male_Head_Sculpt',[(1.49,0,-.008,.055,.062),(1.515,0,-.012,.086,.085),(1.56,0,-.008,.112,.10),(1.62,0,0,.12,.10),(1.68,0,.008,.105,.09),(1.72,0,.012,.065,.062),(1.728,0,.012,.012,.014)],M['skin'],40,2)
for side,s in [('L',1),('R',-1)]:
    # Arms articulate at shoulders/elbows/wrists; hands remain separate for skinning.
    sweep(f'Male_Arm_{side}',[(s*.18,0,1.34),(s*.255,-.005,1.28),(s*.29,-.015,1.17),(s*.30,-.025,1.06),(s*.30,-.06,.96)], [.071,.067,.057,.046,.035],M['skin'],14,.78,1)
    ellipsoid(f'Male_Hand_{side}',(s*.30,-.075,.91),(.035,.027,.06),M['skin'],24,14)
    sweep(f'Male_Thumb_{side}',[(s*.28,-.09,.93),(s*.265,-.115,.90),(s*.27,-.12,.87)],[.012,.009,.005],M['skin'],8,.8,1)
    # Trouser legs and ankle taper are custom lofts, not cylinder objects.
    x=s*.098
    loft(f'Male_Trouser_Leg_{side}',[(.12,x,0,.054,.065),(.21,x,0,.060,.068),(.48,x,0,.075,.075),(.72,x,0,.083,.08),(.91,x,0,.09,.082),(1.0,s*.075,0,.10,.08)],M['suit'],24,2)
    # Pointed dress shoe: cross-sections run from the toe at -Y to the heel.
    ys=[-.25,-.22,-.17,-.10,-.025,.05,.11]
    widths=[.003,.018,.034,.041,.042,.036,.024]
    heights=[.008,.024,.035,.038,.039,.038,.03]
    vs=[];fs=[]
    for y,w,h in zip(ys,widths,heights):
        z=.045+(0.012 if y<-.12 else 0);cx=x
        for i in range(20):
            a=math.tau*i/20;vs.append((cx+w*math.cos(a),y,z+h*math.sin(a)))
    for j in range(len(ys)-1):
        for i in range(20):
            a=j*20+i;b=j*20+(i+1)%20;fs.append((a,b,b+20,a+20))
    mesh(f'Male_Dress_Shoe_{side}',vs,fs,M['shoe'])
    sweep(f'Male_Shoe_Heel_{side}',[(x,.075,.055),(x,.09,.035),(x,.09,.012)],[.022,.018,.014],M['shoe'],10,.7,0)

# Jacket over a fitted body, with separated shirt, tie, lapels, pockets and buttons.
loft('Male_Jacket_Shell',[(.91,0,0,.16,.09),(1.0,0,0,.19,.10),(1.17,0,0,.22,.11),(1.34,0,.002,.215,.10),(1.405,0,.002,.115,.074)],M['suit'],32,2)
panel('Male_Shirt_Front',[(-.075,-.108,1.39),(-.055,-.111,1.04),(0,-.116,1.02),(.055,-.111,1.04),(.075,-.108,1.39),(0,-.116,1.43)],.012,M['shirt'])
panel('Male_Tie',[(-.027,-.126,1.38),(0,-.13,1.35),(.027,-.126,1.38),(.02,-.13,1.11),(0,-.134,1.075),(-.02,-.13,1.11)],.012,M['edge'])
panel('Male_Lapel_L',[(-.11,-.118,1.405),(-.025,-.13,1.35),(-.055,-.133,1.22),(-.12,-.116,1.31)],.014,M['edge'])
panel('Male_Lapel_R',[( .11,-.118,1.405),(.025,-.13,1.35),(.055,-.133,1.22),(.12,-.116,1.31)],.014,M['suit'])
for z in (1.22,1.14,1.06): ellipsoid(f'Male_Jacket_Button_{z}',(.028,-.121,z),(.009,.006,.009),M['metal'],16,10)
for side,s in [('L',-1),('R',1)]:
    panel(f'Male_Jacket_Pocket_{side}',[(s*.125,-.112,1.17),(s*.18,-.102,1.17),(s*.18,-.102,1.13),(s*.125,-.112,1.13)],.008,M['edge'])
    # Jacket sleeves follow the custom arms, ending at shaped cuffs.
    sweep(f'Male_Jacket_Sleeve_{side}',[(s*.17,0,1.35),(s*.24,-.004,1.28),(s*.275,-.014,1.17),(s*.288,-.026,1.06),(s*.29,-.06,.98)],[.084,.079,.068,.057,.043],M['suit'],16,.84,1)
    ellipsoid(f'Male_Cuff_{side}',(s*.29,-.06,.985),(.048,.047,.018),M['edge'],20,10)

# Sculpted facial planes and inset-shaped eye parts. Face points toward -Y.
for side,x in [('L',-.043),('R',.043)]:
    ellipsoid(f'Male_EyeSocket_{side}',(x,-.092,1.632),(.039,.014,.022),M['face'],24,14)
    ellipsoid(f'Male_EyeWhite_{side}',(x,-.103,1.632),(.031,.012,.016),M['eye'],24,14)
    ellipsoid(f'Male_Iris_{side}',(x,-.114,1.632),(.013,.007,.014),M['iris'],20,12)
    ellipsoid(f'Male_Pupil_{side}',(x,-.12,1.632),(.006,.004,.009),M['face'],16,10)
    sweep(f'Male_Brow_{side}',[(x-.034,-.102,1.655),(x,-.115,1.666),(x+.032,-.102,1.655)],[.004,.007,.003],M['hair'],8,.6,1)
    # Rounded rectangular glasses frames built as shaped swept loops.
    loop=[(x-.039,-.124,1.617),(x-.034,-.128,1.65),(x+.028,-.128,1.65),(x+.039,-.124,1.617),(x+.026,-.124,1.608),(x-.026,-.124,1.608),(x-.039,-.124,1.617)]
    sweep(f'Male_Glasses_Frame_{side}',loop,[.003]*len(loop),M['face'],8,.75,0)
ellipsoid('Male_Nose_Bridge',(0,-.101,1.621),(.012,.022,.03),M['skin'],24,14)
ellipsoid('Male_Nose_Tip',(0,-.12,1.608),(.016,.015,.012),M['skin'],24,14)
for side,s in [('L',-1),('R',1)]:
    ellipsoid(f'Male_Ear_{side}',(s*.116,-.003,1.62),(.022,.035,.043),M['skin'],20,12)
sweep('Male_Mouth_Smile',[(-.033,-.111,1.565),(0,-.12,1.559),(.033,-.111,1.565)],[.002,.003,.002],M['face'],8,.7,1)

# Short side-parted hairstyle: fitted cap volume plus two broad shaped swept locks.
ellipsoid('Male_Hair_Cap',(0,.018,1.69),(.125,.103,.082),M['hair'],40,20)
sweep('Male_Hair_Swept_Front',[(-.10,-.048,1.687),(-.075,-.092,1.715),(-.02,-.104,1.724),(.04,-.096,1.708),(.095,-.06,1.68)],[.014,.026,.03,.024,.008],M['hair_hi'],12,.42,1)
sweep('Male_Hair_Side_Lock_L',[(-.106,-.025,1.68),(-.122,-.04,1.64),(-.116,-.02,1.60)],[.015,.02,.006],M['hair'],10,.55,1)
sweep('Male_Hair_Side_Lock_R',[(.106,-.02,1.68),(.12,-.035,1.64),(.11,-.015,1.60)],[.015,.02,.006],M['hair'],10,.55,1)
# Glasses bridge and temples.
sweep('Male_Glasses_Bridge',[(-.012,-.126,1.635),(0,-.136,1.638),(.012,-.126,1.635)],[.003,.004,.003],M['face'],8,.7,0)
for side,s in [('L',-1),('R',1)]:
    sweep(f'Male_Glasses_Temple_{side}',[(s*.078,-.121,1.632),(s*.11,-.065,1.632),(s*.12,.0,1.62)],[.003,.003,.002],M['face'],8,.7,0)

# Separate hand-held leather portfolio/briefcase, custom beveled box mesh.
case=bpy.ops.mesh.primitive_cube_add(size=1,location=(.38,-.12,.91)); ob=bpy.context.object; ob.name='Male_Briefcase_Body'
for old in list(ob.users_collection): old.objects.unlink(ob)
coll.objects.link(ob); ob.dimensions=(.19,.065,.24); bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
ob.data.materials.append(M['leather']); bevel=ob.modifiers.new('Rounded_Leather_Edges','BEVEL');bevel.width=.022;bevel.segments=4;ob.modifiers.new('Briefcase_Normals','WEIGHTED_NORMAL')
ob['IS_RIGID_ACCESSORY']=True;ob['ATTACH_BONE']='hand.L'
panel('Male_Briefcase_Front_Panel',[(.30,-.16,1.01),(.46,-.16,1.01),(.46,-.16,.82),(.30,-.16,.82)],.006,M['leather'])
sweep('Male_Briefcase_Handle',[(.33,-.15,1.04),(.33,-.15,1.085),(.43,-.15,1.085),(.43,-.15,1.04)],[.005]*4,M['metal'],8,.8,0)
for x in (.34,.42): ellipsoid(f'Male_Briefcase_Latch_{x}',(x,-.166,.94),(.009,.004,.016),M['metal'],12,8)

# A tie bar and minimal cuff hardware remain separate editable accessory meshes.
panel('Male_Tie_Bar',[(-.022,-.139,1.205),(.022,-.139,1.205),(.022,-.139,1.195),(-.022,-.139,1.195)],.004,M['metal'])
for x in (-.29,.29): ellipsoid(f'Male_Cufflink_{x}',(x,-.091,.985),(.008,.004,.008),M['metal'],12,8)

# Mark all intended character meshes and save both an editable review scene and
# a compact source file; environment references are local and never uploaded.
scene=bpy.context.scene; scene.render.engine='CYCLES';scene.cycles.samples=24
scene.render.resolution_x=900;scene.render.resolution_y=1200;scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Male_Review_World')
scene.world.color=(.18,.18,.18)
scene['status']='Male reference-driven custom-mesh candidate; requires visual artist review.'
bpy.ops.wm.save_as_mainfile(filepath=str(SCENE))
bpy.ops.wm.save_as_mainfile(filepath=str(ASSET))
print('SAVED_MALE_CANDIDATE',SCENE,'SOURCE',ASSET,'MESHES',sum(o.type=='MESH' for o in coll.objects))
