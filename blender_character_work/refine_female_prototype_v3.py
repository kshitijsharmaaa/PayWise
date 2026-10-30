"""Reference-led female character refinement, v2 scene to v3 review scene.

Blender 5.2.3, bpy/mathutils only. Reuses the editable v2 scene, its reference
guides, materials, and collections. Writes a new v3 .blend plus four v3 renders;
does not modify v1/v2, rig, animate, or export. Main geometry edits are focused
on facial integration, scalp/fringe shape, jacket tailoring, and shoe spacing.
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / "blender_character_work"
SOURCE = WORK / "scenes" / "female-professional-review-v2.blend"
DEST = WORK / "scenes" / "female-professional-review-v3.blend"
PREVIEW_DIR = WORK / "previews"
VIEWS = {
    "three-quarter": PREVIEW_DIR / "female-v3-three-quarter.png",
    "front": PREVIEW_DIR / "female-v3-front.png",
    "side": PREVIEW_DIR / "female-v3-side.png",
    "back": PREVIEW_DIR / "female-v3-back.png",
}


def group(name):
    return bpy.data.collections[name]


def mat(name):
    return bpy.data.materials[name]


def remove_named(names):
    for name in names:
        obj = bpy.data.objects.get(name)
        if obj:
            bpy.data.objects.remove(obj, do_unlink=True)


def mesh_object(name, verts, faces, material_name, collection, smooth=True):
    mesh = bpy.data.meshes.new(name + "_Mesh_v3")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(mat(material_name))
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True
    return obj


def swept_lock(name, points, radii, material_name, collection, flatten=.62, sides=12):
    """Create one tapered, S-curved volumetric hair lock from a hand-shaped path."""
    pts = [Vector(p) for p in points]
    verts, faces = [], []
    for j, p in enumerate(pts):
        tangent = (pts[min(j+1, len(pts)-1)] - pts[max(j-1, 0)]).normalized()
        ref = Vector((0, 1, 0)) if abs(tangent.z) > .9 else Vector((0, 0, 1))
        u = tangent.cross(ref).normalized()
        v = tangent.cross(u).normalized()
        r = radii[j]
        for i in range(sides):
            a = math.tau*i/sides
            q = p + u*math.cos(a)*r + v*math.sin(a)*r*flatten
            verts.append(tuple(q))
    for j in range(len(pts)-1):
        for i in range(sides):
            a, b = j*sides+i, j*sides+(i+1)%sides
            faces.append((a, b, b+sides, a+sides))
    faces.extend([tuple(range(sides-1, -1, -1)),
                  tuple((len(pts)-1)*sides+i for i in range(sides))])
    obj = mesh_object(name, verts, faces, material_name, collection)
    sub = obj.modifiers.new("Lock_Refine", "SUBSURF")
    sub.levels, sub.render_levels = 1, 1
    return obj


def hair_ribbon(name, centerline, widths, material_name, collection):
    """Make a broad, shaped surface lock with a little thickness, not a tube fringe."""
    centers = [Vector(p) for p in centerline]
    verts, faces = [], []
    across = 5
    for j, center in enumerate(centers):
        tangent = (centers[min(j+1, len(centers)-1)] - centers[max(j-1, 0)]).normalized()
        across_vec = tangent.cross(Vector((0, 1, 0))).normalized()
        if across_vec.z < 0:
            across_vec.negate()
        for k in range(across):
            u = -1 + 2*k/(across-1)
            p = center + across_vec * widths[j] * u
            p.y -= .004 * (1-u*u)
            verts.append(tuple(p))
    for j in range(len(centers)-1):
        for k in range(across-1):
            a = j*across+k
            faces.append((a, a+1, a+1+across, a+across))
    obj = mesh_object(name, verts, faces, material_name, collection)
    solid = obj.modifiers.new("Fringe_Thickness", "SOLIDIFY")
    solid.thickness = .008
    sub = obj.modifiers.new("Fringe_Smooth", "SUBSURF")
    sub.levels, sub.render_levels = 2, 2
    return obj


def build_crown_cap():
    """Build a closed, fitted scalp volume so the head cannot show through the crown."""
    hair = group("CHAR_Female_Hair")
    remove_named(["V2_Hair_Scalp_Cap"])
    verts, faces = [], []
    around, rings = 48, 18
    cx, cy, cz = 0, .022, 1.635
    sx, sy, sz = .142, .118, .104
    bottom_index = 0
    verts.append((cx, cy, cz-sz))
    for j in range(rings):
        phi = -math.pi/2 + math.pi*(j+1)/(rings+1)
        for i in range(around):
            theta = math.tau*i/around
            x = cx + sx*math.cos(phi)*math.cos(theta)
            y = cy + sy*math.cos(phi)*math.sin(theta)
            z = cz + sz*math.sin(phi)
            verts.append((x, y, z))
    top_index = len(verts)
    verts.append((cx, cy, cz+sz))
    # Bottom fan, quad bands, and top fan form a closed manifold scalp volume.
    for i in range(around):
        faces.append((bottom_index, 1+(i+1)%around, 1+i))
    for j in range(rings-1):
        for i in range(around):
            a, b = 1+j*around+i, 1+j*around+(i+1)%around
            faces.append((a, b, b+around, a+around))
    for i in range(around):
        a, b = 1+(rings-1)*around+i, 1+(rings-1)*around+(i+1)%around
        faces.append((a, b, top_index))
    cap = mesh_object("V3_Scalp_Cap_Fitted", verts, faces,
                      "MAT_Hair_Deep_Brown", hair)
    sub = cap.modifiers.new("Scalp_Soften", "SUBSURF")
    sub.levels, sub.render_levels = 1, 1


def refine_hairline_and_waves():
    """Replace capsule-like fringe and uniform back ribs with shaped wavy locks."""
    hair = group("CHAR_Female_Hair")
    to_remove = [o.name for o in hair.objects if o.name.startswith((
        "V2_Fringe", "V2_Hairline", "V2_Wave_Lock", "V2_Back_Wave",
    ))]
    remove_named(to_remove)
    build_crown_cap()
    # Side part: one broad swept fringe sheet plus two narrower overlapping locks.
    hair_ribbon("V3_Swept_Side_Part_Fringeband", [
        (-.12, -.065, 1.65), (-.095, -.105, 1.676), (-.05, -.13, 1.684),
        (.005, -.139, 1.671), (.06, -.13, 1.646), (.105, -.105, 1.612),
    ], [.014, .027, .034, .033, .026, .009], "MAT_Hair_Warm_Ribbons", hair)
    swept_lock("V3_Front_Lock_Part_Edge", [
        (-.016, -.09, 1.697), (.025, -.118, 1.69), (.076, -.12, 1.66),
        (.112, -.092, 1.625), (.125, -.058, 1.602),
    ], [.012, .024, .026, .019, .006], "MAT_Hair_Deep_Brown", hair, .55)
    swept_lock("V3_Temple_Lock_Left", [
        (-.12, -.062, 1.63), (-.145, -.08, 1.60), (-.153, -.058, 1.55),
        (-.146, -.02, 1.49),
    ], [.016, .022, .018, .006], "MAT_Hair_Deep_Brown", hair, .65)
    # Side locks use lateral S-curves and depth changes to read as waves in profile.
    for side, s in (("L", -1), ("R", 1)):
        for i in range(5):
            layer = i*.014
            pts = [
                (s*(.085+layer*.3), -.01+layer*.2, 1.625),
                (s*(.125+layer*.4), -.025, 1.54),
                (s*(.155+layer*.4), .002, 1.45),
                (s*(.13+layer*.6), .035, 1.36),
                (s*(.16+layer*.3), .012, 1.27),
                (s*(.12+layer*.55), -.024, 1.18),
                (s*(.15+layer*.3), -.032, 1.10),
            ]
            radii = [.015, .026, .03, .032, .03, .026, .007]
            tone = "MAT_Hair_Warm_Ribbons" if i in (1, 4) else "MAT_Hair_Deep_Brown"
            swept_lock(f"V3_Wavy_Side_Lock_{side}_{i+1}", pts, radii, tone, hair, .62)
    # Back locks are broad, alternating S-curves with curled tips, not parallel straight tubes.
    # The new cap shell covers crown and back scalp; remove the old ellipsoid slab.
    remove_named(["V2_Hair_Back_Underlayer"])
    for i in range(7):
        x0 = -.115 + i*.038
        pts = [
            (x0*.55, .092, 1.57),
            (x0-.018, .128, 1.49),
            (x0+.022, .155, 1.405),
            (x0+.036, .153, 1.32),
            (x0-.018, .139, 1.245),
            (x0-.036, .11, 1.18),
            (x0+.005, .09, 1.12),
        ]
        tone = "MAT_Hair_Warm_Ribbons" if i in (1, 4) else "MAT_Hair_Deep_Brown"
        swept_lock(f"V3_Back_Wave_Lock_{i+1}", pts,
                   [.014, .026, .032, .033, .03, .025, .006], tone, hair, .5)


def integrate_face():
    """Reduce protrusion, refine cheek/jaw contour, and moderate eye size and smile."""
    # De-emphasize ball-like eyes: shallow socket depth and slightly smaller globes.
    for obj in list(group("CHAR_Female_Face").objects):
        name = obj.name
        if name.startswith(("V2_Eye_Socket", "V2_Eye_White", "V2_Iris", "V2_Pupil", "V2_Eye_Glint")):
            if obj.type == "MESH" and len(obj.data.vertices):
                center = sum((v.co for v in obj.data.vertices), Vector()) / len(obj.data.vertices)
                for vertex in obj.data.vertices:
                    vertex.co.x = center.x + (vertex.co.x-center.x)*.94
                    vertex.co.y = center.y + (vertex.co.y-center.y)*.68 + .004
                obj.data.update()
        elif name.startswith(("V2_Upper_Eyelid", "V2_Lower_Eyelid", "V2_Expressive_Brow")):
            obj.location.y += .005
        elif name in ("V2_Nose_Bridge", "V2_Nose_Tip") or name.startswith("V2_Nostril"):
            if obj.type == "MESH" and len(obj.data.vertices):
                center = sum((v.co for v in obj.data.vertices), Vector()) / len(obj.data.vertices)
                for vertex in obj.data.vertices:
                    vertex.co.y = center.y + (vertex.co.y-center.y)*.78
                obj.data.update()
    # Shape the existing head mesh in-place: fuller cheeks, less pinched lower jaw.
    head = bpy.data.objects.get("Head_Sculpt_Base")
    if head and head.type == "MESH":
        for vertex in head.data.vertices:
            z, x = vertex.co.z, vertex.co.x
            if 1.51 <= z <= 1.57:
                weight = max(0, 1 - abs(z-1.54)/.035)
                vertex.co.x += math.copysign(abs(x)*.035*weight, x)
            elif z < 1.50:
                vertex.co.x *= .96
        head.data.update()


def tailor_jacket():
    """Fit jacket closer, lengthen lapels, and move details onto the visible front."""
    outfit = group("CHAR_Female_Outfit")
    shell = bpy.data.objects.get("Blazer_Main_Shell")
    if shell and shell.type == "MESH":
        for v in shell.data.vertices:
            v.co.x *= .94
        shell.data.update()
    remove_named(["Blazer_Lapel_Left", "Blazer_Lapel_Right"])
    # Long lapels taper toward the waist, matching the tailored reference silhouette.
    def panel(name, pts, mat_name):
        n = len(pts)
        verts = [(x, y-.008, z) for x, y, z in pts] + [(x, y+.008, z) for x, y, z in pts]
        faces = [tuple(range(n-1, -1, -1)), tuple(range(n, 2*n))]
        faces += [(i, (i+1)%n, (i+1)%n+n, i+n) for i in range(n)]
        obj = mesh_object(name, verts, faces, mat_name, outfit, smooth=False)
        bevel = obj.modifiers.new("Tailor_Edge", "BEVEL")
        bevel.width, bevel.segments = .002, 3
        obj.modifiers.new("Weighted_Normals", "WEIGHTED_NORMAL")
    panel("V3_Lapel_Left", [
        (-.12, -.135, 1.345), (-.075, -.154, 1.35), (-.012, -.17, 1.29),
        (-.035, -.17, 1.235), (-.10, -.154, 1.18), (-.135, -.14, 1.28),
    ], "MAT_Outfit_Blazer_Edge")
    panel("V3_Lapel_Right", [
        (.12, -.135, 1.345), (.075, -.154, 1.35), (.012, -.17, 1.29),
        (.035, -.17, 1.235), (.10, -.154, 1.18), (.135, -.14, 1.28),
    ], "MAT_Outfit_Blazer_Edge")
    # Move source buttons forward of the jacket surface; add round tailored buttons.
    for obj in outfit.objects:
        if obj.name.startswith("Blazer_Button"):
            obj.location.y -= .035
    for i, (x, z) in enumerate(((.012, 1.12), (.012, 1.065))):
        # Custom UV mesh creates a shallow domed button instead of a cylinder primitive.
        verts, faces = [], []
        radius, depth, seg, rings = .012, .004, 20, 6
        for j in range(rings+1):
            phi = -math.pi/2 + math.pi*j/rings
            for k in range(seg):
                a = math.tau*k/seg
                verts.append((x+radius*math.cos(phi)*math.cos(a),
                              -.178+depth*math.cos(phi)*math.sin(a),
                              z+radius*math.sin(phi)))
        for j in range(rings):
            for k in range(seg):
                a, b = j*seg+k, j*seg+(k+1)%seg
                faces.append((a, b, b+seg, a+seg))
        mesh_object(f"V3_Brass_Button_{i+1}", verts, faces,
                    "MAT_Accessory_Bronze_Gold", outfit)
    # Remove conspicuous trouser cuffs and narrow the upper hip shell for a cleaner fit.
    remove_named(["Trouser_Hem_L", "Trouser_Hem_R"])
    hip = bpy.data.objects.get("Trouser_Waist_Hip")
    if hip:
        for v in hip.data.vertices:
            v.co.x *= .94
        hip.data.update()


def stagger_shoes_and_soften_bag():
    """Separate shoes in side profile and reduce the purse's box depth."""
    shoes = group("CHAR_Female_Shoes")
    for obj in shoes.objects:
        if obj.name.endswith("_L"):
            obj.location.y -= .13
        elif obj.name.endswith("_R"):
            obj.location.y += .13
    bag = bpy.data.objects.get("Handbag_Main_Body")
    if bag and bag.type == "MESH":
        # Compress the front-to-back dimension about the purse's centerline.
        for v in bag.data.vertices:
            v.co.y = -.12 + (v.co.y + .12)*.82
        bag.data.update()
    flap = bpy.data.objects.get("Handbag_Flap")
    if flap and flap.type == "MESH":
        for v in flap.data.vertices:
            v.co.x = .39 + (v.co.x-.39)*.94
        flap.data.update()


def camera_setup():
    """Use consistent portrait framing for front/side/back and three-quarter views."""
    camera_specs = {
        "CAM_Studio_ThreeQuarter": ((2.0, -4.0, 1.9), (0, 0, .92)),
        "CAM_Front": ((0, -4.1, 1.0), (0, 0, .91)),
        "CAM_Side": ((4.1, -.28, 1.0), (0, 0, .91)),
        "CAM_Back": ((0, 4.1, 1.0), (0, 0, .91)),
    }
    for name, (loc, target) in camera_specs.items():
        camera = bpy.data.objects[name]
        camera.location = loc
        camera.rotation_euler = (Vector(target)-camera.location).to_track_quat("-Z", "Y").to_euler()
        camera.data.lens = 58
    scene = bpy.context.scene
    scene.camera = bpy.data.objects["CAM_Studio_ThreeQuarter"]
    scene.render.resolution_x, scene.render.resolution_y = 900, 1200
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 20
    scene.view_settings.look = "AgX - Medium High Contrast"


def render_all():
    scene = bpy.context.scene
    for view, path in VIEWS.items():
        cam_name = "CAM_Studio_ThreeQuarter" if view == "three-quarter" else "CAM_" + view.title()
        scene.camera = bpy.data.objects[cam_name]
        scene.render.filepath = str(path)
        bpy.ops.render.render(write_still=True)
    scene.camera = bpy.data.objects["CAM_Studio_ThreeQuarter"]
    scene.render.filepath = str(VIEWS["three-quarter"])


def main():
    if not SOURCE.is_file():
        raise FileNotFoundError(f"Missing starting scene: {SOURCE}")
    destinations = [DEST, *VIEWS.values()]
    existing = [str(p) for p in destinations if p.exists()]
    if existing and "--refresh-v3" not in sys.argv:
        raise FileExistsError("Refusing to overwrite v3 deliverables: " + ", ".join(existing))
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
    integrate_face()
    refine_hairline_and_waves()
    tailor_jacket()
    stagger_shoes_and_soften_bag()
    camera_setup()
    render_all()
    bpy.context.scene.camera = bpy.data.objects["CAM_Studio_ThreeQuarter"]
    bpy.context.scene.render.filepath = str(VIEWS["three-quarter"])
    bpy.ops.wm.save_as_mainfile(filepath=str(DEST), check_existing=True)
    print("Saved v3 scene:", DEST)
    for view, path in VIEWS.items():
        print(f"Saved v3 {view} preview:", path)


if __name__ == "__main__":
    main()
