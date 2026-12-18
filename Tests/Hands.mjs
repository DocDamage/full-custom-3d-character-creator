// Exercise the actual browser pose against the packed skeleton and skin weights.
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {NodeIO} from '../Tools/GameReady/node_modules/@gltf-transform/core/dist/index.js';
import {ALL_EXTENSIONS} from '../Tools/GameReady/node_modules/@gltf-transform/extensions/dist/index.js';
import * as T from '../Tools/Preview/node_modules/three/build/three.module.js';
import {poseHands} from '../Tools/Preview/poseHands.js';
const palms=JSON.parse(readFileSync('Tools/Preview/palm.json'));
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
for(const family of ['Female','Male']){
  const doc=await io.read('Saved/CharacterLab/PreviewBuild/'+family+'.glb');
  const root=doc.getRoot(),joints=root.listSkins()[0].listJoints();
  const bones=joints.map(j=>{
    const b=new T.Bone();
    b.name=j.getName();
    new T.Matrix4().fromArray(j.getMatrix()).decompose(b.position,b.quaternion,b.scale);
    return b;
  });
  const scene=new T.Group();
  for(const [i,j] of joints.entries()){
    const parent=joints.indexOf(j.getParentNode());
    (bones[parent]??scene).add(bones[i]);
  }
  scene.updateMatrixWorld(true);
  const skin={skeleton:new T.Skeleton(bones),bindMatrix:new T.Matrix4()};
  const pose=poseHands(skin,family);
  const rest=bones.map(b=>b.matrixWorld.clone());
  const right=new T.Vector3(...palms[family].center),left=right.clone();
  left.x*=-1;
  const source=root.listMeshes().find(m=>m.getName()==='Body').listPrimitives().find(p=>p.getMaterial().getName()==='Skin');
  const attrs=['POSITION','JOINTS_0','WEIGHTS_0'].map(a=>source.getAttribute(a));
  for(const [r,l] of [[right,null],[null,left],[right,left],[null,null]]){
    pose.fit(0,r,l);
    for(let i=0;i<4;i++)pose.apply();
    scene.updateMatrixWorld(true);
    for(const [i,b] of bones.entries()){
      const active=b.name.startsWith('finger')&&(b.name.endsWith('_R')?r:l);
      const error=Math.max(...b.matrixWorld.elements.map((v,k)=>Math.abs(v-rest[i].elements[k])));
      assert(active?error>.0001:error<.0001,family+' '+b.name+' transform '+error);
    }
    if(!l||!r)continue;
    const transforms=bones.map((b,i)=>b.matrixWorld.clone().multiply(skin.skeleton.boneInverses[i]));
    const axis=new T.Vector3(-.38,.38,.85).normalize();
    const band=new T.Line3(left.clone().addScaledVector(axis,-5),left.clone().addScaledVector(axis,5));
    const distances=Array(5).fill(Infinity);
    const patches=Array.from({length:5},()=>[]);
    for(let i=0;i<attrs[0].getCount();i++){
      const [v,ids,w]=attrs.map(a=>a.getElement(i,[]));
      const name=bones[ids[w.indexOf(Math.max(...w))]].name;
      const digit=name.match(/^finger([1-5])_[123]_L$/);
      if(!digit)continue;
      const p=new T.Vector3();
      for(let k=0;k<4;k++)if(w[k])p.addScaledVector(new T.Vector3(...v).applyMatrix4(transforms[ids[k]]),w[k]);
      const d=p.distanceTo(band.closestPointToPoint(p,true,new T.Vector3()))-1.32;
      distances[digit[1]-1]=Math.min(distances[digit[1]-1],d);
      patches[digit[1]-1].push(p);
    }
    console.log(family,'shield surface, nearest skin vertices (cm)',distances.map(v=>v.toFixed(3)));
    if(!process.argv.includes('--fit'))assert(distances.every(d=>Math.abs(d)<.10),family+' contact drift');
    if(process.argv.includes('--fit')){
      const sample=new T.Vector3(),nearest=new T.Vector3();
      const angles=patches.map((points,i)=>{
        const pivot=new T.Vector3().setFromMatrixPosition(rest[bones.findIndex(b=>b.name==='finger'+(i+1)+'_1_L')]);
        let best=Infinity,angle=0;
        for(let n=-150;n<=150;n++){
          const q=new T.Quaternion().setFromAxisAngle(axis,n*.005);
          let gap=Infinity;
          for(const p of points){
            sample.copy(p).sub(pivot).applyQuaternion(q).add(pivot);
            gap=Math.min(gap,sample.distanceTo(band.closestPointToPoint(sample,true,nearest))-1.32);
          }
          const score=Math.abs(gap+.015)+Math.abs(n)*.0002;
          if(score<best){best=score;angle=n*.005}
        }
        return +angle.toFixed(3);
      });
      console.log(family,'render pose corrections',angles);
    }
  }
}
