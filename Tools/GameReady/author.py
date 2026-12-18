"""Optional external authoring workflows. Never open or modify a master Blender file."""
from pathlib import Path
import argparse
import json
import math
import re
import runpy
import subprocess
import sys
import tempfile

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]


def hairdeck(args):
    repo=args.repo.resolve()
    entry=repo/'scripts/image_to_hair.py'
    image=args.source.resolve(strict=True)
    if not entry.is_file() or image.suffix.lower() not in ('.png','.jpg','.jpeg','.webp'):
        raise ValueError('Choose a local HairDeck checkout and a reference image')
    folder=ROOT/'Saved/CharacterLab/HairDeck'
    folder.mkdir(exist_ok=True,parents=True)
    run=Path(tempfile.mkdtemp(prefix='Cut-',dir=folder))
    subprocess.run([str(args.python.resolve(strict=True)),str(entry),str(image),'--out',str(run),
                    '--n',str(args.count)],cwd=repo,check=True)
    cuts=sorted(run.rglob('hair_seed*.glb'))
    if not cuts:
        raise RuntimeError('No HairDeck hair_seed*.glb files under '+str(run))
    for cut in cuts:
        subprocess.run(['node',str(HERE/'ready.mjs'),str(cut),'--target','glb','--out',str(run)],check=True)


def stage(args):
    import bpy
    if not bpy.app.background or args.out.exists() or args.out.suffix.lower()!='.blend':
        raise RuntimeError('Use background Blender and a new .blend file')
    if any(o.type in ('MESH','ARMATURE','CURVE','CURVES') for o in bpy.context.scene.objects):
        raise RuntimeError('Start with an empty scene')
    if args.task=='curves':
        if not args.source.stem.startswith('GR_'):
            raise ValueError('Supply one generated GR_*.json file')
        curves=json.loads(args.source.read_text())
        obj_data=bpy.data.curves.new(args.source.stem,'CURVE')
        obj_data.dimensions='3D'
        obj=bpy.data.objects.new(args.source.stem,obj_data)
        obj['character_lab_groom']=args.source.stem
        bpy.context.scene.collection.objects.link(obj)
        for line in curves:
            spline=obj_data.splines.new('POLY')
            spline.points.add(len(line)-1)
            spline.points.foreach_set('co',[v for x,y,z in line for v in (x*.01,-z*.01,y*.01,1.)])
        obj.select_set(True)
        bpy.context.view_layer.objects.active=obj
    else:
        if args.source.suffix.lower()!='.glb':
            raise ValueError('Use a self-contained GLB copy')
        if 'FINISHED' not in bpy.ops.import_scene.gltf(filepath=str(args.source.resolve(strict=True))):
            raise RuntimeError('GLB import failed')
        scene=bpy.context.scene
        if args.task=='fit':
            settings=getattr(scene,'acf_settings',None)
            if settings is None:
                raise RuntimeError('Enable Avatar Cloth Fit in this Blender installation')
            body,garment=(scene.objects.get(k) for k in (args.body,args.garment))
            if body==garment or not all(o and o.type=='MESH' for o in (body,garment)):
                raise ValueError('Check the body and garment node names')
            settings.body=body
            settings.clothing=garment
            settings.armature=body.find_armature()
            bpy.ops.object.select_all(action='DESELECT')
            garment.select_set(True)
            bpy.context.view_layer.objects.active=garment
        else:
            rigs=[o for o in scene.objects if o.type=='ARMATURE']
            if len(rigs)!=1:
                raise ValueError('Expected a single armature for rig authoring')
            bpy.ops.object.select_all(action='DESELECT')
            rigs[0].select_set(True)
            bpy.context.view_layer.objects.active=rigs[0]
    bpy.ops.file.pack_all()
    if 'FINISHED' not in bpy.ops.wm.save_as_mainfile(filepath=str(args.out.resolve())):
        raise RuntimeError('Cannot save authoring copy')


def return_curves(args):
    """Read an edited copy in background Blender and export a new strand bundle."""
    import bpy
    if not bpy.app.background or args.source.suffix.lower()!='.blend':
        raise ValueError('Use background Blender and a .blend copy')
    if not re.fullmatch('[A-Za-z][A-Za-z0-9_]{0,31}',args.variant):
        raise ValueError('Start the variant with a letter and use up to 32 letters, numbers or underscores')
    bpy.ops.wm.open_mainfile(filepath=str(args.source.resolve(strict=True)),load_ui=False,use_scripts=False)
    candidates=[]
    for obj in bpy.context.scene.objects:
        code=obj.get('character_lab_groom',obj.name)
        if obj.type=='CURVE' and re.fullmatch(r'GR_(?:FHB|FHL|FHS|MHL|MHS|MHT)_(?:0[1-9]|10)',code):
            candidates.append((obj,code))
    if len(candidates)!=1:
        raise ValueError('Expected one Character Lab curve object')
    obj,code=candidates[0]
    folder=ROOT/'Saved/CharacterLab/GroomEdits'
    folder.mkdir(parents=True,exist_ok=True)
    dest=folder/(code+'_'+args.variant+'.json')
    if dest.exists() or dest.with_suffix('.abc').exists():
        raise FileExistsError('Choose a new variant name')
    if obj.modifiers:
        raise ValueError('Apply curve modifiers to the authoring copy first')
    lines=[]
    transform=obj.matrix_world.copy()
    for spline in obj.data.splines:
        if spline.type!='POLY' or spline.use_cyclic_u or len(spline.points)<2:
            raise ValueError('Each strand must be an open poly spline with at least two samples')
        line=[]
        for point in spline.points:
            x,y,z=transform @ point.co.xyz
            # Inverse of the authoring transform in stage(), in centimeters.
            line.append([100*x,100*z,-100*y])
        length=sum(math.dist(a,b) for a,b in zip(line,line[1:]))
        if not 0<length<240:
            raise ValueError('Invalid strand or unexpected scale at strand '+str(len(lines)))
        lines.append(line)
    if not lines:
        raise ValueError('No strands to export')
    with dest.open('x',encoding='utf8') as stream:
        json.dump(lines,stream,allow_nan=False,separators=(',',':'))
    runpy.run_path(str(HERE/'groom.py'))['export'](dest)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    sub=parser.add_subparsers(dest='task',required=True)
    deck=sub.add_parser('hairdeck')
    deck.add_argument('source',type=Path)
    deck.add_argument('--repo',required=True,type=Path)
    deck.add_argument('--python',required=True,type=Path)
    deck.add_argument('--count',choices=range(1,5),type=int,default=1)
    back=sub.add_parser('return-curves')
    back.add_argument('source',type=Path)
    back.add_argument('variant')
    for task in ['curves','fit','rig']:
        add=sub.add_parser(task)
        add.add_argument('source',type=Path)
        add.add_argument('out',type=Path)
        if task=='fit':
            add.add_argument('--body',required=True)
            add.add_argument('--garment',required=True)
    opts=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else None)
    if opts.task=='hairdeck':
        hairdeck(opts)
    elif opts.task=='return-curves':
        return_curves(opts)
    else:
        stage(opts)
