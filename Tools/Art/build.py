"""Build both editable sources and their modular exports.

    blender -b --factory-startup --python-exit-code 1 -P Tools/Art/build.py
    blender -b --factory-startup --python-exit-code 1 -P Tools/Art/build.py -- Male
"""
from pathlib import Path
import sys
import json
import hashlib
import math

import bpy
import numpy as np
from mathutils import Quaternion

HERE = Path(__file__).resolve().parent
ART = HERE.parents[1] / 'SourceArt'
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from human import create
from shapes import PROFILES, catalog, neutral
import wardrobe
import motion


def join_copy(parts, name):
    """Keep the editable objects intact and weld no vertices when merging FBX sections."""
    bpy.ops.object.select_all(action='DESELECT')
    copies = []
    for part in parts:
        obj = part.copy()
        obj.data = part.data.copy()
        bpy.context.collection.objects.link(obj)
        obj.select_set(True)
        copies.append(obj)
    bpy.context.view_layer.objects.active = joined = copies[0]
    if len(copies) > 1:
        bpy.ops.object.join()
    joined.name = joined.data.name = name
    if len(joined.data.vertices) != sum(len(p.data.vertices) for p in parts):
        raise ValueError('Join lost vertices')
    return joined


def keynames(obj):
    return list(obj.data.shape_keys.key_blocks.keys())[1:] if obj.data.shape_keys else []


def describe(obj):
    return {
        'vertices': len(obj.data.vertices),
        'triangles': len(obj.data.loop_triangles),
        'materials': [m.name for m in obj.data.materials],
        'keys': keynames(obj),
        'bounds_cm': [list(map(float, np.array(obj.bound_box).min(0))),
                      list(map(float, np.array(obj.bound_box).max(0)))],
    }


def export_fbx(rig, parts, output):
    merged = join_copy(parts, output.stem)
    bpy.context.view_layer.update()
    record = describe(merged)
    rig.select_set(True)
    result = bpy.ops.export_scene.fbx(
        filepath=str(output), use_selection=True, object_types={'ARMATURE', 'MESH'},
        use_mesh_modifiers=False, use_triangles=False, mesh_smooth_type='FACE',
        apply_unit_scale=True, apply_scale_options='FBX_SCALE_UNITS',
        axis_forward='-Z', axis_up='Y', use_space_transform=True,
        armature_nodetype='NULL', use_armature_deform_only=False,
        add_leaf_bones=False, bake_anim=False, path_mode='RELATIVE',
        use_custom_props=False, use_metadata=False)
    assert 'FINISHED' in result
    record['sha256'] = hashlib.sha256(output.read_bytes()).hexdigest()
    mesh = merged.data
    bpy.data.objects.remove(merged, do_unlink=True)
    bpy.data.meshes.remove(mesh)
    return record


def link_controls(body, obj):
    """Make each wearable and face detail follow the main body keys in Blender."""
    for key in keynames(obj):
        block = obj.data.shape_keys.key_blocks[key]
        driver = block.driver_add('value').driver
        driver.type = 'AVERAGE'
        var = driver.variables.new()
        var.type = 'SINGLE_PROP'
        var.name = 'control'
        target = var.targets[0]
        target.id_type = 'KEY'
        target.id = body.data.shape_keys
        target.data_path = body.data.shape_keys.key_blocks[key].path_from_id('value')


def setup_view(rig, body, pieces):
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    rig.hide_set(True)
    for name, obj in pieces.items():
        if name in ('OutfitA', 'OutfitB'):
            obj.hide_set(True)
            obj.hide_render = True
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                view = area.spaces.active
                view.clip_start, view.clip_end = .1, 10000
                view.region_3d.view_location = (0, -5, body.dimensions.z * .50)
                view.region_3d.view_distance = body.dimensions.z * 1.7
                view.region_3d.view_rotation = Quaternion((1, 0, 0), math.pi/2)
                view.region_3d.view_perspective = 'ORTHO'
                view.overlay.show_overlays = False
                view.shading.type = 'SOLID'
                view.shading.color_type = 'TEXTURE'
                view.shading.show_cavity = True
                view.shading.cavity_type = 'WORLD'
            if area.type == 'PROPERTIES':
                try:
                    area.spaces.active.context = 'DATA'
                except TypeError:
                    pass


def build(profile):
    core, system = [ART / 'Upstream' / p for p in ('core', 'system')]
    rig, parts, points, path = create(profile, core, system)
    body = parts[0]
    layers = wardrobe.build(profile, body, rig, points, path)
    pieces = {}
    for name in ['Base', 'OutfitA', 'OutfitB', 'Hair']:
        assert len(layers[name]) == 1
        obj = layers[name][0]
        assert obj.type == 'MESH' and obj.parent == rig
        obj.name = name
        pieces[name] = obj
    out = ART / profile
    out.mkdir(parents=True, exist_ok=True)
    stem = 'SK_' + profile
    bpy.context.view_layer.update()
    record = {
        'profile': profile, 'blender': bpy.app.version_string,
        'neutral': neutral(profile), 'morphs': catalog(profile),
        'boneParents': {b.name: b.parent.name if b.parent else None for b in rig.data.bones},
        'components': {p.name: describe(p) for p in [*parts, *pieces.values()]},
        'fbx': {}
    }
    for name, group in {stem: [*parts, pieces['Base']],
                        **{f'{stem}_{key}': [pieces[key]] for key in ('OutfitA', 'OutfitB', 'Hair')}}.items():
        output = out / (name + '.fbx')
        record['fbx'][output.name] = export_fbx(rig, group, output)
    assert record['fbx'][stem + '.fbx']['keys'] == list(catalog(profile))
    record['actions'] = motion.author(rig, profile, body.dimensions.z, out)
    for obj in [*parts[1:], *pieces.values()]:
        link_controls(body, obj)
    setup_view(rig, body, pieces)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.context.view_layer.update()
    # Save relative external image references. Keep the Upstream directory with these masters.
    target = out / (stem + '.blend')
    for image in bpy.data.images:
        if image.source == 'FILE' and image.filepath:
            image.filepath = bpy.path.relpath(image.filepath, start=str(out))
    result = bpy.ops.wm.save_as_mainfile(filepath=str(target), compress=True, relative_remap=False)
    assert 'FINISHED' in result
    (out / 'Build.json').write_text(json.dumps(record, indent=2) + '\n')
    print('Finished', profile, flush=True)


if __name__ == '__main__':
    selected = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else PROFILES
    for entry in selected:
        assert entry in PROFILES
        build(entry)
