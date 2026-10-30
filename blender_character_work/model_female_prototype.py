"""Build an editable, locally referenced female PayWise modeling prototype.

Blender 5.2.3, standard bpy only. The model is built from explicit custom
cross-section and swept meshes so it remains editable and is not a primitive
doll. This is a stylized first modeling pass; face, hair, garment tailoring,
and proportions still need artist review against the supplied turnaround.

Run:
  blender.exe --background --factory-startup --python model_female_prototype.py

The script refuses to replace an existing scene or preview. Geometry sections
below are intentionally separated so they can be refined in Blender.
"""

from __future__ import annotations

import math
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / "blender_character_work"
SCENE_DIR = WORK / "scenes"
PREVIEW_DIR = WORK / "previews"
REFERENCE_DIR = Path(r"C:\Users\hp\Downloads\minor2")
SCENE_PATH = SCENE_DIR / "female-professional-review.blend"
MAIN_PREVIEW = PREVIEW_DIR / "female-professional-review.png"

HEIGHT = 1.72
FRONT_Y = -1.0

COLORS = {
    "skin": "#D99B78", "skin_shadow": "#B9765A", "sclera": "#FFF6E8",
    "iris": "#70462E", "pupil": "#181310", "brow": "#44271E",
    "hair": "#3A211B", "hair_hi": "#573126", "lip": "#A64F4D",
    "blazer": "#172B45", "blazer_edge": "#294261", "blouse": "#FAF8F3",
    "trouser": "#192D47", "shoe": "#151514", "gold": "#B58B63",
    "bag": "#211D1B", "bag_edge": "#B58B63", "background": "#E9E7E2",
}


def rgba(hex_color):
    h = hex_color.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1,)


def mat(name, color, roughness=0.55, metallic=0.0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = rgba(color)
    m.use_nodes = True
    shader = m.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = rgba(color)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return m


MATS = {}
COLLECTIONS = {}


def collection(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    COLLECTIONS[name] = c
    return c


def link_object(obj, group):
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    COLLECTIONS[group].objects.link(obj)
    return obj


def mesh_object(name, verts, faces, material, group, smooth=True):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(material)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    COLLECTIONS[group].objects.link(obj)
    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True
    return obj


def loft_z(name, rings, material, group, sides=24, subdiv=1, front_offset=0.0):
    """Build a shaped ring loft. Ring is (z, center_x, center_y, radius_x, radius_y)."""
    verts, faces = [], []
    for z, cx, cy, rx, ry in rings:
        for i in range(sides):
            a = 2 * math.pi * i / sides
            verts.append((cx + rx * math.cos(a), cy + ry * math.sin(a) + front_offset, z))
    for r in range(len(rings) - 1):
        for i in range(sides):
            a = r * sides + i
            b = r * sides + (i + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces.append(tuple(range(sides - 1, -1, -1)))
    base = (len(rings) - 1) * sides
    faces.append(tuple(base + i for i in range(sides)))
    obj = mesh_object(name, verts, faces, material, group)
    if subdiv:
        mod = obj.modifiers.new("Soft_Profile_Subdivision", "SUBSURF")
        mod.levels = subdiv
        mod.render_levels = subdiv
    return obj


def swept_tube(name, points, radii, material, group, sides=10, flatten=1.0, closed=False):
    """Sweep a variable-radius ring along a path, forming editable tube geometry."""
    pts = [Vector(p) for p in points]
    verts, faces = [], []
    for j, p in enumerate(pts):
        tangent = (pts[min(j + 1, len(pts) - 1)] - pts[max(j - 1, 0)]).normalized()
        ref = Vector((0, 1, 0)) if abs(tangent.dot(Vector((0, 0, 1)))) > 0.92 else Vector((0, 0, 1))
        u = tangent.cross(ref).normalized()
        v = tangent.cross(u).normalized()
        radius = radii[j] if isinstance(radii, (tuple, list)) else radii
        for i in range(sides):
            a = 2 * math.pi * i / sides
            q = p + u * (math.cos(a) * radius) + v * (math.sin(a) * radius * flatten)
            verts.append(tuple(q))
    count = len(pts)
    for j in range(count - 1):
        for i in range(sides):
            a = j * sides + i
            b = j * sides + (i + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    if closed:
        for i in range(sides):
            a = (count - 1) * sides + i
            b = (count - 1) * sides + (i + 1) % sides
            faces.append((a, b, (i + 1) % sides, i))
    else:
        faces.extend([tuple(range(sides - 1, -1, -1)), tuple((count - 1) * sides + i for i in range(sides))])
    obj = mesh_object(name, verts, faces, material, group)
    sub = obj.modifiers.new("Tube_Soften", "SUBSURF")
    sub.levels = 1
    sub.render_levels = 1
    return obj


def panel_mesh(name, points, thickness, material, group, bevel=0.008):
    """Create a tailored panel by extruding a designed polygon along Y."""
    n = len(points)
    verts = [(x, y - thickness / 2, z) for x, y, z in points]
    verts += [(x, y + thickness / 2, z) for x, y, z in points]
    faces = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
    faces += [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    obj = mesh_object(name, verts, faces, material, group, smooth=False)
    bevel_mod = obj.modifiers.new("Soft_Tailored_Edges", "BEVEL")
    bevel_mod.width = bevel
    bevel_mod.segments = 3
    obj.modifiers.new("Weighted_Corner_Normals", "WEIGHTED_NORMAL")
    return obj


def rounded_box_mesh(name, center, half, radius, material, group, steps=4):
    """Generate a rounded rectangular solid using a chamfered corner grid."""
    # Each face is a grid projected onto a rounded-box surface, not a cube primitive.
    cx, cy, cz = center
    hx, hy, hz = half
    verts, faces, lookup = [], [], {}
    resolution = steps + 1
    face_defs = [
        ((1, 0, 0), (0, 1, 0), (0, 0, 1), hx),
        ((-1, 0, 0), (0, 1, 0), (0, 0, -1), hx),
        ((0, 1, 0), (1, 0, 0), (0, 0, -1), hy),
        ((0, -1, 0), (1, 0, 0), (0, 0, 1), hy),
        ((0, 0, 1), (1, 0, 0), (0, 1, 0), hz),
        ((0, 0, -1), (1, 0, 0), (0, -1, 0), hz),
    ]
    for normal, axis_u, axis_v, extent in face_defs:
        axis = 0 if normal[0] else (1 if normal[1] else 2)
        center_axis = (cx, cy, cz)[axis]
        plane = center_axis + normal[axis] * extent
        face_grid = []
        for j in range(resolution + 1):
            row = []
            for i in range(resolution + 1):
                uu = -1 + 2 * i / resolution
                vv = -1 + 2 * j / resolution
                raw = [cx, cy, cz]
                raw[axis] = plane
                other = [k for k in range(3) if k != axis]
                raw[other[0]] = (cx, cy, cz)[other[0]] + uu * (hy if other[0] == 1 else hx)
                raw[other[1]] = (cx, cy, cz)[other[1]] + vv * (hz if other[1] == 2 else hx)
                p = Vector(raw)
                core = Vector((cx, cy, cz)) + Vector((
                    max(-hx + radius, min(hx - radius, p.x - cx)),
                    max(-hy + radius, min(hy - radius, p.y - cy)),
                    max(-hz + radius, min(hz - radius, p.z - cz)),
                ))
                delta = p - core
                if delta.length > radius:
                    p = core + delta.normalized() * radius
                key = tuple(round(c, 5) for c in p)
                if key not in lookup:
                    lookup[key] = len(verts)
                    verts.append(tuple(p))
                row.append(lookup[key])
            face_grid.append(row)
        for j in range(resolution):
            for i in range(resolution):
                a, b = face_grid[j][i], face_grid[j][i + 1]
                c, d = face_grid[j + 1][i + 1], face_grid[j + 1][i]
                faces.append((a, b, c, d))
    obj = mesh_object(name, verts, faces, material, group)
    return obj


def setup_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for c in list(bpy.data.collections):
        if c.name != "Collection":
            bpy.data.collections.remove(c)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    for name in [
        "CHAR_Female_Skin", "CHAR_Female_Face", "CHAR_Female_Hair",
        "CHAR_Female_Outfit", "CHAR_Female_Shoes", "CHAR_Female_Accessories",
        "REFERENCE_Guides", "STUDIO",
    ]:
        collection(name)
    # Reusable semantic materials: clothing remains independent from skin/face/hair.
    MATS.update({
        "skin": mat("MAT_Skin_Warm", COLORS["skin"], 0.62),
        "skin_shadow": mat("MAT_Skin_Shadow", COLORS["skin_shadow"], 0.65),
        "sclera": mat("MAT_Eye_Sclera", COLORS["sclera"], 0.28),
        "iris": mat("MAT_Iris_Hazel", COLORS["iris"], 0.28),
        "pupil": mat("MAT_Pupil", COLORS["pupil"], 0.22),
        "brow": mat("MAT_Brow", COLORS["brow"], 0.68),
        "lip": mat("MAT_Lip", COLORS["lip"], 0.48),
        "hair": mat("MAT_Hair_Deep_Brown", COLORS["hair"], 0.48),
        "hair_hi": mat("MAT_Hair_Warm_Ribbons", COLORS["hair_hi"], 0.5),
        "blazer": mat("MAT_Outfit_Blazer_Navy", COLORS["blazer"], 0.72),
        "blazer_edge": mat("MAT_Outfit_Blazer_Edge", COLORS["blazer_edge"], 0.68),
        "blouse": mat("MAT_Outfit_Blouse_Ivory", COLORS["blouse"], 0.7),
        "trouser": mat("MAT_Outfit_Trousers_Navy", COLORS["trouser"], 0.75),
        "shoe": mat("MAT_Shoes_Patent_Charcoal", COLORS["shoe"], 0.23, 0.18),
        "gold": mat("MAT_Accessory_Bronze_Gold", COLORS["gold"], 0.26, 0.72),
        "bag": mat("MAT_Accessory_Handbag_Leather", COLORS["bag"], 0.3),
        "bag_edge": mat("MAT_Accessory_Bag_Hardware", COLORS["bag_edge"], 0.25, 0.7),
        "background": mat("MAT_Studio_Background", COLORS["background"], 0.9),
    })


def build_body():
    """Anatomy blockout from shaped lofts and swept forms."""
    skin = MATS["skin"]
    loft_z("Body_Torso_Skin", [
        (0.88, 0, 0, .125, .085), (0.96, 0, 0, .145, .09),
        (1.06, 0, 0, .175, .105), (1.18, 0, 0, .205, .105),
        (1.29, 0, 0, .235, .105), (1.37, 0, 0, .19, .09),
    ], skin, "CHAR_Female_Skin", 32, 2)
    loft_z("Neck_Skin", [
        (1.37, 0, 0, .075, .075), (1.43, 0, 0, .068, .068),
        (1.51, 0, 0, .07, .07),
    ], skin, "CHAR_Female_Skin", 24, 2)
    # Head rings taper through jaw and cheeks; face points toward -Y.
    loft_z("Head_Sculpt_Base", [
        (1.445, 0, -.005, .04, .052), (1.465, 0, -.008, .075, .085),
        (1.50, 0, -.006, .105, .103), (1.55, 0, 0, .125, .112),
        (1.61, 0, .005, .13, .112), (1.665, 0, .012, .112, .098),
        (1.70, 0, .018, .07, .065), (1.715, 0, .018, .012, .015),
    ], skin, "CHAR_Female_Skin", 40, 2)
    # Arms are tapered bent sweeps, not straight cylinders.
    for side, sign in [("L", 1), ("R", -1)]:
        swept_tube(f"Arm_{side}_Skin", [
            (sign * .19, 0, 1.32), (sign * .265, -.004, 1.27),
            (sign * .30, -.012, 1.18), (sign * .325, -.02, 1.08),
            (sign * .34, -.045, .99), (sign * .34, -.06, .94),
        ], [.082, .078, .068, .059, .049, .045], skin, "CHAR_Female_Skin", 14, .86)
        # Palm and five tapered fingers are custom swept forms, with slight spread.
        swept_tube(f"Hand_{side}_Palm", [
            (sign * .34, -.06, .95), (sign * .35, -.075, .91),
            (sign * .35, -.09, .88),
        ], [.046, .052, .038], skin, "CHAR_Female_Skin", 12, .62)
        for f in range(4):
            x = sign * (.317 + f * .022)
            spread = (f - 1.5) * .006
            z0 = .89 - abs(f - 1.5) * .004
            swept_tube(f"Hand_{side}_Finger_{f+1}", [
                (x, -.092, z0), (x + spread, -.108, z0 - .025),
                (x + spread * 1.3, -.112, z0 - .052),
            ], [.012, .010, .006], skin, "CHAR_Female_Skin", 8, .8)
        swept_tube(f"Hand_{side}_Thumb", [
            (sign * .31, -.082, .92), (sign * .29, -.105, .90),
            (sign * .28, -.11, .88),
        ], [.018, .014, .009], skin, "CHAR_Female_Skin", 8, .8)
        # Feet/ankles remain visible under trouser hem and heel geometry.
        loft_z(f"Ankle_{side}_Skin", [
            (.09, sign * .105, 0, .045, .055), (.16, sign * .105, 0, .048, .052),
            (.27, sign * .105, 0, .055, .058),
        ], skin, "CHAR_Female_Skin", 20, 1)
        # Ear pinna with taper and shallow depth, one at each side of head.
        swept_tube(f"Ear_{side}_Pinna", [
            (sign * .112, 0, 1.575), (sign * .145, -.005, 1.575),
            (sign * .157, -.002, 1.545), (sign * .14, .0, 1.52),
        ], [.025, .03, .023, .008], skin, "CHAR_Female_Skin", 12, .65)


def build_face():
    """Separate shaped facial forms placed on the front (-Y) of the head."""
    # Eye forms use low-profile, custom ellipsoid meshes so they read as inset details.
    for side, x in [("L", -.048), ("R", .048)]:
        loft_z(f"EyeSocket_{side}", [
            (1.566, x, -.087, .036, .015), (1.58, x, -.103, .043, .019),
            (1.597, x, -.087, .035, .015),
        ], MATS["skin_shadow"], "CHAR_Female_Face", 20, 1)
        loft_z(f"EyeWhite_{side}", [
            (1.573, x, -.101, .029, .012), (1.584, x, -.111, .034, .014),
            (1.596, x, -.10, .028, .012),
        ], MATS["sclera"], "CHAR_Female_Face", 20, 1)
        # Iris and pupil are compact curved surface discs made with ring lofts.
        loft_z(f"Iris_{side}", [
            (1.578, x, -.122, .015, .008), (1.586, x, -.126, .019, .009),
            (1.594, x, -.121, .014, .007),
        ], MATS["iris"], "CHAR_Female_Face", 16, 1)
        loft_z(f"Pupil_{side}", [
            (1.58, x, -.132, .007, .004), (1.586, x, -.134, .009, .004),
            (1.591, x, -.13, .006, .003),
        ], MATS["pupil"], "CHAR_Female_Face", 16, 1)
        swept_tube(f"Eyebrow_{side}", [
            (x - .034, -.105, 1.612), (x - .015, -.12, 1.624),
            (x + .012, -.118, 1.626), (x + .035, -.102, 1.615),
        ], [.005, .009, .008, .004], MATS["brow"], "CHAR_Female_Face", 8, .72)
        # Upper lash line adds a readable eye silhouette.
        swept_tube(f"UpperLid_{side}", [
            (x - .03, -.111, 1.593), (x, -.122, 1.601), (x + .03, -.109, 1.593),
        ], [.0025, .0035, .002], MATS["brow"], "CHAR_Female_Face", 7, .5)

    # Nose bridge and tip: tapered central mesh loft along Z.
    loft_z("Nose_Bridge", [
        (1.535, 0, -.104, .012, .016), (1.555, 0, -.117, .014, .019),
        (1.575, 0, -.105, .012, .012),
    ], MATS["skin"], "CHAR_Female_Face", 16, 1)
    loft_z("Nose_Tip", [
        (1.535, 0, -.116, .012, .012), (1.542, 0, -.128, .02, .016),
        (1.55, 0, -.117, .013, .01),
    ], MATS["skin"], "CHAR_Female_Face", 16, 1)
    # Smile arc and lip shape are separate surface sweeps.
    swept_tube("Upper_Lip_Smile", [
        (-.036, -.111, 1.502), (-.019, -.121, 1.495), (0, -.124, 1.494),
        (.019, -.121, 1.495), (.036, -.111, 1.502),
    ], [.003, .005, .0055, .005, .003], MATS["lip"], "CHAR_Female_Face", 8, .55)
    swept_tube("Lower_Lip_Smile", [
        (-.03, -.11, 1.499), (0, -.12, 1.486), (.03, -.11, 1.499),
    ], [.003, .006, .003], MATS["lip"], "CHAR_Female_Face", 8, .5)
    swept_tube("Smile_Crease", [
        (-.04, -.108, 1.507), (-.022, -.116, 1.501),
        (0, -.117, 1.5), (.022, -.116, 1.501), (.04, -.108, 1.507),
    ], [.0015] * 5, MATS["skin_shadow"], "CHAR_Female_Face", 6, .5)


def build_hair():
    """Build a fitted scalp cap and individually editable wavy lock meshes."""
    # Skull cap loft, then lower back mass to carry the shoulder-length silhouette.
    loft_z("Hair_Scalp_Cap", [
        (1.57, 0, .026, .123, .102), (1.62, 0, .022, .137, .109),
        (1.67, 0, .018, .125, .104), (1.70, 0, .02, .085, .075),
        (1.713, 0, .02, .02, .02),
    ], MATS["hair"], "CHAR_Female_Hair", 32, 2)
    loft_z("Hair_Back_Silhouette", [
        (1.04, 0, .075, .13, .10), (1.12, 0, .06, .17, .105),
        (1.25, 0, .05, .16, .10), (1.40, 0, .045, .145, .10),
        (1.55, 0, .035, .135, .10), (1.62, 0, .025, .13, .09),
    ], MATS["hair"], "CHAR_Female_Hair", 28, 2)
    # Side-parted swept fringe and crown ridges; asymmetry follows the reference.
    swept_tube("Hair_Front_Swept_Left", [
        (-.12, -.065, 1.644), (-.085, -.12, 1.668), (-.025, -.132, 1.665),
        (.038, -.124, 1.642), (.082, -.097, 1.614),
    ], [.025, .036, .033, .025, .012], MATS["hair_hi"], "CHAR_Female_Hair", 12, .65)
    swept_tube("Hair_Front_Swept_Right", [
        (.02, -.084, 1.682), (.072, -.112, 1.672), (.115, -.094, 1.642),
        (.12, -.055, 1.612),
    ], [.022, .03, .024, .012], MATS["hair"], "CHAR_Female_Hair", 12, .68)
    # Long locks curl outward near the shoulders, with alternating warm highlights.
    for side, sign in [("L", -1), ("R", 1)]:
        for index in range(4):
            offset = index * .026
            pts = [
                (sign * (.07 + offset * .45), .005 + offset * .12, 1.61 - offset * .25),
                (sign * (.12 + offset * .55), -.005, 1.52 - offset * .12),
                (sign * (.145 + offset * .52), .012, 1.40 - offset * .1),
                (sign * (.155 + offset * .25), .018, 1.28 - offset * .08),
                (sign * (.13 + offset * .5), -.005, 1.18 - offset * .06),
                (sign * (.11 + offset * .55), -.04, 1.12 - offset * .03),
                (sign * (.145 + offset * .3), -.03, 1.08 - offset * .02),
            ]
            radii = [.03, .034, .032, .031, .03, .026, .008]
            material = MATS["hair_hi"] if index == 1 else MATS["hair"]
            swept_tube(f"Hair_{side}_Wavy_Lock_{index+1}", pts, radii, material,
                       "CHAR_Female_Hair", 12, .8)
    # Fine crown grooves suggest grouped strands without image-textured hair.
    for i in range(5):
        x = -.085 + i * .043
        swept_tube(f"Hair_Crown_Ridge_{i+1}", [
            (x, -.075, 1.65), (x * .55, -.085, 1.695),
            (x * .1, -.035, 1.71), (-x * .25, .005, 1.67),
        ], [.004, .006, .005, .002], MATS["hair_hi"] if i == 2 else MATS["hair"],
            "CHAR_Female_Hair", 7, .55)


def build_clothing():
    """Tailored jacket shells, lapels, blouse, trouser legs, cuffs, and seams."""
    loft_z("Blazer_Main_Shell", [
        (.91, 0, .002, .15, .096), (.99, 0, .002, .17, .105),
        (1.08, 0, .002, .20, .12), (1.18, 0, .002, .23, .12),
        (1.29, 0, .002, .255, .12), (1.36, 0, .002, .22, .105),
    ], MATS["blazer"], "CHAR_Female_Outfit", 32, 2)
    # Blouse front peeks through the open jacket; separate recolorable fabric.
    panel_mesh("Blouse_Front", [
        (-.095, -.125, 1.35), (-.052, -.133, 1.20), (0, -.135, 1.10),
        (.052, -.133, 1.20), (.095, -.125, 1.35), (0, -.13, 1.38),
    ], .012, MATS["blouse"], "CHAR_Female_Outfit", .004)
    # Two shaped lapel panels create layered tailored geometry.
    panel_mesh("Blazer_Lapel_Left", [
        (-.12, -.139, 1.355), (-.045, -.151, 1.31), (-.005, -.146, 1.245),
        (-.045, -.143, 1.29), (-.10, -.136, 1.23), (-.15, -.128, 1.31),
    ], .016, MATS["blazer_edge"], "CHAR_Female_Outfit", .003)
    panel_mesh("Blazer_Lapel_Right", [
        (.12, -.139, 1.355), (.045, -.151, 1.31), (.005, -.146, 1.245),
        (.045, -.143, 1.29), (.10, -.136, 1.23), (.15, -.128, 1.31),
    ], .016, MATS["blazer_edge"], "CHAR_Female_Outfit", .003)
    # Sleeve shells follow bent arms; detailed cuffs remain separate components.
    for side, sign in [("L", 1), ("R", -1)]:
        swept_tube(f"Blazer_Sleeve_{side}", [
            (sign * .19, .0, 1.32), (sign * .265, -.005, 1.27),
            (sign * .30, -.014, 1.18), (sign * .325, -.025, 1.08),
            (sign * .34, -.05, .99), (sign * .34, -.065, .95),
        ], [.09, .085, .075, .067, .058, .052], MATS["blazer"],
            "CHAR_Female_Outfit", 16, .9)
        swept_tube(f"Blouse_Cuff_{side}", [
            (sign * .34, -.065, .965), (sign * .34, -.065, .94),
        ], [.056, .051], MATS["blouse"], "CHAR_Female_Outfit", 14, .9)
    # Pockets, stitch-like piping, buttons, and waist shaping accents.
    for side, sign in [("L", 1), ("R", -1)]:
        panel_mesh(f"Blazer_Pocket_{side}", [
            (sign * .105, -.13, 1.06), (sign * .19, -.115, 1.06),
            (sign * .19, -.115, 1.015), (sign * .105, -.13, 1.015),
        ], .008, MATS["blazer_edge"], "CHAR_Female_Outfit", .003)
    for i, z in enumerate([1.12, 1.17]):
        loft_z(f"Blazer_Button_{i+1}", [
            (z - .009, .015, -.145, .009, .004),
            (z, .015, -.151, .011, .005), (z + .009, .015, -.145, .009, .004),
        ], MATS["gold"], "CHAR_Female_Outfit", 12, 0)
    # Separate trousers: shaped waist/hip volumes and tapered leg lofts.
    loft_z("Trouser_Waist_Hip", [
        (.76, 0, 0, .17, .098), (.82, 0, 0, .18, .105),
        (.91, 0, 0, .17, .10), (.96, 0, 0, .15, .09),
    ], MATS["trouser"], "CHAR_Female_Outfit", 28, 2)
    for side, sign in [("L", 1), ("R", -1)]:
        loft_z(f"Trouser_Leg_{side}", [
            (.08, sign * .105, .005, .078, .07), (.16, sign * .105, .005, .075, .07),
            (.34, sign * .105, 0, .065, .062), (.53, sign * .10, 0, .073, .07),
            (.72, sign * .09, 0, .083, .08), (.84, sign * .09, 0, .09, .085),
        ], MATS["trouser"], "CHAR_Female_Outfit", 24, 2)
        loft_z(f"Trouser_Hem_{side}", [
            (.085, sign * .105, .005, .078, .071), (.105, sign * .105, .005, .079, .072),
        ], MATS["blazer_edge"], "CHAR_Female_Outfit", 24, 0)


def build_shoes_accessories():
    """Pointed heels, hoops, wrist detail, and a separate structured handbag."""
    for side, sign in [("L", 1), ("R", -1)]:
        # Foot upper shaped with a sequence of profile rings, tapered toward toe.
        loft_z(f"Heel_Shoe_Upper_{side}", [
            (.035, sign * .105, -.07, .055, .115), (.065, sign * .105, -.065, .065, .13),
            (.105, sign * .105, -.02, .062, .105), (.15, sign * .105, .0, .052, .075),
        ], MATS["shoe"], "CHAR_Female_Shoes", 24, 1)
        # Heel stem and outsole are custom swept forms.
        swept_tube(f"Stiletto_Heel_{side}", [
            (sign * .105, .02, .02), (sign * .105, .025, .06),
            (sign * .105, .025, .10),
        ], [.018, .014, .011], MATS["shoe"], "CHAR_Female_Shoes", 10, .8)
        swept_tube(f"Shoe_Sole_{side}", [
            (sign * .105, .06, .025), (sign * .105, -.04, .022),
            (sign * .105, -.13, .025), (sign * .105, -.16, .03),
        ], [.03, .035, .028, .008], MATS["shoe"], "CHAR_Female_Shoes", 12, .45)
        # Gold hoop earrings use closed tube paths at the lobes.
        cx, cy, cz = sign * .15, -.01, 1.525
        pts = [(cx + .022 * math.cos(2 * math.pi * i / 32),
                cy - .012, cz + .03 * math.sin(2 * math.pi * i / 32)) for i in range(33)]
        swept_tube(f"Gold_Hoop_Earring_{side}", pts, .0045, MATS["gold"],
                   "CHAR_Female_Accessories", 8, 1.0, closed=True)
    # Bracelet and watch links around left wrist.
    swept_tube("Wrist_Bracelet", [
        (.315, -.057, .956), (.34, -.067, .95), (.36, -.057, .956),
    ], [.006, .008, .006], MATS["gold"], "CHAR_Female_Accessories", 8, .8)
    rounded_box_mesh("Watch_Face", (.34, -.076, .956), (.018, .008, .013), .006,
                     MATS["bag_edge"], "CHAR_Female_Accessories", 3)
    # Bag body uses rounded box surface meshing. Its profile, flap, gusset and seams remain editable.
    rounded_box_mesh("Handbag_Main_Body", (.39, -.12, .91), (.105, .052, .13), .025,
                     MATS["bag"], "CHAR_Female_Accessories", 5)
    panel_mesh("Handbag_Flap", [
        (.285, -.178, 1.015), (.495, -.178, 1.015),
        (.485, -.18, .945), (.295, -.18, .945),
    ], .012, MATS["bag"], "CHAR_Female_Accessories", .012)
    # Strap runs from shoulder across torso to the carried bag; local tube geometry.
    swept_tube("Handbag_Shoulder_Strap", [
        (.18, .025, 1.34), (.27, -.07, 1.29), (.33, -.12, 1.19),
        (.36, -.155, 1.08), (.39, -.16, 1.02),
    ], [.014, .014, .013, .013, .012], MATS["bag"],
        "CHAR_Female_Accessories", 10, .55)
    # Gold hardware rings and front clasp.
    for x in [.31, .47]:
        swept_tube(f"Bag_Strap_Ring_{x:.2f}", [
            (x - .012, -.183, 1.005), (x, -.188, 1.005),
            (x + .012, -.183, 1.005),
        ], [.0035, .004, .0035], MATS["bag_edge"], "CHAR_Female_Accessories", 8)
    rounded_box_mesh("Bag_Clasp", (.39, -.188, .973), (.018, .008, .018), .006,
                     MATS["bag_edge"], "CHAR_Female_Accessories", 3)


def add_reference_guides():
    """Load main turnaround and supporting images as local viewport guides."""
    guides = ["d models.png"] + ["3d model.jpg"] + [f"3d model {i}.jpg" for i in range(1, 6)]
    for index, filename in enumerate(guides):
        path = REFERENCE_DIR / filename
        if not path.is_file():
            print(f"[reference] missing, skipped: {path}")
            continue
        image = bpy.data.images.load(str(path), check_existing=True)
        obj = bpy.data.objects.new(f"REF_{index:02d}_{path.stem}", None)
        obj.empty_display_type = "IMAGE"
        obj.data = image
        obj.empty_display_size = 3.6 if index == 0 else 1.5
        obj.empty_image_side = "FRONT"
        obj.rotation_euler = (math.radians(90), 0, 0)
        obj.location = (2.4 if index == 0 else 3.6, .32, 1.0)
        obj.hide_render = True
        obj["LOCAL_REFERENCE_PATH"] = str(path)
        COLLECTIONS["REFERENCE_Guides"].objects.link(obj)


def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def add_camera(name, location, target, lens=55):
    data = bpy.data.cameras.new(name + "_Data")
    data.lens = lens
    camera = bpy.data.objects.new(name, data)
    COLLECTIONS["STUDIO"].objects.link(camera)
    camera.location = location
    aim(camera, target)
    return camera


def add_light(name, location, power, size, color):
    data = bpy.data.lights.new(name + "_Data", "AREA")
    data.energy = power
    data.shape = "DISK"
    data.size = size
    data.color = color
    light = bpy.data.objects.new(name, data)
    COLLECTIONS["STUDIO"].objects.link(light)
    light.location = location
    aim(light, (0, 0, 1.0))
    return light


def setup_studio():
    """Neutral seamless floor/world, three-point softbox lighting, inspection cameras."""
    floor = mesh_object("Studio_Floor", [
        (-200, -200, -.012), (200, -200, -.012), (200, 200, -.012), (-200, 200, -.012)
    ], [(0, 1, 2, 3)], MATS["background"], "STUDIO", smooth=False)
    world = bpy.data.worlds.new("Neutral_Studio_World")
    bpy.context.scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = rgba("#D6D4D0")
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = .45
    add_light("Key_Softbox", (-3.2, -4.0, 4.0), 430, 3.0, (1.0, .88, .76))
    add_light("Fill_Softbox", (3.0, -3.0, 2.6), 260, 2.6, (.77, .85, 1.0))
    add_light("Hair_Rim", (1.0, 2.6, 3.5), 500, 2.0, (1.0, .82, .64))
    add_camera("CAM_Studio_ThreeQuarter", (2.9, -5.5, 2.05), (0, 0, .92), 58)
    add_camera("CAM_Front", (0, -5.8, 1.0), (0, 0, .91), 58)
    add_camera("CAM_Side", (5.8, 0, 1.0), (0, 0, .91), 58)
    add_camera("CAM_Back", (0, 5.8, 1.0), (0, 0, .91), 58)
    bpy.context.scene.camera = bpy.data.objects["CAM_Studio_ThreeQuarter"]
    floor.hide_select = True


def render_previews():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.render.resolution_x = 900
    scene.render.resolution_y = 1200
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "AgX"
    scene.camera = bpy.data.objects["CAM_Studio_ThreeQuarter"]
    scene.render.filepath = str(MAIN_PREVIEW)
    bpy.ops.render.render(write_still=True)
    # Save direct front, side, and back inspection renders as well.
    scene.render.resolution_x = 700
    scene.render.resolution_y = 1000
    for view in ("Front", "Side", "Back"):
        scene.camera = bpy.data.objects[f"CAM_{view}"]
        scene.render.filepath = str(PREVIEW_DIR / f"female-{view.lower()}-review.png")
        bpy.ops.render.render(write_still=True)


def configure_viewports():
    """Open Blender in material preview with character framed in the viewport."""
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                space = area.spaces.active
                space.region_3d.view_location = (0, 0, .92)
                space.region_3d.view_distance = 3.7
                space.region_3d.view_perspective = "CAMERA"
                space.shading.type = "MATERIAL"
                space.overlay.show_floor = True
    bpy.context.scene.camera = bpy.data.objects["CAM_Studio_ThreeQuarter"]


def main():
    for path in [SCENE_PATH, MAIN_PREVIEW,
                 PREVIEW_DIR / "female-front-review.png",
                 PREVIEW_DIR / "female-side-review.png",
                 PREVIEW_DIR / "female-back-review.png"]:
        if path.exists():
            raise FileExistsError(f"Refusing to overwrite existing file: {path}")
    SCENE_DIR.mkdir(parents=True, exist_ok=True)
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    setup_scene()
    build_body()
    build_face()
    build_hair()
    build_clothing()
    build_shoes_accessories()
    add_reference_guides()
    setup_studio()
    configure_viewports()
    scene = bpy.context.scene
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(MAIN_PREVIEW)
    bpy.ops.wm.save_as_mainfile(filepath=str(SCENE_PATH), check_existing=True)
    render_previews()
    # Save preview camera selection and render settings into the inspectable scene.
    scene.camera = bpy.data.objects["CAM_Studio_ThreeQuarter"]
    scene.render.filepath = str(MAIN_PREVIEW)
    bpy.ops.wm.save_as_mainfile(filepath=str(SCENE_PATH), check_existing=True)
    print(f"Saved editable scene: {SCENE_PATH}")
    print(f"Saved preview: {MAIN_PREVIEW}")


if __name__ == "__main__":
    main()
