"""Read-only audit for the manual-work scene. Run inside Blender 5.2.x."""
from pathlib import Path
import bpy
import bmesh
from mathutils.bvhtree import BVHTree

path = Path(__file__).resolve().parent / "scenes" / "female-professional-manual-work.blend"
bpy.ops.wm.open_mainfile(filepath=str(path))
depsgraph = bpy.context.evaluated_depsgraph_get()

print("AUDIT_SCENE", bpy.data.filepath)
for cname in ("CHARACTER_Female", "CHAR_Female_Skin", "CHAR_Female_Face", "CHAR_Female_Hair", "CHAR_Female_Outfit", "CHAR_Female_Shoes", "CHAR_Female_Accessories", "REFERENCE_Guides", "STUDIO"):
    c = bpy.data.collections.get(cname)
    print("COLLECTION", cname, "objects=", len(c.objects) if c else "MISSING")

for cname in ("CHAR_Female_Skin", "CHAR_Female_Face", "CHAR_Female_Hair", "CHAR_Female_Outfit", "CHAR_Female_Shoes", "CHAR_Female_Accessories"):
    c = bpy.data.collections.get(cname)
    if c:
        print("GROUP_OBJECTS", cname, "|".join(o.name for o in c.objects))

refs = bpy.data.collections.get("REFERENCE_Guides")
if refs:
    for o in refs.objects:
        img = getattr(o, "data", None)
        if o.type == "EMPTY" and img and img.type == "IMAGE":
            fp = bpy.path.abspath(img.filepath)
            print("REFERENCE", o.name, "path=", fp, "exists=", Path(fp).is_file())

def world_bvh(obj):
    evaluated = obj.evaluated_get(depsgraph)
    mesh = evaluated.to_mesh()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    bm.transform(evaluated.matrix_world)
    tree = BVHTree.FromBMesh(bm, epsilon=1e-5)
    bm.free()
    evaluated.to_mesh_clear()
    return tree

shoe_col = bpy.data.collections.get("CHAR_Female_Shoes")
shoe_meshes = [o for o in shoe_col.objects if o.type == "MESH"] if shoe_col else []
trees = {o.name: world_bvh(o) for o in shoe_meshes}
print("SHOE_SURFACE_INTERSECTIONS_BEGIN")
for i, a in enumerate(shoe_meshes):
    for b in shoe_meshes[i + 1:]:
        hits = trees[a.name].overlap(trees[b.name])
        if hits:
            print("SHOE_INTERSECTION", a.name, b.name, "triangle_pairs=", len(hits))
print("SHOE_SURFACE_INTERSECTIONS_END")
for o in shoe_meshes:
    corners = [o.matrix_world @ __import__("mathutils").Vector(corner) for corner in o.bound_box]
    center = tuple(round(sum(v[i] for v in corners) / 8, 4) for i in range(3))
    print("SHOE_WORLD_BOUNDS", o.name, "center=", center, "dims=", tuple(round(v, 4) for v in o.dimensions))

bag_col = bpy.data.collections.get("CHAR_Female_Accessories")
if bag_col:
    hardware = [o for o in bag_col.objects if any(k in o.name.lower() for k in ("ring", "buckle")) and o.type == "MESH"]
    for o in hardware:
        corners = [o.matrix_world @ __import__("mathutils").Vector(corner) for corner in o.bound_box]
        center = tuple(round(sum(v[i] for v in corners) / 8, 4) for i in range(3))
        print("BAG_HARDWARE", o.name, "center=", center, "dims=", tuple(round(v, 4) for v in o.dimensions), "verts=", len(o.data.vertices))
    htrees = {o.name: world_bvh(o) for o in hardware}
    for i, a in enumerate(hardware):
        for b in hardware[i + 1:]:
            hits = htrees[a.name].overlap(htrees[b.name])
            if hits:
                print("BAG_HARDWARE_SURFACE_INTERSECTION", a.name, b.name, "triangle_pairs=", len(hits))

print("MATERIALS", "|".join(m.name for m in bpy.data.materials))
print("ANIMATION_ACTIONS", "|".join(a.name for a in bpy.data.actions))
print("AUDIT_COMPLETE")
