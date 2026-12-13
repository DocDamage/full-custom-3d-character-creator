"""Check the textured StudioExport fixtures in Blender background mode."""
from pathlib import Path
import sys
import bpy
from mathutils import Vector

target, directory = sys.argv[sys.argv.index('--')+1:]
assert target in ('unity', 'unreal')
paths = sorted(Path(directory).glob('*.fbx'))
assert len(paths) == (1 if target == 'unity' else 3)
assert sum(p.stem.startswith('SK_') for p in paths) == 1
for path in paths:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    assert 'FINISHED' in bpy.ops.import_scene.fbx(filepath=str(path.resolve()))
    scene = bpy.context.scene
    meshes = [m for m in scene.objects if m.type == 'MESH']
    rig, = [m for m in scene.objects if m.type == 'ARMATURE']
    actions = list(bpy.data.actions)
    assert len(rig.data.bones) == 187
    for name in ['head', 'wrist_R', 'wrist_L', 'CL_Wing_L_03', 'CL_Tail_00_00']:
        assert name in rig.data.bones
    if path.stem.startswith('SK_'):
        mesh, = meshes
        assert mesh.find_armature() == rig
        assert len(mesh.data.polygons) > 15000 and len(mesh.data.color_attributes)
        for name, size in [('Skin',2048),('SkinCovered',2048),('Eyes',1024),('Tongue',1024),('Teeth',2048)]:
            mat = mesh.data.materials.get(name)
            assert mat and mat.node_tree, (path, name)
            maps = [n.image for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image]
            assert any(tuple(tex.size) == (size, size) for tex in maps), (path, name, maps)
        heights = [(mesh.matrix_world @ Vector(p)).z for p in mesh.bound_box]
        assert 1.3 < max(heights)-min(heights) < 2.5
        assert len(actions) == (2 if target == 'unity' else 0)
    else:
        assert not meshes and len(actions) == 1
    rig.animation_data_create()
    for action in actions:
        rig.animation_data.action = action
        start, end = map(round, action.frame_range)
        assert end-start > 10
        # The two contacts move together. Verify their wrist transforms
        # keep the same relative orientation through the converted animation.
        samples, world = [], []
        for t in range(start, end, 3):
            scene.frame_set(t)
            a, b = (rig.pose.bones['wrist_'+side].matrix for side in 'RL')
            samples.append((a.inverted() @ b).to_quaternion())
            world.append((rig.matrix_world @ a).translation.copy())
        drift = max(1-abs(q.dot(samples[0])) for q in samples)
        assert drift < .0001, (path, drift)
        assert max((p-world[0]).length for p in world) > .0001, (path, 'static clip')
    print('PASS', target, path.name, len(rig.data.bones), 'bones', len(actions), 'clips')
