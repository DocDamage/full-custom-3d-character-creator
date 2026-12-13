"""Historical catalog 3 procedure for refreshing the original Glutes reports.

Use this with the archived catalog 3 sources and original weight generator.
The catalog 4 projected grid is smaller. Run Tests/ProjectedFit.py for that grid.

Run from this project with the previous release unpacked separately. Generate
weights.txt with Tests/ProjectedFit.cpp as described in Docs/Garments.md.

    blender -b -t 2 --factory-startup --python-exit-code 1 -P Tests/RefreshFit.py \
        -- /path/to/previous/CharacterLab weights.txt /tmp/fit

The previous masters, full-screen reports and unchanged native weights are pinned below.
If any tested input outside Glutes differs, run the full screens instead.
"""
import hashlib
from itertools import combinations
import json
from pathlib import Path
import sys

import bpy
from mathutils.bvhtree import BVHTree
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'Tools/Art'))
from sizing import BODY_KEYS, PROPORTIONS
from validate import check, coords, triangles

LAYERS = ('Base', 'OutfitA', 'OutfitB')
KEY = 'Glutes'
MASTERS = {
    'Male': '0fb795988af2c5b3b5790687b823ecbc53537510c3a5d68286aaf0cb7d6e1ee3',
    'Female': '64941f8f58a42a3984544a53b7d7a41874485fd2746bc1d326d5a9f658b93509',
}
REPORTS = {
    'RawFit': 'e259b447552cae9f611b933ce9bb7a4bef997f0805be1bfeacc677c26084155e',
    'ProjectedFit': 'e67b648c8c1b20f479066c2ce7764cb01a35a25504f2277650360dd49808bbbc',
}
UNCHANGED_WEIGHTS = 'e68bc3dc80b6c397e05139d8a0a8697cc573140886ee16d5ec3a6a1409e71946'


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def raw_cases():
    # Preserve sum order from wardrobe.screen, including the four full mixes.
    pairs = [('BuildLean', 'BuildHeavy')] + [(k+'Small', k) for k in PROPORTIONS]
    states = [()] + [(k,) for k in BODY_KEYS]
    for left, right in combinations(pairs, 2):
        states.extend((a, b) for a in left for b in right)
    states.extend(tuple(pair[i] for pair in pairs) for i in (0, 1))
    states += [('BuildLean', *PROPORTIONS), ('BuildHeavy', *(k+'Small' for k in PROPORTIONS))]
    check(len(states) == len(set(map(frozenset, states))) == 6277, 'Raw case grid changed')
    # The archived scan concatenated three shards in this order.
    return [state for offset in range(3) for state in states[offset::3]]


def projected_cases(path, raw):
    text = path.read_text(encoding='utf-8')
    unaffected = ''.join(line for line in text.splitlines(True) if KEY not in line.split())
    check(hashlib.sha256(unaffected.encode()).hexdigest() == UNCHANGED_WEIGHTS,
          'Native weights outside the retested region changed')
    result = {p: {} for p in MASTERS}
    for line in text.splitlines():
        profile, *tokens = line.split()
        weights = dict(zip(tokens[::2], map(float, tokens[1::2])))
        state = tuple(sorted(weights))
        check(state not in result[profile], 'Duplicate projected pose')
        result[profile][state] = weights
    for poses in result.values():
        check(set(poses) == {tuple(sorted(s)) for s in raw}, 'Native case grid changed')
    return result


def read_meshes(master):
    bpy.ops.wm.open_mainfile(filepath=str(master))
    meshes = {}
    for name in ('Body', *LAYERS):
        obj = bpy.data.objects[name]
        shapes = {k.name: coords(k.data) for k in obj.data.shape_keys.key_blocks}
        meshes[name] = (coords(obj.data.vertices), triangles(obj), shapes)
    return meshes


def verify_geometry(old, new):
    for name, (basis, tris, shapes) in new.items():
        before, faces, originals = old[name]
        check(list(shapes) == list(originals) and KEY in shapes, name+' targets changed')
        check(basis.shape == before.shape and tris.shape == faces.shape, name+' mesh size changed')
        # If vertices were renumbered, require an exact coordinate permutation
        # that also maps every triangle and every other target to the original.
        if basis.tobytes() != before.tobytes():
            index = np.empty(len(basis), dtype=np.int32)
            index[np.lexsort(basis.T)] = np.lexsort(before.T)
            before = before[index]
            originals = {k: points[index] for k, points in originals.items()}
            check(before.tobytes() == basis.tobytes(), name+' basis changed')
            tris = index[tris]
        if not np.array_equal(tris, faces):
            check(np.array_equal(tris[np.lexsort(tris.T)], faces[np.lexsort(faces.T)]),
                  name+' triangles changed')
        for k, points in shapes.items():
            if k != KEY:
                check(points.tobytes() == originals[k].tobytes(), name+' '+k+' changed')
        difference = np.linalg.norm(shapes[KEY]-originals[KEY], axis=1)
        print(name, len(shapes)-1, 'identical keys,', np.count_nonzero(difference),
              'changed Glutes vertices, max difference (cm)', float(difference.max()), flush=True)


def screen(meshes, state, weights=None):
    for name, (basis, tris, delta) in meshes.items():
        if weights is None:
            xyz = basis + sum(delta[k] for k in state if k in delta)
        else:
            xyz = basis + sum(w*delta[k] for k, w in weights.items() if k in delta)
        check(np.isfinite(xyz).all(), 'Nonfinite pose')
        tree = BVHTree.FromPolygons(xyz, tris, all_triangles=True)
        if name == 'Body':
            body = tree
            hits = {}
        else:
            count = len(body.overlap(tree))
            if count:
                hits[name] = count
    return hits


def refresh(report, profile, meshes, states, raw_hits, prior, digest):
    old = prior[profile]
    check(old['masterSha256'] == MASTERS[profile] and old['checked'] == 18831,
          'Wrong reference master or incomplete report')
    known = {}
    for keys, layer, count in old['overlaps']:
        known.setdefault(tuple(keys), {})[layer] = count
    check(set(known) <= set(states), 'Unknown pose in previous report')
    rows = []
    tested = shared = 0
    for state in states:
        if KEY not in state:
            hits = known.get(state, {})
        elif report == 'RawFit':
            hits = screen(meshes, state)
            raw_hits[tuple(sorted(state))] = hits
            tested += 1
        elif all(w == 1 for w in states[state].values()):
            # Match ProjectedFit.py with its optional raw cache. Each of
            # these rows came from a fresh BVH check on the current master.
            hits = raw_hits[state]
            shared += 1
        else:
            hits = screen(meshes, state, states[state])
            tested += 1
        rows.extend([list(state), layer, hits[layer]] for layer in LAYERS if layer in hits)
    check(tested + shared == 113, 'Unexpected Glutes test count')
    if digest == MASTERS[profile]:
        check(rows == old['overlaps'], 'Reference run did not reproduce previous results')
    print(profile, report, tested, 'poses tested,', shared, 'shared with fresh raw results,',
          len(rows), 'contacts in total,', sum(KEY in k for k, _, _ in rows),
          'involving Glutes', flush=True)
    return dict(old, masterSha256=digest, overlaps=rows)


def run(previous, weights, output):
    check(bpy.app.version == (4, 3, 2), 'Use the same Blender version as the original scan')
    for path in ('Tools/Art/wardrobe.py', 'Tools/Art/validate.py', 'Tests/ProjectedFit.cpp',
                 'Tests/ProjectedFit.py'):
        check(sha(previous/path) == sha(ROOT/path), 'Reference screen changed in '+path)
    raw = raw_cases()
    native = projected_cases(weights, raw)
    prior = {}
    for report, digest in REPORTS.items():
        path = previous / 'Docs/Tests' / (report+'.json')
        check(sha(path) == digest, 'Unverified report '+str(path))
        prior[report] = json.loads(path.read_text())
    updated = {r: {} for r in REPORTS}
    for profile, pinned in MASTERS.items():
        relative = Path('SourceArt') / profile / f'SK_{profile}.blend'
        check(sha(previous/relative) == pinned, 'Unverified reference '+profile)
        digest = sha(ROOT/relative)
        meshes = read_meshes(ROOT/relative)
        verify_geometry(read_meshes(previous/relative), meshes)
        check(set(BODY_KEYS) <= set(meshes['Body'][2]), 'Missing body targets')
        for basis, _, shapes in meshes.values():
            for points in shapes.values():
                points -= basis
        raw_hits = {}
        for report, states in [('RawFit', raw), ('ProjectedFit', native[profile])]:
            updated[report][profile] = refresh(report, profile, meshes, states, raw_hits,
                                               prior[report], digest)
    for profile in MASTERS:
        current = ROOT / 'SourceArt' / profile / f'SK_{profile}.blend'
        check(sha(current) == updated['RawFit'][profile]['masterSha256'], 'Master changed during run')
    output.mkdir(parents=True, exist_ok=True)
    for report, data in updated.items():
        (output / (report+'.json')).write_text(json.dumps(data, indent=1)+'\n', encoding='utf-8')


if __name__ == '__main__':
    run(*(Path(arg).resolve() for arg in sys.argv[sys.argv.index('--')+1:]))
