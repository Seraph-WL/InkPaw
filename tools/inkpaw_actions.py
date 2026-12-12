"""Seated motions for InkPaw's editable Blender armature.

In the Action Editor select an InkPaw action and play its marked frame range.
Angles below are relative FK rotations expressed in the resting armature axes.
"""

import math

import bpy
from mathutils import Euler, Quaternion


# Each beat gives a frame and a fraction of an individual bone's gesture.
# The stagger between ears/head and successive tail segments leads the motion.
LISTEN = (
    ("Ear.L", (3, -18, 17), [(1, 0), (5, 1), (25, .8), (38, 0)]),
    ("Ear.R", (-4, 13, -8), [(1, 0), (8, 1), (26, .6), (38, 0)]),
    ("Neck", (0, 0, 12), [(1, 0), (13, 1), (28, .88), (38, 0)]),
    ("Head", (-4, 8, 18), [(1, 0), (16, 1), (28, .95), (38, 0)]),
)

LIFT = (
    # The blade slides first. Flex the wrist on lift and unfold before
    # the paw bears weight again, leaving the opposite paw planted.
    ("Scapula.L", (-7, 0, -3), [(1, 0), (9, 1), (25, .8), (40, 0)]),
    ("ForeUpper.L", (-30, -8, 0), [(1, 0), (14, 1), (27, 1), (42, 0)]),
    ("ForeLower.L", (-58, -12, 0), [(1, 0), (17, 1), (27, 1), (41, 0)]),
    ("ForePaw.L", (68, 0, 0), [(1, 0), (11, .86), (19, 1), (27, .95), (38, 0)]),
    ("Head", (11, -10, 13), [(1, 0), (19, 1), (28, 1), (42, 0)]),
)

REACH = (
    ("Neck", (-13, 0, 0), [(1, 0), (16, 1), (30, 1), (48, 0)]),
    ("Head", (-18, 3, -8), [(1, 0), (19, 1), (24, .94), (31, .90), (48, 0)]),
    ("Ear.L", (8, -5, -8), [(1, 0), (17, .5), (29, 1), (48, 0)]),
    ("Ear.R", (7, 6, 9), [(1, 0), (17, .5), (29, 1), (48, 0)]),
)

TAIL = tuple(
    (f"Tail.{i+1:02d}", rotation,
     [(1, 0), (12+i*2, 1), (34+i*2, -.48), (49+i*2, .03*i), (60, 0)])
    for i, rotation in enumerate([
        (0, -9, 6), (0, -12, 10), (0, -12, 14), (0, -15, 15), (0, -17, 20)
    ])
)

# Desktop action ID, Blender display name, gesture apex and channels.
ACTIONS = (
    ("inkpawListen", "Listening glance", 16, LISTEN),
    ("inkpawLift", "Lift left forepaw", 20, LIFT),
    ("inkpawLook", "Look overhead", 23, REACH),
    ("inkpawTail", "Tail sweep", 20, TAIL),
)


def install_actions(rig):
    """Populate the newly built rig's Action Editor and leave the rest pose active."""
    animation = rig.animation_data_create()
    moving_joints = {joint for _, _, _, channels in ACTIONS for joint, _, _ in channels}
    library = {}
    fps = bpy.context.scene.render.fps / bpy.context.scene.render.fps_base
    for action_id, name, peak, channels in ACTIONS:
        tracks = {}
        action = bpy.data.actions.new("InkPaw - " + name)
        action.use_fake_user = True
        action.asset_mark()
        animation.action = action
        # Blender retains unkeyed transforms when someone changes Actions mid-gesture.
        # Cover the shared channels so selecting an action directly starts a clean pose.
        for joint in sorted(moving_joints - {joint for joint, _, _ in channels}):
            bone = rig.pose.bones[joint]
            bone.rotation_mode = 'QUATERNION'
            bone.rotation_quaternion = Quaternion()
            bone.keyframe_insert(data_path="rotation_quaternion", frame=1, group=joint)
        end = 1
        for joint, angles, beats in channels:
            bone = rig.pose.bones[joint]
            bone.rotation_mode = 'QUATERNION'
            orientation = bone.bone.matrix_local.to_quaternion()
            offset = Euler(tuple(math.radians(v) for v in angles)).to_quaternion()
            local = orientation.inverted() @ offset @ orientation
            axis, angle = local.to_axis_angle()
            # glTF preserves joint-local orientation; store the same curve on the rig.
            tracks[joint] = {"axis": list(axis), "angle": angle,
                             "beats": [float(x) for frame, amount in beats
                                       for x in ((frame-1)/fps, amount)]}
            for frame, amount in beats:
                bone.rotation_quaternion = Quaternion(axis, angle * amount)
                bone.keyframe_insert(data_path="rotation_quaternion", frame=frame, group=joint)
                end = max(end, frame)
        # Use smoothstep between each pair of quaternion keys in both players.
        bag = action.layers[0].strips[0].channelbag(animation.action_slot)
        for curve in bag.fcurves:
            points = curve.keyframe_points
            for i, key in enumerate(points):
                x, y = key.co
                key.interpolation = 'BEZIER'
                key.handle_left_type = key.handle_right_type = 'FREE'
                key.handle_left = ((2*x + points[max(0, i-1)].co.x)/3, y)
                key.handle_right = ((2*x + points[min(len(points)-1, i+1)].co.x)/3, y)
        library[action_id] = {"duration": (end-1)/fps, "tracks": tracks}
        action.pose_markers.new("Gesture apex").frame = peak
        action.use_frame_range = True
        action.frame_start, action.frame_end = 1, end
        animation.action = None
    rig["inkpawActions"] = library
    bpy.context.view_layer.update()
