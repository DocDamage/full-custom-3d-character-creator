"""Create a new editable Blender fitting scene from one neutral master.

blender -b --factory-startup --python-exit-code 1 -P Tools/Art/style_fitting.py -- Female FHB-03 CP-03 FTH-08 MyFit.blend
Pass - to omit a piece. Use a fresh destination to keep existing art intact.
"""
from pathlib import Path
import json, sys, math, argparse
import bpy
from mathutils import Matrix, Vector, Quaternion
root=Path(__file__).resolve().parents[2]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('profile',choices=['Female','Male'])
for k in ('hair','cape','wings','output'):parser.add_argument(k)
parser.add_argument('--size',type=int,default=100,choices=range(50,161,5))
parser.add_argument('--fold',type=int,default=0,choices=range(0,76,5))
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
path=Path(args.output).resolve()
if path.exists() or path.suffix.lower()!='.blend':raise ValueError('Use a new .blend destination')
path.parent.mkdir(exist_ok=True,parents=True)
items={x['code']:x for x in json.loads((root/'SourceArt/Styles.json').read_text(encoding='utf8'))['items']}
parts={'Hair':args.hair,'Cape':args.cape,'Wings':args.wings}
for slot,code in parts.items():
    if code!='-' and items.get(code,{}).get('slot')!=slot:raise ValueError('Invalid '+slot+' code')
male=args.profile=='Male'
base=root/'SourceArt'/args.profile/f'SK_{args.profile}_Collection.blend'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.unit_settings.scale_length=.01
scene.unit_settings.length_unit='CENTIMETERS'
body=['Armature','Body','Brows','Eyes','Lashes','Teeth','Tongue','OutfitSport']
with bpy.data.libraries.load(str(base),link=False) as (src,dst):
    dst.objects=body[:]
    dst.actions=[n for n in src.actions if n.endswith(('_Idle','_Walk'))]
for o in dst.objects:
    scene.collection.objects.link(o)
    o.hide_set(False);o.hide_render=False
for a in dst.actions:a.use_fake_user=True
rig=bpy.data.objects['Armature']
for b in rig.pose.bones:b.matrix_basis.identity()
rig.hide_set(True)
scene.frame_set(1)
bpy.context.view_layer.update()
assert rig.data.bones['head'] and rig.data.bones['spine01']
placements={
    'Hair':((0,-4.75,162.12),(1.068,1.059,1.055)) if male else ((0,-4.1,148.56),(1,1,1)),
    'Cape':((0,-3.65,143.7),(1.15,1.17,1.086)) if male else ((0,-4,132),(1,1,1)),
    'Wings':((0,(9 if male else 7)+(8 if args.cape!='-' else 0),136 if male else 125),
             ((1.09 if male else 1)*args.size*.01,)*3)}
for slot,code in parts.items():
    if code=='-':continue
    if slot=='Hair' and items.get(args.cape,{}).get('hood'):continue
    name='head' if slot=='Hair' else 'spine01'
    loc,scale=placements[slot]
    bpy.ops.object.select_all(action='DESELECT')
    assert 'FINISHED' in bpy.ops.import_scene.gltf(filepath=str(root/'Content/Styles'/(code+'.glb')))
    parent=next(o for o in bpy.context.selected_objects if not o.parent)
    parent.parent=rig;parent.parent_type='BONE';parent.parent_bone=name
    bpy.context.view_layer.update()
    parent.matrix_world=Matrix.LocRotScale(Vector(loc),Quaternion(),Vector(scale))
    if slot=='Wings':
        for side in parent.children:
            if side.name in ('Left','Right'):
                side.rotation_mode='XYZ'
                side.rotation_euler.z=math.radians(args.fold)*(1 if side.name=='Right' else -1)
    bpy.context.view_layer.update()
    assert (parent.matrix_world.translation-Vector(loc)).length<.001
    assert all(o.type=='MESH' and len(o.data.vertices) for o in parent.children)
    for o in parent.children:
        if o.name.startswith('Surface'):o.name=code+' Surface'
    # Verify the mesh lands at character scale in a centimetre scene.
    if slot=='Hair':assert 11<parent.children[0].dimensions.x<55
    if slot=='Cape':assert 24<max(o.dimensions.x for o in parent.children)<190
    print('Mounted',code,'on',name,'at',list(loc))
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active=bpy.data.objects['Body']
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.overlay.show_overlays=False
        space.shading.type='MATERIAL'
        space.clip_start=.1
        space.clip_end=4000
        region=space.region_3d
        region.view_location=Vector((0,0,93))
        region.view_distance=350 if args.wings!='-' else 250
        region.view_rotation=Quaternion((1,0,0),math.pi*.5)
        region.view_perspective='ORTHO'
bpy.ops.file.pack_all()
assert all(img.packed_file for img in bpy.data.images if img.source=='FILE')
assert 'FINISHED' in bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True)
bpy.ops.wm.open_mainfile(filepath=str(path),load_ui=False)
for slot,code in parts.items():
    if code=='-' or (slot=='Hair' and items.get(args.cape,{}).get('hood')):continue
    piece=bpy.data.objects[code]
    assert piece.parent_type=='BONE' and piece.parent_bone==('head' if slot=='Hair' else 'spine01')
    assert (piece.matrix_world.translation-Vector(placements[slot][0])).length<.001
print('PASS reopened',path.name,'and verified attachment bones and positions')
