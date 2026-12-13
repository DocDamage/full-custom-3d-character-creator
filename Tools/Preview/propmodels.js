// Original, static costume ornaments. Profiles are drawn in the avatar's local
// XY plane. The front of each profile is +Z. Depth is independent of width.
import * as T from 'three';

const tau=Math.PI*2, {sin,cos,abs}=Math, sides=[-1,1];
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const mix=(a,b,t)=>a+(b-a)*t;
const palettes=[
  {dark:0x2a2931,body:0x825039,hide:0x513125,fine:0xb58550,iron:0x626974,rim:0xd0dce8,trim:0xcca462,shade:0x90836e,sign:0x8ef7ef},
  {dark:0x2d1723,body:0x984c43,hide:0x55232a,fine:0xd58060,iron:0x906d50,rim:0xf2dfba,trim:0xcdaa79,shade:0x77533b,sign:0x73f5d9},
  {dark:0x172132,body:0x364353,hide:0x222735,fine:0x91a2b9,iron:0x576673,rim:0xc8d6e6,trim:0x9aabb9,shade:0x414559,sign:0x59eeff}
];
const surface={
  cloth:[.83,.02],stone:[.46,.12],alloy:[.32,.58],glaze:[.38,.22],glow:[.26,.09]
};
function studio(code,theme,accent){
  const group=new T.Group(), bins=new Map(),pal={...palettes[theme-1],sign:accent||palettes[theme-1].sign};
  group.name=code;
  function begin(key){
    const paint=pal[key]??key;
    const type=key==='sign'?'glow':['rim','iron','trim'].includes(key)?(theme===2?'stone':'alloy'):
      (theme!==3&&['body','hide','fine'].includes(key))?'cloth':'glaze';
    if(!bins.has(type))bins.set(type,{p:[],i:[],c:[]});
    const bin=bins.get(type),rgb=new T.Color(paint);
    function point(p,weight=1){
      const i=bin.p.length/3;
      bin.p.push(p.x,p.y,p.z);bin.c.push(Math.min(1,rgb.r*weight),Math.min(1,rgb.g*weight),Math.min(1,rgb.b*weight));
      return i
    }
    return {point,indices:bin.i}
  }
  // A separate strip for each facet keeps bevels crisp, while adjacent rows
  // share vertices. Orient successive cross sections by parallel transport.
  function path(pairs,key,N=7,closed=false,axis){
    let w=axis;
    const centers=pairs.map(([x,y,z])=>V(x,y,z)),L=centers.length;
    const circles=pairs.map(([x,y,z,a,b=a],j)=>{
      const prev=centers[j===0?(closed?L-2:0):j-1],next=centers[j===L-1?(closed?1:L-1):j+1];
      const d=next.clone().sub(prev).normalize();
      if(!w||abs(d.dot(w))>.998)w=abs(d.z)>.9?V(1,0,0):V(0,0,1);
      const u=d.clone().cross(w).normalize();
      w=u.clone().cross(d).normalize();
      return Array.from({length:N},(_,i)=>{
        const t=(i+.5)*tau/N;
        return centers[j].clone().addScaledVector(u,a*cos(t)).addScaledVector(w,b*sin(t))
      })
    });
    const {point,indices}=begin(key);
    for(let i=0;i<N;i++){
      const j=(i+1)%N;
      let a,b;
      circles.forEach((row,k)=>{
        const c=point(row[i],.91+.09*(i%2)),d=point(row[j],.91+.09*(i%2));
        if(k)indices.push(a,c,d,a,d,b);
        a=c;b=d
      })
    }
    if(!closed)for(const k of [0,L-1]){
      const cap=circles[k].map(p=>point(p,.85));
      if(k)cap.reverse();
      for(let i=2;i<N;i++)indices.push(cap[0],cap[i-1],cap[i])
    }
  }
  function stroke(pts,r,key,n=6,closed=false){
    path(pts.map(([x,y,z=0,f=1])=>[x,y,z,f*r]),key,n,closed)
  }
  function line(a,b,r,key,n=6){stroke([a,b],r,key,n)}
  function post(x,y,z,h,r,key,e=r,n=9){
    path([[x,y-h/2,z,r],[x,y+h/2,z,e]],key,n)
  }
  function loop(x,y,z,w,h,r,key,n=14){
    stroke(Array.from({length:n+1},(_,i)=>[x+w*cos(tau*i/n),y+h*sin(tau*i/n),z]),r,key,5,true)
  }
  function jewel(x,y,z,w,h,d,key,n=7){
    path([[x,y-h,z,w*.11,d*.11],[x,y-h*.25,z,w,d],[x,y+h*.38,z,w*.88,d*.88],[x,y+h,z,w*.055,d*.055]],key,n)
  }
  // Extruded silhouettes described by horizontal stations. The ridge shares
  // the surface with the field, avoiding overlapping coplanar decals.
  function panel(rows,key,edge=key,z=0,bevel=.17){
    const mid=begin(key),rim=begin(edge);
    const strips=rows.map(([y,a,b,d])=>{
      const x=mix(a,b,bevel),q=mix(b,a,bevel),m=(x+q)/2;
      return [V(a,y,z),V(x,y,z+d*.78),V(m,y,z+d),V(q,y,z+d*.78),V(b,y,z),V(q,y,z-d*.78),V(m,y,z-d),V(x,y,z-d*.78)]
    });
    for(let i=0;i<8;i++){
      const {indices,point}=[1,2,5,6].includes(i)?mid:rim;
      let a,b;
      strips.forEach((row,k)=>{
        const f=i%2?.87:1,c=point(row[i],f),d=point(row[(i+1)%8],f);
        if(k)indices.push(a,b,d,a,d,c);
        a=c;b=d
      })
    }
    for(const [k,sign] of [[0,1],[rows.length-1,-1]]){
      const cap=strips[k].map(p=>mid.point(p,.8));
      if(sign===1)cap.reverse();
      for(let i=2;i<8;i++)mid.indices.push(cap[0],cap[i-1],cap[i])
    }
  }
  function pad(x,y,z,w,h,d,key,q=.12){
    const dx=w/2,dy=h/2,t=Math.min(w,h)*q;
    panel([[y-dy,x-dx+t,x+dx-t,d*.39],[y-dy+t,x-dx,x+dx,d*.5],[y+dy-t,x-dx,x+dx,d*.5],[y+dy,x-dx+t,x+dx-t,d*.39]],key,key,z,.09)
  }
  function finish(rot=0){
    for(const [type,{p,i,c}] of bins){
      if(!i.length)continue;
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(p,3));
      g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(i);
      if(rot)g.rotateY(rot);
      g.computeVertexNormals();
      const [roughness,metalness]=surface[type];
      const mat=new T.MeshStandardMaterial({name:code+' '+type,roughness,metalness,vertexColors:true});
      if(type==='glow'){mat.emissive.setHex(pal.sign);mat.emissiveIntensity=.47}
      const m=new T.Mesh(g,mat);m.name=mat.name;group.add(m)
    }
    return group
  }
  return {path,stroke,line,post,loop,jewel,panel,pad,finish}
}

export function buildProp(code){
  const id=/^(SW|AX|ST|BW|FX|GE)([123])-0([1-9])$/.exec(code);
  if(!id)throw Error('Unknown prop '+code);
  const [,kind]=id,t=+id[2],n=+id[3],bone=t===2,tech=t===3;
  const accent=tech?({SW:[0x69d8ff,0x739aff,0xd4eaff,0xff8956,0x58ddff,0x76edff,0xa1ffed,0xff666d,0x71dfff],
     AX:[0x65e5ff,0xff9841,0xff7547,0x50d8ff,0x73f3ff,0x69dfff,0xff7e3e,0x6ae2ff,0x5cddff]}[kind]?.[n-1]):null;
  const {path,stroke,line,post,loop,jewel,panel,pad,finish}=studio(code,t,accent);
  const light=tech?'sign':'rim',shaft=bone?'trim':tech?'iron':'body';
  const many=(count,fn)=>Array.from({length:count},(_,i)=>fn(count>1?i/(count-1):0,i));
  function sash(y,h=13,r=1.85,count=6){
    post(0,y,0,h,r,'hide');
    for(const f of sides)post(0,y+f*h/2,0,1,r*1.13,tech?'iron':'trim');
    many(count,(u,i)=>post(0,y+h*(u-.5)*.81,0,h*.59/count,r*1.04,i%2&&!tech?'body':'dark',r*1.09,8))
  }
  function crest(x,y,z,r){
    for(const f of sides){
      jewel(x,y,z*f,r,r*1.2,r*.52,'trim',6);
      jewel(x,y,(z+.38*r)*f,r*.62,r*.85,r*.33,tech||bone?'sign':'dark',5)
    }
  }
  function ribs(x,y,z,w,key='rim',count=4,space=2.7){
    for(const f of sides)many(count,(u,i)=>{
      const a=y+i*space,b=f*w*(.69+.31*u);
      stroke([[x,a,z],[x+.48*b,a-.7,z+.35],[x+.83*b,a,z+.15,.7],[x+b,a+2,z,.08]],.84,key,5)
    })
  }
  function fin(x,y,h,w,key='iron',edge=light,z=0){
    panel([[y,x-w*.63,x+w*.63,w*.24],[y+h*.29,x-w,x+w,w*.5],[y+h*.77,x-w*.49,x+w*.49,w*.29],[y+h,x-.13,x+.13,.1]],key,edge,z,.32)
  }
  function stalk(low,high,r=1.75){
    post(0,(low+high)/2,0,high-low,r,shaft,r*.94,10);
    sash(0,19,r*1.1);
    for(const v of [low+2,high-3,high-9])post(0,v,0,2.2,r*1.27,'iron',r*1.37);
    if(tech){
      for(const v of [low+3,high-6,high-10])post(0,v,0,.79,r*1.23,'sign');
      for(const f of sides)line([0,14,f*r],[0,high-12,f*r],.29,'sign')
    }
    if(bone)many(5,(_,i)=>post(0,high-12-i*2.4,0,1.9,r*1.32,'rim',r*.97,7))
  }
  function charm(y,direction=1,r=2.45){
    post(0,y,0,3,r,'iron',r*1.14);
    if(bone)for(const f of sides)jewel(1.3*f,y,0,1.85,2.6,1.8,'rim');
    else post(0,y+1.1*direction,0,.79,r*1.18,tech?'sign':'trim');
    line([0,y+direction,0],[0,y+direction*8,0,.055],r*.83,bone?'rim':'iron',8)
  }
  function sword(){
    const big=n>=4&&n<=6,small=n>=7;
    const base=big?14:8,low=big?-13:-8;
    const h=[65,83,62,97,91,91,30,27,32][n-1],w=[3.9,3.5,4.9,4.6,5.9,4.1,2.4,2.8,3.6][n-1]*(bone||tech?1.15:1);
    const dx=u=>n===3?9*u*u*u:n===6?1.66*sin(u*tau*4):bone&&n===2?-3*sin(u*tau):0;
    const color=tech&&n!==3?'dark':bone&&[1,2,5,7].includes(n)?'hide':bone?'trim':0x929fac;
    sash((base+low)/2,base-low,small?1.57:1.9,big?10:6);
    if(n===3){
      stroke([[-5,base,0],[-8,3,0],[-8,-5,0],[-4,low-1,0],[0,low-2,0]],.94,'iron')
    }
    if(n===8){
      for(const y of [low,base])post(0,y,0,1.8,4.65,'iron',4.3,12)
    }else{
      const span=[12,12,8,17,18,17,6.8,5,6.3][n-1],rise=[4,1.2,3.3,5,6,6,-2.7,0,2][n-1];
      for(const f of sides){
        path([[0,base,0,2.3,2.5],[f*span*.46,base+rise*.07,0,1.7,1.89],[f*span*.83,base+.56*rise,0,1.28,1.45],[f*span,base+rise,0,bone?.19:1.72,1.34]],bone?'rim':'iron',7);
        if(big||tech)jewel(f*span*.87,base+.75*rise,0,1.12,1.5,1.55,tech?'sign':'trim',5)
      }
      jewel(0,low-2,0,small?2.6:3.25,3.35,2.6,'iron',8);
      if(n===1||big||tech)crest(0,low-2,2,1.4)
    }
    const rows=many(n===6?41:bone?19:10,(u,i)=>{
      const width=w*(n===3?.54+.76*u:1-.24*u)*(1-.98*Math.max(0,(u-(small?.56:.82))/(small?.44:.18)));
      const x=dx(u),s=bone&&i%3===2&&u<.9?.78:1;
      return [base+h*u,x-width*s,x+width,s*width*.35+.061]
    });
    panel(rows,color,n===3?'rim':light,0,tech?.35:.24);
    for(const f of sides)stroke(rows.slice(0,-1).map(([y,a,b,d])=>[(a+b)/2,y,d*f]),small?.21:.36,tech?'iron':bone?'body':'iron',5);
    if(n===5||n===6){
      for(const f of sides)stroke([[0,base+16,0],[f*6,base+17,0],[f*10,base+21,0,.13]],1.67,light);
      if(n===5)post(0,base+7.4,0,14,2.4,'hide',2.7)
    }
    if(bone&&[3,7,9].includes(n))many(7,(u,i)=>{
      const q=.14+.43*u;
      line([dx(q)-w*.56,base+h*q,0],[dx(q)-w*1.32,base+h*q-1.35,0,.05],1,'rim',5)
    });
    if(bone&&n===1){
      jewel(0,low-2,1.76,3.04,3.59,2.46,'trim');
      for(const f of sides){
        jewel(f*1.19,low-2,3.77,.82,1.15,.56,'dark',5);
        pad(f*.73,low-5,2.23,1.32,2,2.23,'rim')
      }
    }
    if(bone&&n===2)for(const f of sides){
      stroke([[f*2,base+10,0],[f*6.38,base+20,0],[f*10,base+12,0,.067]],1.47,'body');
      stroke([[f*4,base+16,0],[f*3,base+27,0],[f*5,base+33,0,.071]],1.59,'hide')
    }
    if(tech&&(n===4||n===5)){
      for(const f of sides){
        pad(f*4.47,base+12,0,3.16,21,5.54,'iron');
        for(const b of sides)pad(f*4.47,base+11,b*2.76,1.1,16,.54,'sign');
        pad(f*7,base+20,0,4.4,5.26,4.63,'body')
      }
    }
    if(bone&&[5,9].includes(n))ribs(0,base,1.8,n===5?11:6);
    crest(0,base,1.8,small?1.68:3.1)
  }
  function axe(){
    const double=n===5||n===8,mini=n>=7,top=[32,44,42,70,72,90,6,6,6][n-1];
    const s=[.7,.86,.83,1.19,1.16,.87,.98,.92,1][n-1];
    if(n===9){
      sash(0,15,tech?2.75:2);
      if(tech)for(const f of sides)pad(0,0,2.85*f,1.55,10,.7,'sign');
      charm(bone?8:-8,bone?1:-1,2.7);
      return
    }
    if(!mini){
      const low=[-15,-22,-20,-29,-35,-56][n-1];
      if(n===1||n===2||n===4){
        path([[1.38,low,0,2.45,1.93],[-.55,-9,0,2,1.85],[0,0,0,1.7,1.65],[1,top*.52,0,2.26,1.9],[0,top,0,2.13,2.28]],shaft,9);
        sash(0,16,2.27);
        if(bone)many(6,(u,i)=>post(.38,top-6-i*2.54,0,1.95,3.04,'rim',2.12,7));
        post(1.13,low,0,1.6,2.48,'trim')
      }else{stalk(low,top,2);charm(low,-1)}
    }else sash(-2,11);
    const a=(n===2||n===7),spare=n===1||n===4;
    const parts=double?sides:[1];
    for(const f of parts){
      const p=(x,y,z)=>[f*x*s,top+y*s,z*s];
      const curve=double?[[-14,13,14],[-9,10,17],[-5,6,18.7],[-4,1,19],[0,1,19.6],[4,1,19],[5,6,18.7],[9,10,17],[14,13,14]]:
        a?[[-17,13,14],[-13,12.5,17],[-9,11,19],[-5,7.4,20],[-3,1,20],[3,1,19],[5,5,18],[7.5,16.1,16.8]]:
        spare?[[-14,14,15],[-10,11,18],[-7,7,19],[-4,1,19],[2,1,18],[5,2,17],[6.5,16,16.8]]:
        [[-11,13,14],[-7,11,16],[-4,4.6,17],[-3,1,17.4],[2,1,17.4],[4,6,17],[7,13,15],[8,13,13.8]];
      const contour=(curve,key,width,d=0)=>{
        panel(curve.map(([y,x1,x2],i)=>{
          const x=x1+(x2-x1)*(1-width),z=(i&&i<curve.length-1?2.3:.47)*s;
          return [top+s*y,...(f>0?[x*s,x2*s]:[-x2*s,-x*s]),z]
        }),key,key,d)
      };
      contour(curve,bone?'trim':'iron',1);
      for(const side of sides){
        const inset=curve.map(([y,x1,x2],i)=>p(x2-.55,y,side*(i&&i<curve.length-1?.5:.19)));
        stroke(inset,1.07*s,light,6);
        if(n!==1){
          stroke(curve.slice(1,-1).map(([y,x1,x2])=>p(x2-2.68,y,side*1.1)),.41*s,bone?'shade':'dark',5);
          if(tech||double){
            stroke([p(1,0,2*side),p(11,0,2.1*side),p(14,0,2*side)],.89*s,tech?'sign':'trim');
            pad(12*s*f,top,2*side*s,3.46*s,5*s,1.2*s,'iron');
            jewel(...p(12,0,2.65*side),1.17*s,1.5*s,.44*s,light,5)
          }else{
            stroke([p(4,.26,1.75*side),p(11,.5,2.4*side),p(14,-2,2*side),p(13,-5,2.1*side),p(11,-3.6,1.8*side)],.43*s,'trim',4)
          }
        }
      }
      if(bone)for(const a of [-1,0,1])stroke([p(2,a*2,2),p(9,a*3,3.1),p(14,a*6,2)],.95,'rim',5)
    }
    if(!double&&(bone||tech||n===3||n===6)){
      stroke([[0,top,0],[-6*s,top+.83*s,0],[-12*s,top-3*s,0,.055]],2.7*s,light);
    }
    post(0,top,0,13*s,3.35*s,'iron',3.46*s,8);
    for(const f of sides)post(0,top+5*s*f,0,1.42*s,3.64*s,'trim');
    if(!mini&&(double||n===3||n===6))fin(0,top+5*s,n===6?20:10,3.2*s,'iron');
    if(bone)for(const f of sides)stroke([[-3*s*f,top-5*s,2*s],[0,top,3.85*s],[4*s*f,top+5*s,2*s]],1.15*s,'hide');
    else crest(0,top,3.16*s,2.69*s)
  }
  function staff(){
    const scale=n>=7,top=scale?9:70;
    if(n===9){
      sash(0,12,2.57);charm(-6,-1,2.93);
      if(tech)for(const f of sides)pad(0,0,2.5*f,1.5,7,.7,'sign');
      if(bone)for(const f of sides)jewel(f*1.3,7,0,2.6,3.1,3,'rim');
      return
    }
    if(n===5&&!tech||n===6&&bone){
      const sway=u=>sin(u*10-.28)*u*4;
      path(many(20,(u,i)=>[sway(u),mix(-64,74,u),sin(12*u)*1.2,2.24+.42*sin(u*31),2.27]),shaft,8);
      if(bone&&n===5){
        many(28,(u,i)=>post(sway(u),mix(-27,70,u),sin(12*u)*1.2,3,3.75,'rim',2.8,7));
        jewel(-1,79,0,9,11,8,'rim',9);pad(-1,73,3,9,8,6,'trim');
        for(const f of sides)jewel(-1+f*3.3,79,6.42,2.79,3.12,1.21,'dark');
        jewel(-1,75,6.11,1.32,2.21,.96,'dark');
        many(5,(u,i)=>pad(-4.1+1.56*i,70,5.6,1.38,2,2,'rim'));
        return
      }
      for(const k of sides){
        stroke(many(22,u=>[sway(u)+2*cos(u*19+k),mix(-65,74,u),2*sin(u*19+k),.8+.3*u]),1.15,bone?'body':'hide')
      }
      for(const f of sides)many(4,(u,i)=>{
        const y=41+i*8,dy=14+8*u;
        stroke([[sway((y+64)/138),y,0],[f*(6+3*u),y+8,i-2,.84],[f*(8+6*u),y+dy*.65,i-3,.57],[f*(14+2*u),y+dy,0,.08]],1.74,'body');
        if(!bone)jewel(f*(13+2*u),y+dy-.4,0,1.8,3.7,1.3,i%2?0x738545:0x94a353,5)
      });
      jewel(0,75,0,5,8,5,bone?0xc78090:0xf0ad58);
      return
    }
    if(scale)sash(0,15);
    else{
      stalk(-62,top,1.85);
      charm(-62,-1);
      if(n===6){
        if(tech)for(const f of sides)many(11,(u,i)=>{
          const y=mix(17,52,u);
          line([-.9,y-1,f*1.65],[.9,y+.45,f*1.65],.35,i%3?'sign':'rim',4)
        });
        else for(const y of [-42,-15,16,41,63])post(0,y,0,3.78,2.58,'trim',2.87);
        if(tech){pad(0,65,0,6.2,17,5.7,'body');pad(0,65,2.76,1.7,11,.94,'sign')}
        else{loop(0,77,0,6.2,7.7,1.39,'trim');jewel(0,77,0,2.6,4.8,2.6,'sign')}
        return
      }
    }
    if(n<=3||n===7){
      const h=[31,34,36,0,0,0,23][n-1],w=[6.4,7.4,3.5,0,0,0,5.75][n-1];
      fin(0,top-2,h,w,bone?'trim':'iron');
      if(n===3&&(bone||tech))for(const f of sides){
        path([[0,top,0,2],[f*10,top+4,0,1.8],[f*10,top+11,0,1.46]],'iron');
        fin(f*10,top+10,18,3.62,'iron')
      }else for(const f of sides){
        const x=(n===2?17:n===3?7:12)*f;
        stroke([[0,top,0],[x*.52,top-.1,0],[x,top+(bone?-3:2),0,.072]],2.07,light)
      }
      post(0,top-2,0,8,3.42,'iron',3.21);
      if(bone)ribs(0,top-9,1.87,9,'rim',3);
      if(tech||n===1)crest(0,top,2.89,2.21);
      if(tech&&n===1)for(const f of sides)stroke([[0,top-4],[f*6,top-15],[0,top-26]],.56,'sign')
    }else{
      const y=top+12;
      if(tech){
        for(const f of sides){
          const arc=(r,z,q,key)=>stroke(many(13,u=>{
            const a=(u-.5)*2.56+(n===5?1.18:0);
            return [f*r*cos(a),y+r*sin(a),z]
          }),q,key);
          arc(11,0,2.1,'iron');arc(10.8,1.92,.59,'sign');
          if(n!==5)pad(f*11,y,0,5.41,3.5,5.3,'trim')
        }
        post(0,top+2,0,5.5,3.47,'iron',4.82);
        if(n===5)loop(0,y,0,6.23,6.23,.79,'sign');
        else{
          jewel(0,y,0,6,6.81,5.92,'sign',9);
          stroke(many(21,u=>[7*cos(u*tau),y+3*sin(u*tau),7*sin(u*tau)]),.57,0xeffaff,5,true)
        }
      }else{
        for(const f of sides){
          stroke(many(17,u=>[f*(3+5.7*u)*sin(u*6-.93),mix(top-16,y,u),f*(2+4*u)*cos(u*6-.93),1.15-.33*u]),2,'body');
          stroke([[f*4,top+2,0],[f*9,y-4,0],[f*9.5,y+2,0,.77],[f*5,y+10,0,.07]],1.83,bone?'rim':'trim')
        }
        if(bone){
          jewel(0,y,0,8.56,8.74,7.2,0xc6d6dd,10);
          for(const f of sides){
            jewel(0,y,6.5*f,4.51,5,1.62,'sign',10);
            jewel(0,y,7.81*f,1.56,4.42,.74,'dark');
            jewel(1.35,y+1.31,8.31*f,.89,.99,.49,0xffffff)
          }
        }else{
          jewel(0,y+2,0,5.66,12.65,5.66,'sign',6);
          crest(0,top-4,3.45,1.64)
        }
      }
    }
  }
  function feather(x,y,z,h,dye='fine'){
    const fan=x*.45;
    line([x*.68,y-h,z],[x+fan,y,z],.58,tech?'iron':'body',6);
    x+=fan*.74;
    for(const f of sides){
      panel([[y-14,x-.58,x+.58,.53],[y-10,x+(f<0?-2.63:0),x+(f>0?2.63:0),.66],[y-3,x+(f<0?-2.66:0),x+(f>0?2.66:0),.45],[y-1,x+(f<0?-2.84:2.42),x+(f>0?2.84:-2.42),.09]],dye,dye,z,.21)
    }
    post(x,y-12,z,1,.76,tech?'sign':'trim',.8,6)
  }
  function bow(){
    if(n<4){
      const h=[62,78,54][n-1],w=[17,21,16][n-1],web=n===3&&!bone;
      const silhouette=web?[[0,0],[.16,-1],[.25,-5],[.44,0],[.56,-1],[.75,-4],[.91,-10],[1,-16]]:
        n===2?[[0,0],[.1,0],[.23,1],[.42,-1],[.61,-5],[.83,-14],[.94,-19],[1,-21]]:
        [[0,0],[.13,0],[.26,2],[.39,1],[.54,-3],[.71,-10],[.85,-17],[.93,-19],[1,-17]];
      for(const f of sides){
        path(silhouette.map(([u,x],i)=>[x,f*h*u,0,(n===3?2.27:1.99)*(1-.64*u),2.36-1.07*u]),tech||web?'iron':bone&&n===3?'body':shaft,8);
        if(tech||!web)for(const b of sides){
          stroke(silhouette.slice(2).map(([u,x])=>[x,f*h*u,b*(2.2-u)]),tech?.57:.34,tech?'sign':bone?'body':'fine',5)
        }
        if(bone){
          many(n===2?5:7,(u,i)=>{
            const q=.22+u*.34;
            const x=q<.39?1.3:1-(q-.39)*26;
            const y=q*h*f;
            stroke([[x-1.9,y+1.45*f,0],[x,y,0],[x+2.24,y-.7*f,0],[x+5.77,y+f*(n===3?5:2),0,.08]],1.45,n===3?'fine':'rim',5)
          })
        }
        if(web){
          loop(-w,f*h,0,5.4,5.4,.99,'iron');
          for(const b of sides)line([-w+3.65*b,f*h-3.65,0],[-w-3.65*b,f*h+3.65,0],.48,'trim');
          line([-w+4,f*h,0],[-w-4,-f*h,0],.25,tech?'sign':'dark',4);
          stroke([[-4,f*h*.24,0],[-9,f*h*.33,0],[-2,f*h*.65,0]],.98,'iron');
          line([0,f*h*.44,0],[-7,f*h*.44,0],.71,'iron');
          for(const m of [.2,.36,.5])line([-w-5,f*h*m,0],[-w+4,f*h*m,0],.51,'iron')
        }else{
          stroke([[-w,f*h,0],[-w+1.33,f*(h+2),0],[-w+3.33,f*(h+5),0,.09]],1.1,light)
        }
        for(const b of sides)jewel(.92,f*h*.22,b*1.95,1.21,2.48,.72,tech?'sign':'trim')
      }
      line([-w-(web?5:0),-h,0],[-w-(web?5:0),h,0],tech?.34:.23,tech?'sign':'shade',5);
      sash(0,15,2)
    }else if(n<=6){
      const slim=n===6&&!bone,h=n===5?37:46,top=h/2,r=n===5?6:7.26;
      const count=bone&&n===5?0:slim?4:5;
      many(count,(u,i)=>feather(mix(-4.94,4.94,u),top+15+i%2*3,
        slim?0:(i%2?2.17:-1.63),h+13,tech?'sign':bone?'shade':i%2?0xe3d4b9:0xafa793));
      if(slim){
        pad(0,-top+3,0,15,6.67,5.21,'iron');
        pad(0,top-5,0,15.23,3.8,4.57,'dark');
        if(!tech)pad(0,top+15,0,15,8.88,5.23,'iron');
        for(const f of sides)line([f*6.62,-top+4,-1],[f*6.62,top-5,-1],.77,'iron');
        pad(0,-top+3,2.6,10,1.4,.63,tech?'sign':'trim')
      }else{
        post(0,0,0,h,r*.74,tech?'body':n===5?'hide':'body',r,12);
        for(const f of sides){
          const a=f>0?r:r*.77;
          post(0,f*(top-1.37),0,3.55,a*1.09,tech?'iron':bone?'trim':'hide',a*1.1,12);
          post(0,f*(top-3.63),0,.9,a*1.1,tech?'sign':'trim',a*1.11,12);
          if(n===4)stroke([[f*4.33,top-6,-1],[f*11,top+1,-2],[f*14,2,-3],[f*11,-top+6,-1],[f*3,-top+4,0]],1.5,'hide');
          if(tech)line([f*3.96,-top+4,3.62],[f*4.65,top-4,5.3],.66,'iron')
        }
        if(n===5){
          for(const f of sides)pad(f*2.1,top-1,-r,3.41,11,2.13,'hide');
          pad(0,top+2,-r-1,14,5,2,'body')
        }
        if(bone&&n===4)ribs(0,1,7,7,'rim',5,3);
        else if(tech)many(4,(u,i)=>pad(0,top-7.21-i*2.27,r,5.4,1.09,1,'sign'));
        else stroke([[-r*.87,top-12,2],[0,4,r],[r*.83,-9,2]],1.22,'hide');
        jewel(0,0,r*.92,2.17,3.47,.98,tech?'sign':'trim')
      }
    }else if(n===9){
      sash(-2,15,1.83);
      line([-7.21,4,0],[7.21,4,0],1.06,'iron');
      for(const f of [-1,0,1]){
        const x=f*7.17,y=9+2*(1-abs(f));
        post(x,6,0,6,1.38,shaft);
        if(f===1&&t===1)post(x,13,0,7.88,2.79,'iron');
        else fin(x,y,11+5*(1-abs(f)),f===0?3.52:2.79,tech?[0x44f0ff,0xbe81ff,0x68aeff][f+1]:'iron',light);
        if(bone)for(const b of sides)line([x,y+4,0],[x+3.78*b,y-1,0,.074],1.17,'rim',4)
      }
    }else{
      // Invert the feather motif for the upright presentation.
      line([0,-34,0],[0,26,0],.82,shaft);
      sash(0,11,1.39,4);
      for(const f of sides)stroke([[0,-21,0],[f*2.4,-25,0,1.64],[f*3,-34,0,.08]],1.27,tech?'sign':bone?'shade':0xe3d4b9,5);
      fin(0,21,n===7?14:13,n===7?4.62:2.56,bone?'trim':'iron');
      if(bone||n===7)for(const f of sides){
        line([0,26,0],[f*4.62,20,0,.09],1.35,light);
        if(bone&&n===8)many(3,(u,i)=>line([0,8+i*4,0],[3*f,6+i*4,0,.07],.86,'trim'))
      }
    }
  }
  function blaster(){
    // A solid silhouette with painted sunbursts, stylized fins and orbiting stars.
    const small=n<=3,long=n>6;
    const a=[-4,-5,-3,-24,-26,-27,-34,-29,-31][n-1],b=[18,22,13,47,43,37,63,59,69][n-1];
    const h=[4.7,4.32,4.5,6,6.7,7.55,4.91,5.31,5.19][n-1],y=9;
    const tone=bone?([1,2,5,7].includes(n)?'trim':'body'):n===2?'rim':tech?'body':'iron';
    const dark=bone?'hide':'dark';
    path([[-2,-7,0,2.71,2.12],[0,0,0,2.18,1.96],[2,7,0,3.83,2.49]],dark,8);
    many(4,(u,i)=>line([mix(-2.61,.91,u),mix(-5,4,u),-1.8],[mix(-2.61,.91,u),mix(-5,4,u),1.8],1.17,n===2||bone?'body':'iron',6));
    if(small){
      panel([[y-h,a+2,b-2,2.51],[y-h*.32,a,b,3.07],[y+h*.66,a,b,2.76],[y+h,a+2,b-2,1.96]],tone,dark);
      if(n===2)loop(4,y,0,5.16,5.16,1.14,tone);
      if(n===3&&bone)for(const f of sides)stroke([[0,11,0],[9,15,0],[14,18,0,.21]],1.3,'body')
    }else{
      const q=long?b*.53:b*.88;
      panel([[y-h,a+6,10,2],[y-h*.6,a+2,q,3.21],[y+h*.08,a,q+2,3.14],[y+h*.67,a,q,2.69],[y+h,a+7,q-3,2.01]],tone,dark);
      const wing=n===6?7:2;
      stroke([[0,y+2,0],[a*.57,y+2,0],[a-1,y+wing,0],[a-3,y-5,0],[a-1,y-10,0],[a*.48,y-4,0]],2.37,tone,7);
      if(n===6||tech&&n===5)stroke([[0,y+h-1,0],[3,y+h+6,0],[22,y+h+6,0],[26,y+h-2,0]],1.76,'iron',6);
      path([[q-5,y,0,3.24,2.4],[b-3,y,0,1.99,2.04],[b,y,0,2.51,2.54]],tone,8);
      if(long){
        for(const f of sides){
          stroke([[0,13,0],[6,18,0],[18,18,0],[24,13,0]],1.9,dark);
          loop(12,18,f*1.3,4.35,4.35,.8,tech?'sign':'trim');
          if(n!==8)stroke([[b*.39,y,0],[b*.56,y-5,f*2],[b*.72,y-7,f*3,.08]],1.31,tone)
        }
        jewel(12,18,0,3.73,3.71,2.76,bone?'sign':tech?'sign':'trim')
      }else{
        stroke([[9,6,0],[11,0,0],[15,-6,0,.22]],3.1,tone,7);
        if(n!==5)jewel(3,16,0,5.31,4.32,3.54,bone?'body':dark)
      }
    }
    const l=long?b*.51:b,k=small?2:6;
    for(const f of sides){
      const z=f*3;
      const center=n===2?4:small?1:-2;
      jewel(center,y,z,small?3.51:5.14,small?3.3:4.8,1.34,dark);
      jewel(center,y,z*1.34,small?2.65:4,small?2.56:3.72,.72,tech||bone?'sign':'trim');
      if(bone)jewel(center,y,z*1.54,.82,2.76,.46,'dark');
      else line([center-1.31,y-1.3,z*1.57],[center+1.31,y+1.3,z*1.57],.52,dark);
      const x=small?n===2?9:5:5;
      line([x,y+1.23,z*.89],[l-2,y+1.23,z*.89],.68,tech?'sign':bone?'rim':'shade');
      many(k,(u,i)=>{
        const q=mix(x,l-3,u);
        if(bone)stroke([[q,y+3.7,0],[q-1,y+1,z],[q,y-4,z],[q+1,y-7,z*.78,.08]],.79,'rim',5);
        else line([q-1,y-2,z*.84],[q,y-.28,z],.67,tech&&i%2?'sign':dark,5)
      });
      if(!small){
        for(const i of [0,1,2])line([a+5+i*3,y+2,z*.69],[a+6+i*3,y-3,z*.85],.73,bone?'rim':'trim',5);
        if(tech||bone)line([6,y+h*.84,z*.49],[l-5,y+h*.84,z*.49],.49,bone?'fine':'sign')
      }
    }
    jewel(b,y,0,2.34,2.44,2.44,tech?'sign':bone?'rim':'trim',6);
    if(n===9){
      for(const f of sides){
        stroke([[b*.62,y,0],[b*.76,y+5.68*f,0],[b+1,y+5.13*f,0],[b+6,y+1.14*f,0,.14]],1.85,bone?'rim':'iron');
        stroke([[b*.72,y,0],[b*.76,y+4*f,0],[b,y+3.64*f,0]],.7,tech?'sign':bone?'body':'trim')
      }
    }
    if(n===8)for(const f of sides){
      stroke([[a,8,0],[a-9,14,f*4],[a-13,19,f*5,.09]],1.57,bone?'body':'iron');
      line([9,13,f*2.3],[b*.48,13,f*2.3],.68,tech?'sign':bone?'rim':'trim')
    }
    if(tech&&n!==3)jewel(b+2.6,y,0,1.89,1.21,1.21,'sign',6)
  }
  function gear(){
    const cloth=tech?'body':bone?'body':n===6?'shade':'body';
    function band(x,z,y,w,h,r,key='hide'){
      path(many(25,u=>[x+w*sin(u*tau),y,z+h*cos(u*tau),1.3,r]),key,8,true,V(0,1,0))
    }
    function clasp(x,y,z,r){
      pad(x,y,z,r*2.25,r*1.85,1.62,'trim');pad(x,y,z+.81,1.56*r,1.22*r,1.27,'hide');
      if(tech)pad(x,y,z+1.47,.56*r,1.02*r,.79,'sign');
      else line([x-.28*r,y,z+1.57],[x+1.06*r,y,z+1.23],.41,'trim',5)
    }
    if(n<=3){
      const h=[51,63,23][n-1],r=[3.3,5.28,2.9][n-1],top=h/2;
      panel([[-top,-r*.18,r*.18,.51],[-top+5,-r*.76,r*.76,1.53],[top-7,-r,r,2.21],[top,-r,r,2.25]],cloth,tech?'iron':'hide');
      for(const f of sides){
        stroke([[-r*.65,-top+5,1.12*f],[-r*.83,top-4,1.38*f]],.37,tech?'iron':'fine',4);
        stroke([[r*.65,-top+5,1.12*f],[r*.83,top-4,1.38*f]],.37,tech?'iron':'fine',4)
      }
      pad(0,top-.79,0,2*r+1,3.6,5.1,tech?'iron':'trim');
      pad(0,top-10,0,2*r+.81,3.2,4.82,'hide');
      panel([[-top-1,-.65,.65,.82],[-top+4.87,-r*.95,r*.95,2.26],[-top+7,-r*.91,r*.91,2.1]],tech?'iron':'trim','rim');
      if(n===2)stroke([[-r,top-3,-1],[-r-4,top+2,-3],[-r-2,top-13,-4],[r+5,top-33,-3],[r,top-40,-2]],1.47,'hide');
      if(bone){
        for(const f of sides)stroke([[f*1.74,-top+4,1],[f*r*.54,0,2],[f*r*.8,top-2,2.21]],1,'rim');
        if(n===2)many(7,(u,i)=>jewel(0,top-5-i*2.7,2.67,2.75,1.57,1.4,'trim',6));
        else for(const f of sides)jewel(f*1.56,top+1,0,2.11,2.55,2.08,'rim')
      }else if(tech){
        pad(0,top-7,2.3,4.52,11,1.56,'iron');
        pad(0,top-7,3.1,2.14,7,.73,'sign')
      }else{
        clasp(0,top-10,2.21,1.84);
        jewel(0,top-3,2.12,1.35,1.51,.62,'trim')
      }
    }else if(n===4||n===6){
      const a=15,b=10.5;
      band(0,0,0,a,b,3.34,cloth);
      for(const f of sides)path(many(25,u=>[(a+.78)*sin(tau*u),2.28*f,(b+.78)*cos(tau*u),.36]),n===6?'hide':'fine',5,true);
      clasp(0,0,b+1.34,3.2);
      if(bone&&n===6)many(16,(u,i)=>{
        const t=tau*i/16;
        jewel((a+1.62)*sin(t),0,(b+1.62)*cos(t),2.23,3.78,1.8,'rim',5);
        if(i%2)stroke([[(a+1.94)*sin(t),0,(b+1.94)*cos(t)],[(a+3)*sin(t),-5,(b+3)*cos(t)],[(a+5)*sin(t),-7,(b+5)*cos(t),.11]],1.12,'rim',5)
      });
      else for(const f of sides){
        const x=f*9.1,z=9.45;
        pad(x,0,z,n===4?5.15:2,7,2.77,'hide');
        if(n===4){
          pad(x,1,z+1.26,4.78,3.6,1.81,cloth);
          jewel(x,0,z+2.27,1,1,.64,tech?'sign':'trim');
          pad(f*15.53,0,2,3.31,6.65,6.77,'hide')
        }
        loop(x,-4.2,z,1.61,2.2,.46,'trim',10);
        if(bone)many(4,(u,i)=>line([f*(4.1+i*1.16),-.9,11.84-i*.38],[f*(4.47+i*1.16),.9,11.84-i*.38],.31,'rim',4))
      }
    }else if(n===5){
      for(const f of sides){
        const loopPoints=[[10,-16,7],[10,-5,10],[11,6,11],[12,13,7],[12,17,2],[12,17,-3],[11,12,-8],[10,0,-10],[10,-16,-7]];
        path(loopPoints.map(([x,y,z])=>[f*x,y,z,1.23,2.64]),cloth,8,false,V(1,0,0));
        for(const e of sides)stroke(loopPoints.map(([x,y,z])=>[f*x+e*1.89,y+.38,z+Math.sign(z)*.7]),.33,tech?'iron':'fine',5);
        pad(f*11,5,11.82,5.21,8.4,2.09,'hide');
        pad(f*11,6,12.95,3.53,3.95,1.2,tech?'iron':'trim');
        if(tech)pad(f*11,6,13.58,2.46,1.98,.71,'sign');
        clasp(f*10,-5,10.73,2.36);
        path([[0,1,-11,.73,2.54],[f*5,6,-10,.75,2.54],[f*11,12,-8,.75,2.61]],'hide',6)
      }
      band(0,0,-14,16,9.71,2.16);
      path([[-11,0,11,2,1],[0,0,12.73,2,1],[11,0,11,2,1]],'hide');
      if(bone){
        many(6,(u,i)=>{
          const y=8-i*3.5;
          for(const f of sides)stroke([[0,y,13],[f*6,y-.91,12.68],[f*12,y+.18,10.21],[f*16.6,y+1.88,3,.75],[f*16,y+2,-3,.31]],.97,'rim',6)
        });
        jewel(0,0,13.54,3.39,12.92,1.76,'trim')
      }else clasp(0,0,13.54,2.52)
    }else{
      const w=n===8?8.4:n===9?19:12,h=n===9?14.3:12.15;
      if(n===9)stroke([[-8,0,0],[-11,7,-1],[-7,12,-1],[4,12,-1],[10,8,-1],[9,0,0]],1.09,'hide');
      for(const x of n===8?[-4.52,4.52]:[0]){
        pad(x,0,-1,w,h,6.82,'hide',.21);
        pad(x,-1.1,.4,w*.95,h-2,6,cloth,.18);
        pad(x,h*.24,2,w+1,h*.61,4.87,tech?'iron':n===9&&!bone?'shade':cloth,.18);
        if(n===7&&tech){
          pad(x,0,4.31,8.24,9.71,2.89,'dark');
          many(5,(u,i)=>pad(x,3.34-i*1.58,5.78,5.44,.89,.44,'sign'));
          for(const f of sides)pad(f*6,0,1.59,1.62,10,3.76,'iron')
        }else if(n===7&&bone){
          many(9,(u,i)=>{
            const a=tau*u/2;
            jewel(x-5.07+u*10.14,-sin(a)*1.91,4.51,.53,.94+sin(a)*.81,.57,'rim',5)
          })
        }else{
          if(!tech)for(const f of sides)many(5,(u,i)=>{
            const a=x+f*(w*.36-i*w*.049);
            line([a,.94,4.27],[a+.38*f,.94,4.27],.099,'fine',4)
          });
          pad(x,-2,4,2.7,7,1.59,'hide');
          if(bone){
            post(x,-1.54,5,6.17,.62,'trim');
            for(const f of sides)jewel(x,-1.54+3*f,5,1.55,.76,.87,'rim')
          }else clasp(x,-1,4.61,1.63);
          for(const f of sides)jewel(x+f*w*.36,1.35,4.02,.49,.49,.49,'trim',5)
        }
      }
    }
  }
  ({SW:sword,AX:axe,ST:staff,BW:bow,FX:blaster,GE:gear})[kind]();
  return finish(kind==='FX'||kind==='BW'&&n<4?-Math.PI/2:0)
}
