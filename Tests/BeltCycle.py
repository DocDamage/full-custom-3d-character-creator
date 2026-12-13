"""Verify both women’s waist pieces over all frames in the neutral walk."""
from pathlib import Path
import sys,json,hashlib
import bpy
from mathutils.bvhtree import BVHTree
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'Tools'/'Art'))
sys.dont_write_bytecode=True
from validate import coords,triangles
source=root/'SourceArt/Female/SK_Female_Collection.blend'
bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=False)
body=bpy.data.objects['Body']
action=bpy.data.actions['A_Female_Walk']
body.parent.animation_data_create().action=action
pieces=['MirrorBelt','ObsidianBelt']
for name in ['Body','OutfitB',*pieces]:bpy.data.objects[name].hide_set(False)
def tree(name):
    obj=bpy.data.objects[name].evaluated_get(bpy.context.evaluated_depsgraph_get())
    return BVHTree.FromPolygons(coords(obj.data.vertices),triangles(obj),all_triangles=True)
a,b=map(int,action.frame_range)
rows=[]
for i in range(a,b+1):
    bpy.context.scene.frame_set(i)
    layers={n:tree(n) for n in ('Body','OutfitB')}
    for part in pieces:
        belt=tree(part)
        for n,layer in layers.items():
            pairs=belt.overlap(layer)
            if pairs:rows.append([i,part,n,len(pairs)])
report=dict(profile='Female',pose='05-05',clip=action.name,frames=[a,b],pieces=pieces,
    masterSha256=hashlib.sha256(source.read_bytes()).hexdigest(),checks=(b-a+1)*4,
    contacts=rows)
(root/'Docs/Tests/BeltCycle.json').write_text(json.dumps(report,indent=2)+'\n')
print(report)
