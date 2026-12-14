// Deterministic strands in the same centimetre frame as the catalogue cuts.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {Vector3} from 'three';
import {buildHair} from './hairmodels.js';

const root=new URL('../../',import.meta.url);
const folder=new URL('Saved/CharacterLab/Grooms/',root);
mkdirSync(folder,{recursive:true});
const items=JSON.parse(readFileSync(new URL('SourceArt/Styles.json',root))).items;
const selected=new Set(process.argv.slice(2));

function strands(code){
  const sweeps=[],curves=[];
  buildHair(code,undefined,s=>sweeps.push(s));
  let seed=12345;
  const random=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const point=(s,i,j)=>new Vector3().fromArray(s.xyz,3*(s.start+i*s.k+(j+s.k)%s.k));
  function section(s,i,a){
    const j=Math.floor(a);
    return point(s,i,j).lerp(point(s,i,j+1),a-j);
  }
  function record(line){
    if(line.length>=3 && line[0].distanceTo(line.at(-1))>.04)
      curves.push(line.map(p=>p.toArray().map(v=>{
        if(!Number.isFinite(v)||Math.abs(v)>120)throw Error(code+' invalid strand');
        return Math.round(v*10000)/10000;
      })));
  }
  // Stagger short root tufts, following the sampled hairline of each cut.
  // Fades get a denser bed of shorter fibres so the nape stays tapered.
  const cap=sweeps.shift();
  const tufts=cap.fade?6000:3100;
  for(let i=0;i<tufts;i++){
    const a=(i+random())*cap.k/tufts;
    const start=Math.min(cap.n-2,Math.floor(Math.sqrt(random())*(cap.n-1)));
    const line=[],count=Math.min(cap.n-start,cap.fade?3:6);
    for(let j=0;j<=count;j++){
      const t=j/count;
      const p=section(cap,start+j,a+.5*t+.09*Math.sin(t*Math.PI));
      const lift=(cap.fade?.12:.24)*Math.sin(t*2.6)-.12*(1-t)**3;
      line.push(p.clone().addScaledVector(p.clone().normalize(),lift));
    }
    record(line);
  }
  const weight=s=>Math.max(.03,s.width)**1.2;
  const total=sweeps.reduce((a,s)=>a+weight(s),0);
  for(const s of sweeps){
    const count=Math.max(2,Math.round(5200*weight(s)/total));
    const centers=Array.from({length:s.n+1},(_,i)=>{
      const c=new Vector3();
      for(let j=0;j<s.k;j++)c.add(point(s,i,j));
      return c.multiplyScalar(1/s.k);
    });
    for(let l=0;l<count;l++){
      const a=(l+random())*s.k/count,phase=random()*6.283;
      const offset=.96+.15*random(),line=[];
      for(let i=0;i<=s.n;i++){
        const t=i/s.n;
        const edge=section(s,i,a+.16*Math.sin(8*t+phase));
        const radius=offset+.03*Math.sin(15*t+phase);
        line.push(centers[i].clone().lerp(edge,i===0?.62:radius));
      }
      record(line);
    }
  }
  return curves;
}

for(const {slot,code} of items){
  if(slot!=='Hair'||(selected.size&&!selected.has(code)))continue;
  const curves=strands(code);
  const name='GR_'+code.replace('-','_');
  const path=fileURLToPath(new URL(name+'.json',folder));
  writeFileSync(path,JSON.stringify(curves));
  console.log(name,curves.length);
}
