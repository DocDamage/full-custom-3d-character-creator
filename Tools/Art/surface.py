"""Keep extreme sculpt targets facing outward near narrow folds."""
import numpy as np

def stabilize(pts, triangles, delta, threshold=.045, *, full=False):
    # Enforce a minimum area projected onto each original triangle. This
    # operates on one physical endpoint at a time, prior to driver binding.
    # Preserve the input coordinates of every point outside an affected ring.
    # Rigid trims can move a second ring of initially stationary triangles.
    tri=triangles if full else triangles[np.any(np.any(delta,axis=1)[triangles],axis=1)]
    if not len(tri):
        return delta
    before=pts[tri].astype(np.float64)
    normal=np.cross(before[:,1]-before[:,0],before[:,2]-before[:,0])
    norm2=(normal**2).sum(1)
    points=pts.astype(np.float64)+delta
    rows=np.arange(len(tri))
    for attempt in range(240):
        ids=tri[rows]
        a,b,c=points[ids].transpose(1,0,2)
        u,v=b-a,c-a
        area=np.einsum('ij,ij->i',np.cross(u,v),normal[rows])/norm2[rows]
        weak=area<threshold
        if not weak.any():
            return delta if not attempt else (points-pts).astype(np.float32)
        n=normal[rows[weak]]
        d1=np.cross(v[weak],n)
        d2=np.cross(n,u[weak])
        gradient=np.stack((-d1-d2,d1,d2),axis=1)
        factor=(threshold+.055-area[weak])*norm2[rows[weak]]/np.maximum(1e-25,np.sum(gradient**2,axis=(1,2)))
        bad=ids[weak]
        freq=np.bincount(bad.ravel(),minlength=len(pts))
        np.add.at(points,bad,gradient*(factor[:,None,None]/freq[bad,None]))
        rows=np.flatnonzero(freq[tri].any(axis=1))
    raise ValueError(f'Cannot stabilize {len(bad)} triangles at this endpoint')
