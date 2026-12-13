"""Blender motion audit of the full skin under OutfitSport at 01, 05 and 20."""
import sys,json
from pathlib import Path
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from MatrixFit import ART, coords, triangles, sha

def inspect(profile,weights):
    source=ART/profile/f'SK_{profile}_Dawnwarden.blend'
    assert sha(source)==weights['masterSha256']
    bpy.ops.wm.open_mainfile(filepath=str(source))
    layers=[bpy.data.objects[name] for name in ('Body','OutfitSport')]
    body=layers[0]
    rig=body.parent
    rig.hide_set(False)
    for obj in layers:obj.hide_set(False)
    animation=rig.animation_data_create()
    rows=[]
    for name,scene in json.loads((ART/profile/'Build.json').read_text())['actions'].items():
        animation.action=bpy.data.actions[name]
        for u in (1,5,20):
            for l in (1,5,20):
                current=weights['weights'][f'{u:02}-{l:02}']
                for key in list(body.data.shape_keys.key_blocks)[1:]:
                    key.value=current.get(key.name,0.)
                for frame in np.linspace(*scene['frames'],9,dtype=int).tolist():
                    bpy.context.scene.frame_set(frame)
                    graph=bpy.context.evaluated_depsgraph_get()
                    skin,cloth=[obj.evaluated_get(graph) for obj in layers]
                    for key in list(layers[1].data.shape_keys.key_blocks)[1:]:
                        assert abs(key.value-current.get(key.name,0.))<.00001
                    def tree(obj):
                        return BVHTree.FromPolygons(coords(obj.data.vertices),triangles(obj),all_triangles=True)
                    pairs=tree(skin).overlap(tree(cloth))
                    materials=sorted({cloth.data.materials[cloth.data.loop_triangles[j].material_index].name for _,j in pairs})
                    rows.append([u,l,name.split('_')[-1],frame,len(pairs),materials])
    assert len(rows)==162
    hits=[row for row in rows if row[4]]
    print(profile,len(hits),'affected of',len(rows),'neutral',len([row for row in hits if row[:2]==[5,5]]),'peak',max(row[4] for row in rows))
    return {'masterSha256':sha(source),'samples':len(rows),'casesWithContact':len(hits),'contacts':hits}

if __name__=='__main__':
    data=json.loads((ART/'FitBindings.json').read_text())
    out=dict(scope='Blender full body including covered skin versus activewear. Counts include any triangle contact.',
             columns=['chest','pelvis','clip','frame','trianglePairs','materials'],
             profiles={p:inspect(p,d) for p,d in data['profiles'].items()})
    (ART.parent/'Docs/Tests/SportsMotion.json').write_text(json.dumps(out,indent=2)+'\n')
