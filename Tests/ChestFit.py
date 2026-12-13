"""Check Chest fullness in both Blender masters without saving scene edits.

    blender -b -t 4 --factory-startup --python-exit-code 1 -P Tests/ChestFit.py
    # Optional comparison against the earlier paired-key masters
    ... -- --legacy /path/to/previous/SourceArt --json chest.json
    # Check every whole-number slider position
    ... -- --all-steps
"""
from pathlib import Path
import argparse
import hashlib
import json
import sys

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'Tools/Art'))
from validate import coords, normals, triangles

PARTS = ('Body', 'Base', 'OutfitA', 'OutfitB')
STEPS = range(-100, 101, 25)
INSET = 1.5  # cm behind each side's foremost point


def weight(step):
    """Signed single-control curve shared by HccStarter.h and scene.js."""
    v = step / 100.
    return v * (.25 + .75 * v * v)


def measure(rest, points, tri, height, step):
    """Follow the same chest region even when its apex moves to a new vertex."""
    x, y, z = (rest * (100. / height)).T
    chest = (np.abs(x) < 11) & (y < -2) & (z > 69) & (z < 77)
    front = -points[chest, 1].min()
    result = {'frontCm': float(front)}
    if step >= 50:
        # Intersect triangle edges with a plane parallel to the front view.
        # Report the smaller span on each axis so one side cannot hide a spike.
        spans = []
        for side in (-1, 1):
            region = chest & (side * x > 0)
            depth = points[:, 1] - points[region, 1].min() - INSET
            patch = (side * x > 0) & (np.abs(x) < 13) & (z > 63) & (z < 83)
            faces = tri[patch[tri].any(axis=1)]
            edges = faces[:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2)
            a, b = edges[(depth[edges[:, 0]] < 0) != (depth[edges[:, 1]] < 0)].T
            fraction = depth[a] / (depth[a] - depth[b])
            cut = points[a] + fraction[:, None] * (points[b] - points[a])
            spans.append(np.ptp(cut[side * cut[:, 0] >= 0][:, [0, 2]], axis=0))
        width, height = np.min(spans, axis=0)
        result.update(widthCm=float(width), heightCm=float(height))
    return result


def inspect(source, profile):
    path = source / profile / f'SK_{profile}.blend'
    bpy.ops.wm.open_mainfile(filepath=str(path))
    if not np.isclose(bpy.context.scene.unit_settings.scale_length, .01):
        raise ValueError('Expected centimeter units')
    objects = {part: bpy.data.objects[part] for part in PARTS}
    for obj in objects.values():
        obj.hide_set(False)
    keys = objects['Body'].data.shape_keys.key_blocks
    for key in list(keys)[1:]:
        key.value = 0.
    height = objects['Body'].dimensions.z
    samples = {}
    for step in STEPS:
        keys['BreastSizeSmall'].value = max(0., -weight(step))
        keys['BreastSize'].value = max(0., weight(step))
        graph = bpy.context.evaluated_depsgraph_get()
        row = samples[step] = {}
        for name, obj in objects.items():
            rest, tri = coords(obj.data.vertices), triangles(obj)
            points = coords(obj.evaluated_get(graph).data.vertices)
            stats = row[name] = measure(rest, points, tri, height, step)
            dot = (normals(rest, tri) * normals(points, tri)).sum(axis=1)
            stats['reversals'] = int(np.count_nonzero(dot <= 0))
            tree = BVHTree.FromPolygons(points, tri, all_triangles=True)
            if name == 'Body':
                skin = tree
            else:
                stats['contactPairs'] = len(skin.overlap(tree))
    print(f'\n{source} {profile} in cm (smaller of left/right spans at +100)')
    print('Layer     -100      0    +50    +75   +100   Width Height   Contacts Reversals')
    for name in PARTS:
        values = ' '.join(f'{samples[i][name]["frontCm"]:6.2f}' for i in (-100, 0, 50, 75, 100))
        end = samples[100][name]
        print(f'{name:8} {values}  {end["widthCm"]:6.2f} {end["heightCm"]:6.2f}'
              f' {sum(s[name].get("contactPairs", 0) for s in samples.values()):10}'
              f' {sum(s[name]["reversals"] for s in samples.values()):9}')
    return {'masterSha256': hashlib.sha256(path.read_bytes()).hexdigest(), 'samples': samples}


def check(profile, samples):
    for name in PARTS:
        previous = -np.inf
        for step, row in samples.items():
            s = row[name]
            if s['frontCm'] <= previous or s['reversals'] or s.get('contactPairs', 0):
                raise ValueError(f'{profile} {name} {step:+}: {s}, previous front {previous}')
            previous = s['frontCm']
            if step >= 50:
                # Regression bound for these meshes. The old +100 field added
                # more than twice the width of its leading section in depth.
                gain = s['frontCm'] - samples[0][name]['frontCm']
                if gain > 1.5 * min(s['widthCm'], s['heightCm']):
                    raise ValueError(f'Excess projection on {profile} {name} {step:+}: {gain:.2f} cm, {s}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--legacy', type=Path)
    parser.add_argument('--json', type=Path)
    parser.add_argument('--all-steps', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    if args.all_steps:
        STEPS = range(-100, 101)
    report = {'blender': bpy.app.version_string, 'insetCm': INSET,
              'signedWeights': {s: weight(s) for s in STEPS}}
    if args.legacy:
        report['legacy'] = {p: inspect(args.legacy.resolve(), p) for p in ('Male', 'Female')}
    current = report['current'] = {p: inspect(ROOT / 'SourceArt', p) for p in ('Male', 'Female')}
    if args.json:
        args.json.write_text(json.dumps(report, indent=2, allow_nan=False) + '\n')
    for profile, data in current.items():
        check(profile, data['samples'])
    count = len(current) * len(STEPS)
    print(f'PASS Chest fullness, {count} rest-pose states and {count * (len(PARTS)-1)} garment checks')
