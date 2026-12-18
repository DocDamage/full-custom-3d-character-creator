/** Sculpted hair library. Local coordinates are centimetres relative to the
 * eye plane. All pieces of a cut share an indexed vertex-colored surface.
 * The neutral scalp table is sampled radially every ten degrees. */
import * as T from 'three';
const scalp=[
 [10.42,10.42,10.42,10.42,10.42,10.42,10.42,10.42,10.42,10.42,10.42,10.42,10.42,10.42,10.42,10.42,10.42,10.42,10.42],
 [10.44,10.42,10.4,10.4,10.38,10.37,10.36,10.35,10.35,10.33,10.31,10.29,10.29,10.29,10.28,10.28,10.29,10.3,10.32],
 [10.48,10.46,10.45,10.43,10.4,10.35,10.28,10.23,10.23,10.24,10.18,10.18,10.21,10.28,10.35,10.33,10.28,10.26,10.29],
 [10.57,10.52,10.45,10.38,10.32,10.17,10.07,9.93,9.85,9.83,9.83,9.94,10.05,10.11,10.13,10.19,10.18,10.2,10.28],
 [10.43,10.39,10.34,10.24,10.07,9.82,9.58,9.33,9.2,9.2,9.28,9.41,9.5,9.75,10.03,10.08,10.02,9.98,10.07],
 [10.27,10.27,10.19,9.98,9.63,9.18,8.86,8.63,8.5,8.51,8.63,8.78,9.1,9.28,9.59,9.86,9.85,9.77,9.87],
 [10.1,10.06,9.89,9.56,9.14,8.62,8.22,7.95,7.82,7.82,7.89,8.1,8.42,8.7,9.06,9.29,9.37,9.52,9.59],
 [9.89,9.88,9.71,9.31,8.75,8.17,7.7,7.43,7.34,7.33,7.4,7.57,7.86,8.28,8.58,8.86,8.97,9.05,9.2],
 [9.91,9.85,9.71,9.29,8.55,7.93,7.43,7.16,7.09,7.03,7.08,7.22,7.49,7.92,8.24,8.5,8.57,8.56,8.69],
 [10.24,10.06,9.59,9.2,8.56,7.93,7.39,7.11,7.06,6.96,6.98,7.06,7.3,7.62,7.91,8.13,8.17,8.18,8.26],
 [10.93,10.37,9.65,9.29,8.83,8.12,7.55,7.25,7.19,7.1,7.05,7.08,7.16,7.42,7.69,7.83,7.85,7.9,7.97],
 [11.58,10.72,10.0,9.63,9.21,8.43,7.89,7.58,7.51,7.45,7.29,7.15,7.14,7.27,7.49,7.59,7.6,7.67,7.76],
 [11.94,11.35,10.63,10.06,9.47,8.76,8.33,8.14,8.12,7.92,7.5,7.23,7.15,7.23,7.39,7.47,7.49,7.56,7.64],
 [10.82,10.82,10.8,10.59,9.92,9.26,8.83,8.55,8.3,8.03,7.67,7.43,7.35,7.43,7.52,7.59,7.62,7.68,7.76],
 [9.04,9.03,9.03,9.02,9.01,9.0,8.98,8.67,8.32,8.08,7.97,7.86,7.81,7.85,7.9,7.95,7.98,8.05,8.13],
];
const {PI,sin,cos,abs,min,max,pow,acos,atan2,floor}=Math,
      tau=2*PI, deg=PI/180, sides=[-1,1], V=(...a)=>new T.Vector3(...a),
      mix=(a,b,t)=>a+(b-a)*t, sat=t=>max(0,min(1,t)),
      smooth=(a,b,t)=>{t=sat((t-a)/(b-a));return t*t*(3-2*t)},
      times=(n,f)=>Array.from({length:n},(_,i)=>f(i/n,i)),
      span=(n,f)=>times(n+1,(_,i)=>f(i/n,i)),
      flow=(p,q,t)=>p.clone().lerp(q,t),
      polar=(a,h)=>V(sin(a)*sin(h),cos(h),cos(a)*sin(h)),
      head=(p,d=0)=>{
        p=p.clone().normalize();
        const x=min(17.99999,abs(atan2(p.x,p.z))/deg/10),y=min(13.99999,acos(p.y)/deg/10),
          i=floor(x),j=floor(y),f=row=>mix(row[i],row[i+1],x-i);
        return p.multiplyScalar(d+mix(f(scalp[j]),f(scalp[j+1]),y-j));
      },
      shell=(a,h,d)=>head(polar(a,h),d),
      outline=[[0,56],[15,55],[28,56],[34,59],[39,66],[49,71],[59,78],[68,95],[73,86],[84,79],[95,79],[103,86],[108,108],[113,119],[132,130],[150,132],[180,134]],
      boundary=a=>{
        const u=acos(cos(a))/deg;
        for(let i=1;i<outline.length;i++){
          const [a,b]=outline[i-1],[c,d]=outline[i];
          if(u<=c)return mix(b,d,(u-a)/(c-a))*deg;
        }
        return 134*deg;
      };
function raster(points,n){
  const s=new T.CatmullRomCurve3(points.map(p=>Array.isArray(p)?V(...p):p));
  s.arcLengthDivisions=max(28,points.length*4);
  return s.getSpacedPoints(n);
}
// Rotation-minimizing cross sections prevent strand flipping on curls.
function frames(points){
  let up=points[0].clone().normalize();
  return points.map((p,i)=>{
    const d=points[min(points.length-1,i+1)].clone().sub(points[max(0,i-1)]).normalize();
    if(abs(d.dot(up))>.999) up=abs(d.x)<.8?V(1,0,0):V(0,1,0);
    const right=V().crossVectors(d,up).normalize();
    up=V().crossVectors(right,d).normalize();
    return [p,up,right];
  });
}

export function buildHair(code,color=0x593525,collect=null){
  const group=new T.Group(), family=code.slice(0,3), id=+code.slice(4),
    is=(key,...ids)=>family===key&&(!ids.length||ids.includes(id));
  group.name=code;
  let seed=Array.from(code).reduce((n,c)=>n*31+c.charCodeAt(0),41)>>>0;
  const rand=(a=0,b=1)=>mix(a,b,(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296),
    xyz=[],rgb=[],indices=[], vert=(p,c)=>{xyz.push(p.x,p.y,p.z);rgb.push(c,c,c);return xyz.length/3-1};
  function join(r,s,n){
    for(let j=0;j<n;j++){
      const k=(j+1)%n;
      indices.push(r+j,r+k,s+k,r+j,s+k,s+j);
    }
  }
  // Closed tips, broad ribbon locks and round ropes use the same sweep.
  function lock(points,w,h=w,{n=20,k=10,shade=rand(.82,1.18),tip=.32,root=.12,
    twist=0,rough=0,profile=null,detail=0}={}){
    const f=frames(raster(points,n)),start=xyz.length/3;
    const grooves=times(k,()=>rand(.64,1.21)),streaks=[];
    for(let i=0;i<=n;i++){
      const t=i/n,[p,u,v]=f[i], taper=profile?profile(t):
        pow(max(.002,min(1,(t+.004)/root,(1.001-t)/tip)),tip<.08?.32:.76),
        r=taper*(1+rough*rand(-.13,.13)),
        sh=shade*(.65+.35*smooth(0,.22,t))*(1-.28*smooth(.77,1,t));
      for(let j=0;j<k;j++){
        const a=tau*j/k+twist*t,m=r*(1+rough*rand(-.11,.08)),
          q=p.clone().addScaledVector(u,h*m*cos(a)).addScaledVector(v,w*m*sin(a));
        vert(q,grooves[j]*sh*(1+rough*rand(-.25,.29)));
        if(j<detail){
          if(!streaks[j])streaks[j]=[];
          const b=a-.52+sin(t*PI)*.12;
          streaks[j].push(p.clone().addScaledVector(u,h*m*cos(b)).addScaledVector(v,w*m*sin(b)));
        }
      }
      if(i) join(start+(i-1)*k,start+i*k,k);
    }
    // Expose the sweep before closing the ends. Offline grooming uses its
    // actual cross sections, including twists and irregular braid profiles.
    if(collect)collect({xyz,start,n,k,width:w+h});
    for(let j=1,end=start+n*k;j<k-1;j++)indices.push(start,start+j+1,start+j,end,end+j,end+j+1);
    streaks.forEach((path,i)=>lock(path,min(.061,w*.09),.055,{n:max(7,floor(n*.7)),k:4,shade:i%2?.45:1.56,tip:.34}));
  }
  const fade=is('MHS',1,3,4,5,6,7,8,9,10)||is('MHT',4,5,6,7);
  function cap(volume=.62,texture=0){
    const k=texture?106:80,n=texture?52:29;
    const top=vert(V(0,10.42+volume,0),.66);
    for(let i=1;i<=n;i++){
      const t=i/n,start=xyz.length/3;
      for(let j=0;j<k;j++){
        const a=j/k*tau,b=boundary(a),f=fade?smooth(.26,.73,t*b):0,
          y=t*b-(fade?max(0,b-.97)*(.26+(.13*Number(is('MHS',3,5,6)||is('MHT',4,7))))*pow(t,4):0),
          d=mix(volume,.24,f)*smooth(1.02,.86,t)+.15+texture*rand(-.027,.048),
          p=shell(a,y,i===n?-.16:d),c=rand(.69,.83)*(1+texture*rand(-.49,.6));
        vert(p,c*(fade?1+1.4*pow(t,6)*smooth(.22,.91,1-cos(a)):.9));
      }
      if(i>1) join(start,start-k,k);
      else for(let j=0;j<k;j++)indices.push(top,start+j,start+(j+1)%k);
    }
  }
  function braid(path,r,turns,twisted=false,taper=.12,detail=7){
    const n=Math.ceil(turns*(twisted?7:10)),fs=frames(raster(path,n));
    times(twisted?2:3,a=>{
      const sub=fs.map(([p,u,v],i)=>{
        const t=i/n,A=tau*(a+t*turns),m=r*(1-taper*t);
        return p.clone().addScaledVector(v,m*sin(A)*.63).addScaledVector(u,m*(twisted?.54*cos(A):.34*sin(2*A)));
      });
      lock(sub,.56*r,.51*r,{n,k:detail,shade:rand(.86,1.16),profile:t=>(1-taper*t)*(.15+.85*smooth(0,.045,t)*smooth(1,.97,t))});
    });
  }
  function bun(c,r,direction=V(0,.66,-.75),locs=false,mess=0){
    const axis=direction.clone().normalize(),u=V().crossVectors(axis,V(1,0,0)).normalize(),v=V().crossVectors(axis,u);
    times(locs?17:13,a=>{
      const rad=r*rand(.92,1.08),offset=rand(0,tau);
      const path=span(20,t=>{
        const b=(t-.5)*PI*1.35,A=a*tau+b*.77+mess*.16*sin(8*t+offset),R=rad*(.38+.57*cos(b));
        return c.clone().addScaledVector(u,cos(A)*R).addScaledVector(v,sin(A)*R).addScaledVector(axis,.65*rad*sin(b));
      });
      lock(path,r*(locs?.215:.35),r*(locs?.21:.29),{n:24,k:10,tip:.12,rough:locs?.52:0,detail:locs?0:1,twist:1.15});
      if(mess&&a<.48)lock(path.map((p,j)=>flow(c,p,1+.38*sin(PI*j/20))),.074,.074,{n:20,k:5});
    });
  }
  function tendril(s,long=false){
    const path=[[s*.35,6.4,7.85],[s*2.8,6.9,9.15],[s*5.3,4.3,8.3],[s*6.42,1.35,6.15],[s*6.1,-1.3,5.9],[s*6.9,-3.9,6.3],[s*6.4,-7.1,6]];
    lock(long?path:path.slice(0,-1),long?.42:.27,.23,{n:23,twist:.7,tip:.49,detail:1});
  }
  // Draw the hairline toward an arbitrary anchor on the crown.
  function gather(target,locs=false,double=false,half=false){
    const count=locs?31:42;
    times(count,(q,i)=>{
      const a=tau*(q+.5/count),s=sin(a)>0?1:-1;
      if(half&&cos(a)<-.12)return;
      const end=target.clone();if(double)end.x*=s;
      const start=polar(a,boundary(a)-.013),height=rand(.42,.8);
      const path=span(15,t=>{
        const p=flow(start,end.clone().normalize(),t);
        p.x+=s*.17*sin(PI*t);
        const pt=head(p,.03+height*smooth(0,.19,t)+.22*sin(PI*t));
        return flow(pt,end,smooth(.8,1,t));
      });
      lock(path,locs?.67:1.24,locs?.62:.43,{n:19,k:10,rough:locs?.55:0,tip:.1,root:.17,detail:locs?0:1});
    });
    if(!locs&&!half){
      for(const s of sides)times(7,q=>{
        const start=polar(s*(.01+.38*q),boundary(.38*q));
        const end=target.clone().normalize(); if(double)end.x*=s;
        const path=span(15,t=>{
          const p=flow(start,end,t);p.x+=s*.17*q*sin(t*PI);p.y+=sin(t*PI)*(.67+q*.13);
          return flow(head(p,.22+(.77+.27*q)*sin(t*PI)),end.clone().multiplyScalar(target.length()),smooth(.88,1,t));
        });
        
        lock(path,.91,.51,{n:21,k:10,tip:.18,detail:1});
      });
    }
  }
  // Additional sections sweep from a center part into a paired or
  // low knot. Each arch passes over the skull before descending.
  function crownSweep(){
    for(const s of sides)times(12,(q,i)=>{
      const double=is('FHB',6),dutch=is('FHB',7),
        start=V(.033*s,cos(q*2.14),-sin(q*2.14)),
        end=double?V(s*.74,.89,-.14):dutch?V(s*.71,.68-q*1.34,-.18-q):V(s*.08,-.38,-1),
        path=span(12,t=>{
          const p=flow(start,end,t);
          p.x+=s*sin(t*PI)*.15;
          if(!double&&!dutch){
            const b=mix(-.79+q*.21,1.92,t);
            p.set(s*(.062+q*.88)*(.39+.6*sin(t*PI)),cos(b),-sin(b));
          }
          return head(p,.62+(.51+.19*q)*sin(t*PI));
        });
      lock(path,1.12,.47,{n:17,k:10,detail:1,tip:.21});
    });
  }
  function pony(locs=false){
    const target=locs?V(0,4.1,-9.8):V(0,8.5,-8.25);
    gather(target,locs,false,locs);
    times(locs?39:22,(q,i)=>{
      const a=q*tau,x=sin(a),z=cos(a),d=rand(.77,1.22);
      const end=locs?rand(-19,-9):rand(-34,-29);
      let path=locs?[[0,4,-9],[x*4,6+z*2,-12],[x*5.6,2+z*3,-15-z*2],[x*6.3,-7,-14-z*3],[x*7*d,end,-14-z*2]]:
      [[0,8.6,-8],[x*2.2,11+z*2,-11],[x*3.4,9+z*1.8,-14],[x*3.8,3,-15+z*2],[x*3,-9,-14+z*2.6],[x*3.8,-21,-16+z*2.8],[x*3.9*d,end,-15+z*2.5]];
      if(locs&&i%3===0)path=[[x*6,6,0],[x*7.5,1,-5],[x*7.7,-7,-9],[x*8.2,-14,-12],[x*8.8,end-3,-13+z*1.3]];
      lock(path,locs?.61:1.25,locs?.57:.88,{n:31,k:11,twist:1.22,tip:locs?.04:.24,rough:locs?.65:0,detail:locs?0:1});
    });
    for(let i=0;i<4;i++)lock(span(18,t=>[2.22*cos(t*tau),target.y+.61*i+1.73*sin(t*tau),target.z-.42*i+1.31*sin(t*tau)]),.36,.35,{tip:.015,root:.015,shade:.46});
  }
  function bang(cut=0){
    const count=cut===2?13:11;
    times(count,(_,i)=>{
      const x=(i/(count-1)-.5)*10.92,y=(cut===2?2.8:cut===1?1.8:rand(.45,2.15))+.02*x*x,
        z=10.18-.077*x*x,off=cut?rand(-.19,.29):rand(-.68,.73);
      const path=[[x*.25,11.45,1],[x*.5,10.98,4.65],[x*.81,9.3,7.69-.048*x*x],[x,5.4,10.15-.067*x*x],[x+off,y+.75,z+.12],[x+off,y,z-.15]];
      lock(path,.96,.53,{n:23,k:14,tip:cut?.015:.24,detail:2});
    });
  }
  // Three regions of a long cut sit in front of the clavicle, outside the
  // ears or behind the shoulders. The split keeps locks off the shoulder.
  function longCut(length,wave=0,part=0,options={}){
    const {lob=false,bob=false,half=false,locs=false,box=false,tuck=false,swept=false,layer=0,ring=false}=options;
    const count=box?14:locs?21:ring?19:17,asym=is('FHS',5),butterfly=is('FHL',9),
      male=is('MHL'),mid=is('MHL',4),shortLoc=is('MHT',1),fringe=is('FHS',2,6)||is('FHL',1);
    for(const s of sides)times(count,(q,i)=>{
      const tucked=tuck&&(tuck===true||s>0), front=i<count*.27&&!tucked;
      const a=mix(tucked?61:shortLoc?24:fringe?42:39,181,(i+.24)/count)*deg,u=sin(a),v=cos(a),
       depth=rand(-.31,.34),
       h=shortLoc&&q>.38?rand(6.2,10):asym?(s<0?12:9.1)-q*5.9+rand(-.44,.44):bob?length+.4*sin(a)-.83*q+rand(-.22,.22):
          length+(front?0:rand(0,1.4))-layer*rand(0,1)-rand(0,1.46),
       ph=rand(-.62,.62)+q*(ring?15:7)+(s>0?.75:0),volume=(ring?1.82:mid?.53:.92)+depth,side=s*(7.75+volume),
       start=V(part,5.88+q*7,8.5-14*q),end=shell(s*a,1.49,volume+.28),
       waveSpeed=ring?(id===6?1.08:.78):is('FHL',4,7)?.395:.51,
       X=side*u,Z=(9.83+volume)*v,
       path=span(10,t=>{
          const p=flow(start,end,t);
          p.y+=sin(t*PI)*(1.91+q*.41);
          if(swept||part)p.x+=s*.66*sin(t*PI);
          const pt=head(p,.19+(volume+.26)*smooth(0,.36,t)),blend=smooth(.37,1,t);
          pt.x=mix(pt.x,X,blend);
          pt.z=mix(pt.z,Z,blend);
          if(tucked)pt.z-=3.03*smooth(.55,1,t)*smooth(.42,0,q);
          if(i<4&&!fringe)pt.z+=sin(t*PI)*.77;
          return pt;
       });
      if(half)path.splice(0,4);
      if(half&&i<2)return;
      const h0=path.at(-1).y;
      const step=ring?.72:1.26;
      for(let j=1,n=max(3,Math.ceil((h+h0)/step));j<=n;j++){
        const t=j/n,y=mix(h0,-h,t),d=smooth(-2,13,-y),shoulder=smooth(-3,15,-y),chest=smooth(14,32,-y);
        let x=X,z=Z;
        if(tucked)z-=3.03*smooth(.42,0,q);
        if(bob||lob){
          x*=1+(mid?-.06:.022)*sin(PI*t)-(bob?.18:.05)*smooth(.57,1,t);
          z*=1-(bob?.17:.05)*smooth(.55,1,t);
          if(mid)z-=3.51*t*smooth(.77,.07,q);
          if(asym&&s>0)z-=4.53*t*smooth(.7,.14,q);
        }else if(front){
          x=mix(x,s*(6.09+q*14.9),d);
          z=mix(z,6.71-6.16*q,shoulder)+chest*7.86;
        }else{
          x=mix(x,side*(.91*u+.13+.055*sin(q*3*PI)),d);
          if(q>.76)x-=s*(box?1.12:2.44)*smooth(.76,1,q)*d;
          z=mix(z,-12.82+1.82*u+depth,shoulder);
          if(tucked)x-=s*1.13*smooth(.5,0,q)*smooth(1,7,-y);
        }
        if(swept&&!front){
          x=mix(x,-8+2*s*u+depth,smooth(0,17,-y));
          z=mix(z,-9.8+v*2.2,smooth(0,11,-y));
        }
        if(butterfly&&front)x+=s*1.96*sin(t*PI*3.4);
        if(!wave&&!bob&&front){
          x-=s*(.76+q*2.47)*smooth(.77,1,t);
          x+=s*.53*sin(t*PI*2.72+ph)*min(1,t*3);
        }
        path.push(V(x,y,z));
      }
      path.forEach(p=>{
        const f=ph-p.y*waveSpeed*(ring?1+.08*sin(q*34):1);
        const amplitude=wave*smooth(8,ring?-2:-3,p.y)*(ring?.76+.21*sin(q*44):1);
        const drift=locs?rand(-.26,.26):0;
        p.x+=s*amplitude*sin(f)+drift;
        p.z+=amplitude*(ring?.78:.53)*cos(f);
        if(shortLoc)p.x+=s*(1.92*smooth(.35,0,q)+rand(.4,1.52)*smooth(1,.34,q))*smooth(5,-.46,p.y);
        if(ring){
          p.x+=s*.78*smooth(4,-7,p.y)*sin(a*.97);
          p.z+=s*.32*cos(f)*smooth(6,-2,p.y);
        }
      });
      if(swept&&!front)path.splice(path.findIndex(p=>p.y<-13)+1);
      if(box)braid(path,.59,9,false,.13,4);
      else if(locs)lock(path,rand(.48,.69),.56,{n:32,rough:.8,k:8,tip:.033});
      else lock(path,ring?1.07:mid?1.26:1.45,ring?.73:.92,{n:ring?64:bob?25:half?28:34,k:ring?11:12,tip:bob&&!mid?.029:.3,detail:ring?0:1,twist:ring?1.04:rand(-.56,.56)});
    });
    // Fine face-framing layers, independent of the bulk flowing over the back.
    if(!fringe&&!half&&!box&&!shortLoc)for(const s of sides){
      const tucked=tuck&&(tuck===true||s>0);
      const lift=mid?1.67:swept?1.6:.53, count=locs?2:5;
      times(count,(q,i)=>{
        const x0=part+s*(.15+q*.24),path=[[x0,5.98+q*2.71,8.38-q*2],
          [part*.71+s*2.58,7.53+lift+q*1.77,8.75-q*1.31],
          [part*.37+s*(4.52+q),5.88+q*2.86,8.79-q*1.94],
          [s*(5.69+q*1.68),2.48+q*2.37,7.54-q*2.44]];
        if(tucked||mid){
          path.push([s*7.45,1.88+q*1.8,3.21-q*2],[s*7.4,1.29+q*1.49,-1.3-q*2.4],[s*6.37,-2+q*1.7,-5.4]);
          if(mid&&!i)path.splice(3,4,[s*4.91,2.39,8.93],[s*5.73,-.92,7.06]);
        }else{
          const yEnd=bob?-length+.11:male?-7:lob?-11:butterfly?-(6+q*16):-(10+q*13);
          for(let y=1;y>yEnd;y-=1.21){
            const f=1.75*q-y*(ring?.87:.46);
            const w=max(.37,wave)*smooth(2,-4,y);
            path.push([s*(6.45+1.93*q+w*sin(f)+(ring?1.19:0)),y,7.1-q*2.68+w*.58*cos(f)+smooth(-10,-26,y)*3]);
          }
        }
        if(locs)lock(path,.52,.52,{n:21,k:8,tip:.042,rough:.68});
        else lock(path,ring?.72:.94,.51,{n:ring?28:21,k:10,tip:.43,detail:ring?0:1,twist:s*.88});
      });
    }
    if(mid)times(20,(q,i)=>{
      const a=1.56+q*3.14;
      lock(span(10,t=>shell(a+.21*sin(t*PI),.59+t*1.63,.76+.52*sin(t*PI))),1.02,.64,{n:16,k:10,detail:1,tip:.33});
    });
    if(locs&&!shortLoc)for(const s of sides)times(9,(q,i)=>{
      const a=s*(.67+q*2.38),x=sin(a),z=cos(a);
      const path=[[s*.82,9.66,6.48-11*q],[x*4.8,11.81,7.7*z],[x*8.36,9.23,z*10.31],
        [x*9.87,4.37,z*11.04],[x*10.43,-1,11.35*z],[x*10.09,-8,z*9.6-3.77*q]];
      if(i<3)path.push([x*11.48,-14,7-q*9],[x*11.74,rand(-24,-18),9.32-q*11]);
      else path.push([x*10.04,-13,-8.11],[x*11.31,rand(-23,-14),-12.51]);
      lock(path,rand(.56,.76),.61,{n:27,k:9,rough:.73,tip:.032});
    });
    if(shortLoc)times(6,q=>{
      const s=q<.5?-1:1,x=s*(2.21+abs(q-.43)*7.1);
      lock([[x*.25,10.5,2],[x*.42,11.5,6],[x*.7,8.31,9.16],[x,4.09,10.43-x*x*.056],[x+rand(-.6,.64),rand(-.82,2.5),10.18-x*x*.08]],rand(.45,.61),.58,{rough:.78,tip:.04});
    });
  }
  // Rails are defined as paths from a point along the hairline, over
  // the crown and down to the occipital bone. Side rails pass over the ear.
  function rows(kind){
    const dutch=kind===1,high=kind===2,zig=kind===3;
    const count=dutch?1:high?3:4;
    for(const s of sides)times(count,(_,i)=>{
      const a=(i+.5)/count,angle=(dutch?16:high?a*41:[7,22,39,58][i])*deg,
        start=polar(angle,boundary(angle)-.014),
        crown=(dutch?.87:high?.94*a:1.38*a),
        rear=(dutch?.77:high?.22:1.08*a),
        path=span(40,t=>{
          const p=t<.39?flow(start,polar(PI*.5,crown),t/.39):
            t<.72?flow(polar(PI*.5,crown),polar(PI-rear,high?.97:1.47),(t-.39)/.33):
            flow(polar(PI-rear,high?.97:1.47),polar(PI-(high?.055:dutch?.87:1.05*a),high?.69:2.19),(t-.72)/.28);
          p.normalize();
          if(zig)p.x+=.097*Math.asin(sin(9*PI*t))*smooth(0,.18,t);
          p.x*=s;
          return head(p,(dutch?1.4:.95)*(.24+.76*smooth(0,.1,t)));
        });
      if(dutch){
        path.push([s*5.88,-7,-4.7],[s*6.3,-10,-1],[s*7.22,-14,4.3],[s*8.1,-21,7.3],[s*8.8,-26,11.1]);
        lock([[s*8.55,-25,10],[s*8.85,-26.2,11.23],[s*8.95,-27.4,12],[s*9.03,-30.3,14.6]],.92,.7,{detail:1,tip:.58});
        lock(span(19,t=>[s*8.79+cos(tau*t),-26.1+sin(tau*t)*.63,11.08+sin(tau*t)*.71]),.25,.25,{shade:.31,tip:.03});
        times(11,(q,i)=>{
          const a=(i+1)*PI*.86/12;
          lock(span(10,t=>{
            const p=flow(polar(s*a,boundary(a)),path[5+i*3].clone().normalize(),t);
            return head(p,.8+.3*sin(t*PI));
          }),.9,.47,{n:12,detail:1});
        });
      }else if(!high&&is('MHT'))path.push([s*6.1*a,-8,-7.51],[s*6.5*a,rand(-14,-11),-9.13]);
      else if(is('FHB',8))path.push([s*1.9*a,-4,-9.66]);
      braid(path,dutch?1.54:.72,dutch?11:high?5:9,false,dutch?.41:.11,8);
    });
    if(high||is('FHB',8))bun(high?V(0,8.7,-8):V(0,-4.1,-8.9),high?3.29:3.76,V(0,.05,-1),true);
  }
  function cropped(part=0,length=0){
    const asym=is('FHS',3),wolf=is('FHS',8),shag=is('FHS',9)||is('MHL',1),
      pixie=is('FHS',1),fringe=is('MHL',9);
    times(38,(q,i)=>{
      const a=q*tau,back=cos(a)<-.12,f=cos(a)>.67,reach=boundary(a);
      const end=reach+(f?(pixie?.31:asym?.165:fringe?.46:.39):.09)+rand(-.13,.12),
        dir=rand(-.14,.15),pt=V(part,10.3,-1.55);
      let p=span(9,t=>{
        const b=a+dir*t+.28*sin(t*PI);
        const v=flow(pt,shell(b,end,0),t);v.y+=sin(t*PI)*1.72;
        return head(v,.12+1.39*sin(t*PI*.82));
      });
      if(!f&&length&&back){
        const z=cos(a)*8.71, len=length+rand(-.83,1.43),xx=sin(a);
        p=p.slice(0,-1);
        p.push(V(xx*7.26,-len*.47,min(-3.69,z)),V(xx*7.12,-len*.79,min(-3.62,z)),
          V(xx*(wolf?8.64:8.25)+rand(-.69,.61),-len,min(-4,z-.92)));
      }
      if(f&&part)p.at(-1).x-=part*(fringe?.92:.56);
      if(shag||wolf){
        p.forEach((point,j)=>{point.x+=sin(a)*sin(PI*j/(p.length-1))*.57});
      }
      lock(p,1.26,.72,{n:20,k:12,detail:2,twist:dir,tip:.31});
      let layer=p.slice(0,8).map((pt,i)=>pt.clone().add(V(.12*i,.15*i,.05*i)));
      layer.at(-1).x+=rand(-1.46,1.46)+(shag||wolf?sin(a)*1.6:0);
      if(pixie)layer.at(-1).y+=rand(.22,1.06);
      lock(layer,.96,.6,{n:16,k:9,detail:1,tip:.43});
    });
    if(shag||wolf||fringe)for(const s of sides)times(wolf?10:7,(q,i)=>{
      const a=(.84+q*1.25)*s,delta=rand(-.13,.18);
      const path=span(9,t=>{
        const b=a+.37*s*(1-t),p=shell(b,.44+t*(1.35+delta),.41+sin(t*PI)*1.48);
        if(t>.67){
          const f=smooth(.67,1,t);
          p.x+=s*(wolf?.17:1.14)*f;
          p.y-=(wolf?4.83:shag?3.96:1.49)*f;
          p.z-=s*sin(a)*2.24*f;
        }
        return p;
      });
      lock(path,shag?1.39:1.06,.81,{n:18,k:10,detail:1,twist:s*.27,tip:.41});
    });
    if(asym)times(11,q=>{
      const path=[[3.82,8.26,4.68-q*3.69],[1.65,10.46,6.11-q*3.82],[-2.76,8.14+q*1.43,8.97-q*3.05],
        [-5.65-q*1.62,3.46+q*1.56,8.23-q*4.09],[-5.89-q*1.86,-1.51,7.38-q*4.94],
        [-5.38-q*1.75,-7.16+q*4.32,6.77-q*5.43]];
      lock(path,1.42,.74,{n:24,detail:2,twist:-.72,tip:.31});
    });
    if(fringe)times(7,q=>lock([[3.51,9.33,-.73],[2.93,11.31,3.53],[1.96-q*2.93,8.72,8.2],
      [1.42-q*4.48,5.44,9.68],[-.89-q*4.33,1.39+rand(-.78,.92),10.33-q*1.72]],1,.58,{detail:1,tip:.42}));
  }
  function slick(pomp,side,quiff){
    const parted=is('MHS',2),classic=is('MHL',3),crew=is('MHS',7);
    times(29,(q,i)=>{
      const u=(q-.48)*2,x=u*6.2,dist=u*u,
        angle=u*51*deg,p0=shell(angle,boundary(angle)+.018,.025),
        h=pomp*(1-dist*.88),s=side*(.67+rand(-.22,.22))*(1-.43*dist),
        y=rand(-.32,.42),x0=p0.x,
        path=[p0,[x0-.25*s,6.6-2.62*dist+h*.42,9.06-4.3*dist+.26*h],
        [x-.84*s,9.3-2.9*dist+h*.78+y,8.1-3.2*dist],
        [x-1.56*s,11.3-3.23*dist+h*.59+y,4.16-dist],
        [x-1.23*s,11.66-3.43*dist+.26*h+y,-.5],
        [x-.76*s,10.13-dist*3.3+y,-4.98+1.03*dist],
        [x*.87,6.67-dist*3.5,-8.5+dist*1.65],
        [x*.67,1.74-dist+rand(-.93,1.36),-9.7+dist*1.76]];
      if(quiff){
        path.reverse();path.pop();
        path[5]=[x-s,10.48-dist*3+y,7.02-3.01*dist];
        path[6]=[x-s*2.09+rand(-.82,.72),(crew?10.72:12.86)-dist*4+rand(-1.1,1.1),crew?8-dist*3:9.43-dist*3];
      }
      lock(path,rand(.72,1.02),rand(.49,.81),{n:24,k:12,detail:1,tip:.28,root:.15,twist:rand(-.48,.48)});
    });
    if(quiff||parted||classic){
      times(18,q=>{
        const a=(q-.47)*1.8,u=sin(a),p0=shell(a,boundary(a)+.02,.02);
        const path=[p0,[u*7-side*.67,7.67-3.4*u*u,9.9-u*u*4.4],[u*7-side*1.2,9.5-4*u*u,9.4-u*u*4.6],
          [u*7-side*1.7+rand(-.62,.62),(crew?10.74:quiff?12.44:11.66)-4*u*u+rand(-.48,.84),quiff?7.68-u*u*3.6:4.6-u*u*3.7]];
        lock(path,.88,.57,{detail:1,tip:quiff?.31:.42,n:15,twist:.21});
      });
    }
    if(parted||classic)for(const s of sides)times(10,q=>{
      const a=.63+q*.58;
      lock(span(18,t=>{
        const p=flow(polar(a*s,boundary(a)),polar((PI-.5)*s,1.4+q*.48),t);
        p.x+=s*.61*sin(t*PI);p.y+=.16*sin(t*PI);
        return head(p,.18+.69*sin(PI*t));
      }),.92,.45,{detail:1,tip:.31,n:17});
    });
  }
  function cropFade(caesar){
    times(59,(q,i)=>{
      const a=i*2.399963,b=.21+.64*Math.sqrt(q),u=sin(a)*sin(b),
        ph=rand(-.64,.65),start=polar(a,b),finish=polar(u*.98+ph*.45,1.05+.29*cos(a));
      start.z-=.42;
      const path=span(9,t=>{
        const p=flow(start,finish,t*.79);
        p.x+=ph*.39*sin(PI*t);
        return head(p,.29+.94*sin(PI*t*.97));
      });
      lock(path,.84,.55,{tip:.44,n:15,k:9,detail:1,twist:ph});
    });
    times(caesar?18:14,(q,i)=>{
      const u=(q-.47)*2,b=u*.8+rand(-.03,.03),z=caesar?1.21:rand(1.08,1.36),drift=rand(-.24,.11);
      lock(span(10,t=>shell(b+drift*(1-t),.39+t*(z-.39),.81+.42*sin(t*PI))),caesar?.71:.86,.54,{n:14,k:10,tip:caesar?.17:.34,twist:drift,detail:1});
    });
  }
  function texture(style,volume){
    const tight=style===0,tall=style===2,twist=style===3;
    const n=tight?680:twist?108:fade?143:174;
    times(n,(q,i)=>{
      // Equal area on the back and temples. The front is redistributed
      // toward the hairline to keep every curl attached to the scalp.
      let a=i*2.399963+rand(-.063,.063);
      if(!fade && i%5===0)a=PI+rand(-1.12,1.12);
      const b=boundary(a),h=(fade?min(b,tall?1.05:1.18):b)*Math.sqrt(q);
      const p=polar(a,h),c=head(p,.46+volume*(1-(is('MHT',9)?.47:tall?.39:.72)*pow(q,2))+rand(-.25,.27)),
        u=V(cos(a),0,-sin(a)),v=V().crossVectors(p,u),phase=rand(0,tau);
      const r=tight?.57:twist?.2:rand(.83,1.26);
      const path=span(tight?8:16,t=>{
        const A=phase+t*PI*(twist?5:rand(2.5,2.74));
        return c.clone().addScaledVector(p,twist?t*rand(3.72,4.2)-1:sin(t*PI)*r*1.17-.21)
        .addScaledVector(u,r*cos(A)*(1-.45*t)).addScaledVector(v,r*sin(A)-t*(twist?1.6:1));
      });
      lock(path,r*(twist?4:tight?1:.68),twist?.77:r*(tight?.88:.57),{n:tight?8:15,k:tight?5:8,rough:tight||twist?.9:.25,tip:tight?.13:.29,detail:tight||twist||i%2===0?0:1});
    });
  }
  cap(is('MHS',1)?.19:is('MHT',9)?2.45:is('FHS',10)?.85:is('MHT',3,10)||is('FHB',7,8)?.23:fade?.33:.5,fade?1:0);
  if(collect)collect({xyz,start:1,k:fade?106:80,n:fade?51:28,fade});
  if(is('FHB',2,4,6,7)) crownSweep();
  switch(code){
    case 'FHS-01': cropped(2); break;
    case 'FHS-02': longCut(11,0,0,{bob:true});bang(1); break;
    case 'FHS-03': cropped(3.6);break;
    case 'FHS-04': longCut(14,.93,0,{lob:true});break;
    case 'FHS-05': longCut(10,0,2.6,{bob:true,layer:3,tuck:1});break;
    case 'FHS-06': longCut(7,0,0,{bob:true});bang(2);break;
    case 'FHS-07': texture(1,.97);break;
    case 'FHS-08': cropped(-.7,13);break;
    case 'FHS-09': cropped(.71,9);break;
    case 'FHS-10': texture(0,1.4);break;
    case 'FHL-01': longCut(34);bang();break;
    case 'FHL-02': longCut(34,0,0,{layer:6});break;
    case 'FHL-03': longCut(32,1.06,0,{layer:3});break;
    case 'FHL-04': longCut(32,1.21,2.45,{tuck:1});break;
    case 'FHL-05': longCut(30,1.55,.4,{ring:true,layer:3});break;
    case 'FHL-06': longCut(35,1.12,1.9,{ring:true});break;
    case 'FHL-07': longCut(31,1.5,2.69,{swept:true,tuck:1});break;
    case 'FHL-08': longCut(31,1.12,0,{half:true});gather(V(0,5,-9.4),false,false,true);bun(V(0,5,-9.4),2.7);sides.forEach(s=>tendril(s,true));break;
    case 'FHL-09': longCut(30,.51,0,{layer:13});break;
    case 'FHL-10': longCut(54);break;
    case 'FHB-01': pony();break;
    case 'FHB-02': gather(V(0,-1,-8));braid(span(49,t=>head(V(sin(t*tau),.35+.83*cos(t*tau),cos(t*tau)),1.57)),1.22,12,false,0,10);sides.forEach(s=>tendril(s,true));break;
    case 'FHB-03': gather(V(0,10.5,-5));bun(V(0,11.8,-5.6),4.01);break;
    case 'FHB-04': gather(V(0,-3,-8));bun(V(0,-4,-9.03),4,V(0,0,-1),false,1);sides.forEach(s=>tendril(s,true));break;
    case 'FHB-05': longCut(37,0,0,{box:true});break;
    case 'FHB-06': gather(V(6.4,8.8,-1),false,true);for(const s of sides){bun(V(6.93*s,9.57,-1.5),3.78,V(.5*s,1,-.4));tendril(s);}break;
    case 'FHB-07': rows(1);break;
    case 'FHB-08': rows(0);break;
    case 'FHB-09': gather(V(0,10,-4));bun(V(0,11.6,-4),4.45,V(0,.9,-.55),false,1.55);sides.forEach(s=>tendril(s,true));break;
    case 'FHB-10': gather(V(0,9,-6),true);bun(V(0,11,-6),5,V(0,.66,-.75),true);for(const s of sides)lock([[1*s,8,5],[4*s,8,8],[7*s,2,6],[7.8*s,-10,5]],.59,.59,{rough:.51,tip:.04});break;
    case 'MHS-01': break;
    case 'MHS-02': slick(.8,1.15,false);break;
    case 'MHS-03': cropFade(false);break;
    case 'MHS-04': slick(1,.88,true);break;
    case 'MHS-05': slick(3.2,.95,false);break;
    case 'MHS-06': slick(0,0,false);break;
    case 'MHS-07': slick(.14,-.62,true);break;
    case 'MHS-08': cropFade(true);break;
    case 'MHS-09': texture(2,2.43);break;
    case 'MHS-10': texture(1,1.21);break;
    case 'MHL-01': cropped(2.7,10.5);break;
    case 'MHL-02': texture(1,1.97);break;
    case 'MHL-03': slick(1.21,0,false);longCut(12,0,0,{half:true,tuck:true,layer:5});break;
    case 'MHL-04': longCut(2.3,.27,0,{bob:true,layer:1.6});break;
    case 'MHL-05': gather(V(0,8,-8));bun(V(0,9,-9),3.01);break;
    case 'MHL-06': longCut(18,.87,0,{tuck:true,layer:4});break;
    case 'MHL-07': longCut(14,1.13,1.41,{tuck:1,layer:6});break;
    case 'MHL-08': longCut(20,.9,0,{half:true,tuck:true});gather(V(0,8,-8),false,false,true);bun(V(0,8,-9),3.12);break;
    case 'MHL-09': cropped(2.1,7.6);break;
    case 'MHL-10': longCut(20,0,0,{tuck:true});break;
    case 'MHT-01': longCut(8,.44,0,{locs:true,lob:true,layer:6});break;
    case 'MHT-02': longCut(26,.27,0,{locs:true,layer:6});break;
    case 'MHT-03': rows(0);break;
    case 'MHT-04': rows(2);break;
    case 'MHT-05': case 'MHT-07': times(39,(q,i)=>{
      const a=q*tau,tw=id===5;
      const path=[shell(a,.3,.2),shell(a,.61,rand(1.53,2.56)),shell(a,.94,rand(1.53,2.27)),shell(a,rand(1.08,1.53),rand(.86,1.76))];
      if(!tw)path.forEach((p,i)=>{p.x-=(.68+.48*sin(a*4))*i;p.y+=(.82+.75*sin(3*a)+rand(-.44,.66))*i});
      if(tw)braid(path,.55,4,true,.22);else lock(path,.61,.59,{rough:.53,tip:.06});
    });break;
    case 'MHT-06': texture(3,.7);break;
    case 'MHT-08': pony(true);break;
    case 'MHT-09': texture(0,4.22);break;
    case 'MHT-10': rows(3);break;
    default: throw new Error('Unknown hairstyle '+code);
  }
  const g=new T.BufferGeometry();
  g.userData.cap={rows:fade?52:29,columns:fade?106:80};
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const m=new T.MeshStandardMaterial({color,roughness:.66,vertexColors:true,side:T.DoubleSide});
  m.name='Hair '+code;
  const hair=new T.Mesh(g,m);hair.name=code;group.add(hair);return group;
}
