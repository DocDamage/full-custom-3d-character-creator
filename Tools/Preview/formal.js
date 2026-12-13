// Tailoring in the neutral body frame. Keep each layer separately selectable.
// Each finish in a layer is one indexed, vertex-coloured primitive.
import * as T from 'three';
const {cos,sin,PI,abs,pow}=Math, tau=PI*2;
const V=(...v)=>new T.Vector3(...v);
const steps=(n,f)=>Array.from({length:n},(_,i)=>f(i/(n-1),i));
function workshop(code){
  const root=new T.Group(),bins=new Map();
  root.name=code;
  for(let j=1;j<=9;j++){let g=new T.Group();g.name='Layer'+j;root.add(g)}
  function part(k,geo,color,metal=0){
    const id=k*10+metal;
    const b=bins.get(id)??{p:[],c:[],i:[],metal,k};
    bins.set(id,b);
    const a=geo.attributes.position,base=b.p.length/3,c=new T.Color(color);
    for(let j=0;j<a.count;j++){
      b.p.push(a.getX(j),a.getY(j),a.getZ(j));b.c.push(c.r,c.g,c.b)
    }
    for(const j of geo.index.array)b.i.push(base+j);
    geo.dispose()
  }
  const finish=()=>{
    for(const {p,c,i,metal,k} of bins.values()){
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(c,3));geo.setIndex(i);geo.computeVertexNormals();
      const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,
        metalness:metal===1?.62:.05,roughness:[.79,.32,.43][metal]});
      mat.name=['Wool','Metal','Satin'][metal];root.children[k-1].add(new T.Mesh(geo,mat))
    }
    return root
  };
  function grid(k,c,metal,n,r,fn,closed=true){
    const p=[],i=[],w=closed?n:n+1;
    for(let j=0;j<r;j++)for(let l=0;l<w;l++){
      p.push(...fn(l/n,j));
      const a=j*w+l,b=j*w+(l+1)%w;
      if(j&&l<n)i.push(a-w,a,b-w,a,b,b-w)
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setIndex(i);
    part(k,geo,c,metal)
  }
  // Ordered rings run from the neck to the hem.
  function drape(k,c,rows,metal=0,gap=0,pleat=0,squared=false){
    grid(k,c,metal,pleat?112:48,rows.length,(u,j)=>{
      const [y,x,d,z=2,cx=0,split=gap,roll=0]=rows[j],a=split+(tau-2*split)*u;
      const f=1+pleat*(.64*sin(14*a+.11*j)+.36*sin(23*a-.15*j));
      // A superellipse keeps fabric over the outside of the rib cage,
      // while preserving the front, back and side measurements.
      const depth=squared&&cos(a)>0?pow(Math.max(0,1-sin(a)**4),.25):cos(a);
      return [cx+sin(a)*x*f,y+roll*cos(6*a),z+d*f*depth]
    },!gap)
  }
  function bead(k,c,[x,y,z],[rx,ry,rz],metal=1,rzAngle=0,faceted=false){
    const g=faceted?new T.OctahedronGeometry(1):new T.SphereGeometry(1,12,8);
    if(!g.index)g.setIndex(steps(g.attributes.position.count,(_,i)=>i));
    part(k,g.scale(rx,ry,rz).rotateZ(rzAngle).translate(x,y,z),c,metal)
  }
  function cord(k,c,points,r=.22,metal=1){
    const curve=new T.CatmullRomCurve3(points.map(p=>V(...p)));
    part(k,new T.TubeGeometry(curve,Math.max(8,points.length*3),r,7,false),c,metal)
  }
  function panel(k,c,rows,metal=2){
    grid(k,c,metal,1,rows.length,(u,j)=>rows[j][u],false)
  }
  function sleeve(k,c,rows,s,metal=0){
    const centers=rows.map(([x,y,z])=>V(x*s,y,z));
    const axes=centers.map((p,i)=>{
      const tangent=centers[Math.min(i+1,rows.length-1)].clone().sub(centers[Math.max(i-1,0)]).normalize();
      const right=V(0,0,1).cross(tangent).normalize(),front=tangent.clone().cross(right);
      return [right,front]
    });
    grid(k,c,metal,24,rows.length,(u,j)=>{
      const [a,b]=axes[j],r=rows[j][3];
      return centers[j].clone().addScaledVector(a,sin(u*tau)*r).addScaledVector(b,cos(u*tau)*(rows[j][4]??r)).toArray()
    })
  }
  return {finish,drape,bead,panel,cord,sleeve}
}
const gold=0xe9b766,silver=0xd4deed,ivory=0xfff4d9;
function circlet(w,y,z,x,metal,gem,tall=1){
  const {drape,bead,cord}=w;
  drape(1,metal,[[y+1,x,10.55,z],[y-.35,x+.1,10.65,z]],1);
  for(let i=0;i<14;i++){
    const a=i*tau/14,b=(i+1)*tau/14,h=(i%2?2:3.4)*tall;
    const p=(an,dy)=>[x*sin(an),y+dy,z+10.6*cos(an)];
    cord(1,metal,[p(a,.65),p((a+b)*.5,.1),p(b,h)],.24);
    bead(1,gem,p(b,h),[.65,.95,.68],2,0,true)
  }
  bead(1,metal,[0,y+.8,z+10.68],[1.6,2.3,.42]);
  bead(1,gem,[0,y+.8,z+11.06],[1.2,1.85,.73],2,0,true)
}
function shoes(w,s,male,color,trim,boots){
  const x=s*(male?20:17),r=male?6.35:5.8;
  w.drape(9,color,[[11,r*.7,5,2,x],[8,r*.82,6.4,2.2,x],[5.8,r*.96,10.7,6,x],
    [4,r,12.5,8.2,x],[2.8,r,14.5,8.6,x],[.65,r,14.5,8.6,x]],2);
  w.drape(9,0x18131a,[[1.5,r+.3,14.8,8.6,x],[0,r+.3,14.8,8.6,x],[-.05,.05,.05,8.5,x]],2);
  w.bead(9,trim,[x,6,13],[1.6,.55,1.9],1);
  if(boots){
    w.drape(9,color,[[43,8.7,8.7,.4,s*17],[40,8.6,8.6,0,s*17],[29,8.5,8.4,0,s*18],[13,8,8.5,2,x],[7,7.8,9,2,x]],2);
    w.drape(9,trim,[[43,8.95,8.95,.4,s*17],[42,8.95,8.95,.4,s*17]],1)
  }
}
function gown(w,n){
  const {drape,cord,bead,sleeve}=w;
  const [silk,lining,trim,gem]=[[0x332754,0x534d75,gold,0x9395ff],[0xa51b2e,0x6a1126,gold,0xf33155],[0xb2d8d2,0xddece4,silver,0x2bddde]][n];
  circlet(w,151.2,3,8.25,trim,gem);
  drape(2,trim,[[135,6,6,2],[133,7,7,2],[131,10,8,2]],1);
  drape(3,silk,[[135,7.5,7.8,2],[134.2,14.1,8.5,2],[131.5,16.4,9.6,2],[128,17.4,10.9,2.7],[124,17.4,12.8,3.8],[120,17.6,13.7,4.6],
    [115,17.4,13.5,5.2],[110,15.5,11.8,5.9],[106,14.5,10.75,6.2],[101,13.45,9.85,6.15],[94,16,10.9,5.2]],2,0,0,true);
  drape(6,trim,[[100,14.4,10.7,5.9],[97.5,15.5,11.3,5.7],[94,17.15,12.4,4.9]],1);
  drape(6,lining,[[99.5,14.65,10.95,5.9],[95,17.1,12.43,5]],2);
  const hem=[35,30,42][n];
  drape(8,lining,[[96,16,11.5,5],[90,18.7,13.3,3.5],[84,21,13.9,2.2],[78,22,14.1,2.2],[69,22.7,14.1,3.5],
    [52,23,15,4],[34,24.5,17,3.5],[15,hem*.83,20,4],[4,hem*.91,22,4.6]],2,0,.024);
  const rows=[[95,16.7,12.8,5],[88,20.4,14.8,3],[81,22.5,15.6,2],[70,24,16.2,3],[52,25,18,2.8],
    [30,.83*hem+2,21,2],[14,.92*hem,24,.2],[4.5,hem,28,0],[2,hem+1,29,-.2]];
  rows.forEach((r,j)=>r.push(0,(n===1?.10:.3)+j*(n===1?.13:.071),j*.093));
  drape(7,silk,rows,2,.1,[.045,.032,.05][n]);
  drape(7,trim,rows.slice(-2).map(([y,x,d,...rest])=>[y,x+.38,d+.38,...rest]),1,.1,.05);
  for(let s of [-1,1]){
    const pts=rows.map(([y,x,d,z,,a])=>[s*(x+.23)*sin(a),y,z+(d+.4)*cos(a)]);
    cord(7,trim,pts,.33);
    cord(7,trim,pts.map(([x,y,z])=>[x+s*1.5,y,z-.5]),.14);
    for(let j=0;j<6;j++){
      const [x,y,z]=pts[j+1];bead(7,gem,[x,y,z+.4],[.55,1.2,.63],2,0,true)
    }
    const chain=[[0,122.8,17],[s*6,127,14.9],[s*10.8,130.5,12.2],[s*16.4,132.6,6.3],[s*21,129,2]];
    cord(2,trim,chain,.33);
    for(let j=0;j<3;j++)cord(2,trim,[[s*8,131,12.2],[s*15,126-j*1.6,11],[s*21.3,127-j,6.4],[s*20.8,130-j,0]],.17);
    cord(3,trim,[[s*13,126,14.65],[s*10,119,18.55],[s*6.8,110,18.1],[s*4,101,16.65],[0,96,17.7]],.26);
    cord(3,trim,[[s*13,125,15.4],[s*7,121,18.45],[0,116,18.9]],.3);
    cord(6,trim,[[0,96,18],[s*9,91,16.5],[s*17,88,11],[s*19,90,4]],.32);
    sleeve(4,silk,[[20,122,2,6.6],[23,119,2,6.3],[29,111,2.7,5.4],[32,108,4,5],[35,104.6,7.9,5.1],[40,99,14,3.7]],s,2);
    sleeve(4,trim,[[20,122,2,6.8],[21,121,2,6.9]],s,1);
    sleeve(5,trim,[[37.6,102,10.5,5],[39,100.2,12.4,4.25],[41.4,97.7,15.3,3.92]],s,1);
    if(n!==0)w.panel(4,silk,[[[s*25,117,0],[s*31,109,0]],[[s*29,90,-3],[s*34,84,1]],[[s*26,68,-6],[s*31,62,-4]]]);
    shoes(w,s,false,lining,trim,false)
  }
  for(const [k,y,z] of [[2,123,17],[3,116,19],[6,95,18]]){
    bead(k,trim,[0,y,z],[1.8,2.5,.8],1,0,true);bead(k,gem,[0,y,z+.78],[1.23,1.94,.69],2,0,true)
  }
}
function formal(w,n){
  const {drape,cord,bead,panel,sleeve}=w;
  const [cloth,lapel,shirt,tie,pants,trim]=[
    [0x1b1b21,0x35343e,0xfffaf2,0x1b1720,0x19191e,silver],
    [0x283957,0x405075,0xc0dbed,0x9c1c32,0x273650,silver],
    [0x39262a,0x814931,0xcc955c,0x761624,0x332e31,gold],
    [0x173259,0xb98c47,ivory,0xb31833,0xe6d8bf,gold],
    [0xb0835d,0xd0a67a,0x24242b,0x494755,0x3b3c40,0xb98961],
    [0x222b38,0x45586c,0x8795a5,0x18213a,0x202732,0x50ecff]
  ][n];
  const noble=n===3,tech=n===5,long=n===2||n===4;
  if(n<3){
    const h=[187,182,190][n];
    drape(1,cloth,[[h,.05,.05],[h,8.8,10.5,3.9],[h-1,9.6,11.2,3.9],[169,9.9,12.3,3.9],[166.4,10,12.55,3.9]]);
    drape(1,cloth,[[167,9.2,11.2,4],[166.7,13.5,15.6,4],[166.15,13.5,15.6,4],[166.1,9,11.2,4]]);
    drape(1,n===2?0x653737:lapel,[[170,10.1,12.6,3.9],[167,10.25,12.9,3.9]],2);
    bead(1,trim,[9.8,168.3,2],[.34,.9,1.1])
  }else if(noble)circlet(w,165.5,3.9,9,gold,tie,1.4);
  else{
    cord(1,trim,[[-9.2,161,3],[-8,161.4,14],[0,161.1,16.65],[8,161.4,14],[9.2,161,3]],.22);
    for(let s of [-1,1]){
      bead(1,0x161924,[s*4,160.8,15.3],[3.65,1.95,.9],2);
      if(tech)cord(1,trim,[[s,161.3,16.35],[s*6,161.3,16.1]],.12)
    }
  }
  drape(8,shirt,[[148,6.6,6.8,1.3],[145,9,8,1.6],[141,15.1,10.8,2.1],[135,17.7,13.45,2.6],
    [128,19,14.3,3],[119,18.1,13.45,3.3],[110,16.75,12.6,3.74],[100,17.5,13.3,3.3]],2);
  const body=[[147,7.4,8,1.2,0,.35],[146.7,16,9,1.9,0,.42],[144,20,11.9,2,0,.52],[139.5,22.4,13.1,2,0,.43],
    [134,22,14.7,2.8,0,.36],[128,20.45,15.24,3,0,.29],[120,19,14.15,3.3,0,.16],
    [111,17.8,13.5,3.75,0,.05],[102,19.85,14.8,3,0,.08],[94,22.15,16.1,2.4,0,.19],[87,23,16.5,2,0,.32]];
  if(long)body.push([78,24.7,17.7,1.8,0,.39],[65,26,16.8,1.8,0,.53]);
  if(noble)body.push([70,26.4,18,2,0,1.28],[59,26,16,2,0,1.36]);
  drape(3,cloth,body,0,.3);
  drape(6,n===0?lapel:0x413031,[[106,17.5,13,3.9],[101.8,18,13.6,3.6]],2);
  bead(6,trim,[0,103.8,17.95],[3.1,1.75,.43]);bead(6,tie,[0,103.8,18.4],[2.3,1.17,.33]);
  if(n===2)cord(6,gold,[[0,107,18.3],[6,102,17.6],[14,110,14]],.2);
  if(noble){
    const band=dy=>[[15,144+dy,11],[8,136+dy,17.7],[0,126+dy,19.65],[-8,116+dy,17.45],[-15,108+dy,13.5]];
    const a=band(-4),b=band(4);panel(5,tie,a.map((p,i)=>[p,b[i]]));cord(5,gold,a);cord(5,gold,b)
  }else if(n===0){
    for(let s of [-1,1])bead(5,tie,[s*2.7,140.6,14],[2.7,2.3,1.3],2,.22*s);
    bead(5,0x343238,[0,140.6,15],[1.67,1.5,1.3],2);
  }else if(n===4){
    drape(5,tie,[[148,7.7,9,2],[145,11,11,2.6],[140,12,13,2.6],[137,9.7,14,3.4]]);
    panel(5,tie,[[[-7,139,16],[-2,139,17]],[[-6,130,19],[0,130,19]],[[-9,106,18],[-3,107,19]]],0)
  }else{
    bead(5,tie,[0,141,14],[2.85,2.68,1.45],2,0,true);
    const wide=n===2?3.9:2.1;
    panel(5,tie,[[[-1,140,14.3],[1,140,14.3]],[[-2,135,16.8],[2,135,16.8]],
      [[-wide,128,17.9],[wide,128,17.9]],[[-wide,119,17.3],[wide,119,17.3]],[[-.05,116,17.6],[.05,116,17.6]]]);
    if(tech||n===2)bead(5,trim,[0,135.5,17.2],[1,1.5,.55],1,0,true)
  }
  for(let s of [-1,1]){
    const rows=[[146,4,10,7,9],[141,5.8,14.7,13.6,13.45],[137,5.7,16.65,9.7,15.7],
      [135.6,5.4,17.5,12,15.6],[128,4.2,18.5,9.5,17.7],[118,2.3,18,4.9,17.6],[111,.6,17.8,1,17.6]];
    const lap=rows.map(([y,x,z,u,v])=>[[s*x,y,z],[s*u,y,v]]);
    panel(2,lapel,lap);if(noble||tech||n===2)cord(2,trim,lap.map(a=>a[0]),tech?.17:.29);
    for(let j=0;j<4;j++)bead(3,noble?gold:lapel,[s*3.45,115.2-j*5,17.7],[.66,.66,.37]);
    cord(3,lapel,[[s*8,107,16],[s*12,106,14.1],[s*16,105,10.6]],.63,2);
    sleeve(3,cloth,[[14,141,1.9,5],[17,139,2.15,8.6,9.3],[21,135,2.1,8.9,9],[26,130,2,7.7,7.9],
      [33.8,120.4,2.2,6.4],[36.4,118,4,6.3],[39.6,115,8,6.32],[44.6,110,15,5.6],[48,106.85,20.2,4.89]],s);
    sleeve(4,noble?gold:shirt,[[46,109,17.2,5.84],[48.94,105.76,21.2,4.77]],s,2);
    sleeve(4,tech?trim:lapel,[[46.3,108.65,17.6,5.98],[47.2,107.85,18.7,5.81]],s,1);
    bead(4,trim,[s*50,108,21],[.76,.76,.8]);
    if(noble){
      bead(2,gold,[s*19,144.5,2],[7.8,2.5,8.6],1,-s*.23);
      for(let j=0;j<15;j++){
        const x=s*(19+7.2*sin(PI*j/14)),z=8*cos(PI*j/14)+2;
        cord(2,gold,[[x,144,z],[x+s,139,z],[x+s*2,136,z]],.48)
      }
    }
    const leg=[[102,9.65,13.15,3],[93,10.9,14,2],[83,11.5,12.8,1.95],[75,11.5,12,2.4],
      [66,10.3,10.7,2.5],[57,8.3,8.9,2.6],[51,7.65,8.1,2.75],[45,7.7,7.6,1],[36,7.65,7.35,-.1],
      [26,7,6.9,-.2],[14,6.7,7.1,1.3],[11,7,7.3,1.75],[8,6.9,7.7,2.3]];
    const rings=leg.map(([y,r,d,z],i)=>[y,r,d,z,s*[8.1,9,10.05,10.95,12.15,13.75,15.2,16.1,17.45,18.3,19.65,19.85,20][i]]);
    drape(7,pants,rings);
    cord(7,noble?gold:lapel,rings.slice(2,noble?8:rings.length).map(([y,r,d,z,x])=>[x+s*r,y,z]),.3,2);
    shoes(w,s,true,n===1||n===4?0x623b2d:0x19191e,trim,noble)
  }
  drape(7,pants,[[103,17,13,3.4],[94,18.8,14.5,2],[86,21.1,14,1.8],[81,21.75,13.43,1.9]])
}
export function buildFormal(code,profile){
  const female=code.startsWith('DRES-');
  if(female!==(profile==='Female'))throw Error('Wrong tailoring profile');
  const w=workshop(code);(female?gown:formal)(w,Number(code.slice(-2))-1);return w.finish()
}
