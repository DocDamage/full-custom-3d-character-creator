"""Run via Build.cmd in the full UE editor. No authoring scripts ship in game builds."""
from pathlib import Path
import ast
import hashlib
import json
import traceback
import unreal as u

PROJECT = Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir()))
ART = PROJECT / 'SourceArt'
OUT = PROJECT / 'Saved' / 'CharacterLab'
OUT.mkdir(parents=True, exist_ok=True)
PASS = OUT / 'ImportOK.json'
PASS.unlink(missing_ok=True)
TOOLS = u.AssetToolsHelpers.get_asset_tools()
LIB = u.EditorAssetLibrary
MEL = u.MaterialEditingLibrary
MOUNT = '/HumanCharacterCreator/Characters'
LEVEL = '/Game/CharacterLab/CharacterLab'
REPORT = {'engine':u.SystemLibrary.get_engine_version(), 'meshes':[], 'animations':[], 'map':LEVEL}
# Import is idempotent. Existing packages are checked and never overwritten.
SOURCE = {
    'Eyes': ('core/eyes/materials/brown_eye.png', .26),
    'Brows': ('system/eyebrows/eyebrow001/eyebrow001.png', .80),
    'Lashes': ('system/eyelashes/eyelashes01/eyelashes01.png', .76),
    'Teeth': ('system/teeth/teeth_base/teeth.png', .37),
    'Tongue': ('system/tongue/tongue01/tongue01_diffuse.png', .34)
}

def art_literal(filename, symbol):
    # Read constants without importing the Blender authoring environment.
    module = ast.parse((PROJECT/'Tools'/'Art'/filename).read_text(encoding='utf-8'))
    for node in module.body:
        if isinstance(node,ast.Assign) and isinstance(node.targets[0],ast.Name) and node.targets[0].id==symbol:
            return ast.literal_eval(node.value)
    raise ValueError(f'Missing {symbol} in {filename}')

COLORS = {v[0]:v[1:] for group in art_literal('wardrobe.py','PALETTE').values() for v in group}
FABRIC = {v[0]:v[1:] for v in art_literal('activewear.py','FABRIC')}
COLORS.update(FABRIC)
CATALOG = json.loads((ART / 'Catalog.json').read_text(encoding='utf-8'))
EQUIPMENT = CATALOG['equipment']
ARMOR_SETS = CATALOG['armorSets']

def put(obj, **kw):
    for name, value in kw.items():
        obj.set_editor_property(name,value)
    return obj

def checked(value, error):
    if not value:
        raise RuntimeError(error)
    return value

def import_one(path, directory, name, kind, options=None):
    checked(path.is_file(), f'Missing {path}')
    address = f'{directory}/{name}'
    if LIB.does_asset_exist(address):
        asset = LIB.load_asset(address)
        checked(isinstance(asset,kind), f'Name occupied by incompatible asset {address}')
        return asset, False
    job = put(u.AssetImportTask(), filename=str(path), destination_path=directory,
              destination_name=name, automated=True, replace_existing=False, save=False)
    if options:
        put(job,options=options)
    TOOLS.import_asset_tasks([job])
    items = [obj for obj in job.get_objects() if isinstance(obj,kind)]
    checked(len(items)==1, f'Expected one {kind.__name__} from {path}, received {len(items)}')
    asset = items[0]
    if asset.get_name()!=name:
        checked(LIB.rename_loaded_asset(asset,address), 'Importer did not preserve '+address)
    checked(asset.get_path_name().split('.')[0]==address,'Wrong path '+asset.get_path_name())
    return asset, True

# New assets live next to the original lit parents. Existing generated packages
# with an incompatible recipe are never silently overwritten or reused.
SURFACE = (PROJECT/'Tools/Unreal/CharacterSurface.hlsl').read_text(encoding='utf-8')
SHADER_DIGEST = hashlib.sha256(SURFACE.encode('utf-8')+
    (ART/'ShaderStyles.json').read_bytes()+(ART/'ColorRegions.json').read_bytes()+
    (PROJECT/'Tools/Unreal/ImportLab.py').read_bytes()).hexdigest()
REPORT.update(shader_revision=1,shader_digest=SHADER_DIGEST,shader_materials=[])

def generated(mat,existing):
    key='CharacterLabShaderRecipe'
    if existing:
        checked(str(LIB.get_metadata_tag(mat,key))==SHADER_DIGEST,
                'Stale or custom shader parent. Preserve edits and move this package to regenerate '+mat.get_path_name())
    else:
        LIB.set_metadata_tag(mat,key,SHADER_DIGEST)
    REPORT['shader_materials'].append(mat.get_path_name())

def surface_graph(mat,node,base,key='',glow=None):
    # Keep the existing graph's mask, tint chains, textures and vertex colors.
    put(mat,shading_model=u.MaterialShadingModel.MSM_UNLIT)
    rest=node(u.MaterialExpressionPreSkinnedPosition,-1600,1150)
    interp=node(u.MaterialExpressionVertexInterpolator,-1290,1150)
    checked(MEL.connect_material_expressions(rest,'',interp,''),'Pre-skinned vertex interpolation')
    sources={'HccBase':(base,key),'HccRest':(interp,''),
             'HccNormal':(node(u.MaterialExpressionPixelNormalWS,-1200,1360),''),
             'HccView':(node(u.MaterialExpressionCameraVectorWS,-1200,1540),''),
             'HccUV':(node(u.MaterialExpressionTextureCoordinate,-1200,1700),''),
             'HccGlow':(glow if glow is not None else node(u.MaterialExpressionConstant3Vector,-1200,1900,
                                                         constant=u.LinearColor(0,0,0,1)),'')}
    values={'HccMain':(0,1,1),'HccCurve':(.5,1,1),'HccPattern':(0,0,0),'HccInk':(.5,.25,0),
            'HccFamily':(0,0,0),'HccSpace':(0,0,1),'HccLeft':(1,0,0),'HccFront':(0,-1,0),
            'HccOrigin':(0,0,0),'HccAccent':(-2,0,0),'HccSpecific':(-2,0,0),
            'HccOther':(-2,0,0),'HccOtherIris':(-2,0,0)}
    for i,(name,rgb) in enumerate(values.items()):
        sources[name]=(node(u.MaterialExpressionVectorParameter,-760,900+190*i,
                            parameter_name=name,default_value=u.LinearColor(*rgb,1)),'')
    custom=node(u.MaterialExpressionCustom,-280,1100,description='Character Lab surface V1',
                output_type=u.CustomMaterialOutputType.CMOT_FLOAT3,code=SURFACE,
                inputs=[put(u.CustomInput(),input_name=name) for name in sources])
    for name,(expression,pin) in sources.items():
        checked(MEL.connect_material_expressions(expression,pin,custom,name),'Shader input '+name)
    checked(MEL.connect_material_property(custom,'',u.MaterialProperty.MP_EMISSIVE_COLOR),'Shader color')
    generated(mat,False)

def material(directory,slot,sex,armor=None,shader=False):
    original=directory
    if shader:directory+='/ShaderV1'
    name = f'M_{slot}'
    address = directory+'/'+name
    if LIB.does_asset_exist(address):
        mat=LIB.load_asset(address)
        checked(isinstance(mat,u.Material),f'Invalid material at {address}')
        if shader:generated(mat,True)
        return mat
    skin = slot in ('Skin','SkinCovered')
    mask = slot in ('Brows','Lashes','SkinCovered','BaseKnit','BaseBinding')
    metal = 0
    texture=None
    if skin or slot in SOURCE:
        if skin:
            src = f'system/skins/young_caucasian_{sex}/young_lightskinned_{sex}_diffuse.png'
            rough = .54
        else:
            src,rough = SOURCE[slot]
        texture,new = import_one(ART/'Upstream'/src,original,'T_'+('Skin' if skin else slot),u.Texture2D)
        if new:
            checked(LIB.save_loaded_asset(texture,False),'Could not save '+str(texture))
    elif armor:
        color,rough,metal=armor['palette'][slot]
    else:
        checked(slot in COLORS, 'Unknown imported slot '+slot)
        color,rough,metal=COLORS[slot]
    mat = checked(TOOLS.create_asset(name,directory,u.Material,u.MaterialFactoryNew()),address)
    if mask:
        put(mat,blend_mode=u.BlendMode.BLEND_MASKED,two_sided=True)
    elif armor or slot in FABRIC:
        put(mat,two_sided=True)
    def node(kind,x,y,**props):
        return put(MEL.create_material_expression(mat,kind,x,y),**props)
    inputs={}
    def output(n,p,key=''):
        if shader and p in (u.MaterialProperty.MP_BASE_COLOR,u.MaterialProperty.MP_EMISSIVE_COLOR):
            inputs[p]=(n,key)
            return
        checked(MEL.connect_material_property(n,key,p), 'Unconnected material property '+slot)
    prop = u.MaterialProperty
    if armor:
        # Only Dawnwarden has finish switches. Fixed palettes connect
        # linear color, roughness and metallic constants directly.
        switches=[]
        for index,finish in enumerate(EQUIPMENT['Finish'] if 'finishes' in armor else []):
            switch=node(u.MaterialExpressionScalarParameter,-900+330*index,-450,
                        parameter_name=finish,default_value=0.)
            switches.append((switch,armor['finishes'][finish][slot]))
        def constant(x,y,value):
            if isinstance(value,list):
                return node(u.MaterialExpressionConstant3Vector,x,y,constant=u.LinearColor(*value,1))
            return node(u.MaterialExpressionConstant,x,y,r=float(value))
        for index,(base,channel) in enumerate(((color,prop.MP_BASE_COLOR),
                                               (rough,prop.MP_ROUGHNESS),(metal,prop.MP_METALLIC))):
            y=480*index-180
            result=constant(-1280,y,base)
            if all(values[index]==base for _,values in switches):
                output(result,channel)
                continue
            for column,(switch,values) in enumerate(switches):
                x=-810+360*column
                alt=constant(x-270,y+220,values[index])
                mix=node(u.MaterialExpressionLinearInterpolate,x,y)
                for expr,pin in ((result,'A'),(alt,'B'),(switch,'Alpha')):
                    checked(MEL.connect_material_expressions(expr,'',mix,pin),'Armor '+slot+' '+pin)
                result=mix
            output(result,channel)
            if index==0 and slot=='DawnStone':
                glow=node(u.MaterialExpressionMultiply,-170,-420)
                checked(MEL.connect_material_expressions(result,'',glow,'A'),'Stone color')
                checked(MEL.connect_material_expressions(constant(-450,-540,.28),'',glow,'B'),'Stone intensity')
                output(glow,prop.MP_EMISSIVE_COLOR)
    elif texture:
        tex = node(u.MaterialExpressionTextureSample,-750,-150,texture=texture)
        if skin:
            tint = node(u.MaterialExpressionVectorParameter,-750,90,
                        parameter_name='SkinTint',default_value=u.LinearColor(1,1,1,1))
            mix = node(u.MaterialExpressionMultiply,-310,-60)
            checked(MEL.connect_material_expressions(tex,'RGB',mix,'A'),'Skin RGB')
            checked(MEL.connect_material_expressions(tint,'',mix,'B'),'Skin tint')
            output(mix,prop.MP_BASE_COLOR)
            if mask:
                hide=node(u.MaterialExpressionScalarParameter,-320,270,parameter_name='VisibleRegion',default_value=1.0)
                output(hide,prop.MP_OPACITY_MASK)
        else:
            output(tex,prop.MP_BASE_COLOR,'RGB')
            if mask:
                output(tex,prop.MP_OPACITY_MASK,'A')
    else:
        if slot in ('TrailLeather','TrailTwill','TrailBoots'):
            col=node(u.MaterialExpressionVectorParameter,-340,-240,
                     parameter_name='TrailTint',default_value=u.LinearColor(*color,1))
        else:
            col=node(u.MaterialExpressionConstant3Vector,-340,-240,constant=u.LinearColor(*color,1))
        output(col,prop.MP_BASE_COLOR)
        if mask:
            visible=node(u.MaterialExpressionScalarParameter,-320,260,parameter_name='VisibleRegion',default_value=1.0)
            output(visible,prop.MP_OPACITY_MASK)
    if not armor:
        output(node(u.MaterialExpressionConstant,-320,450,r=float(rough)),prop.MP_ROUGHNESS)
        output(node(u.MaterialExpressionConstant,-320,600,r=float(metal)),prop.MP_METALLIC)
    if shader:
        surface_graph(mat,node,*inputs[prop.MP_BASE_COLOR],glow=inputs.get(prop.MP_EMISSIVE_COLOR,(None,''))[0])
    MEL.set_material_usage(mat,u.MaterialUsage.MATUSAGE_SKELETAL_MESH)
    MEL.recompile_material(mat)
    checked(LIB.save_loaded_asset(mat,False),address)
    return mat

def style_material(glass,shader=False):
    # Procedural mesh colors are already linear. Keep the ordinary sections
    # opaque so layered feathers, strands and fabric receive depth testing.
    name = 'M_StyleGlass' if glass else 'M_StyleSurface'
    directory = MOUNT + '/Styles'+('/ShaderV1' if shader else '')
    address = directory + '/' + name
    if LIB.does_asset_exist(address):
        mat = LIB.load_asset(address)
        checked(isinstance(mat,u.Material) and mat.get_editor_property('two_sided'),
                'Incompatible style material ' + address)
        if shader:generated(mat,True)
        return address
    mat = checked(TOOLS.create_asset(name,directory,u.Material,u.MaterialFactoryNew()),address)
    put(mat,two_sided=True)
    if glass:
        put(mat,blend_mode=u.BlendMode.BLEND_TRANSLUCENT)
    def node(kind,x,y,**props):
        return put(MEL.create_material_expression(mat,kind,x,y),**props)
    vertex = node(u.MaterialExpressionVertexColor,-880,-100)
    tint = node(u.MaterialExpressionVectorParameter,-880,160,
                parameter_name='StyleTint',default_value=u.LinearColor(1,1,1,1))
    result = node(u.MaterialExpressionMultiply,-440,-80)
    checked(MEL.connect_material_expressions(vertex,'',result,'A'),'Style RGB')
    checked(MEL.connect_material_expressions(tint,'',result,'B'),'Style tint')
    prop = u.MaterialProperty
    if shader:surface_graph(mat,node,result)
    else:checked(MEL.connect_material_property(result,'',prop.MP_BASE_COLOR),'Style base color')
    rough = node(u.MaterialExpressionConstant,-400,200,r=.49)
    checked(MEL.connect_material_property(rough,'',prop.MP_ROUGHNESS),'Style roughness')
    if glass:
        checked(MEL.connect_material_property(vertex,'A',prop.MP_OPACITY),'Style transparency')
    MEL.recompile_material(mat)
    checked(LIB.save_loaded_asset(mat,False),address)
    return address

def options(master):
    # Use the exposed editor task settings. Actual imported names, morphs and rest poses
    # are authoritative, including where an active Interchange pipeline overrides options.
    cfg = put(u.FbxImportUI(),automated_import_should_detect_type=False,
              mesh_type_to_import=u.FBXImportType.FBXIT_SKELETAL_MESH,
              import_as_skeletal=True,import_mesh=True,import_animations=False,
              create_physics_asset=False,import_materials=False,import_textures=False)
    if master is not None:
        put(cfg,skeleton=master.get_editor_property('skeleton'))
    data = cfg.get_editor_property('skeletal_mesh_import_data')
    put(data,
        import_morph_targets=True,update_skeleton_reference_pose=False,
        use_t0_as_ref_pose=False,convert_scene=True,convert_scene_unit=True)
    # UE 5.9 exposes this through set_editor_property, but not hasattr.
    # The default 0.015 cm discards small deltas at the edge of a garment.
    put(data,morph_threshold_position=.0001)
    return cfg

def wearable_inventory(root,family):
    armor=json.loads((root/'Dawnwarden.json').read_text(encoding='utf-8'))
    sports=json.loads((root/'Sports.json').read_text(encoding='utf-8'))
    sport_file=f'SK_{family}_OutfitSport.fbx'
    checked('OutfitSport' in EQUIPMENT['Outfit'] and sports['profile']==family and
            sports['masterSha256']==armor['masterSha256'] and set(sports['fbx'])=={sport_file} and
            sorted(sports['fbx'][sport_file]['materials'])==sorted(FABRIC),
            f'{family} activewear inventory or palette mismatch')
    collection=json.loads((root/'Collection.json').read_text(encoding='utf-8'))
    checked(set(armor['finishes'])==set(EQUIPMENT['Finish']) and
            all(set(v)==set(armor['palette']) for v in armor['finishes'].values()),
            f'{family} armor palette mismatch')
    checked('finishes' not in collection,f'{family} collection must use fixed palettes')
    parts={}
    for style,spec in ARMOR_SETS.items():
        if family not in spec['profiles']:
            continue
        for slot in spec['slots']:
            part=style+slot
            checked(part in EQUIPMENT[slot] and part not in parts,f'Invalid {family} piece {part}')
            parts[part]=armor if style=='Dawn' else collection
    for data in (armor,collection):
        expected={f'SK_{family}_{part}.fbx' for part,owner in parts.items() if owner is data}
        checked(data['profile']==family and set(data['fbx'])==expected,f'{family} armor inventory mismatch')
        for name,record in data['fbx'].items():
            checked(record['materials'] and set(record['materials'])<=set(data['palette']),
                    f'{name} missing material colors')
    return parts,sports

def profile(family):
    root=ART/family
    build=json.loads((root/'Build.json').read_text())
    pieces,sports=wearable_inventory(root,family)
    directory=f'{MOUNT}/{family}'
    master=None
    for part in ('Body','OutfitSport','OutfitA','OutfitB','Hair',*pieces):
        stem='SK_'+family+('' if part=='Body' else '_'+part)
        src=root/(stem+'.fbx')
        manifest=pieces.get(part,sports if part=='OutfitSport' else build)
        record=manifest['fbx'][src.name]
        digest=hashlib.sha256(src.read_bytes()).hexdigest()
        checked(digest==record['sha256'],f'Modified FBX {src}. Update source manifest first.')
        mesh,new=import_one(src,directory,stem,u.SkeletalMesh,options(master))
        if part=='Body':
            master=mesh
        diagnostic=u.HccEditorAudit.check_starter_asset(mesh,master,part)
        checked(not diagnostic, f'{stem} failed asset validation. {diagnostic}')
        if part in pieces or part=='OutfitSport':
            diagnostic=u.HccEditorAudit.check_fit_morphs(mesh,record['keys'])
            checked(not diagnostic, f'{stem} failed fit validation. {diagnostic}')
        slots=mesh.get_editor_property('materials')
        names=[str(v.get_editor_property('material_slot_name')) for v in slots]
        checked(sorted(names)==sorted(record['materials']),f'{stem} section mismatch {names}')
        assigned=[]
        for index,slot in enumerate(names):
            value=slots[index]
            expected=material(directory+'/Materials',slot,family.lower(),pieces.get(part))
            material(directory+'/Materials',slot,family.lower(),pieces.get(part),True)
            assigned.append(expected)
            if new:
                # Unreal's Python array returns a copy of each struct.
                slots[index]=put(value,material_interface=expected)
            else:
                checked(value.get_editor_property('material_interface')==expected,
                        f'Existing {stem}.{slot} has a different material. Preserved.')
        if new:
            put(mesh,materials=slots)
            actual=[v.get_editor_property('material_interface') for v in mesh.get_editor_property('materials')]
            checked(actual==assigned, f'{stem} failed to bind its imported materials')
            checked(LIB.save_loaded_asset(mesh,False),'Failed to save mesh')
            if part=='Body':
                checked(LIB.save_loaded_asset(master.get_editor_property('skeleton'),False),'Skeleton save failed')
        REPORT['meshes'].append({'path':mesh.get_path_name(),'slots':names,'created':new,
                                 'candidate_fbx_sha256':digest})

    checks=json.loads((root/'Validation.json').read_text())
    for name in build['actions']:
        src=root/(name+'.fbx')
        digest=hashlib.sha256(src.read_bytes()).hexdigest()
        checked(digest==checks['clips'][name]['sha256'], 'Animation checksum mismatch for '+name)
        cfg=put(u.FbxImportUI(),automated_import_should_detect_type=False,import_as_skeletal=True,
                import_mesh=False,import_animations=True,import_materials=False,import_textures=False,
                mesh_type_to_import=u.FBXImportType.FBXIT_ANIMATION,
                skeleton=master.get_editor_property('skeleton'))
        sequence,new=import_one(src,directory,name,u.AnimSequence,cfg)
        checked(sequence.get_editor_property('skeleton')==master.get_editor_property('skeleton'),
                'Animation uses another skeleton. '+name)
        checked(sequence.get_play_length()>0., 'Empty animation '+name)
        if new:
            checked(LIB.save_loaded_asset(sequence,False),'Animation save failed')
        REPORT['animations'].append({'path':sequence.get_path_name(),'created':new,'candidate_fbx_sha256':digest})

def run():
    checked(REPORT['engine'].startswith('5.9.'),'Requires UE 5.9')
    REPORT['style_materials']=[style_material(False),style_material(True)]
    style_material(False,True)
    style_material(True,True)
    for family in ('Male','Female'):
        profile(family)
    if not LIB.does_asset_exist(LEVEL):
        levels=u.get_editor_subsystem(u.LevelEditorSubsystem)
        checked(levels.new_level(LEVEL), 'Could not create CharacterLab map')
        checked(levels.save_current_level(), 'Could not save CharacterLab map')
    checked(LIB.does_asset_exist(LEVEL),'Missing map')
    PASS.write_text(json.dumps(REPORT,indent=2),encoding='utf-8')
    u.log('CharacterLab import checks passed')

try:
    run()
except Exception:
    (OUT/'ImportFailure.txt').write_text(traceback.format_exc(),encoding='utf-8')
    u.log_error(traceback.format_exc())
    raise
