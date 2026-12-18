"""Exercise the live creator in a fresh PIE session using await check(all_cuts=True).
Use await check_morphs() for the head library, size chart and body mass sweep.
The test swaps the preview. It never writes a look or changes a level.
"""
import asyncio
import json
from pathlib import Path
import struct
import unreal as ue


def preset(family, equipment, settings, *, morphs=None, shader=None):
    base=Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_dir()))
    text=(base/'Tests/Shader_Travel.hcc').read_text().split('equipment ')[0]
    text=text.replace('profile Female','profile '+family).replace('character Female_Samurai','character RuntimeCheck')
    for key,value in (morphs or {}).items():
        prefix='\n'+key+' '
        if text.count(prefix+'00000000\n')!=1:
            raise ValueError('Expected one neutral input for '+key)
        text=text.replace(prefix+'00000000\n',prefix+struct.pack('>f',value).hex()+'\n')
    text+='equipment '+str(len(equipment))+'\n'
    text+=''.join(k+' '+v+'\n' for k,v in sorted(equipment.items()))
    # A stylized cape needs the fitted mesh's dynamic material on every cloth slot.
    shader=shader or ('NoirInk' if settings.get('Cloth') else 'Realistic')
    text+='shader '+shader+'\ndefaults 1\ntweaks '+str(len(settings))+'\n'
    text+=''.join('Studio '+k+' '+str(v)+'\n' for k,v in sorted(settings.items()))
    return text+'colors 0\nend\n'


def preview():
    world=ue.get_editor_subsystem(ue.UnrealEditorSubsystem).get_game_world()
    if not world:
        raise RuntimeError('Start a fresh PIE session')
    models=[a for a in ue.GameplayStatics.get_all_actors_of_class(world,ue.Actor)
            if a.get_component_by_class(ue.HccAvatarComponent)]
    if len(models)!=1:
        raise RuntimeError('Expected one Character Lab avatar')
    actor=models[0]
    avatar=actor.get_component_by_class(ue.HccAvatarComponent)
    return actor,avatar


async def wait_for_preview(avatar):
    for _ in range(900):
        await asyncio.sleep(.05)
        status=avatar.get_build_status()
        if status.startswith('Ready'):
            return status
    raise RuntimeError(status)


def check_skin(body):
    # Check the live overrides. The asset's original materials can pass even
    # when the ones actually rendering all the morphs lack shader support.
    paths=[]
    for slot in ('Skin','SkinCovered'):
        mat=body.get_material(body.get_material_index(slot)).get_base_material()
        if not (mat.get_editor_property('used_with_skeletal_mesh') and
                mat.get_editor_property('used_with_morph_targets')):
            raise RuntimeError('Missing morph support on '+mat.get_path_name())
        paths.append(mat.get_path_name())
    return paths


async def check_morphs():
    """Check applied weights and material permutations. Visual fit still needs viewport review."""
    actor,avatar=preview()
    art=Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_dir()))/'SourceArt'
    heads=json.loads((art/'Heads.json').read_text(encoding='utf8'))
    parents=set()
    counts=dict(heads=0,chart=0,mass=0)

    async def apply(family,outfit,values,head=None,shader='Realistic'):
        items=dict(Outfit=outfit,Hair='Hair')
        if head:
            items['Face']=head
        if not avatar.apply_preset_text(preset(family,items,{},morphs=values,shader=shader)):
            raise RuntimeError((family,outfit,head,avatar.get_build_status()))
        await wait_for_preview(avatar)
        body=avatar.get_body()
        if body.get_skeletal_mesh_asset().get_name()!='SK_'+family:
            raise RuntimeError('Wrong profile')
        paths=check_skin(body)
        for path in paths:
            if ('/ShaderV1/' in path)!=(shader!='Realistic'):
                raise RuntimeError(('Wrong shader after switching',shader,path))
        parents.update(paths)
        return body

    for family,file in [('Female','Matrix.json'),('Male','MaleMatrix.json')]:
        for h in heads:
            if h['profile']!=family:
                continue
            body=await apply(family,'OutfitSport',h['values'],h['id'])
            for key in ('ChinWidth','TempleWidth','MouthWidth','NoseWidth'):
                if abs(body.get_morph_target(key)-h['values'].get(key,0))>.0001:
                    raise RuntimeError(('Wrong face morph',h['id'],key))
            counts['heads']+=1

        chart=json.loads((art/file).read_text(encoding='utf8'))
        rows=[]
        for chest,pelvis in zip(chart['chest']['steps'],chart['pelvis']['steps'],strict=True):
            rows.append(dict(zip(chart['chest']['keys']+chart['pelvis']['keys'],
                                 [v/100 for v in chest+pelvis],strict=True)))
        for outfit in ('OutfitSport','OutfitA','OutfitB'):
            # Cross zero and return to neutral without recreating the outfit.
            for i,values in enumerate(rows+[dict(BodyMass=x) for x in (1,-1,.7,-.7,0)]):
                group='chart' if i<len(rows) else 'mass'
                style='NoirInk' if i==len(rows)+3 else 'Realistic'
                body=await apply(family,outfit,values,shader=style)
                worn,=[p for p in actor.get_components_by_class(ue.SkeletalMeshComponent)
                       if p.get_skeletal_mesh_asset().get_name()=='SK_'+family+'_'+outfit and p.is_visible()]
                for key,low,high in [('BodyMass','BuildLean','BuildHeavy'),
                                     ('BreastSize','BreastSizeSmall','BreastSize'),
                                     ('Glutes','GlutesSmall','Glutes')]:
                    value=values.get(key,0)
                    for name,active in [(low,value<0),(high,value>0)]:
                        weight=body.get_morph_target(name)
                        if ((weight>0)!=active or abs(weight-worn.get_morph_target(name))>.0001):
                            raise RuntimeError(('Wrong fit',family,outfit,i,name,weight,worn.get_morph_target(name)))
                if body.get_morph_target('ChinWidth')!=0:
                    raise RuntimeError('Head did not reset')
                counts[group]+=1
    await apply('Female','OutfitSport',{})
    if counts['heads']!=len(heads) or not heads:
        raise RuntimeError('Incomplete head coverage')
    return dict(**counts,parents=sorted(parents))


async def check(all_cuts=False, audit=None):
    actor,avatar=preview()
    results=[]

    def submit(family,items,settings):
        if not avatar.apply_preset_text(preset(family,items,settings)):
            raise RuntimeError(avatar.get_build_status())

    async def inspect(family,outfit,groom=None,cloth=None,mutable=True,hidden=()):
        status=await wait_for_preview(avatar)
        if (' / Mutable' in status)!=mutable or 'unavailable' in status:
            raise RuntimeError(status)
        body=avatar.get_body()
        check_skin(body)
        if body.get_skeletal_mesh_asset().get_name()!='SK_'+family:
            raise RuntimeError('Stale body')
        parts=actor.get_components_by_class(ue.SkeletalMeshComponent)
        visible=[p.get_skeletal_mesh_asset().get_name() for p in parts if p.is_visible()]
        if 'SK_'+family+'_'+outfit not in visible:
            raise RuntimeError(visible)
        worn=next(p for p in parts if p.get_skeletal_mesh_asset().get_name()=='SK_'+family+'_'+outfit)
        lods=worn.get_num_lods()
        if not lods:
            raise RuntimeError('Outfit has no renderable LOD')
        for lod in range(lods):
            missing={str(slot) for idx,slot in enumerate(worn.get_material_slot_names())
                     if not worn.is_material_section_shown(idx,lod)}
            if missing!=set(hidden):
                raise RuntimeError(('Unexpected hidden garment sections',outfit,lod,missing,hidden))
        hair=actor.get_components_by_class(ue.GroomComponent)
        capes=actor.get_components_by_class(ue.ChaosClothComponent)
        if len(hair)!=int(bool(groom)) or len(capes)!=int(bool(cloth)):
            raise RuntimeError((status,len(hair),len(capes)))
        if hair and hair[0].get_editor_property('groom_asset').get_name()!=groom:
            raise RuntimeError('Stale hair')
        if hair and (not isinstance(hair[0].get_attach_parent(),ue.ProceduralMeshComponent)
                     or not isinstance(hair[0].get_material(0),ue.MaterialInstanceDynamic)):
            raise RuntimeError('Missing hair mount or dye')
        if capes:
            cape=capes[0]
            if (cape.get_asset().get_name()!=cloth or not cape.is_simulation_enabled()
                    or cape.is_simulation_suspended() or cape.get_attach_parent()!=body):
                raise RuntimeError('Cloth binding')
            if any(name.endswith('Cape') for name in visible):
                raise RuntimeError('Duplicate cape')
            source=next(p for p in parts if p.get_skeletal_mesh_asset().get_name().endswith('Cape'))
            for i,slot in enumerate(cape.get_asset().get_editor_property('materials')):
                key=str(slot.material_slot_name).removeprefix('M_')
                index=source.get_material_index(key)
                if index<0 or cape.get_material(i)!=source.get_material(index):
                    raise RuntimeError(('Cape material mismatch',key))
        results.append((status,visible))
        if audit is not None:
            audit.append(dict(profile=family,status=status,outfit=outfit,groom=groom,
                              cloth=cloth,hidden=list(hidden),lods=lods,visible=visible))

    for family in ['Female','Male']:
        submit(family,dict(Hair='Hair',Outfit='OutfitSport'),dict(Mutable=1))
        await inspect(family,'OutfitSport')
        cut='FHL-01' if family=='Female' else 'MHS-04'
        groom='GR_'+cut.replace('-','_')
        items=dict(Hair=cut,Outfit='OutfitA',Cape='DawnCape')
        submit(family,items,dict(Mutable=1,Strands=1,Cloth=1))
        await inspect(family,'OutfitA',groom,'CA_'+family+'Cape')
        submit(family,items,dict(Mutable=1))
        await inspect(family,'OutfitA')
        if 'SK_'+family+'_DawnCape' not in results[-1][1]:
            raise RuntimeError('Fitted cape not restored')
        if family=='Female':
            items.update(Cape='ObsidianCape',Outfit='OutfitB')
            submit(family,items,dict(Mutable=1,Strands=1,Cloth=1))
            await inspect(family,'OutfitB',groom,'CA_FemaleObsidianCape')
        items.update(Head='DawnHead',Chest='DawnChest',Outfit='OutfitB')
        submit(family,items,dict(Mutable=1,Strands=1,TuckTop=1))
        await inspect(family,'OutfitB',hidden=('TrailLeather','TrailBrass'))
        items.update(Legs='DawnLegs',Feet='DawnFeet',Outfit='OutfitA')
        submit(family,items,dict(Mutable=1,TuckTop=1,TuckLegs=1,TuckShoes=1))
        await inspect(family,'OutfitA',hidden=('DayShirt','DayTrousers','DayShoes','DayTrim'))
        submit(family,items,dict(Mutable=1))
        await inspect(family,'OutfitA')

        # Isolate the chest plate so a single procedural component exposes
        # the exact shell vertices, independent of hairstyle and accessories.
        items=dict(Outfit='OutfitSport',Layer3='ARM-01.3')
        samples=[]
        for gap in (0,5,0):
            submit(family,items,dict(TuckTop=1,LayerGap=gap))
            await inspect(family,'OutfitSport',mutable=False,hidden=('SportTank',))
            shell,=actor.get_components_by_class(ue.ProceduralMeshComponent)
            vertices=ue.ProceduralMeshLibrary.get_section_from_procedural_mesh(shell,0)[0]
            samples.append(list(vertices[:32]))
        start,offset,restored=samples
        if not start or len(start)!=len(offset) or len(start)!=len(restored):
            raise RuntimeError('Missing or unstable shell geometry')
        displacement=max((a-b).length() for a,b in zip(start,offset))
        drift=max((a-b).length() for a,b in zip(start,restored))
        if displacement<.01:
            raise RuntimeError('Shell offset had no effect')
        if drift>.001:
            raise RuntimeError('Shell offset accumulated')
        if audit is not None:
            audit[-2]['shellOffsetMm']=5
            audit[-2]['maxLocalDisplacement']=displacement
            audit[-1]['maxResetDrift']=drift
        if all_cuts:
            groups=('FHB','FHL','FHS') if family=='Female' else ('MHL','MHS','MHT')
            for group in groups:
                for n in range(1,11):
                    cut=f'{group}-{n:02}'
                    dye='Ink' if n%2 else 'Honey'
                    submit(family,dict(Hair=cut,Dye=dye,Outfit='OutfitSport'),dict(Strands=1))
                    await inspect(family,'OutfitSport','GR_'+cut.replace('-','_'),mutable=False)
                    component,=actor.get_components_by_class(ue.GroomComponent)
                    tint=component.get_material(0).get_vector_parameter_value('StyleTint')
                    if abs(tint.r-(.01161 if dye=='Ink' else .57112))>.001:
                        raise RuntimeError(('Wrong dye',cut,dye,tint))
                    if not component.is_visible() or ue.SystemLibrary.get_component_bounds(component)[2]<=0:
                        raise RuntimeError(('Invisible strands',cut))
    submit('Female',dict(Outfit='OutfitA'),dict(Mutable=1))
    submit('Male',dict(Outfit='OutfitB'),dict(Mutable=1))
    submit('Female',dict(Outfit='OutfitSport',Hair='Hair'),{})
    await inspect('Female','OutfitSport',mutable=False)
    return results
