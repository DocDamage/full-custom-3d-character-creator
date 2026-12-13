"""Create offline QA geometry from the actual authoring meshes. Run from Blender."""
from pathlib import Path
import bpy
import sys
import json
import struct
import gzip

root = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(Path(__file__).resolve().parent))
from channel_filter import active_only
out = Path(sys.argv[sys.argv.index('--')+1]).resolve()
out.mkdir(parents=True,exist_ok=True)
catalog=json.loads((root/'SourceArt/Catalog.json').read_text())
body={'BuildLean','BuildHeavy'}
face=set(catalog['expressions'])
for channel,group in catalog['morphs'].items():
    if group!='Body':
        face.add(channel)
    elif channel not in ('BodyMass','Stature'):
        body.update((channel,channel+'Small'))
assert catalog['version']==5
assert len(body)==2*(list(catalog['morphs'].values()).count('Body')-1)
print(f'Checking {len(body)} body, {len(face)} facial and expression targets per profile')
requested=sys.argv[sys.argv.index('--')+2:]
for sex in catalog['profiles']:
    if requested and sex not in requested:continue
    src=root/'SourceArt'/sex
    bpy.ops.wm.open_mainfile(filepath=str(src/f'SK_{sex}_Collection.blend'),load_ui=False)
    for obj in bpy.context.scene.objects:
        obj.hide_set(False)
        obj.hide_render = False
        if obj.type=='MESH' and obj.data.shape_keys:
            obj.data.shape_keys.animation_data_clear()
    for mat in bpy.data.materials:
        if mat.name in ['Lashes','Brows']:
            mat.surface_render_method='DITHERED'
    target=out/f'{sex}.glb'
    bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_skins=True,
        export_all_influences=False,export_animations=True,export_animation_mode='ACTIONS',export_force_sampling=True,export_optimize_animation_size=True,export_apply=False,
        export_morph=True,export_morph_normal=True,export_morph_tangent=False,
        export_image_format='AUTO',export_yup=True)
    blob=active_only(target.read_bytes())
    target.write_bytes(blob)
    meta=json.loads(blob[20:20+struct.unpack_from('<I',blob,12)[0]])
    build={'BuildLean','BuildHeavy'} | {k for k in body if k.startswith(('Breast','Glute'))}
    for name,required in [('Body',body|face),('OutfitA',build),('OutfitB',build),('Base',build),('OutfitSport',build)]:
        mesh=next(m for m in meta['meshes'] if m['name'].startswith(name))
        channels=mesh['extras']['targetNames']
        missing=required-set(channels)
        if missing:
            raise ValueError(f'{sex} {name} missing shape targets {sorted(missing)}')
        for part in mesh['primitives']:
            if len(part.get('targets',[]))!=len(channels):
                raise ValueError(f'{sex} {name} primitive has incomplete targets')
    (out/f'{sex}.json').write_text(json.dumps(meta,indent=2))
    (out/f'{sex}.gz').write_bytes(gzip.compress(blob,compresslevel=5,mtime=0))
