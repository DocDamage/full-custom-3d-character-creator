"""Validate the training garment, then check the 20x20 matrix in the assembly.
blender -b --python-exit-code 1 -P Tests/Training.py -- Docs/Tests/Training.json
"""
from pathlib import Path
import bpy,hashlib,json,sys
from mathutils.bvhtree import BVHTree
import numpy as np
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from MatrixFit import project, ART, steps, sha, coords, triangles, normals, check
from validate import load_fbx,mesh
from itertools import product
cat=json.loads((ART/'Catalog.json').read_text())


def inspect(profile,quick):
    path=ART/('Matrix.json' if profile=='Female' else 'MaleMatrix.json')
    matrix=json.loads(path.read_text())
    chest,pelvis=[steps(matrix[key],cat) for key in ['chest','pelvis']]
    folder=ART/profile
    source=folder/f'SK_{profile}_Dawnwarden.blend'
    d=json.loads((folder/'Sports.json').read_text())
    f,spec=next(iter(d['fbx'].items()))
    check(d['masterSha256']==sha(source) and sha(folder/f)==spec['sha256'],'Stale garment')
    bpy.ops.wm.open_mainfile(filepath=str(source))
    obj=bpy.data.objects['OutfitSport']
    result={'chartSha256':sha(path),'masterSha256':sha(source),'fbxSha256':sha(folder/f),'contacts':[], 'reversals':[],
            'armorContacts':[],'armorReversals':[],'positions':0,'armorStates':0}
    original=np.stack([coords(k.data) for k in obj.data.shape_keys.key_blocks])
    if not quick:
        verify=mesh(obj,spec,False)
        result['keys']=verify['isolatedEndpoints']
        result['maxInfluences']=verify['maxInfluences']
        check(result['maxInfluences']<=4,'Skinning limit')
    names=['Body','OutfitSport','OutfitB']+sorted(o.name for o in bpy.context.scene.objects if o.name.startswith('Dawn'))
    data={}
    for name in names:
        obj=bpy.data.objects[name]
        v=coords(obj.data.vertices)
        t=triangles(obj)
        n=normals(v,t).astype(float)
        fields={k.name:coords(k.data)-v for k in obj.data.shape_keys.key_blocks}
        data[name]=(v,t,n,fields)
    table=list(product([1,5,20],repeat=2)) if quick else list(product(range(1,21),repeat=2))
    for i,j in table:
        wear=True
        values=project({**chest[i],**pelvis[j]},cat['interactions'])
        trees={}
        for name in names if wear else names[:2]:
            pts,tri,n,fields=data[name]
            p=pts+sum(fields[k]*val for k,val in values.items() if k in fields)
            trees[name]=BVHTree.FromPolygons(p,tri,all_triangles=True)
            if name=='OutfitSport' or name.startswith('Dawn'):
                bad=int(np.sum(np.einsum('ij,ij->i',n,normals(p,tri))<=0))
                if bad:result['reversals' if name=='OutfitSport' else 'armorReversals'].append([i,j,name,bad])
            if name=='OutfitSport':
                count=len(trees['Body'].overlap(trees[name]))
                if count:result['contacts'].append([i,j,count])
            elif name.startswith('Dawn'):
                for layer in names[:3]:
                    count=len(trees[layer].overlap(trees[name]))
                    if count:result['armorContacts'].append([i,j,name,layer,count])
        result['positions']+=1
        result['armorStates']+=int(wear)
        if result['positions']%50==0:print(profile,result['positions'],'tested',flush=True)
    if not quick:
        _,obj=load_fbx(folder/f,False)
        mesh(obj,spec,False)
        actual=np.stack([coords(k.data) for k in obj.data.shape_keys.key_blocks])
        error=float(abs(original-actual).max())
        check(error<.001,'FBX coordinates differ')
        result['fbxErrorCm']=error
    for key,rows in result.items():
        if isinstance(rows,list):print(profile,key,len(rows),rows[:12],flush=True)
    return result

quick='quick' in sys.argv
report={'matrixSha256':sha(ART/'Matrix.json'),'catalogSha256':sha(ART/'Catalog.json'),
        'profiles':{p:inspect(p,quick) for p in ['Male','Female'] if p in sys.argv or not {'Male','Female'}.intersection(sys.argv)}}
Path(sys.argv[sys.argv.index('--')+1]).write_text(json.dumps(report,indent=2)+'\n')
for r in report['profiles'].values():
    check(not r['armorContacts'] and not r['armorReversals'],'Armor failed the chart')
    check(not r['contacts'] and not r['reversals'],'Sports set does not clear the body')
