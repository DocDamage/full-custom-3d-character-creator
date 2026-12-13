// Horn and tail atlas • local centimetres, +Y up, +Z towards the face.
// Each profile follows a 3D centreline. An orthonormal frame is transported
// along the samples so ribs, locks and armour follow even a complete coil.
import * as T from 'three'
const {PI,sin,cos,abs,sqrt,min,max,pow,floor}=Math, tau=PI*2, sides=[-1,1]
const V=(...v)=>new T.Vector3(...v), vec=a=>a.isVector3?a:V(...a)
const add=(a,...v)=>vec(a).clone().add(V(...v)), lerp=(a,b,t)=>vec(a).clone().lerp(vec(b),t)
const sat=t=>min(1,max(0,t)), sm=t=>sat(t)**2*(3-2*sat(t))
const col=c=>c.isColor?c:new T.Color(c)
const dye=(a,b,t)=>col(a).clone().lerp(col(b),sat(t)), tint=(a,s)=>col(a).clone().multiplyScalar(s)
const ramp=(a,b,c,u)=>dye(dye(a,b,u*1.8),c,(u-.55)*2.23)
const sample=(f,...args)=>typeof f==='function'?f(...args):f
function path(points){
  if(typeof points==='function')return points
  const line=new T.CatmullRomCurve3(points.map(vec))
  line.arcLengthDivisions=max(28,points.length*9)
  return t=>line.getPointAt(sat(t))
}
function frames(points,n,up=V(1,0,0)){
  const f=path(points),ring=[]
  for(let i=0;i<=n;i++){
    const u=i/n,d=f(min(1,u+.001)).clone().sub(f(max(0,u-.001))).normalize()
    if(abs(d.dot(up))>.9998)up=abs(d.z)<.7?V(0,0,1):V(0,1,0)
    const y=d.clone().cross(up).normalize()
    up=y.clone().cross(d).normalize()
    ring.push([up,y,d])
  }
  // Positive height runs toward the dorsal ridge at the tail root.
  const point=(u,x=0,height=0,length=0)=>{
    const s=sat(u)*n,i=min(n-1,floor(s)),p=f(sat(u)).clone()
    for(const [axis,r] of [[0,x],[1,-height],[2,length]])if(r)
      p.addScaledVector(lerp(ring[i][axis],ring[i+1][axis],s-i).normalize(),r)
    return p
  }
  point.polar=(u,a,r,l=0)=>point(u,r*cos(a),-r*sin(a),l)
  return point
}
const finishes={
  keratin:[.08,.48],silk:[.06,.66],velvet:[.01,.85],scute:[.18,.48],
  pearl:[.37,.26],metal:[.69,.31],crystal:[.27,.21,0x211139],
  halo:[.22,.32,0x996429],heat:[.12,.42,0xa03509],ice:[.21,.29,0x338ec0],
  ether:[.18,.37,0x23174d],membrane:[.06,.49,0,.84]
}
function sculpture(code){
  const bins=new Map()
  let seed=29*Number(code.slice(-2))+17
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  function grid(material,n,s,fn,closed=true){
    if(!bins.has(material))bins.set(material,{p:[],c:[],ix:[]})
    const {p,c,ix}=bins.get(material),o=p.length/3,w=closed?s:s+1
    for(let i=0;i<=n;i++)for(let j=0;j<w;j++){
      const [v,hue]=fn(i/n,j/s,i,j),color=col(hue)
      p.push(v.x,v.y,v.z);c.push(color.r,color.g,color.b)
      if(!i||j===s)continue
      const a=o+i*w+j,b=o+i*w+(j+1)%w
      ix.push(a-w,b-w,b,a-w,b,a)
    }
    if(closed)for(let i=1,b=o+n*w;i<s-1;i++)ix.push(o,o+i+1,o+i,b,b+i,b+i+1)
  }
  function tube(points,radius,hue,mat='keratin',n=14,s=9,shape=null,up){
    const f=frames(points,n,up)
    grid(mat,n,s,(u,v,i,j)=>{
      const a=v*tau,r=max(.005,sample(radius,u,a,i,j))
      const p=shape?shape(f,u,a,r,i,j):f.polar(u,a,r)
      return [p,sample(hue,u,a,i,j)]
    })
    return f
  }
  const bar=(a,b,r,t,c,m='metal',s=10)=>tube(u=>lerp(a,b,u),u=>r+(t-r)*u,c,m,1,s)
  const bead=(o,x,y,z,h,m='keratin',s=9)=>grid(m,7,s,(u,v)=>{
    const a=(.002+u*.996)*PI
    return [add(o,sin(a)*cos(v*tau)*x,sin(a)*sin(v*tau)*y,-cos(a)*z),sample(h,u,v)]
  })
  // Radially tapered, longitudinally fluted keratin, with growth rings.
  function tine(points,r,base,tip,ribs=0,mat='keratin',power=.83,s=12,n=max(15,ribs*4)){
    const rings=(t,a)=>(.45+.55*cos(tau*t*ribs+.24*sin(a*3+7*t)+.21*cos(7*t)))**2*(ribs?sm((.95-t)*3):0)
    return tube(points,(t,a)=>r*(1-t)**power*(1+.116*rings(t,a)+.035*cos(5*a+t*3)),
      (t,a)=>tint(dye(base,tip,t**1.18),(.82+.1*cos(5*a+3*t)+.27*rings(t,a))*(.76+.24*sm(t*6))),mat,n,s)
  }
  function finish(){
    const group=new T.Group();group.name=code
    for(const [key,{p,c,ix}] of bins){
      let g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(p,3))
      g.setAttribute('color',new T.Float32BufferAttribute(c,3))
      g.setIndex(ix)
      if(key==='crystal'){
        g=g.toNonIndexed();g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
      }
      g.computeVertexNormals()
      const [metalness,roughness,emissive=0,opacity=1]=finishes[key]
      const mat=new T.MeshStandardMaterial({vertexColors:true,metalness,roughness,emissive,
        side:T.DoubleSide,opacity,transparent:opacity<1,depthWrite:opacity===1})
      mat.name=code.slice(0,2)+'_'+key
      const mesh=new T.Mesh(g,mat);mesh.name=code+'_'+key;group.add(mesh)
    }
    return group
  }
  return {grid,tube,tine,bead,bar,rand,finish}
}
const ivory=0xffedce, bone=0xc9a87e, ash=0x76604c, ebony=0x30272a, gold=0xe5a94e, steel=0x96a1b2
const dusk=0x302d35, copper=0xad6529
function infernal(p,k,d){
  const {tine,tube,grid}=p
  const pt=(x,y,z)=>V(d*x,y,z)
  const main=(points,...rest)=>tine(points.map(a=>pt(...a)),...rest)
  if(k===1)main([[4,4,5],[6.8,7,6],[10.9,10,3],[12.2,13,-1],[10.5,14.5,-6],[10,17.5,-9]],2.9,0x716056,ebony,16)
  if(k===2||k===16){
    const ram=k===2
    main(ram?[[3.5,6,4],[7,9,3],[12,11,-2],[16,7,-8],[16.5,0,-9],[15,-6,-4],[14,-6,3],[15.3,-2.5,8],[19,0,10]]:
      [[3,5,5],[7,8.7,4],[12.6,10.2,-2],[16,6,-7],[16,-2,-8],[15,-7,-3],[14,-7,3.5],[15.5,-2,8],[19,1,7]],
      ram?3.8:4.65,ram?0x947459:0xbe9163,ram?0x66503c:0xe7c692,ram?26:32,'keratin',ram?.66:.56,16)
  }
  if(k===3)main([[4,4,5],[7.5,8,4],[9.7,12,0],[11,14,-6],[11,15,-11],[9,17,-15]],3,0x5a5352,0x201f26,0,'pearl',.85,20,34)
  if(k===4){
    for(let i=0;i<8;i++){
      const a=.18+i*.389,x=sin(a),z=cos(a),alt=i%2===0
      const b=V(d*x*7,4+cos(a)*1.2,8.2*z)
      const tip=add(b,d*x*(alt?3:6),alt?9:4.5,z*3.8-(alt?4:2))
      tine([b,add(lerp(b,tip,.52),d*x,-.4,z*1.1),tip],alt?1.88:1.47,ash,ivory,4,'keratin',.86,9)
    }
    main([[5,2.4,2],[9,2,-1],[13,4,-4]],1.6,ash,bone,3)
  }
  if(k===5)main([[5,3,1],[9.5,3,1],[14,3.7,3],[17,6,6],[16,10,9],[14,14,10]],3.35,0xc39c72,0x211d22,9,'keratin',.76,18,52)
  if(k===6||k===30){
    const insect=k===30
    const line=main(insect?[[4,3,6],[8,6,7],[11,11,5],[10,15,1],[6,18,-4]]:
      [[4,4,5],[8,6,5],[12,9,3],[13,13,-2],[11,17,-6]],insect?2.2:2.8,0x634338,0x211e28,insect?7:12,'scute')
    for(let i=0;i<4;i++){
      const u=.24+i*.157,b=line(u),l=insect?-1:i%2?-1:1
      tine([b,add(b,d*l*1.55,.5,-.26),add(b,d*l*(insect?2.9:3.8),insect?1.9:3,-1.1)],1.07-.14*i,ash,insect?0x261d1e:bone,0,'scute')
    }
  }
  if(k===7){
    const f=frames([pt(4.4,4,5),pt(7.3,7,5.7),pt(9.6,10.2,4.5)],16)
    grid('keratin',16,20,(u,v,i,j)=>{
      const a=tau*v,h=sin(7*j+5*d)*.8+cos(3*j+d)*.9
      const r=(2.9-.6*u)*(1+.09*sin(a*6+u)+.05*cos(9*u*PI))
      return [f.polar(u,a,r,h*u**5),tint(i===16?bone:0x735749,.71+.29*cos(a*6+u))]
    })
    for(let i=0;i<6;i++){
      const a=tau*i/6
      tine([f.polar(.65,a,1.82),f.polar(1,a,2.2,.3),f.polar(1,a,2.8,1.2+cos(6.2*i*i))],.63,ash,ivory,0,'keratin',.81,6)
    }
  }
  if(k===8||k===14)main(k===8?[[4,5,5],[6,10,4],[9,15,-2],[12,14,-9],[15,8,-15],[18,5,-18]]:
    [[3,5.4,5],[6.5,10,4],[12,16,-5],[15.5,15,-12],[17,9,-18],[15,-1,-16]],
    k===8?2.9:3.18,0xb49371,0x433326,k===8?19:16,'keratin',.71,16)
  if(k===9)main(d===-1?[[4,4,6],[8,6,6],[10,8,3],[9.5,11,2],[8,13,5],[9.4,15,6]]:
    [[4,4,6],[7,7,7],[12,9,4],[14,11,2],[12.8,14,0],[13.8,17,-3]],2.6,0x8f795f,dusk,13)
  if(k===10){
    main([[4,4,5],[8,7,6],[14,13,1],[18,12,-5],[19,6,-9],[21,4,-7],[24,8,-2]],3,0x665249,0x292124,19,'keratin',.66)
    main([[1.7,4,8],[3,7,9],[3,12,5],[6,15,1]],1.4,ash,bone,7)
    main([[5.7,3,5],[9.8,4,4],[13,7,1]],1.45,ebony,ash,5)
  }
}
function creature(p,k,d){
  const {tine,grid,tube,bead}=p,pt=(x,y,z)=>V(d*x,y,z)
  const spike=(points,r,ribs=2,a=ash,b=ivory)=>tine(points.map(v=>pt(...v)),r,a,b,ribs)
  if(k===11||k===12||k===13){
    spike([[1,2.4,9],[4,3.1,8.5],[7,4.9,5.7],[10,7,2]],1.29,4,0x65584e,0xdbc39e)
    for(let i=0;i<3;i++){
      const y=1.2-i*2.25
      spike([[5.7,y,4],[7.6,y-.1,3],[11.4-i*.96,y+1.7-i*.7,-1.4]],1.05-.13*i)
    }
    if(d>0)for(let i=0;i<(k===13?7:3);i++){
      const a=.86-.44*i,b=V(0,8.6*cos(a),8.8*sin(a))
      tine([b,add(b,0,2.4*cos(a),2*sin(a)-.3),add(b,0,5.2*cos(a),4.6*sin(a)-2)],1.59,ash,ivory,2)
    }
  }
  if(k===11){
    spike([[3.7,5,5.6],[7,9,3],[10,12,-2],[12,13.7,-7],[11.6,15,-13],[14.4,19,-17]],3.15,10,0x786555,0xd9c5a3)
    spike([[5,2,3],[9,2.6,1],[13,4,-4],[15,7,-10]],2.26,6)
    for(let i=0;i<3;i++){
      const x=5+i*2,y=6+i*2.4,z=5-i*3.5
      spike([[x,y,z],[x+.5,y+2,z],[x+.5,y+4.5,z-1]],1.24)
    }
  }
  if(k===12){
    spike([[3.5,5,4],[5.5,9,2],[7.2,14,-3]],1.95,6)
    const roots=[[5,5,3],[6,3,1],[6,.5,1],[6,-1.5,1]].map(q=>pt(...q))
    const tips=[[17,18,-16],[19,7,-17],[16,-2,-12],[11,-6,-8]].map(q=>pt(...q))
    const rays=tips.map((end,i)=>path([roots[i],add(lerp(roots[i],end,.62),d*(i===0?-1:.6),2.5-i*.44,0),end]))
    for(const [i,f] of rays.entries()){
      tine(f,1.68-.15*i,0x5b4c46,bone,3,'scute',.91,11,28)
      if(!i)continue
      grid('silk',18,14,(u,v)=>{
        const t=u*(1-.235*sin(PI*v)**.74)
        const point=add(lerp(rays[i-1](t),f(t),v),-d*sin(v*PI)*u,0,1.2*sin(v*PI)*u)
        return [point,tint(dye(0x55322c,0xe1b48a,t),.64+.36*sin(v*PI)+.081*cos(v*PI*12))]
      },false)
    }
  }
  if(k===13){
    spike([[4,5,1],[8,9,-2],[11.8,16,-10]],2.75)
    spike([[5,2,1],[10,4,-3],[15,8.8,-8]],2.17)
    for(let i=0;i<6;i++){
      const a=.88-i*.42,b=pt(4.5,6.7*cos(a),7.3*sin(a))
      tine([b,add(b,d*1.5,2*cos(a),2*sin(a)),add(b,d*(3+.7*cos(i)),5.5*cos(a),4.9*sin(a)-1.1)],1.29,ash,ivory,2)
    }
  }
  if([15,17,19,20].includes(k)){
    // Cupped ears with a darker inner ear and a rolled upper rim.
    const z=k===19||k===20?-2:-.7,h=k===17?4.7:k===15?6.4:8.5
    const g=(u,v)=>pt(5.7+8.6*u,h*u+2.8+(v*2-1)*2.94*(.01+sin(PI*u)**.84),z-u*3+1.49*cos(v*tau)*sin(u*PI))
    grid('velvet',19,10,(u,v)=>[g(u,v),dye(0x3a2626,0x967963,.13+.86*abs(cos(v*PI))**3)],false)
    for(const a of [0,1])tube(t=>g(t,a),t=>.04+.58*(1-t)**.55,0x89725d,'velvet',17,6)
  }
  if(k===15)spike([[3,5.5,4.9],[4,10,4.3],[6.5,14,1],[9,17,-4],[9.6,20,-9],[7,26,-11.4]],2.12,16,0x927259,0x302826)
  if(k===17){
    const stem=spike([[3,5.7,3],[6,9,3],[11.3,11,1.2],[16,13,-2.4],[18,17,-7],[17,22,-9.5],[14,26,-11]],1.62,0,0x77543b,0xdec39c)
    for(const [u,x,y,z,r] of [[.12,5.4,17,10,1.04],[.35,16,18.3,6,.83],[.51,9.4,23.5,-2,1.02],[.61,19.7,24,-16,.86],[.68,22.4,20.4,-9,.67]]){
      const a=stem(u),b=pt(x,y,z)
      tine([a,add(lerp(a,b,.46),d*(x>14?1:-1.2),-1,1.28),b],r,0x987153,0xf2dabb,0,'keratin',.7)
    }
    for(let i=0;i<12;i++)bead(stem.polar(.067,tau*i/12,1.45),.36,.55,.47,dye(ash,bone,(i%3)*.25))
  }
  if(k===18){
    const fringe=(a,u)=>pt((7+7*u)*sin(a),1+(8+9*u)*cos(a),-1-8*u+2*cos(a))
    grid('scute',14,40,(u,v)=>{
      const a=v*2.1
      return [fringe(a,u*(1+.05*cos(18*a))),tint(dye(ash,0xb89d7d,u),.86+.1*sin(13*a)-.32*u**12)]
    },false)
    tube(t=>fringe(t*2.1,1),.74,ash,'scute',22)
    for(let i=d<0?1:0;i<8;i++){
      const a=i*.294,b=fringe(a,.95)
      tine([b,add(b,d*3.2*sin(a),3.5*cos(a),-1.3)],1.5,ash,ivory,1)
    }
    spike([[3.7,4,6.2],[6,7.6,10],[9,12,17],[11,17,20]],2.85,8)
    if(d>0)spike([[0,-3.3,9],[0,-2.1,12],[0,2,15.2]],1.82)
  }
  if(k===19&&d>0){
    spike([[0,-3.5,8.7],[0,-2.3,13.6],[0,2.1,17.3],[0,8.2,20],[0,14,20.6]],3.37,3)
    spike([[0,2,8],[0,4,11.6],[0,8.8,14.2]],2.2,2)
  }
  if(k===20){
    spike([[4,-5.2,6],[8,-5.6,9],[11.8,-3.5,11],[13,1,11],[12,4.6,10]],2.21,3,0xb29368,ivory)
    spike([[4,-6.4,6],[7,-7,8],[9,-5.5,10]],1.13)
    for(let i=0;i<2;i++){
      spike([[4,4+3*i,5-2*i],[6,7+3*i,4-3*i]],1.22)
      spike([[6,-2-2*i,3],[10,-3-2*i,-.4]],1.24)
    }
  }
}
function mythic(p,k,d){
  const {tine,bead,tube,bar,grid,rand}=p,pt=(x,y,z)=>V(d*x,y,z)
  const line=(a,...args)=>tine(a.map(v=>pt(...v)),...args)
  if(k===21&&d===1){
    const f=line([[0,4.1,7.7],[0,10,13],[0,19.8,21]],2.28,0xb9a5d0,0xfff2fa,0,'pearl',.9,24,30)
    for(let i=0;i<3;i++)tube(t=>f.polar(t,t*PI*6+i*tau/3,2.21*(1-t)**.9),t=>.028+.43*(1-t),t=>dye([0xdbb2ed,0xb8eef3,0xfadce0][i],0xfffafb,t),'pearl',66,7)
    for(let i=0;i<7;i++)bead(f.polar(.105,tau*i/7,2.15),.5,.79,.51,0xbff2ff,'crystal',6)
  }
  if(k===22||k===26){
    const tree=k===26,base=tree?0x523421:0xaf6528,tip=tree?bone:0xffeb9f
    const f=line(tree?[[4,5,4],[7,8,2],[10,9.6,-3],[14,11,-5.6],[16,14,-7],[12.7,17,-10],[13,20,-14]]:
      [[3.8,4,6],[6,8,4],[6,11,1],[10,13,-5],[11,17.6,-8],[9.2,21,-11]],tree?1.5:2.1,base,tip,4,tree?'keratin':'metal',.81,14,36)
    for(let i=0;i<4;i++){
      const u=.17+i*.16,a=f(u),s=i%2?1:-1
      const b=add(a,d*s*(2+i*.44),3.8-i%2*2,-2.6),c=add(b,d*(i%2?2:1.2),2.6,-1.2)
      tine([a,b,c],1.12-i*.113,base,tip,0,tree?'keratin':'metal')
      if(tree){
        for(let j=0;j<4;j++){
          const start=j<2?b:c,h=add(start,d*(j%2?-1:1)*(1.8+rand()),rand()*3.5-.62,rand()*3-1.3)
          tube([start,add(lerp(start,h,.5),0,.4,.46),h],t=>.73*sin(t*PI)**.72,t=>dye(0x375217,0xb2d351,t),'silk',6,5,
            (f,u,a,r)=>f(u,r*cos(a),r*.26*sin(-a)))
        }
      }
    }
    if(tree)line([[1,4,9],[6,5,7],[9,3,1],[8.8,4.5,-4],[10,7,-9]],.81,base,bone,4)
    else line([[3,4,6],[7,6,6],[12,8,-2],[11,11,-5]],1.16,base,tip,2,'metal')
  }
  if(k===23){
    const f=line([[4.5,4,5.2],[8.3,5.8,6],[11,10.2,4],[10.5,14.2,1],[8,17,-2],[4.6,19.3,-5]],2.48,0xffc34f,0xfffbd7,0,'halo',.76,18,36)
    for(let i=0;i<3;i++)tube(t=>f.polar(t,t*4+i*tau/3,2.73*(1-t)**.75),t=>.041+.14*(1-t),0xfff0ab,'halo',39,6)
    for(let i=0;i<12;i++){
      const a=f.polar(rand(),rand()*tau,2.1+rand()*1.7)
      bead(a,.083,.17,.085,ivory,'halo',5)
    }
  }
  if(k===24){
    for(const [i,[x,y,z,w]] of [[10,19,-4,2.83],[6,16,2,2.17],[14,13,-5,2.34],[13,8,2,1.55],[9,10,6,1.66],[6.7,12,-8,1.9]].entries()){
      const a=pt(5,4,2.8-i*.3),b=pt(x,y,z)
      tube(t=>lerp(a,b,t),(t,v,j)=>w*[.49,.87,1,.008][j],
        (t,a,j,h)=>tint(ramp(0x5b2b99,0xa269ef,0xf4daff,t),.7+.3*cos(i*8+h)),'crystal',3,6)
    }
  }
  if(k===25||k===28||k===29){
    const fire=k===25,oni=k===29
    const f=line(oni?[[4,4,5],[7.2,7.4,6],[9.3,12,7],[9.3,17,6]]:
      fire?[[4,3.7,5],[7,7,5.4],[10,11,3],[8.7,14,1],[10.6,18,-1]]:
      [[4,4,5],[7,8,3],[12,9,-2],[14,11,-7],[11,14,-9],[10,17,-10],[13,20,-14]],oni?2.3:3.07,
      oni?0x886044:fire?0x321721:0x151429,oni?ivory:fire?0xff8413:0x5a488a,oni?2:6,oni?'keratin':'scute',.8,17,47)
    if(!oni)for(let i=0;i<6;i++){
      const base=i*tau/6
      tube(t=>f.polar(t,base+t*3+.18*sin(t*27+i),3.1*(1-t)**.8),t=>(.1+.21*sin(t*PI))*(1-t**5),
        t=>dye(fire?0xbf3007:0x241d3e,fire?0xffb209:0x7669d8,t),fire?'heat':'ether',42,5)
      const a=f.polar(.32+.067*i,base,1.7)
      tine([a,add(a,d*cos(base)*2.9,3,-1),add(a,d*1.6,5+rand()*2,-5.1)],fire?.94:.77,fire?0xd73105:dusk,fire?0xffd932:0x66549f,0,fire?'heat':'ether',.84,7)
    }
  }
  if(k===27){
    const f=path([[4,3,4],[8,6,4],[11.5,8,2],[11.5,11,-1],[10,14,-4],[11.3,16,-8]].map(a=>pt(...a)))
    for(let i=0;i<5;i++){
      const a=f(i/5),b=f((i+1)/5),r=2.53-.39*i
      bar(a,b,r*.86,r*.64,dusk);bar(lerp(a,b,.1),lerp(a,b,.85),r,r*.88,steel,'metal',14)
      bar(a,lerp(a,b,.17),r*1.055,r*1.05,i===1?gold:0x53525c)
      if(i<4){
        bead(b,r*.72,r*.72,r*.72,0x353a41,'metal')
        bar(add(b,0,0,-r),add(b,0,0,r),r*.56,r*.56,steel)
        bar(add(b,0,0,r),add(b,0,0,r+.13),r*.31,r*.31,0x70cbeb,'ice')
      }
    }
    tine([f(1),add(f(1),d,2,-5)],1.06,steel,ivory,0,'metal')
    for(const a of [-1,1])tube(t=>add(f(t),a*d*(2.6-2*t),0,0),.183,a===1?gold:0x4f595e,'metal',32,7)
  }
}
function check(code,prefix){
  const n=Number(code.slice(3))
  if(!code.startsWith(prefix+'-')||!Number.isInteger(n)||n<1||n>30)throw Error('Unknown beast variant '+code)
  return n
}
export function buildHorns(code){
  const k=check(code,'HN'),p=sculpture(code)
  for(const sign of sides){
    const sculpt=k<=10||k===14||k===16||k===30?infernal:k<=20?creature:mythic
    sculpt(p,k,sign)
  }
  return p.finish()
}
// Tails. Profile measurements are relative to the sacrum. The first control
// point sits inside the pelvis and the following point clears the glutes.
const root=V(0,0,2)
const sagittal=points=>[root,...points.map(([z,y,x=0])=>V(x,y,-z))]
function plume(p,ps,r,hue,amount=45,peak=.65,mat='velvet'){
  const {tube,rand}=p
  const width=u=>r*min(1,(.25+u/peak)**.85)*min(1,((1.002-u)/(1-peak))**.76)
  const f=tube(ps,(u,a)=>width(u)*(.88+.055*cos(6*a+4*u)),(u,a)=>tint(hue(u,a),.7+.12*cos(6*a+4*u)),mat,27,16)
  for(let i=0;i<amount;i++){
    const a=i*2.39996,h=rand()*.44+.87,start=.04+.73*rand(),end=min(1,start+.23+.24*rand())
    const skew=rand()*.4-.2
    const line=t=>f.polar(start+(end-start)*t,a+skew*t,
      width(start+(end-start)*t)*(.49+.56*sin(t*PI*.73))+.11*t*r,h*r*.28*t)
    tube(line,t=>r*h*(.05+.27*sin(PI*t)**.74)*(1-t**4),
      (t,v)=>tint(hue(start+(end-start)*t,a),h*(.79+.16*cos(v*3)+.06*sin(t*PI))),mat,8,6)
  }
  return f
}
function mammal(p,k){
  const {tube,rand,tine}=p
  if(k===1||k===4||k===5||k===7||k===10){
    const spine=p.sagittal({
      1:[[10,-5],[16,-21,1],[20,-46,-1],[29,-62,1],[42,-68,6],[53,-66,12],[58,-61,16]],
      4:[[11,-5],[19,-23],[24,-44],[31,-58,-3],[45,-65,-7],[55,-60,-11],[56,-51,-13],[53,-46,-12]],
      5:[[10,-4],[16,-15],[21,-32],[29,-48,3],[42,-56,6],[54,-58,7]],
      7:[[10,-5],[16,-19],[19,-42,3],[24,-55,6],[34,-64,7]],
      10:[[9,-4],[17,-19],[23,-42],[31,-54,4],[42,-61,3],[60,-64,-10],[71,-63,-27],[75,-65,-39]]
    }[k])
    const hue=(u,a)=>{
      if(k===1)return dye(0x6f625a,0x28262c,sm((u-.57)*3))
      if(k===4){
        if(u>.74)return cos((u-.74)*66)>-.2?0x392922:0xffedcf
        const x=u*63+.51*sin(4*a),y=a*4+.8*sin(31*u),m=sin(x+y)*cos(x*.35-y)
        return m>.23&&m<.93?0x38201a:dye(0xce8538,ivory,.66*sat(sin(a)))
      }
      if(k===10)return tint(dye(0xb36b65,0xf1bfae,u),.8+.23*cos(u*tau*42))
      return k===5?0xe4aa56:0x996644
    }
    const radius=u=>k===10?3.42*(1-.96*u)*(1+.08*cos(42*tau*u)):
      k===1||k===4?(3.56-.78*u)*sqrt(sat(25*(1.001-u))):2.82-1.41*u
    const f=tube(spine,radius,(u,a)=>tint(hue(u,a),.92+.08*cos(6*a+u*2)),k===10?'silk':'velvet',
      k===10?168:k===4?129:46,k===4?32:13)
    if(k===5||k===7){
      const a=f(.91),b=f(1)
      plume(p,[a,b,add(b,1,k===5?1:-4,-6),add(b,2,k===5?-3:-12,-16)],k===5?5.8:4.8,
        (u,v)=>dye(k===5?0x986138:0x5d4233,k===5?0x512f20:0x251c1b,u*.75+.19*sin(3*v)),42,.47)
    }
  }
  if(k===2||k===3||k===6||k===9){
    const ps=p.sagittal({
      2:[[9,-3],[13,-14],[17,-30],[23,-43,3],[32,-52,6],[46,-57,7],[57,-54,8]],
      3:[[9,-4],[14,-16],[23,-33],[35,-44,1],[49,-50,1],[60,-57,3]],
      6:[[5,-1],[9,-5],[10,-12]],
      9:[[13,-10],[29,-8],[35,4],[32,21],[30,37],[37,51],[52,55],[65,48],[68,37]]
    }[k])
    const hue=(u,a)=>{
      if(k===2)return dye(dye(0x93431a,0xeb8636,.43+.47*cos(a)),0xffeed8,sm(14*(u-.689+.028*sin(a*5))))
      if(k===3)return dye(dye(0x302c29,0xb3a38e,u),0xf3e8d3,.54*sat(sin(a)+.33))
      if(k===6)return dye(0x604331,0xa57752,u)
      return dye(0x704731,0xd0a074,.29+.46*u+.15*cos(a*4))
    }
    plume(p,ps,({2:11.6,3:10.2,6:6.7,9:15.2})[k],hue,k===6?36:78,k===6?.37:k===9?.74:.57)
  }
  if(k===8){
    const f=frames(p.sagittal([[8,-1],[13,-4],[16,-14],[16,-34],[18,-55],[24,-77]]),36)
    for(let i=0;i<39;i++){
      const angle=i*2.4,s=sqrt((i+.4)/39),r=(1.7+rand()*.67),h=rand()*.38+.79,bias=rand()*.115
      const strand=t=>f.polar(t*(1-bias),angle+.48*sin(5*t),
        s*(3.4+4.6*sm(5*t))+.7*sin(t*9+i),5*t**7*cos(i))
      tube(strand,(u,a)=>r*(.8+.24*sin(4*u))*(1-u**9), (u,a)=>tint(dye(0x33201b,0x8e6d54,.39+.29*cos(a*3)+.12*sin(i)),h),
        'silk',21,6)
    }
  }
}
// Segmented plates sit on a continuous core. Their front edge slopes down
// toward the ventral side, leaving a distinct raised keel on the spine.
function segments(p,f,count,width,hue,mat='scute',extra=()=>{},s=12){
  for(let i=0;i<count;i++){
    const u=i/count,r=width(u),profile=[.79,1.01,1,.88,.77]
    p.grid(mat,4,s,(t,v,j)=>{
      const a=tau*v,at=u+(t*.98-.11*sin(a)*sin(PI*t))/count
      const w=width(at)*profile[j]*(1+.064*cos(a*4))
      return [f.polar(at,a,w),tint(hue(u,a,i),[.58,1.23,1,.78,.32][j])]
    })
    extra(u,r,i)
  }
}
function arrow(p,f,r,length,base,tip,mat='scute'){
  const {grid,tine}=p
  const at=(x,y,z)=>f(1,(.84*x+.54*y)*r,(.84*y-.54*x)*r,length*z)
  // The arrow is diamond in section and carries two swept rear barbs.
  grid(mat,3,8,(u,v,j)=>{
    const a=v*tau,t=[-.15,.16,.34,1][j],w=[.37,.96,.82,.005][j]
    return [at(cos(a)*w*.38,-sin(a)*w,t),tint(dye(base,tip,u),.83+.17*cos(a*4))]
  })
  for(const d of sides)tine([at(0,d*.38,.54),at(0,d*.93,.28),at(0,d*1.46,-.07)],r*.33,base,tip,0,mat,.91,8)
}
function dragon(p,k){
  const {tine,tube,grid}=p
  const ps=p.sagittal({
    11:[[11,-4],[25,-13],[43,-31],[62,-43],[78,-46],[94,-44]],
    12:[[10,-3],[28,-17],[48,-39,3],[70,-46,4],[86,-45,4],[96,-44,4]],
    14:[[12,-4],[28,-19],[46,-31],[67,-38],[87,-37],[101,-32]],
    15:[[16,-5],[40,-18],[69,-32],[93,-36],[119,-38]],
    22:[[12,-4],[28,-17],[49,-38],[65,-44],[81,-42],[89,-39]],
    26:[[10,-3],[23,-13],[44,-35],[56,-41],[74,-43],[88,-33],[91,-15],[85,-1],[73,8]]
  }[k])
  const [base,mid,tip,start,end,count]={
    11:[0x314349,0x748085,0xd3bc9b,10.6,1.6,23],12:[0x34454b,0x53656b,0xc1b39e,9,1.44,24],
    14:[0x846748,0xac8762,0xd6b57e,12.3,.23,15],15:[0x48513d,0x838061,0xd8bd8a,13.8,.31,26],
    22:[0x2e1d20,0x5b3938,0xb98773,8.42,1.97,13],26:[0x202532,0x505763,0x9fa8b1,7.75,1.61,31]
  }[k]
  const material=k===26?'metal':'scute',r=u=>end+(start-end)*(1-u)**1.28
  const f=tube(ps,u=>r(u)*.83,base,material,60,14)
  segments(p,f,count,r,(u,a,i)=>tint(dye(mid,k===26?base:tip,sat(sin(a)*1.5)*.59),.91+.08*cos(a*6+i)),
    material,(u,w,i)=>{
      if(k===15){
        for(const side of sides){
          const a=-PI*.5+side*.61
          const b=f.polar(u,a,.82*w)
          tine([b,f.polar(u,a,1.35*w,1.4),f.polar(u,a,1.44*w,4.6)],w*.31,base,mid,0,material,.8,6,5)
        }
        return
      }
      if(k!==14&&i%2===0&&k!==26&&k!==22)return
      const angles=k===14?[-2.96,-2.3,-1.57,-.84,-.18]:k===12&&i>16?[-2.91,-.24]:k===26||i%3?[-1.57]:[-2.6,-1.57,-.54]
      for(const a of angles){
        const len=k===12&&i>16?10.6:(k===26?.77:k===14?.37:1.08)*w+1
        tine([f.polar(u,a,w*.85),f.polar(u,a,w+len*.54,1.7),f.polar(u,a,w+len*.91,len*.81+1.8)],
          min(2.71,w*.29+.24),k===26?mid:base,k===14?mid:tip,0,material,.91,7,7)
      }
    },k===14?16:12)
  if(k===11||k===22)arrow(p,f,k===11?4.9:4.1,18,mid,tip)
  if(k===12||k===26){
    const b=f(1),end=f(1,0,k===12?-6:-4,22)
    tine([b,f(1,0,.33,9),end],2.52,mid,tip,0,material,.75,10)
    for(const d of sides)tine([b,f(1,0,d*3,6),f(1,0,d*4.6,2)],1.68,mid,tip,0,material)
  }
}
function water(p,k){
  const {tube,grid,tine}=p
  const ps=p.sagittal({
    13:[[11,-2],[24,-16,-3],[30,-40,-7],[44,-57,-14],[64,-61,-24],[80,-61,-10],[91,-62,20],[87,-64,45],[71,-64,49],[58,-63,38],[62,-57,24],[71,-46,21],[78,-43,26],[82,-49,33]],
    16:[[14,-4],[34,-8],[52,-13],[74,-19]],
    17:[[15,-5],[35,-11],[53,-13],[76,-14]],
    18:[[19,-4],[42,-8],[70,-9],[93,-6],[117,-12]],
    19:[[14,-6],[44,-19],[70,-26],[90,-21]],
    20:[[13,-4],[31,-14,5],[52,-16,8],[80,-10,-6],[106,-20,-16]]
  }[k])
  const [base,mid,tip,w,h]={
    13:[0x194a48,0x508c84,0xe9d2ab,11.4,1],16:[0x31627f,0x68bec2,0xd4dce9,14,4.1],
    17:[0x334958,0x789bb3,0xdee4e6,14,3.1],18:[0x5e583a,0x8e895d,0xc7ad82,12,.83],
    19:[0x5e4538,0x847457,0xd4a795,10,.72],20:[0x314749,0x70939a,0xbfae8b,9,.72]
  }[k]
  const snake=k===13,fish=k===16,shark=k===17,scaled=snake||fish,flat=k>=19
  const width=t=>h+(w-h)*(1-t)**(flat?.55:snake?.77:1.41)
  const f=tube(ps,(u,a)=>width(u)*(scaled?1+.036*cos(a*10+(snake?110:54)*PI*u):1),
    (u,a,i,j)=>{
      if(flat)return dye(base,dye(mid,tip,.77*abs(sin(a))),.45+.47*cos(a*5+sin(14*u)))
      const hue=dye(dye(base,mid,.44+.43*sin(a)),tip,sm((sin(a)-.32)*1.45))
      return tint(hue,scaled?.82+.18*cos(a*10+(snake?110:54)*PI*u)+.09*cos(a*8-(snake?110:54)*PI*u):.96+.04*cos(4*a))
    },k===18?'velvet':'pearl',snake?170:fish?84:46,scaled?26:16,flat?(f,u,a,r)=>f(u,cos(a)*r*.69,-sin(a)*r*1.14):null)
  // Fin patches span three quadratic curves: root, scalloped rim and midrib.
  function fin(a,b,c,e,bright=false){
    const rim=path([b,c,e])
    const point=(u,t)=>add(lerp(a,rim(t),.02+.98*u),.28*sin(PI*u)*cos(PI*12*t),0,0)
    grid(bright?'membrane':'silk',11,24,(u,v)=>[point(u,v),tint(dye(mid,bright?0xf4e2ef:base,u),.9+.11*cos(24*v*PI))],false)
    for(let i=0;i<=(bright?11:2);i++)tube(u=>point(u,i/(bright?11:2)),
      t=>(bright?.46:.64)*(1-t*.88),bright?tip:mid,'pearl',8,5)
  }
  if(fish||shark){
    for(const d of sides){
      const b=f(1,0,d*2,-9),leading=f(1,fish?d*18:0,d*(shark&&d===1?33:24),fish?31:20)
      fin(b,f(1,fish?d*9:0,d*12,4),leading,f(1,0,d*.34,fish?13:8),fish)
      if(fish)fin(f(.28,5*d,-3),f(.23,d*12,-7),f(.29,d*24,-21,16),f(.56,d*4,-2),true)
      else fin(f(.26,d*6,-4),f(.19,d*10,-6),f(.3,d*19,-18,15),f(.53,d*4,-3))
    }
    fin(f(.25,0,4),f(.12,0,10),f(.33,0,fish?19:24,6),f(.67,0,5),fish)
    if(shark){
      for(const d of sides)fin(f(.74),f(.66,0,d*3),f(.74,0,d*8,6),f(.89,0,d*2))
      for(const d of sides)for(let i=0;i<4;i++)tine([f(.14+.022*i,d*6,6),f(.16+.022*i,d*10,1),f(.14+.022*i,d*7,-5)],.46,base,dusk)
    }
  }
  if(flat)for(const d of sides){
    grid('membrane',56,7,(u,v)=>{
      const height=width(u)*(1+v*(.025+(k===19?.77:1.18)*sin(u*PI)**.67))
      return [f(u,0,d*height),dye(mid,tip,v)]
    },false)
    tube(u=>f(u,0,d*width(u)*(1+(k===19?.77:1.18)*sin(u*PI)**.67)),u=>.43*(1-u*.83),tip,'pearl',43,6)
  }
  if(k===18)for(let i=0;i<27;i++){
    const u=.61+.38*i/27,a=f(u),b=f(u,(i%3-1)*2.5,-5-i%3*2,10)
    tine([a,add(lerp(a,b,.52),0,1.5,0),b],1.49,base,tip,0,'velvet',.97,6,8)
  }
}
function articulated(p,k){
  const {tube,tine,grid,bar,bead}=p,brass=k===27,bug=k===23
  const ps=p.sagittal({
    23:[[12,-5],[32,-8],[52,-3],[64,10],[67,26],[59,40],[44,45],[32,41]],
    25:[[15,-3],[28,-16],[42,-36],[54,-43],[76,-46]],
    27:[[14,-2],[23,-9],[33,-31],[45,-43],[65,-46]]
  }[k])
  const base=bug?0x442734:brass?0x764119:0x252936,mid=bug?0x76433f:brass?0xe6ac5f:steel
  const width=u=>(bug?7.6:8.6)-u*(bug?2.8:4.9)
  const mat=bug?'scute':'metal',f=tube(ps,u=>width(u)*.66,base,mat,52,14)
  const count=bug?8:brass?7:10
  segments(p,f,count,width,(u,a)=>tint(mid,.77+.22*cos(a*(bug?5:8))),mat,(u,w,i)=>{
    const t=u+.45/count
    if(bug){
      for(const d of sides)tine([f(t,d*w*.49,w*.68),f(t,d*w*.72,1.15*w,-2)],1.2,base,0xffb475,0,mat,.81,6,6)
    }else{
      for(const d of sides){
        const rad=w*(brass&&(i<2||i===count-1)?.64:.31)
        for(let j=0;j<3;j++)bar(f(t,d*w*(.89+j*.097)),f(t,d*w*(1+j*.097)),rad*(1-j*.26),rad*(1-j*.26),j===1?base:mid)
      }
      for(const offset of [.055,.75])bar(f(u+offset/count),f(u+(offset+.068)/count),w*.977,w*.977,brass?0xba762c:0x303640,'metal',14)
    }
  },16)
  if(bug){
    const a=f(1)
    bead(add(a,0,-5,3),5.1,7,5.56,u=>dye(0x60272d,0xc5593f,u),'pearl',15)
    tine([add(a,0,-6,3),add(a,0,-11,3),add(a,0,-17,4),add(a,0,-19,11)],3.2,0xb5573b,0x2d1f28,0,'pearl',.9,16,22)
    for(const d of sides)tube(t=>f(t,d*.42*width(t),-.76*width(t)),.52,0xc38267,'scute',48,6)
  }else if(brass){
    const tip=f(1,0,0,27)
    for(const d of sides){
      const a=f(1,0,d*8.9,5),b=f(1,0,d*2)
      bar(b,a,1.42,1.13,gold);bar(a,tip,1.29,.18,gold)
      bar(a,f(1,0,0,16),.96,.6,copper)
      tube(t=>f(1,0,d*(3.9+2.4*cos(tau*t)),7.2+2.4*sin(tau*t)),.74,gold,'metal',16,6)
    }
    bar(f(1),tip,1.81,.21,gold)
  }else{
    for(const d of sides){
      tube(u=>f(u,d*width(u)*.51,-width(u)*(.74+.59*sin(u*8)**2)),.64,d>0?0xa63a2c:dusk,'silk',40)
      bar(f(1,0,d*2,-3),f(1,0,d*3.8,4),1.99,1.86,steel)
      bar(f(1,0,d*3.8,4),f(1,0,d*2,21),2,.81,steel)
      bar(f(1,0,d*2.8,15),f(1,0,d*1.9,23),1.34,.046,0x88e2ff,'ice')
    }
    bar(f(1),f(1,0,0,12),2.9,.78,dusk)
  }
}
function fantasy(p,k){
  const {tube,tine,grid,rand,bead}=p
  if(k===21){
    const f=tube(p.sagittal([[11,-4],[23,-14],[40,-39,1],[52,-46,4],[70,-46,7],[88,-34,9]]),t=>3.79-2.64*t,
      (t,a)=>tint(dye(0x701322,0xd63f39,t),.83+.18*cos(a*4)),'scute',44,16)
    arrow(p,f,5.4,19,0x982631,0xf57158)
  }
  if(k===24){
    for(let i=-4;i<=4;i++){
      const side=i<0?-1:1,j=abs(i),ang=i*.488
      const x=61*sin(ang),y=64*cos(ang),z=59+(j%2)*13-j*3
      const ps=p.sagittal([[10,.065*y,.087*x],[22,.22*y+.47*j,.38*x],[z*.71,.68*y-7,.71*x+side*6],[z*.88,y-7,x-6*side],[z,y,x+4*side]])
      const color=(u,a)=>tint(ramp(0x737e9e,0xc9d7ee,0xfff9ff,u),.94+.07*sin(a*6+u*3))
      const f=tube(ps,u=>1.4*(1-u)+10.3*sin(u*PI)**.63,(u,a)=>color(u,a),'silk',23,12)
      for(let m=0;m<5;m++){
        const a=m*tau/5
        tube(t=>f.polar(.16+t*.84,a+t,10.4*sin((.16+t*.84)*PI)**.63+3*t,4*sin(i+m)*t),
          t=>2.5*sin(t*PI)**.73,(t,b)=>color(t,a+b),'silk',9,5)
      }
    }
  }
  if(k===28){
    const f=frames(p.sagittal([[15,-1],[32,-12],[49,-31],[62,-41],[81,-44],[95,-31],[93,-19]]),44)
    for(let i=0;i<12;i++){
      const a=tau*i/12,b=i%3,r=b===2?8:5
      const end=1-.34*rand()
      tube(t=>f.polar(t*end,a+3*sin(t*6),r*(.75+.43*sin(16*t+i)),t*7),
        t=>(6.92-b*1.87)*(.87+.22*cos(t*22+i))*(1-t**2.4),
        (t,v)=>dye(b===2?0xff7c00:0xffe24d,0xe62502,t*.91+.18*sin(v)),'heat',32,8)
      const u=.23+i*.057
      tine([f(u),f(u,4*cos(a),9,5),f(u,11*sin(a),11,11),f(u,8*sin(a),19,13)],3.18,0xff9d13,0xe2250a,0,'heat',.84,7,13)
    }
    for(let i=0;i<38;i++){
      const b=add(f(rand()),(rand()-.5)*23,rand()*33,-9*rand()),r=.19+.42*rand()
      bead(b,r,r*2.35,r,0xffb526,'heat',5)
    }
  }
  if(k===29){
    const ps=p.sagittal([[12,-2],[24,-10],[32,-24],[35,-47,-1],[44,-60,-4],[61,-64,-10],[73,-52,-15],[71,-39,-16],[65,-22,-17],[70,-13,-18],[79,-14,-20],[83,-23,-22]])
    const w=t=>10.27*(1-t)**.71
    const f=tube(ps,w,(t,a)=>dye(0x443361,0xb06997,.1+.82*sm((sin(a)-.43)*1.67)+.065*cos(8*a+14*t)),'pearl',86,20)
    for(let i=0;i<23;i++)for(const d of sides){
      const t=.061+i*.038+(d===1?.017:0),r=w(t),angle=PI/2+d*.31
      grid('pearl',4,9,(u,v,j)=>{
        const radius=[.18,.24,.22,.153,.12][j]*r,depth=[.91,1.06,1.15,1.16,1.035][j]*r
        const x=cos(angle)*depth+sin(angle)*radius*cos(v*tau),y=-sin(angle)*depth+cos(angle)*radius*cos(v*tau)
        return [f(t,x,y,radius*sin(v*tau)),[0x9e5775,0xbb688f,0xe198bc,0xb56386,0x4b1b42][j]]
      })
    }
  }
  if(k===30){
    for(let layer=0;layer<3;layer++){
      const count=[9,7,5][layer]
      for(let i=0;i<count;i++){
        const s=(i-(count-1)*.5)/((count-1)*.5),taper=1-.29*abs(s),length=[105,47,28][layer]*taper
        const x=s*[35,23,15][layer],y=[-58,-24,-11][layer]*taper
        const ps=p.sagittal([[10,layer*3-3,x*.33],[length*.56+4,y*.58+layer*2,x*.65],[length*.85+2,y,x*.85],[length+6,y+(layer?0:8),x]])
        const f=frames(ps,22)
        const color=u=>layer===0?ramp(0x762023,0xc3391f,0xffbc33,u):
          layer===1?dye(0xcc561b,0xffe076,u):dye(0x7e1b1b,0xff4a23,u)
        grid('silk',19,8,(u,v,i,j)=>{
          const a=tau*v,w=(layer?4.84:5.91)*(.007+sin(PI*u)**.68)*(i>10&&i%3===0?.77:1)
          return [f(u,w*cos(a),-w*.24*sin(a)+cos(a)*w*s*.34),tint(color(u),.48+.51*abs(sin(a))+.12*cos(34*u+j))]
        })
        tube(t=>f(t,0,1.1*sin(t*PI)**.57),t=>.34*(1-t**2),t=>dye(0x9d3815,0xffde72,t),'silk',13,5)
      }
    }
  }
}
export function buildTail(code,guides){
  const k=check(code,'TL'),p=sculpture(code)
  // The optional rig follows the very same arc-length paths as the sculpture.
  // Capturing them here also preserves branch identity at a crossing or coil.
  p.sagittal=points=>{
    const axis=sagittal(points)
    if(guides)guides.push(path(axis))
    return axis
  }
  const sculpt=k<=10?mammal:[11,12,14,15,22,26].includes(k)?dragon:k<=20?water:[23,25,27].includes(k)?articulated:fantasy
  sculpt(p,k)
  return p.finish()
}
