# Login character assets

The login scene loads `female-professional.glb` and `male-professional.glb` from this directory. Both files were exported locally from Blender 5.2.3, contain editable mesh groups, a humanoid armature, skin weights, and a skeletal animation clip named `walk`. The React scene loops the clip with `LoopRepeat` and keeps the CSS fallback visible if either model or animation fails to load.

These are reference-driven modelling candidates rather than final artist-approved likenesses. The female uses the supplied manual-work scene as its base; the male uses custom profile lofts, swept forms, and tailored panels. Both still need a Blender artist to refine facial topology, hair connection, garment fit, accessory attachment, and joint weights. The female handbag and male glasses/briefcase remain separate mesh/material groups. Clothing uses the PayWise ink, ivory, terracotta, and bronze palette independently of skin and hair.

The local primary reference is `C:\Users\hp\Downloads\minor2\d models.png`; supplementary renders are beside it. The references were not uploaded or embedded in the GLBs.
