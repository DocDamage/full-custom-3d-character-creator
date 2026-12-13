"""Run in Blender after PoseBuffers.mjs. Supply -- <temporary file> <json report>."""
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
    return BVHTree.FromPolygons(verts,faces,all_triangles=True)
temp,dest=sys.argv[sys.argv.index('--')+1:]
rows=[]
seen=set()
with open(temp,'rb') as source:
    for _ in range(324):
        who,clip,chest,pelvis,frame=map(int,np.fromfile(source,dtype='<i4',count=5))
        check=(['Female','Male'][who],['Idle','Walk'][clip],chest,pelvis,frame)
        assert check not in seen
        seen.add(check)
        overlap=tree(source).overlap(tree(source))
        if overlap:rows.append([*check,len(overlap)])
    assert not source.read(1)
report={'samples':len(seen),'scope':'Skinned LOD0 preview using actual sport coverage and arm adjustment, 9 frames per clip and chart pair, 01/05/20 per region',
        'columns':['profile','clip','chest','pelvis','frame','trianglePairs'],'contacts':rows}
Path(dest).write_text(json.dumps(report,indent=2)+'\n')
print(len(seen),'samples,',len(rows),'contacts',rows[:10])
