"""Re-import each assembled glTF and inspect scale, articulated deformation and actions."""
import bpy,sys,json
from pathlib import Path
from mathutils import Vector
folder=Path(sys.argv[sys.argv.index('--')+1]).resolve()
catalog=json.loads((Path(__file__).resolve().parents[1]/'SourceArt/Catalog.json').read_text())
for path in sorted(folder.glob('*.glb')):
    profile,style=path.stem.split('_')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    assert bpy.ops.import_scene.gltf(filepath=str(path))=={'FINISHED'}
    scene=bpy.context.scene
    rigs=[obj for obj in scene.objects if obj.type=='ARMATURE']
    assert len(rigs)==1 and len(rigs[0].data.bones)==163
    rig=rigs[0]
    parts={style+s for s in catalog['armorSets'][style]['slots']}
    assert parts<set(scene.objects.keys()) and 'Body' in scene.objects and 'OutfitB' in scene.objects
    assert ('Hair' in scene.objects)==(style!='Samurai')
    assert all(scene.objects[n].find_armature()==rig for n in parts|{'Body','OutfitB'})
    assert len(bpy.data.actions)>=2
    def sample(frame):
        scene.frame_set(frame)
        graph=bpy.context.evaluated_depsgraph_get()
        snap={}
        for name in parts|{'Body'}:
            o=scene.objects[name].evaluated_get(graph)
            snap[name]=[o.matrix_world@v.co for v in o.data.vertices]
        return snap
    for clip in ['Idle','Walk']:
        action=next(a for a in bpy.data.actions if clip in a.name)
        rig.animation_data_create().action=action
        rig.animation_data.use_nla=False
        a,b=action.frame_range
        first=sample(int(a))
        height=max(pt.z for pt in first['Body'])-min(pt.z for pt in first['Body'])
        assert 1.4<height<1.87,height
        other=sample(int(a+(b-a)*.42))
        displacement={n:max((x-y).length for x,y in zip(first[n],other[n])) for n in first}
        assert all(1e-6<d<1 for d in displacement.values()),displacement
        print('PASS',path.name,clip,len(parts),'parts, 163 bones, moving meshes, body height',round(height,3),'m',flush=True)
