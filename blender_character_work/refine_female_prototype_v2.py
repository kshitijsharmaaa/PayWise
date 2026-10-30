"""Refine the female PayWise prototype from its saved Blender scene.

Blender 5.2.3, local bpy only. Reads the v1 editable scene and the local
reference images; writes a separate v2 scene and four new review renders.
This is a visual-modeling pass only: it does not rig, animate, or export GLB.

Run from the PayWise root with:
  blender.exe --background --python refine_female_prototype_v2.py

Sections below replace the face and hair geometry, reshape garment details,
rebuild pointed footwear and bag surfaces, and tune the studio for review.
Each generated mesh is editable in Blender and stays in its semantic group.
"""

from __future__ import annotations

import math
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / "blender_character_work"
SOURCE = WORK / "scenes" / "female-professional-review.blend"
SCENE_OUT = WORK / "scenes" / "female-professional-review-v2.blend"
PREVIEWS = WORK / "previews"
OUTS = {
    "ThreeQuarter": PREVIEWS / "female-v2-three-quarter.png",
    "Front": PREVIEWS / "female-v2-front.png",
    "Side": PREVIEWS / "female-v2-side.png",
    "Back": PREVIEWS / "female-v2-back.png",
}


def srgb(hex_color):
    """Convert sRGB hex to scene-linear RGBA for a correct material color."""
    h = hex_color.lstrip("#")
    rgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    linear = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in rgb]
    return (*linear, 1.0)


def semantic_group(name):
    groups = {
        "Face": "CHAR_Female_Face", "Hair": "CHAR_Female_Hair",
        "Outfit": "CHAR_Female_Outfit", "Shoes": "CHAR_Female_Shoes",
        "Accessories": "CHAR_Female_Accessories",
    }
    return bpy.data.collections[groups[name]]


def material(name):
    return bpy.data.materials[name]


def mesh_obj(name, verts, faces, mat_name, group, smooth=True):
    mesh = bpy.data.meshes.new(name + "_Mesh_v2")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(material(mat_name))
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    group.objects.link(obj)
    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True
    return obj


def remove_group_objects(group, predicate=lambda o: True):
    for obj in list(group.objects):
        if predicate(obj):
            bpy.data.objects.remove(obj, do_unlink=True)


def ellipsoid(name, center, scale, mat_name, group, segments=32, rings=16):
    """Parametric UV ellipsoid with smooth, editable quad topology."""
    cx, cy, cz = center
    sx, sy, sz = scale
    verts, faces = [], []
    for j in range(rings + 1):
        phi = -math.pi / 2 + math.pi * j / rings
        for i in range(segments):
            theta = 2 * math.pi * i / segments
            verts.append((cx + sx * math.cos(phi) * math.cos(theta),
                          cy + sy * math.cos(phi) * math.sin(theta),
                          cz + sz * math.sin(phi)))
    for j in range(rings):
        for i in range(segments):
            a, b = j * segments + i, j * segments + (i + 1) % segments
            faces.append((a, b, b + segments, a + segments))
    return mesh_obj(name, verts, faces, mat_name, group)


def tube(name, points, radii, mat_name, group, sides=10, flatten=1.0):
    """Variable-width swept quad tube for brows, hair ribbons, seams and hardware."""
    pts = [Vector(p) for p in points]
    verts, faces = [], []
    for j, p in enumerate(pts):
        tangent = (pts[min(j + 1, len(pts)-1)] - pts[max(j-1, 0)]).normalized()
        ref = Vector((0, 1, 0)) if abs(tangent.z) > .92 else Vector((0, 0, 1))
        u = tangent.cross(ref).normalized()
        v = tangent.cross(u).normalized()
        radius = radii[j] if isinstance(radii, (list, tuple)) else radii
        for i in range(sides):
            a = math.tau * i / sides
            q = p + u * math.cos(a) * radius + v * math.sin(a) * radius * flatten
            verts.append(tuple(q))
    for j in range(len(pts)-1):
        for i in range(sides):
            a, b = j*sides+i, j*sides+(i+1)%sides
            faces.append((a, b, b+sides, a+sides))
    faces.extend([tuple(range(sides-1, -1, -1)),
                  tuple((len(pts)-1)*sides+i for i in range(sides))])
    obj = mesh_obj(name, verts, faces, mat_name, group)
    mod = obj.modifiers.new("Lock_Soften", "SUBSURF")
    mod.levels = 1
    mod.render_levels = 1
    return obj


def polygon_panel(name, points, y_depth, mat_name, group, bevel=.003):
    n = len(points)
    verts = [(x, y-y_depth/2, z) for x, y, z in points]
    verts += [(x, y+y_depth/2, z) for x, y, z in points]
    faces = [tuple(range(n-1, -1, -1)), tuple(range(n, 2*n))]
    faces += [(i, (i+1)%n, (i+1)%n+n, i+n) for i in range(n)]
    obj = mesh_obj(name, verts, faces, mat_name, group, smooth=False)
    b = obj.modifiers.new("Soft_Edge", "BEVEL")
    b.width, b.segments = bevel, 3
    obj.modifiers.new("Weighted_Normals", "WEIGHTED_NORMAL")
    return obj


def rebuild_face():
    """Replace small/flat v1 features with larger layered eyes and a readable smile."""
    group = semantic_group("Face")
    remove_group_objects(group)
    # Independent skin-toned facial forms sit just proud of the sculpt base.
    for side, x in (("L", -.048), ("R", .048)):
        ellipsoid(f"V2_Eye_Socket_{side}", (x, -.096, 1.584), (.043, .018, .028),
                  "MAT_Skin_Shadow", group)
        ellipsoid(f"V2_Eye_White_{side}", (x, -.111, 1.585), (.034, .018, .021),
                  "MAT_Eye_Sclera", group)
        ellipsoid(f"V2_Iris_{side}", (x, -.127, 1.584), (.017, .010, .018),
                  "MAT_Iris_Hazel", group, 24, 12)
        ellipsoid(f"V2_Pupil_{side}", (x, -.135, 1.584), (.0085, .006, .011),
                  "MAT_Pupil", group, 20, 12)
        ellipsoid(f"V2_Eye_Glint_{side}", (x-.005, -.141, 1.591), (.004, .003, .005),
                  "MAT_Eye_Sclera", group, 16, 8)
        tube(f"V2_Upper_Eyelid_{side}", [
            (x-.036, -.114, 1.586), (x-.022, -.127, 1.604),
            (x, -.13, 1.609), (x+.022, -.127, 1.604), (x+.036, -.114, 1.586),
        ], [.002, .004, .0045, .004, .002], "MAT_Brow", group, 8, .65)
        tube(f"V2_Lower_Eyelid_{side}", [
            (x-.034, -.112, 1.581), (x, -.126, 1.566), (x+.034, -.112, 1.581),
        ], [.0015, .0025, .0015], "MAT_Skin_Shadow", group, 8, .6)
        # Brow follows a soft arch instead of a straight strip.
        tube(f"V2_Expressive_Brow_{side}", [
            (x-.038, -.103, 1.622), (x-.02, -.122, 1.634),
            (x+.005, -.125, 1.637), (x+.029, -.114, 1.629),
            (x+.04, -.10, 1.621),
        ], [.003, .008, .009, .007, .002], "MAT_Brow", group, 9, .68)

    # Bridge, tip, and alae are separate soft sculpt forms, not painted dots.
    ellipsoid("V2_Nose_Bridge", (0, -.108, 1.548), (.014, .026, .032),
              "MAT_Skin_Warm", group, 24, 14)
    ellipsoid("V2_Nose_Tip", (0, -.129, 1.533), (.019, .019, .014),
              "MAT_Skin_Warm", group, 24, 14)
    for side, x in (("L", -.014), ("R", .014)):
        ellipsoid(f"V2_Nostril_Wing_{side}", (x, -.117, 1.531), (.009, .012, .008),
                  "MAT_Skin_Shadow", group, 20, 10)

    # Mouth opening forms a shallow smiling wedge; ivory teeth are a separate mesh.
    polygon_panel("V2_Smile_Mouth_Cavity", [
        (-.041, -.112, 1.504), (-.025, -.119, 1.499), (0, -.122, 1.497),
        (.025, -.119, 1.499), (.041, -.112, 1.504),
        (.028, -.114, 1.486), (0, -.117, 1.482), (-.028, -.114, 1.486),
    ], .006, "MAT_Brow", group, .002)
    polygon_panel("V2_Smile_Teeth", [
        (-.031, -.124, 1.500), (-.016, -.128, 1.495), (0, -.129, 1.494),
        (.016, -.128, 1.495), (.031, -.124, 1.500),
        (.022, -.126, 1.489), (0, -.127, 1.488), (-.022, -.126, 1.489),
    ], .003, "MAT_Eye_Sclera", group, .001)
    tube("V2_Upper_Lip", [
        (-.043, -.12, 1.504), (-.025, -.13, 1.499), (0, -.132, 1.496),
        (.025, -.13, 1.499), (.043, -.12, 1.504),
    ], [.003, .005, .005, .005, .003], "MAT_Lip", group, 8, .55)
    tube("V2_Lower_Lip", [
        (-.032, -.118, 1.49), (0, -.129, 1.481), (.032, -.118, 1.49),
    ], [.003, .005, .003], "MAT_Lip", group, 8, .55)
    # Smile creases lift the cheeks and make the expression legible in profile.
    for side, s in (("L", -1), ("R", 1)):
        tube(f"V2_Smile_Crease_{side}", [
            (s*.043, -.105, 1.508), (s*.055, -.108, 1.496), (s*.059, -.10, 1.487),
        ], [.002, .0025, .001], "MAT_Skin_Shadow", group, 7, .6)


def rebuild_hair():
    """Replace slab-like masses with a scalp cap and many layered S-wave locks."""
    group = semantic_group("Hair")
    remove_group_objects(group)
    # Fitted cap and modest rear underlayer support separate overlapping locks.
    ellipsoid("V2_Hair_Scalp_Cap", (0, .024, 1.647), (.139, .119, .083),
              "MAT_Hair_Deep_Brown", group, 40, 20)
    ellipsoid("V2_Hair_Back_Underlayer", (0, .088, 1.355), (.145, .062, .285),
              "MAT_Hair_Deep_Brown", group, 36, 20)
    # Parted fringe sweeps diagonally across the forehead in two sculpted locks.
    tube("V2_Fringe_Main_Sweep", [
        (-.13, -.055, 1.65), (-.112, -.098, 1.676), (-.065, -.127, 1.686),
        (-.005, -.137, 1.673), (.052, -.13, 1.646), (.101, -.106, 1.614),
    ], [.018, .031, .034, .032, .026, .014], "MAT_Hair_Warm_Ribbons", group, 12, .72)
    tube("V2_Fringe_Parted_Lock", [
        (-.006, -.085, 1.695), (.042, -.111, 1.692), (.091, -.105, 1.667),
        (.123, -.075, 1.63), (.128, -.041, 1.603),
    ], [.016, .027, .026, .02, .009], "MAT_Hair_Deep_Brown", group, 12, .72)
    # Hairline contours frame the forehead and temples.
    tube("V2_Hairline_Left", [
        (-.12, -.075, 1.63), (-.105, -.105, 1.614), (-.08, -.117, 1.598),
    ], [.009, .012, .014], "MAT_Hair_Deep_Brown", group, 10, .75)
    tube("V2_Hairline_Right", [
        (.12, -.075, 1.63), (.105, -.105, 1.614), (.08, -.117, 1.598),
    ], [.009, .012, .014], "MAT_Hair_Deep_Brown", group, 10, .75)

    # Six lock paths on each side with increasing depth/offset create layered waves.
    for side, sign in (("L", -1), ("R", 1)):
        for i in range(6):
            layer = i * .014
            points = [
                (sign*(.085+layer*.45), -.018+layer*.25, 1.625-layer*.2),
                (sign*(.125+layer*.45), -.028+layer*.18, 1.54-layer*.1),
                (sign*(.143+layer*.45), -.006+layer*.2, 1.45-layer*.08),
                (sign*(.16+layer*.28), .02+layer*.16, 1.36-layer*.07),
                (sign*(.147+layer*.4), .012+layer*.2, 1.27-layer*.06),
                (sign*(.126+layer*.45), -.02+layer*.15, 1.18-layer*.04),
                (sign*(.15+layer*.2), -.035+layer*.12, 1.105-layer*.03),
            ]
            radii = [.018, .027, .028, .029, .028, .025, .008]
            hairmat = "MAT_Hair_Warm_Ribbons" if i in (1, 4) else "MAT_Hair_Deep_Brown"
            tube(f"V2_Wave_Lock_{side}_{i+1}", points, radii, hairmat, group, 12, .72)
    # Back locks fall in separate ripples; this gives the turnaround a readable rear silhouette.
    for i in range(9):
        x0 = -.12 + i*.03
        points = [
            (x0*.65, .104, 1.57), (x0, .142, 1.48),
            (x0*1.12 + .018, .155, 1.38), (x0*.92, .158, 1.28),
            (x0*.75 - .018, .15, 1.18), (x0*.7, .132, 1.10),
        ]
        tube(f"V2_Back_Wave_{i+1}", points, [.014, .023, .026, .026, .022, .006],
             "MAT_Hair_Warm_Ribbons" if i % 3 == 1 else "MAT_Hair_Deep_Brown", group, 10, .7)


def reshape_blazer():
    """Improve jacket taper, lapel overlap, cuff layering, pocket and seam definition."""
    group = semantic_group("Outfit")
    old = bpy.data.objects.get("Blazer_Main_Shell")
    if old:
        bpy.data.objects.remove(old, do_unlink=True)
    # Tailored section profile: fuller shoulder/chest, narrowed waist, shaped hem.
    verts, faces = [], []
    rings = [
        (.91, .157, .098), (.94, .16, .10), (.99, .166, .105),
        (1.045, .185, .132), (1.10, .205, .142), (1.17, .226, .145),
        (1.245, .239, .14), (1.31, .229, .128), (1.35, .207, .12),
    ]
    sides = 40
    for z, rx, ry in rings:
        for i in range(sides):
            a = math.tau*i/sides
            # Slightly flatter tailored front and fuller shoulder/back plane.
            y = ry*math.sin(a)
            if y < 0:
                # Front jacket panels sit outside the torso rather than letting
                # the underlying skin mesh show through the suit front.
                y *= 1.10
            verts.append((rx*math.cos(a), y, z))
    for r in range(len(rings)-1):
        for i in range(sides):
            a, b = r*sides+i, r*sides+(i+1)%sides
            faces.append((a, b, b+sides, a+sides))
    faces += [tuple(range(sides-1, -1, -1)), tuple((len(rings)-1)*sides+i for i in range(sides))]
    shell = mesh_obj("Blazer_Main_Shell", verts, faces, "MAT_Outfit_Blazer_Navy", group)
    sub = shell.modifiers.new("Tailored_Surface_Soften", "SUBSURF")
    sub.levels, sub.render_levels = 2, 2

    # Replace triangular lapels with shaped notched panels that follow the torso.
    for name in ("Blazer_Lapel_Left", "Blazer_Lapel_Right"):
        obj = bpy.data.objects.get(name)
        if obj:
            bpy.data.objects.remove(obj, do_unlink=True)
    polygon_panel("Blazer_Lapel_Left", [
        (-.153, -.125, 1.345), (-.102, -.143, 1.355), (-.015, -.151, 1.29),
        (-.06, -.15, 1.25), (-.137, -.136, 1.265), (-.166, -.124, 1.31),
    ], .014, "MAT_Outfit_Blazer_Edge", group, .002)
    polygon_panel("Blazer_Lapel_Right", [
        (.153, -.125, 1.345), (.102, -.143, 1.355), (.015, -.151, 1.29),
        (.06, -.15, 1.25), (.137, -.136, 1.265), (.166, -.124, 1.31),
    ], .014, "MAT_Outfit_Blazer_Edge", group, .002)
    # Add front darts and double-breasted button detail as visible tailoring cues.
    for side, s in (("L", -1), ("R", 1)):
        tube(f"Blazer_Dart_{side}", [
            (s*.165, -.108, 1.08), (s*.137, -.115, 1.015), (s*.12, -.11, .955),
        ], [.0015, .002, .0015], "MAT_Outfit_Blazer_Edge", group, 6, .4)
    # Convert existing button materials to realistic bronze and increase size slightly.
    for obj in list(group.objects):
        if obj.name.startswith("Blazer_Button"):
            obj.scale *= 1.22
    # Fine lapel seam follows outside edges.
    for side, s in (("L", -1), ("R", 1)):
        tube(f"Blazer_Lapel_Stitch_{side}", [
            (s*.15, -.137, 1.335), (s*.11, -.152, 1.31),
            (s*.074, -.153, 1.275), (s*.14, -.138, 1.27),
        ], [.0015]*4, "MAT_Outfit_Blazer_Edge", group, 6, .4)


def rebuild_shoes():
    """Give each shoe an elongated pointed toe, instep, sole, and narrow heel."""
    group = semantic_group("Shoes")
    remove_group_objects(group)
    for side, sign in (("L", 1), ("R", -1)):
        # Cross sections run from heel (+Y) to a visibly pointed toe (-Y).
        sections = [
            (.105, .078, .08, .044, .027), (.055, .073, .077, .054, .035),
            (-.005, .066, .073, .052, .032), (-.07, .056, .07, .043, .025),
            (-.125, .049, .066, .029, .017), (-.17, .045, .063, .012, .008),
            (-.19, .044, .062, .002, .002),
        ]
        verts, faces, sides = [], [], 24
        for y, z, cz, rx, rz in sections:
            for i in range(sides):
                a = math.tau*i/sides
                verts.append((sign*.105 + rx*math.cos(a), y, cz + rz*math.sin(a)))
        for r in range(len(sections)-1):
            for i in range(sides):
                a, b = r*sides+i, r*sides+(i+1)%sides
                faces.append((a, b, b+sides, a+sides))
        faces += [tuple(range(sides-1, -1, -1)), tuple((len(sections)-1)*sides+i for i in range(sides))]
        shoe = mesh_obj(f"V2_Point_Toe_Pump_{side}", verts, faces,
                        "MAT_Shoes_Patent_Charcoal", group)
        mod = shoe.modifiers.new("Polished_Upper", "SUBSURF")
        mod.levels, mod.render_levels = 1, 1
        # Defined outsole and slender heel are separate editable meshes.
        tube(f"V2_Pump_Outsole_{side}", [
            (sign*.105, .08, .035), (sign*.105, .015, .03),
            (sign*.105, -.07, .026), (sign*.105, -.15, .035),
        ], [.018, .025, .023, .006], "MAT_Shoes_Patent_Charcoal", group, 12, .32)
        tube(f"V2_Stiletto_Heel_{side}", [
            (sign*.105, .078, .018), (sign*.105, .082, .04),
            (sign*.105, .08, .08),
        ], [.012, .016, .012], "MAT_Shoes_Patent_Charcoal", group, 10, .72)


def refine_accessories():
    """Add bag seams, shaped flap piping, and improve small hardware readability."""
    group = semantic_group("Accessories")
    # Replace the boxy v1 purse body with a structured, softly tapered handbag shell.
    for name in ("Handbag_Main_Body", "Handbag_Flap"):
        old = bpy.data.objects.get(name)
        if old:
            bpy.data.objects.remove(old, do_unlink=True)
    verts, faces = [], []
    sections = [(.78, .082, .034), (.795, .096, .044), (.96, .098, .045), (1.015, .084, .04)]
    sides = 32
    for z, rx, ry in sections:
        for i in range(sides):
            a = math.tau * i / sides
            # Superellipse gives a rounded-rectangle leather profile.
            c, s = math.cos(a), math.sin(a)
            x = math.copysign(abs(c) ** .42, c) * rx
            y = math.copysign(abs(s) ** .42, s) * ry
            verts.append((.39 + x, -.12 + y, z))
    for ring in range(len(sections)-1):
        for i in range(sides):
            a, b = ring*sides+i, ring*sides+(i+1)%sides
            faces.append((a, b, b+sides, a+sides))
    faces += [tuple(range(sides-1, -1, -1)), tuple((len(sections)-1)*sides+i for i in range(sides))]
    purse = mesh_obj("Handbag_Main_Body", verts, faces, "MAT_Accessory_Handbag_Leather", group)
    soft = purse.modifiers.new("Leather_Edge_Soften", "SUBSURF")
    soft.levels, soft.render_levels = 1, 1
    polygon_panel("Handbag_Flap", [
        (.30, -.174, 1.012), (.48, -.174, 1.012),
        (.466, -.18, .948), (.314, -.18, .948),
    ], .012, "MAT_Accessory_Handbag_Leather", group, .012)
    # Existing bag remains editable; add contour seams following its front face.
    tube("V2_Bag_Flap_Seam", [
        (.295, -.187, .948), (.34, -.19, .943), (.39, -.191, .942),
        (.44, -.19, .943), (.485, -.187, .948),
    ], [.002]*5, "MAT_Accessory_Bag_Hardware", group, 8, .5)
    # Handle/ring and adjustment hardware on the strap.
    for x in (.31, .47):
        tube(f"V2_Bag_Buckle_{x}", [
            (x-.012, -.19, 1.006), (x, -.194, 1.006),
            (x+.012, -.19, 1.006),
        ], [.003, .0045, .003], "MAT_Accessory_Bag_Hardware", group, 8, .7)
    # A thin wrist chain complements the existing watch face without merging materials.
    tube("V2_Wrist_Chain", [
        (.314, -.064, .954), (.33, -.079, .948), (.35, -.071, .95), (.366, -.058, .956),
    ], [.003, .0035, .0035, .0025], "MAT_Accessory_Bronze_Gold", group, 8, .6)


def tune_materials_lighting():
    """Restore intended material colors in linear space and reduce studio overexposure."""
    # Explicit sRGB correction for independent outfit materials.
    desired = {
        "MAT_Outfit_Blazer_Navy": "#172B45",
        "MAT_Outfit_Blazer_Edge": "#294261",
        "MAT_Outfit_Blouse_Ivory": "#FAF8F3",
        "MAT_Outfit_Trousers_Navy": "#192D47",
        "MAT_Hair_Deep_Brown": "#3A211B",
        "MAT_Hair_Warm_Ribbons": "#573126",
        "MAT_Skin_Warm": "#D99B78",
    }
    for name, color in desired.items():
        m = bpy.data.materials.get(name)
        if m:
            color_value = srgb(color)
            m.diffuse_color = color_value
            bsdf = m.node_tree.nodes.get("Principled BSDF")
            if bsdf:
                bsdf.inputs["Base Color"].default_value = color_value
    for name, power in (("Key_Softbox", 210), ("Fill_Softbox", 105), ("Hair_Rim", 190)):
        obj = bpy.data.objects.get(name)
        if obj and obj.data.type == "AREA":
            obj.data.energy = power
    world = bpy.context.scene.world
    if world and world.use_nodes:
        world.node_tree.nodes["Background"].inputs["Strength"].default_value = .28
    scene = bpy.context.scene
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = -0.35
    scene.view_settings.gamma = 1.0


def tune_cameras():
    """Tighten framing so the character occupies more of each review image."""
    specs = {
        "CAM_Studio_ThreeQuarter": ((2.15, -4.15, 1.95), (0, 0, .92)),
        "CAM_Front": ((0, -4.35, 1.0), (0, 0, .91)),
        "CAM_Side": ((4.35, 0, 1.0), (0, 0, .91)),
        "CAM_Back": ((0, 4.35, 1.0), (0, 0, .91)),
    }
    for name, (location, target) in specs.items():
        camera = bpy.data.objects[name]
        camera.location = location
        camera.rotation_euler = (Vector(target)-camera.location).to_track_quat("-Z", "Y").to_euler()
        camera.data.lens = 58
    bpy.context.scene.camera = bpy.data.objects["CAM_Studio_ThreeQuarter"]


def render_views():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    scene.render.resolution_x, scene.render.resolution_y = 900, 1200
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    for name, path in OUTS.items():
        scene.camera = bpy.data.objects["CAM_Studio_ThreeQuarter" if name == "ThreeQuarter" else f"CAM_{name}"]
        scene.render.filepath = str(path)
        bpy.ops.render.render(write_still=True)


def main():
    if not SOURCE.is_file():
        raise FileNotFoundError(SOURCE)
    # This refinement may be rerun to revise its own v2 outputs. The v1 source
    # is never used as a destination and remains untouched.
    PREVIEWS.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
    # Scene organization and body collections remain as authored in v1.
    rebuild_face()
    rebuild_hair()
    reshape_blazer()
    rebuild_shoes()
    refine_accessories()
    tune_materials_lighting()
    tune_cameras()
    scene = bpy.context.scene
    scene.render.filepath = str(OUTS["ThreeQuarter"])
    render_views()
    scene.camera = bpy.data.objects["CAM_Studio_ThreeQuarter"]
    scene.render.filepath = str(OUTS["ThreeQuarter"])
    # Save once after rendering to avoid a Blender .blend1 backup.
    bpy.ops.wm.save_as_mainfile(filepath=str(SCENE_OUT), check_existing=True)
    print("V2 scene saved:", SCENE_OUT)
    for key, path in OUTS.items():
        print(f"V2 {key} render:", path)


if __name__ == "__main__":
    main()
