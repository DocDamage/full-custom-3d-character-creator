"""Screen the selected chest × pelvis size chart in the editable Blender master.

    blender -b -t 4 --factory-startup --python-exit-code 1 -P Tests/MatrixFit.py \
        -- --json Docs/Tests/MatrixFit.json

Each pair starts with all other controls at neutral. The 40 measurement rows
hold the opposite selector at 05. Checks run on all 400 combined states.
"""
import argparse
import hashlib
import json
from pathlib import Path
import sys

import bpy
from mathutils.bvhtree import BVHTree
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'SourceArt'
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'Tools/Art'))
from validate import check, coords, normals, triangles


PARTS = ('Body', 'Base', 'OutfitA', 'OutfitB')
SIZE, NEUTRAL = 20, 5
METRICS = ('frontCm', 'hipWidthCm', 'backCm')
BANDS = {'chest': (66, 79), 'pelvis': (45.5, 59), 'upperThigh': (39, 45.5)}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def steps(spec, catalog):
    keys, rows = spec['keys'], spec['steps']
    check(keys and len(keys) == len(set(keys)), 'Missing or duplicate controls')
    check(all(catalog['morphs'][k] == 'Body' and k != 'Stature' for k in keys),
          'The size chart needs signed body controls')
    check(len(rows) == SIZE and not any(rows[NEUTRAL-1]), 'Expected 20 steps with neutral 05')
    check(all(len(row) == len(keys) and all(type(v) is int and -100 <= v <= 100 for v in row)
              for row in rows), 'Invalid size chart row')
    return {i: dict(zip(keys, row)) for i, row in enumerate(rows, 1)}


def project(values, interactions):
    """Use the editor curve and the original source weights for every link."""
    raw = {}
    for control, step in values.items():
        if step:
            v = step / 100.
            if control == 'BodyMass':
                key = 'BuildLean' if v < 0 else 'BuildHeavy'
            else:
                key = control + ('Small' if v < 0 else '')
            raw[key] = abs(v) * (.25 + .75*v*v)
    weights = raw.copy()
    for source, target, strength in interactions:
        if source in raw and target in raw:
            weights[target] *= 1. - strength * raw[source]
    return weights


class Surface:
    def __init__(self, obj, height):
        obj.hide_set(False)
        self.obj = obj
        self.rest = coords(obj.data.vertices)
        self.tri = triangles(obj)
        self.normal = normals(self.rest, self.tri)
        self.area2 = np.einsum('ij,ij->i', self.normal, self.normal)
        check(self.area2.min() > 0, f'Degenerate rest triangle on {obj.name}')
        check(np.allclose(obj.matrix_world, np.eye(4)), f'Local transform on {obj.name}')
        self.keys = {k.name: k for k in list(obj.data.shape_keys.key_blocks)[1:]}

        # Use the ChestFit and RearFit apex masks. Select by neutral position
        # once so the moving peak stays in scope even at maximum projection.
        x, y, z = (self.rest * (100. / height)).T
        self.chest = (abs(x) < 11) & (y < -2) & (z > 69) & (z < 77)
        self.rear = (abs(x) < 11) & (y > 1.5) & (z > 45) & (z < 54)

        # Follow barycentric locations of the neutral hip cut. Keeping both
        # ends of each edge inside the torso patch excludes the hands.
        edges = self.tri[:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2)
        d = z - 49.5
        hit = (d[edges[:, 0]] < 0) != (d[edges[:, 1]] < 0)
        a, b = edges[hit & (abs(x[edges]) < 14).all(axis=1)].T
        self.hip = a, b, d[a] / (d[a] - d[b])

        # Sleeve and arm geometry overlaps the upper chest in rest height.
        # Separate it by dominant bone instead of clipping a growing torso.
        groups = [g.name for g in obj.vertex_groups]
        torso = np.array([groups[max(v.groups, key=lambda g: g.weight).group].startswith(
            ('spine', 'breast', 'pelvis', 'upperleg', 'root')) for v in obj.data.vertices])
        self.regions = {name: torso & (z >= lo) & (z < hi) for name, (lo, hi) in BANDS.items()}
        thigh = self.regions.pop('upperThigh')
        self.regions.update(leftThigh=thigh & (x >= 0), rightThigh=thigh & (x <= 0))

    def measure(self, p):
        a, b, t = self.hip
        width = np.ptp(p[a, 0] + t * (p[b, 0] - p[a, 0]))
        return float(-p[self.chest, 1].min()), float(width), float(p[self.rear, 1].max())

    def bounds(self, p, region):
        points = p[self.regions[region]]
        low, high = points.min(axis=0), points.max(axis=0)
        return [round(float(v), 5) for v in (*low, *high)]

    def screen(self, graph, weights, state, report):
        name = self.obj.name
        allowed={'ForearmSize','ForearmSizeSmall','CalfSize','CalfSizeSmall','NeckSize','NeckSizeSmall'} if name in ('Base','OutfitA') else set()
        check(weights.keys() <= self.keys.keys() | allowed, f'Missing shape on {name} {set(weights)-set(self.keys)}')
        for k, key in self.keys.items():
            check(abs(key.value - weights.get(k, 0.)) < 1e-6, f'Driver mismatch {state} {name}.{k}')
        p = coords(self.obj.evaluated_get(graph).data.vertices)
        if state == (NEUTRAL, NEUTRAL):
            check(np.max(abs(p-self.rest)) < 1e-4, f'Nonneutral basis {name}')
        # Keep the rest triangulation even if Blender would flip a diagonal
        # when it tessellates a deformed quad. Compare corresponding faces.
        dot = np.einsum('ij,ij->i', self.normal, normals(p, self.tri)) / self.area2
        check(np.isfinite(dot).all(), f'Nonfinite orientation {state} {name}')
        stats = report['layers'][name]
        stats['minProjectedAreaRatio'] = min(stats['minProjectedAreaRatio'], float(dot.min()))
        count = int(np.count_nonzero(dot <= 0))
        if count:
            report['reversals'].append([*state, name, count])
        report['layerChecks'] += 1
        return p, BVHTree.FromPolygons(p, self.tri, all_triangles=True)


def inspect(profile='Female'):
    master = ART / profile / f'SK_{profile}.blend'
    chart, rules = ART / ('Matrix.json' if profile=='Female' else 'MaleMatrix.json'), ART / 'Catalog.json'
    matrix = json.loads(chart.read_text(encoding='utf-8'))
    catalog = json.loads(rules.read_text(encoding='utf-8'))
    check(matrix['profile'] == profile and matrix['baseline'] == NEUTRAL
          and matrix['unit'] == 'hundredths', 'Unexpected size chart profile, neutral step or unit')
    chest, pelvis = (steps(matrix[key], catalog) for key in ('chest', 'pelvis'))
    check(chest[1].keys().isdisjoint(pelvis[1]), 'Overlapping chart controls')
    bpy.ops.wm.open_mainfile(filepath=str(master))
    check(np.isclose(bpy.context.scene.unit_settings.scale_length, .01), 'Expected centimeter units')
    height = float(np.ptp(coords(bpy.data.objects['Body'].data.vertices)[:, 2]))
    surfaces = {k: Surface(bpy.data.objects[k], height) for k in PARTS}
    report = {
        'blender': bpy.app.version_string, 'profile': profile, 'masterSha256': sha(master),
        'matrixSha256': sha(chart), 'catalogSha256': sha(rules), 'restHeightCm': height,
        'scope': 'Rest pose, full skin including covered faces vs each garment. Excludes armor, '
                 'hair, motion and self-intersections. Counts use fixed rest triangulation.',
        'measurements': 'Samples hold the opposite selector at 05. Front is -Y and back is +Y. '
                        'Hip width follows the edge hits at 49.5% of rest height. Bounds are '
                        '[minX,minY,minZ,maxX,maxY,maxZ] in cm for tracked torso and leg vertices '
                        'in each rest band. +X is left. These are fit references without clearance.',
        'restBandsPercent': BANDS, 'failureColumns': ['chest', 'pelvis', 'layer', 'count'],
        'states': 0, 'garmentChecks': 0, 'layerChecks': 0, 'directionChecks': 0,
        'contacts': [], 'reversals': [], 'monotonicFailures': [],
        'layers': {k: {'triangles': len(s.tri), 'minProjectedAreaRatio': 1.}
                   for k, s in surfaces.items()},
        'samples': {'chest': {}, 'pelvis': {}}
    }
    for key in surfaces['Body'].keys.values():
        key.value = 0.
    grid = {k: np.empty((SIZE, SIZE, len(METRICS))) for k in PARTS}
    for i, upper in chest.items():
        for j, lower in pelvis.items():
            weights = project(upper | lower, catalog['interactions'])
            for k, key in surfaces['Body'].keys.items():
                key.value = weights.get(k, 0.)
            graph = bpy.context.evaluated_depsgraph_get()
            for name, surface in surfaces.items():
                p, tree = surface.screen(graph, weights, (i, j), report)
                if name == 'Body':
                    skin = tree
                else:
                    hits = len(skin.overlap(tree))
                    if hits:
                        report['contacts'].append([i, j, name, hits])
                    report['garmentChecks'] += 1
                front, width, back = surface.measure(p)
                grid[name][i-1, j-1] = front, width, back
                if j == NEUTRAL:
                    row = report['samples']['chest'].setdefault(f'{i:02}', {})
                    row[name] = {'frontCm': front, 'chestBoundsCm': surface.bounds(p, 'chest')}
                if i == NEUTRAL:
                    row = report['samples']['pelvis'].setdefault(f'{j:02}', {})
                    row[name] = {'hipWidthCm': width, 'backCm': back, **{
                        region+'BoundsCm': surface.bounds(p, region)
                        for region in ('pelvis', 'leftThigh', 'rightThigh')}}
            report['states'] += 1
        print(f'Chest {i:02} complete, {len(report["contacts"])} contacts and '
              f'{len(report["reversals"])} reversal cases so far', flush=True)

    for name, samples in grid.items():
        changes = report['layers'][name]['smallestStepCm'] = {}
        for index, field in enumerate(METRICS):
            axis = 0 if field == 'frontCm' else 1
            gains = np.diff(samples[:, :, index], axis=axis)
            report['directionChecks'] += gains.size
            changes[field] = float(gains.min())
            for i, j in np.argwhere(gains <= 0):
                report['monotonicFailures'].append({
                    'fromChest': int(i+1), 'fromPelvis': int(j+1), 'layer': name,
                    'field': field, 'changeCm': float(gains[i, j])})
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--json', type=Path)
    parser.add_argument('--profile', choices=['Female','Male'], default='Female')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    result = inspect(args.profile)
    if args.json:
        args.json.write_text(json.dumps(result, indent=2, allow_nan=False)+'\n', encoding='utf-8')
    for issue in ('contacts', 'reversals', 'monotonicFailures'):
        check(not result[issue], f'{len(result[issue])} {issue}, first cases {result[issue][:4]}')
    print(f'PASS {result["states"]} states, {result["garmentChecks"]} garment checks, '
          f'{result["layerChecks"]} orientation checks, {result["directionChecks"]} increasing steps')
