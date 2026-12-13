/**
 * The forge collection. All measurements are in bind-space centimetres.
 * Separate front and back contours account for the two base physiques.
 * The design tables below describe platework, trim, lining, inlay and cabochon.
 */
import * as T from 'three';
const swatches=[
 '99a3af e1bb71 4c342b 646e7c f9d79c',
 '46634b bac8bb 4e382e 304738 93d885',
 '42414f 92919d 321f2b 24232f c53135',
 '81838b b19069 50362b 9f8e77 d29c58',
 '596471 929caa 232931 313c46 4ef3f6',
 'bd8144 ebbe76 573527 865637 72c1d4',
 'dbc495 f3e0bd 632e32 532e2a d64439',
 '393451 9077ae 211e35 514779 9685ff',
 '525465 ddb975 312733 363849 e4c27c',
 'af7445 e3b879 662e2e 74302e dba351',
 'a7adb7 d5b483 593c2e 922d36 eed794',
 'a2acb6 d9ba7d 584237 657080 c7a663',
 '62616a e7ba6e 6a362f 8e2730 fac563',
 '37333d bcb9bb 38252e 982139 ed163f',
 'a8b0bb e5e8ed 285452 137d70 33e5c5'
];
const {sin,cos,PI,abs,max,min,sqrt,sign}=Math, TAU=PI*2;
const mix=(a,b,t)=>a+(b-a)*t, clamp=t=>min(1,max(0,t)),
      power=(a,b)=>sign(a)*abs(a)**b,
      path=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n,i)),
      sides=[-1,1], V=(x,y,z)=>new T.Vector3(x,y,z), vec=p=>V(...p),
      blend=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t)),
      shift=(p,x,y,z)=>[p[0]+x,p[1]+y,p[2]+z],
      transform=(p)=>p;
function section(rows,y){
  let i=1;
  while(i<rows.length-1 && rows[i][0]<y)i++;
  const a=rows[i-1],b=rows[i];
  return blend(a,b,clamp((y-a[0])/(b[0]-a[0])));
}
// Cross-sections use [height,half-width,rear,front,centre-x].
const femaleTorso=[
 [59,21,-5.3,16],[67,21.2,-7,17.1],[75,21.2,-11.5,16.4],[81,20.5,-12,16.2],
 [88,18.5,-11.1,16.6],[91,17.9,-9.4,16.8],[96,15.7,-5.4,16.5],[101,14.6,-4.6,16.3],
 [106,15.3,-6,18],[112,16.9,-7.7,18.9],[116,17.8,-9,19.85],[121,17.9,-10,18.5],
 [125,18,-10.1,15.7],[130,17.5,-9.1,11.7],[133,15.3,-8.2,9.7],[135,11.1,-5.6,9],
 [137.5,7.7,-4.1,9.6]
];
const maleTorso=[
 [67,23,-9,15.6],[78,22.7,-10,15.5],[87,21.2,-13.1,15.4],[92,19.8,-13.2,16.5],
 [99,18.3,-11.9,16.4],[105,17.4,-9.8,16.8],[110,17.1,-9.6,16.8],[116,18.4,-10.6,17],
 [121,19.2,-11.4,17.5],[127,20.7,-12,18.6],[132,20.5,-12.7,17.8],[137,20.1,-12.2,14.9],
 [142,19.6,-10.8,11.9],[145,17.4,-9.1,10.9],[147.6,13.7,-6.6,11],[150,8.7,-4.7,11.1]
];
const femaleLeg=[
 [5.2,4.6,-2.2,10,16.8],[10,4.55,-2.2,8.45,16.6],[16,4.55,-2.7,7.5,16.35],
 [22,5.25,-4.36,8.05,15.9],[30,7.1,-5.36,9.32,15.6],[36,7,-5.26,9.3,15.05],
 [40,6.8,-3.9,10.1,14.3],[44.6,7.2,-2.65,12.2,13.45],[49,7.1,-2.31,13.42,12.3],
 [54,7.65,-3,14.4,11.45],[60,9.2,-4.72,15.4,10.5],[66,10.5,-5.8,16.45,10.15],
 [72,11.1,-9,16.4,9.65],[80,11,-11.85,15.7,9.25]
];
const maleLeg=[
 [5.2,5,-6.2,10,20.3],[11,5,-5.6,8.25,20.1],[16,4.98,-5.1,6.85,19.72],
 [24,5.78,-6.2,6.55,18.8],[30,6.99,-7.52,6.8,18.25],[38,7.7,-8.1,7.7,17.3],
 [44,7.3,-8.05,8.32,16.8],[50.5,7.36,-6.6,10.3,15.1],[56,7.8,-5.3,11.56,14],
 [62,8.63,-5.89,12.1,13.1],[67,10.3,-7.89,14.4,12.1],[75,11.45,-8.9,15.28,11.15],
 [81,11.98,-10.5,15.04,10.3],[89,11.5,-12.92,15.8,9.6]
];
export function buildArmor(code,profile='Female'){
  const id=Number(code.slice(4)), f=profile==='Female';
  if(!swatches[id-1]||!['Female','Male'].includes(profile))throw Error('Unknown armor or base '+code+' '+profile);
  const is=(...ids)=>ids.includes(id);
  const [steel,trim,hide,inlay,jewel]=swatches[id-1].split(' ').map(x=>Number.parseInt(x,16));
  const iron=0x292a31, black=0x11141c, light=0xe3d8bd,
        dark=is(3,8,14), val=is(9,13), tech=is(5), bone=is(7), abyss=is(8),
        nature=is(2,15), lightKit=is(9,10,13,14,15), rim=tech?iron:trim;
  const suit=new T.Group();suit.name=code;
  const regions='head shoulders chest forearms hands waist thighs shins feet'.split(' ');
  const buffers=regions.map(name=>{
    const g=new T.Group();g.name=name;suit.add(g);return new Map();
  });
  let current=0, place=transform, mirror=false;
  function region(n,frame=transform,s=1){
    current=n;
    place=s<0?p=>{const [x,y,z]=frame(p);return [-x,y,z]}:frame;
    mirror=s<0;
  }
  const materials={
    metal:[bone?.12:.64,bone?.62:.37], textile:[.035,.83], gem:[.24,.23]
  };
  function buffer(kind){
    const data=buffers[current];
    if(!data.has(kind))data.set(kind,{pos:[],col:[],tri:[]});
    return data.get(kind);
  }
  const colors=new Map();
  const tint=c=>{if(!colors.has(c))colors.set(c,new T.Color(c));return colors.get(c)};
  // Reuse one indexed batch per physical finish within each removable piece.
  function surface(c,uCount,vCount,fn,loop=false,kind='metal',reverse=false,shade){
    const {pos,col,tri}=buffer(kind),base=pos.length/3,w=uCount+(loop?0:1);
    const cc=tint(c);
    for(let j=0;j<=vCount;j++){
      const v=j/vCount;
      for(let i=0;i<w;i++){
        const u=i/uCount,p=fn(u,v,i,j),q=place(p);
        const a=shade?shade(u,v,i,j):1;
        pos.push(...q);col.push(cc.r*a,cc.g*a,cc.b*a);
        if(j && i<uCount){
          const x=base+(j-1)*w+i, y=base+(j-1)*w+(i+1)%w;
          if(reverse!==mirror)tri.push(x,y+w,y,x,x+w,y+w);
          else tri.push(x,y,y+w,x,y+w,x+w);
        }
      }
    }
  }
  function finish(){
    buffers.forEach((data,i)=>data.forEach(({pos,col,tri},kind)=>{
      const g=new T.BufferGeometry(),[metalness,roughness]=materials[kind];
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('color',new T.Float32BufferAttribute(col,3));
      g.setIndex(tri);g.computeVertexNormals();
      const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,metalness,roughness});
      if(kind==='gem'){mat.emissive.setHex(jewel);mat.emissiveIntensity=is(5,8)?.72:.21}
      mat.name=code+'_'+kind;
      const m=new T.Mesh(g,mat);m.name=regions[i]+'_'+kind;suit.children[i].add(m);
    }));
    return suit;
  }
  // Bent swept pipe with a parallel transported frame. Radii may vary by knot.
  function pipe(points,r,c,n=6,kind='metal',flatten=1){
    n=Math.max(3,Math.round(n*.66));
    let side=V(0,0,1);
    const p=points.map(vec);
    const frames=p.map((pt,i)=>{
      const d=p[min(i+1,p.length-1)].clone().sub(p[max(0,i-1)]).normalize();
      if(abs(side.dot(d))>.99)side=abs(d.x)<.93?V(1,0,0):V(0,1,0);
      const x=side.clone().cross(d).normalize();
      side=d.clone().cross(x).normalize();
      return [x,side,Array.isArray(r)?r[i]:r];
    });
    surface(c,n,p.length-1,(u,v,i,j)=>{
      const [x,z,rr]=frames[j],a=u*TAU;
      return p[j].clone().addScaledVector(x,sin(a)*rr).addScaledVector(z,cos(a)*rr*flatten).toArray();
    },true,kind,false,(u,v)=>.84+.16*cos(u*TAU));
  }
  function orb([x,y,z],rx,ry,rz,c,n=10,m=6,kind='metal'){
    n=max(5,Math.round(n*.74));m=max(3,Math.round(m*.72));
    surface(c,n,m,(u,v)=>{
      const a=u*TAU,b=(v-.5)*(PI-.006);
      return [x+rx*sin(a)*cos(b),y+ry*sin(b),z+rz*cos(a)*cos(b)];
    },true,kind,false,(u,v)=>.74+v*.28);
  }
  function gem(p,r,tall=1,c=jewel){
    orb(p,r*1.24,r*1.24*tall,r*.62,trim,8,4);
    orb(shift(p,0,0,.38*r),r,r*tall,.73*r,c,7,4,'gem');
  }
  // A folded leaf or blade with a raised midrib.
  function leaf(p,q,width,c,rise=0,curl=0,kind='metal'){
    const d=vec(q).sub(vec(p)), len=max(.01,Math.hypot(d.x,d.y)),dx=-d.y/len,dY=d.x/len;
    surface(c,4,4,(u,v)=>{
      const h=sin(v*PI),w=(.008+h**.7)*(1.3-.67*v)*width;
      const t=(1-2*u)*w+curl*h;
      return shift(blend(p,q,v),dx*t,dY*t,(.85-abs(u-.5))*w*.73+rise*h);
    },false,kind,false,u=>[.53,1.1,1.25,.79,.64][Math.round(4*u)]);
  }
  function spike(p,q,width,c,curve=[0,0,0],kind='metal'){
    pipe([p,shift(blend(p,q,.33),...curve),shift(blend(p,q,.67),...curve),q],
      [width,width*.78,width*.41,.025],c,8,kind);
  }
  // Loft a ring from a sampled contour. A local offset thickens its bevel.
  function contour(table,a,y,pad=0,exp=.88){
    const [,rx,back,front,x=0]=section(table,y), ca=cos(a);
    return [x+power(sin(a),exp)*(rx+pad),y,(front+back)/2+power(ca,exp)*((front-back)/2+pad)];
  }
  const body=(a,y,d=0)=>contour(f?femaleTorso:maleTorso,a,y,d,.85),
        leg=(a,y,d=0)=>contour(f?femaleLeg:maleLeg,a,y,d,.9);
  const hAt=(h,a)=>typeof h==='function'?h(a):h;
  function plating(at,y0,y1,c,pad=0,n=24,rows=5,kind='metal',start=-PI,end=PI){
    n=max(5,Math.round(n*.77));
    if(end-start>=TAU-.001)n=Math.round(n/2)*2;
    rows=max(1,Math.round(rows*.67));
    const loop=end-start>=TAU-.001;
    surface(c,n,rows+2,(u,v,i,j)=>{
      const a=mix(start,end,u),a0=hAt(y0,a),a1=hAt(y1,a),d=min(.34,(a1-a0)*.17);
      const y=!j?a0:j===rows+2?a1:mix(a0+d,a1-d,(j-1)/rows);
      return at(a,y,pad+(!j||j===rows+2?-.4:0));
    },loop,kind,false,(u,v,i,j)=>!j?.5:j===1?.77:j===rows+2?1.18:.96);
  }
  function edge(at,h,c=trim,pad=.1,r=.33,n=24,start=-PI,end=PI,kind='metal'){
    pipe(path(2*Math.round(n*.395),t=>{const a=mix(start,end,t);return at(a,hAt(h,a),pad)}),r,c,5,kind);
  }
  function studs(at,h,d=.1,c=trim,rad=.4,num=12){
    for(let i=0;i<num;i++)orb(at(TAU*(i+.5)/num,h,d),rad,rad,rad,c,6,3);
  }
  function emblem(p,r,c=trim,geared=false){
    const [x,y,z]=p;
    for(const [k,rr,col] of [[0,r,iron],[.24,r*.92,c],[.49,r*.72,hide],[.73,r*.48,c]])
      orb([x,y,z+k],rr,rr,.76,col,14,4);
    const N=geared?12:8;
    for(let i=0;i<N;i++){
      const a=i*TAU/N;
      const ray=(rr,d)=>shift(p,sin(a)*rr*r,cos(a)*rr*r,d);
      if(geared)pipe([ray(.87,.2),ray(1.15,.2),ray(1.16,.2)],[r*.14,r*.14,.02],trim,5);
      else leaf(ray(.19,1.27),ray(i%2?.8:1.04,.87),r*.14,c);
    }
    orb(shift(p,0,0,1.36),.23*r,.23*r,.49,jewel,7,4,'gem');
  }
  function skull(p,r){
    const point=(x,y,z)=>shift(p,r*x,r*y,r*z);
    orb(point(0,.19,0),r,.96*r,.69*r,steel,12,6);
    orb(point(0,-.53,.1),r*.68,r*.65,r*.57,steel,10,5);
    for(const s of sides){
      orb(point(.4*s,0,.59),r*.34,r*.245,r*.145,black,9,4,'textile');
      leaf(point(.07*s,.125,.78),point(.85*s,.53,.45),r*.15,trim);
      for(let j=0;j<3;j++)orb(point((.073+.146*j)*s,-.84,.59),r*.064,r*.16,r*.09,trim,5,3);
    }
    orb(point(0,-.34,.645),r*.13,r*.2,r*.09,black,5,4,'textile');
  }
  const neck=f?136.7:149.8, waist=f?91:101.2, chest=f?116:127.2,
        knee=f?44.6:50.5, hip=f?80:89, scale=f?1:1.09;
  // Helmets use the brow as their origin. The crown and face guard are
  // independent lofts to preserve a real eye opening in the open-faced sets.
  const eye=f?147.85:161.2,hz=f?4.55:5.35, hs=f?1:1.072;
  region(0,([x,y,z])=>[x*hs,eye+y*hs,hz+z*hs]);
  const helmRows=[[-12,7.9,-6,10.7],[-9,8.7,-7.9,12.5],[-4,9.4,-10,13.12],
    [0,9.57,-10.4,11.85],[2.8,9.53,-10.57,11.47],[6,8.7,-9.5,10.65],
    [9.3,6.42,-7.34,8.5],[11.45,3.8,-4.56,5.35],[12.38,.125,-.15,.19]];
  const dome=(a,y,d=0)=>contour(helmRows,a,y,d,tech?.72:.91);
  const open=is(2,4,9,10,13),tiara=is(14,15);
  const brow=a=>.7+1.68*abs(sin(a))+.32*(1-cos(a));
  if(!tiara){
    plating(dome,brow,12.37,steel,0,24,10);
    if(open){
      plating(dome,a=>-10.9+3.7*(1-cos(a)),a=>brow(a)+.2,steel,0,20,6,'metal',.79,TAU-.79);
      for(const s of sides){
        const cheek=[[8.75*s,2.3,5.45],[9.13*s,-5.7,6.9],[5.91*s,-11.9,10.6]];
        pipe(cheek,[2.3,2.6,.06],steel,9,'metal',.75);
        pipe(cheek.map(p=>shift(p,-1*s,0,1.4)),[.47,.41,.04],trim,6);
      }
    } else {
      plating(dome,a=>-11.35+2.94*(1-cos(a)),a=>brow(a)+.3,black,-.26,24,7,'textile');
      const low=a=>-12.1+3.35*(1-cos(a)),top=a=>-1.3+2.3*abs(sin(a));
      plating(dome,low,top,steel,.25,24,7);
      edge(dome,low,rim,.32,.36);
      edge(dome,top,rim,.4,.38);
      if(is(1,3,11,12)){
        for(const s of sides){
          for(let j=0;j<4;j++){
            const a=s*(.21+j*.16);
            pipe(path(5,t=>dome(a,-3.11-t*(5.6-j*.73),.55)),[.025,.32,.34,.32,.3,.02],black,6,'textile');
          }
        }
        pipe(path(9,t=>dome(0,mix(-12.2,-1.3,t),.5)),.51,rim);
      }
    }
    edge(dome,brow,rim,.16,.49);
    if(!is(5,7,8)){
      const pathCrest=path(18,t=>[0,1.02+11.64*sin(t*PI),.42+11.23*cos(t*PI)]);
      pipe(pathCrest,.72,trim,7);
      for(const s of sides)pipe(pathCrest.map(p=>shift(p,s*.9,-.3,0)),.29,steel,5);
    }
    if(is(1,2,4,9,10,12,13)){
      for(const s of sides){
        for(let j=0;j<3;j++){
          const a=.12+j*.32;
          leaf(dome(s*a,brow(a)+.25,.55),dome(s*(a+.4),5.8-j*.45,.52),.86,trim,.46,.31*s);
        }
      }
      leaf([0,.4,12.1],[0,9.8,9.04],1.58,trim,1.15);
    }
    if(is(3,8,12)){
      for(let j=0;j<5;j++){
        const q=j*.43,p=[0,1.2+11.2*cos(q),.25-10.41*sin(q)];
        spike(p,shift(p,0,3.74-j*.7,-2.4),1.41,steel);
      }
    }
  }else{
    plating(dome,brow,a=>brow(a)+1.52,iron,.21,28,2);
    edge(dome,brow,trim,.41,.34);edge(dome,a=>brow(a)+1.59,trim,.31,.3);
    for(const s of sides){
      for(let i=0;i<3;i++){
        const p=dome(s*i*.34,1+i*.48,.57),q=dome(s*(i*.39+.51),5+i*.68,.84);
        leaf(p,q,1.1,trim,.63,.56*s);
      }
      pipe([dome(s*1.41,3.35,.16),[9.81*s,.35,4.5],[8.75*s,-6.1,5.1]],[.72,.42,.04],trim);
      gem([9.2*s,.44,5.2],.72,1.33);
    }
    for(const s of sides)pipe([[0,.12,12.19],[2.46*s,3.69,11.91],[0,8.38,10.2]],[.2,.52,.057],trim,6);
    gem([0,3.88,11.98],1.44,1.63);
  }
  if(is(2,4,10)){
    leaf([0,-5.12,11.36],[0,3.18,11.72],1.17,trim);
    if(id===4)studs(dome,3.34,.16,trim,.34,15);
  }
  if(val||id===15){
    for(const s of sides){
      const count=val?6:3;
      for(let j=0;j<count;j++){
        const p=[8.57*s,.51-j*.67,4.96-j*.86];
        const q=[(val?13.54+j*.48:12.9+j*.44)*s,(val?16.1:8.27)-j*2.71,-1.94-j*1.58];
        leaf(p,q,1.68, j%2?steel:trim,0,s*1.1);
        pipe([p,shift(blend(p,q,.56),-s,0,1.05),q],[.3,.28,.012],trim,5);
      }
      emblem([s*8.73,.26,5.32],1.57);
    }
    if(val)gem([0,3.5,11.37],1,1.56);
  }
  if(id===10){
    for(let j=0;j<24;j++){
      const a=j/23*2.28-.31;
      const crest=r=>[0,1.51+r*cos(a),.17-r*sin(a)];
      pipe([crest(10.52),crest(12.32),crest(17.52+.91*sin(a*1.5))],[.96,1.35,1.01],
        j%2?hide:0x392124,6,'textile');
    }
  }
  if(is(3,7,8,14)){
    for(const s of sides){
      const horn=[[6.81*s,4.02,2.9],[9.65*s,6.27,2.13],[12.87*s,9.8,1.59],
        [13.25*s,12.71,.41],[11.5*s,16.43,-.72],[10.43*s,19.22,-.6],[11.98*s,22.1,.81]];
      const radii=[3.15,2.69,2.09,1.78,1.28,.78,.026];
      if(id===3){horn.splice(4,3,[11.4*s,17.95,.91]);radii.splice(4,3,.025)}
      pipe(horn,radii,bone?0x8b6d54:steel,11);
      for(let i=0;i<horn.length-2;i++){
        const p=horn[i],q=horn[i+1],r=radii[i];
        pipe([p,blend(p,q,.23),blend(p,q,.37)],[r*.96,r*1.08,r*.92],i<1?trim:bone?0xb69a75:inlay,11);
      }
      if(abyss){
        spike([7.2*s,-.78,4],[16.11*s,7,-3.4],2.71,steel,[1*s,-1.54,.3]);
        spike([7.4*s,-5.1,6.8],[14.83*s,-2.11,3],1.81,trim);
      }
    }
  }
  if(id===3||abyss){
    for(const s of sides){
      leaf([0,-.11,12.54],[10.41*s,6.19,4.53],2.07,steel,1.36,.55*s);
      leaf([.31*s,-12.8,12.37],[8.65*s,-.19,8.67],1.77,steel,2.12,-s*.58);
      if(abyss)for(const j of [-1,1]){
        const a=[2.1*s,j*2.71-.25,12.61],b=[7.6*s,j*2.82+2.83,8.64];
        leaf(a,b,1.8,black,1.19);
        leaf(shift(a,0,0,.71),shift(b,0,0,.72),1.16,jewel,1.13,0,'gem');
      }
    }
    leaf([0,-12.7,12.3],[0,12.4,7.35],1.44,steel,3.9);
  }
  if(bone){
    skull([0,-3.59,10.37],8.64);
    for(const s of sides)spike([s*7,-5.62,9.72],[7.83*s,-11.3,8.64],1.35,trim);
  }
  if(tech){
    for(const s of sides){
      const optic=[[0,-.76,12.78],[4.2*s,.28,12.34],[7.59*s,1.72,9],[9.25*s,2,5]];
      pipe(optic,[2.31,2.25,1.55,.21],black,7,'textile',.59);
      pipe(optic.map(p=>shift(p,0,0,1.29)),[1.05,.96,.55,.04],jewel,6,'gem',.39);
      leaf([1.19*s,-11.33,12.28],[8.32*s,-1.05,9.55],2.24,iron,1.89);
      orb([9.1*s,-.22,.66],1.63,4.56,3.71,iron,9,5);
    }
  }
  if(id===6){
    studs(dome,3.7,.25,trim,.45,16);
    for(const s of sides){
      const p=[4.1*s,.2,11.72];
      orb(p,4.32,4.46,2.11,iron);orb(shift(p,0,0,1.66),3.97,4.04,1.52,trim);
      orb(shift(p,0,0,2.4),3.03,3.07,1.41,0x284453,12,6);
      orb(shift(p,-.8,.91,3.67),.73,.69,.34,0xcefbff,7,4,'gem');
      emblem([8.79*s,-.12,4.4],2.32,trim,true);
    }
    for(let i=-2;i<=2;i++)
      pipe(path(4,t=>dome(.19*i,-4.14-4.23*t+.3*abs(i),.57)),[.14,.51,.51,.51,.14],black,6,'textile');
  }

  // A front or rear panel follows the chest's compound curvature. Contour
  // offsets and relief keep ornament above the actual metal at every height.
  region(2);
  const upper=chest+8.7, lower=chest-7.8, high=a=>neck-.55-3.75*max(cos(a),0)**2;
  const halfKit=is(13,15),start=halfKit?lower-1.28:waist-.6;
  const lowV=a=>start-(lightKit?2.12:1)*abs(cos(a))**7;
  const ribCage=bone||abyss;
  plating(body,lowV,high, ribCage?hide:is(10,14)?inlay:tech?iron:steel,0,32,18,ribCage?'textile':'metal');
  edge(body,lowV,rim,.12,.48,32);
  edge(body,high,rim,.14,.47,32);
  const mapBody=(a,y,d=0)=>body(a,y,d);
  function piping(at,points,r,c=trim,d=.47,kind='metal'){
    const knots=[];
    for(let j=1;j<points.length;j++){
      const [a,y]=points[j-1],[b,z]=points[j],n=Math.ceil(max(abs(a-b)*9,abs(y-z)*.29,1));
      for(let k=j===1?0:1;k<=n;k++)knots.push(at(mix(a,b,k/n),mix(y,z,k/n),d));
    }
    pipe(knots,r,c,5,kind);
  }
  function ribbon(at,p,q,w,c,d=.55){
    const n=9;
    const fn=(u,v)=>at(mix(p[0],q[0],v)+(u-.5)*w,mix(p[1],q[1],v),d);
    surface(c,3,n,fn,false,'textile');
    for(const u of [0,1])pipe(path(n,v=>fn(u,v)),.16,trim,4);
  }
  function fishScale(at,a,y,da,h,c,offset){
    const pts=(u,v)=>at(a+(u-.5)*da*(.04+.96*v**.44),y+(v-.5)*h,offset+(1-v)*.78+.18*(1-abs(2*u-1)));
    surface(c,3,2,pts,false,'metal',false,(u,v)=>!v?.6:u===0||u===1?.62:.97);
  }
  if(is(1,3,5,6,11,12)){
    // Lames overlap downward toward the belt.
    const first=waist-.48, count=tech?3:4;
    for(let i=0;i<count;i++){
      const base=mix(first,lower,i/count),next=mix(first,lower,(i+1)/count);
      const v=a=>base+(id===3?-1:1)*(1.6+1.8*i/count)*max(0,cos(a))**5;
      plating(body,v,a=>v(a)+next-base+.36,i%2?steel:is(3,5)?inlay:steel,.66+.17*i,24,2);
      edge(body,v,tech?black:id===3?inlay:iron,.65+.17*i,.26);
    }
  }
  if(!lightKit&&!ribCage&&!is(4,11)){
    const bottom=a=>lower-2.41+(id===3?-4.74:4.45)*abs(cos(a))**5;
    plating(body,bottom,a=>high(a)-.71,steel,1.25,32,10);
    edge(body,bottom,rim,1.32,.5,32);
    const collar=a=>neck-6-(is(2)?6.7:4.94)*abs(cos(a))**4;
    plating(body,collar,high,tech?iron:steel,1.85,32,6);
    edge(body,collar,rim,1.9,.51,32);
    edge(body,high,trim,1.9,.37,32);
    if(!tech)studs(body,neck-5.4,2,trim,.39,16);
    for(const s of sides){
      for(const a of [0,PI]){
        piping(body,[[a,lower+3],[a+s*.27,chest+1.76],[a+s*.88,upper],[a+s*1.26,neck-6]],.37,rim,1.63);
        piping(body,[[a+s*.66,waist+.27],[a+s*.55,lower-2.11],[a+s*.28,lower+1.68]],.35,rim,1.12);
      }
      if(!tech&&!is(3,6)){
        for(let j=0;j<3;j++){
          const a=s*(.12+.215*j);
          leaf(body(a,chest-2.67+2.67*j,1.74),body(a+.32*s,chest+3.82+2.03*j,2.15),1.3,trim,1.45,s*.41);
        }
      }
    }
    if(is(1,2,3,12)){
      leaf(body(0,chest-6,1.48),body(0,neck-4,2.8),1.52,trim,2.41);
      leaf(body(0,waist+3,1.13),body(0,lower+4.63,1.69),2.18,trim,1.3);
      gem(body(0,chest+1.57,3.77),1.28,1.45);
    }
  }
  if(tech){
    for(const s of sides){
      ribbon(body,[.65*s,chest+2],[.82*s,neck-4],.31,iron,2.26);
      ribbon(body,[.66*s,chest+8.1],[.71*s,chest+10.4],.35,trim,2.6);
      piping(body,[[.13*s,lower+2],[.67*s,lower+5.1],[1.14*s,upper]],.63,iron,1.39);
      piping(body,[[.7*s,lower-1.1],[.8*s,lower+2.5]],.57,jewel,1.69,'gem');
    }
    piping(body,[[0,chest-3.4],[0,chest+8]],1.35,iron,1.88);
    piping(body,[[0,chest-3.2],[0,chest+7.8]],.62,jewel,2.89,'gem');
    gem(body(0,chest-5.61,1.93),1.12,.84);
  }
  if(id===6||id===4){
    if(id===4)for(let i=0;i<9;i++)for(let j=0;j<17;j++){
      fishScale(body,(j-8+i%2*.5)*.183,waist+2.61+i*3.78,.22,5.4,(i+j)%2?steel:0x6d7379,.41);
    }
    for(const s of sides){
      ribbon(mapBody,[-1.31*s,waist+7],[.97*s,neck-5],.34,hide,2.13+.21*s);
      ribbon(mapBody,[.52*s,upper-1.25],[.64*s,upper+1.35],.36,trim,2.8);
    }
    if(id===6){
      emblem(body(0,chest+.4,3.02),5.02,trim,true);
      orb(body(.51,chest+6.2,2.53),2.64,2.64,1.15,trim);
      orb(body(.51,chest+6.2,3.3),2.05,2.05,.71,light);
      pipe([body(.5,chest+6.2,4.01),body(.44,chest+7.27,4.01)],.2,iron);
    }else emblem(body(0,chest+.82,2.64),2.78,trim);
  }
  if(id===11){
    for(const s of sides){
      const color=s===1?inlay:light;
      surface(color,8,16,(u,v)=>body(s*u*.62,mix(waist-.66,neck-5.43,v),1.1),false,'textile',s<0);
      piping(body,[[.62*s,waist],[.62*s,neck-5.43]],.46,trim,1.12);
    }
    const cut=a=>neck-6.32-4.81*max(0,cos(a))**4;
    plating(body,cut,high,steel,1.85,32,6);
    edge(body,cut,trim,1.84,.45,32);
    const cross=(u,v)=>body((u-.5)*(.17+.23*abs(v-.5)**2*4),chest-10.1+20.8*v,1.41);
    surface(trim,5,11,cross);
    surface(trim,12,4,(u,v)=>body((u-.5)*.98,chest+2.56+(v-.5)*(2.86+3.72*abs(2*u-1)**3),1.48));
    gem(body(0,chest+2.5,1.52),1.19);
  }
  if(ribCage){
    for(const s of sides){
      for(let j=0;j<7;j++){
        const y=neck-7.4-j*3.82;
        const ribs=path(16,t=>body(s*(.054+t*(PI-.108)),y+.97-4.6*sin(PI*t)**2-2.1*sin(2*PI*t),1.1));
        pipe(ribs,1.25-j*.059,steel,7);
        if(abyss)pipe(ribs.map(p=>shift(p,0,.77,.15)),.24,trim,4);
      }
      for(let i=0;i<3;i++)
        leaf(body(.051*s,waist+1+i*3,1.38),body(.67*s,waist+5+i*4,.87),2.27,abyss?inlay:hide,1.28);
    }
    for(const a of [0,PI]){
      pipe(path(10,t=>body(a,mix(waist+8,neck-6,t),1.47)),1.87,steel,8);
      for(let j=0;j<7;j++)orb(body(a,neck-6.9-j*3.81,1.47),2.56,2.47,1.95,steel,8,4);
    }
    if(abyss)gem(body(0,chest+2.77,4.01),3.47,1.89);
  }
  if(lightKit){
    const yoke=a=>chest+5.2+7.6*(abs(sin(a)))**.74;
    const mid=a=>chest-8.1+3.2*abs(cos(3*a))**3;
    plating(body,mid,yoke,id===13?0x797373:steel,1.11,36,8);
    edge(body,yoke,trim,1.26,.54,36);
    edge(body,mid,trim,1.26,.54,36);
    for(const s of sides){
      const lowerEdge=[[0,chest-5],[.15*s,chest-1.32],[.49*s,chest+3.4],[.85*s,chest+6.22],[1.12*s,chest+7.22]];
      piping(body,lowerEdge,.38,trim,1.47);
      piping(body,[[0,chest-5],[.3*s,chest-6.85],[.55*s,chest-6.67],[.91*s,chest-3.7],[1.21*s,chest+3.3]],.39,trim,1.47);
      ribbon(body,[s*.83,chest+6],[s*.86,neck-1.4],.21,hide,1.42);
      if(!halfKit){
        piping(body,[[.28*s,waist+.47],[.16*s,chest-10],[0,chest-4.6]],.42,trim,.72);
        piping(body,[[.82*s,waist+.14],[.68*s,chest-11],[.83*s,chest-4.6]],.54,trim,.78);
        if(id===10)for(let i=0;i<4;i++)
          piping(body,[[s*.19,waist+3+i*2.92],[-s*.19,waist+5.7+i*2.92]],.34,hide,.83);
      }
      for(let j=0;j<3;j++)
        leaf(body(s*(.22+.16*j),chest-4.43,.88),body(s*(.36+.22*j),chest+1.51+j,1.65),.77,trim,1.23,s*.43);
    }
    gem(body(0,chest-3.39,1.85),1.77,1.64);
    if(is(9,14)){
      const collar=a=>neck-5.4-3.2*abs(cos(a))**5;
      plating(body,collar,high,steel,.88,28,4);
      edge(body,collar,trim,.92,.41,28);
      gem(body(0,neck-6.21,1.33),1.14,1.47);
    }
  }
  if(!is(13,15,7,8)){
    const neckRows=[[neck-3,f?10:11,-7,10.22],[neck,8.22,-5.91,10.81],[neck+1.21,8.52,-6.15,11.62]];
    const gorget=(a,y,d)=>contour(neckRows,a,y,d);
    plating(gorget,neck-3,neck+.47,tech?iron:steel,.39,20,3);
    edge(gorget,neck+.47,trim,.37,.34,20);
  }

  // Articulated girdles, tassets and the hanging tabard.
  region(5);
  const hem=waist-(lightKit?4:3.33),beltDrop=a=>hem-2.43*abs(cos(a))**7;
  plating(body,beltDrop,a=>beltDrop(a)+6.56,hide,2.02,32,4,'textile');
  for(let i=0;i<2;i++)edge(body,a=>beltDrop(a)+i*6.56,tech?iron:rim,2.01,.43,32);
  studs(body,waist-1.12,2.16,trim,.54,18);
  if(!tech){
    const length= is(11,15)?waist-knee+5.51:is(2,4,7,8,12)?35.72:25.9, split=id===11;
    // For long panels the lower hem bridges the moving legs without
    // extending toward either thigh in the neutral stance.
    const flag=(u,v,d=0)=>{
      const x=(2*u-1)*(is(10,13,14)?6.62:8.56)*(1-.15*v);
      const y=waist-1.3-(1-v)*(length-5.5*abs(2*u-1)**1.1);
      const z=body(.42*(2*u-1),max(f?63:70,y),2.57)[2]+.58*cos(u*PI*6)+1.52*(1-v)+d;
      return [x,y,z];
    };
    if(!is(14)){
      for(const side of [0,1]){
        surface(side&&!split?inlay:split?(side?inlay:light):inlay,8,10,(u,v)=>flag((side+u)/2,v),false,'textile',false,
          (u,v)=>.81+.14*cos(u*PI*3)+.1*v);
        pipe(path(11,t=>flag(side,t,.11)),.34,rim,5);
      }
      pipe(path(16,t=>flag(t,.014,.11)),.41,rim,5);
      for(const s of sides){
        const p=flag(.5,.078,.33),q=flag(.5+.37*s,.28,.33);
        leaf(p,q,.74,trim,1.11,.36*s);
      }
      gem(flag(.5,.152,.43),.89,1.61);
      if(is(4,12))for(let i=0;i<5;i++)for(let j=0;j<5;j++){
        const u=(j+.5)/5,v=.356+i*.128;
        surface(steel,3,2,(a,b)=>flag(u+(a-.5)*.201*(.08+.92*b**.41),v+(b-.5)*.181,1.1-.52*b),
          false,'metal',false,(u,v)=>u===0||u===1?.52:1);
      }
    }
    if(is(8,3,7,9,10,13)){
      for(let j=-2;j<=2;j++){
        const x=j*3.42;
        leaf([x*1.37,waist-(18.26+3.73*(2-abs(j))),21.43],[x,waist-2.1,18.88],2.31,j%2?inlay:steel,.95);
      }
    }
  }
  for(const s of sides){
    if(!tech){
      const levels=lightKit?2:3,step=lightKit?6.81:7.07;
      for(let j=levels-1;j>=0;j--){
        const lo=.4+j*.039, hi=2.33, a0=s===1?lo:-hi,a1=s===1?hi:-lo;
        const low=a=>waist-6.52-step*(j+1)+3.51*cos(a)+2.87*cos(2*a);
        const top=a=>low(a)+step+1.47;
        const sideplate=(a,y,d=0)=>body(a,y,d+1.59+(waist-y)*.103+.53*(levels-j));
        plating(sideplate,low,top,is(14,3)&&j%2?inlay:steel,.31,12,3,'metal',a0,a1);
        edge(sideplate,low,rim,.38,.44,12,a0,a1);
        piping(sideplate,[[s*lo,low(lo)],[s*lo,top(lo)]],.41,rim,.33);
        orb(sideplate(s*(lo+.115),top(lo+.115)-1.76,.52),.52,.52,.52,trim,6,3);
      }
      if(abyss){
        for(let j=0;j<3;j++){
          const a=.51+j*.21,p=body(s*a,waist-.51,.65);
          pipe([p,shift(p,s*5,-4,4),shift(p,s*7,-12,7),shift(p,s*13,-17,6),
            shift(p,s*12,-24,3),shift(p,s*8,-26,3)],[2.13,1.8,1.42,.97,.53,.04],inlay,9);
        }
      }
      if(id===15){
        const t=(u,v)=>[s*(17+u*7+(1-v)*5.86),waist-1-(1-v)*(43.61-7.21*u),13-9*u+1.52*sin(v*9+u*3)];
        surface(inlay,5,10,t,false,'textile',s<0);
        pipe(path(10,v=>t(1,v)),.34,trim,5);
      }
    }
    if(is(5,6,4)){
      const num=tech?3:1;
      for(let i=0;i<num;i++){
        const center=s*(.63+i*.45),a=center-.202,b=center+.202;
        plating(body,waist-6.73,waist+2.23,hide,4.51,6,3,'textile',a,b);
        plating(body,waist-1.91,waist+2.03,tech?iron:hide,5.12,6,2,'textile',a,b);
        for(const angle of [a,b])piping(body,[[angle,waist-6.73],[angle,waist+2.23]],.52,iron,4.52);
        orb(body(center,waist-.49,5.41),.69,.69,.69,trim,6,3);
      }
    }
  }
  // The rear guard bridges the gap between the two tassets.
  const backDrop=a=>hip-(lightKit?5.61:8.34)+5.77*abs(sin(a));
  plating(body,backDrop,waist-.41,tech?iron:inlay,1.84,18,6,'textile',1.86,TAU-1.86);
  edge(body,backDrop,rim,1.92,.36,18,1.86,TAU-1.86);
  for(const s of sides){
    piping(body,[[PI,backDrop(PI)+1.56],[PI+s*.61,hip+3.21],[PI+s*.87,waist-3.32]],.37,rim,1.98);
  }
  const buckle=body(0,waist-2.32,2.86);
  if(bone)skull(shift(buckle,0,-.41,0),4.45);
  else if(lightKit||dark){
    leaf(shift(buckle,-6.37,0,-.73),shift(buckle,6.37,0,-.73),4.46,trim,.19);
    gem(shift(buckle,0,0,1.8),1.79,1.32);
  }else if(tech) {
    plating(body,waist-5.6,waist+1.1,steel,3.01,8,3,'metal',-.26,.26);
    plating(body,waist-4.5,waist-.51,iron,3.31,8,2,'metal',-.18,.18);
  }else emblem(buckle,3.75,trim,id===6);

  // The arm sections are perpendicular to the actual bind bones, including
  // the forward elbow bend. The hand uses a separate knuckle-to-wrist basis.
  const [shoulder,elbow,wrist,knuckle]=f?
    [[15.36,126.18,2.08],[31.05,109.05,2.46],[41.98,97.07,15.90],[45.97,92.12,22.56]]:
    [[18.65,137.94,1.78],[35.22,118.96,1.56],[48.68,106.09,20.76],[53.50,100.74,29.41]];
  function boneFrame(a,b){
    const origin=vec(a),axis=vec(b).sub(origin),len=axis.length();
    axis.normalize();
    const right=axis.clone().cross(V(0,0,1)).normalize(),front=right.clone().cross(axis).normalize();
    return [([x,y,z])=>origin.clone().addScaledVector(right,x).addScaledVector(axis,y).addScaledVector(front,z).toArray(),len];
  }
  const [upperArm,ua]=boneFrame(elbow,shoulder),[forearm,fa]=boneFrame(wrist,elbow),[hand,kn]=boneFrame(knuckle,wrist);
  for(const s of sides){
    region(1,upperArm,s);
    const unit=f?1:1.16;
    const arms=(a,y,d=0)=>{
      const v=clamp(y/ua),r=(5.18+1.92*v*v)*unit;
      return [sin(a)*(r+d)-.44,y,cos(a)*(r+1.08*v+d)+.12];
    };
    const sleeved=!is(9,10,13,14,15);
    if(sleeved)plating(arms,.01,ua-2.4,tech?iron:hide,-.46,14,4,'textile');
    for(let i=0;i<3;i++){
      const y=(sleeved?4.1:8.9)+i*3.82;
      const drop=a=>y-1.83*max(sin(a),0)**3;
      plating(arms,drop,y+4.56,i%2?inlay:steel,.11+i*.42,16,2);
      edge(arms,drop,i%2?iron:rim,.13+i*.42,.29,16);
    }
    const capCentre=f?[19.92,125.75,2.42]:[23.3,137.53,2.31];
    const capScale=(lightKit?.89:1)*(f?1:1.12);
    region(1,([x,y,z])=>shift(capCentre,x*capScale,y*capScale,z*capScale),s);
    const capTable=[[-6.71,11.63,-10.81,11.78],[-2.7,12.52,-11.51,12.19],[1.2,12.38,-11.51,12.2],
      [5.33,10.51,-9.83,10.8],[8.41,7.49,-7.43,8.1],[10.57,4.15,-3.71,4.31],[11.06,.14,-.13,.26]];
    const cap=(a,y,d=0)=>contour(capTable,a,y,d,tech?.64:.9);
    const ledge=a=>-3.75-2.2*sin(a)+1.37*cos(a*2);
    plating(cap,ledge,11.04,is(14)?inlay:steel,.01,20,8);
    edge(cap,ledge,iron,.13,.68,20);
    edge(cap,a=>ledge(a)+.67,trim,.12,.47,20);
    const hoop=path(14,t=>[-5.42+1.46*sin(PI*t),-1.42+12.31*sin(PI*t),.48+11.03*cos(PI*t)]);
    pipe(hoop,.76,trim,7);
    if(!bone&&!abyss&&!tech)emblem([-5.27,-1.51,11.43],2.86,trim,id===6);
    if(is(1,2,9,10,11,12,13,15)){
      for(let j=0;j<4;j++){
        const a=.07+.279*j;
        const p=cap(a,ledge(a)+1.6,.34),q=cap(a+.37,5.5-.6*j,.35);
        leaf(p,q,.84,trim,.81,.31);
      }
    }
    if(val||id===15||id===12)for(let j=0;j<3;j++){
      for(let k=0;k<4;k++){
        const a=-.11+.54*k,b=a+.41;
        const p=cap(a,8.72-j*3.42,.61),q=shift(cap(b,4.17-j*3.45,.61),6.92-j,-j,1.74-1.34*k);
        leaf(q,p,2.6,j%2?steel:id===13?trim:id===12?inlay:0x91909a,1.43,-.75);
        pipe([p,shift(blend(p,q,.5),-.23,.62,2.09),q],[.24,.28,.02],rim,4);
      }
    }
    if(dark||bone){
      const horns=[[[1.74,8.28,-.93],[5.91,17.95,-3.36]],[[9.06,3.63,-1.93],[18.33,12.71,-5.11]],
        [[6.01,4.1,5.69],[12.33,10.48,12.51]],[[10.9,-.84,4.41],[19.52,.26,7.22]]];
      for(const [p,q] of horns.slice(0,bone?2:4)){
        spike(p,q,2.94,steel,bone?[1.32,-1.2,0]:[.33,-.6,0]);
        if(!bone)orb(p,3.14,2.91,3.15,trim,8,4);
      }
      if(abyss){
        for(let j=0;j<3;j++)gem(cap(.14+j*.48,1.9-2.84*(j%2),.72),1.52);
        for(let j=0;j<3;j++)pipe([[5+j*2,-2,6],[9+j,-6,5.34],[7+j*2,-11,5.53],[10+j,-17,3.42]],
          [1.31,1.12,.64,.05],inlay,7);
      }
      if(bone)skull([.51,.43,9.86],5.74);
    }
    if(id===4)for(let j=0;j<29;j++){
      const a=TAU*j/29, p=cap(a,2.73,.86),q=cap(a+.14,ledge(a)-1.62,1.89);
      spike(p,shift(q,0,-1.22-j%4,0),2.38,j%3===1?0x7d7063:inlay,[.54*sin(a),1,.58*cos(a)],'textile');
    }
    if(id===4)for(let j=0;j<23;j++){
      const a=TAU*j/23,p=cap(a,6.26,.14),q=cap(a+.18,-1.53,2.36);
      spike(p,shift(q,0,-j%4,0),2.63,j%2?0x847462:0xb7a58e,[.94*sin(a),.39,1.15*cos(a)],'textile');
    }
    if(tech){
      orb([1.61,.07,11.52],4.58,4.58,1.32,iron);
      orb([1.61,.07,12.51],3.04,3.04,.74,steel);
      pipe([[-2.71,4.07,11.69],[2.71,3.92,11.62]],.43,jewel,5,'gem');
    }
    region(3,forearm,s);
    if(sleeved)orb([-.49,fa,0],5.39*unit,5.43*unit,5.94*unit,iron,12,8,'textile');
    const armTable=f?[[0,3.57,-3.84,3.72],[5.64,3.92,-4.41,3.51],[14.3,5.13,-4.93,4.37],[fa,5.24,-5.03,5.63]]:
      [[0,3.92,-4.35,4.25],[7.15,4.31,-4.62,4.69],[17.3,5.66,-5.61,5.89],[fa,5.91,-5.13,7.2]];
    const arm=(a,y,d)=>contour(armTable,a,y,d,tech?.73:.91);
    const point=a=>fa-3.33+4.9*max(cos(a-.61),0)**5;
    plating(arm,.46,fa-1.64,hide,-.06,16,6,'textile');
    plating(arm,1.31,point,steel,.71,14,6,'metal',-1.29,2.94);
    edge(arm,point,rim,.81,.44,14,-1.29,2.94);
    for(const y of [1.33,fa-5.16]){
      plating(arm,y,y+1.84,iron,.94,16,2);edge(arm,y+.15,rim,1,.33,16);
    }
    for(const a of [-1.29,2.94])piping(arm,[[a,1.36],[a,point(a)]],.45,rim,.76);
    leaf(arm(.22,1.33,.93),arm(.47,fa+.94,1.25),2.21,trim,.77,-.51);
    if(dark||bone)for(let j=0;j<2;j++){
      const p=arm(1.31,fa-5.65-j*5.12,.31);
      spike(p,shift(p,4.39,7.16,1),1.74,j?steel:rim);
    }
    if(is(5,6,8,15))gem(arm(.51,fa-7.62,2.19),1.61,tech?2.42:1);
    if(id===6)emblem(arm(.34,fa-6.42,2.2),2.58,trim,true);
    // Vented fingerless gloves cover the palm and leave fingertips free.
    region(4,hand,s);
    const gloveTable=[[-1.47,3.44*unit,-6.09*unit,4.55*unit,-1.63],[1.78,4.22*unit,-6.18*unit,5.06*unit,-1.32],
      [.71*kn,3.57*unit,-4.99*unit,4.82*unit,-.49],[kn+.82,3.42*unit,-3.99*unit,3.82*unit,-.19]];
    const palm=(a,y,d)=>contour(gloveTable,a,y,d,.78);
    plating(palm,-1.46,kn+.76,hide,.01,14,4,'textile');
    for(let j=0;j<3;j++){
      const y=j*kn/3-.9;
      plating(palm,y,y+kn/3+.68,steel,.57,10,2,'metal',-.37,2.91);
      edge(palm,y,rim,.62,.25,10,-.37,2.91);
    }
    for(let i=0;i<4;i++){
      const a=.23+i*.72,p=palm(a,-.82,.68);
      orb(p,.86,.93,.9,rim,7,4);
      if(bone||abyss)spike(p,shift(p,-2.43,-7.19,1.36),.86,steel,[.32,-.43,.16]);
    }
    if(id===15||dark)gem(palm(.16,kn*.64,.81),.86,1.41);

    region(6,transform,s);
    const topThigh=hip-(id===14?15.36:2.11), bottom=knee+1.59;
    const peak=a=>topThigh+3.54*max(cos(a),0)**4;
    plating(leg,knee-2,topThigh,hide,-.53,16,8,'textile');
    plating(leg,bottom,peak,steel,.04,18,8,'metal',-1.16,2.43);
    edge(leg,peak,rim,.13,.46,18,-1.16,2.43);
    for(const a of [-1.16,2.43])piping(leg,[[a,bottom],[a,topThigh]],.41,rim,.16);
    const kneeV=a=>knee+6.33-3.21*max(cos(a),0)**5;
    edge(leg,kneeV,rim,.21,.43,16);
    const leafTip=leg(0,knee+4.33,.61);
    if(!tech)for(const d of sides){
      const y=topThigh-.74;
      leaf(leafTip,leg(.79*d,y,.43),1.4,nature?trim:steel,.75,-.45*d);
    }
    if(is(5,14)){
      plating(leg,topThigh-2,topThigh+1,iron,.74,16,2);
      if(tech){
        piping(leg,[[-.65,knee+8],[0,knee+8.32],[.65,knee+8]],.64,jewel,.47,'gem');
        plating(leg,knee+11,hip,steel,1.67,6,4,'metal',1.04,2.24);
      }else pipe([leg(.33,topThigh,.81),body(.66,waist-3.64,2.79)],.76,hide,6,'textile');
    }

    region(7,transform,s);
    const crown=a=>knee-3.87-3.28*max(cos(a),0)**4;
    const flare=a=>7.97+2.82*max(cos(a),0)**4;
    plating(leg,flare,knee+.61,steel,.16,18,10);
    edge(leg,flare,rim,.21,.56,18);
    const layers=is(3,8,12)?3:1;
    for(let j=layers-1;j>=0;j--){
      const y=a=>crown(a)-j*3;
      plating(leg,y,a=>y(a)+4.81,j===0?inlay:steel,1.19-.21*j,16,2);
      edge(leg,y,rim,1.24-.21*j,.41,16);
    }
    const per=a=>knee+2.11+4.47*max(cos(a),0)**6;
    plating(leg,crown,per,steel,1.31,14,4,'metal',-1.48,1.81);
    edge(leg,per,rim,1.43,.45,14,-1.48,1.81);
    if(bone)skull(leg(0,knee+.34,1.67),4.6);
    else{
      leaf(leg(0,knee-6.91,1.7),leg(0,knee+6.34,1.42),5.36,steel,1.22);
      if(lightKit||dark)spike(leg(1.37,knee+.41,1.06),leg(1.42,knee+9.01,4.05),1.83,rim);
    }
    for(const d of sides){
      const a=.83*d;
      piping(leg,[[.19*d,10.45],[a*.63,knee-20],[a,knee-8.6]],.36,tech?iron:rim,.18);
    }
    surface(bone?trim:steel,4,7,(u,v)=>{
      const width=.016+.26*sin(PI*v)**.7;
      return leg((u-.5)*width*2,mix(10.81,knee-7.66,v),.31+(1-abs(2*u-1))*sin(v*PI)*.88);
    });
    if(dark||bone)for(let j=0;j<3;j++){
      const p=leg(1.34,knee-10-j*4.9,.34);
      spike(p,shift(p,4.18,6.97,0),1.63,steel);
    }
    if(tech)plating(leg,knee-7.66,knee+5.18,iron,1.79,6,4,'metal',-.68,.68);

    // Sabatons use progressively shorter cross-sections toward the ankle,
    // with three overlapping articulated toe plates and a distinct outsole.
    region(8,transform,s);
    const footTable=f?
      [[-.37,5.64,-2.34,21.72,17.19],[1.16,5.92,-2.61,22.21,17.19],[3.22,5.55,-2.42,21.68,17.13],
       [5.27,5.19,-2.4,18.21,17.03],[7.63,4.76,-2.22,13.34,16.84],[10.4,4.51,-2.31,9.17,16.65],[12,4.42,-2.09,8.14,16.51]]:
      [[-.37,6.33,-6.58,23.26,20.36],[1.16,6.43,-6.74,23.62,20.36],[3.4,6.2,-6.62,23.11,20.4],
       [5.73,5.82,-6.52,19.37,20.58],[8.11,5.21,-6.36,13.97,20.4],[10.74,5.02,-6.03,9.32,20.14],[12,5.02,-5.88,8.42,20.03]];
    const foot=(a,y,d=0)=>contour(footTable,a,y,d,.71);
    plating(foot,-.36,1.56,iron,.3,20,2,'textile');
    surface(iron,20,1,(u,v)=>blend([f?17.2:20.4,-.36,7.92],foot(u*TAU,-.36,-.1),v+.001),true,'textile');
    plating(foot,1.34,11.2,id===10||bone?hide:steel,0,20,8);
    for(let i=0;i<3;i++){
      const y=2.24+i*2.6;
      const at=a=>y+1.46*abs(sin(a));
      plating(foot,at,a=>at(a)+2.58,i%2?steel:inlay,.42,12,3,'metal',-1.87,1.87);
      edge(foot,at,rim,.57,.28,12,-1.87,1.87);
    }
    if(bone||abyss){
      for(let j=-2;j<=2;j++){
        const p=shift(foot(0,4.22,1.62),j*2.28,0,-.55*j*j);
        spike(p,shift(p,.43*j,-3.58,4.79-.41*j*j),1.42,steel,[0,1.21,0]);
      }
    }
  }
  return finish();
}
