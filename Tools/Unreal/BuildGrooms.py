"""Import offline strand bundles into new packages. Never reimport over an edited groom."""
from pathlib import Path
import json
import re
import unreal as ue

SOURCE=Path(ue.Paths.convert_relative_path_to_full(ue.Paths.project_saved_dir()))/'CharacterLab/Grooms'
DEST='/Game/CharacterLab/Grooms'


def build(file,folder=DEST):
    name=file.stem
    asset_path=folder+'/'+name
    if ue.EditorAssetLibrary.does_asset_exist(asset_path):
        groom=ue.EditorAssetLibrary.load_asset(asset_path)
    else:
        task=ue.AssetImportTask()
        task.set_editor_properties(dict(filename=str(file), destination_name=name, destination_path=folder,
            factory=ue.HairStrandsFactory(),options=ue.GroomImportOptions(),automated=True,replace_existing=False,save=False))
        ue.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
        assets=[o for o in task.get_objects() if isinstance(o,ue.GroomAsset)]
        if len(assets)!=1:
            raise RuntimeError('Enable Alembic Hair Importer and check '+name)
        groom=assets[0]
    groups=groom.get_editor_property('hair_groups_info')
    curves=sum(g.get_editor_property('num_curves') for g in groups)
    length=max(g.get_editor_property('max_curve_length') for g in groups)
    if curves!=len(json.loads(file.with_suffix('.json').read_text())) or not .1<length<240:
        raise ValueError((name,curves,length))
    if not ue.EditorAssetLibrary.save_loaded_asset(groom,only_if_is_dirty=True):
        raise RuntimeError(name)
    return dict(path=groom.get_path_name(),curves=curves,longestCm=length)


def edit_name(code,variant):
    if not re.fullmatch(r'(?:FHB|FHL|FHS|MHL|MHS|MHT)-(?:0[1-9]|10)',code):
        raise ValueError('Choose a catalog cut, for example FHL-01')
    if variant and not re.fullmatch('[A-Za-z][A-Za-z0-9_]{0,31}',variant):
        raise ValueError('Invalid edit name')
    return 'GR_'+code.replace('-','_')+('_'+variant if variant else '')


def import_edit(code,variant):
    """Import one Blender return into a separate package, preserving all prior cuts."""
    if ue.get_editor_subsystem(ue.UnrealEditorSubsystem).get_game_world():
        raise RuntimeError('End Play before importing an edit')
    if not variant:
        raise ValueError('An edit needs a variant name')
    name=edit_name(code,variant)
    folder=DEST+'/Edits'
    if ue.EditorAssetLibrary.does_asset_exist(folder+'/'+name):
        raise FileExistsError('Edit already exists. Use a new variant name')
    file=SOURCE.parent/'GroomEdits'/(name+'.abc')
    if not file.is_file() or not file.with_suffix('.json').is_file():
        raise FileNotFoundError('Missing Blender return bundle for '+name)
    return build(file,folder)


def preview_edit(code,variant=''):
    """Swap only the active Play preview. An empty variant restores the original cut."""
    base=edit_name(code,'')
    name=edit_name(code,variant)
    world=ue.get_editor_subsystem(ue.UnrealEditorSubsystem).get_game_world()
    if not world:
        raise RuntimeError('Start Play and enable strands on '+code)
    matches=[]
    for actor in ue.GameplayStatics.get_all_actors_of_class(world,ue.Actor):
        if not actor.get_component_by_class(ue.HccAvatarComponent):
            continue
        for component in actor.get_components_by_class(ue.GroomComponent):
            current=component.get_editor_property('groom_asset')
            if current and (current.get_name()==base or current.get_name().startswith(base+'_')):
                matches.append(component)
    if len(matches)!=1:
        raise RuntimeError('Expected one visible avatar with strands on '+code)
    # EditorAssetLibrary rejects loads while a game world is running.
    target=ue.load_asset(DEST+('/Edits/' if variant else '/')+name+'.'+name)
    if not isinstance(target,ue.GroomAsset):
        raise RuntimeError('Import the requested edit first')
    component=matches[0]
    dye=component.get_material(0)
    component.set_groom_asset(target)
    if dye:
        component.set_material(0,dye)
    return target.get_path_name()


def hair_material():
    name='M_StrandDye'
    path='/Game/CharacterLab/Grooms'
    mell=ue.MaterialEditingLibrary
    if ue.EditorAssetLibrary.does_asset_exist(path+'/'+name):
        return ue.EditorAssetLibrary.load_asset(path+'/'+name).get_path_name()
    mat=ue.AssetToolsHelpers.get_asset_tools().create_asset(name,path,ue.Material,ue.MaterialFactoryNew())
    mat.set_editor_properties(dict(used_with_hair_strands=True,shading_model=ue.MaterialShadingModel.MSM_HAIR))
    for i,(label,value,slot) in enumerate([('StyleTint',ue.LinearColor(.15,.05,.025,1),ue.MaterialProperty.MP_BASE_COLOR),('Roughness',.43,ue.MaterialProperty.MP_ROUGHNESS),('Specular',.35,ue.MaterialProperty.MP_SPECULAR)]):
        kind=ue.MaterialExpressionVectorParameter if i==0 else ue.MaterialExpressionScalarParameter
        param=mell.create_material_expression(mat,kind,-460,-220+i*240)
        param.set_editor_properties(dict(parameter_name=label,default_value=value))
        if not mell.connect_material_property(param,'',slot):
            raise RuntimeError(label)
    errors=list(mell.recompile_material(mat))
    if errors:
        raise RuntimeError(errors)
    if not ue.EditorAssetLibrary.save_loaded_asset(mat,False):
        raise RuntimeError(name)
    return mat.get_path_name()


if __name__=='__main__':
    hair_material()
    results={}
    for source in sorted(SOURCE.glob('GR_*.abc')):
        results[source.stem]=build(source)
        ue.log(str(results[source.stem]))
    (SOURCE/'Grooms.json').write_text(json.dumps(results,indent=2))
