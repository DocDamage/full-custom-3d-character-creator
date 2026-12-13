"""Render every chart comparison in the real rest pose."""
from pathlib import Path
import sys,bpy,math
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
sys.dont_write_bytecode=True
from display_rig import scene,actor,mat,out,art

import json
table=json.loads((art/'ArmoryBindings.json').read_text())['profiles']
def flat(name,rgb):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    nt=m.node_tree
    e=nt.nodes.new('ShaderNodeEmission')
    e.inputs[0].default_value=(*rgb,1)
    nt.links.new(e.outputs[0],nt.nodes.get('Material Output').inputs['Surface'])
    return m
ink=flat('Ivory',(.89,.937,1))
mint=flat('Mint',(.30,.84,.625))
stroke=flat('Rule',(.067,.102,.13))
def label(x,z,size,txt,color=ink,align='CENTER'):
    bpy.ops.object.text_add(location=(x,-92,z),rotation=(math.pi*.5,0,0))
    obj=bpy.context.object
    obj.data.body=txt;obj.data.align_x=align;obj.data.align_y='CENTER'
    obj.data.size=size;obj.data.materials.append(color)
def line(z):
    bpy.ops.mesh.primitive_plane_add(location=(0,-88,z),rotation=(math.pi*.5,0,0))
    obj=bpy.context.object;obj.scale=(309,.48,1);obj.data.materials.append(stroke)
looks=[('Female','Obsidian'),('Female','Mirror'),('Female','Samurai'),('Male','Samurai')]
label(-309,755,19,'CHARACTER LAB',mint,'LEFT')
label(309,755,14,'ARMOR    /    SIZE COMPARISON',ink,'RIGHT')
line(737)
label(-282,711,11,'SIZE',mint)
for i,(profile,style) in enumerate(looks):
    x=-183+138*i
    label(x,717,13,style.upper())
    label(x,703,10,profile.upper(),mint)
for row,step in enumerate(['01','05','20']):
    z=16+(2-row)*229
    label(-281,z+105,25,step,mint)
    label(-281,z+87,10,('MIN','BASE','MAX')[row])
    line(z-9)
    for i,(profile,style) in enumerate(looks):
        w=table[profile]['weights'][step+'-'+step]
        actor(profile,-183+138*i,0,-.25,style,z,w)
scene.world=bpy.data.worlds.new('Display')
scene.world.use_nodes=True
bg=scene.world.node_tree.nodes['Background']
bg.inputs[0].default_value=(.012,.021,.032,1)
for z in (118,347,576):
    for xyz,w,h,power,color,focus in [
        ((-145,-230,z+96),296,128,1230000,(1,.87,.78),(-30,0,z)),
        ((260,-207,z+10),126,183,720000,(.71,.83,1),(124,0,z)),
        ((-180,114,z+110),156,100,895000,(.56,.72,1),(-104,0,z)),
        ((172,108,z+68),173,96,840000,(1,.77,.51),(92,0,z))]:
        bpy.ops.object.light_add(type='AREA',location=xyz)
        l=bpy.context.object
        l.rotation_euler=(Vector(focus)-l.location).to_track_quat('-Z','Y').to_euler()
        l.data.shape='RECTANGLE';l.data.size=w;l.data.size_y=h
        l.data.energy=power;l.data.color=color
bpy.ops.object.camera_add(location=(0,-795,385),rotation=(math.pi*.5,0,0))
c=bpy.context.object
c.data.type='ORTHO';c.data.ortho_scale=796;c.data.clip_end=1500
scene.camera=c
scene.render.engine='CYCLES'
scene.view_settings.view_transform='Khronos PBR Neutral'
scene.cycles.samples=3 if 'quick' in sys.argv else 44
scene.cycles.max_bounces=2
scene.cycles.use_adaptive_sampling=True
scene.cycles.adaptive_threshold=.027
scene.cycles.use_denoising=False
scene.render.resolution_percentage=40 if 'quick' in sys.argv else 100
scene.render.resolution_x=1600
scene.render.resolution_y=1908
scene.render.filepath=str(out)
bpy.ops.render.render(write_still=True)
