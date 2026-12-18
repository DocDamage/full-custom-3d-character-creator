"""Check optional cosmetic static meshes in a fresh Character Lab Play session."""
import asyncio
import json
from pathlib import Path
import runpy
import unreal as ue

# Independent mesh-local contact points. The origin in each downloaded asset varies.
CONTACTS={
    'SM_axe2':(0.22,0.13,3),
    'SM_axe3':(-0.07,-0.04,0),
    'SM_axe4':(-0.27,0.03,7),
    'SM_axe5':(-0.28,0,4),
    'SM_axe6':(-0.17,0,2),
    'SM_axe7a':(3.21,0,4),
    'SM_axe8':(0.95,0,5),
    'SM_Axe':(0,0,8),
    'SM_Bow':(11.15,0,-0.7),
    'SM_Crossbow':(35.5,0,0.2),
    'SM_Dagger':(0,0,27),
    'SM_Mace':(0,0,0),
    'SM_Scythe':(0.43,0,6),
    'SM_Shield_1':(-10.72,-4.26,5.6),
    'SM_Shield_2':(-12.53,-2.98,1.85),
    'SM_Shield_3':(0,0.57,-0.9),
    'SM_Spear':(0,0,105),
    'SM_Staff':(0,0,10),
    'SM_Sword_1':(0,0,71.7),
    'SM_Sword_2':(0,0,68.7),
    'SM_Sword_3':(0,0,82.2),
    'SM_ThrowingAxe':(0,0,19.4),
}


def select(avatar,right=None,left=None):
    tags=[t for t in avatar.get_editor_property('component_tags')
          if not str(t).startswith('HccFab.') and str(t)!='HccRosettePreview']
    for name in (right,left):
        if name:
            tags.append(ue.Name('HccFab.'+name))
    avatar.set_editor_property('component_tags',tags)


async def check():
    base=Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_dir()))
    rt=runpy.run_path(str(base/'Tests/RuntimeWardrobe.py'))
    actor,avatar=rt['preview']()
    palms=json.loads((base/'Tools/Preview/palm.json').read_text())
    right=[n for n in CONTACTS if 'Shield' not in n]
    left=[n for n in CONTACTS if 'Shield' in n]
    stats={}
    for family in ('Female','Male'):
        async def show(r=None,l=None,outfit='OutfitSport',values=None,vault=None):
            select(avatar,r,l)
            eq=dict(Outfit=outfit,Hair='Hair')
            if vault:
                eq['Prop']=vault
            if not avatar.apply_preset_text(rt['preset'](family,eq,{},morphs=values)):
                raise RuntimeError(avatar.get_build_status())
            await rt['wait_for_preview'](avatar)
            body=avatar.get_body()
            meshes=actor.get_components_by_class(ue.StaticMeshComponent)
            if len(meshes)!=int(bool(r))+int(bool(l)):
                raise RuntimeError(('Stale or absent preview',family,r,l,len(meshes)))
            mapping={}
            for m in meshes:
                key=m.get_editor_property('static_mesh').get_name()
                side='L' if key==l else 'R'
                if (key not in (r,l) or not m.is_visible() or m.get_attach_parent()!=body or
                        str(m.get_attach_socket_name())!='wrist_'+side or m.get_collision_enabled()!=ue.CollisionEnabled.NO_COLLISION):
                    raise RuntimeError(('Wrong hand or binding',family,r,l,key,side))
                if not m.get_num_materials() or any(not m.get_material(i) for i in range(m.get_num_materials())):
                    raise RuntimeError(('Missing material',key))
                mapping[side]=(m,ue.Vector(*CONTACTS[key]))
            return body,mapping

        def contact(item):
            m,p=item
            return m.get_world_transform().transform_location(p)

        def wrist_offset(body,side,item):
            wrist=body.get_socket_transform('wrist_'+side,ue.RelativeTransformSpace.RTS_WORLD)
            return wrist.inverse_transform_location(contact(item))

        def fingers(body,side):
            wrist=body.get_socket_transform('wrist_'+side,ue.RelativeTransformSpace.RTS_WORLD)
            return [wrist.inverse_transform_location(body.get_socket_location(f'finger{d}_3_{side}')) for d in range(1,6)]

        body,_=await show()
        rest={s:fingers(body,s) for s in 'LR'}
        x,y,z=palms[family]['center']
        expected={'R':ue.Vector(x,z,y),'L':ue.Vector(-x,z,y)}
        worst=0.
        checked=set()
        for r,l in [(None,left[0]),(right[0],None)]+[(n,left[i%len(left)]) for i,n in enumerate(right)]:
            body,items=await show(r,l)
            for s in 'LR':
                changes=[(a-b).length() for a,b in zip(fingers(body,s),rest[s])]
                if (s in items and min(changes)<.02) or (s not in items and max(changes)>.01):
                    raise RuntimeError(('Finger state',family,r,l,s,changes))
                if s in items:
                    actual=body.get_world_transform().inverse_transform_location(contact(items[s]))
                    error=(actual-expected[s]).length()
                    if error>.02:
                        raise RuntimeError(('Palm offset',family,r,l,s,error))
                    worst=max(worst,error)
            checked.update(n for n in [r,l] if n)
        if checked!=set(CONTACTS):
            raise RuntimeError('Incomplete mesh coverage')
        for size in (-.5,.5,0.):
            body,items=await show(right[0],left[0],'OutfitB',dict(HandSize=size))
            for s,item in items.items():
                actual=body.get_world_transform().inverse_transform_location(contact(item))
                delta=(actual-expected[s]).length()
                if (size==0 and delta>.02) or (size!=0 and delta<.1):
                    raise RuntimeError(('Hand resize/reset',family,s,size,delta))
        stock=json.loads((base/'SourceArt/Props.json').read_text(encoding='utf8'))
        code=next(row['code'] for row in stock if row['slot']=='Prop')
        for active in (True,False):
            body,items=await show(right[0] if active else None,left[0],vault=code)
            visible=[p for p in actor.get_components_by_class(ue.ProceduralMeshComponent)
                     if str(p.get_attach_socket_name())=='wrist_R' and p.is_visible()]
            if len(visible)!=int(not active):
                raise RuntimeError('Existing prop override did not restore')
        body,items=await show('SM_Sword_1',left[2],values=dict(HandSize=.18,ForearmLength=.12,Stature=.18))
        drift=0.
        for action in ('Idle','Walk'):
            clip=ue.load_asset('/HumanCharacterCreator/Characters/'+family+'/A_'+family+'_'+action)
            if not clip:
                raise RuntimeError('Missing animation')
            offsets={s:wrist_offset(body,s,item) for s,item in items.items()}
            start={s:contact(item) for s,item in items.items()}
            body.play_animation(clip,True)
            travel={'L':0.,'R':0.}
            for _ in range(13):
                await asyncio.sleep(.09)
                for s,item in items.items():
                    travel[s]=max(travel[s],(contact(item)-start[s]).length())
                    drift=max(drift,(wrist_offset(body,s,item)-offsets[s]).length())
            if min(travel.values())<.01 or drift>.02:
                raise RuntimeError(('Animation binding',family,action,drift,travel))
        await show(outfit='OutfitA')
        stats[family]=dict(models=len(checked),maxAnchorErrorCm=worst,maxAnimationDriftCm=drift)
    select(avatar)
    if not avatar.apply_preset_text(rt['preset']('Female',dict(Outfit='OutfitSport',Hair='Hair'),{})):
        raise RuntimeError(avatar.get_build_status())
    await rt['wait_for_preview'](avatar)
    return stats
