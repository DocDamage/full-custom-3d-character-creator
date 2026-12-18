"""Import only the known FBX artifact of a completed local Unreal conversion."""
import hashlib
import json
from pathlib import Path
import re
import unreal as u

ROOT=Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir()))/'Saved/CharacterLab/GameReady'


def latest():
    for path in sorted(ROOT.glob('Run-*/Report.json'),key=lambda p:p.stat().st_mtime_ns,reverse=True):
        if not re.fullmatch('Run-[A-Za-z0-9]+',path.parent.name) or path.resolve().parent.parent!=ROOT.resolve():
            continue
        data=json.loads(path.read_text(encoding='utf8'))
        if data.get('status')!='ok' or data.get('delivery')!='Character_unreal.fbx':
            continue
        src=path.parent/'Character_unreal.fbx'
        if src.resolve().parent!=path.parent.resolve() or not src.is_file() or (
                hashlib.sha256(src.read_bytes()).hexdigest()!=data.get('deliverySha256')):
            raise RuntimeError('FBX changed or incomplete. Re-run Make Game Ready.')
        return src,data
    raise RuntimeError('Use Make Game Ready with the Unreal destination first.')


def apply_surface(folder,recipe,meshes):
    """Keep PBR on uncertain matches. Use folder=None for a transient preview."""
    if not recipe or not recipe.get('index'):
        return []
    parent=u.EditorAssetLibrary.load_asset('/HumanCharacterCreator/Characters/Styles/ShaderV1/M_StyleSurface')
    if not parent:
        raise ValueError('Run ImportLab to generate the Character Lab material parents')
    mel=u.MaterialEditingLibrary
    cache={}
    def clean(text):
        return re.sub('[^a-z0-9]','',str(text).lower())
    for mesh in meshes:
        slots=mesh.get_editor_property('materials' if isinstance(mesh,u.SkeletalMesh) else 'static_materials')
        for slot_id,slot in enumerate(slots):
            source=slot.get_editor_property('material_interface')
            if not source:
                continue
            key=source.get_name()
            names={clean(key),clean(slot.get_editor_property('material_slot_name'))}
            matches=[m for m in recipe['materials'] if clean(m['name']) in names]
            if len(recipe['materials'])==1:
                matches=recipe['materials']
            if len(matches)!=1 or matches[0]['textured'] or matches[0]['alpha']!='OPAQUE':
                u.log_warning('Preserving textured, transparent or unmatched material '+key)
                continue
            m=matches[0]
            cache_id=(source.get_path_name(),m['name'])
            if cache_id not in cache:
                family=next((f for f in recipe['families'] if f.lower() in m['name'].lower()),'Cloth')
                if m['metallic']>.65:
                    family='Metal'
                binding=recipe.get('bindings',{}).get(clean(m['name']),{})
                family=binding.get('family',family)
                scale=recipe['families'][family]/100
                main=[recipe['index'],recipe['main'][1]*(1 if recipe['index'] in (4,5) else scale),scale]
                values=dict(StyleTint=m['base'][:3],HccMain=main,HccCurve=recipe['curve'],
                            HccPattern=recipe['pattern'],HccInk=recipe['ink'],
                            HccAccent=binding.get('accent',[-2,0,0]),
                            HccFamily=binding.get('parameters',[float(m['metallic']),float(family=='Hair'),float(family in ('Skin','Eyes'))]))
                mi=(u.MaterialInstanceConstant() if folder is None else
                    u.AssetToolsHelpers.get_asset_tools().create_asset('MI_Look_'+str(len(cache)),folder,
                        u.MaterialInstanceConstant,u.MaterialInstanceConstantFactoryNew()))
                mel.set_material_instance_parent(mi,parent)
                for name,color in values.items():
                    if not mel.set_material_instance_vector_parameter_value(mi,name,u.LinearColor(*color,1)):
                        raise RuntimeError('Missing surface parameter '+name)
                mel.update_material_instance(mi)
                cache[cache_id]=mi
            mesh.set_material(slot_id,cache[cache_id])
    return list(cache.values())


def run():
    if u.get_editor_subsystem(u.LevelEditorSubsystem).is_in_play_in_editor():
        raise RuntimeError('End Play before FBX import. Interchange needs editor mode for persistent materials.')
    src,data=latest()
    folder='/Game/CharacterLab/Imports/'+src.parent.name.replace('-','_')
    reg=u.AssetRegistryHelpers.get_asset_registry()
    if reg.get_assets_by_path(folder,recursive=True):
        raise RuntimeError('This run already has assets. Preserving '+folder)
    expected=data['artifacts'][0]
    skinned=bool(expected['skins'])
    options=u.FbxImportUI()
    options.set_editor_property('automated_import_should_detect_type',False)
    options.set_editor_property('mesh_type_to_import',u.FBXImportType.FBXIT_SKELETAL_MESH if skinned else u.FBXImportType.FBXIT_STATIC_MESH)
    options.set_editor_property('import_as_skeletal',skinned)
    options.set_editor_property('import_animations',skinned and bool(expected['animations']))
    options.set_editor_property('create_physics_asset',False)
    options.set_editor_property('import_mesh',True)
    options.set_editor_property('import_materials',True)
    options.set_editor_property('import_textures',True)
    options.get_editor_property('skeletal_mesh_import_data').set_editor_property('import_morph_targets',True)
    task=u.AssetImportTask()
    for key,value in dict(filename=str(src),destination_path=folder,options=options,
                          automated=True,replace_existing=False,save=False).items():
        task.set_editor_property(key,value)
    u.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    objects=list(task.get_objects())
    meshes=[a for a in objects if isinstance(a,u.SkeletalMesh if skinned else u.StaticMesh)]
    if not meshes or (skinned and not all(m.get_editor_property('skeleton') for m in meshes)) or (
            not skinned and not all(m.get_num_lods() and m.get_num_triangles(0)>0 for m in meshes)):
        raise RuntimeError('Missing mesh or skeleton after FBX import')
    if not all(o.get_path_name().startswith(folder+'/') for o in objects):
        raise RuntimeError('Unexpected package outside the import folder')
    objects.extend(apply_surface(folder,data.get('surface'),meshes))
    packages=list({x.get_outermost() for x in objects})
    if not u.EditorLoadingAndSavingUtils.save_packages(packages,False):
        raise RuntimeError('Could not save import')
    result=[x.get_path_name() for x in objects]
    (src.parent/'UnrealImport.json').write_text(json.dumps(result,indent=2),encoding='utf8')
    u.log('Game Ready imported '+str(len(meshes))+' meshes into '+folder)
    return result


if __name__=='__main__':
    run()
