"""Inspect the actual feline head and lip surfaces during a normal opening and a yawn.

Run with bpy Python. With no arguments the master and all 16 cats run.
"""

from pathlib import Path
import sys

import bpy
from mathutils.bvhtree import BVHTree
import numpy as np


ART = Path(__file__).resolve().parents[2]/'assets/blender'


def surface(name):
    mesh = bpy.data.objects[name].data
    mesh.calc_loop_triangles()
    keys = mesh.shape_keys.key_blocks
    assert keys[0].name == 'Basis' and keys[0].value == 1
    assert all(k.value == 0 for k in keys[1:]), f'{name} is posed in the source file'
    poses = {k.name: np.asarray([v.co[:] for v in k.data]) for k in keys}
    base = poses.pop('Basis')
    jaw = poses['Open']-base
    wide = poses['Yawn']-base
    curve = poses.get('LipArc', base)-base
    faces = np.array([f.vertices[:] for f in mesh.loop_triangles])
    return faces, lambda u, w=0: base+jaw*u+wide*w+curve*4*w*(1-w)


def check_whiskers():
    for side in ('R', 'L'):
        obj = bpy.data.objects[f'Whiskers.{side}']
        neutral, alert = (np.array([v.co[:] for v in obj.data.shape_keys.key_blocks[k].data])
                          .reshape(-1, 19, 3) for k in ('Basis', 'Focus'))
        assert np.array_equal(neutral[:, :3], alert[:, :3]), 'loose whisker roots'
        pivot = neutral[:, :3].mean(axis=1, keepdims=True)
        radii = lambda p: np.linalg.norm(p[:, 3:] - pivot, axis=2)
        assert np.max(abs(radii(neutral)-radii(alert))) < 1e-6, 'whiskers stretched'
        assert np.all(alert[:, -1, 1] < neutral[:, -1, 1]-.024), 'tip did not turn forward'


def inspect(source):
    bpy.ops.wm.open_mainfile(filepath=str(source))
    check_whiskers()
    skull, head = surface('Head')
    faces, lips = surface('Mouth')
    # Exclude the portrait nose and philtrum or the cream border of the
    # master's lip. Include both edges of the oral lining in each sample.
    assert len(lips(0)) in (85, 124)
    master = len(lips(0)) == 85
    step = 5
    columns = 17 if master else 13
    start = len(lips(0))-columns*step
    column = start+(columns//2)*step
    inner = faces[(faces.min(1) >= start) &
                  np.isin((faces.min(1)-start) % step, [1, 2])]
    assert len(inner) == 4*(columns-1)
    weights = np.array([[a, b, 5-a-b] for a in range(6) for b in range(6-a)])/5
    adjacent = [set(f) for f in skull]
    def opening(wide):
        pose = lips(1, wide)
        return pose[column+1, 2]-pose[column+step-2, 2]

    assert lips(0)[column+1, 2]-lips(0)[column+step-2, 2] < .005
    assert opening(1) > max(.14, opening(0)), (source.name, opening(0), opening(1))
    # Inspect the actual profile. A large vertical gape can still look
    # closed from the side if the lining bridges straight over the chin.
    lip = lips(1, 1)[column:column+step]
    recess = lip[2, 1]-.5*(lip[1, 1]+lip[3, 1])
    assert recess > .055, (source.name, 'flat gape', recess)
    assert lip[3, 1] > lip[1, 1]+.06, (source.name, 'chin ahead of muzzle')
    # The Open pose is also used on its own for lapping and licking a paw.
    # The yawning corrective can mask a recessed lower lip on that pose.
    for mode in ('ordinary', 'yawn', 'interrupted'):
        clearance = np.inf
        for i in range(65):
            phase = i/64
            wide = phase*{'ordinary': 0., 'yawn': 1., 'interrupted': .5}[mode]
            tree = BVHTree.FromPolygons(head(phase, wide), skull, all_triangles=True)
            for a, b in tree.overlap(tree):
                if a < b and not adjacent[a].intersection(adjacent[b]):
                    raise AssertionError((source.name, 'folded chin', phase, a, b))
            if i % 4:
                continue
            points = np.einsum('ijk,nj->ink', lips(phase, wide)[inner], weights)
            for x, y, z in points.reshape(-1, 3):
                hit = tree.ray_cast((x, -2., z), (0., 1., 0.))[0]
                assert hit is not None and hit.y > y, (source.name, mode, 'lip/chin', phase, x, z)
                clearance = min(clearance, hit.y-y)
        print(f'{source.stem:<13} {mode:<9}  gape {opening(wide):.3f}  recess {recess:.3f}  closest lining {clearance:.5f}', flush=True)


if __name__ == '__main__':
    files = [ART/'inkpaw-full.blend', *sorted((ART/'breeds').glob('*.blend'))]
    assert len(files) == 17
    names = set(sys.argv[1:])
    unknown = names-{file.stem for file in files}
    assert not unknown, unknown
    for file in files:
        if not names or file.stem in names:
            inspect(file)
