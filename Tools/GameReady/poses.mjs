// Evaluate glTF channels in an independent copy. Skinning uses column-major matrices.
import {cloneDocument} from '@gltf-transform/functions';

function sample(channel,time){
  const sampler=channel.getSampler(), input=sampler.getInput().getArray(), output=sampler.getOutput();
  const mode=sampler.getInterpolation(), cubic=mode==='CUBICSPLINE';
  const path=channel.getTargetPath(), node=channel.getTargetNode();
  const n=path==='weights'?node.getMesh().listPrimitives()[0].listTargets().length:1;
  const at=(i,offset=0)=>{
    const base=n*(cubic?3*i+1+offset:i);
    if(path==='weights')return Array.from({length:n},(_,j)=>output.getScalar(base+j));
    return output.getElement(base,[]);
  };
  let i=0;
  while(i+1<input.length&&input[i+1]<=time)i++;
  const a=at(i);
  if(mode==='STEP'||time<=input[i]||i+1===input.length)return a;
  const b=at(i+1),dt=input[i+1]-input[i],t=(time-input[i])/dt;
  let result;
  if(cubic){
    const p=at(i,1),q=at(i+1,-1);
    result=a.map((x,k)=>(1+2*t)*(1-t)**2*x+t*(1-t)**2*dt*p[k]+t*t*(3-2*t)*b[k]+t*t*(t-1)*dt*q[k]);
  }else if(path==='rotation'){
    const dot=a.reduce((d,x,k)=>d+x*b[k],0), angle=Math.acos(Math.min(1,Math.abs(dot)));
    const f=z=>angle<.0001?z:Math.sin(z*angle)/Math.sin(angle);
    result=a.map((x,k)=>f(1-t)*x+(dot<0?-1:1)*f(t)*b[k]);
  }else result=a.map((x,k)=>x+(b[k]-x)*t);
  if(path!=='rotation')return result;
  const length=Math.hypot(...result);
  if(!(length>0))throw Error('Invalid rotation during pose sampling');
  return result.map(x=>x/length);
}

function matrixProduct(a,b){
  return a.map((_,i)=>{
    const r=i%4,c=i-r;
    return a[r]*b[c]+a[r+4]*b[c+1]+a[r+8]*b[c+2]+a[r+12]*b[c+3];
  });
}
function pose(node){
  const skin=node.getSkin(),ibm=skin?.getInverseBindMatrices();
  const palette=skin?.listJoints().map((j,i)=>ibm?matrixProduct(j.getWorldMatrix(),ibm.getElement(i,[])):j.getWorldMatrix());
  const mesh=node.getMesh(),world=node.getWorldMatrix();
  const morph=node.getWeights().length?node.getWeights():mesh.getWeights();
  const positions=[],indices=[];
  for(const p of mesh.listPrimitives()){
    const base=positions.length/3,points=p.getAttribute('POSITION');
    for(const v of p.getIndices().getArray())indices.push(base+v);
    const deltas=p.listTargets().map(t=>t.getAttribute('POSITION'));
    const groups=p.listSemantics().filter(k=>k.startsWith('JOINTS_')).map(k=>[p.getAttribute(k),p.getAttribute(k.replace('JOINTS_','WEIGHTS_'))]);
    if(skin&&!groups.length)throw Error('Skinned mesh lacks joint data');
    for(let v=0;v<points.getCount();v++){
      const pt=points.getElement(v,[]);
      for(let j=0;j<deltas.length;j++)if(morph[j]&&deltas[j]){
        const delta=deltas[j].getElement(v,[]);
        for(let k=0;k<3;k++)pt[k]+=morph[j]*delta[k];
      }
      let sum=0;
      const out=[0,0,0];
      function add(m,w){
        if(!w)return;
        sum+=w;
        for(let k=0;k<3;k++)out[k]+=w*(m[k]*pt[0]+m[k+4]*pt[1]+m[k+8]*pt[2]+m[k+12]);
      }
      if(!skin)add(world,1);
      else for(const [ids,weights] of groups){
        const j=ids.getElement(v,[]),w=weights.getElement(v,[]);
        for(let k=0;k<4;k++)add(palette[j[k]],w[k]);
      }
      if(Math.abs(sum-1)>.01||!out.every(Number.isFinite))throw Error('Invalid deformation on '+node.getName());
      positions.push(out[0]/sum,out[1]/sum,out[2]/sum);
    }
  }
  return {positions,indices};
}

export function checkPoses(doc,bodyName,garmentName,geometry){
  const clips=doc.getRoot().listAnimations();
  if(!clips.length)throw Error('Pose sampling requires animation clips');
  return clips.map((clip,i)=>{
    const copy=cloneDocument(doc).getRoot(), channels=copy.listAnimations()[i].listChannels();
    const find=name=>copy.listNodes().find(n=>n.getMesh()&&n.getName()===name);
    const body=find(bodyName),garment=find(garmentName);
    const times=channels.map(c=>c.getSampler().getInput().getArray());
    const first=Math.min(...times.map(t=>t[0])),last=Math.max(...times.map(t=>t.at(-1)));
    const samples=[];
    for(const fraction of first===last?[0]:[0,.25,.5,.75,1]){
      const time=first+(last-first)*fraction;
      for(const c of channels){
        const setter={translation:'setTranslation',rotation:'setRotation',scale:'setScale',weights:'setWeights'}[c.getTargetPath()];
        if(!setter||!c.getTargetNode())throw Error('Unsupported animation target');
        c.getTargetNode()[setter](sample(c,time));
      }
      const posed=pose(garment);
      const result=geometry('fit',{...pose(body),garment:posed.positions});
      samples.push({time,...result});
    }
    return {clip:clip.getName(),samples};
  });
}
