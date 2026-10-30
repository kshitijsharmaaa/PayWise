"""Guarded Blender 5.2.3 workflow for PayWise professional characters.

Artist-assisted import, rig, animation, validation, and export pipeline.
This is not a procedural character generator and will not make primitive dolls.
No scene mutation occurs without the explicit --build-and-export opt-in.
All operations are local; no installs, network calls, or image uploads.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Iterable

import bpy
from mathutils import Vector

PROJECT_ROOT = Path(__file__).resolve().parent.parent
REFERENCE_DIR = Path(r"C:\Users\hp\Downloads\minor2")
OUTPUT_DIR = PROJECT_ROOT / "frontend" / "public" / "characters"
ASSET_BLEND_PATH = {
    "female": PROJECT_ROOT / "blender_character_work" / "assets" / "female_source.blend",
    "male": PROJECT_ROOT / "blender_character_work" / "assets" / "male_source.blend",
}

CHARACTERS = {
    "female": {
        "collection": "PW_Female_Professional",
        "source_collection": "CHARACTER_ASSET",
        "armature": "Female_Professional_Rig",
        "action": "walk",
        "output": OUTPUT_DIR / "female-professional.glb",
        "height": 1.70,
        "bag_bone": "hand.L",
    },
    "male": {
        "collection": "PW_Male_Professional",
        "source_collection": "CHARACTER_ASSET",
        "armature": "Male_Professional_Rig",
        "action": "walk",
        "output": OUTPUT_DIR / "male-professional.glb",
        "height": 1.74,
        "bag_bone": "hand.L",
    },
}

# From frontend/src/login.css. Only these are used for clothing.
PAYWISE_CLOTHING = {
    "PW_Clothing_Ink": "#302D29",
    "PW_Clothing_Ivory": "#FAF8F3",
    "PW_Clothing_Beige": "#F2EBDD",
    "PW_Clothing_Terracotta": "#9A5545",
    "PW_Clothing_Bronze": "#B58B63",
}
OTHER_COLORS = {
    "MAT_SKIN": ("Skin", "#B87754"),
    "MAT_FACE": ("FaceFeatures", "#30211C"),
    "MAT_HAIR": ("Hair", "#2D1B17"),
    "MAT_SHOES": ("Shoes", "#171615"),
    "MAT_ACCESSORY": ("Accessory", "#211C19"),
}
REQUIRED_MATERIALS = set(OTHER_COLORS) | {"MAT_OUTFIT"}

# Blender Z-up, -Y-forward source convention maps to glTF Y-up, +Z-forward.
# Fit these landmarks manually to each sculpt before binding.
JOINTS = {
    "root": (0.0, 0.0, 0.88), "pelvis": (0.0, 0.0, 0.91),
    "spine": (0.0, 0.0, 1.05), "chest": (0.0, 0.0, 1.25),
    "neck": (0.0, 0.0, 1.43), "head": (0.0, 0.0, 1.55),
    "shoulder.L": (0.105, 0.0, 1.34), "elbow.L": (0.245, 0.0, 1.13),
    "wrist.L": (0.285, 0.0, 0.94), "hand.L": (0.29, 0.035, 0.88),
    "shoulder.R": (-0.105, 0.0, 1.34), "elbow.R": (-0.245, 0.0, 1.13),
    "wrist.R": (-0.285, 0.0, 0.94), "hand.R": (-0.29, 0.035, 0.88),
    "hip.L": (0.095, 0.0, 0.91), "knee.L": (0.10, 0.0, 0.51),
    "ankle.L": (0.10, 0.0, 0.09), "foot.L": (0.10, 0.12, 0.045),
    "hip.R": (-0.095, 0.0, 0.91), "knee.R": (-0.10, 0.0, 0.51),
    "ankle.R": (-0.10, 0.0, 0.09), "foot.R": (-0.10, 0.12, 0.045),
}
BONE_LINKS = [
    ("root", "pelvis", False), ("pelvis", "spine", True),
    ("spine", "chest", True), ("chest", "neck", True),
    ("neck", "head", True), ("chest", "shoulder.L", False),
    ("shoulder.L", "elbow.L", True), ("elbow.L", "wrist.L", True),
    ("wrist.L", "hand.L", True), ("chest", "shoulder.R", False),
    ("shoulder.R", "elbow.R", True), ("elbow.R", "wrist.R", True),
    ("wrist.R", "hand.R", True), ("pelvis", "hip.L", False),
    ("hip.L", "knee.L", True), ("knee.L", "ankle.L", True),
    ("ankle.L", "foot.L", True), ("pelvis", "hip.R", False),
    ("hip.R", "knee.R", True), ("knee.R", "ankle.R", True),
    ("ankle.R", "foot.R", True),
]
FRAME_START, FRAME_MID, FRAME_REPEAT, FPS = 1, 13, 25, 24


# Materials

def hex_rgba(value: str):
    """Convert six-digit sRGB hex into Blender RGBA."""
    value = value.lstrip("#")
    if len(value) != 6:
        raise ValueError(f"Invalid hex color: {value}")
    return tuple(int(value[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1.0,)


def make_material(name: str, color: str, roughness: float = 0.55):
    """Create/reuse a Principled material by stable semantic name."""
    material = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    material.diffuse_color = hex_rgba(color)
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    if shader:
        shader.inputs["Base Color"].default_value = hex_rgba(color)
        shader.inputs["Roughness"].default_value = roughness
    return material


def create_materials():
    """Create distinct outfit and non-outfit materials; never tint skin with brand colors."""
    materials = {name: make_material(name, color) for name, color in PAYWISE_CLOTHING.items()}
    for semantic, (label, color) in OTHER_COLORS.items():
        materials[semantic] = make_material(semantic, color)
    materials["MAT_OUTFIT"] = make_material(
        "MAT_OUTFIT", PAYWISE_CLOTHING["PW_Clothing_Ink"]
    )
    return materials


def add_material_choices(meshes: Iterable, materials: dict) -> None:
    """Append only relevant semantic slots, preserving actual source assignments."""
    for obj in meshes:
        if obj.type != "MESH":
            continue
        names = {slot.material.name for slot in obj.material_slots if slot.material}
        lower = obj.name.lower()
        if any(token in lower for token in ("eye", "brow", "nose", "lip", "smile", "nostril")):
            semantic = "MAT_FACE"
        elif any(token in lower for token in ("hair", "scalp", "fringe", "wave", "lock", "bang")):
            semantic = "MAT_HAIR"
        elif any(token in lower for token in ("shoe", "pump", "heel", "sole")):
            semantic = "MAT_SHOES"
        elif any(token in lower for token in ("bag", "briefcase", "watch", "earring", "bracelet", "strap", "buckle", "clasp")):
            semantic = "MAT_ACCESSORY"
        elif any(token in lower for token in ("skin", "head", "neck", "ear", "hand", "finger", "ankle")):
            semantic = "MAT_SKIN"
        else:
            semantic = "MAT_OUTFIT"
        material = materials[semantic]
        if material.name not in names:
            obj.data.materials.append(material)
            names.add(material.name)
        if semantic == "MAT_OUTFIT":
            for color_name in PAYWISE_CLOTHING:
                palette_material = materials[color_name]
                if palette_material.name not in names:
                    obj.data.materials.append(palette_material)
                    names.add(palette_material.name)


# Reference staging and authored source intake

def stage_references():
    """Load local references as image empties, skipping files that are absent."""
    files = ["d models.png", "3d model.jpg"] + [f"3d model {i}.jpg" for i in range(1, 6)]
    created = []
    for filename in files:
        path = REFERENCE_DIR / filename
        if not path.is_file():
            print(f"[reference] not found: {path}")
            continue
        image = bpy.data.images.load(str(path), check_existing=True)
        empty = bpy.data.objects.new(f"REF_{path.stem}", None)
        empty.empty_display_type = "IMAGE"
        empty.data = image
        empty.empty_display_size = 1.7
        empty.hide_render = True
        bpy.context.scene.collection.objects.link(empty)
        created.append(empty)
    return created


def import_character_collection(key: str):
    """Append authored CHARACTER_ASSET objects; fail rather than invent stand-ins."""
    config = CHARACTERS[key]
    source = Path(ASSET_BLEND_PATH[key])
    if not source.is_file():
        raise FileNotFoundError(
            f"Required artist-authored asset is missing: {source}. "
            "Model and review this character first; no placeholder is generated."
        )
    with bpy.data.libraries.load(str(source), link=False) as (source_data, target_data):
        if config["source_collection"] not in source_data.collections:
            raise ValueError(f"{source} needs collection {config['source_collection']}")
        target_data.collections = [config["source_collection"]]
    imported = next((c for c in target_data.collections if c), None)
    if imported is None:
        raise RuntimeError(f"Could not append collection from {source}")

    destination = bpy.data.collections.new(config["collection"])
    destination["PAYWISE_FORWARD"] = "-Y"
    destination["PAYWISE_FLOOR_Z"] = 0.0
    bpy.context.scene.collection.children.link(destination)
    objects = []
    for source_obj in list(imported.objects):
        obj = source_obj.copy()
        if source_obj.data:
            obj.data = source_obj.data.copy()
        destination.objects.link(obj)
        objects.append(obj)
    if not any(obj.type == "MESH" for obj in objects):
        raise ValueError(f"No authored meshes in {source}")
    return destination, objects


# Humanoid armature and skinning

def create_armature(name: str, collection):
    """Build editable human bone landmarks; tune coordinates for the sculpt."""
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.object.armature_add(enter_editmode=True)
    armature = bpy.context.object
    armature.name = name
    armature.data.name = name + "_Data"
    edit = armature.data.edit_bones
    edit.remove(edit[0])
    for bone_name, point in JOINTS.items():
        bone = edit.new(bone_name)
        bone.head = point
        bone.tail = (point[0], point[1], point[2] + 0.035)
    for parent_name, child_name, connected in BONE_LINKS:
        parent, child = edit[parent_name], edit[child_name]
        child.parent = parent
        child.use_connect = connected and (parent.tail - child.head).length < 1e-5
    bpy.ops.object.mode_set(mode="OBJECT")
    for old in list(armature.users_collection):
        old.objects.unlink(armature)
    collection.objects.link(armature)
    armature.show_in_front = True
    armature.display_type = "WIRE"
    return armature


def bind_skin(meshes: Iterable, armature) -> None:
    """Bind all authored meshes with normalized joint-distance skin weights.

    This deterministic fallback avoids Blender heat-weight failures on small
    disconnected face, hair, button, and accessory meshes. It is genuine
    armature skinning, but an artist should still refine weights around joints.
    """
    meshes = [obj for obj in meshes if obj.type == "MESH"]
    if not meshes:
        raise ValueError("No authored mesh objects to bind")
    rest_points = {
        bone.name: armature.matrix_world @ bone.head_local
        for bone in armature.data.bones
    }
    for obj in meshes:
        for group in list(obj.vertex_groups):
            obj.vertex_groups.remove(group)
        groups = {name: obj.vertex_groups.new(name=name) for name in rest_points}
        rigid = obj.get("IS_RIGID_ACCESSORY") is True
        fixed_bone = str(obj.get("ATTACH_BONE", "hand.L")) if rigid else None
        for vertex in obj.data.vertices:
            if fixed_bone in groups:
                groups[fixed_bone].add([vertex.index], 1.0, "REPLACE")
                continue
            point = obj.matrix_world @ vertex.co
            nearest = sorted(
                ((point - rest).length, name) for name, rest in rest_points.items()
            )[:4]
            raw = [(name, 1.0 / max(distance, 0.035) ** 3) for distance, name in nearest]
            total = sum(weight for _, weight in raw)
            for name, weight in raw:
                normalized = weight / total
                if normalized > 1e-4:
                    groups[name].add([vertex.index], normalized, "REPLACE")
        modifier = obj.modifiers.new("PayWise_Humanoid_Skin", "ARMATURE")
        modifier.object = armature
        modifier.use_deform_preserve_volume = True


def attach_accessories(objects: Iterable, armature, default_bone: str):
    """Validate and reserve the requested bone attachment for rigid accessories.

    Rigid accessories are weighted 100% to their attachment bone by bind_skin;
    using an armature modifier keeps their world-space bind position intact.
    """
    names = set(armature.data.bones.keys())
    for obj in objects:
        if obj.type != "MESH" or obj.get("IS_RIGID_ACCESSORY") is not True:
            continue
        bone = str(obj.get("ATTACH_BONE", default_bone))
        if bone not in names:
            raise ValueError(f"{obj.name} requests missing attachment bone {bone}")
        if not any(g.name == bone for g in obj.vertex_groups):
            raise ValueError(f"{obj.name} has no skin weights for attachment bone {bone}")
    # Deforming bag straps must be authored/skinned instead of rigid-parented.


# Looping skeletal walk action

def key_rotation(pose_bone, frame: int, rotation) -> None:
    pose_bone.rotation_mode = "XYZ"
    pose_bone.rotation_euler = rotation
    pose_bone.keyframe_insert(data_path="rotation_euler", frame=frame, group=pose_bone.name)


def action_fcurves(action):
    """Return F-curves across both legacy and Blender 5.2 layered actions."""
    if hasattr(action, "fcurves"):
        return list(action.fcurves)
    curves = []
    for layer in action.layers:
        for strip in layer.strips:
            for channelbag in strip.channelbags:
                curves.extend(channelbag.fcurves)
    return curves


def create_walk_action(armature, name: str = "walk"):
    """Create a looping gait block; foot contact, balance, carry pose need polish."""
    action = bpy.data.actions.new(name)
    armature.animation_data_create()
    armature.animation_data.action = action
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end, scene.render.fps = FRAME_START, FRAME_REPEAT - 1, FPS
    poses = {
        FRAME_START: (0.32, -0.32, -0.18, 0.18),
        FRAME_MID: (-0.32, 0.32, 0.18, -0.18),
        FRAME_REPEAT: (0.32, -0.32, -0.18, 0.18),
    }
    for frame, (left_leg, right_leg, left_arm, right_arm) in poses.items():
        key_rotation(armature.pose.bones["hip.L"], frame, (left_leg, 0, 0))
        key_rotation(armature.pose.bones["hip.R"], frame, (right_leg, 0, 0))
        key_rotation(armature.pose.bones["shoulder.L"], frame, (left_arm, 0, 0))
        key_rotation(armature.pose.bones["shoulder.R"], frame, (right_arm, 0, 0))
        bend = 0.13 if frame == FRAME_MID else 0.04
        key_rotation(armature.pose.bones["knee.L"], frame, (bend if left_leg < 0 else 0.035, 0, 0))
        key_rotation(armature.pose.bones["knee.R"], frame, (bend if right_leg < 0 else 0.035, 0, 0))
        key_rotation(armature.pose.bones["ankle.L"], frame, (-left_leg*.28, 0, 0))
        key_rotation(armature.pose.bones["ankle.R"], frame, (-right_leg*.28, 0, 0))
        key_rotation(armature.pose.bones["pelvis"], frame, (0, 0, 0.025 if frame == FRAME_MID else -0.025))
        key_rotation(armature.pose.bones["chest"], frame, (0, 0, -0.015 if frame == FRAME_MID else 0.015))
    for curve in action_fcurves(action):
        for point in curve.keyframe_points:
            point.interpolation = "BEZIER"
        cycle = curve.modifiers.new("CYCLES")
        cycle.mode_before = cycle.mode_after = "REPEAT"
    action.use_fake_user = True
    return action


# Validation and export

def validate_character(key: str, objects: list, armature) -> list[str]:
    """Check mesh/material/rig/action/origin/export conditions before writing."""
    errors = []
    meshes = [obj for obj in objects if obj.type == "MESH"]
    if not meshes:
        errors.append("no mesh geometry")
    if armature is None or armature.type != "ARMATURE":
        errors.append("missing armature")
    names = {
        slot.material.name for obj in meshes for slot in obj.material_slots if slot.material
    }
    missing = REQUIRED_MATERIALS - names
    if missing:
        errors.append("missing semantic material groups: " + ", ".join(sorted(missing)))
    if not any(name.startswith("PW_Clothing_") for name in names):
        errors.append("missing separate PayWise outfit material")
    if not (names - {n for n in names if n.startswith("PW_Clothing_")}):
        errors.append("no separate skin/face/hair/shoe/accessory material")
    if armature and armature.animation_data and armature.animation_data.action:
        action = armature.animation_data.action
        if action.name.split(".", 1)[0] != CHARACTERS[key]["action"]:
            errors.append("active skeletal action is not named walk")
        if not any(mod.type == "CYCLES" for fc in action_fcurves(action) for mod in fc.modifiers):
            errors.append("walk action is not set to repeat")
    else:
        errors.append("missing skeletal action")

    output = Path(CHARACTERS[key]["output"])
    if output.exists():
        errors.append(f"export destination exists; refusing overwrite: {output}")
    if output.parent != OUTPUT_DIR:
        errors.append(f"unexpected export directory: {output.parent}")
    character_collection = bpy.data.collections.get(CHARACTERS[key]["collection"])
    if not character_collection or character_collection.get("PAYWISE_FORWARD") != "-Y":
        errors.append("source facing metadata must be Blender -Y (glTF export maps it to +Z)")
    if not character_collection or abs(float(character_collection.get("PAYWISE_FLOOR_Z", 999.0))) > 1e-4:
        errors.append("source floor metadata must place the character at Z=0")
    for obj in meshes:
        if not any(mod.type == "ARMATURE" and mod.object == armature for mod in obj.modifiers):
            errors.append(f"{obj.name} is not skinned to the character armature")
    min_z = min((obj.matrix_world.translation.z for obj in meshes), default=0.0)
    if abs(min_z) > 0.15:
        print(f"[review] {key}: verify floor-level origin (object-origin min Z {min_z:.3f})")
    print(f"[review] {key}: inspect silhouette, face, topology, weights, orientation, and gait.")
    return errors


def export_glb(key: str, objects: list, armature) -> Path:
    """Export selected character as embedded-material animated GLB; never overwrite."""
    output = Path(CHARACTERS[key]["output"])
    if output.exists():
        raise FileExistsError(f"Refusing to overwrite {output}")
    output.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in [*objects, armature]:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = armature
    # Blender datablock names are global, while each GLB has its own namespace.
    # Normalize Blender's walk.001 collision back to walk for this export.
    armature.animation_data.action.name = CHARACTERS[key]["action"]
    bpy.ops.export_scene.gltf(
        filepath=str(output), export_format="GLB", use_selection=True,
        export_materials="EXPORT", export_animations=True, export_skins=True,
        export_yup=True,
    )
    return output


# Character construction and orchestration

def construct_character(key: str, materials: dict):
    """Import a sculpted character, preserve design, fit a rig, and block its walk."""
    config = CHARACTERS[key]
    collection, objects = import_character_collection(key)
    meshes = [obj for obj in objects if obj.type == "MESH"]
    add_material_choices(meshes, materials)
    points = [
        (obj.matrix_world @ Vector(corner)).z
        for obj in meshes for corner in obj.bound_box
    ]
    height = max(points) - min(points) if points else 0.0
    if height <= 1e-5:
        raise ValueError(f"{key} meshes have no measurable height")
    factor = config["height"] / height
    for obj in objects:
        obj.scale *= factor
    armature = create_armature(config["armature"], collection)
    bind_skin(meshes, armature)
    attach_accessories(objects, armature, config["bag_bone"])
    create_walk_action(armature, config["action"])
    return objects, armature


def run_pipeline() -> None:
    """Build both from authored inputs, validate all, then export both GLBs."""
    if bpy.app.version[:3] != (5, 2, 3):
        raise RuntimeError(f"Requires Blender 5.2.3; found {bpy.app.version_string}")
    existing = [str(cfg["output"]) for cfg in CHARACTERS.values() if Path(cfg["output"]).exists()]
    if existing:
        raise FileExistsError("Refusing to overwrite: " + ", ".join(existing))
    for source in ASSET_BLEND_PATH.values():
        if not source.is_file():
            raise FileNotFoundError(f"Prepare and review authored source asset first: {source}")
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    stage_references()
    materials = create_materials()
    built = {key: construct_character(key, materials) for key in CHARACTERS}
    errors = {
        key: validate_character(key, objects, armature)
        for key, (objects, armature) in built.items()
    }
    errors = {key: value for key, value in errors.items() if value}
    if errors:
        raise RuntimeError("Validation failed; nothing exported: " + repr(errors))
    existing = [str(cfg["output"]) for cfg in CHARACTERS.values() if Path(cfg["output"]).exists()]
    if existing:
        raise FileExistsError("Refusing to overwrite: " + ", ".join(existing))
    for key, (objects, armature) in built.items():
        print(f"[export] {export_glb(key, objects, armature)}")


def opt_in_requested() -> bool:
    """Parse only Blender arguments after --. Default invocation is a no-op."""
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--build-and-export", action="store_true",
        help="explicitly build from authored assets, validate, and export both GLBs",
    )
    return parser.parse_args(args).build_and_export


if __name__ == "__main__":
    print(f"PayWise workflow | Blender {bpy.app.version_string}")
    if opt_in_requested():
        run_pipeline()
    else:
        print("No changes made. Review the workflow and authored assets first.")
