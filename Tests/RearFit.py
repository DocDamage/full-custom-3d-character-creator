"""Check the isolated Rear size slider (Glutes) in both editable masters.

    blender -b -t 4 --factory-startup --python-exit-code 1 -P Tests/RearFit.py
    # Compare to the previous release and write both sets of measurements
    ... -- --legacy /path/to/previous/SourceArt --json rear.json
    # Exercise every integer slider setting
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
PROFILES = ('Male', 'Female')
INSET = 2.  # cm toward the front from each side's rearmost point
HIP, LOWER = .495, .455  # fixed horizontal sections, fractions of rest height


def weight(step):
    """Single-control response in HccStarter.h and scene.js."""
    v = step / 100.
    return v * (.25 + .75 * v * v)


def section(points, edges, axis, level):
    """Intersect triangle edges with an axis-aligned plane in the posed mesh."""
    d = points[:, axis] - level
    a, b = edges[(d[edges[:, 0]] < 0) != (d[edges[:, 1]] < 0)].T
    t = d[a] / (d[a] - d[b])
    hits = points[a] + t[:, None] * (points[b] - points[a])
    if axis == 1:
        # Each intersected triangle contributes two hits. Split any segment
        # crossing the midline, including on layers without a center seam.
        p, q = hits[::2], hits[1::2]
        cross = (p[:, 0] < 0) != (q[:, 0] < 0)
        p, q = p[cross], q[cross]
        t = p[:, 0] / (p[:, 0] - q[:, 0])
        hits = np.vstack([hits, p + t[:, None] * (q - p)])
    return hits


def measure(rest, points, tri, height, step):
    # Select by neutral coordinates throughout, so widening cannot drop
    # vertices from the region and a moving peak cannot outrun the sample.
    x, y, z = (rest * (100. / height)).T
    seat = (np.abs(x) < 11) & (y > 1.5) & (z > 45) & (z < 54)
    back = points[seat, 1].max()
    stats = {'backCm': float(back)}
    if step < 0:
        return stats

    patch = (np.abs(x) < 14) & (z > 39) & (z < 60)
    faces = tri[patch[tri].all(axis=1)]
    edges = faces[:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2)
    hip = np.ptp(section(points, edges, 2, HIP * height)[:, 0])
    lower = section(points, edges, 2, LOWER * height)[:, 1].max()
    stats.update(hipWidthCm=float(hip), lowerBackCm=float(lower))
    if step >= 50:
        spans = []
        for side in (-1, 1):
            apex = points[seat & (side * x > 0), 1].max()
            cut = section(points, edges, 1, apex - INSET)
            half = cut[side * cut[:, 0] >= -1e-5]
            spans.append(np.ptp(half[:, [0, 2]], axis=0))
        # Use the smaller component of each span to expose one-sided spikes.
        width, length = np.min(spans, axis=0)
        stats.update(widthCm=float(width), heightCm=float(length))
    return stats


def inspect(source, profile, steps):
    path = source / profile / f'SK_{profile}.blend'
    bpy.ops.wm.open_mainfile(filepath=str(path))
    if not np.isclose(bpy.context.scene.unit_settings.scale_length, .01):
        raise ValueError('Expected centimeter units')
    objects = {name: bpy.data.objects[name] for name in PARTS}
    for obj in objects.values():
        obj.hide_set(False)
    keys = objects['Body'].data.shape_keys.key_blocks
    for key in list(keys)[1:]:
        key.value = 0.
    meshes = {name: (coords(obj.data.vertices), triangles(obj)) for name, obj in objects.items()}
    height = float(np.ptp(meshes['Body'][0][:, 2]))
    samples = {}
    for step in steps:
        keys['GlutesSmall'].value = max(0., -weight(step))
        keys['Glutes'].value = max(0., weight(step))
        graph = bpy.context.evaluated_depsgraph_get()
        row = samples[step] = {}
        for name, obj in objects.items():
            rest, tri = meshes[name]
            points = coords(obj.evaluated_get(graph).data.vertices)
            stats = row[name] = measure(rest, points, tri, height, step)
            dot = (normals(rest, tri) * normals(points, tri)).sum(axis=1)
            stats['reversals'] = int(np.count_nonzero(dot <= 0))
            tree = BVHTree.FromPolygons(points, tri, all_triangles=True)
            if name == 'Body':
                skin = tree
            else:
                stats['contactPairs'] = len(skin.overlap(tree))
    print(f'\n{source} {profile} in cm, +100 section spans use the smaller side')
    print('Layer    Rear gain +50   +75  +100   Hip gain  Lower gain  Width  Height')
    for name in PARTS:
        neutral = samples[0][name]
        for step, row in samples.items():
            stats = row[name]
            stats['gainCm'] = stats['backCm'] - neutral['backCm']
            if step >= 0:
                stats['widthGainCm'] = stats['hipWidthCm'] - neutral['hipWidthCm']
                stats['lowerGainCm'] = stats['lowerBackCm'] - neutral['lowerBackCm']
        end = samples[100][name]
        gain = ' '.join(f'{samples[i][name]["gainCm"]:5.2f}' for i in (50, 75, 100))
        print(f'{name:8}         {gain}    {end["widthGainCm"]:6.2f}     {end["lowerGainCm"]:6.2f}'
              f'    {end["widthCm"]:6.2f}  {end["heightCm"]:6.2f}')
    return {'masterSha256': hashlib.sha256(path.read_bytes()).hexdigest(),
            'restHeightCm': height, 'samples': samples}


def check(profile, samples):
    for name in PARTS:
        previous = -np.inf
        for step, row in samples.items():
            s = row[name]
            if s['backCm'] <= previous or s['reversals'] or s.get('contactPairs', 0):
                raise ValueError(f'{profile} {name} {step:+}: {s}, previous back {previous}')
            previous = s['backCm']
            if step >= 50:
                # The previous +100 projection exceeded the shorter dimension
                # of its 2 cm inset section by more than 60% on both bodies.
                gain = s['gainCm']
                if gain >= min(s['widthCm'], s['heightCm']):
                    raise ValueError(f'Excess projection on {profile} {name} {step:+}: {s}')
                # Reject a near-disabled slider or a uniform reduction of the
                # old key. At +50 through +100 the old width gain was at most
                # one third of rear gain, and lower gain stayed below 89%.
                if gain < .5 * weight(step) * samples[0][name]['backCm']:
                    raise ValueError(f'Insufficient rear gain on {profile} {name} {step:+}: {s}')
                if s['widthGainCm'] < .5 * gain or s['lowerGainCm'] < .90 * gain:
                    raise ValueError(f'Insufficient side or lower growth on {profile} {name} {step:+}: {s}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--legacy', type=Path)
    parser.add_argument('--json', type=Path)
    parser.add_argument('--all-steps', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    steps = range(-100, 101, 1 if args.all_steps else 25)
    report = {'blender': bpy.app.version_string, 'insetCm': INSET,
              'hipHeightFraction': HIP, 'lowerHeightFraction': LOWER,
              'signedWeights': {s: weight(s) for s in steps}}
    if args.legacy:
        report['legacy'] = {p: inspect(args.legacy.resolve(), p, steps) for p in PROFILES}
    current = report['current'] = {p: inspect(ROOT / 'SourceArt', p, steps) for p in PROFILES}
    if args.json:
        args.json.write_text(json.dumps(report, indent=2, allow_nan=False) + '\n')
    for profile, data in current.items():
        check(profile, data['samples'])
    count = len(current) * len(steps)
    print(f'PASS Rear size, {count} rest-pose states and {count * (len(PARTS)-1)} garment checks')
