"""Generate the indexed preview levels after pack.py. Python 3.9+, C++17.
Usage: python Tools/Preview/lod.py path/to/packed-glbs
Set CXX to the compiler executable if needed. Input is pack.py's GLB layout.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import gzip, json, os, struct, subprocess, sys

HERE = Path(__file__).resolve().parent


def source(path):
    blob = path.read_bytes()
    length = struct.unpack_from('<I', blob, 12)[0]
    meta = json.loads(blob[20:20 + length])
    data = memoryview(blob)[28 + length:]

    def raw(index, kind, width):
        a = meta['accessors'][index]
        view = meta['bufferViews'][a['bufferView']]
        if a['componentType'] != kind or 'sparse' in a or view.get('byteStride', width) != width:
            raise ValueError('Unexpected GLB stream format')
        start = view.get('byteOffset', 0) + a.get('byteOffset', 0)
        size = a['count'] * width
        if size > view['byteLength'] or start + size > len(data):
            raise ValueError('Truncated GLB stream')
        return data[start:start + size]

    return meta, raw


def digest(indices):
    result = 2166136261
    for i in indices.cast('H'):
        result = ((result ^ i) * 16777619) & 0xffffffff
    return result


def budgets(name, count):
    # Reuse the slot budgets for court plate and preserve the Samurai
    # braids, helmet ornament and banner silhouette over a longer distance.
    for family in ('Obsidian', 'Mirror'):
        if name.startswith(family):
            name = 'Dawn' + name[len(family):]
    ratios = {
        'SamuraiBackGear': (.54, .38, .24),
        'SamuraiHead': (.62, .44, .29),
        'SamuraiShoulders': (.65, .46, .32),
        'SamuraiChest': (.54, .38, .24),
        'SamuraiBelt': (.67, .46, .30),
        'SamuraiHands': (.49, .34, .22),
        'SamuraiLegs': (.52, .36, .24),
        'SamuraiFeet': (.60, .42, .31),
        'Body': (.39, .19, .10),
        'OutfitSport': (.64, .45, .31),
        'Base': (.50, .34, .22),
        'OutfitA': (.40, .23, .135),
        'OutfitB': (.30, .16, .085),
        'DawnBackGear': (.25, .13, .07),
        'DawnCape': (.22, .105, .05),
        'DawnHead': (.50, .33, .23),
        'DawnChest': (.38, .245, .16),
        'DawnBelt': (.36, .24, .21),
        'DawnShoulders': (.40, .26, .22),
        'DawnLegs': (.43, .30, .26),
        'DawnHands': (.44, .31, .22),
        'DawnFeet': (.60, .42, .37),
        'Eyes': (.55, .27, .13),
        'Teeth': (.145, .06, .025),
        'Hair': (.45, .22, .11),
    }.get(name, (.34, .14, .06))
    return [max(4, round(count * ratio)) for ratio in ratios]


def build(src, profile, temp, compiler):
    meta, raw = source(src / (profile + '.glb'))
    meshes = meta['meshes']
    inp = temp / 'input'
    out = temp / 'indices'
    packed = bytearray(struct.pack('<4sI', b'LOD1', len(meshes)))
    with inp.open('wb') as stream:
        stream.write(struct.pack('<I', len(meshes)))
        for mesh in meshes:
            parts = mesh['primitives']
            count = sum(meta['accessors'][p['indices']]['count'] // 3 for p in parts)
            stream.write(struct.pack('<4I', *budgets(mesh['name'], count), len(parts)))
            packed.extend(struct.pack('<I', len(parts)))
            for p in parts:
                a = p['attributes']
                v = meta['accessors'][a['POSITION']]['count']
                indices = raw(p['indices'], 5123, 2)
                if v > 65535 or max(indices.cast('H')) >= v or len(indices) % 6:
                    raise ValueError('Invalid primitive')
                stream.write(struct.pack('<II', v, len(indices) // 6))
                packed.extend(struct.pack('<III', v, len(indices) // 2, digest(indices)))
                for field, kind, width in (('POSITION', 5126, 12), ('NORMAL', 5126, 12),
                                            ('JOINTS_0', 5121, 4), ('WEIGHTS_0', 5126, 16)):
                    if meta['accessors'][a[field]]['count'] != v:
                        raise ValueError('GLB attribute length mismatch')
                    stream.write(raw(a[field], kind, width))
                stream.write(indices)
    subprocess.run([compiler, inp, out], check=True)
    blob = out.read_bytes()
    totals = {}
    offset = 0
    for mesh in meshes:
        parts = mesh['primitives']
        prev = [set(raw(p['indices'], 5123, 2).cast('H')) for p in parts]
        sizes = [sum(meta['accessors'][p['indices']]['count'] // 3 for p in parts)]
        for level in (1, 2, 3):
            lengths = struct.unpack_from(f'<{len(parts)}I', blob, offset)
            offset += len(parts) * 4
            sizes.append(sum(lengths) // 3)
            for i, n in enumerate(lengths):
                ids = struct.unpack_from(f'<{n}H', blob, offset)
                offset += 2 * n
                if not n or n % 3 or not set(ids) <= prev[i]:
                    raise ValueError('Missing section or invalid index chain')
                if any(x == y or y == z or x == z for x, y, z in zip(ids[::3], ids[1::3], ids[2::3])):
                    raise ValueError('Degenerate triangle')
                prev[i] = set(ids)
        totals[mesh['name']] = sizes
    if offset != len(blob):
        raise ValueError('Unexpected trailing indices')
    packed.extend(blob)
    output = src / (profile + '.lod.gz')
    output.write_bytes(gzip.compress(packed, compresslevel=7, mtime=0))
    print(profile, 'bytes', output.stat().st_size, json.dumps(totals, indent=1))


def main(src):
    if sys.byteorder != 'little':
        raise ValueError('A little-endian host is required')
    with TemporaryDirectory() as d:
        temp = Path(d)
        binary = temp / ('reduce.exe' if os.name == 'nt' else 'reduce')
        cxx = os.environ.get('CXX', 'cl' if os.name == 'nt' else 'c++')
        opts = (['/std:c++17', '/EHsc', '/O2', '/Fe:' + str(binary)]
                if Path(cxx).stem.lower() == 'cl' else ['-std=c++17', '-O3', '-o', str(binary)])
        subprocess.run([cxx, *opts, HERE / 'lod.cpp'], cwd=temp, check=True)
        for profile in ('Female', 'Male'):
            build(src, profile, temp, binary)


if __name__ == '__main__':
    main(Path(sys.argv[1]).resolve())
