"""blender -b --factory-startup --python-exit-code 1 -P Tests/VaultImport.py"""
import bpy
import csv
from collections import Counter
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'Content'/'Vault'
rows=list(csv.DictReader((root/'Index.csv').open(encoding='utf8')))
assert len(rows)==261
bpy.ops.wm.read_factory_settings(use_empty=True)
totals=Counter()
for row in rows:
    path=root/row['File']
    assert 'FINISHED' in bpy.ops.import_scene.gltf(filepath=str(path))
    meshes=[x for x in bpy.context.scene.objects if x.type=='MESH' and (row['Slot']!='Suit' or x.find_armature())]
    assert meshes and all(len(x.data.vertices) and x.data.materials and x.data.color_attributes for x in meshes),path
    assert sum(len(x.data.polygons) for x in meshes)==int(row['Triangles']),path
    if row['Slot']=='Suit':
        assert len(meshes)==9,(path,len(meshes))
        assert all(x.find_armature() and len(x.vertex_groups) for x in meshes),path
        assert all(x.find_armature().data.bones.get('head') for x in meshes),path
        assert max(bpy.context.scene.objects[x.name].dimensions.z for x in meshes)>.25,path
    totals[row['Slot']]+=1
    for obj in list(bpy.context.scene.objects):bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.orphans_purge(do_recursive=True)
assert totals['Suit']==39
print('PASS',bpy.app.version_string,dict(totals))
