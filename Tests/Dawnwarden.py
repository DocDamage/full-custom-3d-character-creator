"""Check the editable armor and reimport all eighteen FBX files in Blender.

    blender -b -t 4 --factory-startup --python-exit-code 1 -P Tests/Dawnwarden.py
    # Append -- --json path/to/report.json to keep the numerical results.

Scenes stay unmodified on disk. The original body is the reference for each
profile's rest transforms. These checks exercise Blender's FBX importer.
"""
import argparse
import hashlib
import json
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'Tools' / 'Art'))
from validate import check, coords, load_fbx, mesh, skeleton, triangles


def verified(path, digest):
    check(hashlib.sha256(path.read_bytes()).hexdigest() == digest, f'Checksum mismatch on {path}')
    return str(path)


def sample(obj, spec):
    """Keep coordinates and bone influences in vertex order across scene resets."""
    result = mesh(obj, spec, False)
    check(result['maxInfluences'] <= 4, f'Armor exceeds four skin influences on {obj.name}')
    slots = {p.material_index for p in obj.data.polygons}
    check(slots == set(range(len(spec['materials']))), f'Unused material slot on {obj.name}')
    points = np.stack([coords(k.data) for k in obj.data.shape_keys.key_blocks])
    bone_ids = {name:i for i,name in enumerate(sorted(obj.find_armature().data.bones.keys()))}
    groups = [bone_ids[g.name] for g in obj.vertex_groups]
    weights = np.zeros((len(obj.data.vertices),len(bone_ids)),dtype=np.float32)
    for v in obj.data.vertices:
        for g in v.groups:
            weights[v.index,groups[g.group]] = g.weight
    return result, points, weights


def pose_contacts(rig, ids, actions):
    """Count triangle pairs between each armor piece and the layers below it.

    Keep intentional trim contacts in the counts. No threshold here can
    guarantee that a particular intersection is visible on the outside.
    """
    scene = bpy.context.scene
    animation = rig.animation_data_create()
    for key in list(bpy.data.objects['Body'].data.shape_keys.key_blocks)[1:]:
        key.value = 0.
    for name in ['Body','OutfitB',*ids]:
        bpy.data.objects[name].hide_set(False)
    result = {}
    clips = [('Rest',None,[1])]
    for name,action in actions.items():
        frames = np.linspace(*action['frames'],9,dtype=int).tolist()
        clips.append((name.split('_')[-1],bpy.data.actions[name],frames))
    for clip,action,frames in clips:
        animation.action = action
        if not action:
            for bone in rig.pose.bones:
                bone.matrix_basis.identity()
        start, moving = {}, set()
        rows = {name:{'skin':[],'outfit':[]} for name in ids}
        for frame in frames:
            scene.frame_set(frame)
            graph = bpy.context.evaluated_depsgraph_get()
            def tree(name, skin=False):
                obj = bpy.data.objects[name].evaluated_get(graph)
                pts, tri = coords(obj.data.vertices), triangles(obj)
                if frame == frames[0]:
                    start[name] = pts
                elif np.max(np.abs(pts - start[name])) > .0001:
                    moving.add(name)
                if skin:
                    material = np.empty(len(tri),dtype=np.int32)
                    obj.data.loop_triangles.foreach_get('material_index',material)
                    tri = tri[material == obj.data.materials.find('Skin')]
                    check(len(tri)>0,'Missing visible skin')
                return BVHTree.FromPolygons(pts,tri,all_triangles=True)
            skin, outfit = tree('Body',True), tree('OutfitB')
            for name in ids:
                armor = tree(name)
                rows[name]['skin'].append(len(skin.overlap(armor)))
                rows[name]['outfit'].append(len(outfit.overlap(armor)))
        if action:
            check(moving == set(start), f'Static meshes in {clip}: {set(start)-moving}')
        result[clip] = {'frames':frames,'pairs':rows}
        hit = {layer:sum(n>0 for row in rows.values() for n in row[layer]) for layer in ('skin','outfit')}
        print(f'{clip} contact samples out of {len(frames)*len(ids)} per layer: {hit}',flush=True)
    return result


def inspect(profile, equipment, collection=False):
    label="Collection" if collection else "Dawnwarden"
    folder = ROOT / 'SourceArt' / profile
    info = json.loads((folder / 'Build.json').read_text(encoding='utf-8'))
    armor = json.loads((folder / (label+'.json')).read_text(encoding='utf-8'))
    if collection:
        ids = [n for slot,items in equipment.items() if slot not in ('Hair','Outfit','Finish')
               for n in items if n.startswith('Samurai') or (profile=='Female' and n.startswith(('Obsidian','Mirror')))]
    else:
        ids = [items[0] for slot,items in equipment.items() if slot not in ('Hair','Outfit','Finish')]
    filenames = {f'SK_{profile}_{name}.fbx':name for name in ids}
    check(len(ids) == ((21 if profile=='Female' else 8) if collection else 9) and filenames.keys() == armor['fbx'].keys(), f'Armor inventory on {profile}')
    bpy.ops.wm.open_mainfile(filepath=verified(folder/f'SK_{profile}.blend',armor['sourceSha256']))
    bind = skeleton(bpy.data.objects['Body'].find_armature(),info)
    check(len(bind) == 163, f'Unexpected skeleton size on {profile}')
    master = folder/f'SK_{profile}_{label}.blend'
    bpy.ops.wm.open_mainfile(filepath=verified(master,armor['masterSha256']))
    body = bpy.data.objects['Body']
    rig = body.find_armature()
    skeleton(rig,info,bind)
    source = {}
    for filename,name in filenames.items():
        obj = bpy.data.objects[name]
        check(obj.find_armature() == rig, f'Wrong pose leader for {name}')
        source[name] = sample(obj,armor['fbx'][filename])
    # Distinct nonzero values catch missing, crossed or stale driver connections.
    values = body.data.shape_keys.key_blocks
    for i,key in enumerate(list(values)[1:],1):
        key.value = i / len(values)
    bpy.context.view_layer.update()
    for name in ids:
        for key in list(bpy.data.objects[name].data.shape_keys.key_blocks)[1:]:
            check(abs(key.value-values[key.name].value)<1e-5, f'Body driver mismatch on {name}.{key.name}')
    contacts = pose_contacts(rig,ids,info['actions'])
    parts = {}
    for filename,name in filenames.items():
        spec = armor['fbx'][filename]
        path = folder / filename
        verified(path,spec['sha256'])
        imported, obj = load_fbx(path,False)
        bind_error = skeleton(imported,info,bind)
        check(imported == obj.find_armature(), f'Unbound armor on {filename}')
        before, positions, weights = source.pop(name)
        after, actual, skin = sample(obj,spec)
        point_error = float(np.max(np.abs(actual-positions)))
        weight_error = float(np.max(np.abs(skin-weights)))
        check(point_error < .01, f'Changed basis or morph in {filename}, {point_error} cm')
        check(weight_error < .0001, f'Changed skin weights in {filename}, {weight_error}')
        parts[name] = {
            'sha256':spec['sha256'],'vertices':after['vertices'],'triangles':after['triangles'],
            'materialSlots':spec['materials'],'weightedBones':after['weightedBones'],
            'maxInfluences':after['maxInfluences'],'maxWeightSumError':after['maxWeightSumError'],
            'maxSkinWeightChange':weight_error,'maxBindElementError':bind_error,
            'maxBasisOrShapeCoordinateErrorCm':point_error,
            'isolatedEndpoints':after['isolatedEndpoints'],'combinedStressCases':after['combinations']-after['isolatedEndpoints'],
            'sourceStressCasesWithReversals':len(before['reversals']),
            'importStressCasesWithReversals':len(after['reversals'])
        }
    count = sum(row['isolatedEndpoints'] for row in parts.values())
    print(f'PASS {profile} {len(ids)} meshes, {len(bind)} bones, {count} driven shape endpoints and FBX reimports',flush=True)
    return {'masterSha256':armor['masterSha256'],'sourceSha256':armor['sourceSha256'],
            'bones':len(bind),'isolatedEndpoints':count,'parts':parts,'contactSamples':contacts}


def run(collection=False):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--json',type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    catalog = json.loads((ROOT/'SourceArt'/'Catalog.json').read_text(encoding='utf-8'))
    report = {
        'blender':bpy.app.version_string,
        'scope':'Blender source and FBX measurements. Combined stress cases include opposing keys. '
                'Contact samples use the neutral body and trail leather on the editable rig. '
                'Skin excludes SkinCovered. Counts include contacts under trim and exclude armor-to-armor '
                'contacts. They do not establish visible clipping or Unreal compatibility.',
        'profiles':{p:inspect(p,catalog['equipment'],collection) for p in catalog['profiles']}
    }
    if args.json:
        args.json.write_text(json.dumps(report,indent=2,allow_nan=False)+'\n',encoding='utf-8')

if __name__ == '__main__':
    run()
