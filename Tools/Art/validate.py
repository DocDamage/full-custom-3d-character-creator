"""Reopen editable files, test deformation and independently reimport each FBX.

    blender -b --factory-startup --python-exit-code 1 -P Tools/Art/validate.py

This is a Blender round trip. It cannot certify a particular Unreal importer.
"""
from pathlib import Path
from itertools import combinations
import hashlib
import json

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

ART = Path(__file__).resolve().parents[2] / 'SourceArt'
SENTINELS = ('root', 'head', 'foot_L', 'foot_R', 'wrist_L', 'wrist_R')


def check(condition, label):
    if not condition:
        raise RuntimeError(label)


def coords(items, key='co', width=3):
    points = np.empty((len(items), width), dtype=np.float32)
    items.foreach_get(key, points.ravel())
    check(np.isfinite(points).all(), 'Non-finite coordinates')
    return points


def triangles(obj):
    obj.data.calc_loop_triangles()
    tris = np.empty((len(obj.data.loop_triangles), 3), dtype=np.int32)
    obj.data.loop_triangles.foreach_get('vertices', tris.ravel())
    return tris


def normals(p, tri):
    a, b, c = p[tri].transpose(1, 0, 2)
    return np.cross(b-a, c-a)


def screen_keys(obj, positions, tri, keys, pairs):
    rest = normals(positions, tri)
    area2 = np.einsum('ij,ij->i', rest, rest)
    check(area2.min() > 1e-14, f'Degenerate rest surface on {obj.name}')
    deltas = {}
    magnitudes = {}
    if obj.data.shape_keys:
        for key in list(obj.data.shape_keys.key_blocks)[1:]:
            d = coords(key.data) - positions
            magnitude = np.linalg.norm(d, axis=1)
            magnitudes[key.name] = {'verticesMoved': int((magnitude > 1e-5).sum()),
                                    'peakCm': round(float(magnitude.max()), 6)}
            deltas[key.name] = d
            check(magnitude.max() > .000001, f'Empty key {obj.name} {key.name}')
    check(list(deltas) == keys, f'Morph list changed on {obj.name}')
    # Compare each triangle against its own undeformed facing direction.
    # This screens for foldovers, not intersections between non-adjacent faces.
    low, minimum, bad, count = 1., 1., [], 0
    tests = [*[(k,) for k in keys], *(combinations(keys, 2) if pairs else []), tuple(keys)]
    # The two physical targets for one slider are mutually exclusive. Also
    # exercise actual combined signed extremes in the user-facing controls.
    for negative in (False, True):
        for mass in ('BuildHeavy','BuildLean'):
            chosen = tuple(k for k in keys if k == mass or
                (k not in ('BuildLean','BuildHeavy') and k.endswith('Small') == negative))
            if chosen and chosen not in tests:
                tests.append(chosen)
    for group in tests:
        if not group:
            continue
        deformed = positions + sum(deltas[name] for name in group)
        trial = normals(deformed, tri)
        dot = np.einsum('ij,ij->i', trial, rest) / area2
        ratio = np.sqrt(np.einsum('ij,ij->i', trial, trial) / area2)
        low = min(low, float(dot.min()))
        minimum = min(minimum, float(ratio.min()))
        check(np.isfinite(ratio).all(), f'Nonfinite area on {obj.name} {group}')
        if (dot <= 0).any():
            bad.append({'keys': list(group), 'triangleCount': int((dot <= 0).sum())})
        count += 1
    # Single authored shapes must face outward. Report every multi-target
    # stress failure independently, including impossible opposing-key pairs.
    endpoint = [case for case in bad if len(case['keys']) == 1]
    if endpoint:
        raise ValueError(f'Endpoint reversals: {obj.name} {endpoint[:8]}')
    if bad:
        print(f'{obj.name}: {len(bad)} combined stress configurations with turned triangles',flush=True)
    return {'isolatedEndpoints':len(keys), 'keyDisplacements': magnitudes, 'combinations': count,
            'minimumProjectedAreaRatio': round(low, 6),
            'minimumAreaRatio': round(minimum, 6), 'reversals': bad}


def mesh(obj, spec, pairs):
    pts, tri = coords(obj.data.vertices), triangles(obj)
    check((len(pts), len(tri)) == (spec['vertices'], spec['triangles']), f'Topology changed: {obj.name}')
    check([m.name for m in obj.data.materials] == spec['materials'], f'Slot names changed: {obj.name}')
    check(len(obj.data.uv_layers) == 1, f'Expected a single UV atlas: {obj.name}')
    uv = coords(obj.data.uv_layers[0].data, 'uv', 2)
    check(np.ptp(uv, axis=0).min() > .01, f'Collapsed atlas: {obj.name}')
    expected = np.array(spec['bounds_cm'])
    bounds_error = np.max(np.abs(np.array([pts.min(0), pts.max(0)]) - expected))
    check(bounds_error < .01, f'Changed scale or bounds: {obj.name} {bounds_error}')
    rig = obj.find_armature()
    check(rig is not None, f'No armature: {obj.name}')
    groups = {g.index: g.name for g in obj.vertex_groups}
    check(set(groups.values()) <= set(rig.data.bones.keys()), f'Invalid bone group: {obj.name}')
    indices = set()
    error, influences = 0., 0
    for v in obj.data.vertices:
        influences = max(influences, len(v.groups))
        total = 0.
        for g in v.groups:
            check(0 <= g.weight <= 1, f'Invalid weight: {obj.name}')
            total += g.weight
            indices.add(g.group)
        error = max(error, abs(1-total))
    check(error < .0001 and influences <= 8, f'Invalid skinning: {obj.name}')
    return {'vertices': len(pts), 'triangles': len(tri), 'maxWeightSumError': round(error, 9),
            'maxInfluences': influences, 'weightedBones': len(indices), 'boundsErrorCm': round(float(bounds_error), 7),
            'uvMin': uv.min(0).tolist(), 'uvMax': uv.max(0).tolist(),
            **screen_keys(obj, pts, tri, spec['keys'], pairs)}


def skeleton(rig, data, source=None):
    parents = {b.name: b.parent.name if b.parent else None for b in rig.data.bones}
    check(parents == data['boneParents'], f'Hierarchy mismatch: {rig.name}')
    check([b for b, p in parents.items() if p is None] == ['root'], 'Invalid root')
    transforms = np.array([rig.data.bones[b].matrix_local for b in sorted(parents)])
    check(np.isfinite(transforms).all(), 'Invalid rest transform')
    if source is not None:
        error = np.max(np.abs(source - transforms))
        check(error < .01, f'FBX changed bind transforms by {error}')
        return float(error)
    return transforms


def images():
    files = set()
    for img in bpy.data.images:
        if img.source != 'FILE':
            continue
        source = Path(bpy.path.abspath(img.filepath))
        check(source.is_file() and min(img.size) > 0, f'Missing texture: {source}')
        files.add(source.name)
    return sorted(files)


def sample_joints(rig, description):
    poses = []
    for frame in range(description['frames'][0], description['frames'][1] + 1):
        bpy.context.scene.frame_set(frame)
        poses.append([list(rig.pose.bones[n].head) for n in SENTINELS])
    poses = np.array(poses)
    check(np.isfinite(poses).all(), 'Bad animated transform')
    check(np.max(np.abs(poses[0] - poses[-1])) < .005, 'Loop endpoints differ')
    check(np.ptp(poses, axis=0).max() > .1, 'Static action')
    return poses


def pose_screen(rig, body, desc):
    scene = bpy.context.scene
    pieces = [obj for obj in scene.objects if obj.type == 'MESH']
    for obj in pieces:
        obj.hide_set(False)
    keys = body.data.shape_keys.key_blocks
    states = {'neutral': [], 'heavy': ['BuildHeavy', 'Muscle', 'WaistSize', 'HipSize', 'ChestSize', 'Smile'],
              'lean': ['BuildLean', 'UpperArmSize', 'CalfSize', 'EarSize', 'NoseLength', 'BrowRaise']}
    # Also screen the actual Slim and Heavy references and isolated mass
    # endpoints. Keep the original compound stress cases for comparison.
    states.update({'slimReference': {'BuildLean': .7*(.25+.75*.7**2)},
                   'heavyReference': {k: v*(.25+.75*v*v) for k,v in
                                     [('BuildHeavy',.64),('WaistSize',.20),('HipSize',.18)]},
                   'massMin':['BuildLean'], 'massMax':['BuildHeavy']})
    summary = {}
    for label, active in states.items():
        values = active if isinstance(active,dict) else dict.fromkeys(active,1.)
        for key in list(keys)[1:]:
            key.value = values.get(key.name,0.)
        lo, hi = np.full(3, np.inf), np.full(3, -np.inf)
        hits, exposed, samples = {}, {}, 0
        for f in np.linspace(*desc['frames'], 9, dtype=int):
            scene.frame_set(int(f))
            dg = bpy.context.evaluated_depsgraph_get()
            trees = {}
            for obj in pieces:
                evaluated = obj.evaluated_get(dg)
                pts = coords(evaluated.data.vertices)
                lo = np.minimum(lo, pts.min(0))
                hi = np.maximum(hi, pts.max(0))
                check(np.abs(pts).max() < 230, f'Implausible posed bounds in {obj.name}')
                if obj.name in ('Body', 'Base', 'OutfitA', 'OutfitB'):
                    trees[obj.name] = BVHTree.FromPolygons(pts, triangles(evaluated), all_triangles=True)
                    if obj.name == 'Body':
                        materials = np.empty(len(evaluated.data.loop_triangles), dtype=np.int32)
                        evaluated.data.loop_triangles.foreach_get('material_index', materials)
                for k in list(obj.data.shape_keys.key_blocks)[1:] if obj.data.shape_keys else []:
                    check(abs(k.value - values.get(k.name,0.)) < .0001, f'Driver mismatch {obj.name}.{k.name}')
            for name in ('Base', 'OutfitA', 'OutfitB'):
                pairs = trees['Body'].overlap(trees[name])
                hits.setdefault(name, []).append(len(pairs))
                exposed.setdefault(name, []).append(sum(1 for a, b in pairs if materials[a] == 0))
            samples += 1
        summary[label] = {'activeKeys': values, 'framesSampled': samples,
                          'assemblyBoundsCm': [lo.round(4).tolist(), hi.round(4).tolist()],
                          'bodyGarmentTrianglePairOverlaps': hits,
                          'trianglePairOverlapsExcludingSkinCovered': exposed}
    for key in list(keys)[1:]:
        key.value = 0
    return summary


def load_fbx(path, animated):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = .01
    scene.render.fps = 30
    bpy.ops.import_scene.fbx(filepath=str(path), use_anim=animated, anim_offset=0., use_image_search=False)
    rigs = [o for o in scene.objects if o.type == 'ARMATURE']
    parts = [o for o in scene.objects if o.type == 'MESH']
    check(len(rigs) == 1 and len(parts) == int(not animated), f'Wrong FBX object count: {path}')
    return rigs[0], None if animated else parts[0]


def validate(folder):
    info = json.loads((folder / 'Build.json').read_text())
    profile = info['profile']
    print('Checking', profile, flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(folder / f'SK_{profile}.blend'))
    rig, body = bpy.data.objects['Armature'], bpy.data.objects['Body']
    bind = skeleton(rig, info)
    check(all(np.allclose(b.matrix_basis, np.eye(4), atol=1e-5) for b in rig.pose.bones), 'Posed source')
    check(not bpy.data.objects['Base'].hide_get(), 'Modest layer hidden in source')
    out = {'blender': bpy.app.version_string, 'profile': profile, 'bones': len(bind),
           'images': images(), 'source': {}, 'fbx': {}, 'clips': {}}
    check(len(out['images']) == 6, 'Source texture count')
    for name, spec in info['components'].items():
        out['source'][name] = mesh(bpy.data.objects[name], spec, True)
    clips = {}
    for name, desc in info['actions'].items():
        rig.animation_data_create().action = bpy.data.actions[name]
        clips[name] = sample_joints(rig, desc)
        out['clips'][name] = {'samples': pose_screen(rig, body, desc)}
    for file, spec in info['fbx'].items():
        path = folder / file
        check(hashlib.sha256(path.read_bytes()).hexdigest() == spec['sha256'], 'FBX differs from build record')
        rig, obj = load_fbx(path, False)
        report = mesh(obj, spec, False)
        report['maxBindElementError'] = skeleton(rig, info, bind)
        report['images'] = images()
        if path.stem == 'SK_' + profile:
            check(report['images'] == out['images'], 'FBX texture link mismatch')
        out['fbx'][file] = report
    for name, desc in info['actions'].items():
        path = folder / (name + '.fbx')
        rig, _ = load_fbx(path, True)
        report = out['clips'][name]
        report['maxBindElementError'] = skeleton(rig, info, bind)
        check(rig.animation_data and rig.animation_data.action, 'Missing imported action')
        check(np.allclose(rig.animation_data.action.frame_range, desc['frames'], atol=.01), 'Action duration differs')
        error = np.max(np.abs(sample_joints(rig, desc) - clips[name]))
        check(error < .01, f'Action transform mismatch: {name} {error}')
        report.update({'maxJointCoordinateErrorCm': float(error), 'testedJoints': list(SENTINELS),
                       'frames': desc['frames'], 'sha256': hashlib.sha256(path.read_bytes()).hexdigest()})
    out['scope'] = ('Blender numerical checks only. Triangle pair counts include covered skin and trim. '
                    'No rendered appearance, Unreal import, foot-contact, or clipping certification.')
    (folder / 'Validation.json').write_text(json.dumps(out, indent=2) + '\n')
    print('Checked', profile, flush=True)
    return bind


if __name__ == '__main__':
    male = validate(ART / 'Male')
    female = validate(ART / 'Female')
    check(not np.allclose(male, female), 'Expected distinct rest poses')
    print('Validated both Blender profiles. Keep separate skeleton assets.')
