// Tailored in centimetres about the base of the neck. A pattern consists of
// the cloth drop, half spread, face dye, binding, and the cuts used below.
// The sleeves of a coat are left to the avatar so arms can still articulate.
import * as T from 'three';
const patterns=[
  [88,35,'932739','dfae62','swag pair'],
  [99,37,'604636','ad967e','pelt chain pair'],
  [109,42,'4b195d','dfb264','stole ermine braid pair chain'],
  [82,35,'786450','a99376','hood folds shawl'],
  [98,39,'211e26','992236','high chain pair'],
  [94,38,'283c68','dfb566','pair welt'],
  [45,35,'3d563b','73523a','hood folds sling shawl'],
  [64,38,'443b38','c19959','half sling welt'],
  [101,35,'39383a','66574b','stole cowl double toggles'],
  [73,37,'9cae9c','efe0af','shawl braid'],
  [82,56,'b01e2b','e7463b','fly'],
  [96,56,'23272f','11141d','scallop high shawl'],
  [87,31,'2b2f33','5e605f','cowl harness'],
  [74,38,'464644','252629','half sling'],
  [89,34,'34363c','54565d','hood folds rag'],
  [62,73,'3b4047','808892','glider plates harness'],
  [94,37,'30333a','9ba0a5','plates high harness'],
  [97,32,'313133','59595a','stole vent high coat'],
  [81,35,'34393d','777e85','vent plates harness high'],
  [85,32,'252930','545a60','hood shawl weave'],
  [52,37,'282458','d7b782','hood shawl braid chain pair'],
  [61,38,'29282b','c9b69f','hood folds shawl rag bones'],
  [69,39,'535b33','8e7952','cowl leaves bones'],
  [82,42,'514068','c5adcf','cowl stole double braid'],
  [99,42,'743532','d9a767','high double stole braid pair chain'],
  [88,38,'e4decd','c19751','cowl double stole pair chain welt'],
  [78,38,'77614e','a07a53','stole sling plates cowl'],
  [85,37,'27233b','684e96','rag cowl shawl'],
  [48,35,'c1a37f','977958','rag folds half'],
  [75,39,'6687a6','bdefff','cowl shawl braid frost'],
  [52,38,'313438','4a4844','hood rag shawl folds'],
  [58,36,'89694a','5b4535','folds rag double'],
  [53,32,'6b5645','998069','pelt sling rag'],
  [41,38,'876e57','77392b','hood rag double'],
  [62,40,'46352d','98785e','cowl double stole toggles'],
  [55,37,'677672','93a39c','rag folds shawl'],
  [44,36,'433e39','776d5e','hood folds shawl rag'],
  [56,35,'65643f','8d9250','hood rag shawl'],
  [78,37,'313f54','c89e54','high rag chain pair shawl epaulet'],
  [96,38,'2d242b','883134','rag plates horns pair chain'],
  [86,36,'23272d','585e65','shawl weave harness plates'],
  [46,37,'332c45','61defc','cowl shawl neon'],
  [91,43,'419cb4','85f7ff','high shawl holo'],
  [95,38,'303236','b9b7b0','plates harness'],
  [107,39,'1e2b45','d8b878','high shawl chain pair epaulet welt'],
  [74,37,'625949','998877','sling folds rag'],
  [68,30,'24272c','9ba2aa','plates harness high scales'],
  [71,34,'deddd7','eaa727','cowl harness stole'],
  [90,39,'282a30','7c8389','plates harness high shawl'],
  [87,34,'25252a','75777a','high harness vent'],
  [84,46,'982719','ffb329','cowl flame'],
  [98,42,'232453','e5c582','cowl shawl welt stars'],
  [77,43,'79add4','cbffff','cowl frost plates'],
  [87,43,'35394d','adccff','cowl storm'],
  [91,46,'649e94','b1fff2','cowl shawl rag vapor'],
  [79,40,'435229','9ab158','leaves cowl rag'],
  [98,47,'151324','5b4879','cowl shawl rag stars'],
  [101,47,'d69a3e','ffeca0','cowl pair chain welt'],
  [92,44,'2d8b9d','bafbff','cowl swag wave'],
  [96,47,'36494a','a38065','scallop plates horns pair chain scales']
];
export const raisedHoods=patterns.flatMap((p,i)=>p[4].includes('hood')?[i+1]:[]);
const {sin,cos,abs,pow,PI,sqrt,min,max}=Math, tau=2*PI;
const sat=x=>min(1,max(0,x)),mix=(a,b,t)=>a+(b-a)*t;
function smooth(t){t=sat(t);return t*t*(3-2*t)}
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),C=h=>new T.Color(typeof h==='string'?'#'+h:h);
const offset=(p,x,y,z)=>p.clone().add(V(x,y,z));
const tint=(color,s)=>C(color).multiplyScalar(s);
const sides=[-1,1];
const leather='493326', iron='28292d', silver='b8b8b1',gold='e3b96f',ivory='e9dbb8';
const categories={
  cloth:[.84,0], trim:[.47,.28], alloy:[.32,.60], lacquer:[.40,.05],
  light:[.30,.06], veil:[.25,.15,.63],fiber:[.96,0],edge:[.68,.02]
};
// Bake and batch the ornament, lining and cloth vertices by physical surface.
// Separate indices at seams preserve sharp bevels and keep free edges separate.
export function buildCloak(code){
  const n=Number(String(code).replace(/^CP-/,'')),pat=patterns[n-1];
  if(!pat)throw Error('Unknown cape '+code);
  const [drop,spread,dye,binding,parts]=pat,feature=new Set(parts.split(' '));
  const has=k=>feature.has(k),one=(...ids)=>ids.includes(n),root=new T.Group(),batches=new Map();
  root.name=String(code);root.userData.raisedHood=has('hood');
  let seed=32893*n+7763;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const face=one(43,53,55)?'veil':one(5,18,27,35,42,50,59,60,10,58)?'lacquer':'cloth';
  const clasp=one(2,5,13,15,19,20,22,27,31,34,35,36,38,40,54,57,60)?silver:gold;
  let markingClasp=false;
  function batch(key){
    if(!batches.has(key))batches.set(key,{p:[],i:[],c:[],uv:[],clasp:[]});
    return batches.get(key)
  }
  function point(b,p,c,u,v){
    b.clasp.push(+markingClasp);b.p.push(p.x,p.y,p.z);b.c.push(c.r,c.g,c.b);b.uv.push(u,1-v)
  }
  function grid(key,N,M,fn,color,cut){
    const b=batch(key),start=b.p.length/3,fnColor=typeof color==='function',base=fnColor?null:C(color);
    for(let j=0;j<=M;j++)for(let i=0;i<=N;i++){
      const u=i/N,v=j/M;
      point(b,fn(u,v),fnColor?color(u,v):base,u,v);
      if(i&&j&&!(cut&&cut(u,v))){
        const k=start+j*(N+1)+i;
        b.i.push(k-N-2,k-N-1,k,k-N-2,k,k-1)
      }
    }
  }
  function facet(key,color,...verts){
    const b=batch(key),k=b.p.length/3,cc=C(color);
    verts.forEach((p,i)=>point(b,p,cc,i%2,+(i>1)));
    for(let j=2;j<verts.length;j++)b.i.push(k,k+j-1,k+j)
  }
  function pipe(fn,r,color,key='trim',steps=18,N=6){
    let axis;
    const frames=[];
    for(let i=0;i<=steps;i++){
      const t=i/steps,p=fn(t),d=fn(min(1,t+.001)).sub(fn(max(0,t-.001))).normalize();
      if(!axis||abs(d.dot(axis))>.995)axis=abs(d.y)>.92?V(1,0,0):V(0,1,0);
      const q=d.clone().cross(axis).normalize();
      axis=q.clone().cross(d).normalize();
      frames.push([p,axis,q,typeof r==='function'?r(t):r])
    }
    grid(key,N,steps,(u,v)=>{
      const [a,x,y,w]=frames[Math.round(v*steps)];
      return a.clone().addScaledVector(x,cos(u*tau)*w).addScaledVector(y,sin(u*tau)*w)
    },color)
  }
  function line(a,b,r,c,key='trim',steps=1,N=6){pipe(t=>a.clone().lerp(b,t),r,c,key,steps,N)}
  function bead(p,x,y,z,c,key='alloy',N=10,M=6){
    grid(key,N,M,(u,v)=>offset(p,x*sin(u*tau)*sin(v*PI),y*cos(v*PI),z*cos(u*tau)*sin(v*PI)),c)
  }
  function ring(p,x,y,r,c,key='alloy',k=20,z=0){
    pipe(t=>offset(p,x*sin(t*tau),y*cos(t*tau),z*cos(t*tau)),r,c,key,k,5)
  }
  // A convex plate with a recessed centre and bevelled, raised outer rim.
  function tile(p,w,h,c,front=1,key='alloy',corners=6,rim=iron,rot=0){
    const vv=(i,f,z)=>offset(p,w*f*sin(i*tau/corners+rot),h*f*cos(i*tau/corners+rot),front*z);
    for(let i=0;i<corners;i++){
      facet(key,rim,vv(i,1,-.2),vv(i+1,1,-.2),vv(i+1,.91,.4),vv(i,.91,.4));
      facet(key,tint(c,1-.14*cos(tau*i/corners)),vv(i,.91,.4),vv(i+1,.91,.4),vv(i+1,.73,.86),vv(i,.73,.86));
      facet(key,c,vv(i,.73,.86),vv(i+1,.73,.86),offset(p,0,0,front*1.11))
    }
  }
  function brooch(p,r=3,c=clasp,gem=null){
    markingClasp=true;
    bead(p,r,r,.65,tint(c,.44),'alloy',20);
    ring(offset(p,0,0,.45),r*.87,r*.87,.33,c);
    ring(offset(p,0,0,.7),r*.63,r*.63,.15,c);
    for(let k=0;k<10;k++)bead(offset(p,.74*r*sin(k*tau/10),.74*r*cos(k*tau/10),.68),.19,.19,.22,c,'alloy',5,3);
    if(gem)tile(offset(p,0,0,.7),r*.57,r*.62,gem,1,'lacquer',8,c);
    else bead(offset(p,0,0,.5),r*.53,r*.53,.72,c,'alloy',12)
    markingClasp=false;
  }
  function chain(w,y,z,d,c=clasp){
    const curve=t=>V(w*(2*t-1),y-4*d*t*(1-t),z+(2.1+d*.31)*4*t*(1-t));
    const count=Math.ceil((w*2+d*.65)/1.16);
    for(let i=0;i<count;i++){
      const t=(i+.5)/count,p=curve(t),a=curve(t+.001).sub(p).normalize(),b=V(-a.y,a.x,(i%2)*1.3).normalize();
      pipe(q=>p.clone().addScaledVector(a,.90*sin(q*tau)).addScaledVector(b,.45*cos(q*tau)),.16,c,'alloy',10,4)
    }
  }
  const capeRags=has('rag'),fly=has('fly')||has('glider'),half=has('half')&&n!==29;
  const flap=has('shawl')||has('double'),folds=one(16,47,53)?0:one(11,51,58)?4.4:2.3;
  const curveWidth=one(16)?1:one(11,12,51,55,57,58)?1.48:1.18;
  const N=has('scallop')?128:has('glider')?120:capeRags||one(51,53)?144:96;
  const M=42;
  function tears(u){
    const x=abs(u);
    if(has('scallop'))return -10*pow(abs(sin(4*PI*x)),.58);
    if(has('glider'))return 8*pow(x,2)-11*pow(abs(sin(3*PI*x)),.66);
    if(n===53)return 12*pow(abs(cos(8*PI*u)),4)-6;
    if(n===51)return 7*sin(35*u)+4*cos(58*u)+4*sin(17*u);
    if(n===59)return 3*sin(18*u)+1.6*cos(35*u);
    if(capeRags)return (one(32,33,34,37,46,56)?.49:1)*(4*sin(29*u+n)+5*cos(56*u)+3.5*sin(125*u+n)+3*cos(342*u));
    if(n===11)return 3*cos(4*PI*u);
    return .8*cos(6*PI*u)
  }
  // Parametric darts fan out of the neck line, roll around the deltoids,
  // then relax into hanging pleats. Upper and lower pieces use the same seam.
  function drape(u,v,layer=0,panel=0){
    const x=abs(u),part=has('glider'),soft=has('swag')||one(4,7,10,11,13,15,36,59),q=v*5;
    const t=sat((v-.20)/.80),e=sat(q),sh=smooth(e),upper=panel!==0;
    const start=one(16,17,19,44,47,49)?2.25:2.47;
    const end=part?.86:1.24,a=u*mix(start,end,smooth(e*.95));
    const shoulder=mix(7.1,25.3,sin(e*PI/2));
    const edge=one(16)?7:one(12,53)?13:fly?0:8;
    const depth=mix(7.7,13.2,sin(e*PI/2))+4*t;
    const width=shoulder+((spread/(part?sin(.86):sin(1.24)))-25.3)*pow(t,curveWidth);
    const ripple=cos(6*PI*u+sin(u*11+n)*.48+sin(t*5+u*9)*.39+n*.31);
    const tuck=cos(13*PI*u+sin(u*21)*.48+t*3);
    const drapeFold=soft?cos(1.04*(e*8+t*23)-5*cos(u*3))*Math.exp(-t*6-u*u*6):0;
    const bulge=(ripple+.32*tuck)*folds*(.10+.24*e+.60*t)+drapeFold*.80;
    const neck=4.8-3.8*pow(sat(-cos(a)),1.5);
    let y=neck-(12.8+neck)*pow(e,2.54)-.8*sh;
    y-=t*(drop-13.6-edge*x*x+(half?10*u:0))+tears(u)*pow(t,4);
    y+=max(.02,1-e)*(.5*tuck+.33*ripple)+(1-sh)*layer*.62;
    const swell=layer+bulge;
    let xx=sin(a)*(width+swell),zz=-(depth+swell)*cos(a)-1.5;
    zz-=t*(one(11,16,51,55,57,59)?19:11)+smooth(e)*(.7+2*x*x);
    if(part)zz-=t*6*abs(sin(3*PI*x));
    if(one(55,57,51))xx+=sin(5*t+u*5)*8*t*t+5*sin(t*13+u*8)*pow(t,4);
    if(half)xx+=3*t;
    return V(xx,y,zz)
  }
  const surface=(u,v,L=0)=>drape(u,v,L);
  const near=half?-.028:-1;
  const lining={5:'7c1625',6:'c69348',40:'6c2732',60:'603839'}[n];
  function dyeAt(u,v){
    let c=C(dye);
    const light=.93+.062*sin(u*19.2+v*1.5+n)+.10*cos(u*38+sin(v*3+u*9))+.025*sin(140*u+126*v);
    if(one(34,40,53,57,59,60,28,30))c.lerp(C(binding),smooth((v-.55)*2.2)*.87);
    if(n===51)c.lerp(C('fc4e0c'),smooth((v-.29)*1.6)).lerp(C('ffbd2b'),smooth((v-.79)*5));
    if(n===52)c.lerp(C('5f5199'),.45*pow(cos(3*u+v*5),2));
    if(capeRags)c.multiplyScalar(.84+.15*sin(92*u+6*v)*cos(34*v)+rand()*.23);
    if(has('weave'))c.multiplyScalar((Math.round(u*N)+Math.round(v*M))%2?.64:1.2);
    if(n===43)c.multiplyScalar(Math.round(v*M)%2?.81:1.18);
    return c.multiplyScalar(light)
  }
  const cutouts=[];
  if(capeRags&&!one(33,46,56))for(let j=0;j<22;j++)cutouts.push([rand()*1.92-.96,.47+rand()*.52,.009+rand()*.017,.018+rand()*.063]);
  function cut(u,v){
    if(cutouts.some(([x,y,r,s])=>((u-x)/r)**2+((v-y)/s)**2<1))return true;
    return has('vent')&&v>.61&&abs(u-.9/N)<(v-.61)*.32
  }
  grid(lining?'shell':face,N,M,(x,v)=>surface(mix(near,1,x),v),(x,v)=>dyeAt(mix(near,1,x),v),(x,v)=>cut(mix(near,1,x),v));
  if(lining){
    // Duplicate the same grid with opposite winding so an inner lining
    // cannot show through a deep crease on the outer face.
    const b=batch('edge');
    grid('edge',N,M,(x,v)=>offset(surface(2*x-1,v),0,-.12*(1-smooth(5*v)),.21*smooth(5*v)),lining,(x,v)=>cut(2*x-1,v));
    b.i.reverse()
  }
  const hem=has('welt')||has('braid')||one(2,12,16,43,53,54,55,59,60);
  if(hem||half){
    const col=one(12,16)?iron:binding;
    const mat=one(43,53,55,59)?'light':'trim';
    const r=one(2)?1.35:one(6,8,26,45,52,58)?.56:.31;
    pipe(t=>surface(mix(near,1,t),1),r,col,mat,N);
    for(const side of [near,1])pipe(t=>surface(side,t),r,col,mat,M);
    if(has('braid')||n===8){
      for(const v of [.944,.934])pipe(t=>surface(mix(near,1,t),v,.21),.15,binding,'trim',N,4);
      for(const k of sides)pipe(t=>surface(mix(near,1,t),.967+k*.017*sin(16*tau*t),.24),.14,binding,'trim',N*3,4)
    }
  }
  if(flap||one(5,8,14,29,46)){
    const panel=has('double')?1:2;
    const top=(u,v,h=0)=>{
      const open=panel===2,short=one(12,25,41,49),span=open?3.131:one(32,34)?3.12:one(25,26)?2.92:3.03;
      const a=half?mix(-.13,3.54,(u+1)/2):u*span,c=cos(a),s=sin(a),back=max(c,0),front=max(-c,0);
      const x=abs(u),roll=1-pow(1-v,2.4),ripple=sin(31*u+2*v+n)+.32*sin(57*u-2*v);
      const gather=cos(6*PI*v-3*front+2*s)*(1.6*front+.28);
      const d=short?12:one(32,34,35,38,31)?31:one(7,21,24,26,37,42)?23:18;
      const lip=open?6+(d-6)*(1-pow(front,1.4)):d;
      const taper=one(24,25,26)?1-.37*abs(s):1;
      const l=lip*taper-max(0,lip*taper-10.5)*pow(abs(s),5),flare=short?25.6:one(31,32,34,35,38)?36:30.7;
      const start=5.8-front*5.4;
      const hemOffset=(capeRags?tears(u)*.47:0)*v*v*(1-pow(abs(s),5));
      const pocket=back*max(0,cos(4*PI*v+cos(a*3)*2.8-1))*.76;
      let y=mix(start,-l,pow(v,1.7-.65*front))+.43*ripple+gather*.44-hemOffset;
      if(n===25)y+=s*s*v*5.4;
      if(one(7,36,37,42))y+=4*s*front*v;
      if(half)y-=(a>1?7*(3.54-a):6.5)*front*v;
      if(one(29,46))y+=9*s*front*v;
      const r=mix(8.2,flare,roll)+ripple*v+h;
      const radius=mix(8.4,19.75-6.7*front*open,roll)+(.9*ripple+gather)*v+h+pocket;
      return V(r*s,y,-radius*c-1.15-.87*back)
    };
    grid(face,N,20,(x,v)=>top(2*x-1,v),(x,v)=>dyeAt(2*x-1,v*.52).multiplyScalar(1.12));
    if(!capeRags)for(const dir of sides){
      const c=has('neon')?(dir===1?'ff65ed':'54ecff'):hem?binding:tint(dye,1.32);
      const kind=one(42,43,55)?'light':'trim';
      pipe(t=>top(t*dir,1),one(30)?1.3:.43,c,kind,N/2);
      pipe(t=>top(dir,t),.46,c,kind,24);
      if(has('braid')){
        for(const k of sides)pipe(t=>top(t*dir,.896+k*.065*sin(20*PI*t),.27),.145,c,kind,N*2,4);
        pipe(t=>top(t*dir,.8,.23),.16,c,kind,N,4)
      }
      if(n===42){
        pipe(t=>top(dir*(.23+.07*abs(t-.62)),t,.27),.44,c,kind,28);
        pipe(t=>top(dir*(.63+.13*abs(t-.62)),t,.27),.42,c,kind,28)
      }
    }
  }
  // Open crown. The front ring tracks the brow and chin, the rear rings
  // close behind the skull. A drawstring, seam and turned hem finish the rim.
  if(has('hood')){
    const hood=(u,v,h=0)=>{
      const a=u*tau,s=sin(a),c=cos(a),f=sin(v*PI*.5),rad=sqrt(1-pow(v,3.7));
      const ripple=.5*cos(a*8+n+6*v)*sat(-c+.4)+.4*cos(a*3+4*v);
      const rx=11.2+2.4*f-1.05*c+ripple+.8*cos(c*5)*(1-f);
      const x=(rx+h)*s*rad,y=12.6+f*2.7+(15.3+3.75*sin(v*PI)+h+ripple)*rad*c;
      const z=(1-f)*(13.3+2.6*c-2*s*s)-15.1*v+pow(sat(c),3)*1.8*(1-v);
      return V(x,y,z)
    };
    grid(face,60,26,(u,v)=>hood(u,v),(u,v)=>tint(dye,.95+.13*sin(39*u+8*v)+.05*cos(73*v)));
    pipe(t=>hood(t,0),.57,n===21?binding:tint(dye,1.2),'edge',72);
    pipe(t=>hood(t,.041,.14),.14,n===21?gold:tint(dye,.57),'trim',72,4);
    pipe(t=>hood(0,t,.12),.17,tint(dye,.62),'edge',26,4);
    if(capeRags)for(let i=0;i<41;i++){
      const q=rand(),p=hood(q,0);
      facet('cloth',tint(dye,.92),p,hood(q+.012,0),offset(p,.4-rand(),-.6-rand()*2,.5))
    }
    if(n===21){
      for(const s of sides)pipe(t=>hood(s*(.055*t+.012*sin(2*PI*t)),.18*(1-t),.25),.18,binding,'trim',18);
      tile(V(0,28.7,16.5),1.25,2,'c0b5ff',1,'alloy',4,gold)
    }
  }
  // Layered neck folds use a sweeping cloth section, with extra hanging
  // fabric on the back when the hood is lowered.
  const cowl=has('cowl'),swag=has('swag');
  if(cowl||has('folds')||swag){
    const rows=swag?4:one(29,36,46)?6:4;
    for(let i=0;i<rows;i++){
      const f=i/(rows-1),rr=swag?1.05:1.62;
      const ribbon=t=>{
        const a=t*tau,front=max(cos(a),0),back=max(-cos(a),0);
        const x=(9.2+6.6*f+1.1*sin(a*3+f*4))*sin(a);
        let y=(swag?1.5:5.3)-4.6*f-front*front*(4.1+5.2*f)-back*back*(cowl?3+12*f:1+7*f)+sin(a*2+i*.72)*.92;
        if(one(7,29,36,46))y+=sin(a)*(4.3*f+2.4);
        if(flap&&!swag)y+=1.65*(1-f);
        const z=-1+(9.9+5.8*f+3.15*back+2.45*front*(flap?1:0))*cos(a);
        return V(x,y,z)
      };
      grid(face,64,10,(u,v)=>{
        const p=ribbon(u),a=tau*u,b=tau*v,s=sin(a),c=cos(a);
        const r=rr*(.94+.20*sin(3*a+i*.93)+.13*cos(5*a-i));
        return offset(p,s*cos(b)*r,sin(b)*r*(swag?1.67:1.52),c*cos(b)*r)
      },(u,v)=>tint(dye,(1.19-.084*i)*(.82+.23*cos(tau*v))));
      if(i===0)grid(face,64,10,(u,v)=>{
        const a=u*tau,c=cos(a),s=sin(a);
        return V((9+7*v)*s,5.1-4.3*v-(3.5+v*5.6)*c*c+sin(a*2)*.7,-1+(9.4+5.2*v)*c)
      },tint(dye,.71));
      if(i===0&&one(30,42,48))pipe(t=>offset(ribbon(t),0,1.45,0),n===30?1.4:.43,binding,n===42?'light':'trim',60)
    }
  }
  if(has('high')){
    const flare=one(5,25)?9:one(18,39,45)?3:1.5;
    const collar=(u,v)=>{
      const a=(2*u-1)*(one(5,25)?2.14:2.85),b=flare*v*v,s=sin(a),c=cos(a);
      return V((8.45+b)*s,1+v*(6+flare*.93)-2*max(-c,0)-2.2*v*s*s,-1.55-(8.6+b*.94)*c)
    };
    grid(one(12,17,19,43,47,49)?'alloy':face,44,9,collar,n===5?binding:n===43?'597e91':dye);
    pipe(t=>collar(t,1),.41,binding,n===43?'light':'trim',46);
    for(const x of [0,1])pipe(t=>collar(x,t),.33,binding,'trim',10);
    if(one(5,25))grid(face,44,9,(u,v)=>collar(u,v).add(V(0,-.18,-.23)),tint(dye,.78))
  }
  if(has('stole')){
    for(const s of sides){
      const inside=one(9,18,35,48)?1.25:n===26?8:9,outer=one(3,26)?16:20;
      const band=(u,v,h=0)=>{
        let x=mix(inside,outer,u)+(n===18?.05:one(3,24,25)?.10:.025)*v*drop+sin(u*5)*v*.5;
        const y=1.5-(drop-(one(26)?11:5))*v-1.9*u;
        const z=4.5+11.1*smooth((3-y)/17)+(.55+1.3*v)*cos(9*u+s*.6)-u*u*3.2-.026*max(-y-17,0)+h-(n===3?2.5:1.9)*(1-smooth((-y-12)/15));
        return V(s*x,y,z)
      };
      grid(face,14,32,(u,v)=>band(u,v),(u,v)=>tint(dye,1+.13*cos(9*u)-.14*v));
      for(const x of [0,1])pipe(t=>band(x,t),.44,binding,'trim',36);
      pipe(t=>band(t,1),.46,binding,'trim',14);
      if(has('braid'))for(const f of sides)pipe(t=>band(.23+.12*f*sin(34*t),t,.19),.21,binding,'alloy',86,4);
      if(n===26){
        pipe(t=>band(.53,.77+.16*t,.6),.56,binding,'alloy',7);
        pipe(t=>band(.17+.69*t,.826,.6),.55,binding,'alloy',7)
      }
      if(n===18){
        for(let j=0;j<4;j++)bead(band(.25,.25+j*.095,1),.72,.72,.36,iron);
        facet('lacquer','47474c',V(s*6,5,7),V(s*16,-1,7),V(s*10,-5,11),V(s*4,-21,18))
      }
    }
  }
  if(has('toggles'))for(let i=0;i<3;i++){
    const y=-8-11*i,z=i?16.8:14.5;
    line(V(-5,y,z),V(5,y,z),.82,leather);
    tile(V(0,y,z+.7),2.3,1.4,binding,1,'alloy',4,iron,PI/4);
    for(const s of sides)bead(V(s*4.4,y,z+.7),.5,.5,.5,silver)
  }
  if(has('pair')||has('chain')){
    const w=one(21,40)?6:one(5,26)?8:11,y=-4.5,z=one(2,3)?19:one(21,25,26,39,40,52,58,60)?15.7:one(5,45)?12.5:9;
    for(const s of sides){
      const tab=(u,v)=>V(s*mix(13+(u-.5)*10,w+(u-.5)*5,v),3.2-8.5*pow(v,1.43)-.6*sin(u*PI),-1+(z+1)*sin(1.57*v)+sin(2*PI*u)*.28);
      grid(face,10,10,tab,tint(dye,1.13));
      if(one(6,5,45))pipe(t=>tab(1,t),.49,binding,'alloy',10);
      brooch(V(s*w,y,z+.87),one(2,3)?3.6:2.95,clasp,one(3,21,40)?dye:null)
    }
    if(has('chain')){
      chain(w,y,z,one(2,5)?2:4.5);
      if(one(3,25,26,39,45,58))chain(w,y,z,8);
      if(n===3)brooch(V(0,-15,19),3.42,gold,'793d92')
    }
  }
  if(has('sling')||has('harness')){
    const tech=has('harness'),cross=has('sling'),c=tech?iron:one(14,46)?'514c41':leather;
    for(const s of sides){
      const strap=(u,v,h=0)=>{
        const x=s*((tech?13-6*v:15-28.6*v)+(u-.5)*(tech?6:5));
        const y=3-v*(tech?14:29)-(u-.5)*(tech?2:4.5);
        const z=-1+15.8*sin(pow(v,.67)*PI*.57)-2.8*pow(x/17,2)+h+(s===1?.82:0)-12*smooth((v-.84)/.16)*cross;
        return V(x,y,z)
      };
      grid('trim',4,22,(u,v)=>strap(u,v),c);
      for(const u of [0,1])pipe(t=>strap(u,t,.1),.23,tint(c,1.6),'edge',22,5);
      const q=strap(.5,tech?.57:s===1?.25:.78,.9);
      tile(q,2.85,2.45,tech?binding:clasp,1,'alloy',4,iron,PI*.25+.38*s);
      tile(offset(q,0,0,.78),1.76,1.48,c,1,'trim',4,iron,PI*.25+.38*s);
      if(cross){
        grid('trim',6,16,(u,v)=>{const p=strap(u,1);return V(p.x*(1-v*.15)-s*3.5*sin(v*PI),p.y+25*v,p.z-16*sin(v*PI/2))},c);
      }
      if(cross&&s===-1&&one(7,8,27,33))brooch(strap(.5,.24,1),2.5)
    }
    if(tech){
      line(V(-8,-10,14.5),V(8,-10,14.5),1.6,iron);
      tile(V(0,-10,15.7),4.8,3.8,binding);
      tile(V(0,-10,16.7),2.7,2.2,n===48?'db9a22':iron);
      for(let j=0;j<(n===44?4:one(13,17,41,50)?1:n===49?2:3);j++){
        const p=V(0,-5-j*6.5,(flap?-18:-14.2)-1.15*j);
        tile(p,12-j*2,10-j,binding,-1,'alloy',6,iron);
        tile(offset(p,0,1,-1),5-j*.55,5.4-j*.6,iron,-1);
        for(let k=-1;k<=1;k++)line(offset(p,-2,k*1.2,-2.2),offset(p,2,k*1.2,-2.2),.25,binding)
      }
    }
  }
  if(has('plates')||one(8,14,46)){
    const count=n===47?5:one(16,41,53)?2:3;
    for(const s of sides){
      if(one(8,14)&&s===1||n===46&&s===-1)continue;
      for(let j=0;j<count;j++){
        const c=one(8,14,27)?'725039':one(16,17,19,40,41,46,60)?'51565e':binding;
        const plate=(u,v)=>{
          const a=(u-.5)*3.55,theta=(.16+.97*v)-.16*cos(a*3),r=10.2-j*.55;
          const x=15.1+3.05*j+r*sin(theta)*cos(a)+1.75*v;
          const y=-6-4*j+r*cos(theta)-v*(3+1.5*cos(a*3));
          return V(x*s,y,-1.8+r*sin(theta+.60)*sin(a))
        };
        grid('alloy',24,9,plate,(u,v)=>tint(c,.73+.22*cos(u*18.85)+.38*v));
        pipe(t=>plate(t,1),.51,one(40,60)?binding:iron,'alloy',24);
        pipe(t=>plate(t,.92),.18,tint(c,1.75),'alloy',24,4);
        for(const u of [0,1])pipe(t=>plate(u,t),.42,iron,'alloy',9);
        for(const u of [.12,.88])bead(plate(u,.80),.52,.52,.52,silver)
      }
      if(has('horns'))for(let j=0;j<3;j++){
        const p=V(s*(14+j*4),2-j*2,1-j);
        pipe(t=>offset(p,s*(j*3*t+2*sin(t*1.9)),(13-3*j)*t,-t*t*3),t=>3.1*(1-t)+.03,(u,v)=>C('635449').lerp(C(ivory),v),'trim',14,10)
      }
    }
  }
  if(has('epaulet'))for(const s of sides){
    const p=V(s*19,.9,-1);
    bead(p,5.4,1.9,7,binding,'alloy',16);
    for(let i=0;i<28;i++){
      const t=tau*i/28,a=offset(p,5.4*cos(t),0,7*sin(t));
      line(a,offset(a,1.25*s,-6-rand()*.65,0),.49,binding,'trim')
    }
  }
  if(has('glider'))for(let i=-3;i<=3;i++){
    const along=t=>surface(i/3,t,1);
    pipe(along,i%3?.75:1.35,iron,'alloy',42);
    pipe(t=>surface(i/3,t,1.92),.29,binding,'alloy',42,5);
    for(const t of [.30,.67,.93])bead(along(t),1.35,1.9,1.4,binding)
  }
  // Pleated leaves, layered pelts, overlapping scales and carved talismans.
  function leaf(p,d,w,a,c,key='cloth'){
    const x=V(cos(a),0,sin(a)).multiplyScalar(w),z=V(sin(a),0,-cos(a)).multiplyScalar(.42*w);
    const end=p.clone().add(d),mid=p.clone().lerp(end,.52).add(z);
    for(const s of sides){
      const outer=p.clone().lerp(end,.42).addScaledVector(x,s);
      facet(key,tint(c,1+s*.13),p,outer,mid);
      facet(key,tint(c,.83+s*.12),mid,outer,end)
    }
  }
  if(has('pelt')||has('leaves')||n===3||n===51||n===54){
    const fur=has('pelt'),flora=has('leaves'),pale=n===3,cloud=n===54;
    const c=pale?'efe4d3':n===51?'e45518':n===54?'696f85':fur?binding:dye;
    if(pale||fur)grid('fiber',56,14,(u,v)=>{
      const a=(u*2-1)*(pale?2.92:2.75),t=1-pow(1-v,1.65);
      return V((8+18*t)*sin(a),6.3-15.6*v*v-3*cos(a)**2,-1.4-(11+11*t)*cos(a))
    },c);
    const radius=(i,u)=>V((10+i*6.1)*sin(u),3-i*4.4-2*pow(cos(u),2),-1.4-(10+i*3.15)*cos(u));
    for(let i=2;i>=0;i--){
      const span=(pale?2.92:flora||n===51?2.66:2.75),cnt=cloud?15:24+i*8;
      if(fur)pipe(t=>radius(i,(t*2-1)*span),3.8-i*.4,tint(c,.9+.08*(2-i)),'fiber',52,10);
      for(let j=0;j<=cnt;j++){
        const a=(2*j/cnt-1)*span,p=radius(i,a);
        if(flora||n===51){
          const color=n===51?C('ac2818').lerp(C('ffa52d'),rand()):C('4d5f27').lerp(C('928641'),rand()*.82);
          leaf(p,V(7*sin(a),-9-rand()*6,-6*cos(a)),3.8,a,color,'trim')
        }else if(fur){
          for(let k=0;k<8;k++){
            const f=a+rand()*.15,z=offset(p,1.9*(rand()-.5)+4*sin(f),rand()*4-2,-4*cos(f));
            leaf(z,V((.6+2*rand())*sin(f)+rand()-.5,-3-rand()*7,-2*cos(f)),.35+rand()*1.18,f,tint(c,.45+rand()*.92),'fiber')
          }
        }else if(cloud)bead(p,4+rand()*2,4+rand()*2,4.5,tint(c,.68+rand()*.55),'fiber');
        else if(j%2===0){
          const v=(i+.7)/3,t=1-pow(1-v,1.65);
          bead(V((8.3+18*t)*sin(a),6.3-15.6*v*v-3*cos(a)**2,-1.4-(11.3+11*t)*cos(a)),.51,1.08,.51,iron,'fiber',6)
        }
      }
    }
  }
  if(has('bones')||n===40)for(let k=-2;k<=2;k++){
    const a=V(k*5,-8+abs(k)*1.7,15-abs(k));
    pipe(t=>offset(a,1.2*sin(3*t)-k*t,-(k===0?11:7)*t,3*t),t=>(k===0?2.3:1.3)*(1-t)+.03,ivory,'trim',12,8);
    bead(a,1.3,1.2,1.3,gold)
  }
  if(n===22){
    bead(V(0,-10,17),3.6,3.8,2.4,ivory,'trim');
    for(const s of sides)bead(V(s*1.5,-10,19),.97,1.24,.52,iron,'trim')
  }
  if(n===56||n===33||n===38){
    for(let j=10;j>=0;j--)for(let i=0;i<21;i++){
      const u=i/10-1+rand()*.07,v=.24+j*.064+.04*rand();
      const p=surface(u,v,1.7),q=surface(u,.1+v,3.4);
      leaf(p,q.sub(p).add(V(rand()*3-1.5,-3,-1)),1.5+rand()*2.8,u*1.24,tint(dye,.65+.96*rand()),'fiber')
    }
  }
  if(has('scales')){
    for(let j=11;j>=0;j--)for(let i=-5;i<=5;i++){
      const u=i/5.8+(j%2?.04:-.04),v=.214+j*.06,p=surface(u,v,2.6);
      const col=n===60?C('4e7671').lerp(C('884843'),pow(v,3)):C(binding);
      const pts=[];
      const count=n===60?4:6;
      for(let q=0;q<count;q++)pts.push(surface(u+sin(q*tau/count)*.104,v-cos(q*tau/count)*.055,1.7));
      for(let q=0;q<count;q++){
        const a=pts[q],b=pts[(q+1)%count];
        facet('alloy',tint(col,.63+rand()*.37),a,b,p);
        line(a,b,.135,iron,'alloy',1,4)
      }
    }
  }
  if(n===10||n===21||n===30||n===42||n===43||n===52||n===53||n===54||n===57||n===59){
    const p=V(n===10?-5:n===59?9:0,-6.5,one(42,52,53,54,57,59)?18.3:15);
    if(n===10){
      for(let j=-2;j<=2;j++)leaf(p,V(j*2.5,8-2*abs(j),1),1.9,0,gold,'alloy')
    }else if(n===54){
      const a=V(3,0,15),b=V(-3,-8,16),d=V(2,-8,16),e=V(-2,-15,17);
      facet('light',binding,a,b,d);facet('light',binding,d,e,b)
    }else{
      if(n===52)brooch(p,4.4,gold,'597ce0');
      else tile(p,4,5,n===57?iron:binding,1,one(21,57,59)?'alloy':'light',one(42,43)?6:4,clasp)
    }
  }
  function sparkle(p,r,c='fff2cb',key='light'){
    for(const s of sides){
      facet(key,c,offset(p,-r*.16,0,0),offset(p,r*.16,0,0),offset(p,0,r*s,0));
      facet(key,c,offset(p,0,-r*.14,0),offset(p,0,r*.14,0),offset(p,.68*r*s,0,0))
    }
  }
  if(has('stars')||one(58,51,59,30,53)){
    for(let i=0;i<130;i++){
      const u=2*rand()-1,v=one(51,59,30)?.80+rand()*.23:.21+rand()*.78;
      sparkle(surface(u,v,1+rand()*1.8),(.35+rand()**5*2.4)*(n===57?.38:1),i%3===0?binding:'fff4d4')
    }
  }
  if(n===52){
    for(let i=0;i<1080;i++){
      const a=i%3,f=rand(),x=f*cos(8*f+a*PI*.667+rand()*.55),y=f*sin(8*f+a*PI*.667+rand()*.55);
      const p=surface(.67*x,.6+.13*y-.12*x,1+rand());
      sparkle(p,.32+rand(),C('fff6cf').lerp(C('80acff'),f*f))
    }
  }
  if(n===54||n===59){
    for(const side of sides)for(let j=0;j<3;j++){
      let u=(.3+.32*j)*side;
      const start=n===59?.72:.29;
      const pts=[];
      for(let i=0;i<=36;i++){
        u+=.10*(rand()-.5);
        const p=surface(u,mix(start,1,i/36),1.25);
        if(i){
          line(pts[i-1],p,.24,binding,'light',1,4);
          if(rand()<.22){
            let last=p;
            for(let q=1;q<7;q++){
              const next=offset(last,(rand()-.15)*2*side,-.5-rand()*1.7,-.6);
              line(last,next,.10,binding,'light',1,4);last=next
            }
          }
        }
        pts.push(p)
      }
    }
    if(n===59)for(let i=0;i<100;i++)bead(surface(2*i/99-1,.99,rand()*1.2),1+rand(),1+rand()*2,1.8,tint(binding,.55+rand()*.5),'veil',7,4)
  }
  if(one(51,55,57,28,36)){
    for(let i=-13;i<=13;i++){
      const u=i/13,q=rand()*tau,l=9+rand()*14;
      const f=t=>offset(surface(u,.89,.8),sin(7*t+q)*t*4+u*t*6,-t*l,-3*t*t);
      grid(n===51?'light':face,5,12,(x,t)=>offset(f(t),(x-.5)*5.3*(1-t),0,-sin(PI*x)*(1-t)),(x,t)=>C(n===51?'ca3611':dye).lerp(C(binding),t*.87))
    }
  }
  if(n===58){
    const center=surface(0,.44,4);
    for(let i=0;i<38;i++){
      const a=i*tau/38,L=26+rand()*22;
      facet('light','fff4ac',offset(center,sin(a)*5,cos(a)*5,-1),offset(center,sin(a+.16)*5,cos(a+.16)*5,-1),offset(center,sin(a)*L,cos(a)*L,-12))
    }
    bead(center,7,7,3,'ffeda6','light',20)
  }
  if(n===53){
    for(let j=0;j<4;j++)for(let i=-7;i<=7;i++){
      const u=i/7,v=.66+j*.08,p=surface(u,v,2.2);
      leaf(p,V(3*u,-9-rand()*9,-2),5,u*1.12,tint(binding,.6+rand()*.48),'veil')
    }
  }
  // Sheet-specific fittings, badges and embroidery.
  if(one(10,21,24,25,26,30)){
    const motif=(u,v)=>surface(u,v,.46);
    const lateral=n===25?6:n===26?2:3;
    for(let j=-lateral;j<=lateral;j++){
      const at=j/(lateral+.57),rank=1-abs(at);
      const glyph=(x,y)=>motif(at+x*(.11+.07*rank),.927-y*(.08+.17*rank));
      if(n===26){
        pipe(t=>glyph(0,t),.62,binding,'alloy',12);
        pipe(t=>glyph(1.17*t-.585,.68),.58,binding,'alloy',10)
      }else if(n===30)for(let k=0;k<6;k++){
        const a=k*tau/6;
        pipe(t=>glyph(.8*sin(a)*t,.51+.36*cos(a)*t),.18,binding,'trim',10,4)
      }else{
        for(const k of sides)pipe(t=>glyph(k*sin(t*PI)*(.58+.26*cos(2*t*PI)),t),.2,binding,'alloy',18,5);
        pipe(t=>glyph(.88*sin(t*tau),.21+.23*cos(t*tau)),.16,binding,'alloy',24,4);
        pipe(t=>glyph(0,t*.91),.12,binding,'alloy',10,4)
      }
    }
  }
  if(n===12){
    const p=V(0,-8.4,14.4);
    for(const s of sides){
      const a=offset(p,s*15,-1,-4),b=offset(p,s*7,1,-1.6),c=offset(p,s*10,-5,-2);
      facet('alloy','363843',p,b,a,c,offset(p,0,-6,1));
      line(b,a,.27,'747883','alloy');
      facet('alloy',iron,offset(p,0,-3,1.4),offset(p,s*3,-1,1.5),offset(p,s*2.5,4,1.2))
    }
    tile(p,3.2,5.3,iron)
  }
  if(one(13,17,19,41,44,47)){
    for(const s of sides){
      const c=n===13?'444845':one(17,44,47)?binding:'484d56';
      const base=V(8.5*s,-10,14.4),a=V(1.05*s,-11.6,16.2),b=V(14.4*s,-6.5,11.4);
      if(n===13){
        for(let j=0;j<3;j++){
          line(offset(a,0,-4*j,0),offset(b,0,-5.4*j,0),.91,iron);
          tile(offset(a,0,-4*j,.5),2.1,1.42,'676e71',1,'alloy',4,iron,PI/4)
        }
      }else if(one(17,44,47)){
        tile(base,8,6.8,c,1,'alloy',6,iron,.35*s);
        for(let j=0;j<(n===47?5:2);j++){
          const x=V(s*(7.5-.42*j),-16-j*3.9,13.9-.2*j);
          tile(x,7.4-.48*j,4.8,c,1,'alloy',6,iron,s*.34)
        }
      }else{
        for(let j=0;j<=1;j++)pipe(t=>surface((.35+.17*j+.08*sin(6*t+n))*s,.12+.88*t,.9),.41,binding,'alloy',42,5)
      }
    }
    if(one(17,44,47))tile(V(0,-9.4,16),4.7,5.4,binding,1,'alloy',6,iron)
  }
  if(one(18,50)){
    for(const s of sides){
      pipe(t=>surface(s*(.56-.28*min(1,t*4)),t,.4),.245,binding,'trim',38,5);
      pipe(t=>surface(s*t,.37-.08*t,.46),.21,binding,'trim',32,5);
      if(n===18)pipe(t=>surface(.47*s*t,.50-.01*t,1.1),1.44,iron,'trim',28)
    }
  }
  if(n===27){
    for(let i=0;i<3;i++){
      const p=V(-8+i*6,-12-4*i,18.4);
      line(offset(p,0,3,0),offset(p,0,-1,0),1.14,leather);
      bead(offset(p,0,-3,0),2.75,3.25,2.55,['b55646','46978b','9b7d40'][i],'lacquer');
      ring(offset(p,0,.45,0),1.6,.34,.53,gold);
      line(offset(p,-2.24,-3.47,2),offset(p,2.24,-3.47,2),.4,leather)
    }
  }
  if(n===29){
    const sash=(u,v)=>V(9+11*u+2*v,1-40*v-5*u+3*v*sin(11*u),9+7*sin(v*2.38)+1.4*cos(3*PI*u+v)-4*u);
    grid(face,23,20,sash,(u,v)=>tint(dye,1.12-.21*u-.08*v));
    for(let j=0;j<18;j++){
      const p=sash(j/18,1);
      line(p,offset(p,rand(),-2-3*rand(),-.3),.25,dye,'fiber')
    }
  }
  if(n===30||n===38){
    for(let j=0;j<382;j++){
      const a=rand()*tau,dx=sin(a),dz=cos(a),p=V((10+rand()*4)*dx,6-rand()*4-3*dz*dz,12.5*dz-1);
      if(n===30)leaf(p,V(2*dx,rand()*4,3*dz),.33+rand()*.48,-a,tint(binding,.65+rand()*.57),'fiber');
      else leaf(p,V(12*dx,-rand()*21,4*dz),.27+rand()*.59,-a,tint(binding,.45+rand()*.62),'fiber')
    }
  }
  if(n===32){
    for(let i=0;i<10;i++){
      const u=(rand()-.5)*1.6,v=.44+rand()*.45,c=['715042','6e6042','9b7b56'][i%3];
      const patch=(x,y,h=0)=>surface(u+(x-.5)*.24+.045*y,v+.18*y,.82+h);
      grid('cloth',12,8,patch,c);
      for(let j=0;j<8;j++)for(const x of [0,1]){
        line(patch(x-.08,j/8,.22),patch(x+.08,j/8+.01,.22),.12,'d4bb8f','trim',1,4)
      }
    }
    for(let i=0;i<18;i++)tile(V((i-8.5)*1.7,-9+pow(i-8.5,2)*.12,16.4-pow(i-8.5,2)*.10),1,2.34,'574537',1,'trim',4,iron,.17)
  }
  if(n===33){
    const p=V(21,-3,12);
    bead(p,8.1,6.5,6.4,'755d46','fiber',16,9);
    bead(offset(p,4,-2,6),6,3.65,5.8,'ad9578','fiber',14);
    bead(offset(p,6,-1,10.8),2.46,1.75,1.77,iron,'trim');
    for(const s of sides){
      const ear=offset(p,5*s,4.1,0);
      leaf(ear,V(2.5*s,8.2,0),3,0,'725e4c','fiber');
      bead(offset(p,3.3*s+2,2,5.24),1.05,.59,.72,iron,'trim');
      for(let j=0;j<4;j++)leaf(offset(p,3.4*s+j,-3.25,7.9),V(.4,-2.9+rand(),.5),.67,0,ivory,'trim')
    }
  }
  if(n===34){
    const cuff=(u,v)=>V((13+2*v)*sin(tau*u),3.75-4.9*v-5*pow(max(0,cos(tau*u)),2),-1+(15+2*v)*cos(tau*u));
    grid('trim',52,5,cuff,'45392e');
    for(const v of [0,1])pipe(t=>cuff(t,v),.42,iron,'alloy',52);
    for(let j=0;j<20;j++)bead(cuff(j/20,.55),.77,.77,.77,silver)
  }
  if(n===48){
    for(const s of sides){
      const hose=t=>V(s*(9+11*sin(PI*t)),-11+10*cos(t*tau),16-11*t);
      pipe(hose,t=>1.45+.17*sin(109*t),iron,'trim',120,8);
      for(const t of [0,.1,.9,1])bead(hose(t),2,2,2,binding);
      line(V(s*17,0,3),V(s*17,-5,-7),1.24,binding)
    }
    for(let j=0;j<4;j++)line(V(-4+j*2,-4,-18),V(-2+j*2,-1,-18),.52,iron)
  }
  if(n===56){
    for(const s of sides){
      for(let i=0;i<6;i++)bead(V(13*s+2*sin(i*PI/3),-4+2*cos(i*PI/3),13.1),1.43,1.42,1.24,'f3dbbf','fiber');
      bead(V(13*s,-4,14.4),1.35,1.35,1.15,'dfb53b');
      pipe(t=>surface(s*.92*sin(t*5+1.2),.23+.75*t,4.6),.91,leather,'trim',83)
    }
  }
  for(const [key,b] of batches){
    const [roughness,metalness,opacity=1]=categories[key==='shell'?face:key];
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(b.p,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(b.c,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
    if(b.clasp.some(Boolean))geometry.setAttribute('brooch',new T.Uint8BufferAttribute(b.clasp,1));
    geometry.setIndex(b.i);geometry.computeVertexNormals();
    const material=new T.MeshStandardMaterial({vertexColors:true,roughness,metalness,side:lining&&(key==='edge'||key==='shell')?T.FrontSide:T.DoubleSide,transparent:opacity<1,opacity,depthWrite:opacity===1});
    if(key==='light'){material.emissive.set(one(51,58)?0xff8f18:one(42,43,53,54,55,59)?0x2a9dc2:0xffdda3);material.emissiveIntensity=.55}
    material.name=root.name+' '+key;
    const mesh=new T.Mesh(geometry,material);
    mesh.name=material.name;mesh.castShadow=mesh.receiveShadow=opacity===1;
    root.add(mesh)
  }
  return root
}
