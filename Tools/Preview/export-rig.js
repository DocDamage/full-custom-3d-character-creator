// Build an isolated, metre-scale rig from the live rest pose. Preserve the
// fitted vertex streams, not the original catalogue mesh or the viewer stage.
import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {attachmentTracks,hasAttachmentMotion} from './motion.js';

const V=()=>new T.Vector3(), Q=()=>new T.Quaternion();
const toMetres=new T.Matrix4().makeScale(.01,.01,.01);
function ancestor(obj){
  for(let p=obj.parent;p;p=p.parent)if(p.isBone)return p;
}
const slug=s=>s.replace(/[^a-zA-Z0-9_-]/g,'_');

// Reuse the face/eye colour calculation without preview lighting. First draw
// the complete tinted source texture to keep UV island margins filled. Then
// rasterise triangles in UV space, preserving the fitted projection per texel.
function bake(m,renderer,geo){
  const src=m.material, {width:w,height:h}=src.map.image;
  const pixels=new Uint8Array(4*w*h),old=renderer.getRenderTarget();
  const dst=new T.WebGLRenderTarget(w,h,{colorSpace:T.SRGBColorSpace,depthBuffer:false});
  const plane=new T.PlaneGeometry(2,2),camera=new T.OrthographicCamera(-1,1,1,-1,0,10);
  const scene=new T.Scene();
  const tint=new T.MeshBasicMaterial({map:src.map,color:src.color,depthTest:false});
  const fill=new T.Mesh(plane,tint);
  fill.frustumCulled=false;fill.renderOrder=-1;scene.add(fill);
  const paint=tint.clone();
  paint.side=T.DoubleSide;
  paint.customProgramCacheKey=()=> 'export-uv-'+src.name;
  paint.onBeforeCompile=shader=>{
    (src.portraitBake??src.onBeforeCompile).call(src,shader,renderer);
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
      'vec4 mvPosition=vec4(position,1.);gl_Position=vec4(2.*uv-1.,0.,1.);');
  };
  const overlay=new T.Mesh(geo,paint);
  overlay.frustumCulled=false;scene.add(overlay);
  try{
    renderer.setRenderTarget(dst);renderer.render(scene,camera);
    renderer.readRenderTargetPixels(dst,0,0,w,h,pixels)
  }finally{
    renderer.setRenderTarget(old);paint.dispose();tint.dispose();plane.dispose();dst.dispose()
  }
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),w,h),0,0);
  const tex=new T.CanvasTexture(canvas);tex.flipY=false;tex.colorSpace=T.SRGBColorSpace;
  tex.name=src.name+'_BaseColor';
  return tex
}

function copySurface(source,transform,palette,rig){
  const geo=source.clone();
  for(const key of Object.keys(geo.attributes)){
    if(!['position','normal','uv','color','skinWeight','skinIndex'].includes(key))geo.deleteAttribute(key)
  }
  geo.applyMatrix4(transform);
  if(transform.determinant()<0){
    const a=geo.index.array;
    for(let i=0;i<a.length;i+=3)[a[i+1],a[i+2]]=[a[i+2],a[i+1]]
  }
  if(!geo.attributes.normal)geo.computeVertexNormals();
  const {position,normal,color,skinIndex,skinWeight}=geo.attributes,n=position.count;
  const joints=new T.Uint16BufferAttribute(new Uint16Array(4*n),4);
  const weights=new T.Float32BufferAttribute(new Float32Array(4*n),4);
  const normalVec=V(),col=new T.Color();
  for(let i=0;i<n;i++){
    normalVec.fromBufferAttribute(normal,i);
    if(!(normalVec.lengthSq()>1e-12))normal.setXYZ(i,0,1,0);
    if(color){
      col.fromBufferAttribute(color,i);
      color.setXYZ(i,T.MathUtils.clamp(col.r,0,1),T.MathUtils.clamp(col.g,0,1),T.MathUtils.clamp(col.b,0,1))
    }
    if(!skinIndex){joints.setX(i,palette[0]);weights.setX(i,1);continue}
    for(let j=0;j<4;j++){
      const weight=skinWeight.getComponent(i,j);
      if(!weight)continue;
      const k=palette[skinIndex.getComponent(i,j)];
      if(!rig.bones[k])throw Error('Missing bind joint');
      joints.setComponent(i,j,k);weights.setComponent(i,j,weight)
    }
  }
  geo.setAttribute('skinIndex',joints);geo.setAttribute('skinWeight',weights);
  return geo
}

function rigFrom(source,scene){
  // Flatten socket groups and uniform accessory scales into joint translations.
  // This avoids ignored transforms on glTF skinned mesh nodes, and prevents
  // engines from creating a different armature for each attachment.
  const joints=[],nodes=new Map(),byName=new Map(),world=new Map();
  source.traverseVisible(b=>{
    if(!b.isBone)return;
    if(byName.has(b.name))throw Error('Duplicate rig joint '+b.name);
    const parent=ancestor(b),bone=new T.Bone();
    bone.name=b.name;
    if(b.userData.labJoint)bone.userData.labJoint={...b.userData.labJoint};
    const wp=b.getWorldPosition(V()).multiplyScalar(.01);
    const wq=b.getWorldQuaternion(Q()).normalize();
    const matrix=new T.Matrix4().compose(wp,wq,new T.Vector3(1,1,1));
    const local=parent?world.get(parent).clone().invert().multiply(matrix):matrix;
    local.decompose(bone.position,bone.quaternion,bone.scale);
    bone.quaternion.normalize();bone.scale.setScalar(1);
    (parent?nodes.get(parent).bone:scene).add(bone);
    const rec={bone,id:joints.length,source:b};
    nodes.set(b,rec);world.set(b,matrix);byName.set(b.name,rec);
    joints.push(bone)
  });
  if(!joints.length||joints.filter(b=>b.parent===scene).length!==1)throw Error('Expected one armature');
  scene.updateMatrixWorld(true);
  const rig=new T.Skeleton(joints);
  return {rig,nodes,byName}
}

function animation(group,clip,byName){
  clip=group.styles?.pose?.bake(clip)??clip;
  const repeats=clip.name.endsWith('_Walk')&&hasAttachmentMotion(group,clip.name)?3:1;
  const duration=clip.duration*repeats;
  const extra=attachmentTracks(group,{name:clip.name,duration});
  const channels=[],value=V(),rot=Q();
  for(const track of [...clip.tracks,...extra]){
    const {nodeName,propertyName}=T.PropertyBinding.parseTrackName(track.name);
    const rec=byName.get(nodeName);
    if(!rec)throw Error('Missing animated joint '+nodeName);
    const {source,bone}=rec;
    if(propertyName==='scale')continue; // authored bone scales are identity
    const basis=bone.quaternion.clone().multiply(source.quaternion.clone().invert());
    const count=extra.includes(track)?1:repeats;
    const stride=track.getValueSize(),times=[],values=[];
    for(let r=0;r<count;r++){
      for(let i=0;i<track.times.length;i++){
        const t=Math.fround(r*clip.duration+track.times[i]);
        if(times.length&&times.at(-1)>=t)continue;
        times.push(t);
        if(propertyName==='position'){
          value.fromArray(track.values,i*stride).sub(source.position).multiplyScalar(group.fit.scale*.01).add(bone.position);
          values.push(...value.toArray())
        }else if(propertyName==='quaternion'){
          rot.fromArray(track.values,i*stride).premultiply(basis).normalize();
          values.push(...rot.toArray())
        }else throw Error('Unknown rig channel '+propertyName)
      }
    }
    const key=track.clone();key.times=new Float32Array(times);key.values=new Float32Array(values);
    channels.push(key)
  }
  return new T.AnimationClip(clip.name,duration,channels)
}

function tPose(scene){
  // Align upper arm, forearm and the middle of each palm in world space.
  for(const side of ['L','R']){
    const goal=new T.Vector3(side==='L'?1:-1,0,0);
    for(const [from,to] of [['upperarm01','lowerarm01'],['lowerarm01','wrist'],['wrist','finger3_1']]){
      const a=scene.getObjectByName(from+'_'+side),b=scene.getObjectByName(to+'_'+side);
      const delta=b.getWorldPosition(V()).sub(a.getWorldPosition(V())).normalize();
      const turn=Q().setFromUnitVectors(delta,goal);
      const local=a.parent.getWorldQuaternion(Q()).invert().multiply(turn).multiply(a.getWorldQuaternion(Q()));
      a.quaternion.copy(local.normalize());scene.updateMatrixWorld(true)
    }
  }
}

function snapshot({group:g,renderer},name,mode,withClips){
  const mix=mode==='mixamo',text=mix||mode==='obj';
  const scene=new T.Scene();scene.name='CL_'+name;
  const source=g.scene;
  source.updateMatrixWorld(true);
  const {nodes,rig,byName}=rigFrom(source,scene);
  const sport=mix||g.parts.some(m=>m.visible&&m.material.name==='SportShorts');
  const parts=[];
  if(mix){
    for(const m of g.parts){
      if(/^(Skin(Covered)?|Sport.*|Eyes|Teeth|Tongue)$/.test(m.material.name)){
        m.applyShape?.();parts.push(m)
      }
    }
  }else source.traverseVisible(m=>{if(m.isMesh&&!m.userData.previewOnly)parts.push(m)});
  const colors=new Map(),baked=new Map(),used=new Set();
  for(const m of parts){
    const base=(sport&&m.sportLevels?m.sportLevels:m.detailLevels)?.[0]??m.geometry;
    const matrix=toMetres.clone().multiply(m.matrixWorld);
    const palette=m.isSkinnedMesh?m.skeleton.bones.map(b=>nodes.get(b)?.id):[nodes.get(ancestor(m))?.id];
    if(palette.includes(undefined))throw Error('Unbound accessory '+m.name);
    const geo=copySurface(base,matrix,palette,rig);
    const src=m.material;
    if(!colors.has(src)){
      const mat=src.clone();mat.userData={};mat.envMap=null;mat.wireframe=false;
      mat.name=slug(mat.name||m.name||'Surface');
      if(!text&&g.hasHead&&['Skin','SkinCovered','Eyes'].includes(src.name)){
        const key=src.name==='SkinCovered'?'Skin':src.name;
        if(!baked.has(key)){
          const target=g.parts.find(p=>p.material.name===key);
          baked.set(key,bake(target,renderer,target.detailLevels[0]))
        }
        mat.map=baked.get(key);mat.color.setScalar(1)
      }
      if(mat.map&&mat.map.flipY)throw Error('Expected glTF UV convention');
      mat.color.r=T.MathUtils.clamp(mat.color.r,0,1);
      mat.color.g=T.MathUtils.clamp(mat.color.g,0,1);
      mat.color.b=T.MathUtils.clamp(mat.color.b,0,1);
      colors.set(src,mat)
    }
    const mat=colors.get(src),mesh=new T.SkinnedMesh(geo,mat);
    let label=slug([m.name,mat.name].filter(Boolean).join('_'));
    if(!label)label='Part';
    let idx=1;mesh.name=label;
    while(used.has(mesh.name)||byName.has(mesh.name))mesh.name=label+'_'+(++idx);
    used.add(mesh.name);mesh.normalizeSkinWeights();mesh.bind(rig,new T.Matrix4());
    scene.add(mesh)
  }
  // Establish the floor from the footwear after shape and stature edits.
  let ground=Infinity;
  for(const mesh of scene.children)if(mesh.isMesh){
    if(!/^(Skin|Sport|Day|Trail|Base|.*Feet)/.test(mesh.material.name))continue;
    const xyz=mesh.geometry.attributes.position.array;
    for(let i=1;i<xyz.length;i+=3)ground=Math.min(ground,xyz[i])
  }
  if(!Number.isFinite(ground))throw Error('Character has no visible body');
  rig.bones[0].position.y-=ground;
  for(const mesh of scene.children)if(mesh.isMesh)mesh.geometry.translate(0,-ground,0);
  scene.updateMatrixWorld(true);rig.calculateInverses();
  if(mix)tPose(scene);
  const clips=withClips&&!text?g.animations.map(clip=>animation(g,clip,byName)):[];
  if(!mix&&g.styles?.pose?.active){
    g.styles.pose.copyPose(byName)
    scene.updateMatrixWorld(true)
  }
  return {scene,clips,dispose(){
    for(const tex of baked.values())tex.dispose();
    for(const mat of colors.values())mat.dispose();
    for(const p of scene.children)if(p.isMesh)p.geometry.dispose();
    rig.dispose()
  }}
}

function wavefront(scene,mix){
  const chunks=['# Character Lab, metres, Y up\n'],v=V();
  let offset=1;
  if(mix)chunks.push('o Character\n');
  for(const mesh of scene.children){
    if(!mesh.isMesh)continue;
    const {geometry:g}=mesh,p=g.attributes.position,uv=g.attributes.uv;
    if(!mix)chunks.push('o '+mesh.name+'\n');
    let rows=[];
    for(let i=0;i<p.count;i++){
      mesh.getVertexPosition(i,v);
      rows.push('v '+v.x.toFixed(7)+' '+v.y.toFixed(7)+' '+v.z.toFixed(7)+'\n')
    }
    chunks.push(rows.join(''));rows=[];
    for(let i=0;i<p.count;i++)rows.push(uv?'vt '+uv.getX(i).toFixed(7)+' '+(1-uv.getY(i)).toFixed(7)+'\n':'vt 0 0\n');
    chunks.push(rows.join(''));rows=[];
    const ids=g.index.array;
    const pair=k=>{const id=ids[k]+offset;return id+'/'+id};
    for(let i=0;i<ids.length;i+=3)rows.push('f '+pair(i)+' '+pair(i+1)+' '+pair(i+2)+'\n');
    chunks.push(rows.join(''));offset+=p.count
  }
  return new Blob(chunks,{type:'text/plain'})
}

export async function exportCharacter(context,name,mode,withClips=true){
  const {group,motion,play}=context;
  if(!group?.fit)throw Error('Wait for the character to finish loading.');
  const activeClip=group.animations.find(c=>c.name.endsWith('_'+motion));
  const time=activeClip?group.mixer.existingAction(activeClip)?.time:0;
  let data;
  try{
    group.styles?.pose?.reset();play('Rest');
    data=snapshot(context,name,mode,withClips)
  }finally{
    play(motion);
    if(activeClip&&time)group.mixer.update(time)
    group.styles?.pose?.update()
  }
  try{
    if(mode==='mixamo'||mode==='obj')return wavefront(data.scene,mode==='mixamo');
    const writer=new GLTFExporter();
    // Every piece has already been rebound to the very same skeleton and
    // identity bind matrix. Emit its inverse matrices once, even on large kits.
    writer.register(w=>({writeNode(obj,def){
      if(!obj.isSkinnedMesh)return;
      if(w.skins.length>1){w.skins.pop();def.skin=0}
    }}));
    const glb=await writer.parseAsync(data.scene,{binary:true,animations:data.clips,trs:true});
    return new Blob([glb],{type:'model/gltf-binary'})
  }finally{data.dispose()}
}
