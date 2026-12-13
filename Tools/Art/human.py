"""Independent hm08 data reader and mesh assembly for Blender. No MakeHuman program dependency."""
from pathlib import Path
import json
from collections import defaultdict

import bpy
from mathutils import Vector
import numpy as np

from sizing import body_fields
from surface import stabilize
from shapes import BODY_SIZE, neutral, catalog, read_target


def coordinates(v):
    # MakeHuman: decimetres, Y up, front +Z. Blender: centimetres, Z up, front -Y.
    return np.ascontiguousarray(v[:, [0, 2, 1]] * [10., -10., 10.], dtype=np.float32)


def read_obj(path, group=None):
    vertices, uvs, faces, corner_uvs = [], [], [], []
    active = group is None
    with path.open(encoding='utf-8') as f:
        for line in f:
            if line.startswith('v '):
                vertices.append([float(k) for k in line.split()[1:4]])
            elif line.startswith('vt '):
                uvs.append([float(k) for k in line.split()[1:3]])
            elif line.startswith('g ') and group:
                active = line.strip()[2:] == group
            elif line.startswith('f ') and active:
                indices = [corner.split('/') for corner in line.split()[1:]]
                faces.append(tuple(int(p[0]) - 1 for p in indices))
                corner_uvs.extend(int(p[1]) - 1 for p in indices)
    return np.array(vertices, dtype=np.float32), faces, np.array(uvs, dtype=np.float32)[corner_uvs]


def make_mesh(name, points, faces, uv):
    data = bpy.data.meshes.new(name)
    data.from_pydata(points.tolist(), [], faces)
    data.update()
    # Validate before assigning morphs. Any change would invalidate point correspondences.
    if data.validate(clean_customdata=False) or len(data.vertices) != len(points):
        raise ValueError(f'Input mesh requires repair: {name}')
    data.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.ravel())
    data.polygons.foreach_set('use_smooth', np.ones(len(faces), dtype=bool))
    mesh = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(mesh)
    return mesh


def material(obj, name, path, roughness, color, alpha=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (*color, 1.)
    mat.roughness = roughness
    tree = mat.node_tree
    shader = tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Specular IOR Level'].default_value = .30
    tx = tree.nodes.new('ShaderNodeTexImage')
    tx.location = (-490, 310)
    tx.image = bpy.data.images.load(str(path), check_existing=True)
    tree.links.new(tx.outputs['Color'], shader.inputs['Base Color'])
    if alpha:
        tree.links.new(tx.outputs['Alpha'], shader.inputs['Alpha'])
    obj.data.materials.append(mat)


def clean(name):
    return name.replace('.', '_').replace('-', '_')


def skeleton(core, points):
    spec = json.loads((core / 'rigs/default.mhskel').read_text())
    if spec['license'] != 'CC0':
        raise ValueError('Unverified rig license')
    joints = {name: Vector(points[ids].mean(0)) for name, ids in spec['joints'].items()}
    data = bpy.data.armatures.new('CharacterRig')
    rig = bpy.data.objects.new('Armature', data)
    data.display_type = 'STICK'
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name, b in spec['bones'].items():
        bone = data.edit_bones.new(clean(name))
        bone.head, bone.tail = joints[b['head']], joints[b['tail']]
        if bone.length < .0001:
            raise ValueError(f'Zero length joint: {name}')
        # Use the plane normal as the local X reference. This rig uses its own
        # roll convention. Foreign animation clips require explicit retargeting.
        a, b, c = [joints[j] for j in spec['planes'][b['rotation_plane']]]
        normal = (b - a).cross(c - a)
        z = normal.cross(bone.tail - bone.head)
        if z.length > .00001:
            bone.align_roll(z)
    for name, desc in spec['bones'].items():
        if desc['parent']:
            data.edit_bones[clean(name)].parent = data.edit_bones[clean(desc['parent'])]
    bpy.ops.object.mode_set(mode='OBJECT')
    assert len(rig.data.bones) == len(spec['bones'])
    return rig


def weights(core, count):
    spec = json.loads((core / 'rigs/default_weights.mhw').read_text())
    if spec['license'] != 'CC0':
        raise ValueError('Unverified weight license')
    influence = [dict() for _ in range(count)]
    for name, values in spec['weights'].items():
        for index, amount in values:
            influence[index][clean(name)] = amount
    return influence


def bind(obj, rig, influence):
    groups = {bone.name: obj.vertex_groups.new(name=bone.name) for bone in rig.data.bones}
    assert len(influence) == len(obj.data.vertices)
    for i, vertex in enumerate(influence):
        strongest = sorted(vertex.items(), key=lambda it: -it[1])[:8]
        total = sum(w for _, w in strongest if w > 0.)
        if total <= 0:
            raise ValueError(f'Unweighted vertex {i} in {obj.name}')
        for name, weight in strongest:
            if weight > 0.:
                groups[name].add([i], weight / total, 'REPLACE')
    obj.parent = rig
    obj.modifiers.new('Deform', 'ARMATURE').object = rig


def morphs(obj, points, offsets):
    obj.data.calc_loop_triangles()
    triangles = np.asarray([tuple(t.vertices) for t in obj.data.loop_triangles])
    for name, changes in offsets.items():
        if np.max(np.abs(changes)) <= .0001:
            continue
        if obj.data.shape_keys is None:
            obj.shape_key_add(name='Basis', from_mix=False)
        try:
            changes = stabilize(points, triangles, changes)
        except ValueError as e:
            raise ValueError(f'{obj.name} {name}: {e}') from e
        key = obj.shape_key_add(name=name, from_mix=False)
        key.data.foreach_set('co', np.ascontiguousarray(points + changes, dtype=np.float32).ravel())


def read_proxy(path, source):
    """Resolve a garment-format binding against a neutral hm08 source in native coordinates."""
    scale = np.ones(3, dtype=np.float32)
    rows = []
    mapping = False
    for line in path.read_text(encoding='utf-8').splitlines():
        fields = line.split()
        if not fields or fields[0].startswith('#'):
            continue
        if fields[0] in ('x_scale', 'y_scale', 'z_scale'):
            axis = 'xyz'.index(fields[0][0])
            a, b = int(fields[1]), int(fields[2])
            scale[axis] = abs(source[a, axis] - source[b, axis]) / float(fields[3])
        elif fields[0] == 'verts':
            mapping = True
        elif mapping:
            if not fields[0].isdecimal():
                break
            if len(fields) == 1:
                fields += ['0', '0', '1', '0', '0', '0', '0', '0']
            assert len(fields) == 9
            rows.append(fields)
    rows = np.asarray(rows, dtype=np.float32)
    indices, factors = rows[:, :3].astype(int), rows[:, 3:6]
    factors /= factors.sum(axis=1, keepdims=True)
    return indices, factors, scale * rows[:, 6:9]


def detail(name, stem, texture, rough, color, rig, raw, influence, offsets, profile):
    authored, faces, uv = read_obj(stem.with_suffix('.obj'))
    indices, factors, extra = read_proxy(stem.with_suffix('.mhclo'), raw)
    assert len(authored) == len(indices)
    if name == 'Eyes':
        # The CC0 high-resolution asset has a second, totally transparent
        # corneal shell. Opaque importers turn it black. Keep the inner,
        # textured globe and let specular response model the highlight.
        assert len(faces) == 1020 and all(len(f) == 4 for f in faces)
        keep = np.arange(1020) % 510 >= 245
        used, renumbered = np.unique(np.asarray(faces)[keep], return_inverse=True)
        faces = renumbered.reshape((-1, 4)).tolist()
        uv = uv.reshape((-1, 4, 2))[keep].reshape((-1, 2))
        indices, factors, extra = indices[used], factors[used], extra[used]

    def transfer(source):
        return np.sum(source[indices] * factors[:, :, None], axis=1)

    points = coordinates(transfer(raw) + extra)
    # Lift sparse brow cards 0.3 mm off the face to avoid coplanar fragments.
    if name == 'Brows':
        points[:, 1] -= .03
    obj = make_mesh(name, points, faces, uv)
    material(obj, name, texture, rough, color, alpha=name in ('Brows', 'Lashes'))
    groups = []
    for p, ids, coef in zip(points, indices, factors):
        if name == 'Eyes':
            groups.append({'eye_L' if p[0] > 0 else 'eye_R': 1.})
        elif name == 'Teeth':
            groups.append({'jaw' if ids[coef.argmax()] < 15060 else 'head': 1.})
        else:
            vertex = defaultdict(float)
            for idx, factor in zip(ids, coef):
                for bone, amount in influence[idx].items():
                    vertex[bone] += factor * amount
            groups.append(vertex)
    bind(obj, rig, groups)
    detail_offsets = {n: transfer(d) for n, d in offsets.items()}
    # Evaluate the exact same face field on independent feature meshes.
    # Proxy interpolation alone misses the depth of the eyeballs and teeth.
    head = coordinates(raw[:BODY_SIZE])[:,2].max()
    detail_offsets.update(body_fields(points, head, profile))
    morphs(obj, points, detail_offsets)
    return obj


def create(profile, core, system):
    """Build the source objects in an empty scene. No renders or exports here."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    units = bpy.context.scene.unit_settings
    units.system = 'METRIC'
    units.scale_length = .01
    units.length_unit = 'CENTIMETERS'
    path = core / '3dobjs/base.obj'
    vertices, faces, uv = read_obj(path, 'body')
    assert set(i for face in faces for i in face) == set(range(BODY_SIZE))
    vertices += read_target(core, neutral(profile), len(vertices))
    vertices[:, 1] -= vertices[:BODY_SIZE, 1].min()
    points = coordinates(vertices)
    if profile == 'Female':
        from chest import neckline_contour
        neckline_contour(points, points[:BODY_SIZE,2].max())
    influence = weights(core, len(vertices))
    body = make_mesh('Body', points[:BODY_SIZE], faces, uv)
    body.data.calc_loop_triangles()
    triangles = np.asarray([tuple(t.vertices) for t in body.data.loop_triangles])
    delta = body_fields(points, points[:BODY_SIZE,2].max(), profile, triangles)
    delta.update({name: coordinates(read_target(core, entry['inputs'], len(vertices)))
                  for name, entry in catalog(profile).items() if entry['group'] != 'Body'})
    rig = skeleton(core, points)
    sex = profile.lower()
    skin = system / f'skins/young_caucasian_{sex}/young_lightskinned_{sex}_diffuse.png'
    material(body, 'Skin', skin, .54, (.5, .26, .16))
    bind(body, rig, influence[:BODY_SIZE])
    morphs(body, points[:BODY_SIZE], {name: d[:BODY_SIZE] for name, d in delta.items()})
    assert len(body.data.shape_keys.key_blocks) == len(catalog(profile)) + 1
    parts = [body]
    recipes = [
        ('Eyes', core / 'eyes/high-poly/high-poly', core / 'eyes/materials/brown_eye.png',
         .26, (.34, .17, .07)),
        ('Brows', system / 'eyebrows/eyebrow001/eyebrow001', 'eyebrow001.png', .8, (.08, .042, .028)),
        ('Lashes', system / 'eyelashes/eyelashes01/eyelashes01', 'eyelashes01.png', .76, (.05, .03, .02)),
        ('Teeth', system / 'teeth/teeth_base/teeth_base', 'teeth.png', .37, (.91, .84, .73)),
        ('Tongue', system / 'tongue/tongue01/tongue01', 'tongue01_diffuse.png', .34, (.45, .09, .06))]
    for name, stem, texture, rough, color in recipes:
        parts.append(detail(name, stem, stem.parent / texture, rough, color, rig, vertices, influence, delta, profile))
    bpy.context.view_layer.update()
    return rig, parts, points, path
