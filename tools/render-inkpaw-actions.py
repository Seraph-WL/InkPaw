"""Render an action contact sheet or animated GIF from the saved rig with bpy and Pillow.

python tools/render-inkpaw-actions.py assets/blender/inkpaw-full.blend /tmp/actions.png
Use a .gif output path to render all four gestures at the authored frame rate.
"""

from pathlib import Path
import math
import sys
from tempfile import TemporaryDirectory

import bpy
from mathutils import Matrix, Vector
from PIL import Image, ImageDraw, ImageFont


def render_sheet(model, output):
    bpy.ops.wm.open_mainfile(filepath=str(model.resolve()))
    scene = bpy.context.scene
    rig, = (o for o in scene.objects if o.type == 'ARMATURE')
    camera = scene.camera
    front = camera.matrix_world.copy()
    center = Vector((.085, 0, 1.16))
    scene.render.resolution_x = 420
    scene.render.resolution_y = 480
    scene.render.resolution_percentage = 100
    scene.render.use_persistent_data = True
    scene.cycles.samples = 4
    scene.cycles.device = 'CPU'
    scene.cycles.use_denoising = False
    # Leave room around tail and extended toes.
    camera.data.ortho_scale *= 1.16
    panels = [("Listening glance", 0), ("Lift left forepaw", 46),
              ("Look overhead", 40), ("Tail sweep", 35)]
    animation = rig.animation_data_create()
    animated = output.suffix.lower() == ".gif"
    end = max(int(bpy.data.actions["InkPaw - " + label].frame_end) for label, _ in panels)
    frames = range(1, end + 1, 2) if animated else [None]
    sheets = [Image.new("RGB", (840, 1032), "#eeeae4") for _ in frames]
    font = ImageFont.load_default(size=20)
    with TemporaryDirectory() as tmp:
        for index, (label, yaw) in enumerate(panels):
            action = bpy.data.actions["InkPaw - " + label]
            animation.action = action
            camera.matrix_world = (Matrix.Translation(center) @
                                   Matrix.Rotation(math.radians(yaw), 4, 'Z') @
                                   Matrix.Translation(-center) @ front)
            # The tail extends behind the hindquarters in the oblique views.
            camera.location += camera.matrix_world.to_quaternion() @ Vector((.43 * math.sin(math.radians(yaw)), 0, 0))
            scene.render.filepath = str(Path(tmp) / "panel.png")
            x, y = (index % 2)*420, (index // 2)*516
            for frame, sheet in zip(frames, sheets):
                scene.frame_set(frame or action.pose_markers["Gesture apex"].frame)
                bpy.ops.render.render(write_still=True)
                with Image.open(scene.render.filepath) as rendered:
                    sheet.paste(rendered, (x, y), rendered.getchannel("A"))
                ImageDraw.Draw(sheet).text((x + 210, y + 493), label,
                                           fill="#302b2b", anchor="mm", font=font)
    if animated:
        interval = 2000 * scene.render.fps_base / scene.render.fps
        # GIF duration is quantized to centiseconds. Distribute rounding across frames.
        times = [10 * round(i * interval / 10) for i in range(len(sheets) + 1)]
        durations = [b-a for a, b in zip(times, times[1:])]
        sheets[0].save(output, save_all=True, append_images=sheets[1:], duration=durations, loop=0)
    else:
        sheets[0].save(output)



if __name__ == "__main__":
    render_sheet(Path(sys.argv[-2]), Path(sys.argv[-1]))
