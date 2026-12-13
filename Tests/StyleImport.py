"""blender -b --factory-startup --python-exit-code 1 -P Tests/StyleImport.py"""
import bpy
import json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
data=json.loads((root/'SourceArt'/'Styles.json').read_text(encoding='utf8'))
totals={}
bpy.ops.wm.read_factory_settings(use_empty=True)
for d in data['items']:
    path=root/'Content'/'Styles'/(d['code']+'.glb')
    assert 'FINISHED' in bpy.ops.import_scene.gltf(filepath=str(path))
    meshes=[obj.data for obj in bpy.context.scene.objects if obj.type=='MESH']
    assert meshes and all(len(m.vertices) and len(m.materials) and len(m.color_attributes) for m in meshes),path
    count=sum(len(m.polygons) for m in meshes)
    n,t=totals.get(d['slot'],(0,0))
    totals[d['slot']]=n+1,t+count
    for obj in list(bpy.context.scene.objects):bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.orphans_purge(do_recursive=True)
assert len(totals)==3 and all(n==60 for n,_ in totals.values())
print('PASS',bpy.app.version_string,totals)
