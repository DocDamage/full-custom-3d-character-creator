"""Run as an Unreal Python commandlet in an isolated LabImport project."""
from pathlib import Path
import json
import math
import struct
import unreal as u

def positions(path):
    data = path.read_bytes()
    size, = struct.unpack_from('<I', data, 12)
    doc = json.loads(data[20:20+size])
    skin = doc['skins'][0]
    a = doc['accessors'][skin['inverseBindMatrices']]
    view = doc['bufferViews'][a['bufferView']]
    first = 28 + size + view.get('byteOffset', 0) + a.get('byteOffset', 0)
    result = {}
    for i, index in enumerate(skin['joints']):
        mat = struct.unpack_from('<16f', data, first+i*64)
        # Orthonormal inverse bind matrix, column major. Convert to cm.
        result[doc['nodes'][index]['name']] = tuple(-100*sum(mat[4*j+k]*mat[12+k] for k in range(3)) for j in range(3))
    return result

def location(pose, name):
    v = u.AnimPoseExtensions.get_bone_pose(pose, name, u.AnimPoseSpaces.WORLD).translation
    return v.x, v.y, v.z

project = Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir()))
if project.name != 'UE' or project.parent.name != 'NativeQA' or not (project/'LabImport.uproject').is_file():
    raise RuntimeError('Use the disposable Saved/NativeQA/UE project')
tools = u.AssetToolsHelpers.get_asset_tools()

def settings(obj, **values):
    for name, value in values.items():
        obj.set_editor_property(name, value)
    return obj

def ingest(path, profile, skeleton=None):
    if not path.is_file():
        raise RuntimeError('Missing ' + str(path))
    mesh = skeleton is None
    cfg = settings(u.FbxImportUI(), automated_import_should_detect_type=False,
        mesh_type_to_import=u.FBXImportType.FBXIT_SKELETAL_MESH if mesh else u.FBXImportType.FBXIT_ANIMATION,
        import_as_skeletal=True, import_mesh=mesh, import_animations=not mesh,
        create_physics_asset=False, import_materials=mesh, import_textures=mesh)
    if mesh:
        settings(cfg.get_editor_property('skeletal_mesh_import_data'),
                 vertex_color_import_option=u.VertexColorImportOption.REPLACE)
    else:
        settings(cfg, skeleton=skeleton)
    job = settings(u.AssetImportTask(), filename=str(path),
        destination_path='/Game/ImportCheck/'+profile, destination_name=path.stem,
        automated=True, replace_existing=True, save=False, options=cfg)
    tools.import_asset_tasks([job])
    objects = job.get_objects()
    kind = u.SkeletalMesh if mesh else u.AnimSequence
    results = [obj for obj in objects if isinstance(obj, kind)]
    if len(results) != 1:
        raise RuntimeError(f'{path.name} expected one {kind}, got {objects}')
    return results[0]

for profile in ('Female', 'Male'):
    src = project.parent/'Fbx'/(profile+'_unreal_FBX')
    model = ingest(src/('SK_'+profile+'_unreal.fbx'), profile)
    skeleton = model.get_editor_property('skeleton')
    slots = len(model.get_editor_property('materials'))
    if not skeleton or slots < 2:
        raise RuntimeError('Missing skeleton or material slots')
    for name, size in [('Skin',2048),('SkinCovered',2048),('Eyes',1024),('Teeth',2048),('Tongue',1024)]:
        slot, = [s for s in model.get_editor_property('materials')
                 if str(s.get_editor_property('material_slot_name')) == name]
        mat = slot.get_editor_property('material_interface')
        lib = u.MaterialEditingLibrary
        if isinstance(mat,u.MaterialInstanceConstant):
            images = [lib.get_material_instance_texture_parameter_value(mat,p)
                      for p in lib.get_texture_parameter_names(mat)]
        elif isinstance(mat,u.Material):
            images = lib.get_used_textures(mat)
        else:
            raise RuntimeError('Missing material '+name)
        images = [t for t in images if isinstance(t,u.Texture2D) and t.get_path_name().startswith('/Game/ImportCheck/'+profile+'/')]
        if not any(t.blueprint_get_size_x()==size and t.blueprint_get_size_y()==size for t in images):
            raise RuntimeError(f'Invalid texture on {name} {mat} {images}')
        u.log(f'PASS texture {profile} {name} {images[0].get_name()} {size}')
    names = skeleton.get_reference_pose().get_bone_names()
    required = {'head', 'wrist_L', 'wrist_R', 'CL_Tail_00_00', 'CL_Wing_L_03'}
    if not required.issubset(set(map(str, names))):
        raise RuntimeError('Missing joints')
    reference = u.AnimPoseExtensions.get_reference_pose(skeleton)
    original = positions(src.parent/(profile+'_unreal.glb'))
    imported = {str(n):location(reference, n) for n in names}
    if original.keys() != imported.keys():
        raise RuntimeError('Joint names changed ' + str(original.keys() ^ imported.keys()))
    # Pairwise distances are invariant to the importer axis conversion.
    worst = max(abs(math.dist(original[k],original[j])-math.dist(imported[k],imported[j]))
                for k in original for j in ('root','head','wrist_R','wrist_L','foot_R'))
    u.log(f'PASS {profile} bind measurement complete, maximum difference {worst:.6f} cm')
    if worst > .05:
        raise RuntimeError('Bind pose changed')
    height = 2*model.get_bounds().box_extent.z
    if not 130 < height < 250:
        raise RuntimeError('Unexpected height cm ' + str(height))
    for motion in ('Idle', 'Walk'):
        clip = ingest(src/('A_'+profile+'_'+motion+'.fbx'), profile, skeleton)
        if clip.get_editor_property('skeleton') != skeleton or clip.get_play_length() < .2:
            raise RuntimeError('Wrong skeleton or empty animation')
        samples = []
        for i in range(16):
            pose = u.AnimPoseExtensions.get_anim_pose_at_time(clip, clip.get_play_length()*i/16, u.AnimPoseEvaluationOptions())
            samples.append((location(pose, 'wrist_R'),location(pose, 'wrist_L')))
        gaps = [math.dist(*p) for p in samples]
        drift = max(gaps) - min(gaps)
        if drift > .15 or max(math.dist(samples[0][0],p[0]) for p in samples) < .01:
            raise RuntimeError(f'Invalid wrist animation, variation {drift} cm')
        u.log(f'PASS {clip.get_name()} {clip.get_play_length()} s, wrist distance variation {drift:.5f} cm')
    u.log(f'PASS Unreal {profile} {len(names)} bones {slots} surfaces {height:.1f} cm')
u.log('PASS Character Lab native import')
