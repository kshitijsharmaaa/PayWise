# Female character: manual modelling work guide

This is an artist-facing plan for `female-professional-manual-work.blend`, copied from v3. The main turnaround `REF_00_d models` is the design authority. Supplementary renders are secondary cues. The scene is still a procedural prototype; no likeness claim is made.

## Scene organization

- `CHARACTER_Female` is the parent of the existing `CHAR_Female_*` groups. Keep skin, face, hair, outfit, shoes and accessories as separate editable groups/material domains.
- `REFERENCE_Guides` contains the main turnaround and six supplementary images. Toggle this collection in the Outliner; select an image object and use the Image Editor to inspect it. The turnaround object is named `REF_00_d models`.
- `STUDIO` contains the lights, ground and review cameras. Select `CAM_Front`, `CAM_Side`, or `CAM_Back` (if present) and use Numpad 0 for the corresponding review framing.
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
| Shoes | `CHAR_Female_Shoes`, `V2_Point_Toe_Pump_*`, `V2_Pump_Outsole_*`, `V2_Stiletto_Heel_*` | Rebuild or reshape each pump as a coherent upper, sole and heel with a clear left/right offset. Check from the side; the projected toes/soles currently create a doubled silhouette. Keep one shoe per foot and verify no duplicate shoe objects are coincident. |
| Handbag | `CHAR_Female_Accessories`, `Handbag_Main_Body`, `Handbag_Flap`, `Handbag_Shoulder_Strap`, `Bag_Strap_Ring_*`, `V2_Bag_Buckle_*`, `V2_Bag_Flap_*` | Reshape the body to a soft structured silhouette, arc the strap over the shoulder, then place hardware once at each attachment. Compare the two ring/buckle name families in Edit Mode and remove a duplicate only if geometry occupies the same location. |

## Manual likeness pass

1. In the front orthographic view, align the head against the front figure on the turnaround. Sculpt head width, jaw taper, cheek fullness, chin, eye line and mouth height first. Use side orthographic against the side figure to refine forehead, nose bridge/tip, lips, chin and back of skull. Compare the same landmarks in three-quarter view before moving on.
2. Shape each eye as an almond opening, not a circular insert. Adjust inner/outer corners, upper and lower lids, iris scale and gaze together. Make brows follow the brow ridge. Shape the nose bridge and tip into the face; place nostrils and smile corners only after profile is right. Keep the friendly closed/open smile restrained to the reference.
3. Replace the visible cap-and-tube look by sculpting a cap with a clean side part and hairline, then reshape the lock meshes into broad tapered ribbons with alternating wave bends. Locks should overlap and tuck into the cap; inspect front, side and back, remove floating tips, and avoid repeated parallel tubes. A manual retopology pass is appropriate if the locks remain disconnected.
4. Refine the blazer with proportional editing/sculpting of the torso shell, armholes, waist and hem. Make sleeve volume flow into shoulder and cuff. Reshape lapels as broad folded panels that visibly sit over the blouse; check chest, side seam and back silhouette. Correct trouser drape and leg spacing before adding folds.
5. For each pointed pump, use one coherent shoe upper with a narrow toe taper, visible opening/vamp, thin sole and a heel placed under the heel seat. Inspect front and side orthographic; separate the feet enough in depth that the side view does not read as two superimposed shoes.
6. Soften the handbag outline, round lower corners and taper the top slightly. Curve the strap with a continuous sweep from bag hardware to shoulder. Put rings/buckles at the actual strap ends, align flap and clasp, then inspect from front and side for clipping.

## Review discipline

Keep material slots independent: skin/face, hair, blazer, blouse, trousers, shoes, and metal/leather accessories. Use neutral material preview and the existing studio render to judge form before changing colors. Save iterations under new versioned filenames. Record each significant sculpt or topology change, then render front, side, back and three-quarter comparisons against the turnaround. The side/back turnaround views should guide silhouette; supplementary images must not override them.

The scene is not rigged or animated and is not ready for GLB export. A human Blender artist still needs to sculpt/refit the facial forms, connect and refine the hair, tailor garment surfaces, rebuild the shoes and adjust the bag hardware after inspecting the result at full resolution.
