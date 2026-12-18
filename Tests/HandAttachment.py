"""Check avatar pose changes, attachment transforms and restoration in fresh Play."""
import asyncio
import json
from pathlib import Path
import runpy
import struct
import unreal as ue


async def check():
    root=Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_dir()))
    world=ue.get_editor_subsystem(ue.UnrealEditorSubsystem).get_game_world()
    if not world:
        raise RuntimeError('Start a fresh Play session')
    actor,=[a for a in ue.GameplayStatics.get_all_actors_of_class(world,ue.Actor)
            if a.get_component_by_class(ue.HccAvatarComponent)]
    avatar=actor.get_component_by_class(ue.HccAvatarComponent)
    make=runpy.run_path(str(root/'Tests/RuntimeWardrobe.py'))['preset']
    catalog=json.loads((root/'SourceArt/Props.json').read_text(encoding='utf-8'))
    choices=[row['code'] for row in catalog if row['slot']=='Prop']
    landmarks=json.loads((root/'Tools/Preview/palm.json').read_text())
    poses_by_profile=json.loads((root/'Tools/Preview/handKeys.json').read_text())
    results={}
    tag='HccRosettePreview'
    def shield(enabled):
        tags=[t for t in avatar.get_editor_property('component_tags') if str(t)!=tag]
        avatar.set_editor_property('component_tags',tags+([ue.Name(tag)] if enabled else []))

    def fingers(body,side):
        wrist=body.get_socket_transform('wrist_'+side,ue.RelativeTransformSpace.RTS_WORLD)
        return [wrist.inverse_transform_location(body.get_socket_location(f'finger{digit}_3_{side}'))
                for digit in range(1,6)]

    def difference(before,after):
        return [(a-b).length() for a,b in zip(before,after)]

    async def put(family,code=None,**kw):
        equipment=dict(Outfit='OutfitSport')
        if code:
            equipment['Prop']=code
        txt=make(family,equipment,{})
        for key,value in kw.items():
            txt=txt.replace('\n'+key+' 00000000','\n'+key+' '+struct.pack('>f',value).hex())
        if not avatar.apply_preset_text(txt):
            raise RuntimeError(avatar.get_build_status())
        for _ in range(150):
            await asyncio.sleep(.025)
            if avatar.get_build_status().startswith('Ready'):
                break
        if not avatar.get_build_status().startswith('Ready'):
            raise RuntimeError(avatar.get_build_status())
        items=actor.get_components_by_class(ue.ProceduralMeshComponent)
        left=tag in [str(t) for t in avatar.get_editor_property('component_tags')]
        if len(items)!=int(bool(code))+int(left):
            raise RuntimeError('Missing or duplicate visual component')
        body=avatar.get_body()
        if left:
            panel,=[i for i in items if str(i.get_attach_socket_name())=='wrist_L']
            if panel.get_attach_parent()!=body or not panel.is_visible() or panel.get_num_materials()<2:
                raise RuntimeError('Missing shield preview')
        if not code:
            return body,None
        item,=[i for i in items if str(i.get_attach_socket_name())=='wrist_R']
        if item.get_attach_parent()!=body or str(item.get_attach_socket_name())!='wrist_R' or not item.is_visible():
            raise RuntimeError('Wrong attachment')
        return body,item

    for family in ('Female','Male'):
        shield(False)
        body,_=await put(family)
        rest={s:fingers(body,s) for s in 'LR'}
        def position(name):
            p=body.get_socket_transform(name,ue.RelativeTransformSpace.RTS_COMPONENT).translation
            return ue.Vector(p.x,p.z,p.y)
        original={key['name']:position(key['name']) for key in poses_by_profile[family]}
        pose_error=0.
        poses={}
        for left,right in [(True,False),(True,True),(False,True),(False,False)]:
            shield(left)
            body,_=await put(family,choices[0] if right else None)
            key=('L' if left else '')+('R' if right else '') or 'Rest'
            poses[key]={}
            for entry in poses_by_profile[family]:
                name=entry['name']
                if name[-1] not in key or key=='Rest':
                    continue
                origin=ue.Vector(*landmarks[family]['center'])
                if name.endswith('_L'):
                    origin.x=-origin.x
                q=ue.Quat(*entry['q'])
                expected=origin+q.rotate_vector(original[name]-origin)+ue.Vector(*entry['offset'])
                pose_error=max(pose_error,(expected-position(name)).length())
            for s,on in [('L',left),('R',right)]:
                changes=difference(rest[s],fingers(body,s))
                poses[key][s]=[round(v,4) for v in changes]
                if (on and min(changes)<.05) or (not on and max(changes)>.01):
                    raise RuntimeError((family,key,s,changes))
        if pose_error>.01:
            raise RuntimeError((family,'Unreal and browser pose differ',pose_error))
        x,y,z=landmarks[family]['center']
        # This project imports its two FBX skeletons with +Y forward and Z up.
        center=ue.Vector(x,z,y)
        def local():
            return body.get_world_transform().inverse_transform_location(item.get_world_location())
        max_error=0.
        for code in choices:
            body,item=await put(family,code)
            max_error=max(max_error,(local()-center).length())
        if max_error>.01:
            raise RuntimeError((family,'Unexpected attachment position',max_error))
        for size in (-1.,1.,0.):
            body,item=await put(family,choices[0],HandSize=size)
            distance=(local()-center).length()
            if (size==0 and distance>.01) or (size!=0 and distance<1):
                raise RuntimeError((family,'Hand size response',size,distance))
        shield(True)
        body,item=await put(family,choices[0],HandSize=.35,ForearmLength=.15,Stature=.15)
        baseline={s:fingers(body,s) for s in 'LR'}
        motion={}
        for action in ('Idle','Walk'):
            path='/HumanCharacterCreator/Characters/'+family+'/A_'+family+'_'+action
            clip=ue.load_asset(path)
            if not clip:
                raise RuntimeError('Missing clip '+path)
            body.play_animation(clip,True)
            samples=[]
            pose_drift=0.
            for i in range(15):
                await asyncio.sleep(.09)
                pos=item.get_world_location()
                relative=body.get_socket_transform('wrist_R',ue.RelativeTransformSpace.RTS_WORLD).inverse_transform_location(pos)
                samples.append((pos,relative))
                for side in 'LR':
                    pose_drift=max(pose_drift,max(difference(baseline[side],fingers(body,side))))
            travel=max((pos-samples[0][0]).length() for pos,_ in samples)
            drift=max((point-samples[0][1]).length() for _,point in samples)
            if travel<.01 or drift>.01 or pose_drift>.01:
                raise RuntimeError((family,action,travel,drift,pose_drift))
            motion[action]=dict(travelCm=travel,driftCm=drift,fingerDriftCm=pose_drift)
        shield(False)
        await put(family)
        results[family]=dict(items=len(choices),maxErrorCm=max_error,animations=motion,poseChangesCm=poses,
                             maxPoseErrorCm=pose_error)
    return results
