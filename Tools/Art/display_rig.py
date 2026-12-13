"""Shared Blender rendering setup for the gallery and size proof."""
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

def actor(profile,x,y,angle,style,base=0,fit=None):
    folder=art/profile
    source=folder/('SK_'+profile+'_Collection.blend')
    swatches=json.loads((folder/'Collection.json').read_text())
    palette=swatches['palette']
    with bpy.data.libraries.load(str(source),link=False) as (src,dst):
        dst.objects=[n for n in src.objects if n not in ('Base','OutfitA','OutfitSport')
                     and not (style=='Samurai' and n=='Hair')
                     and (n.startswith(style) or not n.startswith(('Dawn','Samurai','Obsidian','Mirror')))]
        dst.actions=['A_'+profile+'_Idle']
    armor={}
    for obj in dst.objects:
        scene.collection.objects.link(obj)
        obj.hide_set(False)
        obj.hide_render=False
        if obj.type=='ARMATURE':
            obj.animation_data_create().action=dst.actions[0] if fit is None else None
            if fit is not None:
                for b in obj.pose.bones:b.matrix_basis.identity()
            obj.location=(x,y,base)
            obj.rotation_euler.z=angle
        elif obj.name.startswith('Body') and fit is not None:
            for key in list(obj.data.shape_keys.key_blocks)[1:]:
                key.value=fit.get(key.name,0.)
        elif obj.name.startswith('OutfitB'):
            for slot in obj.material_slots:
                key=slot.material.name.split('.')[0]
                if key in swatches['dyes'][style]:
                    slot.material=mat(style+key,swatches['dyes'][style][key],0,.68)
        elif obj.name.startswith(style):
            for slot in obj.material_slots:
                key=slot.material.name.split('.')[0]
                if key not in armor:
                    rgb,rough,metal=palette[key]
                    armor[key]=mat(style+key,rgb,metal,rough)
                slot.material=armor[key]
    scene.frame_set(26)
    bpy.context.view_layer.update()

