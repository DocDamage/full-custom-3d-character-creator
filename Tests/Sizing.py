"""Measure the independent sizing keys in the editable Blender masters.

The physical masters retain the catalog 3 endpoint pair for Beauty. These
source checks cover those keys even though catalog 4 leaves them inactive.

    blender -b -t 4 --factory-startup --python-exit-code 1 -P Tests/Sizing.py
    # Optional arguments after the Blender separator
    ... -- --legacy /path/to/original/SourceArt --json sizing.json
"""
from pathlib import Path
import argparse
import hashlib
import json
import sys

import bpy
import numpy as np


ART = Path(__file__).resolve().parents[1] / 'SourceArt'
PARTS = ('Body', 'Base', 'OutfitA', 'OutfitB')
PROFILES = ('Male', 'Female')


def planes(bones):
    """Fixed rest landmarks independent of each deformation. Unit normals."""
    def head(bone):
        return np.array(bones[bone].head_local)

    def tail(bone):
        return np.array(bones[bone].tail_local)

    def horizontal(z):
        return np.array([0., 0., z]), np.array([0., 0., 1.])

    def limb(prefix, fraction):
        start = head(prefix + '01_L')
        line = tail(prefix + '02_L') - start
        return start + fraction * line, line / np.linalg.norm(line)

    return {
        'waist': horizontal(head('spine03')[2]),
        'belly': horizontal((head('spine04')[2] + tail('spine04')[2]) / 2),
        'hip': horizontal(head('spine05')[2]),
        'chest': horizontal(tail('breast_L')[2]),
        'shoulders': horizontal(head('upperarm01_L')[2]),
        'neck': horizontal((head('neck01')[2] + tail('neck01')[2]) / 2),
        'upperArm': limb('upperarm', .54),
        'forearm': limb('lowerarm', .35),
        'thigh': limb('upperleg', .35),
        'calf': limb('lowerleg', .33),
    }


LIMBS = ('upperArm', 'forearm', 'thigh', 'calf')


def measure(xyz, triangles, center, normal, span_only=False, follow=None):
    """Cut the current torso, or track the cut through a rest limb in 3D."""
    signed = (xyz - center) @ normal
    above = (signed >= 0)[triangles]
    crossing = triangles[above.any(axis=1) & ~above.all(axis=1)]
    if not len(crossing):
        return None

    # Each cut triangle gives two edge hits. Index by mesh edge to keep arms
    # separate from the torso, exclude the other leg, and ignore loose trim.
    edges = crossing[:, [[0, 1], [1, 2], [2, 0]]]
    hit = (signed[edges[:, :, 0]] >= 0) != (signed[edges[:, :, 1]] >= 0)
    cut = np.sort(edges[hit], axis=1)
    a, b = cut.T
    t = signed[a] / (signed[a] - signed[b])
    points = xyz[a] + t[:, None] * (xyz[b] - xyz[a])
    if span_only:
        return {'width': float(np.ptp(points[:, 0]))}

    u = np.cross([0., 1., 0.], normal)
    u /= np.linalg.norm(u)
    v = np.cross(normal, u)
    uv = (points - center) @ np.stack((u, v)).T
    ids = a.astype(np.int64) * len(xyz) + b
    adjacent = {}
    for i, edge in enumerate(ids.tolist()):
        adjacent.setdefault(edge, []).append(i)
    rings = []
    while adjacent:
        edge = next(iter(adjacent))
        start = edge
        indices = []
        incoming = None
        while edge in adjacent:
            exits = adjacent.pop(edge)
            if len(exits) != 2:
                edge = None
                break
            out = exits[1] if incoming == exits[0] else exits[0]
            indices.append(out)
            incoming = out ^ 1  # Pair 0 with 1, 2 with 3, etc. within a triangle.
            edge = ids[incoming]
        if edge != start:
            continue
        # A torso loop straddles the sagittal plane even when a very narrow
        # torso sits forward of Y=0. Limb loops must surround their bone.
        poly = uv[indices]
        x, y = poly.T
        if not (x.min() < 0 < x.max()):
            continue
        if follow is not None:
            x1, y1 = np.roll(poly, -1, axis=0).T
            test = (y > 0) != (y1 > 0)
            at = x[test] - y[test] * (x1[test] - x[test]) / (y1[test] - y[test])
            if not np.count_nonzero(at > 0) % 2:
                continue
            # Preserve the neutral edge fractions when the limb moves.
            p, q = follow[a[indices]], follow[b[indices]]
            poly = p + t[indices, None] * (q - p)
            x, y = poly @ u, poly @ v
        perimeter = np.linalg.norm(poly - np.roll(poly, -1, axis=0), axis=1).sum()
        section = {'width': float(np.ptp(x)), 'depth': float(np.ptp(y)),
                   'circumference': float(perimeter)}
        if follow is None:
            section.update(front=float(-y.min()), back=float(y.max()))
        rings.append(section)
    return max(rings, key=lambda r: r['circumference'], default=None)


# Every control is tested alone, using independent physical targets for its
# negative and positive halves. A long sleeve is required to measure the arms.
TESTS = {
    'Weight': ('waist', 'circumference'),
    'WaistSize': ('waist', 'circumference'),
    'BellySize': ('belly', 'front'),
    'ChestSize': ('chest', 'circumference'),
    'HipSize': ('hip', 'circumference'),
    'ShoulderWidth': ('shoulders', 'width'),
    'Muscle': ('upperArm', 'circumference'),
    'UpperArmSize': ('upperArm', 'circumference'),
    'ForearmSize': ('forearm', 'circumference'),
    'ThighSize': ('thigh', 'circumference'),
    'CalfSize': ('calf', 'circumference'),
    'NeckSize': ('neck', 'circumference'),
    'Glutes': ('hip', 'back'),
}
COVERAGE = {
    'upperArm': ('Body', 'OutfitB'),
    'forearm': ('Body', 'OutfitB'),
    'neck': ('Body',),
    'calf': ('Body', 'OutfitA', 'OutfitB'),
}

# Stable hm08 skin indices. Follow the same points through each deformation,
# including when a limb moves completely clear of its original section plane.
# For each garment, use the closest garment vertices in the neutral master.
SHOD = ('Body', 'OutfitA', 'OutfitB')
SKIN = ('Body',)
LANDMARKS = {
    # Control        section               metric     skin vertices       coverage
    'HandSize':      ('hand',              'span',    (10561, 8813),     SKIN),
    'FingerLength':  ('middleFinger',      'span',    (9778, 8813),      SKIN),
    'FootSize':      ('foot',              'span',    (12464, 12756),    SHOD),
    'ToeLength':     ('bigToe',            'span',    (12779, 12756),    SHOD),
    'HeadSize':      ('head',              'height',  (991, 881),        SKIN),
    'NeckLength':    ('nape',              'height',  (1539, 855),       SKIN),
    'TorsoLength':   ('back',              'height',  (4223, 1539),      PARTS),
    'UpperArmLength':('shoulderToElbow',   'span',    (8290, 10058),     ('Body', 'OutfitB')),
    'ForearmLength': ('elbowToWrist',      'span',    (10058, 10561),    SKIN),
    'ThighLength':   ('hipToKnee',         'span',    (10926, 11266),    SHOD),
    'ShinLength':    ('kneeToAnkle',       'span',    (11266, 11444),    SHOD),
    'WristSize':     ('wrist',             'span',    (10559, 10534),    SKIN),
    'AnkleSize':     ('ankle',             'span',    (12971, 11418),    SHOD),
    'BreastSize':    ('leftBreast',        'front',   (8451,),          PARTS),
    'EyeScale':      ('leftEyelids',       'width',   (7824, 6800),      SKIN),
    'NoseScale':     ('nose',              'width',   (5069, 11685),     SKIN),
    'MouthScale':    ('mouth',             'width',   (399, 7159),       SKIN),
    'EarScale':      ('leftEar',           'height',  (12019, 12012),    SKIN),
    # Chest center 1892. Matched front landmarks 1815 (right), 8487 (left).
    # +X is the character's left, -Y is forward, +Z is up.
    'BreastCleavage': ('chestCenter',    'recess',      (1892, 1815, 8487), PARTS),
    'BreastSpacing':  ('chestCenters',   'width',       (1815, 8487), PARTS),
    'BreastWidth':    ('leftChest',      'width',       (8519, 8560), PARTS),
    'BreastHeight':   ('leftChestRise',  'height',      (8538, 8531), PARTS),
    'BreastProjection': ('chestFront',   'front',       (1815, 8487), PARTS),
    'BreastLift':     ('chestLift',      'elevation',   (1815, 8487), PARTS),
    'BreastUpper':    ('upperChest',     'front',       (1859, 8531), PARTS),
    'BreastLower':    ('lowerChest',     'front',       (1866, 8538), PARTS),
    'BreastRoundness':('leftChestRim',   'recess',      (8487, 8519, 8560, 8538, 8531), PARTS),
    'BreastAngle':    ('outerVsInner',   'frontDiff',   (8519, 8560), PARTS),
    'BreastBalance':  ('leftVsRight',    'frontDiff',   (1815, 8487), PARTS),
    'BreastLevel':    ('leftVsRightZ',   'height',      (1815, 8487), PARTS),
    # Rear center 4241. Matched rear landmarks 4226 (right), 10861 (left).
    # Here +Y is outward, so the projection and the recess use the opposite sign.
    'GluteCrease':    ('rearCenter',     'backRecess',  (4241, 4226, 10861), PARTS),
    'GluteSpacing':   ('rearCenters',    'width',       (4226, 10861), PARTS),
    'GluteWidth':     ('leftGlute',      'width',       (10871, 10875), PARTS),
    'GluteHeight':    ('leftGluteRise',  'height',      (10885, 10853), PARTS),
    'GluteProjection':('rearProjection', 'back',        (4226, 10861), PARTS),
    'GluteLift':      ('rearLift',       'elevation',   (4226, 10861), PARTS),
    'GluteUpper':     ('upperRear',      'back',        (4217, 10853), PARTS),
    'GluteLower':     ('lowerRear',      'back',        (4253, 10885), PARTS),
    'GluteRoundness': ('leftGluteRim',   'backRecess',  (10861, 10871, 10875, 10885, 10853), PARTS),
    'GluteAngle':     ('gluteAngle',     'backDiff',    (10871, 10875), PARTS),
    'GluteBalance':   ('gluteBalance',   'backDiff',    (4226, 10861), PARTS),
    'GluteLevel':     ('gluteLevel',     'height',      (4226, 10861), PARTS),
    # Left and right eyelid corners, then the nasal tip.
    'Beauty':         ('faceStyle',      'eyeWidth',    (7824, 6800, 1132, 16, 5054), SKIN),
}
for control, (region, metric, _, parts) in LANDMARKS.items():
    TESTS[control] = (region, metric)
    COVERAGE[region] = parts


def coordinates(mesh):
    points = np.empty((len(mesh.vertices), 3), dtype=np.float32)
    mesh.vertices.foreach_get('co', points.ravel())
    return points


def triangles(mesh):
    mesh.calc_loop_triangles()
    tris = np.empty((len(mesh.loop_triangles), 3), dtype=np.int32)
    mesh.loop_triangles.foreach_get('vertices', tris.ravel())
    return tris


def landmarks(objects):
    rest = {name: coordinates(obj.data) for name, obj in objects.items()}
    result = {}
    for region, metric, ids, parts in LANDMARKS.values():
        indices = {'Body': list(ids)}
        for part in parts[1:]:
            indices[part] = [int(np.linalg.norm(rest[part] - rest['Body'][i], axis=1).argmin())
                             for i in ids]
        result[region] = {'metric': metric, 'vertices': indices}
    return result


def track(points, spec, part):
    p = points[spec['vertices'][part]].astype(float)
    metric = spec['metric']
    if metric == 'eyeWidth':
        width = ((p[1, 0] - p[0, 0]) + (p[2, 0] - p[3, 0])) * .5
        return {'eyeWidth': float(width), 'noseFront': float(-p[4, 1])}
    if metric in ('front', 'back'):
        value = (-1 if metric == 'front' else 1) * p[:, 1].mean()
    elif metric == 'elevation':
        value = p[:, 2].mean()
    elif metric in ('frontDiff', 'backDiff'):
        value = (1 if metric == 'frontDiff' else -1) * (p[0, 1] - p[1, 1])
    elif metric in ('recess', 'backRecess'):
        # Positive when the reference sits inward of the surrounding points.
        value = (1 if metric == 'recess' else -1) * (p[0, 1] - p[1:, 1].mean())
    elif metric == 'span':
        value = np.linalg.norm(p[1] - p[0])
    else:
        axis = {'width': 0, 'height': 2}[metric]
        value = p[1, axis] - p[0, axis]
    return {metric: float(value)}


def targets(name):
    return ('BuildLean', 'BuildHeavy') if name == 'Weight' else (name + 'Small', name)


def sample(objects, frames, markers, active, amount, regions):
    """Use the evaluated mesh so the test exercises Blender garment drivers too."""
    keys = objects['Body'].data.shape_keys.key_blocks
    for key in list(keys)[1:]:
        key.value = amount if key.name == active else 0.
    graph = bpy.context.evaluated_depsgraph_get()
    result = {}
    for part, obj in objects.items():
        wanted = [region for region in regions if part in COVERAGE.get(region, PARTS)]
        if not wanted:
            continue
        mesh = obj.evaluated_get(graph).data
        if any(region in frames and region not in LIMBS for region in wanted):
            tris = triangles(mesh)
        if any(region in LIMBS for region in wanted):
            rest = coordinates(obj.data)
            rest_tris = triangles(obj.data)
        coords = coordinates(mesh)
        if not np.isfinite(coords).all():
            raise ValueError(f'Non-finite coordinates for {part} {active} {amount}')
        result[part] = {}
        for region in wanted:
            if region in markers:
                result[part][region] = track(coords, markers[region], part)
                continue
            if region in LIMBS:
                section = measure(rest, rest_tris, *frames[region], follow=coords)
            else:
                section = measure(coords, tris, *frames[region], span_only=region == 'shoulders')
            if section is None:
                raise ValueError(f'Missing {part} {region} contour for {active} {amount}')
            result[part][region] = section
    return result


def inspect(source, profile, legacy=False):
    master = source / profile / f'SK_{profile}.blend'
    bpy.ops.wm.open_mainfile(filepath=str(master))
    objects = {name: bpy.data.objects[name] for name in PARTS}
    for obj in objects.values():
        obj.hide_set(False)
    if not np.isclose(bpy.context.scene.unit_settings.scale_length, .01):
        raise ValueError('Expected centimeter units')
    frames = planes(bpy.data.objects['Armature'].data.bones)
    markers = landmarks(objects)
    neutral = sample(objects, frames, markers, None, 0., [*frames, *markers])
    results = {'masterSha256': hashlib.sha256(master.read_bytes()).hexdigest(),
               'landmarks': markers,
               'planes': {n: {'center': c.tolist(), 'normal': v.tolist()}
                          for n, (c, v) in frames.items()}, 'neutral': neutral, 'keys': {}}
    checks = 0
    keys = objects['Body'].data.shape_keys.key_blocks
    for control, (region, metric) in TESTS.items():
        regions = frames if control == 'Weight' else (region,)
        for sign, name in zip((-1, 1), targets(control)):
            if name not in keys:
                if legacy:
                    continue
                raise ValueError(f'{profile} missing key {name}')
            half = sample(objects, frames, markers, name, .5, regions)
            full = sample(objects, frames, markers, name, 1., regions)
            results['keys'][name] = {'half': half, 'full': full}
            if legacy:
                continue
            for section in regions:
                if section == 'waist':
                    metrics = ('width', 'depth', 'circumference')
                elif control == 'Weight':
                    metrics = ('width',) if section == 'shoulders' else ('circumference',)
                elif control == 'Beauty':
                    metrics = ('eyeWidth', 'noseFront')
                else:
                    metrics = (metric,)
                for part in COVERAGE.get(section, PARTS):
                    for field in metrics:
                        values = [state[part][section][field] for state in (neutral, half, full)]
                        # The positive Beauty key widens the eye openings and
                        # draws the tip of the nose closer to the facial plane.
                        direction = -sign if field == 'noseFront' else sign
                        if not (direction * np.diff(values) > 0).all():
                            raise ValueError(f'{profile} {part} {name} {section} {field}: {values}')
                        checks += 1
    results['directionChecks'] = checks
    return results


def report(profile, data, label):
    rest = data['neutral']
    print(f'\n{label} {profile}, all dimensions in cm. Waist Z = '
          f'{data["planes"]["waist"]["center"][2]:.3f}')
    print('Waist            Width    Depth   Perimeter   Width change from neutral')
    for part in PARTS:
        print(part)
        base = rest[part]['waist']['width']
        for name in ('neutral', 'BuildLean', 'BuildHeavy', 'WaistSizeSmall', 'WaistSize'):
            if name != 'neutral' and name not in data['keys']:
                continue
            state = rest if name == 'neutral' else data['keys'][name]['full']
            w = state[part]['waist']
            print(f'  {name:<15} {w["width"]:6.2f}  {w["depth"]:6.2f}    '
                  f'{w["circumference"]:6.2f}     {(w["width"]/base-1)*100:+6.2f}%')
    print('Body control       Measurement                -100   Neutral      +100')
    rows = [*TESTS.items(), ('Beauty', ('faceStyle', 'noseFront'))]
    for control, (region, field) in rows:
        small, large = targets(control)
        if large not in data['keys']:
            continue
        vals = []
        for name in (small, 'neutral', large):
            if name == 'neutral':
                state = rest
            elif name in data['keys']:
                state = data['keys'][name]['full']
            else:
                vals.append('     --')
                continue
            value = state['Body'][region][field]
            vals.append(f'{0. if abs(value) < .005 else value:7.2f}')
        print(f'{control:<18} {region+" "+field:<23} ' + '   '.join(vals))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--legacy', type=Path, help='Optional earlier SourceArt folder')
    parser.add_argument('--json', type=Path, help='Write full cross-sections and half steps')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    output = {'units': 'cm', 'blender': bpy.app.version_string, 'current': {}}
    if args.legacy:
        output['legacy'] = {}
    for profile in PROFILES:
        if args.legacy:
            old = inspect(args.legacy.resolve(), profile, legacy=True)
            output['legacy'][profile] = old
            report(profile, old, 'Earlier')
        current = inspect(ART, profile)
        output['current'][profile] = current
        report(profile, current, 'Current')
        print(f'PASS {profile}: {len(current["keys"])} endpoints, '
              f'{current["directionChecks"]} direction checks including half steps.')
    if args.json:
        args.json.write_text(json.dumps(output, indent=2, allow_nan=False)+'\n', encoding='utf-8')


if __name__ == '__main__':
    main()
