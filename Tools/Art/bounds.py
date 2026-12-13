"""Export the two fitted databases from the editable assemblies in centimeters.
blender -b -t 3 --factory-startup --python-exit-code 1 -P Tools/Art/bounds.py
"""
import sys,json,csv,hashlib
from pathlib import Path
import bpy
import numpy as np
ROOT=Path(__file__).resolve().parents[2]
sys.dont_write_bytecode=True
sys.path.insert(0,str(ROOT/'Tests'))
from MatrixFit import ART, project, steps, coords, sha
CAT=json.loads((ART/'Catalog.json').read_text())
RESULTS=json.loads((ROOT/'Docs/Tests/Training.json').read_text())
BANDS={'Torso':(63.,81.), 'Seat':(45.,59.), 'UpperThigh':(39.,45.)}

def patch(obj,height):
    rest=coords(obj.data.vertices)
    groups=[g.name for g in obj.vertex_groups]
    torso=np.asarray([groups[max(v.groups,key=lambda it:it.weight).group].startswith(
        ('spine','breast','pelvis','upperleg','root')) for v in obj.data.vertices])
    z=rest[:,2]*100./height
    zones={key:torso & (z>=a) & (z<b) for key,(a,b) in BANDS.items()}
    assert all(mask.sum()>=30 for mask in zones.values())
    deltas={key.name:coords(key.data)-rest for key in obj.data.shape_keys.key_blocks}
    def measure(weights):
        points=rest+sum([deltas[k]*w for k,w in weights.items() if k in deltas],start=0)
        for key,mask in zones.items():
            part=points[mask]
            assert np.isfinite(part).all()
            yield key,*[format(float(x),'.5f') for x in (*part.min(axis=0),*part.max(axis=0))]
    return measure

def extract(profile,writer):
    src=ART/profile
    source=src/f'SK_{profile}_Dawnwarden.blend'
    matrix=ART/('MaleMatrix.json' if profile=='Male' else 'Matrix.json')
    training=RESULTS['profiles'][profile]
    # The original Matrix run predates the three additional sets.
    # Keep all controls, interactions, profile names and original gear intact.
    base=json.loads((ART/'Catalog.json').read_text())
    if 'armorSets' in base:
        base.pop('armorSets')
        for slot,entries in base['equipment'].items():
            if slot not in ('Hair','Outfit','Finish'):
                base['equipment'][slot]=entries[:1]
    initial=hashlib.sha256((json.dumps(base,indent=2)+'\n').encode('utf-8')).hexdigest()
    assert RESULTS['catalogSha256'] in (initial,sha(ART/'Catalog.json'))
    assert training['chartSha256']==sha(matrix) and training['masterSha256']==sha(source)
    assert training['positions']==400 and not any(training[k] for k in ('contacts','reversals','armorContacts','armorReversals'))
    table=json.loads(matrix.read_text())
    chest,hip=[steps(table[region],CAT) for region in ['chest','pelvis']]
    bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=False)
    height=np.ptp(coords(bpy.data.objects['Body'].data.vertices)[:,2])
    layers={name:patch(bpy.data.objects[name],height) for name in ('Body','OutfitSport','OutfitB')}
    files={}
    for manifest in ('Build','Dawnwarden','Sports'):
        files.update(json.loads((src/(manifest+'.json')).read_text())['fbx'])
    targets={k+s for k in [*chest[5],*hip[5]] for s in ('','Small')}
    meshes={path:{'sha256':record['sha256'],'targets':sorted(targets.intersection(record['keys']))}
            for path,record in files.items()}
    assert len(meshes)==14
    assert set(meshes[f'SK_{profile}.fbx']['targets'])==targets
    states={}
    for i,a in chest.items():
        for j,b in hip.items():
            weights=project(a|b,CAT['interactions'])
            states[f'{i:02}-{j:02}']={k:round(v,9) for k,v in weights.items() if v}
            for layer,measure in layers.items():
                for row in measure(weights):writer.writerow([profile,i,j,layer,*row])
    print(profile,len(states),'pairs,',len(meshes),'mesh bindings,',len(states)*9,'region bounds')
    return dict(chartSha256=sha(matrix),masterSha256=sha(source),fbx=meshes,weights=states)

if __name__=='__main__':
    path=ART/'FitBounds.csv'
    with path.open('w',newline='',encoding='utf-8') as f:
        writer=csv.writer(f,lineterminator='\n')
        writer.writerow(['profile','chest','pelvis','mesh','patch','xMinCm','yMinCm','zMinCm','xMaxCm','yMaxCm','zMaxCm'])
        data={k:extract(k,writer) for k in ['Female','Male']}
    doc=dict(schema=1,space='Blender bind pose, centimeters, Z up, -Y front',
             bandPercent=BANDS,catalogSha256=sha(ART/'Catalog.json'),fitBoundsSha256=sha(path),
             profiles=data)
    (ART/'FitBindings.json').write_text(json.dumps(doc,indent=2)+'\n',encoding='utf-8')
