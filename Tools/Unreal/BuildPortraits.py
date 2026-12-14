"""Run in the UE editor after ImportLab and GameReady/portraits.py."""
from pathlib import Path
import unreal as u

ROOT = Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir()))
DIR = ROOT/'Tools/Unreal'
MOUNT = '/HumanCharacterCreator/Characters'
OUT = MOUNT+'/Portraits'
ATLAS = ROOT/'Saved/CharacterLab/Portraits/T_Portraits.png'
MEL = u.MaterialEditingLibrary
TOOLS = u.AssetToolsHelpers.get_asset_tools()
PROP = u.MaterialProperty


def put(obj, **values):
    for key, value in values.items():
        obj.set_editor_property(key, value)
    return obj


def check(result, what):
    if not result:
        raise RuntimeError(what)
    return result


def existing(path, kind):
    records = u.AssetRegistryHelpers.get_asset_registry().get_assets_by_package_name(path)
    if not records:
        return None
    obj = records[0].get_asset()
    check(isinstance(obj, kind), 'Occupied path '+path)
    if kind == u.Material:
        key = PROP.MP_EMISSIVE_COLOR if '/ShaderV1/' in path else PROP.MP_BASE_COLOR
        file = 'CharacterSurface.hlsl' if key == PROP.MP_EMISSIVE_COLOR else 'Harmonize.hlsl'
        expr = MEL.get_material_property_input_node(obj,key)
        check(isinstance(expr,u.MaterialExpressionCustom) and
              expr.get_editor_property('code') == (DIR/file).read_text(encoding='utf8') and
              obj.get_editor_property('used_with_skeletal_mesh') and
              'SampleTone' in map(str,MEL.get_vector_parameter_names(obj)),
              'Incompatible portrait material. Preserve or move the old package. '+path)
        if key == PROP.MP_EMISSIVE_COLOR:
            skin = [n for n in MEL.get_inputs_for_material_expression(obj,expr)
                    if isinstance(n,u.MaterialExpressionCustom)]
            check(len(skin)==1 and skin[0].get_editor_property('code') == (DIR/'Harmonize.hlsl').read_text(encoding='utf8'),
                  'Incompatible portrait layer in stylized material. '+path)
    else:
        src = obj.get_editor_property('asset_import_data').get_first_filename()
        check(Path(src).name == ATLAS.name, 'Different texture occupies '+path)
    return obj


def save(obj):
    check(u.EditorLoadingAndSavingUtils.save_packages([obj.get_outermost()],False), 'Save failed '+obj.get_path_name())
    return obj


def atlas():
    path = OUT+'/T_Portraits'
    old = existing(path, u.Texture2D)
    if old:
        return old
    job = put(u.AssetImportTask(), filename=str(ATLAS), destination_path=OUT,
              automated=True, replace_existing=False, save=False)
    TOOLS.import_asset_tasks([job])
    tex, = [o for o in job.get_objects() if isinstance(o, u.Texture2D)]
    check(tex.get_path_name().split('.')[0] == path, 'Portrait atlas import failed')
    return save(put(tex, srgb=True))


def build(family, covered, stylized, sheet):
    name = 'M_Skin'+('Covered' if covered else '')
    folder = OUT+'/'+family+('/ShaderV1' if stylized else '')
    old = existing(folder+'/'+name, u.Material)
    if old:
        check(old.get_editor_property('used_with_morph_targets'),
              'Run PrepareWardrobeMaterials.prepare(save=True) for '+old.get_path_name())
        return old
    diffuse = check(u.load_asset(MOUNT+'/'+family+'/Materials/T_Skin'), 'Run ImportLab first')
    mat = check(TOOLS.create_asset(name, folder, u.Material, u.MaterialFactoryNew()), name)
    put(mat, used_with_skeletal_mesh=True, used_with_morph_targets=True,
        shading_model=u.MaterialShadingModel.MSM_UNLIT if stylized else u.MaterialShadingModel.MSM_SUBSURFACE)
    if covered:
        put(mat, blend_mode=u.BlendMode.BLEND_MASKED, two_sided=True)

    def node(kind, x, y, **params):
        return put(MEL.create_material_expression(mat, kind, x, y), **params)

    def link(source, target, pin, key=''):
        check(MEL.connect_material_expressions(source, key, target, pin), 'Cannot connect '+pin)

    def output(source, prop):
        check(MEL.connect_material_property(source, '', prop), str(prop))

    def custom(file, inputs, x, y):
        result = node(u.MaterialExpressionCustom, x, y, description=file,
                      output_type=u.CustomMaterialOutputType.CMOT_FLOAT3,
                      code=(DIR/file).read_text(encoding='utf8'),
                      inputs=[put(u.CustomInput(), input_name=k) for k in inputs])
        for key, src in inputs.items():
            link(src, result, key)
        return result

    def scalar(key, default, y):
        return node(u.MaterialExpressionScalarParameter, -340, y, parameter_name=key, default_value=default)

    vectors = {}
    def vec(key, rgb=(0,0,0)):
        if key not in vectors:
            vectors[key] = node(u.MaterialExpressionVectorParameter, -1680, 1100+len(vectors)*168,
                                parameter_name=key, default_value=u.LinearColor(*rgb, 1))
        return vectors[key]

    skin = node(u.MaterialExpressionMultiply, -1320, 100)
    link(node(u.MaterialExpressionTextureSample, -1680, 100, texture=diffuse), skin, 'A', 'RGB')
    link(vec('SkinTint',(1,1,1)), skin, 'B')
    rest = node(u.MaterialExpressionVertexInterpolator, -1320, 540)
    link(node(u.MaterialExpressionPreSkinnedPosition,-1680,540),rest,'')
    inputs = dict(Skin=skin, Rest=rest, Atlas=node(u.MaterialExpressionTextureObjectParameter,
                   -1320, 750, texture=sheet, parameter_name='PortraitAtlas'))
    vec('Ref',(0,0,1))
    for key in ('HccLeft','HccFront','HccOrigin','Ref','Eye','Mouth','Bounds','Surface',
                'RootDye','SampleTone','MarkA','MarkB','OrientA','OrientB'):
        inputs[key]=vec(key)
    base = custom('Harmonize.hlsl', inputs, -880, 120)
    if covered:
        output(scalar('VisibleRegion',1.,-260), PROP.MP_OPACITY_MASK)
    if stylized:
        src = dict(HccBase=base, HccRest=rest, HccNormal=node(u.MaterialExpressionPixelNormalWS,-850,1800),
                   HccView=node(u.MaterialExpressionCameraVectorWS,-850,2000),
                   HccUV=node(u.MaterialExpressionTextureCoordinate,-850,2200),
                   HccGlow=node(u.MaterialExpressionConstant3Vector,-850,2400,constant=u.LinearColor(0,0,0,1)))
        for key in ('HccMain','HccCurve','HccPattern','HccInk','HccFamily','HccSpace','HccLeft',
                    'HccFront','HccOrigin','HccAccent','HccSpecific','HccOther','HccOtherIris'):
            src[key]=vec(key)
        output(custom('CharacterSurface.hlsl',src,-370,180),PROP.MP_EMISSIVE_COLOR)
    else:
        output(base,PROP.MP_BASE_COLOR)
        scatter=node(u.MaterialExpressionMultiply,-340,960)
        link(base,scatter,'A')
        link(scalar('Scatter',.18,1160),scatter,'B')
        output(scatter,PROP.MP_SUBSURFACE_COLOR)
        output(scalar('SkinRoughness',.54,540),PROP.MP_ROUGHNESS)
        output(scalar('SkinMetal',0.,720),PROP.MP_METALLIC)
    check(mat.get_editor_property('used_with_skeletal_mesh') and mat.get_editor_property('used_with_morph_targets'),
          'Missing skeletal mesh or morph target support')
    errors = MEL.recompile_material(mat)
    check(not errors, str(errors))
    check('SampleTone' in map(str, MEL.get_vector_parameter_names(mat)), 'Missing portrait inputs')
    return save(mat)


def vault_finish():
    path=OUT+'/M_VaultFinish'
    records=u.AssetRegistryHelpers.get_asset_registry().get_assets_by_package_name(path)
    if records:
        old=records[0].get_asset()
        check(isinstance(old,u.Material) and 'Wear' in map(str,MEL.get_vector_parameter_names(old)),
              'Invalid vault material')
        return old
    m=put(TOOLS.create_asset('M_VaultFinish',OUT,u.Material,u.MaterialFactoryNew()),two_sided=True)
    def node(kind,x,y,**props):
        return put(MEL.create_material_expression(m,kind,x,y),**props)
    src={'Albedo':node(u.MaterialExpressionVertexColor,-820,-200),
         'Coordinates':node(u.MaterialExpressionTextureCoordinate,-820,0),
         'Wear':node(u.MaterialExpressionVectorParameter,-820,200,parameter_name='Wear',default_value=u.LinearColor(0,0,0,1))}
    custom=node(u.MaterialExpressionCustom,-400,-50,description='Surface wear',
        output_type=u.CustomMaterialOutputType.CMOT_FLOAT3,code=(DIR/'VaultWear.hlsl').read_text(),
        inputs=[put(u.CustomInput(),input_name=k) for k in src])
    for key,expr in src.items():
        check(MEL.connect_material_expressions(expr,'',custom,key),key)
    check(MEL.connect_material_property(custom,'',PROP.MP_BASE_COLOR),'Base color')
    for key,default,prop,y in [('FinishRoughness',.49,PROP.MP_ROUGHNESS,350),('FinishMetal',0.,PROP.MP_METALLIC,530)]:
        expr=node(u.MaterialExpressionScalarParameter,-400,y,parameter_name=key,default_value=default)
        check(MEL.connect_material_property(expr,'',prop),key)
    errors=MEL.recompile_material(m)
    check(not errors,str(errors))
    return save(m)


def generate():
    yield vault_finish().get_path_name()
    sheet=atlas()
    yield sheet.get_path_name()
    for profile in ('Female','Male'):
        for mask in (False,True):
            for style in (False,True):
                yield build(profile,mask,style,sheet).get_path_name()


if __name__=='__main__':
    for asset in generate():
        print(asset)
