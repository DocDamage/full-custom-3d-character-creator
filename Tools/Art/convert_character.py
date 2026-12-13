"""Run offline in Blender with -b --factory-startup --python-exit-code 1 -P this.py -- Hero.glb [unreal|unity]."""
from pathlib import Path
import sys
import bpy
from mathutils import Matrix

def check(result, message):
    if 'FINISHED' not in result:
        raise RuntimeError(message)

def convert(path, target=None):
    if not bpy.app.background:
        raise RuntimeError("Run this converter in a fresh background Blender process.")
    if not path.is_file() or path.suffix.lower() != '.glb':
        raise ValueError('Expected a Character Lab .glb file')
    target = target or ('unity' if path.stem.lower().endswith('_unity') else 'unreal')
    if target not in ('unity', 'unreal'):
        raise ValueError("Use either unity or unreal.")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 30
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1
    check(bpy.ops.import_scene.gltf(filepath=str(path)), 'GLB import failed.')
    meshes = [o for o in scene.objects if o.type == 'MESH' and o.find_armature()]
    rigs = [o for o in scene.objects if o.type == 'ARMATURE']
    if len(rigs) != 1 or not meshes or any(m.find_armature() != rigs[0] for m in meshes):
        raise RuntimeError('Expected one shared skin on every visible piece.')
    rig = rigs[0]
    rig.name = 'Armature'
    actions = list(bpy.data.actions)
    if rig.animation_data:
        for track in list(rig.animation_data.nla_tracks):
            rig.animation_data.nla_tracks.remove(track)
        rig.animation_data.action = None
    for bone in rig.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    scene.frame_set(0)
    out = path.with_name(path.stem + '_FBX')
    n = 1
    while out.exists():
        n += 1
        out = path.with_name(path.stem + '_FBX_' + str(n))
    out.mkdir()
    textures = out / 'Textures'
    textures.mkdir()
    # Connect diffuse textures directly. FBX cannot serialize Blender's glTF
    # multiply nodes. Keep tint values on the base socket and write named PNGs
    # as a fallback for engines that ignore FBX material bindings.
    labels = {}
    for mat in bpy.data.materials:
        tree = mat.node_tree
        if not tree:
            continue
        bsdf = next((n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        source = next((n for n in tree.nodes if n.type == 'TEX_IMAGE' and n.image), None)
        if not source or not bsdf:
            continue
        labels.setdefault(source.image, mat.name)
        base = bsdf.inputs['Base Color']
        if base.is_linked and base.links[0].from_node != source:
            old = base.links[0].from_node
            color = next((s for s in old.inputs if s.type=='RGBA' and s.enabled and not s.is_linked), None)
            if color:
                base.default_value = color.default_value
            tree.links.new(source.outputs['Color'], base)
        if mat.name in ('Lashes','Brows'):
            tree.links.new(source.outputs['Alpha'], bsdf.inputs['Alpha'])
    for i, image in enumerate(bpy.data.images):
        if not image.packed_file:
            continue
        ext = '.jpg' if image.file_format == 'JPEG' else '.png'
        safe = ''.join(c if c.isalnum() else '_' for c in labels.get(image, image.name))[:48]
        dst = textures / (f'T_{i:02d}_' + safe + ext)
        dst.write_bytes(image.packed_file.data)
        image.unpack(method='REMOVE')
        image.filepath = str(dst)
        image.reload()
    # Engines benefit from a single skeletal mesh with distinct material slots.
    # Ensure the joined mesh owns both a UV set and a colour set where present.
    bpy.ops.object.select_all(action='DESELECT')
    has_color = any(m.data.color_attributes for m in meshes)
    for m in meshes:
        m.select_set(True)
        if has_color and not m.data.color_attributes:
            colors = m.data.color_attributes.new(name='Color', type='FLOAT_COLOR', domain='POINT')
            colors.data.foreach_set('color', [1.] * (4 * len(colors.data)))
        if m.data.color_attributes:
            m.data.color_attributes[0].name = 'Color'
        if m.data.uv_layers:
            m.data.uv_layers[0].name = 'UVMap'
    bpy.context.view_layer.objects.active = max(meshes, key=lambda m: len(m.data.vertices))
    if len(meshes) > 1:
        check(bpy.ops.object.join(), 'Mesh join failed.')
    merged = bpy.context.view_layer.objects.active
    merged.name = 'SK_' + path.stem[:52]
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.context.view_layer.update()
    if merged.find_armature() != rig:
        raise RuntimeError('Armature link lost on join.')
    options = dict(use_selection=True, use_mesh_modifiers=False, add_leaf_bones=False,
        use_armature_deform_only=False, armature_nodetype='NULL',
        mesh_smooth_type='FACE', apply_unit_scale=True, apply_scale_options='FBX_SCALE_UNITS',
        axis_forward='-Z', axis_up='Y', colors_type='LINEAR',
        bake_anim_simplify_factor=0., bake_anim_step=1., bake_anim_use_nla_strips=False,
        use_metadata=False)
    # Use single-action takes for Unreal. Unity reads multiple clips from one FBX.
    multi = bool(actions) and target == 'unity'
    check(bpy.ops.export_scene.fbx(filepath=str(out / (merged.name + '.fbx')),
        object_types={'ARMATURE', 'MESH'}, bake_anim=multi, bake_anim_use_all_actions=multi,
        path_mode='COPY', embed_textures=True, **options), 'FBX mesh export failed.')
    if target == 'unreal':
        for action in actions:
            rig.animation_data_create()
            track = rig.animation_data.nla_tracks.new()
            strip = track.strips.new(action.name, 1, action)
            strip.extrapolation = 'NOTHING'
            scene.frame_start = 1
            scene.frame_end = round(strip.frame_end)
            scene.frame_set(0)
            label = ''.join(c if c.isalnum() or c=='_' else '_' for c in action.name)[:60]
            check(bpy.ops.export_scene.fbx(filepath=str(out / (label + '.fbx')),
                object_types={'ARMATURE'}, bake_anim=True, bake_anim_use_all_actions=False,
                **options), 'FBX clip export failed.')
            rig.animation_data.nla_tracks.remove(track)
            for bone in rig.pose.bones:
                bone.matrix_basis = Matrix.Identity(4)
    print('Character Lab', target, 'wrote', out, 'joints', len(rig.data.bones), 'clips', len(actions))

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if len(args) not in (1, 2):
        raise SystemExit('Supply -- path/to/Character.glb [unreal|unity]')
    convert(Path(args[0]).resolve(), args[1].lower() if len(args) == 2 else None)
