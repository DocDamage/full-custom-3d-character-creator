"""Build an editable neutral Vault fitting from the equipment in a catalog 4 preset.

blender -b --factory-startup --python-exit-code 1 -P Tools/Art/vault_fitting.py -- Look.hcc Fit.blend

Use --outfits-only to omit accessories. Body sliders, facial appearance, legacy
armor and other style selections are ignored. The neutral athletic underlayer
remains visible. The source masters and existing destination files are preserved.
"""
import argparse
import json
import math
from pathlib import Path
import re
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'SourceArt'
VAULT = ROOT / 'Content' / 'Vault'
LAYERS = tuple('Layer' + str(i) for i in range(1, 10))
ANCHORS = {
    'Horns': 'head', 'Tail': 'spine05', 'Prop': 'wrist_R',
    'Quiver': 'spine01', 'Harness': 'spine01', 'Pouch': 'spine05',
    'Sheath': 'spine05', 'GearBelt': 'spine05',
}


def read_selection(path, outfits_only):
    """Read only the profile and equipment block. Resolve all paths via the catalogs."""
    if path.suffix.lower() != '.hcc' or path.stat().st_size > 65536:
        raise ValueError('Expected a .hcc preset of at most 65536 bytes')
    lines = path.read_text(encoding='utf-8').splitlines()
    if lines[:2] != ['HCC 1', 'catalog 4'] or lines[2:3] not in (['profile Female'], ['profile Male']):
        raise ValueError('Expected a catalog 4 HCC preset with a Female or Male profile')
    profile = lines[2].split()[1]
    headers = [i for i, row in enumerate(lines) if row.startswith('equipment ')]
    if len(headers) != 1 or lines[-1] != 'end':
        raise ValueError('Malformed HCC equipment section')
    index = headers[0]
    records = lines[index + 1:-1]
    if lines[index] != f'equipment {len(records)}':
        raise ValueError('Incorrect equipment count')
    catalog = {}
    for name in ('Forge', 'Formal', 'Beasts', 'Props'):
        for entry in json.loads((ART / (name + '.json')).read_text(encoding='utf-8')):
            catalog[entry['code']] = entry
    seen, suits, accessories = set(), {}, {}
    for row in records:
        slot, item = row.split(' ')
        if slot in seen:
            raise ValueError('Duplicate slot ' + slot)
        seen.add(slot)
        code, _, number = item.partition('.')
        entry = catalog.get(code, {})
        if slot.startswith('Layer'):
            if (slot not in LAYERS or number != slot[-1] or entry.get('slot') != 'Suit'
                    or entry.get('profile') not in (None, '', profile)):
                raise ValueError(f'Invalid {profile} outfit layer {row}')
            suits.setdefault(code, {})[slot] = item
        elif slot in ANCHORS:
            if code != item or entry.get('slot') != slot:
                raise ValueError('Invalid accessory ' + row)
            if not outfits_only:
                accessories[slot] = item
    if not suits and not accessories:
        raise ValueError('No Vault layers or accessories selected in this preset')
    for code, selected in suits.items():
        if 'Layer1' in selected and re.fullmatch(r'ARM-0[1-9]|ARM-1[0-3]|MENS-0[1-3]', code):
            if accessories.pop('Horns', None):
                print('Horns concealed by', code)
    return profile, suits, accessories


def master(profile):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = .01
    scene.unit_settings.length_unit = 'CENTIMETERS'
    file = ART / profile / f'SK_{profile}_Collection.blend'
    with bpy.data.libraries.load(str(file), link=False) as (src, dst):
        dst.objects = ['Armature', 'Body', 'Brows', 'Eyes', 'Lashes', 'Teeth', 'Tongue', 'OutfitSport']
        dst.actions = [n for n in src.actions if n.endswith(('_Idle', '_Walk'))]
    for obj in dst.objects:
        scene.collection.objects.link(obj)
        obj.hide_set(False)
        obj.hide_render = False
    for action in dst.actions:
        action.use_fake_user = True
    rig = bpy.data.objects['Armature']
    rig.animation_data_clear()
    for bone in rig.pose.bones:
        bone.matrix_basis.identity()
    rig.hide_set(True)
    scene.frame_set(1)
    bpy.context.view_layer.update()
    return rig


def import_asset(filename):
    before = set(bpy.data.objects)
    result = bpy.ops.import_scene.gltf(filepath=str(VAULT / filename), disable_bone_shape=True)
    if 'FINISHED' not in result:
        raise RuntimeError('GLB import failed for ' + filename)
    bpy.context.view_layer.update()
    return set(bpy.data.objects) - before


def outfit(rig, profile, code, selected):
    imported = import_asset(f'{code}-{profile}.glb')
    layers = {o.name.split(' ', 1)[0]: o for o in imported if o.type == 'MESH'}
    if set(layers) != set(LAYERS):
        raise ValueError('Expected nine named mesh layers for ' + code)
    for slot, item in selected.items():
        obj = layers[slot]
        deform, = [m for m in obj.modifiers if m.type == 'ARMATURE']
        # GLBs use the master bone names. Keep the authored weights, vertex
        # colors and materials and rebind the modifier in neutral world space.
        world = obj.matrix_world.copy()
        obj.parent = rig
        obj.matrix_parent_inverse = rig.matrix_world.inverted()
        obj.matrix_world = world
        deform.object = rig
        obj['vault_slot'] = slot
        obj['vault_id'] = item
        obj.name = item + ' ' + obj.name.partition(' ')[2]
        imported.remove(obj)
        print('Bound', obj.name)
    # Remove only objects from this import, including the temporary GLB skeleton.
    for obj in imported:
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.context.view_layer.update()


def placement(profile, layers, slot, code):
    """Neutral browser placements converted from (X,Y,Z) to Blender (X,-Z,Y)."""
    male = profile == 'Male'
    m = 1.08 if male else 1
    chest = 1.18 if 'Layer3' in layers else 1
    waist = 1.18 if 'Layer6' in layers else 1
    belt = (1.18 if male else 1.12) * waist
    loc = {
        'Horns': (0, -4.75, 162.12) if male else (0, -4.1, 148.56),
        'Tail': (0, (11.2 if male else 10) + (3.1 if 'Layer6' in layers else 0), 92 if male else 83),
        'Prop': (-54, -29, 101) if male else (-46, -22, 92),
        'GearBelt': (0, -4, 105 if male else 96),
        'Harness': (0, -4, 126 if male else 114),
        'Quiver': (-9, 19 if chest > 1 else 15, 124 if male else 114),
        'Pouch': ((-18 if male else -16) * waist, -10 * waist, 99 if male else 89),
        'Sheath': ((21 if male else 19) * waist, -7, 78 if male else 68),
    }[slot]
    scale = {
        'Horns': (1.068, 1.059, 1.055) if male else (1, 1, 1),
        'Tail': (m, m, m),
        'GearBelt': (belt, belt, m),
        'Harness': ((1.15 if male else 1.03) * chest, 1.33 * chest, m),
    }.get(slot, (1, 1, 1))
    angle = {'Sheath': -.2, 'Quiver': .32, 'Prop': .2}.get(slot, 0)
    rot = Quaternion((0, -1, 0), angle)
    if slot == 'Prop' and re.match(r'FX|BW[123]-0[123]', code):
        rot = Quaternion((0, 0, 1), -.87)
    return Matrix.LocRotScale(Vector(loc), rot, Vector(scale))


def accessory(rig, profile, layers, slot, code):
    imported = import_asset(code + '.glb')
    root, = [obj for obj in imported if obj.parent is None]
    root.name = code
    root['vault_slot'] = slot
    root['vault_id'] = code
    root.parent = rig
    root.parent_type = 'BONE'
    root.parent_bone = ANCHORS[slot]
    bpy.context.view_layer.update()
    root.matrix_world = placement(profile, layers, slot, code)
    for mesh in root.children_recursive:
        if mesh.type == 'MESH':
            mesh.name = code + ' ' + mesh.name
    bpy.context.view_layer.update()
    print('Mounted', code, 'on', root.parent_bone)


def verify(profile, layers, accessories):
    scene = bpy.context.scene
    rig, = [o for o in scene.objects if o.type == 'ARMATURE']
    items = {o['vault_slot']: o for o in scene.objects if 'vault_slot' in o}
    assert len(items) == len(layers) + len(accessories)
    bones = set(rig.data.bones.keys())
    for slot, item in layers.items():
        obj = items[slot]
        assert obj['vault_id'] == item and obj.parent == rig
        assert obj.type == 'MESH' and obj.find_armature() == rig and len(obj.data.vertices)
        assert any(m.type == 'ARMATURE' and m.object == rig for m in obj.modifiers)
        assert set(obj.vertex_groups.keys()) <= bones
        assert all(abs(sum(w.weight for w in v.groups) - 1) < .001 for v in obj.data.vertices)
    for slot, code in accessories.items():
        obj = items[slot]
        assert obj['vault_id'] == code and obj.parent == rig and obj.parent_type == 'BONE'
        assert obj.parent_bone == ANCHORS[slot] and obj.parent_bone in bones
        assert any(c.type == 'MESH' and len(c.data.vertices) for c in obj.children_recursive)
        expected = placement(profile, layers, slot, code)
        assert all(abs(a-b) < .001 for row, goal in zip(obj.matrix_world, expected) for a, b in zip(row, goal))
    assert all(img.packed_file for img in bpy.data.images if img.source == 'FILE')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('preset', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--outfits-only', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    path = args.output.resolve()
    if path.exists() or path.suffix.lower() != '.blend':
        raise ValueError('Use a new .blend destination')
    profile, suits, accessories = read_selection(args.preset, args.outfits_only)
    layers = {k: v for selected in suits.values() for k, v in selected.items()}
    rig = master(profile)
    for code, selected in suits.items():
        outfit(rig, profile, code, selected)
    for slot, code in accessories.items():
        accessory(rig, profile, layers, slot, code)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = bpy.data.objects['Body']
    bpy.context.scene['vault_profile'] = profile
    bpy.context.scene['vault_preset'] = args.preset.name
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.overlay.show_overlays = False
            space.shading.type = 'MATERIAL'
            space.clip_start = .1
            space.clip_end = 4000
            region = space.region_3d
            region.view_location = Vector((0, 0, 98 if profile == 'Male' else 91))
            region.view_distance = 285 if 'Prop' in accessories else 250
            region.view_rotation = Quaternion((1, 0, 0), math.pi * .5)
            region.view_perspective = 'ORTHO'
    bpy.ops.file.pack_all()
    verify(profile, layers, accessories)
    path.parent.mkdir(exist_ok=True, parents=True)
    if 'FINISHED' not in bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True):
        raise RuntimeError('Failed to save ' + str(path))
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False)
    bpy.context.view_layer.update()
    verify(profile, layers, accessories)
    print('PASS reopened', path.name, profile, len(layers), 'layers,', len(accessories), 'accessories')


if __name__ == '__main__':
    main()
