"""Relative target recipes for hm08 adult source geometry. All exported channels operate from 0 to 1."""
from pathlib import Path
import numpy as np

FAMILIES = ['african', 'asian', 'caucasian']
PROFILES = ['Male', 'Female']
BODY_SIZE = 13380
COMPONENTS = ['3dobjs/base.obj', 'rigs/default.mhskel', 'rigs/default_weights.mhw',
              'eyes/high-poly/high-poly.obj', 'eyes/high-poly/high-poly.mhclo',
              'eyes/materials/brown_eye.png', 'eyes/materials/brown.mhmat']


def neutral(profile):
    return {f'targets/macrodetails/{family}-{profile.lower()}-young.target': 1/3 for family in FAMILIES}


def catalog(profile):
    """Use short, independent channels and scale the source deltas before export."""
    shapes = {}

    def add(group, name, amplitude, *paths):
        # The nasal base and lip corners share triangles. Reserve deformation
        # headroom for simultaneous expressions and appearance changes.
        if group in ('Nose', 'Mouth') or name in ('Smile', 'Frown', 'LipPurse'):
            amplitude *= .60
        shapes[name] = {'group': group, 'min': 0, 'max': 1, 'default': 0,
                        'inputs': {f'targets/{path}.target': amplitude for path in paths}}

    if __package__:
        from .sizing import BODY_KEYS
    else:
        from sizing import BODY_KEYS
    for name in BODY_KEYS:
        shapes[name] = {'group': 'Body', 'min': 0, 'max': 1, 'default': 0,
                        'inputs': {}, 'basis': 'sizing.py + chest.py / field-v3'}

    for name, factor, path in [
            ('ChinWidth', .52, 'chin/chin-width-incr'),
            ('ChinHeight', .37, 'chin/chin-height-incr'),
            ('ChinProjection', .40, 'chin/chin-prominent-incr'),
            ('ChinCleft', .50, 'chin/chin-cleft-incr'),
            ('TempleWidth', .4, 'forehead/forehead-temple-incr')]:
        add('Head', name, factor, path)
    for name, part in [('Cheekbones', 'bones'), ('CheekVolume', 'volume')]:
        add('Head', name, .36, *[f'cheek/{side}-cheek-{part}-incr' for side in 'lr'])
    for name, factor, path in [
            ('NoseWidth', .7, 'scale-horiz-incr'), ('NoseLength', .50, 'scale-vert-incr'),
            ('NoseProjection', .55, 'scale-depth-incr'), ('NostrilWidth', .55, 'nostrils-width-incr'),
            ('NoseBridge', .55, 'hump-incr'), ('NoseTipUp', .46, 'point-up')]:
        add('Nose', name, factor, f'nose/nose-{path}')
    for name, factor, path in [
            ('MouthWidth', .44, 'scale-horiz-incr'), ('UpperLip', .52, 'upperlip-volume-incr'),
            ('LowerLip', .45, 'lowerlip-volume-incr'), ('Philtrum', .5, 'philtrum-volume-incr')]:
        add('Mouth', name, factor, f'mouth/mouth-{path}')
    for name, factor, path in [('EarSize', .32, 'scale-incr'), ('EarLobe', .5, 'lobe-incr'),
                               ('EarAngle', .38, 'rot-forward')]:
        add('Ears', name, factor, *[f'ears/{side}-ear-{path}' for side in 'lr'])
    for name, factor, paths in [
            ('Smile', .54, ['mouth-corner-puller']),
            ('Frown', .46, ['mouth-depression-retraction']),
            ('LipPurse', .36, ['mouth-pursing']),
            ('BrowRaise', .68, ['eyebrows-left-up', 'eyebrows-right-up']),
            ('Squint', .43, ['eye-left-slit', 'eye-right-slit'])]:
        add('Expression', name, factor / len(FAMILIES),
            *[f'expression/units/{family}/{path}' for family in FAMILIES for path in paths])
    return shapes


def dependencies():
    deps = set(COMPONENTS)
    for profile in PROFILES:
        deps.update(neutral(profile))
        for spec in catalog(profile).values():
            deps.update(spec['inputs'])
    return sorted(deps)


def read_target(data, inputs, count):
    delta = np.zeros((count, 3), dtype=np.float32)
    for relative, gain in inputs.items():
        path = Path(data) / relative
        with path.open('r', encoding='utf-8') as fp:
            if 'CC0' not in fp.read(800):
                raise ValueError(f'No CC0 statement: {path}')
        rows = np.loadtxt(path, dtype=np.float32)
        delta[rows[:, 0].astype(int)] += rows[:, 1:] * gain
    return delta


if __name__ == '__main__':
    print(*dependencies(), sep='\n')
