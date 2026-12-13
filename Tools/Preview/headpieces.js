// Anatomical additions. Coordinates are centimetres in an eye-level frame,
// reconstructed on each edit from the live CPU skin and the two bind poses.
import * as T from 'three';

const V=(x,y,z)=>new T.Vector3(x,y,z);
const col=c=>c?.isColor?c.clone():new T.Color(c);
const mix=(a,b,t)=>col(a).lerp(col(b),t);
const shade=(c,t)=>col(c).multiplyScalar(t);
const sides=[-1,1], tau=2*Math.PI;
const {sin,cos,abs}=Math;
const frameData={
  Female:{y:148.605,z:0,width:1,height:1,lip:-6.15},
  Male:{y:162.204,z:1.54,width:1.075,height:1.06,lip:-6.52}
};

function surface(skin,profile){
  const {y,z,width,height,lip}=frameData[profile];
  const rest=skin.restPosition??skin.geometry.attributes.position.array;
  const ids=(skin.detailLevels?.[0]??skin.geometry).index.array;
  const triangles=[];
  let best=Infinity,anchor;
  for(let i=0;i<rest.length;i+=3){
    const d=rest[i]**2+(rest[i+1]-y)**2+(rest[i+2]+4)**2;
    if(d<best){best=d;anchor=i}
  }
  for(let i=0;i<ids.length;i+=3){
    if(rest[3*ids[i]+1]>y-13)triangles.push(ids[i]*3,ids[i+1]*3,ids[i+2]*3)
  }

  // Project onto the detailed face instead of the current LOD so a camera
  // zoom never changes the fit. Use the foremost triangle on closed lips.
  return ()=>{
    const xyz=skin.geometry.attributes.position.array;
    const w=k=>skin.morphTargetInfluences?.[skin.morphTargetDictionary?.[k]]??0;
    const scale=1+2.3*w('HeadSize')-.7*w('HeadSizeSmall');
    const oy=xyz[anchor+1]+(y-rest[anchor+1])*scale;
    const oz=xyz[anchor+2]+(z-rest[anchor+2])*scale;
    const sx=width*scale,sy=height*scale;
    const bins=new Map();
    for(let i=0;i<triangles.length;i+=3){
      const a=triangles[i],b=triangles[i+1],c=triangles[i+2];
      const ax=xyz[a]/sx,ay=(xyz[a+1]-oy)/sy,az=(xyz[a+2]-oz)/scale;
      const bx=(xyz[b]-xyz[a])/sx,by=(xyz[b+1]-xyz[a+1])/sy,bz=(xyz[b+2]-xyz[a+2])/scale;
      const cx=(xyz[c]-xyz[a])/sx,cy=(xyz[c+1]-xyz[a+1])/sy,cz=(xyz[c+2]-xyz[a+2])/scale;
      const det=bx*cy-cx*by;
      if(det<1e-9||az<2)continue;
      const tri={ax,ay,az,bx,by,bz,cx,cy,cz,det};
      for(let k=Math.floor(ay+Math.min(0,by,cy));k<=Math.floor(ay+Math.max(0,by,cy));k++){
        if(!bins.has(k))bins.set(k,[]);
        bins.get(k).push(tri)
      }
    }
    const front=(x,y,fallback=9)=>{
      let top=-Infinity;
      for(const t of bins.get(Math.floor(y))??[]){
        const dx=x-t.ax,dy=y-t.ay;
        const u=(dx*t.cy-dy*t.cx)/t.det,v=(dy*t.bx-dx*t.by)/t.det;
        if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)top=Math.max(top,t.az+u*t.bz+v*t.cz)
      }
      return Number.isFinite(top)?top:fallback
    };
    return {sx,sy,scale,oy,oz,front,lip}
  }
}

// Batch by finish. No external resources or generated texture dependencies.
function sculpt(frame){
  const buffers=new Map();
  const {sx,sy,scale,oy,oz,front}=frame;
  function buffer(finish){
    if(!buffers.has(finish))buffers.set(finish,{positions:[],colors:[],indices:[]});
    return buffers.get(finish)
  }
  function vertex(b,p,c){
    const id=b.positions.length/3;
    b.positions.push(p.x*sx,p.y*sy+oy,p.z*scale+oz);
    b.colors.push(c.r,c.g,c.b);return id
  }
  function quad(b,a,d,e,f,reverse=false){
    if(reverse)b.indices.push(a,e,d,a,f,e);
    else b.indices.push(a,d,e,a,e,f)
  }
  // Parallel-transport a fluted cross-section along the centreline. Vary
  // keratin growth bands in both relief and colour, including at grazing angles.
  function tube(path,base,tip=base,opts={}){
    const {rings=12,steps=18,ribs=0,flutes=0,finish='satin',flat=1}=opts;
    const b=buffer(finish), curve=new T.CatmullRomCurve3(path.map(([x,y,z])=>V(x,y,z)),false,'catmullrom',.45);
    let n;
    for(let i=0;i<=steps;i++){
      const t=i/steps,p=curve.getPoint(t),axis=curve.getTangent(t);
      if(!n)n=abs(axis.z)<.95?V(0,0,1):V(1,0,0);
      n.addScaledVector(axis,-axis.dot(n)).normalize();
      const m=V().crossVectors(axis,n);
      const phase=t*(path.length-1),j=Math.min(path.length-2,Math.floor(phase));
      const r=Math.max(.001,T.MathUtils.lerp(path[j][3],path[j+1][3],phase-j));
      const color=mix(base,tip,Math.pow(t,1.5));
      const start=b.positions.length/3;
      for(let a=0;a<rings;a++){
        const phi=tau*a/rings;
        const growth=ribs?Math.pow(.5+.5*cos(ribs*tau*(t*.86+.14*t*t)+.65*sin(phi*2+t*5)),2):0;
        const ridge=flutes?.5+.5*sin(phi*flutes+2*t):0;
        const rad=r*(1+.105*growth+.08*ridge);
        const v=p.clone().addScaledVector(n,cos(phi)*rad*flat).addScaledVector(m,sin(phi)*rad);
        const id=vertex(b,v,shade(color,(1+growth*.27+ridge*.075)*(ribs?.80+.2*t:1)));
        if(i){const next=start+(a+1)%rings;quad(b,id-rings,next-rings,next,id)}
      }
      if(!i||i===steps){
        const id=vertex(b,p,color);
        for(let j=0;j<rings;j++){
          const a=start+j,c=start+(j+1)%rings;
          b.indices.push(id,i?a:c,i?c:a)
        }
      }
    }
  }
  function oval(p,r,c,finish='satin',rot=0,n=16){
    const b=buffer(finish),start=b.positions.length/3;
    const l=Math.floor(n*.6);
    c=col(c);
    for(let j=0;j<=l;j++){
      const a=Math.PI*(j/l-.5),k=cos(a);
      for(let i=0;i<n;i++){
        const t=tau*i/n,x=r[0]*k*cos(t),y=r[1]*sin(a),z=r[2]*k*sin(t);
        const id=vertex(b,V(p[0]+x*cos(rot)-y*sin(rot),p[1]+y*cos(rot)+x*sin(rot),p[2]+z),c);
        const next=start+j*n+(i+1)%n;
        if(j)quad(b,id-n,id,next,next-n)
      }
    }
  }
  // Conformal cast plate with raised bevel and contrasting inset rim.
  function plate(outline,c,thick=.2,finish='alloy'){
    // Subdivide the perimeter so every edge hugs the curved skull.
    outline=outline.flatMap(([x,y],i)=>{
      const [u,v]=outline[(i+1)%outline.length],steps=Math.ceil(Math.hypot(u-x,v-y)/.49);
      return Array.from({length:steps},(_,j)=>[x+(u-x)*j/steps,y+(v-y)*j/steps])
    });
    const b=buffer(finish),n=outline.length;
    let x0=0,y0=0,area=0;
    outline.forEach(([x,y],i)=>{x0+=x/n;y0+=y/n;
      const [u,v]=outline[(i+1)%n];area+=x*v-u*y
    });
    const start=b.positions.length/3;
    const levels=[[1,-.21,.4],[1,thick*.62,.5],[.94,thick,1.15],[.82,thick,.95],[.51,thick,.98],[.2,thick*1.06,1.03]];
    levels.forEach(([k,d,light],row)=>{
      outline.forEach(([x,y],i)=>{
        const u=x0+(x-x0)*k,v=y0+(y-y0)*k;
        const id=vertex(b,V(u,v,front(u,v)+d),shade(c,light)),next=start+row*n+(i+1)%n;
        if(row)quad(b,id-n,next-n,next,id,area<0)
      })
    });
    const center=vertex(b,V(x0,y0,front(x0,y0)+thick*1.08),col(c)),l=center-n;
    for(let i=0;i<n;i++){
      const a=l+i,d=l+(i+1)%n;
      b.indices.push(center,area>0?a:d,area>0?d:a)
    }
  }
  return {buffers,buffer,vertex,quad,tube,oval,plate,...frame}
}

const curls=[
  [[3,4,10.7,1.68],[5.6,6.7,12,1.57],[8.3,8.5,9,1.1],[8.6,10.1,6.8,.6],[7.5,12.7,6,0]],
  [[3.3,3.8,10.6,1.9],[5.9,6.9,11,1.7],[8,9,8,1.25],[10.2,9,6,.8],[10.6,10.6,5,.49],[9.6,13.2,4.8,0]],
  [[3.1,4.4,10.8,2.12],[5.7,7.6,11,2.1],[8.8,9.5,8,1.88],[11.5,8.2,4,1.56],[12.5,4.6,3,1.32],[12.3,.1,5,1],[11.8,-.4,8,.76],[13.2,1.8,10,.43],[15.6,3.1,10.4,0]],
  [[3.2,3.6,11.1,1.5],[4.8,5.6,12.3,1.44],[6.8,8.4,10,1],[7.6,11.9,8,0]],
  [[3.2,3.3,10.9,1.89],[5,5.2,12.4,1.7],[7.8,8.3,10.8,1.3],[8.5,10.2,8,.88],[7.9,11.9,7,.44],[9,13.4,7,0]],
  [[2.7,4.3,10.6,1.82],[5.1,6.1,12.3,1.64],[7.1,9.2,10,1.07],[6.4,11.7,8,.55],[6.8,13.3,7,0]],
  [[3.1,4.4,11,1.94],[5.8,7.1,11.6,1.71],[8,9.3,9,1.44],[9.9,9.6,7,.91],[10,11,5.5,.52],[8.6,13.1,5,0]],
  [[3.2,4.3,11,2.06],[5.9,7.8,11.5,2.16],[9.4,10.5,8.4,1.88],[11.9,9,5,1.46],[13,5,3,1.15],[13.3,1.8,6,.86],[14.9,2.2,8.5,.57],[16.1,4.8,10,0]],
  [[3.3,4,11,1.6],[5.5,5.7,12,1.43],[7.3,8.8,9.8,1.2],[7,10.6,8,.69],[8.7,12.8,7.6,0]],
  [[3,4.1,11,2.16],[5.5,8.3,11,2.2],[9.1,10.7,8,1.86],[11.8,9.8,6,1.53],[12.5,5.8,4,1.29],[12.8,2.6,6,1.03],[14.8,2.5,8,.72],[17.6,6.4,10,0]]
];
function crown(d,kind,i,skin){
  const {tube,front}=d;
  const dragon=kind==='DRG',dryad=kind==='SYL';
  const horn=dragon?[0xb9af87,0x544638,0x952e35,0x423f46,0xc6983f,0x81904f,0x976e40,0x657e9c,0x343137,0x8e7762][i]:
    dryad?0xa28357:[0x77433e,0x5a6186,0x8e6987,0x484342,0x4f3834,0x653932,0x584d76,0x523831,0x353334,0x897050][i];
  for(const s of sides){
    let path=curls[i];
    if(dragon){
      const height=[14.8,14.3,11.5,15,14.6,11.9,15.1,11.6,14.4,15.1][i];
      const span=[8.8,10.1,7.2,8.6,9.1,8.2,11,7.9,9.4,10.4][i];
      path=[[3.55,4.9,10,1.62],[5.2,7.7,10.2,1.74],[span-.6,9.8,7,1.32],[span-.45,9.8+(height-9.8)*.57,5.3,.73],[span+(i%3===0?.65:-.6),height,4,0]];
    }else if(dryad){
      const h=[9,0,11.9,0,0,11,11,11.65,11.3,0][i];
      path=[[3.52,4.3,10.7,1.32],[4.95,6.2,11.5,1.45],[6.2,8.1,10,1],[6.55,h,9,.01]];
      if(i===0)path=path.map(([x,y,z,r])=>[x,y,z,r*.78])
    }
    const ram=path.length>=8;
    const pts=path.map(([x,y,z,r])=>[s*x,y,z,r]);
    tube(pts,mix(skin,horn,.87),mix(horn,0xead9b8,dragon?.37:.22),{ribs:ram?26:dryad?9:13,steps:ram?104:56,rings:20,flutes:5});
    const root=pts[0],step=pts[1];
    const ridges=dragon?4:3;
    for(let k=0;k<ridges;k++){
      const x=root[0]+s*(k-1)*.73,y=root[1]-.64+.42*k;
      tube([[x-s*.69,y-1.15,front(x-s*.69,y-1.15)-.12,.05],[x,y,front(x,y)-.25,.51],[step[0]+s*(k-1)*.7,step[1],step[2]+.72,.28],[pts[2][0],pts[2][1],pts[2][2],0]],shade(skin,.77),horn,{rings:8,steps:12})
    }
  }
}

function fins(d,i,skin,dragon){
  const {buffer,quad,vertex,tube}=d;
  const rim=shade(skin,1.43),web=dragon?mix(skin,0x251712,.38):[0xb98db5,0xdabe68,0xb9848b,0x6f568a,0xba7757,0xc295b1,0xad735b,0xaa7678,0x736079,0xab7757][i];
  const f=dragon?[1,.94,.75,.9,1,.7,1,.8,1,.88][i]:[1,1.04,.81,1,.7,1,1,.82,.98,.7][i];
  const rays=dragon?[[11,5.6],[9.7,3.1],[11.4,.8],[9.3,-1.2],[9.9,-3.1],[8.5,-5.5]]:[[11.3,5.1],[10.8,1.7],[11.55,-.2],[9.58,-1.8],[9.48,-4.5]];
  for(const s of sides){
    const point=(j,t)=>{
      const [x,y]=rays[j],h=1.4-j*4.5/(rays.length-1);
      return V(s*(5.7+(1.15+(x-6.85)*f)*t),h+(y*f-h)*t+.38*sin(t*Math.PI),6.6+1.35*sin(t*Math.PI)-t*(dragon?1.27:3.6))
    };
    const b=buffer('membrane');
    for(let j=0;j<rays.length;j++){
      const path=[];
      for(let k=0;k<=4;k++)path.push([...point(j,k/4).toArray(),(dragon?.68:.42)*(1-k/4)**.68]);
      tube(path,shade(skin,.65),rim,{steps:12,rings:8,flutes:3});
      if(!j||dragon&&[2,5,6,7,8].includes(i))continue;
      for(let a=0;a<=9;a++)for(let k=0;k<=8;k++){
        const f=k/8,bow=sin(Math.PI*f),t=a/9*(1-bow*.24),p=point(j-1,t).lerp(point(j,t),f);
        p.z-=.57*bow*t;
        const id=vertex(b,p,mix(skin,web,.14+t*(.43+.4*bow)));
        if(a&&k)quad(b,id-10,id-1,id,id-9,s>0)
      }
    }
    if(dragon)for(let k=0;k<3;k++){
      const y=-2-k*2,x=s*(5.65-.4*k);
      tube([[x,y,9.3,.91],[x+s*1.4,y-.2,10,.63],[x+s*(3.17-.4*k),y+1.1-k*.92,9,0]],shade(skin,.58),rim,{flutes:4})
    }
  }
  if(!dragon&&![1,5,8].includes(i))return;
  // Midline crest and overlapping cheek ridges.
  const height=dragon?11.8:11.53;
  tube([[0,1.3,12.8,.01],[0,3.9,13.17,.56],[0,6.2,12.38,.96],[0,9.1,9.48,1.15],[0,height,6.45,0]],shade(skin,.71),rim,{rings:10,steps:30,flutes:4,ribs:6});
  if(dragon)for(const s of sides){
    for(let k=0;k<3;k++){
      const x=s*(1.1+k*.37),y=.82+k*1.37;
      tube([[x,y,d.front(x,y)-.16,.13],[s*3,y+1,d.front(3,y+1)-.19,.74],[s*5.45,y+2.3,d.front(5.45,y+2.3),.67],[s*(7.2+.35*k),y+4,8.2,0]],shade(skin,.83),rim,{rings:8,flutes:4})
    }
    tube([[s*1.27,-6.8,12.5,.37],[s*1.8,-7.8,13,.61],[s*2,-10.4,12.8,0]],skin,rim,{rings:9,flutes:3})
  }
}

function dentition(d,kind,i){
  const {tube,front,lip}=d;
  const orc=kind==='ORC',undead=kind==='UND';
  if(orc&&[2,4].includes(i)||kind==='GOB'&&![2,8].includes(i)||kind==='VAM'&&![0,2,5,7].includes(i)||undead&&![1,2,4,6,7,9].includes(i))return;
  for(const s of sides){
    if(orc){
      const h=[1.04,1.55,0,1.36,0,2.16,2.75,1.92,2.41,1.73][i];
      const x=s*(1.99+.05*h),y=lip-.48,z=Math.max(front(x,y),front(x,lip));
      const r=.23+.107*h;
      tube([[x,y,z-.56,r*.6],[x+s*.15,y+.07,z+.21,r],[x+s*.17,y+.31*h,z+.52,r*.84],[x+s*.11,y+.63*h,z+.71,r*.53],[x-s*.32,y+h,z+.54,0]],0x9c754e,0xffedc3,{rings:12,steps:19,flutes:3});
    }else{
      const h=undead?.37:kind==='GOB'?.57:[2,7].includes(i)?1.32:.79;
      for(let j=0;j<(undead||kind==='GOB'||h>1?4:1);j++){
        const x=s*(j===0?1.42:(j-.5)*.397),y=lip+.17,z=Math.max(front(x,y),front(x,lip-.18));
        const w=j===0?h:undead?.36:.44,r=undead?.183:j?.16:.21;
        tube([[x,y,z-.27,r],[x,y-.1,z+.07,r],[x,y-.28,z+.16,r*.87],[x-s*.1,y-.15-w,z+.24,undead?.105:.005]],0xac8964,0xffefce,{steps:8,rings:8})
      }
    }
  }
}

// A folded cartilage shell, complete on both sides and recessed into the skull.
function beast(d,i,skin){
  const {buffer,quad,vertex,tube,front,lip}=d;
  const wolf=i===1||i===6,lion=i===2||i===7;
  const fur=[0xb48c59,0x777574,0xc89860,0xb79e81,0,0xb07c46,0x6e6a67,0xbc874e][i];
  const outer=mix(skin,fur,.76),tip=mix(fur,0x151414,wolf?.86:.57);
  const ear=wolf?[[3,7,6],[5.3,10.3,6.5],[8.3,13.7,5.9],[9.15,9.2,5],[8.5,5.7,5],[5.9,3.7,6]]:
    lion?[[3.6,6,7],[5.4,9.5,6.3],[8.1,10.1,6],[9.7,8.3,5],[9.2,5.5,4.6],[6.3,3.4,6]]:
    [[3.1,7,6],[6,9.45,6.6],[9.55,12.18,6.6],[9.35,8.9,5],[8.2,5.1,5],[5.4,3.53,6]];
  for(const s of sides){
    const b=buffer('membrane'),start=b.positions.length/3,n=32;
    const curve=new T.CatmullRomCurve3(ear.map(([x,y,z])=>V(x*s,y,z)),true,'catmullrom',lion?.65:.35);
    const rings=[
      [.02,-1.85,tip],[.55,-1.45,tip],[.89,-.84,mix(tip,outer,.38)],[1,.13,tip],
      [.96,.8,outer],[.86,1.38,mix(outer,0xfff2d6,.25)],[.76,1.2,mix(outer,0xe9d0bc,.38)],
      [.66,.68,wolf?0xae9982:0xb87560],[.55,.2,wolf?0x69554f:0x965347],[.4,-.14,0x603733],[.19,-.38,0x402322],[.01,-.41,0x36231e]
    ];
    const mid=V(6.88*s,wolf?8.24:7.52,6.5);
    rings.forEach(([scale,curl,c],j)=>{
      for(let k=0;k<n;k++){
        const p=curve.getPoint(k/n).sub(mid).multiplyScalar(scale).add(mid);
        p.z+=curl-.42*(p.y-mid.y)/4;
        const id=vertex(b,p,shade(c,.87+.13*sin(12*k+3*p.y)));
        const next=start+j*n+(k+1)%n;
        if(j)quad(b,id-n,next-n,next,id,s>0)
      }
    });
    for(let k=0;k<13;k++){
      const p=curve.getPoint(.59+k*.017).lerp(mid,.18);
      tube([[p.x,p.y,p.z+.65,.18],[p.x-.36*s,p.y+.31,p.z+1,.14],[p.x-s*(.71+.36*sin(k*13)),p.y+.83+.43*cos(k*2),p.z+1.42,0]],outer,0xecdcc8,{rings:5,steps:4})
    }
    if(wolf)for(let k=0;k<21;k++){
      const y=1.45-k*.28,z=7.52+sin(k*4)*.67;
      tube([[s*4.8,y,z-1.45,.74],[s*6.48,y-.3,z+.1,.54],[s*(8.2+.87*sin(12*k)),y-2.14+.67*cos(k*5),z+.27,0]],outer,k%3?tip:0xd8d5bc,{rings:6,steps:5,flat:.57})
    }
    // Whisker pads and individual tapered vibrissae.
    for(let k=0;k<9;k++){
      const x=s*(1.34+.54*(k%3)),y=lip+.76-.23*Math.floor(k/3),z=front(x,y);
      const dy=(k-4)*.49;
      tube([[x,y,z-.14,.04],[x+s*1.45,y+dy*.39,z+.54,.032],[x+s*4.39,y+dy*.84-.13,z+.6,.023],[x+s*(6.85+.93*cos(k*3)),y+dy-.85,z-.48,.004]],0x584039,0xe3d7c1,{steps:9,rings:5})
    }
  }
}

function machinery(d,clock,i){
  const {front,tube,plate,oval}=d;
  const gold=0xc49b54,silver=0xb4babd,steel=0x62656a,dark=0x2c2d32;
  const metal=clock?[gold,0x9e7149,steel,gold,0x887557,gold,0x87705a,steel,silver,0x635344][i]:i===2||i===7?0xdce1e3:silver;
  const edge=clock?(i%2?0xe1b572:0xad8057):steel;
  if(clock&&i===9)return;
  function disc(x,y,z,r,depth,c,finish='alloy'){
    tube([[x,y,z,r*.91],[x,y,z+.15*depth,r],[x,y,z+.82*depth,r],[x,y,z+depth,r*.94]],c,c,{steps:3,rings:r>.45?32:10,finish})
  }
  const rivet=(x,y,c=edge)=>disc(x,y,front(x,y)+.07,.116,.205,c);
  const half=!clock&&i===6,optic=half||clock&&(i===2||i===5);
  if(optic){
    const x=2.86,y=0,z=Math.max(front(x,y),front(x,y+1),12.5),r=half?1.53:1.97;
    const c=half?0xfb2d16:i===2?0x67bfaf:0x43d9fa;
    disc(x,y,z-.96,r,1.55,dark);
    disc(x,y,z+.29,r*.96,.49,metal);
    disc(x,y,z+.77,r*.85,.19,edge);
    disc(x,y,z+.91,r*.77,.13,0x1d2329);
    disc(x,y,z+1.03,r*.58,.12,0x49555b);
    oval([x,y,z+1.09],[r*.54,r*.54,.45],shade(c,.58),'lens',0,32);
    oval([x,y,z+1.43],[r*.28,r*.28,.17],c,'light');
    oval([x-.23*r,y+.27*r,z+1.46],[.108,.108,.11],0xf8f7e8,'light');
    for(let j=0;j<12;j++){
      const a=tau*j/12;
      disc(x+cos(a)*r*.89,y+sin(a)*r*.89,z+.75,.092,.1,steel)
    }
  }
  const basic=!clock&&(i===4||i===9);
  if(!basic&&!half){
    plate([[-2.5,7.6],[2.5,7.6],[2.1,5.1],[1.33,4.25],[-1.33,4.25],[-2.1,5.1]],metal,.16);
    for(const s of sides)rivet(1.72*s,5.58)
  }
  for(const s of half?[1]:sides){
    const mirror=shape=>shape.map(([x,y])=>[s*x,y]);
    if(!basic){
      plate(mirror([[2.8,7.22],[4.7,6.2],[5.58,4.45],[5.76,1.7],[4.85,1.25],[4.29,3.47],[2.49,4.85]]),metal,.17);
      rivet(s*4.69,4.01);
      plate(mirror([[4.81,-.74],[5.52,-.43],[5.21,-3.9],[3.91,-5.33],[3.16,-4.24],[4.11,-2.53]]),i%2?metal:edge,.19);
      rivet(s*4.55,-3.43);
      if(clock&&i>4||half){
        plate(mirror([[3.45,-5.65],[4.73,-5.01],[3.97,-6.91],[2.02,-8.31],[1.89,-7.6]]),metal,.24)
      }
    }
    if(half||basic&&!clock||clock&&i>4||!clock&&i===1){
      const z=basic?8.8:5.88,x=s*(basic?6:6.94),y=basic?4.2:-.51,r=basic?.59:1.4;
      for(const [a,b,w,c] of [[-1.25,.42,r,dark],[.4,.66,r*.88,metal],[.66,.74,r*.66,edge],[.74,.79,r*.5,dark]]){
        tube([[x+a*s,y,z,w],[x+b*s,y,z,w]],c,c,{steps:3,rings:20,finish:'alloy'})
      }
    }
    if(clock&&(i===3||i===8)){
      const line=[];
      for(let k=0;k<20;k++){
        const t=k/19,a=-Math.PI*.62+tau*1.38*t,r=1.76-1.65*t;
        const x=s*(2.43+cos(a)*r),y=3.1+sin(a)*r;
        line.push([x,y,front(x,y)+.13,.094-.061*t])
      }
      tube(line,gold,0xd7b074,{steps:36,rings:6,finish:'alloy'})
    }
  }
  if(half||clock&&i>4)plate([[-1.54,-7.38],[1.54,-7.38],[1.77,-8.54],[1.08,-9.06],[-1.08,-9.06],[-1.77,-8.54]],metal,.3)
}

function build(d,head,helmet,custom){
  const kind=head.code.split('-')[0],i=head.col;
  const skin=new T.Color().setRGB(...head.rgb,T.SRGBColorSpace);
  if(['ORC','VAM','GOB','UND'].includes(kind))dentition(d,kind,i);
  if(helmet)return;
  if(!custom&&(kind==='DRG'||kind==='TIE'||kind==='SYL'&&[0,2,5,6,7,8].includes(i)))crown(d,kind,i,skin);
  if(kind==='DRG'||kind==='AQU')fins(d,i,skin,kind==='DRG');
  if(kind==='BST'&&[0,1,2,3,5,6,7].includes(i))beast(d,i,skin);
  if(kind==='CLK'||kind==='SCI'&&[1,2,4,6,7,9].includes(i))machinery(d,kind==='CLK',i);
}

export function createHeadpieces(g,profile){
  const skin=g.parts.find(p=>p.material.name==='Skin'),skeleton=skin.skeleton;
  const bone=skeleton.getBoneByName('head');
  const group=new T.Group();
  group.name='HeadAnatomy';
  group.matrix.copy(skeleton.boneInverses[skeleton.bones.indexOf(bone)]).multiply(skin.bindMatrix);
  group.matrixAutoUpdate=false;
  bone.add(group);
  const refit=surface(skin,profile);
  const env=g.parts.find(p=>p.material.envMap)?.material.envMap;
  let key='',triangles=0,positions=new Float32Array(),cameraScale=1;
  function clear(){
    for(const m of group.children){m.geometry.dispose();m.material.dispose()}
    group.clear();triangles=0;positions=new Float32Array();cameraScale=1;key=''
  }
  function setWire(wire){for(const m of group.children)m.material.wireframe=wire}
  function update(head,wire=false,helmet=false,custom=false){
    if(!head||head.sheet<3){if(key)clear();return}
    const next=[head.id,!!helmet,!!custom,...skin.morphTargetInfluences].join(',');
    if(next===key){setWire(wire);return}
    clear();key=next;
    if(!/^(ORC|GOB|TIE|VAM|UND|DRG|BST|AQU|SCI|SYL|CLK)-/.test(head.code))return;
    const d=sculpt(refit());build(d,head,helmet,custom);
    let size=0;
    for(const [finish,b] of d.buffers){
      if(!b.indices.length)continue;
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(b.positions,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(b.colors,3));
      geo.setIndex(b.indices);geo.computeVertexNormals();
      const hard=finish==='alloy',glass=finish==='lens',lit=finish==='light';
      const mat=lit?new T.MeshBasicMaterial({vertexColors:true,wireframe:wire}):
        new T.MeshStandardMaterial({vertexColors:true,wireframe:wire,roughness:hard?.36:glass?.13:.64,
          metalness:hard?.62:glass?.24:.035,side:finish==='membrane'?T.DoubleSide:T.FrontSide,
          envMap:env??null,envMapIntensity:hard?.61:.25});
      const mesh=new T.Mesh(geo,mat);
      mesh.name=head.id+'_'+finish;mesh.castShadow=!lit;mesh.receiveShadow=!lit;
      group.add(mesh);triangles+=b.indices.length/3;size+=b.positions.length
    }
    positions=new Float32Array(size);let offset=0;
    for(const m of group.children){
      const arr=m.geometry.attributes.position.array;
      positions.set(arr,offset);offset+=arr.length
    }
    if(!helmet&&head.code.startsWith('TIE-')&&[2,7,9].includes(head.col))cameraScale=1.16;
    else if(!helmet&&head.code.startsWith('DRG-'))cameraScale=1.08
  }
  return {update,setWire,dispose(){clear();group.removeFromParent()},
    get triangles(){return triangles},get positions(){return positions},get cameraScale(){return cameraScale}}
}
