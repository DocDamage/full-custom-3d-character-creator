// Character Lab • wing atlas. Coordinates are in centimetres relative to the
// back plate. We build one sculpt in a swept local frame and reflect its
// indexed triangles, reversing winding before generating the second normal set.
import * as T from 'three'
const {PI,sin,cos,abs,max,min}=Math, tau=PI*2
const V=(x,y,z=0)=>new T.Vector3(x,y,z)
const move=(p,...d)=>p.clone().add(V(...d)),mix=(a,b,u)=>a.clone().lerp(b,u)
const C=c=>c.isColor?c:new T.Color(c)
const dye=(a,b,t)=>C(a).clone().lerp(C(b),Math.max(0,Math.min(1,t)))
const tint=(a,v)=>C(a).clone().multiplyScalar(v)
const arc=(...ps)=>{const c=new T.CatmullRomCurve3(ps.map(p=>p.isVector3?p:V(...p)));return t=>c.getPoint(max(0,min(1,t)))}
const curve=(a,b,c)=>t=>mix(mix(a,b,t),mix(b,c,t),t)
const profile={
  crystal:[.22,.25],silk:[.08,.52], steel:[.62,.34], satin:[.32,.36], shell:[.12,.67],
  light:[.08,.28,1,0x262420],mist:[.08,.3,.48],glass:[.16,.32,.77],glow:[0,.54,.26,0x243450]
}
function panel(){
  const bins=new Map()
  function bin(key){
    if(!bins.has(key))bins.set(key,{p:[],c:[],i:[]})
    return bins.get(key)
  }
  function vert(b,v,c){
    b.p.push(v.x,v.y,v.z);const k=C(c);b.c.push(k.r,k.g,k.b);return b.p.length/3-1
  }
  // A grid can be periodic across the short dimension. Closed profiles
  // use shared vertices at the seam and a pair of end caps.
  function grid(mat,m,n,fn,loop=false,cut=null){
    const b=bin(mat),o=b.p.length/3,w=loop?n:n+1
    for(let i=0;i<=m;i++)for(let j=0;j<w;j++){
      const [p,c]=fn(i/m,j/n,i,j);vert(b,p,c)
      if(!i||j===n||(cut&&cut((i-.5)/m,(j+.5)/n)))continue
      const a=o+w*i+j,d=o+w*i+(j+1)%w
      b.i.push(a-w,d-w,d,d,a,a-w)
    }
    if(cut)b.cut=true
    if(loop)for(let j=1;j<n-1;j++){
      const k=o+w*m
      b.i.push(o,o+j+1,o+j,k,k+j,k+j+1)
    }
  }
  // Ring direction is counterclockwise when looking back from the tip.
  function tube(f,width,col,mat='silk',m=10,n=6){
    let x=V(0,0,1),y
    grid(mat,m,n,(u,v,i,j)=>{
      if(!j){
        const d=f(min(1,u+.001)).sub(f(max(0,u-.001))).normalize()
        if(abs(x.dot(d))>.998)x=abs(d.x)<.9?V(1,0):V(0,1)
        y=d.clone().cross(x).normalize();x=y.clone().cross(d).normalize()
      }
      const r=typeof width==='function'?width(u):width
      const c=typeof col==='function'?col(u):col
      return [f(u).addScaledVector(x,r*cos(tau*v)).addScaledVector(y,r*sin(tau*v)),c]
    },true)
  }
  const rod=(a,b,r,s,c,mat='steel',n=8)=>tube(t=>mix(a,b,t),u=>r+(s-r)*u,c,mat,1,n)
  function jewel(p,x,y,z,c,mat='steel',n=8){
    grid(mat,6,n,(t,u)=>{
      const a=(t*.99+.005)*PI
      return [move(p,x*sin(a)*cos(u*tau),y*sin(a)*sin(u*tau),-z*cos(a)),c]
    },true)
  }
  function plate(points,z,d,c,mat='steel',bevel=.85){
    const a=points.map(p=>V(p[0],p[1],z+(p[2]||0)))
    if(T.ShapeUtils.isClockWise(a))a.reverse()
    const center=a.reduce((s,p)=>s.add(p),V(0,0)).divideScalar(a.length)
    const b=bin(mat),w=a.length,h=b.p.length/3
    for(const [scale,height,k] of [[bevel,-1,1],[1,-.52,.55],[1,.52,.48],[bevel,1,1]])
      for(const p of a)vert(b,move(mix(center,p,scale),0,0,d*height),tint(c,k))
    for(let l=1;l<=3;l++)for(let j=0;j<w;j++){
      const i=h+l*w+j,q=h+l*w+(j+1)%w
      b.i.push(i-w,q-w,q,q,i,i-w)
    }
    for(const [i,j,k] of T.ShapeUtils.triangulateShape(a,[]))
      b.i.push(h+k,h+j,h+i,h+3*w+i,h+3*w+j,h+3*w+k)
  }
  function attach(root,name,side=1,mount=false){
    const g=new T.Group();g.name=name;root.add(g)
    for(const [mode,b] of bins){
      // Drop unused vertices inside torn webbing. Crystal facets instead
      // keep split normals, including beyond the live renderer in GLB.
      const geo=new T.BufferGeometry(),ix=b.i.slice()
      let p=b.p.slice(),colors=b.c
      if(b.cut||mode==='crystal'){
        p=[];colors=[]
        const ids=new Int32Array(b.p.length/3).fill(-1)
        for(let j=0;j<ix.length;j++){
          const a=ix[j],o=a*3
          if(ids[a]<0||mode==='crystal'){
            ids[a]=p.length/3
            p.push(b.p[o],b.p[o+1],b.p[o+2])
            colors.push(b.c[o],b.c[o+1],b.c[o+2])
          }
          ix[j]=ids[a]
        }
      }
      for(let i=0;i<p.length;i+=3){
        const x=p[i]
        p[i]*=side
        if(!mount){
          // Ease the depth near the plate to keep bulky sculpted forms
          // behind the back, then gradually sweep the primaries rearward.
          const z=p[i+2]
          p[i+2]=(z>0?z*min(1,.24+abs(x)/88):z)-7-.16*x-.0015*x*x
        }
      }
      if(side<0)for(let k=0;k<ix.length;k+=3)[ix[k],ix[k+2]]=[ix[k+2],ix[k]]
      geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      geo.setIndex(ix);geo.computeVertexNormals()
      const [metalness,roughness,opacity=1,emissive=0]=profile[mode]
      const mat=new T.MeshStandardMaterial({metalness,roughness,emissive,vertexColors:true,opacity,
        flatShading:mode==='crystal',side:T.DoubleSide,transparent:opacity<1,depthWrite:opacity>=1})
      mat.name='Wing_'+mode
      const part=new T.Mesh(geo,mat);part.name=name+'_'+mode;g.add(part)
    }
  }
  return {grid,tube,rod,plate,jewel,attach}
}
function clasp({plate,rod,jewel},metal,stone){
  const panel=[[-8,12],[-5,14],[5,14],[8,12],[7,1],[8,-10],[5,-14],[-5,-14],[-8,-10],[-7,1]]
  plate(panel,-5.2,5,metal)
  plate([[-5,9],[5,9],[5,-6],[0,-11],[-5,-6]],-10,1.5,tint(metal,.38))
  jewel(V(0,0,-12),3.8,6.5,2.5,stone,'satin')
  for(const s of [-1,1]){
    rod(V(6*s,0,-6),V(10*s,0,-6),5,4,metal)
    for(const y of [-10,10])jewel(V(5*s,y,-10),1.4,1.4,1.3,stone)
  }
}
const plumage=[
 [0xc1c6d6,0xfffdf2,0xeff4ff],[0xba6721,0xffdc70,0xffefac],[0x101321,0x374058,0x192236],
 [0x4d3428,0xdcc9a7,0x35271f],[0x87202a,0xff5010,0xffce34],[0x282532,0x454256,0x1a1927],
 [0xb49b79,0xffefd1,0xc9ae8f],[0xe4c17e,0xfffdf7,0xffebbe],[0x10407b,0x16a381,0x0f5558],[0x211e35,0x444663,0x201e37]
]
function feathers(p,k){
  const {grid,tube,jewel}=p,[root,mid,tip]=plumage[k-1],burn=k===5,ripped=k===6,tiers=k===8
  function row(lift,spread,slope,z,count,layer,back=1){
    const small=layer>0
    const scale=[1,.62,.41,.23][layer]
    const axis=t=>V(7+56*t*spread,lift+(6+35*(t*t*(3-2*t))+slope*t*.4)*spread,z+2*sin(t*PI))
    if(!layer)tube(axis,u=>spread*(6.4-2*u-4.24*u**7),mid,'silk',15,9)
    for(let i=0;i<count;i++){
      const t=(i+.35)/count
      const a=move(axis(t),0,-layer*.38,layer*1.8*back)
      const outer=sin(t*PI/2)
      const dx=3+(k===7?52:58)*t*t+(k===3?6*t:0)
      const dy=-32-11*outer+45*t**3+slope*t+(burn?13*t*t:0)-(ripped?43*t*t:0)
        +(small?-.6:1.6)*sin(i*2.31+k*.247)+(k===7?3*outer:0)
      const b=move(a,spread*scale*(dx+(ripped?4*sin(4*i):0)),spread*scale*(dy+(ripped?8*cos(6*i):0)),-scale*(3+6*t)+layer*back*1.8)
      const f=curve(a,move(mix(a,b,.48),6*scale,-(burn?14:ripped?-18:6)*t*scale,(small?back:1)*3.8*scale),b)
      const thick=(tiers?5.6:k===7?7.2:6.4)*spread*(.69+.38*t)*(1-layer*.118),unit=(k===2||k===9)?'satin':burn?'light':'silk'
      const hue=(u)=>{
        let color=dye(dye(root,mid,u*1.85),tip,(u-.55)*2.22)
        if(k===1)color=tint(color,.65+.19*u)
        if(k===2)color=dye(root,tip,.13+.68*u**2)
        if(k===4)color=small?(layer===1?dye(root,mid,u**4):dye(root,0x977552,u)):dye(mid,tip,(u-.51)*8)
        if(k===7)color=tint(color,(u>.42&&cos(11*PI*u)>.4)?.28:.86)
        if(k===9)color=small?dye(0x082656,layer>1?mid:0x2a6bc5,u):dye(0x0a3242,0x388068,u)
        if(burn&&small)color=dye(root,mid,u*.56)
        if(tiers)color=dye(0xcca44b,0xebeff7,layer===1?u**2:1-u**5)
        if(ripped)color=dye(root,tip,u*.68)
        return tint(color,.87+.11*cos(i*11)+.1*layer)
      }
      let w
      grid(unit,tiers?8:14,6,(u,v,j,h)=>{
        if(!h){const d=f(min(1,u+.01)).sub(f(max(0,u-.01))).normalize();w=V(d.y,-d.x).normalize()}
        const s=sin(u*PI),alpha=v*tau
        let width=thick*(.012+s**(burn||ripped||k===9?.77:k===7?.46:.57))*(u>.84?.84:1)
        if(ripped&&u>.59&&((i+h+j)%4===0))width*=.21
        const point=f(u).addScaledVector(w,width*sin(alpha))
        point.z+=width*(.35*cos(alpha)+(.18+.28*u)*sin(alpha))
        return [point,tint(hue(u),h%3===0?1.04:h<3?.56:.88)]
      },true)
      if(!small&&!tiers){
        for(const side of [-1,1])
          tube(u=>move(f(u*.9),0,0,side*.35*thick*sin(PI*u*.9)**.6),u=>.30-.24*u,u=>tint(hue(u),.62),unit,10,4)
        if(k===9){
          const eye=f(.78)
          for(const [j,h,c] of [[3.7,2.27,0xf2c65a],[2.9,2.65,0x19c5ba],[1.98,3,0x17185a]])
            jewel(eye,j,j,h,c,'satin')
        }
      }
    }
  }
  const stacks=tiers?[[6,1,24,-4],[-1,1,-4,4],[-8,.83,-29,-3]]:[[0,1,[0,0,5,7,-4,0,0,0,0,1,-9][k],0]]
  for(const s of stacks){
    const count=tiers?16:k===3?18:k===4?19:ripped?17:k===7?20:k===9?17:21
    for(let i=0;i<(tiers?3:4);i++){
      row(...s,count-i,i)
      if(i===1||i===2&&!tiers)row(...s,count-i,i,-1)
    }
  }
  if(k===4)for(let i=0;i<=4;i++){
    tube(curve(V(.5*i,-5,-3),V(i*3,-22,-7),V(i*5,-46+abs(i)*1.6,-12)),t=>4.7*(.02+sin(t*PI)**.45),
      t=>t<.8?mid:tip,'silk',14,7)
  }
  return [k===2?mid:k===9?0x26708c:k===5?0xc4592b:root,tip]
}
const hides=[
 [0x456b38,0x829e47,0xd5bc79],[0x751e20,0xb53831,0xe48d68],[0x272533,0x443c4b,0x706374],[0x593938,0x916458,0xba8973],
 [0xe6dacd,0xc0a9a4,0xfff4e6],[0x9c5e2a,0xbe8542,0xffc472],[0x405447,0x727c5f,0xc1c08e],[0x246384,0x36a1b5,0x98eacb],
 [0x715044,0x93674c,0xcda87d],[0x252339,0x302841,0x635585],
 [0x362936,0x432538,0x93524b],[0xb29977,0x564340,0xffebc0],[0x8b253e,0xa2364c,0xef777a],[0x4c3550,0x594056,0x996577],
 [0x737373,0x6f7070,0xb1b3ad],[0x3b2729,0x4d2220,0x9b391a],[0x472f32,0x784d47,0xb78067],[0x8d7872,0x403044,0x74485b],
 [0xaa5a55,0xad5650,0xf9b99c],[0x3c2531,0x552833,0x843d4a]
]
function leather({grid,tube,jewel},k){
  const [bone,skin,tip]=hides[k-1]
  const fiend=k>10,sea=k===8,bat=k===4,skeletal=k===12,spike=k===7||k===17,magma=k===16,eld=k===14
  const cut=[2,7,11,12,18,19,20].includes(k),granite=k===15
  const wrist=V(sea?30:fiend?43:45,sea?5:39+6*cos(k*2),1)
  const start=V(5,1,1),elbow=V(wrist.x-13,sea?2:13,-1)
  const arm=arc(start,elbow,wrist)
  const leading=k===6||k===13||k===15||k===17||k===19
  let ends=sea?[[39,-29],[62,-44],[95,-36],[117,-8],[122,26],[88,52],[54,38]]:
    [[53+5*sin(k),-23-4*cos(k)],[89+7*cos(k),-22+4*sin(k)],[119+(k%4)*2,fiend?-13+11*sin(k):9+5*cos(k)]]
  if(fiend)ends=[
    [[51,-23],[88,-29],[123,-22]], [[50,-20],[84,-28],[118,-17]],
    [[52,-15],[89,-23],[123,-11]], [[49,-25],[93,-30],[122,-12]],
    [[51,-20],[94,-19],[120,-4]], [[51,-22],[91,-24],[119,-7]],
    [[51,-20],[91,-26],[124,-11]], [[54,-19],[93,-24],[118,-6]],
    [[54,-22],[92,-24],[122,-5]], [[48,-21],[84,-26],[119,-11]]
  ][k-11]
  if(!leading)ends.push([84+6*sin(k),43+5*cos(k)])
  if(k===9)ends.splice(2,0,[113,-14])
  if(skeletal)ends.splice(3,0,[108,21])
  const ribs=ends.map(([x,y],i)=>{
    const b=V(x,y,-9-4*cos(i+k)),c=move(mix(wrist,b,.55),i<2?5:0,i===0?5:i===1?12:i===2?10:6,7)
    return granite||!sea&&i>=2?arc(wrist,mix(c,mix(wrist,b,.5),.32),b):curve(wrist,c,b)
  })
  const inner=arc(wrist,elbow,start,V(5,-22,-4))
  const rails=[inner,...ribs]
  for(let l=0;l<ribs.length;l++){
    const scallop=sea?.13:(.17+.032*sin(k+l))*(l===0?1.32:1)
    const surf=(u,v)=>{
      const a=rails[l](u),b=rails[l+1](u),s=sin(v*PI)
      const p=mix(a,b,v)
      // The inner web follows the elbow instead of spanning across the wearer.
      const lip=l===0?V(22,19,-1):wrist
      p.lerp(lip,scallop*s*u**4*(l===0?1.53:1))
      p.z-=(5.6+.29*sin(u*54+v*6))*s*sin(u*2.42)
      if(cut&&u>.88){
        const slit=abs(v-(.39+.19*cos(k+l)))
        if(slit<.06)p.lerp(lip,(.06-slit)*2.7*(u-.88)*8.3)
      }
      return p
    }
    const perforations=[]
    if(cut){
      if(skeletal)perforations.push([.64,.47,.116,.264],[.85,.72,.061,.19],[.84,.25,.082,.14])
      else if(k===20||l%2===1)perforations.push([.74+.07*sin(l),.56,.054+(k===20?.029:0),.097])
      if((k===20||k===7)&&l>0)perforations.push([.87,.21,.04,.084])
    }
    const hole=(u,v)=>{
      for(const [a,b,x,y] of perforations){
        const X=(u-a)/x,Y=(v-b)/y
        const r=Math.hypot(X,Y)
        const edge=1+.15*cos(Math.atan2(Y,X)*5)+.095*sin(u*84+v*35)
        if(r<1.56)return {r,edge,a,b,x,y}
      }
    }
    grid(k===6?'satin':sea?'glass':'shell',cut?37:25,cut?27:18,(u,v,i,j)=>{
      const h=hole(u,v)
      if(h&&h.r>.41){
        const q=1+.66*(h.edge/h.r-1)*max(0,1-abs(h.r-h.edge)/.58)
        u=h.a+(u-h.a)*q
        v=h.b+(v-h.b)*q
      }
      const light=(.26+.65*u+.085*cos(51*u+v*3))*(.54+.46*sin(v*PI))
      const c=dye(skin,tip,(u**1.6)*.83)
      return [surf(max(.008,u),v),tint(c,light*(granite?.91+.16*sin(i*88+j*6):1))]
    },false,(u,v)=>{
      const h=hole(u,v)
      return !!(h&&h.r<h.edge)
    })
    if(magma||sea||k===19||k===6){
      for(let j=0;j<(magma?3:5);j++){
        const path=u=>surf(.31+j*(magma?.24:.13)+.06*sin((u+j)*5)+(magma?.031:.006)*sin(u*34+j),u)
        tube(path,magma?.58:.18,magma?0xff6c17:tint(tip,.84),magma?'light':'silk',20,4)
        if(magma)tube(u=>surf(.14+.83*u,.38+.24*sin(7*u+l)+.053*cos(44*u)),.55,0xff8128,'light',22,4)
      }
    }
  }
  const horn=(p,x,y,r)=>{
    const end=move(p,x,y,-4)
    tube(curve(p,move(p,x*.13,y*.93,-1),end),u=>.06+r*(1-u)**1.32,u=>magma?dye(0xf44206,0xffb215,u):dye(bone,k===18?0xe5d0ad:tip,u),magma?'light':'silk',9)
  }
  tube(arm,t=>(bat?3.7:5.5)-2.5*t,u=>dye(bone,tip,.1+.16*u),'shell',17,9)
  jewel(wrist,5,5,4,bone)
  if(!bat&&!sea){
    for(let j=0;j<7;j++){
      const t=.11+j*.112,p=arm(t),q=arm(t+.15)
      for(const sign of [-1,1]){
        const s=move(p,0,0,sign*(4.6-2.3*t))
        const e=move(q,0,0,sign*(4.2-1.85*t))
        tube(curve(s,move(mix(s,e,.55),0,0,sign*1.3),e),u=>.38+(skeletal?1.47:2.5)*sin(u*PI)**.6,
          u=>dye(bone,tip,(.25+.24*u)*(magma?.7:1)),'shell',6,5)
      }
    }
  }
  if(!bat)horn(wrist,-7,9+k%6,3.4)
  if(spike||k===10||eld||skeletal)
    for(let j=0;j<4;j++)horn(arm(.53+.115*j),-5,4+j*1.4,1.9)
  if(eld)tube(arc(wrist,[60,52],[78,60],[97,58],[104,50]),t=>3*(1-t)+.1,bone,'silk',20)
  ribs.forEach((f,i)=>{
    const outer=i===ribs.length-1
    const r=(sea?1.5:bat?1.7:skeletal||outer?3:2.35)
    tube(f,u=>r*(1-.62*u),u=>dye(bone,tip,(skeletal?.54:.24)*u),'shell',16,8)
    if(!sea){
      const j=f(.5);jewel(j,r,r*1.13,r,dye(bone,tip,.14),'shell',6)
      if(spike&&outer)for(let h=0;h<6;h++)horn(f(.08+.145*h),5,8-h*.6,1.9)
      const dir=f(1).sub(f(.88)).normalize()
      if(!bat)horn(f(.99),outer&& !leading?10:dir.x*5+(i===0?-3:1),outer&&!leading?-5:eld?-23:-12+k%4,1.83)
    }
  })
  return [bone,magma?0xff6b13:tip]
}
function insect({grid,tube,rod,jewel},k){
  const [bone,body,edge]=[
    [0xf6dfde,0x7bd9ba,0xe9a6ee],[0x20151b,0xf5750a,0xffc14e],[0x797872,0x9fcabb,0xd0a2df],
    [0x79474a,0x93c666,0xe1edad],[0x744525,0xdda864,0xffe5af],[0x8c5d1f,0xd09a48,0xffe3a2],
    [0x153a36,0x169668,0x8ad639],[0x4b7834,0x456c28,0xacc950],[0x30252a,0x8ea6ac,0xecfcff],[0x412939,0x6b495d,0xd5bdb0]
  ][k-1]
  const monarch=k===2,luna=k===4,beetle=k===7,leaf=k===8,moth=k===10,fairy=k===1,thin=[3,5,6,7].includes(k)
  const extent=[[[108,65],[61,-42]],[[103,58],[68,-48]],[[128,38],[124,-24]],[[104,48],[60,-32]],[[119,53],[81,-34]],
    [[115,44],[89,-28]],[[110,32],[119,-32]],[[114,63],[85,-49]],[[109,56],[82,-49]],[[111,57],[73,-51]]]
  for(let q=0;q<2;q++){
    const [x,y]=extent[k-1][q],z=q?-4:3,cap=beetle&&!q,sign=q?-1:1
    const A=V(5,sign*2,z*.25),B=V(x,y,z-5),dir=B.clone().sub(A).normalize(),side=V(-dir.y*sign,dir.x*sign)
    const radius=(thin?(cap?19:k===3?14:17):leaf?19:monarch?29:26)*(q?.91:1)
    const axis=curve(A,move(mix(A,B,.58),q?-3:1,sign*(k===6?-12:5),cap?12:5),B)
    if(leaf){
      tube(axis,t=>2.4-1.8*t,bone)
      for(let i=1;i<=10;i++)for(let d of [-1,1]){
        const u=.078*i+(d+1)*.017,a=axis(u),w=22*sin(u*PI)**.54
        const b=axis(u+.165).addScaledVector(side,d*w),f=curve(a,move(mix(a,b,.5),0,2,4),b)
        const wd=b.clone().sub(a).normalize(),r=V(-wd.y,wd.x)
        grid('silk',15,4,(t,v,j)=>{
          const h=.018+sin(PI*t)*(.82+.2*(j%2))
          return [move(f(t).addScaledVector(r,(2*v-1)*h*5.8),0,0,h*sin(v*PI)*2),dye(body,edge,(v*.7+t*.5)*(.8+.2*(i%2)))]
        })
        tube(f,t=>.52-.49*t,edge,'silk',8,4)
      }
      continue
    }
    function face(t,v){
      const a=axis(t)
      const s=sin(t*PI)**(q?.48:monarch||fairy?.61:.52)*radius*(.55+.94*t)
      const wave=(fairy?.095:moth?.05:.009)*cos((fairy?5:9)*PI*t)
      if(!q){
        // The rounded leading edge supports a long upper lobe.
        if(monarch||luna||fairy||moth){
          a.x+=s*(1-v)*((luna?.38:.72)-.92*t)
          a.y+=s*(v>.5?(fairy?.06:-.1):.06)*sin(PI*t)
          a.x-=s*.52*(1-v)**2*sin(PI*t)
          a.y+=s*(.38-v)*sin(PI*t)*.24
        }
        if(k===3)a.y-=5*sin(PI*t)
      }else if(!thin){
        a.x-=s*v*.4
        a.y+=s*(1-v)*.44
      }
      a.addScaledVector(side,(2*v-1)*s*(1+wave)*(v<.5&&!q?1.04:.88))
      a.z+=s*sin(PI*v)*(cap?.61:.18)+v*2*t
      return a
    }
    const enamel=cap?'steel':monarch||luna||moth?'silk':k===3||k===9?'mist':'glass'
    const tone=beetle&&q?0xae8057:body,tip=beetle&&q?0xffdead:edge
    grid(enamel,32,16,(t,v)=>{
      const margin=min(v,1-v,1-t)
      let c=dye(tone,tip,.38+.34*sin(8*t+v*3)-.12*cos(v*10))
      if(monarch)c=margin<.096||(!q&&t>.78&&v>.61)?bone:dye(tone,tip,(1-t)*.84+.2*sin(v*15))
      if(moth)c=margin<.19?dye(bone,edge,.5+.45*cos(60*margin+2*sin(t*32))):dye(body,bone,v*.72)
      if(cap)c=dye(bone,dye(body,edge,sin(PI*t)**4),sin(PI*v)**2)
      return [face(.001+.998*t,v),tint(c,.65+t*.45+.1*sin(v*45))]
    })
    for(const d of [0,1])tube(t=>face(t,d),t=>(monarch?2:luna&&d?1.9:cap?1.35:.84)*(.6+.45*sin(t*PI)),
      luna&&(!d||q)?edge:bone,'satin',32,6)
    if(cap)continue
    const vein=monarch?1.18:moth?.48:fairy?.66:.42
    const count=k===3||k===5?10:k===6?5:6
    for(let i=0;i<count;i++){
      const u=(i+.5)/count
      const path=t=>face(t*(.83+.16*sin(u*PI)),.5+(u-.5)*t**.7+.052*sin(PI*t*2+i)*sin(PI*t))
      tube(path,t=>vein*(1.24-.77*t),luna?edge:bone,'silk',17,5)
      if(k===3||k===5||k===6||monarch){
        const start=.51+.15*sin(i)
        const t0=start*(.83+.16*sin(u*PI))
        const v0=.5+(u-.5)*start**.7+.052*sin(PI*start*2+i)*sin(PI*start)
        const v1= i<count*.5?0:1
        tube(a=>face(t0+a*(.86+.11*sin(u*PI)-t0),v0+(v1-v0)*a**1.6),
          vein*.71,bone,'silk',12,4)
      }
    }
    if(monarch&&!q){
      for(let i=0;i<4;i++){
        const u=.80+.046*i
        for(let d=0;d<3;d++)jewel(face(u,.66+d*.095),2.1,1.8,1.84,d===2?0xffefcd:edge,'silk',6)
      }
    }
    if(monarch)for(let i=0;i<18;i++){
      const u=.19+.77*i/17
      for(const d of [.035,.967])jewel(face(u,d),1.03,1.15,1.08,0xffefd7,'silk',5)
      if(i<7)jewel(face(.95,(i+1)/8),1.1,1.2,1,0xffebb9,'silk',5)
    }
    if(fairy){
      for(const d of [-1,1]){
        const a=face(.68,.5+d*.19)
        tube(u=>move(a,cos(10*u)*9*u,sin(10*u)*d*10*u,.5),u=>.2+.43*u,bone,'light',27,5)
      }
      if(q)tube(arc(B,[64,-54],[79,-63],[89,-57],[85,-51],[80,-54]),u=>1.5-u,bone,'silk',24)
    }
    if(luna||moth){
      const a=face(q?.55:.57,q?.36:.74)
      for(const [r,c] of [[6,bone],[4.7,edge],[3.2,luna?0xb58948:0x2e1c27]])jewel(a,r*.74,r,3.8-r*.45,c,'satin')
      if(luna&&q){
        const tail=arc(face(.55,.76),[44,-43],[41,-61],[51,-79])
        tube(tail,u=>.48+sin(u*PI)**.45*(11*(1-u)**2+2.25),u=>dye(body,edge,u),'silk',19)
      }
    }
  }
  if(fairy||moth||luna)tube(arc([6,5,0],[15,31,0],[25,40,0],[31,36,0],[27,32,0]),u=>1.25-u,bone,'silk',22)
  return [bone,edge]
}
// Bevelled plate stock, concentric axle bearings and exposed linkages.
function machine({grid,tube,plate,rod,jewel},k){
  const clock=k===1||k===9,nano=k===7,jet=k===2,gold=k===5,air=k===10
  const [hull,edge,accent]=[
   [0x915530,0xffc671,0xf1dbac],[0x353f50,0x7b9ab9,0x14beff],[0x8993a4,0xedf8ff,0x475765],
   [0x747880,0xcbd3db,0x383d48],[0x69452e,0xffd378,0xffaf2e],[0x535154,0x979899,0x64483b],
   [0x518699,0xc7eafa,0x55edff],[0x495562,0xa6b4c3,0x62eee8],[0x8e542f,0xf5cf7c,0xede4ca],[0x535e6d,0xacb9c9,0xff493f]
  ][k-1]
  const dark=tint(hull,.3),A=V(7,0),H=V(k===1?46:k===6?53:43,k===9?18:31)
  function axle(p,r,gear=clock){
    if(gear)for(let i=0;i<12;i++){
      const d=V(cos(i*PI/6),sin(i*PI/6))
      rod(p.clone().addScaledVector(d,.8*r),p.clone().addScaledVector(d,1.16*r),r*.195,r*.16,edge,'steel',5)
    }
    for(const [f,z,c] of [[1,.43,dark],[.87,.55,edge],[.65,.63,hull],[.37,.72,edge],[.21,.79,dark]])
      rod(move(p,0,0,-z*r),move(p,0,0,z*r),f*r,f*r,c,'steel',12)
  }
  const beam=(a,b,r,col,z=0,mat='steel')=>{
    const d=b.clone().sub(a).normalize(),up=V(-d.y,d.x)
    const pos=(u,w)=>mix(a,b,u).addScaledVector(up,r*w).toArray()
    plate([pos(0,-.53),pos(.17,-1),pos(.86,-1),pos(1,-.57),pos(1,.57),pos(.86,1),pos(.17,1),pos(0,.53)],z,r*.53,col,mat)
  }
  const blade=(a,b,r,col)=>{
    const d=b.clone().sub(a).normalize(),up=V(-d.y,d.x)
    const pt=(u,w)=>mix(a,b,u).addScaledVector(up,r*w)
    const poly=[pt(0,0),pt(.23,-.92),pt(.81,-.69),pt(1,.65),pt(.37,1),pt(.08,.6)]
    plate(poly.map(v=>v.toArray()),0,r*.42,col,'steel',.76)
    for(const s of [-1,1]){
      const h=r*.43*s
      plate([pt(.2,0),pt(.38,.62),pt(.92,.54),pt(.5,.11)].map(v=>v.toArray()),h,.22,edge)
      if(!clock&&!nano)plate([pt(.09,0),pt(.3,-.55),pt(.52,-.46),pt(.26,.19)].map(v=>v.toArray()),h,.23,dark)
    }
    if(nano)for(const h of [-1,1])tube(arc(pt(.04,0),move(pt(.38,-.1),0,0,4*h),move(pt(.52,-1.2),0,0,5*h),move(pt(.67,-1.36),0,0,3*h),pt(.97,.52)),.71,tint(accent,2),'light',16,5)
  }
  if(clock||k===3||k===4||k===6){
    const J=V(24,4)
    beam(A,J,6,hull);beam(J,H,5.6,hull)
    rod(move(J,-5,5),move(H,-2,3),2,2,edge)
    rod(move(J,-6,6),move(mix(J,H,.58),-4,4),3,3,dark)
    axle(J,7);axle(H,8.7)
  }
  if(k===1||k===6){
    const ends=k===1?[[40,-27],[72,-26],[104,-13],[122,22]]:[[19,-20],[43,-24],[68,-27],[95,-28],[124,-35]]
    const list=ends.map(([x,y],i)=>curve(H,move(mix(H,V(x,y),.5),i*1.45,i*2,-1),V(x,y,-8)))
    list.forEach((f,i)=>{
      tube(f,u=>2.45-u*1.7,hull,'steel',10)
      rod(f(.42),f(.51),2.5,2.5,edge)
      if(i){
        const face=(t,v)=>mix(f(t),list[i-1](t),v).lerp(H,.118*t**5*sin(PI*v)).add(V(0,0,sin(PI*v)*t*4))
        grid(k===1?'silk':'steel',13,12,(t,v)=>[face(max(.001,t),v),tint(k===1?accent:edge,.48+.5*sin(v*PI))])
        if(k===6)for(let j=1;j<5;j++)jewel(face(.89,j*.2),.83,.83,1,hull,'steel',5)
      }
      if(i===list.length-1)for(let j=0;j<3;j++)beam(f(j/3),f((j+1)/3),k===6?4.4:2.1,edge)
    })
    if(k===6)tube(arc(H,[58,45],[65,48]),2.2,edge,'steel')
    else axle(V(21,-9),5.8)
  }else if(k===4){
    // Twin hydraulic links meet at the raised shoulder. The outer fork
    // shields the return hose without covering the exposed piston rod.
    const elbow=V(62,34,-2),knuckle=V(96,8,-8)
    beam(H,elbow,8,edge)
    const piston=(a,b,r)=>{
      const m=mix(a,b,.58)
      rod(a,b,r*.64,r*.64,edge,'steel',10)
      rod(a,m,r,r,hull,'steel',12)
      for(const t of [.03,.12,.48,.56])rod(mix(a,b,t),mix(a,b,t+.044),1.16*r,1.16*r,dark)
    }
    const A1=V(82,-20,-8),tip=V(123,-45,-16)
    piston(elbow,A1,4)
    blade(mix(elbow,A1,.55),V(90,-38,-12),8,edge)
    beam(elbow,knuckle,8.6,edge)
    beam(mix(elbow,knuckle,.23),mix(elbow,knuckle,.8),4.3,hull,3.6)
    beam(mix(elbow,knuckle,.23),mix(elbow,knuckle,.8),4.3,hull,-3.6)
    blade(knuckle,tip,10.5,edge)
    piston(move(elbow,1,-9,-2),move(knuckle,9,-24,-3),3.7)
    tube(arc([8,-5,-2],[19,-15,-6],[36,-13,-8],[48,6,-9],elbow),1.78,dark,'shell',22)
    tube(arc([6,-5,-2],[26,-9,0],[44,0,0],[53,19,1],elbow),1.35,dark,'shell',22)
    piston(V(20,13),V(51,41),3.8)
    axle(elbow,9);axle(knuckle,6);axle(mix(elbow,A1,.57),4)
  }else if(jet||air){
    beam(A,V(53,0),10,dark)
    const path=jet?[[28,8],[53,13],[117,-15],[124,-33],[58,-15],[39,-16]]:
      [[28,19],[40,23],[120,-19],[123,-38],[42,-18],[24,-22]]
    plate(path,0,4.2,hull)
    for(const s of [-1,1]){
      plate([[45,air?15:9],[112,-17],[114,-22],[72,-11],[48,-8]],s*4,1,edge)
      rod(V(56,-10,5*s),V(115,-26,5*s),1.6,1,jet?accent:dark,jet?'light':'steel')
      for(let i=0;i<3;i++)beam(V(60+i*16,3-i*7),V(60+i*16,-10-i*4),1,hull,5*s)
    }
    blade(V(32,11),V(air?59:76,air?51:40,-5),7,hull)
    blade(V(32,-9),V(air?52:69,-41,0),6.3,hull)
    beam(V(25,-30),V(23,36),13,edge)
    beam(V(23,-33),V(23,37),10.4,hull)
    for(const s of [-1,1]){
      beam(V(23,-22),V(23,27),7.5,dark,6*s)
      for(let i=0;i<6;i++)beam(V(18,7+i*3),V(28,7+i*3),1,jet?accent:edge,10.4*s,jet?'light':'steel')
      beam(V(23,-20),V(23,-3),5.9,jet?accent:hull,10.2*s,jet?'light':'steel')
    }
    rod(V(25,-24),V(25,-34),10,8,dark)
    rod(V(25,-34),V(25,-36),7,6,jet?accent:edge,jet?'light':'steel')
    if(air)for(const x of [61,87])blade(V(x,-11-(x-61)*.3),V(x,-39),4,hull)
  }else if(k===8){
    for(const s of [-1,1]){
      const c=V(80,s*28,s*6-16)
      beam(A,c,7,hull);beam(mix(A,c,.25),mix(A,c,.67),8,edge)
      const hub=(angle,r,h)=>move(c,r*cos(angle),r*sin(angle)*.61+h*.79,r*sin(angle)*.79-h*.61)
      for(let l=0;l<2;l++)tube(u=>hub(tau*u,36,l*3-1.5),1.92,l?hull:edge,'steel',42,6)
      for(let i=0;i<4;i++){
        const a=i*PI/2
        rod(c,hub(a,36,-1),1.6,1.1,dark)
        const at=(r,w,h)=>hub(a+.53+w,r,h)
        grid('steel',8,6,(t,v)=>[at(3+28*t,.22*sin(v*tau)/(t+.6)+.25*t,1+cos(v*tau)*.83+sin(v*tau)*1.4),edge],true)
      }
      axle(c,6,false);jewel(move(c,0,0,5),2.3,2.3,1,accent,'light')
    }
  }else if(gold){
    for(const [x,y,r] of [[119,53,17],[116,1,16],[91,-42,13]]){
      const b=V(x,y,-6),a=move(A,2,y*.22)
      const d=b.clone().sub(a).normalize(),up=V(-d.y,d.x)
      const pt=(u,v)=>mix(a,b,u).addScaledVector(up,(2*v-1)*r*(.42+.69*sin(u*2))).addScaledVector(d,u**3*(v-1)*20)
      grid('light',19,10,(u,v)=>[pt(u,v),dye(0xffda66,0xb46527,u)])
      for(const t of [0,1])tube(u=>pt(u,t),1.9,edge,'steel',14)
      for(let i=0;i<=12;i++)tube(v=>pt(i/12,v),.46,edge,'light',2,5)
      for(let i=1;i<6;i++)tube(t=>pt(t,i/6),.31,edge,'light',14,4)
      beam(a,pt(.29,.51),4,hull);axle(a,5,false)
    }
  }else{
    if(nano){beam(A,V(29,2),5,hull);axle(V(21,0),7,false);jewel(V(21,0,5),4,4,3,accent,'light')}
    const fan=nano?[[112,55],[121,13],[104,-25],[74,-52]]:
      [[123,55],[124,29],[112,4],[97,-16],[80,-30],[63,-40],[44,-46]]
    for(const [i,[x,y]] of fan.entries()){
      const a=nano?V(23+i,5-3*i):move(H,-i*3,-5*i),b=V(x,y,-6-i*.9)
      if(nano)rod(A,a,1.8,1,accent,'light')
      if(!clock)blade(a,b,nano?9.5:6.9,hull)
      else{
        beam(a,mix(a,b,.63),2.3,hull)
        blade(mix(a,b,.47),b,5.9,accent)
        const d=b.clone().sub(a).normalize(),side=V(-d.y,d.x)
        for(const s of [-1,1]){
          tube(t=>mix(a,b,.26+.5*t).addScaledVector(side,s*(1+4*sin(t*PI))),.91,edge,'steel',13)
          tube(t=>mix(a,b,.57).addScaledVector(d,cos(t*9)*6*t).addScaledVector(side,s*sin(t*9)*5*t),.63,edge,'steel',18,4)
        }
        axle(mix(a,b,.28),4.8)
      }
    }
  }
  return [hull,accent]
}
function elemental({grid,tube,jewel,rod},k){
  const [root,mid,tip]=[
    [0xffe365,0xff7305,0xf22108],[0x2e6595,0x88d6fa,0xeaedff],[0x215ac1,0x56c9ff,0xf0fbff],
    [0xaaf7df,0x67c7b4,0x378882],[0x31255f,0xaa5fc9,0x5a95fa],[0x592585,0xb56bf2,0xf0c0ff],
    [0xae6e1a,0xffdb64,0xfff1c1],[0x131322,0x3a3043,0x151123],[0x156193,0x56bcd9,0xd9f9ff],[0x365125,0x8dbc47,0xffec92]
  ][k-1]
  let seed=391*k
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647)
  const A=V(6,0)
  if(k===2||k===6){
    function shard(a,b,r){
      const d=b.clone().sub(a).normalize(),side=V(-d.y,d.x).normalize(),up=d.clone().cross(side).normalize()
      const offset=rnd()*6
      grid('crystal',3,5,(t,v,i,j)=>{
        const u=[0,.3,.76,1][i],w=r*[.04,.77,1,.01][i]
        const p=mix(a,b,u).addScaledVector(side,w*cos(v*tau+offset)).addScaledVector(up,w*sin(v*tau+offset))
        return [p,tint(i===0?root:i===3?tip:dye(mid,tip,rnd()*.48),.45+rnd()*.8)]
      },true)
      for(let i=0;i<2;i++){
        const angle=i*tau/5+offset,m=mix(a,b,.76).addScaledVector(side,r*cos(angle)).addScaledVector(up,r*sin(angle))
        rod(m,b,.49,.04,tip,'light',4)
      }
    }
    const ice=k===2
    const crystals=ice?[[119,65],[102,42],[117,27],[89,14],[102,-5],[79,-14],[60,-28],[53,-51],[33,-37]]:
      [[106,66],[71,61],[107,14],[76,-23],[55,-46]]
    for(const [i,[x,y]] of crystals.entries()){
      const a=move(A,0,0,rnd()*3-2)
      const b=V(x,y,rnd()*12-7)
      shard(a,b,ice?8:11.5)
      for(const d of [-1,1])shard(a,V(x*(.41+.22*rnd()),y*.61+13*rnd(),d*(6+10*rnd())),ice?6:8)
      if(ice&&i%2===0){
        const p=mix(a,b,.81)
        shard(p,move(p,1,-14-i*1.6,1),2.5)
      }
    }
  }else if(k===3){
    for(let i=0;i<24;i++)jewel(V(rnd()*38,23*rnd()-11,rnd()*11-7),13,8,7,dye(0x29334a,0x737f99,rnd()),'silk')
    function spark(a,b,order){
      const n=order?17:8,ps=[a]
      for(let j=1;j<n;j++)ps.push(move(mix(a,b,j/n),8*rnd()-4,11*rnd()-5,8*rnd()-4))
      ps.push(b)
      for(let j=0;j<n;j++){
        const h=(order?.97:.57)*(1.2-j/n)
        rod(ps[j],ps[j+1],h,h*.92,tint(tip,2),'light',5)
        rod(ps[j],ps[j+1],h*3,h*2.8,mid,'glow',6)
        if(order&&j%5===1)spark(ps[j],move(ps[j],min(18,126-ps[j].x),48*rnd()-24,-5),false)
      }
    }
    for(const [x,y] of [[117,66],[121,25],[116,-14],[89,-46],[55,-54]])spark(A,V(x,y,-7),true)
  }else if(k===7||k===10||k===5){
    for(const s of [-1,1]){
      const lower=s<0,leaf=k===10,rune=k===7
      const B=lower?V(83,-52,-7):V(113,66,-4)
      const line=t=>move(mix(A,B,t),0,7*sin(t*tau)*s,4*sin(t*PI))
      const point=(t,v)=>move(line(t),-v*sin(PI*t)*9,v*sin(PI*t)*(lower?16:24),v*4+3*sin(PI*t)*(1-v*v))
      if(!rune)grid(leaf?'silk':'glass',29,14,(t,u)=>{
        const v=u*2-1
        const tone=leaf?dye(root,mid,.42+.4*sin(12*t+2.1*v)+rnd()*.14):
          dye(root,dye(0x682875,0x2671bb,.5+.43*cos(11*t+v*5)),rnd()*.5+.33*sin(9*v+5*t))
        return [point(.001+t*.998,v),tint(tone,1-.61*abs(v))]
      })
      for(const d of [-1,1]){
        const outer=t=>point(t,d)
        tube(outer,t=>.15+(leaf?3.1:rune?1.12:.62)*(1-t**2),leaf?0x825738:rune?mid:tip,leaf?'shell':'light',28)
        if(rune){
          const f=t=>point(t,d*.59)
          tube(f,.54,tip,'light',27)
          for(let j=0;j<10;j++){
            const u=.23+.056*j,p=point(u,.79*d)
            const shape=[
              [[-1.8,-1.4],[0,2],[1.8,-1.4],[-1,-.3]],
              [[-.6,-2],[-1,1.9],[1.5,.4],[-1.4,-.6]],
              [[-1.3,-1.1],[.2,1.7],[1.3,-.8],[.1,-1.7],[-1.3,-1.1]],
              [[1.3,-1.2],[-1.3,-.5],[1.2,.7],[-1.4,1.3]],
              [[1.1,2],[-1.5,1],[-1.4,-1.3],[1.7,-1.4]]
            ][(j+(d+1)*2)%5]
            tube(arc(...shape.map(([x,y])=>move(p,x,y))),.4,tip,'light',8,4)
          }
        }
        if(leaf)for(let j=1;j<5;j++){
          const u=j*.185,a=outer(u),b=move(a,12,12*d,2)
          tube(t=>mix(a,b,t),t=>.09+sin(PI*t)*3.2,t=>dye(root,mid,t),'silk',10)
          tube(t=>point(u-.11+.11*t,d*t),.93,root,'shell')
        }
      }
      if(leaf){
        tube(t=>point(t,0),t=>2.1-1.67*t,0x775237,'shell',24)
        for(let j=0;j<3;j++){
          const center=point(.32+.17*j,j%2?.42:-.35)
          for(let h=0;h<5;h++)jewel(move(center,3*cos(tau*h/5),3*sin(tau*h/5),1.8),2.55,2.55,2.6,tip,'light',6)
          jewel(move(center,0,0,3),2.7,2.7,2.7,0xffb939,'light')
        }
      }else{
        if(rune)tube(t=>move(line(t),12*sin(t*tau),13*sin(t*tau),20*cos(t*tau)*sin(t*PI)),1.1,tip,'light',31)
        for(let i=0;i<(rune?16:63);i++){
          const a=move(point(.1+rnd()*.86,rnd()*2.8-1.4),0,0,rnd()*9-4),r=.18+rnd()*.64
          jewel(a,r,r,r,rune?tip:0xd6dcff,'light',5)
          if(i%7===0)for(let d=0;d<2;d++)jewel(a,d?.39:2.6,d?2.7:.39,.58,0xffffff,'light',5)
        }
      }
    }
  }else{
    const fire=k===1,water=k===9,dark=k===8
    const points=water?[[104,27],[114,18],[83,18],[74,-51],[63,-41]]:
      [[115,67],[93,59],[75,53],[118,39],[106,13],[92,0],[76,-12],[67,-47],[52,-39],[41,-37]]
    for(const [i,[x,y]] of points.entries()){
      const a=move(A,1,rnd()*7-4,rnd()*8-4),b=V(x,y,rnd()*14-7)
      const dir=b.clone().sub(a).normalize(),side=V(-dir.y,dir.x)
      const bow=curve(a,move(mix(a,b,.53),water?18:-4,water?(y>0?73:22):-9,9),b)
      const f=t=>move(bow(t).addScaledVector(side,(water?1.8:fire?4:7)*sin(17*t+i)*(t+.08)),0,0,sin(t*14+i)*5*t)
      const radius=water?7.4:fire?8.3:9.9
      for(let j=0;j<3;j++){
        const wave=t=>f(t).addScaledVector(side,sin(PI*t)*sin(10*t+j)*j*(fire?6.2:5))
        tube(wave,u=>.07+(radius-j*3.24)*(1-u)**.74*(1+.37*sin(21*u+i+j))*(.23+.77*min(1,u*6)),u=>{
          const t=min(u*1.14,1)
          if(water)return dye(mid,tip,.16+j*.38)
          return tint(dye(dye(root,mid,t*1.8),tip,(t-.48)*2),j===1?1.39:.87)
        },j===0&&fire?'light':fire||water?'glass':'mist',32,7)
      }
      if(!dark)tube(u=>move(f(u),0,0,sin(PI*u)*radius*.8),u=>1.4*(1-u)+.06,u=>dye(root,tip,u), 'light',28,5)
      if(fire||water){
        for(let j=0;j<2;j++){
          const start=.32+.24*j
          const h=f(start),d=move(h,18+rnd()*11,(water?-14:18)*(j?1:.73),rnd()*7)
          tube(curve(h,move(h,16,-3,4),d),t=>3.6*(1-t)**1.2+.085,t=>dye(mid,tip,t),'glass',16,6)
        }
      }
      if(fire||water)for(let h=0;h<4;h++){
        const p=move(f(.66+.33*rnd()),24*rnd()-8,27*rnd()-11,8*rnd()-3)
        jewel(p,.45+rnd(),1+rnd()*1.7,.92,fire?0xffab24:tip,'light',5)
      }
    }
  }
  return [root,tip]
}
export function buildWings(code){
  const [family,id]=code.split('-'),k=Number(id)
  const generator={FTH:feathers,DRC:leather,INS:insect,FND:leather,MECH:machine,ELE:elemental}[family]
  if(!generator||!Number.isInteger(k)||k<1||k>10)throw Error('Unknown wing variant '+code)
  const root=new T.Group();root.name=code
  const p=panel(),m=panel()
  const [base,accent]=generator(p,k+(family==='FND'?10:0))
  clasp(m,base,accent)
  m.attach(root,'Mount',1,true)
  p.attach(root,'Left',-1)
  p.attach(root,'Right',1)
  return root
}
