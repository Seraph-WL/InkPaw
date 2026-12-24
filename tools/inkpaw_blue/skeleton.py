"""Rest coordinates shared by the master and its skinned design curves."""
import bpy
from mathutils import Matrix
from .geometry import V, SIDES, point

HIP = (0, 112, 0)
WAIST = (0, 232, 0)
CHEST = (0, 310, 12)
NECK = (0, 361, 18)
HEAD = (0, 404, 23)
CREST = (0, 650, 4)
MOUTH = (0, 401, 115)
EYES = (0, 444, 124)
TAIL = [
    (99, 125, -62), (156, 108, -126), (204, 91, -165), (257, 95, -192),
    (308, 121, -213), (342, 161, -226), (357, 202, -234), (356, 241, -231)
]


def arm(s):
    return (V((s*104, 324, 17)), V((s*155, 172, 28)), V((s*187, 107, 189)))


def leg(s):
    return V((s*51, 108, 11)), V((s*121, 78, 121)), V((-s*59, 36, 153-s*10))


def digits(s):
    for name, x, y, z, dx, dz in (
        ('Thumb', -18, -4, 13, -23, 33), ('Index', -13, -6, 37, -6, 40),
        ('Middle', 0, -7, 40, 1, 41), ('Ring', 13, -8, 38, 5, 36),
        ('Little', 24, -9, 34, 9, 28),
    ):
        root = arm(s)[-1] + V((s*x*1.10, y, z))
        end = root + V((s*dx*1.14, -15 if name != 'Thumb' else -14, dz))
        yield name, root, end


def make_rig(collection):
    bones = bpy.data.armatures.new('Blue • seats and reach')
    rig = bpy.data.objects.new('BlueRig', bones)
    collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')

    def bone(name, start, end, parent=None):
        b = bones.edit_bones.new(name)
        b.head, b.tail = point(start), point(end)
        if parent:
            b.parent = bones.edit_bones[parent]
        return name

    bone('Root', (0, 0, 0), HIP)
    bone('Pelvis', HIP, WAIST, 'Root')
    bone('Spine', WAIST, CHEST, 'Pelvis')
    bone('Chest', CHEST, NECK, 'Spine')
    bone('Neck', NECK, HEAD, 'Chest')
    bone('Head', HEAD, (0, 598, 9), 'Neck')
    bone('Crest', CREST, (0, 709, 4), 'Head')
    bone('Hair', (0, 454, -107), (0, 206, -128), 'Head')
    last = 'Pelvis'
    for i, (a, b) in enumerate(zip(TAIL, TAIL[1:])):
        last = bone(f'Tail.{i+1:02}', a, b, last)
    tip_x, tip_y, tip_z = TAIL[-1]
    bone('Fluke', TAIL[-1], (tip_x, tip_y+64, tip_z), last)
    for s, side in SIDES:
        suffix = '.'+side
        bone('Ear'+suffix, (134*s, 452, 33), (220*s, 446, 28), 'Head')
        bone('Hair'+suffix, (132*s, 430, -56), (171*s, 226, -53), 'Head')
        bone('Strand'+suffix, (121*s, 550, 11), (194*s, 465, 29), 'Head')
        bone('Lock'+suffix, (126*s, 422, 32), (79*s, 322, 76), 'Head')
        bone('Crest'+suffix, (s*12, 684, 4), (s*95, 738, 4), 'Crest')
        bone('Fluke'+suffix, (tip_x+s*11, tip_y+35, tip_z), (tip_x+s*95, tip_y+86, tip_z), 'Fluke')
        shoulder, elbow, wrist = arm(s)
        bone('Clavicle'+suffix, (s*31, 337, 16), shoulder, 'Chest')
        bone('ForeUpper'+suffix, shoulder, elbow, 'Clavicle'+suffix)
        bone('ElbowFold'+suffix, elbow, wrist, 'ForeUpper'+suffix)
        bone('ForeLower'+suffix, elbow, wrist, 'ForeUpper'+suffix)
        bone('Hand'+suffix, wrist, wrist+V((0, -7, 40)), 'ForeLower'+suffix)
        for name, root, end in digits(s):
            bone(name+suffix, root, end, 'Hand'+suffix)
        hip, knee, ankle = leg(s)
        bone('Thigh'+suffix, hip, knee, 'Pelvis')
        bone('Shin'+suffix, knee, ankle, 'Thigh'+suffix)
        bone('Foot'+suffix, ankle, ankle+V((-84*s, -6, 16)), 'Shin'+suffix)

    bpy.ops.object.mode_set(mode='OBJECT')
    rig['species'] = 'whalegirl'
    rig.show_in_front = True
    bones.display_type = 'STICK'
    for _, side in SIDES:
        fold = rig.pose.bones['ElbowFold.'+side].constraints.new('COPY_ROTATION')
        fold.target, fold.subtarget = rig, 'ForeLower.'+side
        fold.owner_space = fold.target_space = 'LOCAL'
        fold.influence = .50
    bpy.context.view_layer.update()
    return rig


def markers(collection, rig):
    def mount(name, p, parent):
        ob = bpy.data.objects.new(name, None)
        collection.objects.link(ob)
        ob.empty_display_type = 'PLAIN_AXES'
        ob.empty_display_size = .027
        ob.parent, ob.parent_type, ob.parent_bone = rig, 'BONE', parent
        bpy.context.view_layer.update()
        ob.matrix_world = Matrix.Translation(point(p))
        return ob
    for s, side in SIDES:
        finger = next(d for d in digits(s) if d[0] == 'Index')
        yield mount('ToeContact.'+side, finger[2]+V((0,-6,0)), 'Index.'+side)
        yield mount('Heel.'+side, leg(s)[2]+V((-54*s,-36,8)), 'Foot.'+side)
    for name, p, parent in [
        ('Mount.Crown', (0, 649, 19), 'Head'), ('Mount.Collar', (0, 338, 16), 'Chest'),
        ('Mount.Bib', (0, 296, 104), 'Chest'), ('Mark.Eyes', EYES, 'Head'),
        ('Mark.Mouth', MOUTH, 'Head'), ('TailContact', V(TAIL[-1])+V((0, 43, 16)), 'Fluke'),
    ]:
        yield mount(name, p, parent)
