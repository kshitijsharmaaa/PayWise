"""Refine the female face and hair from the manual-work scene.

Blender 5.2.3, standard bpy only. It edits existing meshes in place, preserves
their collections/materials, writes a new review scene and four new previews,
and refuses to overwrite any output. This is a procedural shape pass for
artist review, not a replacement for sculpting or a likeness claim.
"""
from pathlib import Path
import math
import sys
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / "blender_character_work"
SOURCE = WORK / "scenes" / "female-professional-manual-work.blend"
OUTPUT = WORK / "scenes" / "female-professional-manual-work-v2.blend"
PREVIEW = WORK / "previews"
VIEWS = {"front": "CAM_Front", "side": "CAM_Side", "back": "CAM_Back", "three-quarter": "CAM_Studio_ThreeQuarter"}

def inspect():
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
    for name in ["Head_Sculpt_Base", "V2_Eye_Socket_L", "V2_Eye_White_L", "V2_Iris_L", "V2_Upper_Eyelid_L", "V2_Expressive_Brow_L", "V2_Nose_Bridge", "V2_Nose_Tip", "V2_Upper_Lip", "V2_Lower_Lip", "V2_Smile_Mouth_Cavity", "V3_Scalp_Cap_Fitted", "V3_Swept_Side_Part_Fringeband", "V3_Front_Lock_Part_Edge", "V3_Wavy_Side_Lock_L_1", "V3_Back_Wave_Lock_1"]:
        o = bpy.data.objects.get(name)
        if not o or o.type != "MESH":
            print("MISSING", name)
            continue
        pts = [o.matrix_world @ v.co for v in o.data.vertices]
        lo = tuple(round(min(p[i] for p in pts), 4) for i in range(3))
        hi = tuple(round(max(p[i] for p in pts), 4) for i in range(3))
        print("OBJECT", name, "verts", len(pts), "bounds", lo, hi, "modifiers", [(m.name, m.type) for m in o.modifiers])
    raise SystemExit(0)

if "--inspect" in sys.argv:
    inspect()

if not SOURCE.is_file():
    raise FileNotFoundError(SOURCE)
if OUTPUT.exists():
    raise FileExistsError(f"Refusing to overwrite {OUTPUT}")
bpy.ops.wm.open_mainfile(filepath=str(SOURCE))

def bell(x, center, width):
    return math.exp(-((x-center)/width)**2)

def transform_object(name, fn):
    obj = bpy.data.objects.get(name)
    if not obj or obj.type != "MESH":
        return 0
    for vertex in obj.data.vertices:
        p = obj.matrix_world @ vertex.co
        q = fn(p.copy())
        vertex.co = obj.matrix_world.inverted() @ q
    obj.data.update()
    return len(obj.data.vertices)

def shape_head(p):
    """Refine the existing head surface with cheek, jaw and chin transitions."""
    x, y, z = p
    front = 1.0 if y < 0 else 0.0
    cheek = bell(z, 1.535, .042) * bell(abs(x), .071, .056)
    jaw = max(0.0, min(1.0, (1.555-z)/.105))
    chin = bell(z, 1.466, .025) * bell(abs(x), .0, .036)
    p.x *= 1.0 - .065 * jaw
    # Gently bring cheek planes forward, round the chin, and add a little
    # forehead plane under the swept fringe instead of adding facial blobs.
    p.y -= front * (.006 * cheek + .005 * chin + .0025 * bell(z, 1.615, .035) * bell(x, 0, .09))
    return p

transform_object("Head_Sculpt_Base", shape_head)

# Give existing spherical eye forms a more horizontal, tapered aperture and
# seat them slightly into the head. Existing lids and brows follow the same
# tighter spacing, retaining the original face collection and materials.
for side, cx in (("L", -.048), ("R", .048)):
    for prefix in ("V2_Eye_Socket_", "V2_Eye_White_"):
        name = prefix + side
        def shape_eye(p, cx=cx, socket=prefix.endswith("Socket_")):
            old_x = p.x
            p.x = cx*.93 + (old_x-cx)*1.035
            p.y += .0035
            vertical = .80 if socket else .76
            corner = min(1.0, abs(old_x-cx)/.034)
            p.z = 1.585 + (p.z-1.585)*(vertical + .20*corner)
            return p
        transform_object(name, shape_eye)
    for prefix in ("V2_Iris_", "V2_Pupil_", "V2_Eye_Glint_"):
        name = prefix + side
        def shape_eye_detail(p, cx=cx):
            p.x = cx*.93 + (p.x-cx)*.98
            p.y += .003
            return p
        transform_object(name, shape_eye_detail)
    for prefix in ("V2_Upper_Eyelid_", "V2_Lower_Eyelid_"):
        name = prefix + side
        def shape_lid(p, cx=cx):
            p.x = cx*.93 + (p.x-cx)*1.02
            p.y += .0025
            p.z = 1.585 + (p.z-1.585)*.91
            return p
        transform_object(name, shape_lid)
    name = "V2_Expressive_Brow_" + side
    def shape_brow(p, cx=cx):
        p.x = cx*.94 + (p.x-cx)*.98
        p.y += .002
        p.z += .003
        return p
    transform_object(name, shape_brow)

# Narrow the grin and sit it closer to the face so the mouth reads as one
# expression with the smaller, more almond-shaped eyes.
for name in ("V2_Smile_Mouth_Cavity", "V2_Smile_Teeth", "V2_Upper_Lip", "V2_Lower_Lip", "V2_Smile_Crease_L", "V2_Smile_Crease_R"):
    def shape_mouth(p):
        p.x *= .84
        p.y += .002
        return p
    transform_object(name, shape_mouth)

# Make the existing nose bridge flow into the tip, preserving its side profile.
transform_object("V2_Nose_Bridge", lambda p: Vector((p.x*1.06, p.y-.0015, p.z)))
transform_object("V2_Nose_Tip", lambda p: Vector((p.x*1.04, p.y-.002, p.z)))
for name in ("V2_Nostril_Wing_L", "V2_Nostril_Wing_R"):
    transform_object(name, lambda p: Vector((p.x*1.04, p.y-.001, p.z)))

# Refine the cap silhouette and raise the fringe slightly to expose more
# forehead. No hair objects are added or removed.
def shape_cap(p):
    # A tiny crown lift and a subtler rear volume make the cap less spherical.
    p.z += .003 * bell(p.z, 1.72, .035)
    p.y += .003 * bell(p.z, 1.61, .06) * (1.0 if p.y > 0 else .25)
    return p
transform_object("V3_Scalp_Cap_Fitted", shape_cap)

fringe = bpy.data.objects.get("V3_Swept_Side_Part_Fringeband")
if fringe and fringe.type == "MESH" and len(fringe.data.vertices) == 30:
    # Six path sections, five across each section. Lift the sweep and articulate
    # a subtle bend through the side part instead of making it a flat bar.
    for j in range(6):
        group = fringe.data.vertices[j*5:(j+1)*5]
        center = sum((fringe.matrix_world @ v.co for v in group), Vector()) / 5
        for v in group:
            p = fringe.matrix_world @ v.co
            p.z += .004 + .003 * math.sin(j*math.pi/5)
            p.y -= .002 * bell(j, 2.5, 2.0)
            v.co = fringe.matrix_world.inverted() @ p
    fringe.data.update()

def reshape_locks(prefix, kind):
    count = 0
    for obj in sorted((o for o in bpy.data.objects if o.name.startswith(prefix)), key=lambda o:o.name):
        if obj.type != "MESH" or len(obj.data.vertices) != 84:
            continue
        side_sign = -1 if "_L_" in obj.name else 1
        try:
            number = int(obj.name.rsplit("_", 1)[-1])
        except ValueError:
            number = 1
        idx = number - 1
        for ring in range(7):
            verts = obj.data.vertices[ring*12:(ring+1)*12]
            old_center = sum((obj.matrix_world @ v.co for v in verts), Vector()) / 12
            center = old_center.copy()
            if kind == "side":
                wave = (0, -.010, .014, -.015, .016, -.012, .002)[ring]
                depth = (0, .009, -.012, .014, -.014, .010, 0)[ring]
                center.x += side_sign * wave
                center.y += depth
                top = 1.629
                length_factor = 1.0 + .145 + (idx-2)*.006
                center.z = top - (top-center.z)*length_factor
                wide_x, wide_y = 1.10, .80
            else:
                wave = .010 * math.sin(ring*1.12 + idx*.42)
                depth = .012 * math.sin(ring*1.15 + idx*.58)
                center.x += wave
                center.y += depth
                top = 1.57
                length_factor = 1.18 + (idx-3)*.006
                center.z = top - (top-center.z)*length_factor
                wide_x, wide_y = 1.18, .78
            for v in verts:
                p = obj.matrix_world @ v.co
                delta = p - old_center
                shaped = Vector((center.x + delta.x*wide_x,
                                 center.y + delta.y*wide_y,
                                 center.z + delta.z*.94))
                v.co = obj.matrix_world.inverted() @ shaped
        obj.data.update()
        count += 1
    return count

side_locks = reshape_locks("V3_Wavy_Side_Lock_", "side")
back_locks = reshape_locks("V3_Back_Wave_Lock_", "back")
print("SHAPED_EXISTING_MESHES", "head=1", "side_locks=", side_locks, "back_locks=", back_locks)

# Render a consistent set of named camera views and save a separate scene.
scene = bpy.context.scene
scene.render.image_settings.file_format = "PNG"
scene.render.resolution_percentage = 100
for label, camera_name in VIEWS.items():
    camera = bpy.data.objects.get(camera_name)
    if camera is None:
        raise RuntimeError(f"Missing review camera {camera_name}")
    scene.camera = camera
    target = PREVIEW / f"female-manual-v2-{label}.png"
    if target.exists():
        print("KEEP_EXISTING_PREVIEW", target)
        continue
    scene.render.filepath = str(target)
    print("RENDER_VIEW", label, target)
    bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT))
print("SAVED_SCENE", OUTPUT)
print("SAVED_PREVIEWS", *(PREVIEW / f"female-manual-v2-{v}.png" for v in VIEWS))
