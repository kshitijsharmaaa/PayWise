# PayWise professional characters — Blender preparation workflow

This directory contains a guarded Blender 5.2.3 workflow for preparing the female and male professionals shown in the local reference set. It supports an artist-authored character build; it does not claim procedural stand-ins are finished characters.

## References and palette

The primary reference is C:\Users\hp\Downloads\minor2\d models.png. Supplementary references are 3d model.jpg and 3d model 1.jpg through 3d model 5.jpg in the same folder. The script reads these files locally and can stage them as Blender image empties. It does not upload them.

The clothing palette comes from frontend/src/login.css: charcoal #302D29, warm ivory #FAF8F3, beige #F2EBDD, terracotta #9A5545, and bronze #B58B63. These colors apply to outfit materials only. Skin, face, eyes, hair, shoes, and accessories use distinct materials; outfit recoloring cannot alter them.

## Modeling plan

- Female: stylized adult proportions; expressive eyes, brows, nose, smile, visible ears; long side-parted dark-brown wavy hair; tailored blazer with lapels, seams, buttons, cuffs and pockets; ivory blouse; tailored trousers; pointed dark heels; hoop earrings, wrist detail, and separate shoulder handbag with strap, flap, and hardware.
- Male: stylized adult proportions; shaped jaw, brows, nose, smile, visible ears; short swept dark hair; separate dark rectangular glasses; tailored jacket with lapels, seams, buttons and pockets; ivory shirt; tie and tie bar; trousers; dark dress shoes; separate detailed briefcase/portfolio.
- Both: authored deformation-friendly mesh topology, separate editable outfit materials, facial/hair detail, deliberate hands and accessory contact, humanoid armature and reviewed skinning. Reference sheet controls silhouette and back/side details; supplemental images guide face and material interpretation.

The script does not sculpt heads, generate detailed hair, tailor garment geometry, create fingers, or paint polished weights. Those need manual modeling and artistic review. No primitive doll generator is included.

## Workflow

`prepare_female_asset_source.py` creates a new candidate and rig-pipeline source from the manual-work scene. `create_male_asset_source.py` builds a separate reference-driven custom-mesh candidate. `build_characters.py` imports each `CHARACTER_ASSET`, adds semantically separated material choices, weights meshes to a humanoid armature, creates a looping skeletal walk, validates, and exports the two GLBs. It uses normalized joint-distance weights to avoid automatic heat-weight failures on the many separate face and hair meshes.

The provided landmark rig is a fit scaffold, not a cleaned production rig. Source meshes are Z-up, face Blender -Y, and sit at floor Z=0; glTF export converts to Y-up and local +Z forward. The walk is an in-place skeletal block with looping limb motion, not finished acting or foot-contact animation. A Blender artist still needs to refine likeness, connected hair, tailoring, joint weights, foot contact, balance, and accessory stability.

For a rigid bag or briefcase mesh, set custom property IS_RIGID_ACCESSORY to true and ATTACH_BONE to hand.L or hand.R in the authored source. Deforming straps should be skinned as mesh and left out of rigid attachment.

## Run safety

The exporter is inert by default. It exits without scene changes unless given --build-and-export after Blender's -- argument. It requires Blender 5.2.3 and both source .blend files. It validates before export and refuses to overwrite either GLB. Candidate creation scripts also refuse to replace their source and output scenes. Nothing installs packages, uploads references, or calls paid services.

To regenerate the exported models after updating their candidate sources, run:

~~~powershell
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' --background --factory-startup --python 'C:\Users\hp\OneDrive\Desktop\PayWise\blender_character_work\build_characters.py' -- --build-and-export
~~~

Output destinations are `frontend/public/characters/female-professional.glb` and `frontend/public/characters/male-professional.glb`.
