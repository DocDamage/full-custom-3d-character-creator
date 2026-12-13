"""Append activewear to the assembled Dawnwarden file, leaving the original master intact."""
import sys,hashlib,json
import bpy
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from activewear import tailor
import build
def assemble(profile):
    folder=build.ART/profile
    stem='SK_'+profile
    path=folder/(stem+'_Dawnwarden.blend')
    bpy.ops.wm.open_mainfile(filepath=str(path),load_ui=False)
    obj=bpy.data.objects.get('OutfitSport')
    if obj:
        data=obj.data
        bpy.data.objects.remove(obj,do_unlink=True)
        bpy.data.meshes.remove(data)
    body=bpy.data.objects['Body']
    rig=body.parent
    rig.hide_set(False)
    obj=tailor(profile,body,rig)
    bpy.context.view_layer.update()
    target=folder/(stem+'_OutfitSport.fbx')
    rec=build.export_fbx(rig,[obj],target)
    build.link_controls(body,obj)
    rig.hide_set(True)
    for name in ['OutfitB','OutfitA','Base',*[o.name for o in bpy.context.scene.objects if o.name.startswith('Dawn')]]:
        o=bpy.data.objects[name]
        o.hide_set(True)
        o.hide_render=True
    for o in [body,obj,bpy.data.objects['Hair']]:
        o.hide_set(False)
        o.hide_render=False
    bpy.context.view_layer.objects.active=body
    body.select_set(True)
    bpy.context.preferences.filepaths.save_version=0
    bpy.context.view_layer.update()
    bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True,relative_remap=False)
    f=folder/'Dawnwarden.json'
    record=json.loads(f.read_text())
    record['masterSha256']=hashlib.sha256(path.read_bytes()).hexdigest()
    f.write_text(json.dumps(record,indent=2)+'\n')
    (folder/'Sports.json').write_text(json.dumps({'profile':profile,'masterSha256':record['masterSha256'],
            'fbx':{target.name:rec}},indent=2)+'\n')
if __name__=='__main__':
    for profile in sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['Female','Male']:
        assemble(profile)
