"""Two original, looping rig exercises. All lengths in centimetres.

The walk is in place. It uses a two-segment leg solve and a defined contact
interval. It is a deformation test clip, not a retargeted locomotion asset.
"""
from math import sin, cos, tau
from mathutils import Vector, Quaternion, Matrix
import bpy


def rot(axis, angle):
    return Quaternion({'X': (1, 0, 0), 'Y': (0, 1, 0), 'Z': (0, 0, 1)}[axis], angle)


def place(rig, name, world_turn, frame, parent_turn=None):
    """Convert an armature-space rotation delta into pose basis coordinates."""
    bone = rig.pose.bones[name]
    bind = bone.bone.matrix_local.to_quaternion()
    local = parent_turn.inverted() @ world_turn if parent_turn else world_turn
    q = bind.inverted() @ local @ bind
    if q.dot(bone.rotation_quaternion) < 0:
        q.negate()
    bone.rotation_quaternion = q
    bone.keyframe_insert(data_path='rotation_quaternion', frame=frame, group=name)


def foot_path(t):
    """Phase 0 is heel strike. Return forward travel, lift, and toe pitch."""
    if t <= .60:
        forward = 15. - 30. * t / .60
        pitch = -.10 * max(0., 1. - t / .09) + .23 * max(0., (t - .46) / .14)
        return forward, 14. * max(0., sin(pitch)), pitch
    u = (t - .60) / .40
    smooth = (1. - cos(u * tau / 2)) / 2
    pitch = .23 - .33 * smooth + .28 * sin(tau * u) * (1 - u)
    lift = 14. * max(0., sin(pitch)) + 6. * sin(tau * u / 2) ** 2
    return -15. + 30. * smooth, lift, pitch


def leg(rig, side, sign, phase, offset, walking, frame, scale):
    thigh, shin, shoe = [stem + side for stem in ('upperleg01_', 'lowerleg01_', 'foot_')]
    hip, knee, ankle = [rig.data.bones[n].head_local.copy() for n in (thigh, shin, shoe)]
    forward, lift, pitch = foot_path(phase) if walking else (0, 0, 0)
    target = Vector(((11.3 if walking else 13.) * sign * scale,
                     ankle.y - forward * scale, ankle.z + lift * scale))
    d = target - (hip + offset)
    a, b = (knee - hip).length, (ankle - knee).length
    total = min(d.length, a + b - .00001)
    along = (total * total + a*a - b*b) / (2 * total)
    reach = d.normalized()
    forward_pole = Vector((.10 * sign, -1, 0))
    bend = (forward_pole - reach * forward_pole.dot(reach)).normalized()
    upper = along * reach + max(0., a*a - along*along)**.5 * bend
    lower = total * reach - upper
    q1 = (knee - hip).rotation_difference(upper)
    q2 = (ankle - knee).rotation_difference(lower)
    place(rig, thigh, q1, frame)
    place(rig, shin, q2, frame, q1)
    place(rig, shoe, rot('X', pitch), frame, q2)


def cycle(rig, profile, kind, scale):
    walking = kind == 'Walk'
    n = 30 if walking else 96
    name = f'A_{profile}_{kind}'
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    rig.animation_data_create().action = action
    for i in range(n + 1):
        frame = i + 1
        t = (i % n) / n
        phase = tau * t
        sway = sin(phase - .30)
        bob = (-1.95 - 1.75 * cos(2*phase - .35)) if walking else -.10 - .12*sin(phase)
        offset = Vector((1.18 * sway if walking else .50 * sway, 0., bob)) * scale
        root = rig.pose.bones['root']
        root.location = root.bone.matrix_local.to_quaternion().inverted() @ offset
        root.keyframe_insert(data_path='location', frame=frame, group='root')
        roll = -.019 * sway if walking else .008 * sway
        yaw = .066 * cos(phase) if walking else .015 * sin(phase)
        lean = .055 if walking else .009 * cos(phase)
        lumbar = rot('Y', roll) @ rot('Z', yaw * .35) @ rot('X', lean)
        chest = rot('Y', roll) @ rot('Z', yaw) @ rot('X', lean - .012 * sin(phase))
        head = rot('Z', -.014 * sin(phase)) @ rot('X', -.009 * cos(2*phase))
        place(rig, 'spine05', lumbar, frame)
        place(rig, 'spine02', chest, frame, lumbar)
        place(rig, 'neck01', head, frame, chest)
        for side, sign in [('L', 1), ('R', -1)]:
            leg(rig, side, sign, (t + (.5 if sign < 0 else 0)) % 1, offset, walking, frame, scale)
            upper, lower, wrist = [s + side for s in ('upperarm01_', 'lowerarm01_', 'wrist_')]
            a, b, c = [rig.data.bones[name].head_local for name in (upper, lower, wrist)]
            swing = sign * .235 * cos(phase - .16) if walking else .025 * sin(phase)
            arm = (b-a).rotation_difference(Vector((.54*sign, .06+swing, -1)))
            forearm = (c-b).rotation_difference(Vector((.11*sign, -.29+swing*1.3, -1)))
            place(rig, upper, arm, frame, chest)
            place(rig, lower, forearm, frame, arm)
    for curve in action.fcurves:
        for k in curve.keyframe_points:
            k.interpolation = 'LINEAR'
    return action, n


def author(rig, profile, height, output):
    scene = bpy.context.scene
    scene.render.fps, scene.frame_start = 30, 1
    rig.hide_set(False)
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    clips = {}
    for name in ('Idle', 'Walk'):
        action, length = cycle(rig, profile, name, height / 173.04)
        scene.frame_end = length + 1
        # Capture the same rest transforms as the mesh FBX. The temporary strip
        # has no influence at frame zero. Export only frames 1 through n+1.
        rig.animation_data.action = None
        for bone in rig.pose.bones:
            bone.matrix_basis = Matrix.Identity(4)
        track = rig.animation_data.nla_tracks.new()
        strip = track.strips.new(action.name, 1, action)
        strip.extrapolation = 'NOTHING'
        scene.frame_set(0)
        result = bpy.ops.export_scene.fbx(
            filepath=str(output / (action.name + '.fbx')), use_selection=True,
            object_types={'ARMATURE'}, add_leaf_bones=False,
            use_armature_deform_only=False, armature_nodetype='NULL',
            apply_unit_scale=True, apply_scale_options='FBX_SCALE_UNITS',
            axis_forward='-Z', axis_up='Y', bake_anim=True,
            bake_anim_use_nla_strips=False, bake_anim_use_all_actions=False,
            bake_anim_simplify_factor=0., bake_anim_step=1., use_metadata=False)
        assert 'FINISHED' in result
        clips[action.name] = {'frames': [1, length + 1], 'fps': 30, 'loop': True}
        rig.animation_data.nla_tracks.remove(track)
        for bone in rig.pose.bones:
            bone.matrix_basis = Matrix.Identity(4)
        bpy.context.view_layer.update()
    scene.frame_set(1)
    scene.frame_end = 97
    return clips
