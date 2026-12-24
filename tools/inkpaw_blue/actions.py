"""The desktop and Blender read the same gesture curves, at 30 fps.

Joint angles use the resting Blender frame, in degrees. Let the ear fins
detect the sound before the head moves. The raised hand opens palm first
and the long tail carries a slow impulse from the seat out to the lobes.
"""
from inkpaw_actions import install_actions


LISTEN = (
    ('Ear.L', (0, -12, 8), [(1, 0), (5, 1), (12, .70), (27, .82), (44, 0)]),
    ('Ear.R', (0, 6, -7), [(1, 0), (6, -.2), (12, .97), (24, .66), (37, .80), (47, 0)]),
    ('Head', (0, -8, 10), [(1, 0), (5, .02), (19, 1), (23, .94), (30, .97), (49, 0)]),
    ('Crest.L', (4, -8, 0), [(1, 0), (9, .95), (17, .54), (33, .72), (45, 0)]),
    ('Crest.R', (2, 4, 0), [(1, 0), (13, 1), (19, .72), (36, .86), (49, 0)]),
)

LIFT = (
    ('Clavicle.L', (-6, 0, -4), [(1, 0), (5, -.09), (18, 1), (41, .81), (59, 0)]),
    ('ForeUpper.L', (-28, 0, 0), [(1, 0), (6, 0), (21, 1), (38, .93), (54, 0)]),
    ('ForeLower.L', (-54, -10, 0), [(1, 0), (7, 0), (23, 1), (37, .96), (53, 0)]),
    ('Hand.L', (-17, 0, 12), [(1, 0), (8, .20), (20, .93), (25, 1), (33, .63), (37, .87), (51, 0)]),
    ('Head', (4, 2, 7), [(1, 0), (9, .48), (27, 1), (39, .84), (61, 0)]),
)

LOOK = (
    ('Ear.L', (0, 8, 7), [(1, 0), (9, .88), (21, .47), (40, 1), (64, 0)]),
    ('Ear.R', (0, -6, -7), [(1, 0), (11, .80), (28, .76), (45, .96), (68, 0)]),
    ('Head', (-12, -3, -4), [(1, 0), (8, -.09), (27, 1), (35, .93), (42, 1), (70, 0)]),
    ('Crest', (-13, 2, 1), [(1, 0), (11, -.05), (29, .95), (44, 1), (70, 0)]),
)

TAIL = tuple(
    (f'Tail.{i+1:02d}', (pitch, bend, 1),
     [(1, 0), (5+i, -.16), (16+2*i, 1), (33+2*i, -.56), (52+i, .08), (61, 0)])
    for i, (pitch, bend) in enumerate([
        (0, -2), (0, -3), (0, -4), (-1, -5), (-2, -5), (-4, -6), (-5, -7)
    ])
) + (
    ('Fluke', (-9, 12, -8), [(1, 0), (13, -.19), (32, 1), (48, -.52), (61, 0)]),
    ('Fluke.L', (-16, 3, -12), [(1, 0), (18, -.14), (30, .83), (52, -.55), (61, 0)]),
    ('Fluke.R', (-12, -4, 12), [(1, 0), (15, -.09), (34, 1), (51, -.46), (61, 0)]),
)


def install(rig):
    install_actions(rig, actions=(
        ('inkpawListen', 'Blue • listen with fins', 19, LISTEN),
        ('inkpawLift', 'Blue • wave', 25, LIFT),
        ('inkpawLook', 'Blue • watch the surface', 27, LOOK),
        ('inkpawTail', 'Blue • fluke ripple', 28, TAIL),
    ))
