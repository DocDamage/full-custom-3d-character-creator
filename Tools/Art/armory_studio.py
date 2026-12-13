"""Render the existing meshes in their authored idle clip. 
blender -b -t 6 --factory-startup --python-exit-code 1 -P Tools/Art/armory_studio.py -- Preview.png
"""
from pathlib import Path
import sys,bpy,math
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
sys.dont_write_bytecode=True
from display_rig import scene,actor,mat,out,art

# A dark curved sweep behind the turntable, all distances in centimeters.
back=mat('Sweep',(.026,.039,.061),.11,.74)
profile=[(-480,-4),(64,-4)]+[(64+95*math.sin(i*math.pi/40),91-95*math.cos(i*math.pi/40)) for i in range(1,21)]+[(159,450)]
mesh=bpy.data.meshes.new('Cyclorama')
mesh.from_pydata([(x,y,z) for y,z in profile for x in [-800,800]],[],[(i,i+1,i+3,i+2) for i in range(0,2*len(profile)-2,2)])
obj=bpy.data.objects.new('Backdrop',mesh)
scene.collection.objects.link(obj)
mesh.materials.append(back)
for f in mesh.polygons:f.use_smooth=True
for x,y,profile,angle,style in [(-100,1,'Female',-.38,'Obsidian'),(0,1,'Female',.29,'Mirror'),(100,2,'Male',-.32,'Samurai')]:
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
aim(cam,(0,0,99.5))
cam.data.type='ORTHO'
cam.data.ortho_scale=342
cam.data.clip_end=2400
scene.render.engine='CYCLES'
scene.cycles.samples=6 if 'quick' in sys.argv else 56
scene.cycles.max_bounces=3
scene.cycles.use_adaptive_sampling=True
scene.cycles.adaptive_threshold=.025
scene.cycles.sample_clamp_indirect=2.2
scene.cycles.use_denoising=False
scene.render.resolution_percentage=50 if 'quick' in sys.argv else 100
scene.render.resolution_x=1728
scene.render.resolution_y=1152
scene.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
