"""Reimport exported GLBs in Blender and report meshes, skins, and actions."""
from pathlib import Path
import bpy
import json, struct

root=Path(__file__).resolve().parent.parent/"frontend"/"public"/"characters"
for filename in ("female-professional.glb","male-professional.glb"):
    path=root/filename
    if not path.is_file(): raise FileNotFoundError(path)
    binary=path.read_bytes()
    json_length=struct.unpack_from("<I",binary,12)[0]
    gltf=json.loads(binary[20:20+json_length].rstrip(b"\0 "))
    print("GLTF_JSON",filename,"animations",[(a.get("name"),len(a.get("channels",[]))) for a in gltf.get("animations",[])],"skins",len(gltf.get("skins",[])))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    meshes=[o for o in bpy.data.objects if o.type=="MESH"]
    rigs=[o for o in bpy.data.objects if o.type=="ARMATURE"]
    actions=list(bpy.data.actions)
    linked=sum(bool(o.parent and o.parent.type=="ARMATURE") for o in meshes)
    print("GLB_VERIFY",filename,"bytes",path.stat().st_size,"meshes",len(meshes),"armatures",len(rigs),"mesh_parented_to_armature",linked,"actions",[(a.name,tuple(a.frame_range)) for a in actions])
    if not meshes or not rigs or not any(a.name.lower()=="walk" for a in actions):
        raise RuntimeError(f"Incomplete GLB: {filename}")
