"""Build the illustrated English cocker spaniel, editable Blender file and GLB.

Run with Blender 5.2 in background or Python with bpy, NumPy and Pillow.
The shared welded torso supplies the IK shoulder seams and weights. Everything
below the wrists, the head, the ears, the tail and all paint are built here.
"""
import os
from pathlib import Path
from runpy import run_path
import sys
from tempfile import TemporaryDirectory

import bpy
import numpy as np
from mathutils import Matrix

TOOLS = Path(__file__).resolve().parent
ROOT = TOOLS.parent
ART = ROOT/'companion/web/pet-art'
SOURCES = ROOT/'assets/blender'
sys.path.insert(0,str(TOOLS))

import inkpaw_actions as motions
import inkpaw_coat as coats
from inkpaw_spaniel import body, ears, face
from inkpaw_spaniel.surface import Atlas, Surface, blender, rgb


def paint_material(name, color=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()
    output = tree.nodes.new("ShaderNodeOutputMaterial")
    if color:
        pigment = tree.nodes.new("ShaderNodeRGB")
        c = rgb(color)/255
        pigment.outputs[0].default_value = (*np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4),1)
    else:
        pigment = tree.nodes.new("ShaderNodeTexImage")
    pigment.location = (-360,0)
    tree.links.new(pigment.outputs[0],output.inputs['Surface'])
    return mat,pigment


def guide(name, path, collection):
    item = bpy.data.objects.new(name,None)
    collection.objects.link(item)
    item.empty_display_type = 'IMAGE'
    item.empty_image_side = 'FRONT'
    item.empty_image_depth = 'BACK'
    item.show_empty_image_perspective = False
    item.show_empty_image_only_axis_aligned = True
    item.hide_select = True
    item.data = bpy.data.images.load(str(path))
    item.data.pack()
    item.empty_display_size = 768/face.SX
    item.rotation_euler.x = np.pi/2
    item.location = (0,0,face.height(384))
    item.scale.y = face.SX/face.SY
    return item


def articulation(rig):
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for side,sign in [('R',-1),('L',1)]:
        ear = rig.data.edit_bones['Ear.'+side]
        ear.head = blender([sign*.407,face.height(196),.241])
        ear.tail = blender([sign*.496,face.height(351),.278])
        for joint,x,row,z in [('EarFold.',.552,504,.240),('EarTip.',.698,901,.26)]:
            next_joint = rig.data.edit_bones.new(joint+side)
            next_joint.parent = ear
            next_joint.head = ear.tail
            next_joint.tail = blender([sign*x,face.height(row),z])
            next_joint.use_connect = True
            ear = next_joint
    joints = body.tail_bones(rig)
    bpy.ops.object.mode_set(mode='OBJECT')
    rig.data.name = 'Spaniel • skeleton'
    # The torso comes with the cat's seated shoulder offset and neck lift.
    # The dog already carries its own stance in the sculpted coat.
    if 'portraitStance' in rig:
        del rig['portraitStance']
    # Fit the sides under the ears, preserving the depth at the clasp.
    rig['neckFit'] = [.90, 1.01]
    rig["species"] = "spaniel"
    rig["breed"] = "English Cocker Spaniel"
    return joints


def markers(rig,lip,tail_tip):
    anchors = []
    for name,p,joint in [
        ('ToeContact.L',(.1225,.0025,.4275),'ForePaw.L'),
        ('ToeContact.R',(-.195,.0025,.4275),'ForePaw.R'),
        ('Mount.Crown',(0,face.height(19),.273),'Head'),
        ('Mount.Collar',(0,1.438,.5425),'Chest'),
        ('Mount.Bib',(0,1.36,.3185),'Chest'),
        ('Mark.Eyes',(0,face.height(225),.671),'Head'),
        ('Mark.Mouth',lip,'Head'),
        ('TailContact',tail_tip,'Tail.05')]:
        ob = bpy.data.objects.new(name,None)
        bpy.context.collection.objects.link(ob)
        ob.empty_display_type = 'PLAIN_AXES'
        ob.empty_display_size = .033
        ob.parent = rig
        ob.parent_type = 'BONE'
        ob.parent_bone = joint
        bpy.context.view_layer.update()
        ob.matrix_world = Matrix.Translation(blender(p))
        anchors.append(ob)
    return anchors


def dog_actions(rig):
    # Keep the four panel IDs. The near ear lifts, the opposite ear trails
    # the questioning head tilt and the loose ends settle last.
    listen = (
        ('Head',(-4,7,17),[(1,0),(6,.18),(15,1),(23,.83),(28,.89),(40,0)]),
        ('Neck',(0,0,8),[(1,0),(4,.04),(14,1),(27,.92),(40,0)]),
        ('Ear.L',(6,9,15),[(1,0),(6,1),(12,.45),(20,.6),(34,0)]),
        ('Ear.R',(2,-9,-9),[(1,0),(9,.5),(14,1),(25,.34),(36,0)]),
        ('EarFold.L',(-5,5,-16),[(1,0),(11,.18),(18,1),(33,.32),(40,0)]),
        ('EarTip.L',(3,1,12),[(1,0),(14,-.46),(24,1),(32,-.38),(40,0)]),
        ('EarFold.R',(4,0,-11),[(1,0),(11,.21),(19,1),(31,.35),(40,0)]))
    # Offer a paw with the near shoulder, then turn the pads toward the
    # viewer. Start the elbow early enough to clear a raised keyboard.
    offer = (
        ('Scapula.L',(-7,0,-2),[(1,0),(3,.63),(12,1),(26,.85),(42,.66),(44,0)]),
        ('ForeUpper.L',(-30,-8,0),[(1,0),(3,.58),(13,1),(23,.91),(28,.96),(42,.57),(44,0)]),
        ('ForeLower.L',(-56,-12,0),[(1,0),(3,.51),(15,.90),(19,1),(24,.89),(29,.94),(42,.50),(44,0)]),
        ('ForePaw.L',(25,-7,5),[(1,0),(6,.81),(16,.9),(22,.38),(27,.69),(39,.54),(44,0)]),
        ('Head',(10,-7,11),[(1,0),(10,.53),(21,1),(29,.80),(43,0)]),
        ('Ear.L',(4,-8,8),[(1,0),(7,.81),(19,1),(37,0)]),
        ('EarTip.L',(-5,1,-8),[(1,0),(9,-.21),(15,1),(26,.61),(41,0)]))
    # A first cautious scent test, then a longer reach into the air.
    scent = (
        ('Neck',(-11,0,4),[(1,0),(6,.27),(10,.2),(19,1),(31,.92),(45,0)]),
        ('Head',(-16,6,-9),[(1,0),(6,.35),(9,.14),(14,.67),(20,1),(25,.91),(32,.98),(48,0)]),
        ('Ear.L',(7,-7,-8),[(1,0),(7,.77),(17,.41),(29,1),(44,0)]),
        ('Ear.R',(7,8,9),[(1,0),(9,.76),(19,.65),(31,.94),(47,0)]),
        ('EarFold.L',(-6,-5,4),[(1,0),(11,.82),(17,.38),(33,1),(48,0)]),
        ('EarFold.R',(-7,-4,-6),[(1,0),(12,.73),(20,.44),(34,1),(48,0)]))
    trail = tuple(
        ('Tail.%02d'%(i+1), (0,0,-a),[(1,0),(4+i,-.35),(10+i,1),(17+i,-.96),
                                      (24+i,.89),(31+i,-.80),(38+i,.62),
                                      (45+i,-.45),(52+i,.18),(60,0)])
        for i,a in enumerate((10,5,7,6,8)))
    motions.install_actions(rig, (
        ('inkpawListen','Follow a sound',16,listen),
        ('inkpawLift','Offer a paw',20,offer),
        ('inkpawLook','Catch a scent',23,scent),
        ('inkpawTail','Wag',24,trail)))


def build():
    shared = run_path(str(TOOLS/'build-inkpaw-full.py'))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    atlas = Atlas()
    with bpy.data.libraries.load(str(SOURCES/'inkpaw-full.blend')) as (_,data):
        data.objects = ['Torso']
    source = data.objects[0]
    rig = source.parent
    bpy.context.collection.objects.link(rig)
    skin = body.sculpt_body(source,atlas)
    bpy.data.objects.remove(source,do_unlink=True)
    bpy.data.orphans_purge(do_recursive=True)
    joints = articulation(rig)

    mat,layer = paint_material('Spaniel • chestnut and cream')
    hazel,_ = paint_material('Spaniel • hazel iris','5B1D12')
    trunk = skin.mesh(mat)
    body.coat_colors(trunk,atlas)
    tail = body.plume(atlas,body.feather_guide(joints[1])).mesh(mat)
    body.body_shapes(trunk,tail,joints,coats,TOOLS)
    shared['profile_keys'](trunk,tail)
    body.profile(trunk,tail)
    head,liner,depth,lip = face.head_and_mouth(atlas,mat)
    meshes = [trunk,tail,head,liner,face.nose(atlas,mat),face.tongue(atlas,mat)]
    for side in ('R','L'):
        foot = Surface('HindPaw.'+side,atlas)
        body.paw(foot,side)
        meshes += [foot.mesh(mat),ears.ear(atlas,mat,side)]
        meshes += face.eye(atlas,mat,hazel,depth,side)
    for ob in meshes:
        ob.parent = rig
        mod = ob.modifiers.new('Spaniel skin','ARMATURE')
        mod.object = rig
    with TemporaryDirectory() as tmp:
        path = Path(tmp)/'spaniel.png'
        atlas.image.save(path,optimize=True)
        image = bpy.data.images.load(str(path))
        image.name = 'Spaniel • coat atlas'
        image.pack()
        layer.image = image
    rig['coatTiles'] = {k:list(v) for k,v in atlas.tiles.items()}
    anchors = markers(rig,lip,joints[1][-1])
    dog_actions(rig)
    shared['camera']()
    scene = bpy.context.scene
    scene.camera.data.ortho_scale = 2.79
    scene.camera.location.x = .11
    scene.render.resolution_x = scene.render.resolution_y = 960
    guides = bpy.data.collections.new('Spaniel • portrait reference')
    scene.collection.children.link(guides)
    guide('Spaniel • front',ART/'spaniel.png',guides)
    guides.hide_render = guides.hide_viewport = True

    bpy.ops.object.select_all(action='DESELECT')
    for ob in [rig,*meshes,*anchors]:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = rig
    out = os.environ.get('INKPAW_SPANIEL_OUTPUT')
    blend = Path(out)/'spaniel.blend' if out else SOURCES/'spaniel.blend'
    glb = Path(out)/'spaniel.glb' if out else ART/'figures/spaniel.glb'
    blend.parent.mkdir(parents=True,exist_ok=True)
    glb.parent.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)
    shared['split_runtime_panels'](trunk)
    bpy.ops.export_scene.gltf(filepath=str(glb),use_selection=True,export_format='GLB',
        export_animations=False,export_cameras=False,export_lights=False,export_yup=True,
        export_extras=True,export_morph=True,export_image_format='AUTO',export_vertex_color='NONE')


if __name__ == '__main__':
    build()
