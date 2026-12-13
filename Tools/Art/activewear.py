"""Cut the training set from the fully fitted garment. Interpolate all keys,
UVs and influences at the same cuts. Input and output units are centimeters.
"""
from collections import defaultdict
import numpy as np
import bpy
from wardrobe import positions, material

FABRIC = [
    ('SportShorts', (.028,.051,.090), .76, 0),
    ('SportTank', (.041,.215,.235), .68, 0),
    ('SportBand', (.015,.100,.132), .66, 0),
    ('SportPiping', (.31,.76,.66), .63, 0)
]


def extended_pattern(body, rig):
    """Use a lower continuous thigh loop for the longer men's inseam."""
    from human import read_obj, neutral, read_target, coordinates, BODY_SIZE
    from wardrobe import Pattern, bind, BVHTree
    from pathlib import Path
    core=Path(__file__).resolve().parents[2]/'SourceArt/Upstream/core'
    path=core/'3dobjs/base.obj'
    vertices=read_obj(path,'body')[0]
    vertices+=read_target(core,neutral('Male'),len(vertices))
    vertices[:,1]-=vertices[:BODY_SIZE,1].min()
    pattern=Pattern(path,coordinates(vertices))
    base=bpy.data.objects['Base']
    base.name='OriginalKnit'
    try:
        long=pattern.make('Base','Male',hem=(748,2595))
        coords=positions(body.data.vertices)
        body.data.calc_loop_triangles()
        tris=np.array([tuple(t.vertices) for t in body.data.loop_triangles])
        tree=BVHTree.FromPolygons(coords,tris,all_triangles=True)
        bind(long,body,rig,tree,tris,coords,'Male')
        long.name='LongPattern'
    finally:
        base.name='Base'
    return long


def tailor(profile, body, rig):
    cloth=extended_pattern(body,rig) if profile=='Male' else bpy.data.objects['Base']
    mesh=cloth.data
    mesh.calc_loop_triangles()
    points=positions(mesh.vertices)
    x,y,z=(points.astype(float)*(100./positions(body.data.vertices)[:,2].max())).T
    a=abs(x)
    female=profile=='Female'
    # The arm aperture opens above each armpit. Keep additional cover on
    # the front of the bust, with a narrower return on the shoulder blades.
    u=np.clip((z-(71.3 if female else 70.5))/8,0.,1.)
    u=u*u*(3-2*u)
    side=(9.55 if female else 10.7)-(1.94 if female else 2.08)*u
    side+=np.clip((-y-4.)/3,0,1)*1.12*(1.-u)
    arm=side-a
    # Curved front and back necklines are cut independently of the straps.
    front=(75.2 if female else 75.8)+(8.7 if female else 8.3)*(a/(5.1 if female else 5.6))**2.65
    back=(78.7 if female else 80.3)+5.3*(a/4.95)**2.35
    neck=np.where(y<-.8,front,back)-z
    edge=np.minimum(arm,neck*.49)
    waist=55.82 if female else 56.6
    bottom=65.35 if female else waist
    # Each shared vertex is either an input vertex or a barycentric point
    # on the original surface. Reuse edges across UV seams by position ID.
    verts=[]; ids={}; faces=[]; tex=[]; sections=[]
    def index(tri,co):
        key=tuple(sorted((int(i),round(float(w),7)) for i,w in zip(tri,co) if w>1.e-7))
        if key not in ids:
            ids[key]=len(verts); verts.append((tri,co))
        return ids[key]
    def cut(poly,d):
        if not poly:return []
        result=[]
        prev=poly[-1]; tail=prev@d
        for cur in poly:
            head=cur@d
            if (tail<0)!=(head<0):
                t=tail/(tail-head)
                if t<.0004:t=0.
                if t>.9996:t=1.
                result.append(prev+t*(cur-prev))
            if head>=0:result.append(cur)
            prev,tail=cur,head
        return result
    uv=mesh.uv_layers.active.data
    unit=list(np.eye(3))
    for item in mesh.loop_triangles:
        tri=np.array(item.vertices)
        orig=np.array([uv[i].uv[:] for i in item.loops])
        def panel(poly,mat):
            if len(poly)<3:return
            for j in range(1,len(poly)-1):
                bary=np.array([poly[0],poly[j],poly[j+1]])
                if np.linalg.det(bary)<1.e-7:continue
                face=tuple(index(tri,b) for b in bary)
                if len(set(face))<3:continue
                faces.append(face);tex.extend(bary@orig);sections.append(mat)
        q=z[tri]
        if min(q)<waist:
            # Biker shorts and a inset contrast panel at the waist.
            band=waist-2.7
            panel(cut(unit,band-q),2 if item.material_index==1 and q.mean()<44 else 0)
            panel(cut(cut(unit,q-band),waist-.38-q),2)
            panel(cut(cut(unit,q-waist+.38),waist-q),3)
        if max(q)>bottom:
            rim=edge[tri]
            neckline=cut(unit,q-bottom)
            if female:
                panel(cut(neckline,bottom+.40-q),3)
                panel(cut(cut(neckline,q-bottom-.40),bottom+2.05-q),2)
                neckline=cut(neckline,q-bottom-2.05)
            panel(cut(neckline,rim-.32),1)
            panel(cut(cut(neckline,rim),.32-rim),2)

    indices=np.array([t for t,_ in verts]);weights=np.array([c for _,c in verts])
    def interp(arr):
        return np.einsum('ij,ijk->ik',weights,arr[indices]).astype('f')
    out=bpy.data.meshes.new('OutfitSport')
    basis=interp(points)
    out.from_pydata(basis.tolist(),[],faces)
    for fabric in FABRIC:out.materials.append(material(*fabric))
    out.polygons.foreach_set('material_index',np.array(sections,dtype='i'))
    out.uv_layers.new(name='UVMap').data.foreach_set('uv',np.array(tex,dtype='f').ravel())
    for poly in out.polygons:poly.use_smooth=True
    out.update()
    if out.validate():raise ValueError("Invalid sports cut")
    obj=bpy.data.objects.new('OutfitSport',out)
    bpy.context.collection.objects.link(obj)
    groups=[obj.vertex_groups.new(name=g.name) for g in cloth.vertex_groups]
    for n,(tri,co) in enumerate(verts):
        merged=defaultdict(float)
        for i,weight in zip(tri,co):
            for g in mesh.vertices[int(i)].groups:
                merged[g.group]+=weight*g.weight
        best=sorted(merged.items(),key=lambda it:-it[1])[:4]
        total=sum(w for _,w in best)
        for k,w in best:
            if w>1.e-8:groups[k].add([n],w/total,'REPLACE')
    obj.parent=rig
    obj.modifiers.new('Skinning','ARMATURE').object=rig
    for src in mesh.shape_keys.key_blocks:
        pts=interp(positions(src.data))
        if src.name!='Basis' and np.max(abs(pts-basis))<.0001:continue
        dst=obj.shape_key_add(name=src.name,from_mix=False)
        dst.data.foreach_set('co',pts.ravel())
    print(profile,'training set',len(verts),'vertices',len(faces),'triangles',flush=True)
    if not female:
        bpy.data.objects.remove(cloth,do_unlink=True)
        bpy.data.meshes.remove(mesh)
    return obj
