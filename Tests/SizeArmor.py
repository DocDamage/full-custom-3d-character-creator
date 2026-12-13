"""Check complete armor surfaces against the size charts in the rest pose.

blender -b -t 2 --factory-startup --python-exit-code 1 -P Tests/SizeArmor.py
Append -- --quick for the nine corner, center and edge combinations.
"""
import argparse
from itertools import product
from pathlib import Path
import sys, json
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from MatrixFit import ART, ROOT, project, steps, sha, coords, normals, triangles, check
LAYERS=('Body','OutfitB','OutfitSport')
CAT=json.loads((ART/'Catalog.json').read_text())


def surface(name, active):
    obj=bpy.data.objects[name]
    check(np.allclose(obj.matrix_world,np.eye(4)), 'Transform on '+name)
    rest=coords(obj.data.vertices)
    tri=triangles(obj)
    faces=tri.tolist()
    n=normals(rest,tri)
    fields={k.name:coords(k.data)-rest for k in obj.data.shape_keys.key_blocks if k.name in active}
    def evaluate(weights):
        p=rest+sum(fields[k]*v for k,v in weights.items() if k in fields)
        tree=BVHTree.FromPolygons(p.tolist(),faces,all_triangles=True)
        if name in LAYERS:
            return tree,0,p
        dot=np.einsum('ij,ij->i',n,normals(p,tri))
        check(np.isfinite(dot).all(),'Invalid surface on '+name)
        return tree,int(np.count_nonzero(dot<=0)),p
    return evaluate,tri


def inspect(profile,quick):
    source=ART/profile/f'SK_{profile}_Collection.blend'
    chart=ART/('MaleMatrix.json' if profile=='Male' else 'Matrix.json')
    matrix=json.loads(chart.read_text())
    upper,lower=[steps(matrix[k],CAT) for k in ('chest','pelvis')]
    bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=False)
    names=sorted(o.name for o in bpy.context.scene.objects if o.type=='MESH'
                 and o.name.startswith(('Dawn','Obsidian','Mirror','Samurai')))
    check(len(names)==(30 if profile=='Female' else 17),f'Incomplete inventory {names}')
    axis=[1,5,20] if quick else list(range(1,21))
    samples={ij:project(upper[ij[0]]|lower[ij[1]],CAT['interactions'])
             for ij in product(axis,repeat=2)}
    active=set().union(*samples.values())
    surfaces={n:surface(n,active) for n in [*LAYERS,*names]}
    report=dict(masterSha256=sha(source),chartSha256=sha(chart),
                steps=axis,states=len(samples),armorPieces=names,
                meshStates=len(samples)*len(names),layerChecks=len(samples)*len(names)*len(LAYERS),
                driverSteps=[1,5,20],driverChecks=0,maxDriverErrorCm=0.,contacts=[],reversals=[])
    body=bpy.data.objects['Body']
    body.parent.hide_set(False)
    for n in surfaces:
        bpy.data.objects[n].hide_set(False)
    for seq,((i,j),weights) in enumerate(samples.items(),1):
        # Cross-check the direct shape sum against the live drivers at the
        # smallest, neutral and largest steps, including both mixed corners.
        if i in report['driverSteps'] and j in report['driverSteps']:
            for key in list(body.data.shape_keys.key_blocks)[1:]:
                key.value=weights.get(key.name,0.)
            graph=bpy.context.evaluated_depsgraph_get()
        else:
            graph=None
        def test(n):
            tree,bad,p=surfaces[n][0](weights)
            if graph is not None:
                evaluated=bpy.data.objects[n].evaluated_get(graph)
                error=float(abs(coords(evaluated.data.vertices)-p).max())
                report['driverChecks']+=1
                report['maxDriverErrorCm']=max(report['maxDriverErrorCm'],error)
                check(error<.001,f'{profile} {n} {i}/{j} evaluation mismatch {error} cm')
            return tree,bad,p
        layers={l:test(l)[0] for l in LAYERS}
        for n in names:
            tri=surfaces[n][1]
            tree,bad,p=test(n)
            if bad:
                report['reversals'].append([i,j,n,bad])
            for layer,base in layers.items():
                hits=tree.overlap(base)
                if hits:
                    co=p[tri[[a for a,b in hits]]].mean(1)
                    mid=np.round(co[0],2).tolist()
                    report['contacts'].append([i,j,n,layer,len(hits)])
                    if quick:print(profile,i,j,n,layer,len(hits),[round(v,2) for v in mid],flush=True)
        if seq%20==0 or quick:
            print(profile,seq,'pairs',len(report['contacts']),'contacts',len(report['reversals']),'reversals',flush=True)
    return report


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--quick',action='store_true')
    parser.add_argument('--profile',choices=['Male','Female'])
    parser.add_argument('--json',type=Path)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    report=dict(blender=bpy.app.version_string,catalogSha256=sha(ART/'Catalog.json'),
                scope='Fixed rest triangles and chart-weighted shape keys. Every armor piece against the full body and each garment separately. Excludes motion, hair, self-intersections and contacts between armor pieces.',
                contactColumns=['upper','lower','armor','layer','trianglePairs'],
                reversalColumns=['upper','lower','armor','triangles'],
                profiles={p:inspect(p,args.quick) for p in ([args.profile] if args.profile else ['Female','Male'])})
    suffix=('Quick' if args.quick else '')+(args.profile or '')
    path=args.json or ROOT/'Docs/Tests'/f'SizeArmor{suffix}.json'
    path.write_text(json.dumps(report,indent=2,allow_nan=False)+'\n')
    for profile,stats in report['profiles'].items():
        check(not stats['contacts'] and not stats['reversals'], f'Inspect {profile} in {path}')
