"""Render the existing meshes in their authored idle clip. 
blender -b -t 6 --factory-startup --python-exit-code 1 -P Tools/Art/dawn_studio.py -- Preview.png
"""
from pathlib import Path
import bpy,sys,math,json
from mathutils import Vector
out=Path(sys.argv[sys.argv.index('--')+1]).resolve()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
art=Path(__file__).resolve().parents[2]/'SourceArt'
def mat(name,color,metal=.0,rough=.54):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    b=m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value=(*color,1)
    b.inputs['Roughness'].default_value=rough
    b.inputs['Metallic'].default_value=metal
    return m

def actor(profile,x,y,angle,style):
    folder=art/profile
    source=folder/('SK_'+profile+'_Dawnwarden.blend')
    swatches=json.loads((folder/'Dawnwarden.json').read_text())
    palette=swatches['finishes'].get(style,swatches['palette'])
    with bpy.data.libraries.load(str(source),link=False) as (src,dst):
        dst.objects=[n for n in src.objects if n not in ('Base','OutfitA','Hair')]
        dst.actions=['A_'+profile+'_Idle']
    armor={}
    for obj in dst.objects:
        scene.collection.objects.link(obj)
        obj.hide_set(False)
        obj.hide_render=False
        if obj.type=='ARMATURE':
            obj.animation_data_create().action=dst.actions[0]
            obj.location=(x,y,0)
            obj.rotation_euler.z=angle
        elif obj.name.startswith('Dawn'):
            for slot in obj.material_slots:
                key=slot.material.name.split('.')[0]
                if key not in armor:
                    rgb,rough,metal=palette[key]
                    armor[key]=mat(style+key,rgb,metal,rough)
                slot.material=armor[key]
    scene.frame_set(26)
    bpy.context.view_layer.update()

# A dark curved sweep behind the turntable, all distances in centimeters.
back=mat('Sweep',(.026,.039,.061),.11,.74)
profile=[(-480,-4),(64,-4)]+[(64+95*math.sin(i*math.pi/40),91-95*math.cos(i*math.pi/40)) for i in range(1,21)]+[(159,450)]
mesh=bpy.data.meshes.new('Cyclorama')
mesh.from_pydata([(x,y,z) for y,z in profile for x in [-800,800]],[],[(i,i+1,i+3,i+2) for i in range(0,2*len(profile)-2,2)])
obj=bpy.data.objects.new('Backdrop',mesh)
scene.collection.objects.link(obj)
mesh.materials.append(back)
for f in mesh.polygons:f.use_smooth=True
for x,y,profile,angle,style in [(-98,2,'Female',.47,'Dawn'),(0,0,'Male',-.17,'Frost'),(98,3,'Female',2.59,'Ember')]:
    actor(profile,x,y,angle,style)
    for r,z,d,metal,c in [(45,-2.72,2.48,.32,(.044,.06,.083)),(44.78,-1.74,.29,.8,(.55,.35,.144)),(44.61,-1.35,.76,.44,(.093,.117,.136))]:
        bpy.ops.mesh.primitive_cylinder_add(vertices=160,radius=r,depth=d,location=(x,y,z))
        plinth=bpy.context.object
        plinth.data.materials.append(mat('Display',c,metal,.32))
        modifier=plinth.modifiers.new('Soft edge','BEVEL')
        modifier.segments=3;modifier.width=min(.26,d*.24)
def aim(obj,focus):
    obj.rotation_euler=(Vector(focus)-obj.location).to_track_quat('-Z','Y').to_euler()
scene.world=bpy.data.worlds.new('Studio')
scene.world.use_nodes=True
bg=scene.world.node_tree.nodes.get('Background')
bg.inputs[0].default_value=(.29,.38,.49,1)
bg.inputs[1].default_value=.53
for xyz,w,h,power,color,focus in [
    ((-169,-144,267),175,133,770000,(1,.86,.72),(-29,0,96)),
    ((153,-126,149),101,226,415000,(.65,.82,1),(31,0,85)),
    ((-131,85,182),35,162,710000,(.39,.66,1),(-34,0,108)),
    ((112,78,237),128,52,810000,(1,.76,.46),(16,0,119)),
    ((0,-220,90),210,55,260000,(.99,.94,.90),(0,0,120)),
    ((0,51,102),165,88,170000,(.50,.72,1),(0,159,128))]:
    bpy.ops.object.light_add(type='AREA',location=xyz)
    ob=bpy.context.object
    aim(ob,focus)
    ob.data.shape='RECTANGLE';ob.data.size=w;ob.data.size_y=h
    ob.data.energy=power;ob.data.color=color
bpy.ops.object.camera_add(location=(0,-780,163))
cam=bpy.context.object
scene.camera=cam
aim(cam,(0,0,88.3))
cam.data.type='ORTHO'
cam.data.ortho_scale=314
cam.data.clip_end=2400
scene.render.engine='CYCLES'
scene.cycles.samples=6 if 'quick' in sys.argv else 104
scene.cycles.max_bounces=3
scene.cycles.use_adaptive_sampling=True
scene.cycles.adaptive_threshold=.025
scene.cycles.sample_clamp_indirect=2.2
scene.cycles.use_denoising=False
scene.render.resolution_percentage=50 if 'quick' in sys.argv else 100
scene.render.resolution_x=1440
scene.render.resolution_y=960
scene.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
