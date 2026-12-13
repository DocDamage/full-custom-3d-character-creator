"""Produce separate Dawnwarden masters from the unmodified Sculpt masters.
blender -b -t 4 --factory-startup --python-exit-code 1 -P Tools/Art/dawn.py
"""
import hashlib,json,sys
from pathlib import Path
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
sys.dont_write_bytecode=True
import wardrobe, build
from sizing import body_fields, smooth
from surface import stabilize
from dawn_plate import Shell,cuirass,girdle,pack_charts
from dawn_mantle import mantle,folio
names=['DawnSteel','DawnEdge','DawnGold','DawnCloth','DawnHide','DawnStone','DawnLining']
palette={
    'DawnSteel':((.082,.151,.240),.345,.74), 'DawnEdge':((.47,.59,.70),.28,.80),
    'DawnGold':((.92,.496,.123),.292,.76), 'DawnCloth':((.29,.009,.035),.81,0),
    'DawnHide':((.085,.026,.016),.57,.06), 'DawnStone':((.007,.65,.54),.16,.28),
    'DawnLining':((.016,.023,.033),.75,.09)}
def finish(colors):
    return {name:(color,*palette[name][1:]) for name,color in zip(names,colors)}
finishes={
    'Frost':finish([(.37,.53,.64),(.79,.87,.93),(.24,.47,.56),(.004,.083,.155),
                    (.042,.06,.09),(.18,.87,1.),(.008,.027,.051)]),
    'Ember':finish([(.06,.049,.045),(.37,.183,.095),(.84,.317,.097),(.065,.017,.014),
                    (.078,.024,.008),(1.,.135,.013),(.014,.01,.019)])}

def bind(slot,obj,body,rig,profile,h):
    mesh=obj.data
    pts=wardrobe.positions(mesh.vertices)
    x,y,z=(pts*100/h).T
    mesh.calc_loop_triangles()
    triangles=np.array([tuple(t.vertices) for t in mesh.loop_triangles])
    corners=pts[triangles]
    a,b,c=corners.transpose(1,0,2)
    areas=np.linalg.norm(np.cross(b-a,c-a),axis=1)
    if areas.min()<1e-7: raise ValueError(f'{slot} degenerate triangles {np.sum(areas<1e-7)}')
    groups={}
    def paint(i,vals):
        weights=sorted([(n,v) for n,v in vals if v>.0001],key=lambda t:-t[1])[:4]
        total=sum(v for _,v in weights)
        assert total>.0001
        for name,val in weights:
            if name not in groups:
                assert rig.data.bones.get(name)
                groups[name]=obj.vertex_groups.new(name=name)
            groups[name].add([i],float(val/total),'REPLACE')
    # Hinged shells use the local articulation of the master mesh. Hard
    # accessories use a single bone, avoiding face and finger influences.
    if slot in ('Hands','Feet','Legs','Shoulders'):
        base=wardrobe.positions(body.data.vertices)
        body.data.calc_loop_triangles()
        tri=np.array([tuple(t.vertices) for t in body.data.loop_triangles])
        tree=BVHTree.FromPolygons(base,tri,all_triangles=True)
        vg=[g.name for g in body.vertex_groups]
        for i,v in enumerate(pts):
            if obj.name=='SamuraiShoulders':
                paint(i,[('upperarm01_'+('L' if x[i]>0 else 'R'),.8),('spine02',.2)])
                continue
            co,_,ind,_=tree.find_nearest(v)
            ids=tri[ind]
            a,b,c=base[ids]
            w=np.linalg.norm(np.cross(base[ids]-co[:],base[np.roll(ids,-1)]-co[:]),axis=1)
            mix={}
            for k,d in zip(ids,np.roll(w,1)/max(1e-9,sum(w))):
                for group in body.data.vertices[k].groups:
                    name=vg[group.group]
                    mix[name]=mix.get(name,0)+group.weight*d
            paint(i,mix.items())
    else:
        top=smooth(60.,72.,z)
        waist=smooth(48.,59.,z)
        hips=smooth(54.,41.,z)
        for i in range(len(pts)):
            if slot=='Head':vals=[('head',1.)]
            elif slot=='BackGear':vals=[('spine02',1.)]
            elif slot=='Belt':
                leg=float(smooth(2.,6.,abs(x[i]))*hips[i])*.78
                vals=[('root',1-leg),('upperleg01_'+('L' if x[i]>0 else 'R'),leg)]
            else:vals=[('spine02',top[i]),('spine05',(1-top[i])*waist[i]),('root',1-waist[i])]
            paint(i,vals)
    obj.parent=rig
    obj.modifiers.new('Skinning','ARMATURE').object=rig
    obj.shape_key_add(name='Basis',from_mix=False)
    # A rigid book follows the back as a single part. The train must not
    # expand with the calves or forearms behind it.
    samples=pts.copy()
    if slot=='BackGear':samples[:]=np.array([0,5.5,72])*h/100
    if slot=='Cape':
        samples[:,0]=np.clip(samples[:,0],-h*.10,h*.10)
        samples[:,1]=np.minimum(samples[:,1],.064*h)
    fields=body_fields(samples,h,profile,layer='OutfitB')
    if not obj.name.startswith('Dawn') and slot in ('Chest','Belt'):
        # Arm masks can otherwise pull the skirt out of line at long torso settings.
        trunk=pts.copy()
        trunk[:,0]=np.clip(trunk[:,0],-.099*h,.099*h)
        centered=body_fields(trunk,h,profile,layer='OutfitB')
        fields.update({k:v for k,v in centered.items() if k.startswith('TorsoLength')})
    for key in body.data.shape_keys.key_blocks:
        name=key.name
        if name not in fields:continue
        if slot!='Head' and name.startswith(('HeadSize','NeckLength','Beauty','EyeScale','EarScale','MouthScale','NoseScale')):continue
        delta=fields[name]
        if profile=='Male' and obj.name=='SamuraiHands' and name=='UpperArmSize':
            # Give the inner return of the elbow guard more space over a large
            # padded sleeve. The falloff follows both sides of the metal lip.
            w=np.exp(-((abs(x)-18.5)/2.1)**2-((z-65.28)/1.68)**2-((y+.12)/2.74)**2)
            delta=delta+w[:,None]*np.column_stack((-1.62*np.sign(x),1.28+0*x,-3.25+0*x))
        if slot in ('BackGear','Cape','Chest','Belt') and name.startswith(('UpperArm','Forearm','Hand','Finger','Wrist','Toe','Foot','Ankle','CalfSize')):continue
        if slot=='Cape' and name not in ('ShinLength','ShinLengthSmall','ThighLength','ThighLengthSmall'):
            delta=delta*smooth(32,55,z)[:,None]
        if slot=='Head' and name.startswith(('Beauty','EarScale','EyeScale','NoseScale','MouthScale')):continue
        if abs(delta).max()<.001:continue
        try:
            delta=stabilize(pts,triangles,delta,full=True)
        except ValueError:
            # Limit individual deformation at an acute edge. Keep the other
            # sliders untouched and record the reduction for fit review.
            for factor in (.94,.82,.65,.45,.25,.12):
                try: candidate=stabilize(pts,triangles,delta*factor,full=True)
                except ValueError:continue
                print('Endpoint reduced',slot,name,factor,flush=True)
                delta=candidate
                break
            else:raise
        target=obj.shape_key_add(name=name,from_mix=False)
        target.data.foreach_set('co',np.asarray(pts+delta,dtype='f').ravel())
    return len(groups)

def generate(profile,partial=False):
    out=build.ART/profile
    stem='SK_'+profile
    path=out/(stem+'.blend')
    bpy.ops.wm.open_mainfile(filepath=str(path),load_ui=False)
    body=bpy.data.objects['Body']
    rig=body.parent
    rig.hide_set(False)
    h=max(v.co.z for v in body.data.vertices)
    p=Shell(profile)
    patterns={'Chest':cuirass(p),'Belt':girdle(p),'BackGear':folio(p),'Cape':mantle(p)}
    for s in patterns.values():
        pack_charts(s)
        s.xyz=(np.array(s.xyz)*h/100).tolist()
    if not partial:
        from dawn_limbs import limbs
        from dawn_crown import crown
        patterns.update(limbs(profile,h))
        patterns.update(crown(profile,h))
        assert len(patterns)==9
    rec={'profile':profile,'sourceSha256':hashlib.sha256(path.read_bytes()).hexdigest(),
         'palette':palette,'finishes':finishes,'fbx':{}}
    for slot,s in patterns.items():
        key='Dawn'+slot
        keep=sorted(set(s.slots))
        wardrobe.PALETTE[key]=[(names[k],*palette[names[k]]) for k in keep]
        s.slots=[keep.index(k) for k in s.slots]
        obj=s.object(key)
        assert not obj.data.validate()
        # Preserve crisp bevels where planar facets meet.
        obj.data.set_sharp_from_angle(angle=1.00)
        n=bind(slot,obj,body,rig,profile,h)
        bpy.context.view_layer.update()
        target=out/(stem+'_'+key+'.fbx')
        rec['fbx'][target.name]=build.export_fbx(rig,[obj],target)
        print(profile,slot,len(s.xyz),'vertices',len(build.keynames(obj)),'shapes',n,'bones',flush=True)
        build.link_controls(body,obj)
    for name in ('Base','Hair','OutfitA','OutfitB'):
        obj=bpy.data.objects[name]
        obj.hide_set(name!='OutfitB')
        obj.hide_render=name!='OutfitB'
    rig.hide_set(True)
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    bpy.context.view_layer.objects.active=body
    bpy.context.preferences.filepaths.save_version=0
    bpy.context.view_layer.update()
    master=out/(stem+'_Dawnwarden.blend')
    bpy.ops.wm.save_as_mainfile(filepath=str(master),compress=True,relative_remap=False)
    rec['masterSha256']=hashlib.sha256(master.read_bytes()).hexdigest()
    (out/'Dawnwarden.json').write_text(json.dumps(rec,indent=2)+'\n')
if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    for profile in [v for v in args if v in ('Male','Female')] or ['Female','Male']:
        generate(profile,'partial' in args)
