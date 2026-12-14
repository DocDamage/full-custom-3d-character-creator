"""Convert Character Lab strand samples to Alembic using Blender."""
from pathlib import Path
import json
import sys
import bpy


def export(src):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    curves=json.loads(src.read_text())
    data=bpy.data.curves.new(src.stem,'CURVE')
    data.dimensions='3D'
    data.resolution_u=1
    obj=bpy.data.objects.new(src.stem,data)
    bpy.context.scene.collection.objects.link(obj)
    for line in curves:
        spline=data.splines.new('POLY')
        spline.points.add(len(line)-1)
        # Blender writes Alembic Y-up. Pre-rotate once for the UE style socket
        # (x, -z, y) and use identity conversion during import.
        spline.points.foreach_set('co',[v for x,y,z in line for v in (x,-y,-z,1.)])
        spline.points.foreach_set('radius',[.009*(1-.93*(i/(len(line)-1))**3) for i in range(len(line))])
    dest=src.with_suffix('.abc')
    result=bpy.ops.wm.alembic_export(filepath=str(dest),start=1,end=1,
        curves_as_mesh=False,flatten=True,as_background_job=False)
    if 'FINISHED' not in result or not dest.stat().st_size:
        raise RuntimeError(str(dest))
    print(dest,len(curves),flush=True)


if __name__=='__main__':
    if not bpy.app.background:
        raise RuntimeError('Requires background Blender')
    folder=Path(__file__).resolve().parents[2]/'Saved/CharacterLab/Grooms'
    names=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    for file in sorted(folder.glob('GR_*.json')):
        if not names or file.stem in names:
            export(file)
