"""Run in Blender with -b --factory-startup --python-exit-code 1 -P Tests/ExportImport.py -- output-directory."""
import bpy
import sys
from pathlib import Path
from mathutils import Vector

folder=Path(sys.argv[sys.argv.index('--')+1]).resolve()
paths=sorted(folder.glob('CL_*.glb'))+sorted(folder.glob('CL_*_FBX*/*.fbx'))+sorted(folder.glob('CL_*_Mixamo_T.obj'))
assert paths
for path in paths:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    op={'.glb':bpy.ops.import_scene.gltf,'.fbx':bpy.ops.import_scene.fbx,'.obj':bpy.ops.wm.obj_import}[path.suffix]
    assert 'FINISHED' in op(filepath=str(path))
    scene=bpy.context.scene
    parts=[o for o in scene.objects if o.type=='MESH' and (path.suffix=='.obj' or o.find_armature())]
    rigs=[o for o in scene.objects if o.type=='ARMATURE']
    actions=list(bpy.data.actions)
    if path.suffix=='.obj':
        assert not rigs and len(parts)==1 and parts[0].dimensions.x>1.3
        world=[(parts[0].matrix_world @ Vector(pt)).z for pt in parts[0].bound_box]
        assert max(world)-min(world)>1.3
        print('PASS',path.name,list(parts[0].dimensions))
        continue
    assert len(rigs)==1
    rig=rigs[0]
    assert rig.data.bones.get('head') and len(rig.data.bones)>=163
    if path.stem.startswith('A_'):
        assert actions and not parts
    else:
        assert parts and all(m.find_armature()==rig for m in parts)
        tri=sum(len(m.data.polygons) for m in parts)
        assert tri>15000
        bounds=[(m.matrix_world @ Vector(pt)).z for m in parts for pt in m.bound_box]
        print('mesh',tri,'triangles, world height',max(bounds)-min(bounds),'images',len(bpy.data.images))
        assert 1.3<max(bounds)-min(bounds)<2.2
        assert len(bpy.data.images)>=4
        assert any(m.data.color_attributes for m in parts)
    if 'Armor' not in path.name and (path.suffix=='.glb' or 'Unity' in path.name):
        assert len(actions)>=2 and rig.data.bones.get('CL_Tail_00_00') and rig.data.bones.get('CL_Wing_L_03')
    if actions:
        rig.animation_data_create()
        for track in rig.animation_data.nla_tracks:track.mute=True
        for action in actions:
            rig.animation_data.action=action
            first,last=map(round,action.frame_range)
            assert last-first>10
            for name in ['upperarm01_L','CL_Wing_L_03','CL_Tail_00_00']:
                bone=rig.pose.bones.get(name)
                if bone is None:continue
                scene.frame_set(first);q=bone.matrix.to_quaternion()
                scene.frame_set(first+5);rot=bone.matrix.to_quaternion()
                assert abs(q.dot(rot))<.999999999,(path,name,action.name)
    print('PASS',path.name,len(rig.data.bones),'joints,',len(actions),'actions')
