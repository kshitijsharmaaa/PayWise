"""Create a clean manual-modeling copy of the female v3 Blender scene.

Run with Blender 5.2.x:
  blender.exe --background --python prepare_female_manual_work.py

This only reorganizes and annotates a copy of v3. It does not alter character
geometry, create a rig, animate, or export a model. Existing source and output
files are checked before saving.
"""
from pathlib import Path
import bpy

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / "blender_character_work"
SOURCE = WORK / "scenes" / "female-professional-review-v3.blend"
OUTPUT = WORK / "scenes" / "female-professional-manual-work.blend"
GUIDE = WORK / "FEMALE_MANUAL_MODELING_GUIDE.md"

GUIDE_TEXT = r'''# Female character: manual modelling work guide

This is an artist-facing plan for `female-professional-manual-work.blend`, copied from v3. The main turnaround `REF_00_d models` is the design authority. Supplementary renders are secondary cues. The scene is still a procedural prototype; no likeness claim is made.

## Scene organization

- `CHARACTER_Female` is the parent of the existing `CHAR_Female_*` groups. Keep skin, face, hair, outfit, shoes and accessories as separate editable groups/material domains.
- `REFERENCE_Guides` contains the main turnaround and six supplementary images. Keep this collection visible in the Outliner; its images remain linked to the local reference folder. In a second editor area choose Image Editor from the editor-type menu, then choose `d models.png` in the image selector. Zoom/pan to the front, profile, and rear figures while keeping the 3D View open. The turnaround object is named `REF_00_d models`.
- `STUDIO` contains the lights, ground and review cameras. Select `CAM_Front`, `CAM_Side`, or `CAM_Back` in the Outliner and use Numpad 0 for the corresponding review framing; exit camera view with Numpad 0 again.
- `MANUAL_MODELING_NOTES` is an in-file text datablock with this guide's priority object list and workflow.

## Existing parts to inspect

Use Outliner search with these exact names/prefixes. Confirm the object in the viewport before editing; do not infer that nearby parts are duplicates from names alone.

| Area | Existing objects / group | Action |
|---|---|---|
| Head and skin | `CHAR_Female_Skin`, `Head_Sculpt_Base` | Preserve as the head/skin base. Sculpt facial planes and proportions in Sculpt Mode; keep a backup duplicate in a hidden collection before destructive remeshing. |
| Eyes and expression | `CHAR_Female_Face`, `V2_Eye_*`, `V2_Eyelid_*`, `V2_Brow_*`, `V2_Nose_*`, `V2_Lip_*`, `V2_Smile_*` | Reposition/reshape as a coordinated set. Merge overlapping eye components only after confirming the intended eye socket construction. Do not add more decorative spheres. |
| Hair | `CHAR_Female_Hair`, `V3_Scalp_Cap_Fitted`, `V3_Back_Wave_Lock_*`, `V3_Side_Lock_*`, `V3_Fringe_*` | Reshape the scalp cap into a hairline shell, then sculpt/braid overlapping lock surfaces into a connected layered hairstyle. Remove any lock that floats or clips after reshaping. |
| Blazer | `CHAR_Female_Outfit`, `Blazer_Main_Shell`, `Blazer_Sleeve_*`, `V3_Lapel_*`, pocket/dart/stitch objects | Edit shell and sleeves for one coherent tailored fit. Rebuild lapels as surfaces that sit on the shell; remove obsolete trim pieces that float or intersect. Keep blazer material independent. |
| Blouse / trousers | `CHAR_Female_Outfit`, `Blouse_*`, `Trouser_*` | Refine garment silhouette and intersections at collar, waist, crotch, knees and hems. Join garment panels only when the seam/topology supports it; keep blouse and trousers separately material-editable. |
| Shoes | `CHAR_Female_Shoes`, `V2_Point_Toe_Pump_*`, `V2_Pump_Outsole_*`, `V2_Stiletto_Heel_*` | The two shoe sets are distinct, not coincident duplicates. Their front/back extents overlap by about 0.035 scene units along the profile axis, so the side projection can show doubled toe/sole edges. Stagger or reposition the feet naturally, then refine upper/sole/heel as a coherent pump. Heel-to-upper and heel-to-sole surface intersections are attachment overlaps to review, not duplicate shoes. |
| Handbag | `CHAR_Female_Accessories`, `Handbag_Main_Body`, `Handbag_Flap`, `Handbag_Shoulder_Strap`, `Bag_Strap_Ring_*`, `V2_Bag_Buckle_*`, `V2_Bag_Flap_*` | Reshape the body to a soft structured silhouette and arc the strap over the shoulder. The `Bag_Strap_Ring_0.31/0.47` objects intersect their respective `V2_Bag_Buckle_0.31/0.47` objects at nearly the same positions; inspect in Edit Mode and retain one clean hardware design per strap attachment. |

## Manual likeness pass

1. In the front orthographic view, align the head against the front figure on the turnaround. Sculpt head width, jaw taper, cheek fullness, chin, eye line and mouth height first. Use side orthographic against the side figure to refine forehead, nose bridge/tip, lips, chin and back of skull. Compare the same landmarks in three-quarter view before moving on.
2. Shape each eye as an almond opening, not a circular insert. Adjust inner/outer corners, upper and lower lids, iris scale and gaze together. Make brows follow the brow ridge. Shape the nose bridge and tip into the face; place nostrils and smile corners only after profile is right. Keep the friendly closed/open smile restrained to the reference.
3. Replace the visible cap-and-tube look by sculpting a cap with a clean side part and hairline, then reshape the lock meshes into broad tapered ribbons with alternating wave bends. Locks should overlap and tuck into the cap; inspect front, side and back, remove floating tips, and avoid repeated parallel tubes. A manual retopology pass is appropriate if the locks remain disconnected.
4. Refine the blazer with proportional editing/sculpting of the torso shell, armholes, waist and hem. Make sleeve volume flow into shoulder and cuff. Reshape lapels as broad folded panels that visibly sit over the blouse; check chest, side seam and back silhouette. Correct trouser drape and leg spacing before adding folds.
5. For each pointed pump, use one coherent shoe upper with a narrow toe taper, visible opening/vamp, thin sole and a heel placed under the heel seat. Inspect front and side orthographic; separate the feet enough in depth that the side view does not read as two superimposed shoes.
6. Soften the handbag outline, round lower corners and taper the top slightly. Curve the strap with a continuous sweep from bag hardware to shoulder. Put rings/buckles at the actual strap ends, align flap and clasp, then inspect from front and side for clipping.

## Review discipline

## Geometry audit findings

- The scene has separate mesh objects and material families for skin, face, hair, outfit, shoes, and accessories. The audit found no left/right shoe pair occupying the same 3D location. It did find the expected intersections where each heel meets its pump and outsole, plus the side-view silhouette overlap described above.
- Each handbag strap ring intersects a second buckle object at the same attachment point. These are likely redundant hardware layers; simplify each pair during the manual pass.
- The reference sheet and all six supplementary image paths resolve locally in this environment. The images remain external linked references, so keep the source folder available when opening the scene.

Keep material slots independent: skin/face, hair, blazer, blouse, trousers, shoes, and metal/leather accessories. Use neutral material preview and the existing studio render to judge form before changing colors. Save iterations under new versioned filenames. Record each significant sculpt or topology change, then render front, side, back and three-quarter comparisons against the turnaround. The side/back turnaround views should guide silhouette; supplementary images must not override them.

The scene is not rigged or animated and is not ready for GLB export. A human Blender artist still needs to sculpt/refit the facial forms, connect and refine the hair, tailor garment surfaces, rebuild the shoes and adjust the bag hardware after inspecting the result at full resolution.
'''

def collection_by_name(name):
    return bpy.data.collections.get(name)

if not SOURCE.is_file():
    raise FileNotFoundError(f"Source scene missing: {SOURCE}")
if OUTPUT.exists():
    raise FileExistsError(f"Refusing to overwrite: {OUTPUT}")
if GUIDE.exists():
    raise FileExistsError(f"Refusing to overwrite: {GUIDE}")

bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
scene = bpy.context.scene

# Place the existing semantic character collections below one collapsible root.
char_names = ["CHAR_Female_Skin", "CHAR_Female_Face", "CHAR_Female_Hair",
              "CHAR_Female_Outfit", "CHAR_Female_Shoes", "CHAR_Female_Accessories"]
char_collections = [collection_by_name(n) for n in char_names]
char_collections = [c for c in char_collections if c]
root = collection_by_name("CHARACTER_Female") or bpy.data.collections.new("CHARACTER_Female")
if root.name not in scene.collection.children:
    scene.collection.children.link(root)
for c in char_collections:
    # Unlink only from the scene root; object membership and collection contents stay intact.
    if c.name in scene.collection.children:
        scene.collection.children.unlink(c)
    if c.name not in root.children:
        root.children.link(c)

# Make reference objects and review cameras explicit in the Outliner.
refs = collection_by_name("REFERENCE_Guides")
if refs:
    refs.hide_render = True
    refs.hide_viewport = False
    for obj in refs.objects:
        if obj.type == "EMPTY" and getattr(obj, "data", None) and obj.data.type == "IMAGE":
            obj.hide_render = True
            obj["manual_use"] = "Toggle image visibility in viewport; use Image Editor for full-resolution inspection. Main turnaround is primary."
for obj in bpy.data.objects:
    if obj.name.startswith("CAM_"):
        obj["review_camera"] = True

# Add concise in-file documentation without creating additional geometry.
textblock = bpy.data.texts.get("MANUAL_MODELING_NOTES") or bpy.data.texts.new("MANUAL_MODELING_NOTES")
textblock.clear()
textblock.write(GUIDE_TEXT)
scene["manual_modeling_source"] = str(SOURCE)
scene["primary_reference"] = r"C:\Users\hp\Downloads\minor2\d models.png"
scene["status"] = "Manual-modeling review copy; not rigged, animated, or export-ready."

# Store notes externally as a convenient companion file.
GUIDE.write_text(GUIDE_TEXT, encoding="utf-8")
bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT))
print(f"MANUAL_SCENE_SAVED={OUTPUT}")
print(f"GUIDE_SAVED={GUIDE}")
print("CHARACTER_GROUPS=" + ",".join(c.name for c in root.children))
print("REFERENCE_OBJECTS=" + ",".join(o.name for o in refs.objects) if refs else "REFERENCE_COLLECTION_MISSING")
