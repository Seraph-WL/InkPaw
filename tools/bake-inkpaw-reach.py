"""Bake the editable Blender action and foreleg skins into the offline desktop asset.

Run from any directory with Blender: blender --background --python tools/bake-inkpaw-reach.py
The original front illustration stays live in the desktop scene for gaze and expression.
"""

import json
import math
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "companion/web"
SOURCE = ROOT / "assets/blender/inkpaw-reach.blend"


def front(p):
    return [p.x, p.z, -p.y]


def pack(values):
    return [round(float(value), 5) for value in values]


def export():
    scene = bpy.context.scene
    rig = bpy.data.objects["InkPaw"]
    data = {"legs": [], "poses": []}
    for i in range(2):
        ob = bpy.data.objects[f"Foreleg.{i}"]
        mesh = ob.data
        names = [f"{name}.{i}" for name in ("Upper", "Fore", "Foot")]
        bones = [rig.data.bones[name] for name in names]
        joints = [b.head_local for b in bones] + [bones[-1].tail_local]
        sides = ob["sides"]
        weights = []
        for vi in range(0, len(mesh.vertices), sides):
            v = mesh.vertices[vi]
            by_name = {ob.vertex_groups[g.group].name: g.weight for g in v.groups}
            weights.append(pack(by_name.get(name, 0) for name in names))
        uv = [None] * len(mesh.vertices)
        for loop in mesh.loops:
            x, y = mesh.uv_layers["Portrait"].data[loop.index].uv
            uv[loop.vertex_index] = pack([x, 1 - y])
        data["legs"].append(
            {
                "joints": [pack(front(j)) for j in joints],
                "rings": len(weights),
                "sides": sides,
                "vertices": [pack(front(v.co)) for v in mesh.vertices],
                "uv": uv,
                "weights": weights,
            }
        )
    for frame in range(1, 74):
        scene.frame_set(frame)

        def offset(name):
            b = rig.pose.bones[name]
            return front(b.head - b.bone.head_local)

        chest = rig.pose.bones["Ribs"]
        axis = front((chest.tail - chest.head).normalized())
        roll = math.atan2(-axis[0], axis[1])
        data["poses"].append(
            pack(
                [
                    offset("Pelvis")[0],
                    *offset("Ribs")[:2],
                    roll,
                    *offset("Grip.0")[:2],
                    *offset("Grip.1")[:2],
                ]
            )
        )
    scene.frame_set(1)
    (WEB / "pet-art/inkpaw-reach.js").write_text(
        "// Baked from assets/blender/inkpaw-reach.blend by tools/bake-inkpaw-reach.py.\nK.inkpawReachAsset="
        + json.dumps(data, separators=(",", ":"))
        + ";\n"
    )


bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
export()
