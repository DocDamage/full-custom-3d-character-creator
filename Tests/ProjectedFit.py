"""Run in Blender with -- weights.txt result.json, optionally adding a raw static report.
Reuse exact rows only for states in which projection changed no weights and the master hashes match.
"""
import bpy
import numpy as np
import json,sys,hashlib
from collections import Counter
from pathlib import Path
from mathutils.bvhtree import BVHTree

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'Tools/Art'))
from validate import coords,triangles
args=sys.argv[sys.argv.index('--')+1:]
raw=json.loads(Path(args[2]).read_text()) if len(args)>2 else None
lines=Path(args[0]).read_text().splitlines()
report={}
for profile in ['Male','Female']:
    master=root/'SourceArt'/profile/f'SK_{profile}.blend'
    digest=hashlib.sha256(master.read_bytes()).hexdigest()
    bpy.ops.wm.open_mainfile(filepath=str(master))
    surfaces={}
    for key in ['Body','Base','OutfitA','OutfitB']:
        obj=bpy.data.objects[key]
        pts=coords(obj.data.vertices)
        delta={k.name:coords(k.data)-pts for k in obj.data.shape_keys.key_blocks}
        surfaces[key]=(pts,triangles(obj),delta)
    cached={}
    if raw:
        # RawFit was screened against all 56 physical pairs in the original
        # masters. Its four full mixes include the two retired target options.
        verified=raw[profile]
        assert verified['masterSha256']==digest and verified['checked']==18831
        for keys,n,c in verified['overlaps']:
            cached[tuple(sorted(keys)),n]=c
    hits=[]
    seen=set()
    for line in lines:
        name,*tokens=line.split()
        if name!=profile:continue
        assert len(tokens)%2==0
        values=dict(zip(tokens[0::2],map(float,tokens[1::2])))
        assert len(values)*2==len(tokens) and not {'Beauty','BeautySmall'}.intersection(values)
        keys=tuple(sorted(values))
        assert keys not in seen
        seen.add(keys)
        if raw and len(keys)<=2 and all(w==1 for w in values.values()):
            for n in ['Base','OutfitA','OutfitB']:
                if (keys,n) in cached:hits.append((keys,n,cached[keys,n]))
            continue
        for n,(pts,tri,delta) in surfaces.items():
            xyz=pts+sum(v*delta[k] for k,v in values.items() if k in delta)
            assert np.isfinite(xyz).all()
            tree=BVHTree.FromPolygons(xyz,tri,all_triangles=True)
            if n=='Body':
                body=tree
                continue
            pairs=len(body.overlap(tree))
            if pairs:hits.append((keys,n,pairs))
    # Catalog 4 has 55 physical pairs, one neutral pose and four full mixes.
    assert len(seen)==6055 and Counter(map(len,seen))=={0:1,1:110,2:5940,55:4}
    report[profile]={'masterSha256':digest,'checked':len(seen)*3,'overlaps':hits}
    print(profile,len(seen)*3,'checks,',len(hits),'with contact',flush=True)
Path(args[1]).write_text(json.dumps(report,indent=1)+'\n')
