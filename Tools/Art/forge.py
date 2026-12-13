"""Build the collection from the corresponding non-destructive Dawnwarden master."""
import hashlib,json,sys
from pathlib import Path
import bpy
sys.path.insert(0,str(Path(__file__).resolve().parent))
sys.dont_write_bytecode=True
import wardrobe,build
from dawn import bind
from samurai_upper import upper
from evening import court
from movement import sweep
def palette(style):
    if style=='Samurai':
        return {
            'SamuraiLacquer':((.012,.027,.062),.235,.52),
            'SamuraiIron':((.055,.061,.089),.29,.79),
            'SamuraiGold':((.94,.49,.088),.265,.81),
            'SamuraiBraid':((.63,.023,.009),.52,.1),
            'SamuraiHide':((.092,.028,.009),.56,0),
            'SamuraiIvory':((.88,.77,.5),.48,.1),
            'SamuraiSilk':((.019,.031,.085),.76,0),
            'SamuraiWine':((.23,.006,.017),.71,0),
            'SamuraiCord':((.007,.006,.011),.75,0)}
    dark=style=='Obsidian'
    return {style+k:v for k,v in {
          'Steel':((.072,.096,.124) if dark else (.74,.775,.823),.218 if dark else .165,.88),
          'Edge':((.18,.236,.272) if dark else (.9,.948,.98),.175,.93),
          'Gold':((.95,.555,.149),.276,.805),
          'Quilt':((.38,.006,.027),.747,0),
          'Hide':((.014,.011,.016) if dark else (.772,.738,.654),.483,.035),
          'Stud':((.742,.761,.735),.225,.85),
          'Lining':((.008,.009,.016),.738,.036),
          'Leather':((.199,.024,.053),.56,.016),
          'Seam':((.018,.020,.034),.503,.084)}.items()}

def dye(style):
    return dict(zip(('TrailLeather','TrailTwill','TrailBoots'),
        ((.015,.022,.05),(.016,.023,.035),(.023,.015,.011)) if style=='Samurai' else
        ((.315,.006,.024),(.144,.006,.018),(.17,.016,.04))))

def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()

def generate(profile,preview=False):
    out=build.ART/profile
    stem='SK_'+profile
    path=out/(stem+'.blend')
    bpy.ops.wm.open_mainfile(filepath=str(out/(stem+'_Dawnwarden.blend')),load_ui=False)
    body=bpy.data.objects['Body']
    rig=body.parent
    rig.hide_set(False)
    height=max(v.co.z for v in body.data.vertices)
    rec={'profile':profile,'sourceSha256':sha(path),'palette':{},'dyes':{},'fbx':{}}
    for style in (['Samurai','Obsidian','Mirror'] if profile=='Female' else ['Samurai']):
        patterns=upper(profile,height) if style=='Samurai' else court(profile,height,style)
        if not preview:
            from collection_limbs import limbs
            patterns.update(limbs(profile,height,style))
            assert len(patterns)=={'Samurai':8,'Obsidian':7,'Mirror':6}[style]
        colors=palette(style)
        rec['palette'].update(colors)
        rec['dyes'][style]=dye(style)
        for slot,s in patterns.items():
            key=style+slot
            s.xyz=sweep(profile,key,s.xyz,height).tolist()
            keep=sorted(set(s.slots))
            wardrobe.PALETTE[key]=[(k,*colors[k]) for k in [list(colors)[i] for i in keep]]
            s.slots=[keep.index(k) for k in s.slots]
            obj=s.object(key)
            assert not obj.data.validate(),key
            obj.data.set_sharp_from_angle(angle=1.00)
            n=bind(slot,obj,body,rig,profile,height)
            bpy.context.view_layer.update()
            if not preview:
                target=out/(stem+'_'+key+'.fbx')
                rec['fbx'][target.name]=build.export_fbx(rig,[obj],target)
            print(profile,key,len(s.xyz),'vertices',len(build.keynames(obj)),'shapes',n,'bones',flush=True)
            build.link_controls(body,obj)
    for obj in bpy.data.objects:
        if obj.type=='MESH':
            obj.hide_render=not (obj.name in ('Body','OutfitB') or obj.name.startswith('Samurai'))
            obj.hide_set(obj.hide_render)
    rig.hide_set(True)
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    bpy.context.view_layer.objects.active=body
    bpy.context.preferences.filepaths.save_version=0
    bpy.context.view_layer.update()
    master=out/(stem+'_Collection.blend')
    bpy.ops.wm.save_as_mainfile(filepath=str(master),compress=True,relative_remap=False)
    rec['masterSha256']=sha(master)
    (out/'Collection.json').write_text(json.dumps(rec,indent=2)+'\n')
if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    for profile in [v for v in args if v in ('Male','Female')] or ['Female','Male']:
        generate(profile,'upper-only' in args)
