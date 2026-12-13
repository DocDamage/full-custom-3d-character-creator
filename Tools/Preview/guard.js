// Find the first loss of triangle orientation on the line from rest to the
// requested shape. Work in bind space, before skinning or cape simulation.
// LOD changes must never change the character's shape or saved controls.
export function guardScale(g){
  let limit=1;
  for(const p of g.parts){
    if(!p.restPosition||(!p.visible&&p.material.name!=='SkinCovered'))continue;
    const r=p.restPosition,v=p.geometry.attributes.position.array;
    const ids=p.detailLevels[0].index.array;
    for(let j=0;j<ids.length;j+=3){
      const a=3*ids[j],b=3*ids[j+1],c=3*ids[j+2];
      const x=r[b]-r[a],y=r[b+1]-r[a+1],z=r[b+2]-r[a+2];
      const u=r[c]-r[a],w=r[c+1]-r[a+1],h=r[c+2]-r[a+2];
      const X=v[b]-v[a],Y=v[b+1]-v[a+1],Z=v[b+2]-v[a+2];
      const U=v[c]-v[a],W=v[c+1]-v[a+1],H=v[c+2]-v[a+2];
      if(x===X&&y===Y&&z===Z&&u===U&&w===W&&h===H)continue;
      const nx=y*h-z*w,ny=z*u-x*h,nz=x*w-y*u;
      const rest=nx*nx+ny*ny+nz*nz;
      if(rest===0)continue;
      // Dot the changing normal with its rest normal. The result is a
      // quadratic in blend fraction t. Its Bernstein coefficients are A,
      // B, C, with a small margin relative to each triangle's own area.
      const margin=.00025*rest;
      const A=rest-margin;
      const C=(Y*H-Z*W)*nx+(Z*U-X*H)*ny+(X*W-Y*U)*nz-margin;
      const B=.5*((y*H-z*W+Y*h-Z*w)*nx+(z*U-x*H+Z*u-X*h)*ny+
                    (x*W-y*U+X*w-Y*u)*nz)-margin;
      if(B>=0&&C>0)continue;
      const d=B*B-A*C;
      if(d<0)continue;
      // Solve A(1-t)^2 + 2Bt(1-t) + Ct^2 = 0 for the first hit,
      // including shapes that turn over and back before reaching t=1.
      const t=A/(A-B+Math.sqrt(d));
      if(t>0&&t<=limit)limit=t
    }
  }
  // Leave space for Float32 rounding when multiple deltas are re-summed.
  return limit<1?limit*.999:1
}
