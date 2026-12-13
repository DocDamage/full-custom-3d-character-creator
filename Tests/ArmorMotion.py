"""Run in Blender after ArmorBuffers.mjs. Supply -- <temporary file> <json report>."""
import numpy as np
from mathutils.bvhtree import BVHTree
import json,sys
from pathlib import Path
def tree(source):
    n,t=np.fromfile(source,dtype='<i4',count=2)
    assert 0<n<100000 and 0<t<100000
    verts=np.fromfile(source,dtype='<f4',count=3*n).reshape(-1,3)
    faces=np.fromfile(source,dtype='<i4',count=3*t).reshape(-1,3)
    assert np.isfinite(verts).all() and faces.max()<n and faces.min()>=0
    return BVHTree.FromPolygons(verts.tolist(),faces.tolist(),all_triangles=True)
temp,dest=sys.argv[sys.argv.index('--')+1:]
rows=[]
seen=set()
root=Path(__file__).resolve().parents[1]
sets={}
for p in ('Female','Male'):
    meshes=json.loads((root/'SourceArt'/p/'Collection.json').read_text())['fbx']
    sets[p]=sorted(n.removeprefix(f'SK_{p}_').removesuffix('.fbx') for n in meshes)
count=0
with open(temp,'rb') as source:
    for _ in range(324):
        who,clip,chest,pelvis,frame=map(int,np.fromfile(source,dtype='<i4',count=5))
        check=(['Female','Male'][who],['Idle','Walk'][clip],chest,pelvis,frame)
        assert check not in seen
        seen.add(check)
        bases={'Skin':tree(source),'OutfitB':tree(source)}
        for piece in sets[check[0]]:
            armor=tree(source)
            for name,base in bases.items():
                overlap=armor.overlap(base)
                count+=1
                if overlap:rows.append([*check,piece,name,len(overlap)])
        if len(seen)%54==0:print(len(seen),count,len(rows),'contacts',rows[-2:],flush=True)
    assert not source.read(1)
report={'samples':len(seen),'checks':count,
        'scope':'LOD0 skinned preview with Trail leather and arm clearance, 9 frames per clip and upper/lower 01, 05, 20. Static cape. No hair, plate-to-plate or self-collision checks.',
        'columns':['profile','clip','chest','pelvis','frame','piece','layer','trianglePairs'],'contacts':rows}
Path(dest).write_text(json.dumps(report,indent=2)+'\n')
print(len(seen),'samples,',count,'checks,',len(rows),'contacts',rows[:4])
