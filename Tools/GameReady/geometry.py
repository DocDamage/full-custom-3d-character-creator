"""Numerical operations for ready.mjs. All distances are in metres."""
import json
import sys
import numpy as np
import igl
import xatlas


def unwrap(data):
    v=np.array(data['positions'],dtype=np.float32).reshape(-1,3)
    f=np.array(data['indices'],dtype=np.uint32).reshape(-1,3)
    remap,tri,uv=xatlas.parametrize(v,f)
    if len(tri)!=len(f) or not np.isfinite(uv).all() or len(uv)!=len(remap):
        raise ValueError('Invalid atlas')
    return dict(remap=remap.tolist(),indices=tri.flatten().tolist(),uv=uv.flatten().tolist())


def fit(data):
    v=np.array(data['positions'],dtype=float).reshape(-1,3)
    f=np.array(data['indices'],dtype=np.int64).reshape(-1,3)
    p=np.array(data['garment'],dtype=float).reshape(-1,3)
    if not len(f) or not len(p):
        raise ValueError('Empty surface')
    d,faces,closest,normals=igl.signed_distance(p,v,f,igl.SIGNED_DISTANCE_TYPE_PSEUDONORMAL)
    if not np.isfinite(d).all() or np.any(faces<0):
        raise ValueError('Indeterminate mesh distance')
    result=dict(samples=len(p),inside=int((d<-.0001).sum()),near=int((abs(d)<.001).sum()),
                minimumMm=float(d.min()*1000),maximumMm=float(d.max()*1000))
    if data.get('clearance') is not None:
        # Only adjust nearby samples. Open surfaces can have an ambiguous sign.
        move=np.where(abs(d)<.03,np.maximum(0.,data['clearance']*.001-d),0.)
        adjusted=p+normals*move[:,None]
        after=igl.signed_distance(adjusted,v,f,igl.SIGNED_DISTANCE_TYPE_PSEUDONORMAL)[0]
        result.update(positions=adjusted.flatten().tolist(),moved=int((move>0).sum()),
                      insideAfter=int((after<-.0001).sum()))
    if 'joints' in data:
        joints=np.array(data['joints'],dtype=int).reshape(len(v),-1)
        weights=np.array(data['weights'],dtype=float).reshape(joints.shape)
        ids=f[faces]
        tri=v[ids]
        bary=igl.barycentric_coordinates(closest,*[tri[:,i].copy() for i in range(3)])
        if not np.isfinite(bary).all():
            raise ValueError('Degenerate donor triangle')
        values=weights[ids]*np.clip(bary,0,1)[:,:,None]
        bone=joints[ids]
        ji,wt=[],[]
        for indices,amounts in zip(bone,values):
            merged={}
            for i,w in zip(indices.flat,amounts.flat):
                merged[int(i)]=merged.get(int(i),0.)+float(w)
            top=sorted(merged.items(),key=lambda pair:-pair[1])[:4]
            total=sum(w for _,w in top)
            if total<1e-7:
                raise ValueError('Unweighted donor')
            ji.extend([i for i,w in top]+[0]*(4-len(top)))
            wt.extend([w/total for i,w in top]+[0.]*(4-len(top)))
        if data.get('weightxfer'):
            from weightxfer.transfer import transfer
            # Preserve sparse glTF joint IDs while solving only the active columns.
            used,columns=np.unique(joints,return_inverse=True)
            if (len(v)+len(p))*len(used)>24000000:
                raise ValueError('Split the garment or reduce the donor palette before inpainting')
            donor=np.zeros((len(v),len(used)))
            np.add.at(donor,(np.arange(len(v))[:,None],columns.reshape(joints.shape)),weights)
            dest=np.array(data['garmentFaces'],dtype=np.int64).reshape(-1,3)
            solved,matched,_=transfer(v,f,donor,p,dest,.05,
                max_influences=4,laplacian_kind='mesh')
            if not np.isfinite(solved).all() or (solved<0).any() or (solved.sum(axis=1)<1e-7).any():
                raise ValueError('Invalid inpainted weights')
            baseline=np.zeros_like(solved)
            np.add.at(baseline,(np.arange(len(p))[:,None],np.searchsorted(used,np.array(ji).reshape(-1,4))),
                      np.array(wt).reshape(-1,4))
            result['weightxfer']=dict(matched=int(matched.sum()),unmatched=int((~matched).sum()),
                meanL1=float(np.abs(baseline-solved).sum(axis=1).mean()))
            order=np.argsort(-solved,axis=1)[:,:4]
            values=np.take_along_axis(solved,order,axis=1)
            pad=((0,0),(0,4-order.shape[1]))
            ji=np.pad(used[order],pad).ravel().tolist()
            wt=np.pad(values/values.sum(axis=1,keepdims=True),pad).ravel().tolist()
        result.update(joints=ji,weights=wt)
    return result


def coverage(data):
    # Sample a fan of rays from the eye-plane origin through the upper rear skull.
    v=np.array(data['positions'],dtype=float).reshape(-1,3)
    f=np.array(data['indices'],dtype=np.int64).reshape(-1,3)
    missed=[]
    for a in range(115,246,10):
        for b in range(10,111,10):
            az,polar=np.radians([a,b])
            direction=np.array([np.sin(az)*np.sin(polar), np.cos(polar), np.cos(az)*np.sin(polar)])
            hits=igl.ray_mesh_intersect(np.zeros(3),direction,v,f)
            if not any(.068<=t<=.24 for _,t,_,_ in hits):
                missed.append([a,b])
    return dict(samples=154,uncovered=len(missed),gaps=missed)


if __name__=='__main__':
    data=json.load(sys.stdin)
    result={'fit':fit,'unwrap':unwrap,'coverage':coverage}[data['op']](data)
    json.dump(result,sys.stdout,allow_nan=False,separators=(',',':'))
