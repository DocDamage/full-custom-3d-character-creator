import {drawScene,register,connectPicker,shade,previewHold} from './shaderStage.js';
import {createStyles} from './attachments.js';
import {covered} from './wire.js';
import {walkClearance} from './clearance.js';
import {setupLod,setLod} from './lod.js';
import {createCape} from './cape.js';
import {guardScale} from './guard.js';
import {bindShapeBuffers} from './blend.js';
import {showRosette} from './surface.js';
import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
let reflection,activeClip,paused=false,speed=1,turn=false,lockView=false,stamp=0,firstFrame=0
let loadedColor='',loadedFinish='',fittedScale=1,fittedStudio={},fittedRoots=null
const samples=[]
const playbackTime=()=>activeClip?group.mixer.existingAction(activeClip)?.time||0:0
export function cameraLock(on){lockView=on}
export function playback(options){
  if(options.speed)speed=options.speed
  if('turn' in options)turn=options.turn
  if('paused' in options)paused=options.paused
  if(options.paused===true&&options.seek===undefined&&activeClip){
    group.styles.tick(0,motion,ui('cloth').checked,playbackTime())
  }
  if(options.seek!==undefined&&activeClip){
    const time=options.seek*activeClip.duration
    group.styles.pose.reset();group.reach.reset()
    const action=group.mixer.existingAction(activeClip)
    action.time=Math.min(time,activeClip.duration-.00001)
    group.mixer.update(0);group.reach.update(motion);group.styles.pose.update()
    group.cape.reset();group.styles.tick(0,motion,ui('cloth').checked,time)
  }
  dirty=true
}
export function quality(n){if(renderer){renderer.setPixelRatio(Math.min(n,devicePixelRatio));resize()}}
export function cameraPose(){
  return orbit&&{view,position:camera.position.toArray(),target:orbit.target.toArray(),zoom:camera.zoom}
}
export function recall(p){
  if(!group||!p)return
  frame(p.view);camera.position.fromArray(p.position);orbit.target.fromArray(p.target)
  camera.zoom=p.zoom;camera.updateProjectionMatrix();orbit.update();detail();dirty=true
}
function monitor(dt){
  const now=performance.now()
  if(!firstFrame)firstFrame=now
  if(dt>0&&dt<.5&&(turn||motion!=='Rest'&&!paused)){samples.push(dt*1000);if(samples.length>120)samples.shift()}
  if(now-stamp<250)return
  stamp=now
  const out=ui('performance')
  const ordered=samples.slice().sort((a,b)=>a-b)
  if(out)out.textContent='First frame '+(firstFrame/1000).toFixed(1)+' s · '+renderer.info.render.calls+' draws'+
    (ordered.length>8?' · P95 '+ordered[Math.floor(ordered.length*.95)].toFixed(1)+' ms':'')
}
async function loadGeometry(profile){
  if(window.geometry[profile])return
  for(const i of [1,2]){
    const file='Offline/'+profile+'.'+i+'.js'
    await new Promise((ok,no)=>{
      const script=document.createElement('script')
      script.onload=()=>{script.remove();ok()}
      script.onerror=()=>{script.remove();no(Error('Missing '+file+'. Keep the Offline folder beside CharacterLab.html.'))}
      script.src=file;document.head.append(script)
    })
  }
}
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {createPortrait} from './portrait.js';
import {createHeadpieces} from './headpieces.js';
import {names,isBody,catalog,headIndex} from './wire.js';

const stage=document.querySelector('#stage'), loading=document.querySelector('#loading');
let renderer, camera, orbit, group, current, motion='Rest', view='Full body', wire=false;
const scene=new T.Scene(),platform=new T.Group(),models={},loadingModels={},clock=new T.Clock();
const bodyPairs=names.filter(k=>isBody(k)&&k!=='Stature').map(k=>
  k==='BodyMass'?[k,'BuildLean','BuildHeavy']:[k,k+'Small',k]);
const facialKeys=[...names.filter(k=>!isBody(k)),...catalog.expressions];
const requiredKeys=[...bodyPairs.flatMap(([,lo,hi])=>[lo,hi]),...facialKeys];
const faceSizes=['EyeScale','NoseScale','MouthScale','EarScale'];
const curve=v=>Math.abs(v)*(.25+.75*v*v);
export const stature=v=>1+curve(v)*(v<0?-.65:1);
const smaller=(v,amount)=>v<0?1-amount*curve(v):1;
export function shapeWeights(values,face){
  const weights={...values,...face};
  const faceGain=smaller(values.HeadSize,.70);
  for(const k of facialKeys)weights[k]=(weights[k]??0)*faceGain;
  // Write both sides on every edit so the opposite target never stays active.
  for(const [id,lo,hi] of bodyPairs){
    const gain=faceSizes.includes(id)?faceGain:
      id==='FingerLength'?smaller(values.HandSize,.72):
      id==='ToeLength'?smaller(values.FootSize,.72):1;
    const amount=curve(values[id])*gain;
    weights[lo]=values[id]<0?amount:0;
    weights[hi]=values[id]>0?amount:0
  }
  const original={...weights};
  for(const [source,target,strength] of catalog.interactions)
    weights[target]*=1-strength*original[source];
  return weights
}
const kStrength=name=>name==='DawnCloth'||name==='DawnHide'?.10:name==='DawnGold'?.53:.42;
const key=new T.DirectionalLight(0xffebd8,2.05);
let light=0, serial=0, dirty=true;
const ui=id=>document.getElementById(id);
let activeLod=0;
export function detail(refresh=true){
  if(!group||!orbit)return;
  const mode=ui('lod').value;
  let level=activeLod;
  if(mode==='auto'){
    const distance=camera.isOrthographicCamera?2.5/camera.zoom:
      camera.position.distanceTo(orbit.target)/(bodyHeight()*group.fit.scale);
    const edges=[3.65,5.6,8.4];
    while(level<3&&distance>edges[level])level++;
    while(level>0&&distance<edges[level-1]*.90)level--
  }else level=Number(mode);
  if(!refresh&&level===activeLod)return;
  activeLod=level;
  const tris=setLod(group,level)+group.pieces.triangles+group.styles.triangles;
  ui('level').textContent=level;
  ui('triangleCount').textContent=tris.toLocaleString()+' visible triangles';
  dirty=true
}
function setup(){
  renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(1.5,devicePixelRatio));
  renderer.outputColorSpace=T.SRGBColorSpace;
  stage.append(renderer.domElement);
  connectPicker(()=>({renderer,scene,camera,platform}));
  const studio=new RoomEnvironment(),probe=new T.PMREMGenerator(renderer);
  reflection=probe.fromScene(studio,.025,.1,60,{size:128}).texture;
  studio.dispose();probe.dispose();
  scene.add(new T.HemisphereLight(0xf7f9ff,0xd9c7bc,1.48));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  key.castShadow=true;key.shadow.mapSize.set(2048,2048);
  key.shadow.normalBias=.21;key.shadow.bias=-.00014;
  key.position.set(160,356,370); key.target.position.y=86;
  scene.add(key,key.target);
  const rim=new T.DirectionalLight(0xabdaff,2.1);
  rim.position.set(-2,2,-3);scene.add(rim);
  const fill=new T.DirectionalLight(0xe3eaff,.58);fill.position.set(-1.6,1,1);scene.add(fill);
  const disk=new T.Mesh(new T.CylinderGeometry(59,59,1.6,96),new T.MeshStandardMaterial({color:0x2f393e,roughness:.66}));
  disk.receiveShadow=true;
  disk.position.y=-1.7;platform.add(disk);scene.add(platform);
  for (let i of [54,58.6]){
    const ring=new T.Mesh(new T.RingGeometry(i-.23,i,128),new T.MeshBasicMaterial({color:i>56?0x829895:0x586569}));
    ring.rotation.x=-Math.PI/2;ring.position.y=-.86;platform.add(ring);
  }
  // Ground contact from a soft procedural disc, independent of camera rotation.
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d'),grad=ctx.createRadialGradient(64,64,0,64,64,64);
  grad.addColorStop(0,'rgba(0,0,0,.8)');grad.addColorStop(1,'transparent');ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
  let shade=new T.Mesh(new T.PlaneGeometry(96,74),new T.MeshBasicMaterial({transparent:true,map:new T.CanvasTexture(c),depthWrite:false}));
  shade.rotation.x=-Math.PI/2;shade.position.y=-.8;platform.add(shade);
  new ResizeObserver(()=>{if(camera)resize()}).observe(stage);
  renderer.setAnimationLoop(()=>{
    const raw=clock.getDelta(),dt=paused?0:Math.min(.05,raw)*speed;
    if(group){
      const moving=motion!=='Rest'&&!paused;
      if(activeClip&&ui('timeline')){
        const now=playbackTime(),dur=activeClip.duration
        ui('timeline').value=Math.round(1000*now/dur)
        ui('timeline').style.setProperty('--stop',(100*now/dur)+'%')
        ui('elapsed').textContent=now.toFixed(2)+' s'
      }
      if(turn){orbit.autoRotate=true;orbit.autoRotateSpeed=2;dirty=true}else orbit.autoRotate=false;
      if(moving || dirty){
        group.styles.pose.reset();group.reach.reset();
        group.mixer.update(dt);
        if(motion!=='Rest')group.reach.update(motion)
        group.styles.pose.update()
        if(view==='Hand'&&!lockView)follow()
      }
      const animated=!paused&&group.styles.tick(dt,motion,ui('cloth').checked);
      orbit.update();
      if(moving || dirty || animated){drawScene(renderer,scene,camera,platform,group,key);monitor(raw);dirty=false}
    }
  });
}
async function model(profile){
  await loadGeometry(profile);
  let packed
  if(Uint8Array.fromBase64)packed=Uint8Array.fromBase64(window.geometry[profile])
  else{
    const ascii=atob(window.geometry[profile]);packed=new Uint8Array(ascii.length);
    for(let i=0;i<ascii.length;i++)packed[i]=ascii.charCodeAt(i);
  }
  const bin=await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const g=await new GLTFLoader().parseAsync(bin,'');
  // Keep appearance ownership out of the mixer even if a later export bakes shape tracks.
  for(const clip of g.animations){
    clip.tracks=clip.tracks.filter(t=>!t.name.includes('.morphTargetInfluences'))
  }
  g.mixer=new T.AnimationMixer(g.scene);
  g.parts=[];
  g.scene.traverse(p=>{
    if(!p.isMesh)return;
    // GLTFLoader may reuse a geometry for identical primitives.
    if(g.parts.some(other=>other.geometry===p.geometry))p.geometry=p.geometry.clone();
    const mat=p.material;
    p.frustumCulled=false;
    p.castShadow=p.receiveShadow=!['Eyes','Lashes','Brows','Teeth','Tongue'].includes(mat.name);
    if(mat.name.startsWith('Sport'))mat.side=T.DoubleSide;
    if(mat.name.startsWith('Trail'))mat.userData.baseColor=mat.color.clone();
    if(/^(Dawn|Samurai|Obsidian|Mirror)/.test(mat.name)){
      const node=g.parser.associations.get(p);
      const meshName=g.parser.json.meshes[node.meshes].name;
      p.slot=meshName.replace(/^(Dawn|Samurai|Obsidian|Mirror)/,'');
      if(!catalog.equipment[p.slot]?.includes(meshName))throw Error('Unbound armor mesh '+meshName);
      p.equipment=meshName;
      mat.envMap=reflection;mat.envMapIntensity=mat.name.startsWith('Dawn')?kStrength(mat.name):
        /Gold/.test(mat.name)?.47:/Steel|Edge|Stud|Iron/.test(mat.name)?.62:.26;
      mat.side=T.DoubleSide;
    }
    if(['Lashes','Brows'].includes(mat.name)){
      mat.side=T.DoubleSide;mat.alphaTest=.035;mat.transparent=true;mat.depthWrite=false;mat.color.setRGB(.62,.47,.36)
    }
    if(mat.map)mat.map.anisotropy=4;
    g.parts.push(p)
  });
  const hero=g.parts.find(p=>p.material.name==='Skin');
  if(!requiredKeys.every(k=>hero?.morphTargetDictionary?.[k]!==undefined))throw Error('Incomplete body channels');
  // Sample the rest mesh once, including hidden skin under clothing. Keep camera
  // anchors independent of the garment, the animation and local shaping edits.
  const height=profileHeight(profile);
  g.chest=landmark(g,height*.735,-5);
  g.rear=landmark(g,height*.495,11);
  for(const p of g.parts)bindShapeBuffers(p);
  g.portrait=await createPortrait(g,profile);
  g.pieces=createHeadpieces(g,profile);
  await setupLod(g,profile);g.cape=createCape(g);g.styles=createStyles(g,profile);g.reach=walkClearance(g);
  models[profile]=g;
  delete window.geometry[profile];
  return g
}
const tanFov=Math.tan(T.MathUtils.degToRad(14.5));
const profileHeight=profile=>profile==='Male'?173:159;
const bodyHeight=()=>profileHeight(current);
function landmark(g,level,depth){
  let distance=Infinity,anchor,index;
  for(const p of g.parts){
    if(!p.material.name.startsWith('Skin'))continue;
    const xyz=p.geometry.attributes.position.array;
    for(let i=0;i<xyz.length;i+=3){
      const d=xyz[i]**2+(xyz[i+1]-level)**2+(xyz[i+2]-depth)**2;
      if(d<distance){distance=d;anchor=p;index=i+1}
    }
  }
  // The nearest vertex gives a reference for the rise relative to rest.
  const channels=Object.entries(anchor.morphTargetDictionary)
    .filter(([k])=>/^(ThighLength|ShinLength|TorsoLength)(Small)?$/.test(k))
    .map(([,i])=>[i,anchor.geometry.morphAttributes.position[i].array[index]]);
  return ()=>channels.reduce((y,[i,dy])=>y+dy*anchor.morphTargetInfluences[i],level)
}
// The GLB is exported in centimetres, with relative targets in a common rest pose.
// Framing follows the deformed meshes, including hair and boots. Never apply bounds
// computed from an animated frame, which would make the camera bob while walking.
function measure(scale,head){
  let sole=Infinity,footRadius=0,upper=-Infinity,lower=-Infinity,radius=0,eyesY=0,eyesZ=0;

  for(const p of group.parts){
    if(!p.visible)continue;
    p.applyShape?.();
    const xyz=p.geometry.attributes.position.array,base=p.restPosition??xyz;
    const eyes=p.material.name==='Eyes';
    for(let i=0;i<base.length;i+=3){
      const x=xyz[i],y=xyz[i+1],z=xyz[i+2],r=Math.sqrt(x*x+z*z);
      if(base[i+1]<8){sole=Math.min(sole,y);footRadius=Math.max(footRadius,r)}
      if(eyes){eyesY+=y*3/base.length;eyesZ+=z*3/base.length}
      upper=Math.max(upper,r+y/tanFov);
      lower=Math.max(lower,r-y/tanFov);
      radius=Math.max(radius,r)
    }
  }
  const extra=group.pieces.positions;
  for(let i=0;i<extra.length;i+=3){
    const r=Math.hypot(extra[i],extra[i+2]);
    upper=Math.max(upper,r+extra[i+1]/tanFov);
    radius=Math.max(radius,r)
  }
  const bounds=group.styles.box;
  if(!bounds.isEmpty()){
    const {min,max}=bounds;
    const r=Math.hypot(Math.max(-min.x,max.x),Math.max(-min.z,max.z));
    radius=Math.max(radius,r);
    upper=Math.max(upper,r+max.y/tanFov);
    lower=Math.max(lower,r-min.y/tanFov)
  }
  const floor=-.86-sole*scale;
  group.scene.position.y=floor;
  // Leave the stand unchanged for normal builds, extend it if the toes overhang.
  platform.scale.x=platform.scale.z=Math.max(1,footRadius*scale/54);
  const headScale=1+curve(head)*(head<0?-.7:2.3);
  const targetY=Math.max(.55*bodyHeight()*Math.min(1,scale/.9),(upper-lower)*.5*scale*tanFov+floor);
  const span=Math.max(upper*scale+(floor-targetY)/tanFov,lower*scale+(targetY-floor)/tanFov);
  group.fit={targetY,span,radius:radius*scale,scale,headScale,
    chest:new T.Vector3(0,group.chest()*scale+floor,9*scale),
    rear:new T.Vector3(0,group.rear()*scale+floor,-1*scale),
    face:new T.Vector3(0,(eyesY-((group.hasHead?1.7:4)+group.styles.drop)*headScale)*scale+floor,eyesZ*.40*scale)}
}
function framing(){
  const fit=group.fit,w=stage.clientWidth,h=stage.clientHeight;
  const clearance=1/Math.max(.45,1-136/h);
  const aspect=w/h*clearance;
  const width=fit.radius*Math.sqrt(1+1/(tanFov*aspect)**2);
  const sceneDistance=Math.max(bodyHeight()*2.36,fit.span*1.045,width*1.07);
  const fullTarget=new T.Vector3(0,fit.targetY,0);
  if(view==='Hand'){
    const pt=group.styles.contact(),offset=group.scene.position.y
    return {target:pt.multiplyScalar(fit.scale).add(new T.Vector3(0,offset,0)),paired:group.styles.pose.active,distance:(group.styles.pose.active?93:66)*fit.scale*Math.max(.7,1/aspect)}
  }
  if(view==='Face')return {target:fit.face,distance:(group.hasHead?83:98)*group.styles.cameraScale*group.pieces.cameraScale*fit.scale*Math.max(.64,fit.headScale*.88)*Math.max(1,.75/aspect)};
  if(view==='Chest')return {target:fit.chest,distance:bodyHeight()*.63*fit.scale*Math.max(1,1.04/aspect)};
  if(view==='Rear view')return {target:fit.rear,distance:bodyHeight()*.66*fit.scale*Math.max(1,1.04/aspect)};
  if(view==='Isometric')return {target:fullTarget,distance:Math.max(113,sceneDistance*tanFov*1.18)};
  return {target:fullTarget,distance:sceneDistance}
}
let lastFrame;
function follow(){
  const next=framing();
  // Retain the user's orbit, zoom and pan while making room for an enlarged silhouette.
  if(lastFrame&&!lockView){
    const ratio=camera.isOrthographicCamera?1:next.distance/lastFrame.distance;
    for(const point of [orbit.target,camera.position]){
      point.sub(lastFrame.target).multiplyScalar(ratio).add(next.target)
    }
  }
  lastFrame=next
}
function resize(){
  const w=stage.clientWidth,h=stage.clientHeight;
  if(!w||!h)return;
  renderer.setSize(w,h,false);
  if(orbit)follow();
  const clearance=1/Math.max(.45,1-136/h);
  if(camera.isOrthographicCamera){
    camera.top=lastFrame.distance*clearance;camera.bottom=-camera.top;
    camera.right=camera.top*w/h;camera.left=-camera.right
  }else{
    camera.aspect=w/h;
    camera.fov=2*T.MathUtils.radToDeg(Math.atan(tanFov*clearance))
  }
  camera.updateProjectionMatrix();dirty=true
}
export function frame(id){
  view=id;
  if(!group)return;
  const iso=view==='Isometric',face=view==='Face',rear=view==='Rear view',closeup=rear||view==='Chest';
  orbit?.dispose();
  orbit=null;lastFrame=framing();
  camera=iso ? new T.OrthographicCamera(-130,130,120,-120,1,8000):new T.PerspectiveCamera(29,1,1,8000);
  resize();
  orbit=new OrbitControls(camera,renderer.domElement);
  orbit.addEventListener('change',()=>{dirty=true;detail(false)});
  orbit.screenSpacePanning=true;orbit.minDistance=6;orbit.maxDistance=5200;orbit.minZoom=.35;orbit.maxZoom=6;
  orbit.maxPolarAngle=Math.PI*.68;orbit.enableDamping=true;orbit.dampingFactor=.18;
  orbit.target.copy(lastFrame.target);
  camera.position.copy(orbit.target).add(iso ? new T.Vector3(1200,1200,1200) :
    new T.Vector3(face||closeup ? 0 : .12,closeup ? 0 : face ? .01 : .035,rear ? -1 : 1).normalize().multiplyScalar(lastFrame.distance));
  // Look across the hand from the outside. The front view can obscure the fingers.
  if(view==='Hand')camera.position.copy(orbit.target).addScaledVector((lastFrame.paired?new T.Vector3(-.65,.13,1):new T.Vector3(-1,.1,-.12)).normalize(),lastFrame.distance)
  orbit.update()
}
export function play(id){
  motion=id;dirty=true;
  if(!group)return;
  group.styles.pose.reset();group.reach.reset();group.cape.reset();group.mixer.stopAllAction();
  group.styles.tick(0,"Rest",false);
  const clip=group.animations.find(a=>a.name.endsWith('_'+id));
  activeClip=clip;
  if(ui('transport'))ui('transport').hidden=!clip;
  if(clip)group.mixer.clipAction(clip).reset().play()
}
export function lighting(){
  light=(light+1)%3;dirty=true;
  key.color.set([0xffebd8,0xffaf79,0xb6daff][light]);
  key.position.x=[160,-250,300][light];key.intensity=[2.05,2.45,2.35][light];
  return ['Studio','Warm','Cool'][light]
}
export function toggleWire(){
  wire=!wire;dirty=true;
  if(group){group.parts.forEach(p=>p.material.wireframe=wire);group.pieces.setWire(wire);group.styles.setWire(wire)}
  return wire
}
let loadedFit='';
export async function show(s,face){
  const token=++serial;
  if(!renderer)setup();
  if(!models[s.profile]){
    loading.hidden=false;
    loadingModels[s.profile]??=model(s.profile);
    const requestedProfile=s.profile
    try{await loadingModels[requestedProfile]}catch(e){
      delete loadingModels[requestedProfile]
      if(e.message.startsWith('Missing Offline/'))delete window.geometry[requestedProfile]
      throw e
    }
    if(token!==serial)return
  }
  loading.hidden=true;
  const {render,v,name,seed,finish,style,...geometryState}=s;
  const {SkinTone,...shape}=v;
  const fitKey=JSON.stringify([geometryState,shape,face,ui('guard').checked,ui('paired').checked,ui('collisions').checked,ui('fullMesh').checked,render?.tweaks?.Studio??null,showRosette]);
  shade(render,()=>{dirty=true});
  if(fitKey===loadedFit){
    if(loadedColor!==SkinTone){
      const tone=group.portrait(headIndex.get(s.head),SkinTone,fittedScale,fittedStudio,fittedRoots);
      for(const m of group.parts)if(m.material.name.startsWith('Skin')){
        if(tone)m.material.color.copy(tone).multiplyScalar(1-.8*SkinTone)
        else m.material.color.setRGB(1-.78*SkinTone,1-.86*SkinTone,1-.89*SkinTone)
      }
      loadedColor=SkinTone
    }
    if(loadedFinish!==finish){
      for(const p of group.parts)if(p.equipment){
        const mat=p.material,[rgb,rough,metal]=catalog.collectionPalette[mat.name]??catalog.finishes[finish||'Dawn'][mat.name]
        mat.color.setRGB(...rgb);mat.roughness=rough;mat.metalness=metal
        if(mat.name==='DawnStone')mat.emissive.setRGB(...rgb)
      }
      loadedFinish=finish
    }
    dirty=true;return
  }
  const switched=current!==s.profile;
  if(switched){
    if(group){group.styles.release();group.reach.reset();group.cape.reset();group.mixer.stopAllAction();scene.remove(group.scene)}
    current=s.profile;group=models[current];scene.add(group.scene);
  }
  group.styles.release();
  group.cape.reset();
  loadedColor=SkinTone;loadedFinish=finish
  const factor=stature(s.v.Stature);
  group.scene.scale.setScalar(factor);
  loading.hidden=true;
  const weights=shapeWeights(s.v,face);
  const head=headIndex.get(s.head);
  const studio=s.render?.tweaks?.Studio??{};
  const plate=key=>s.extra[key]?.startsWith('ARM-');
  const top=studio.TuckTop&&(s.armor.Chest||plate('Layer3'));
  const legs=studio.TuckLegs&&(s.armor.Legs||(plate('Layer7')&&plate('Layer8')));
  const feet=studio.TuckShoes&&(s.armor.Feet||plate('Layer9'));
  const roots=s.hair&&s.cut&&!covered(s)?catalog.styles.dyes[s.dye||'Chestnut']:null;
  fittedStudio=studio;fittedRoots=roots;
  const baseTone=group.portrait(head,s.v.SkinTone,fittedScale=1+2.3*weights.HeadSize-.7*weights.HeadSizeSmall,studio,roots);
  for(const p of group.parts){
    const mat=p.material,k=mat.name;
    if(p.equipment){
      p.visible=s.armor[p.slot]===p.equipment;
      const [rgb,rough,metal]=catalog.collectionPalette[k]??catalog.finishes[s.finish||'Dawn'][k];
      mat.color.setRGB(...rgb);mat.roughness=rough;mat.metalness=metal;
      if(k==='DawnStone'){mat.emissive.setRGB(...rgb);mat.emissiveIntensity=.28}
    }else p.visible=k.startsWith('Day')?s.outfit==='OutfitA':k.startsWith('Trail')?s.outfit==='OutfitB':
      k.startsWith('Sport')?s.outfit==='OutfitSport':k.startsWith('Hair')?s.hair&&!s.cut&&!covered(s):
      k.startsWith('Base')?!s.outfit:k!=='SkinCovered'||s.outfit==='OutfitSport';
    if((top&&['DayShirt','SportTank','TrailLeather','TrailBrass'].includes(k))||
       (legs&&['DayTrousers','SportShorts'].includes(k))||
       (feet&&['DayShoes','TrailBoots'].includes(k))||
       (top&&legs&&['DayTrim','TrailTwill','SportBand','SportPiping'].includes(k)))p.visible=false;
    if(head&&k==='Brows')p.visible=false;
    if(k==='Lashes'){
      mat.opacity=head?.51:1;
      if(head&&['DRG','BST','SCI','UND','CLK'].includes(head.code.split('-')[0]))p.visible=false
    }
    if(k==='Teeth')mat.color.setScalar(head?.29:1);
    if(k.startsWith('Trail')){
      const tint=catalog.dyes[s.armor.Chest?.slice(0,-5)]?.[k];
      if(tint)mat.color.setRGB(...tint);else mat.color.copy(mat.userData.baseColor);
    }
    mat.wireframe=wire;
    if(k.startsWith('Skin')){
        mat.roughness=(studio.Roughness??54)*.01;
        mat.metalness=studio.Finish===3?.82:0;
        if(mat.emissive)mat.emissive.setRGB(.035,.012,.007).multiplyScalar((studio.Scatter??18)*.01);
      const t=s.v.SkinTone;
      if(baseTone)mat.color.copy(baseTone).multiplyScalar(1-.8*t);
      else mat.color.setRGB(1-.78*t,1-.86*t,1-.89*t)
    }
    if(p.morphTargetDictionary){
      for(const [id,idx] of Object.entries(p.morphTargetDictionary))p.morphTargetInfluences[idx]=weights[id]??0;
    }
  }
  let guard=1;
  if(ui('guard').checked){
    for(const p of group.parts)if(p.visible||p.material.name==='SkinCovered')p.applyShape?.();
    guard=guardScale(group);
    if(guard<1)for(const p of group.parts){
      if(p.identityOffset)p.identityScale*=guard;
      const influences=p.morphTargetInfluences;
      if(influences)for(let i=0;i<influences.length;i++)influences[i]*=guard
    }
  }
  group.reach.fit(weights,guard,!!(s.extra.Layer3||s.extra.Layer7||s.armor.Chest));
  ui('guardBadge').hidden=guard===1;
  ui('guardBadge').textContent='Fit adjusted · '+Math.floor(guard*100)+'%';
  for(const p of group.parts)if(p.visible||p.material.name==='SkinCovered')p.applyShape?.();
  group.pieces.update(head,wire,covered(s),s.extra.Horns);
  group.styles.fit(s,wire,{paired:ui('paired').checked,collisions:ui('collisions').checked,fullMesh:ui('fullMesh').checked});
  group.styles.pose.update();
  ui('gearPose')?.refresh();
  ui('fullMesh').disabled=!ui('collisions').checked;
  ui('meshStatus').textContent=ui('collisions').checked&&ui('fullMesh').checked?group.styles.stats.triangles.toLocaleString()+' triangles checked':'';
  ui('fitStatus').textContent=ui('collisions').checked?group.styles.adjusted.toLocaleString()+' vertices adjusted':'Layer fitting off';
  ui('poseStatus').textContent=!s.extra.Prop?'Select a hand item in Gear':!ui('paired').checked?'Single hand':
    group.styles.pose.active?'Both hands · baked into clips':'Single hand · short contact area';
  register(group,current,studio);
  group.hasHead=!!head;
  measure(factor,s.v.HeadSize);dirty=true;
  const half=group.fit.span*tanFov*1.06+group.fit.radius*.28;
  key.target.position.y=group.fit.targetY;key.position.y=key.target.position.y+270;
  Object.assign(key.shadow.camera,{left:-half,right:half,top:half,bottom:-half,near:.5,far:1250});
  key.shadow.camera.updateProjectionMatrix();
  if(switched){frame(view);play(motion)}
  else if(view==='Hand'&&!lockView&&lastFrame?.paired!==group.styles.pose.active)frame(view);
  else if(view==='Isometric')resize();
  else follow();
  detail();loadedFit=fitKey;
}

export function angle(mode){
  if(!group)return;
  if(view==='Isometric')frame('Full body');
  const r=camera.position.distanceTo(orbit.target),theta={Front:0,ThreeFront:.52,ThreeRear:Math.PI-.52,Side:Math.PI*.5,Back:Math.PI}[mode];
  camera.position.copy(orbit.target).add(new T.Vector3(r*Math.sin(theta),0,r*Math.cos(theta)));
  orbit.update()
}
export function snapshot(name){
  if(!group)return;
  drawScene(renderer,scene,camera,platform,group,key,true);
  const c=document.createElement('canvas'),ctx=c.getContext('2d'),source=renderer.domElement;
  c.width=source.width;c.height=source.height;
  const g=ctx.createRadialGradient(c.width/2,c.height*.4,0,c.width/2,c.height*.4,c.height*.73);
  g.addColorStop(0,'#535f67');g.addColorStop(1,'#1c262d');
  ctx.fillStyle=g;ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(source,0,0);
  c.toBlob(blob=>{
    const link=document.createElement('a');link.download='Portrait_'+name+'.png';
    link.href=URL.createObjectURL(blob);link.click();setTimeout(()=>URL.revokeObjectURL(link.href),4000)
  })
}
function comparisonImages(){
  const out=document.createElement('canvas')
  out.width=400;out.height=178
  const ctx=out.getContext('2d'),source=renderer.domElement
  const ratio=Math.min(199/source.width,178/source.height)
  const w=source.width*ratio,h=source.height*ratio
  ctx.fillStyle='#36434b';ctx.fillRect(0,0,400,178)
  function capture(i){
    drawScene(renderer,scene,camera,platform,group,key,true)
    ctx.drawImage(source,i*201+(199-w)/2,(178-h)/2,w,h)
  }
  try{
    // The current framebuffer already contains the styled look.
    ctx.drawImage(source,(199-w)/2,(178-h)/2,w,h)
    previewHold('original');capture(1)
  }
  finally{previewHold('');dirty=true}
  return out
}
// Capture a fixed frame synchronously. Pose, camera, LOD and shader selection
// are restored before the next animation tick. No edit or history is created.
export function proofSheet(name,render,styles=false){
  if(!group||!orbit)return
  const saved=cameraPose(),level=ui('lod').value
  const cards=styles?window.renderData.styles.map(r=>[r.id,r.label]):
    [['Front','Front'],['Side','Side'],['Back','Back']]
  const cols=styles?4:3,w=styles?450:720,h=styles?540:940
  const canvas=document.createElement('canvas')
  canvas.width=cols*w;canvas.height=Math.ceil(cards.length/cols)*h
  const ctx=canvas.getContext('2d'),src=renderer.domElement
  const ratio=Math.min((w-8)/src.width,(h-53)/src.height)
  const width=ratio*src.width,height=ratio*src.height
  ctx.fillStyle='#10171c';ctx.fillRect(0,0,canvas.width,canvas.height)
  try{
    ui('lod').value='0';detail()
    if(!styles&&view==='Isometric')frame('Full body')
    cards.forEach(([id,label],i)=>{
      if(styles)shade({...render,style:id})
      else angle(id)
      drawScene(renderer,scene,camera,platform,group,key,true)
      const x=w*(i%cols),y=h*Math.floor(i/cols)
      ctx.fillStyle='#35424a';ctx.fillRect(x+3,y+3,w-6,h-49)
      ctx.drawImage(src,x+(w-width)/2,y+(h-46-height)/2,width,height)
      ctx.fillStyle='#e2f5ee';ctx.font='500 18px Segoe UI, sans-serif'
      ctx.fillText(label+'   /   '+motion+'   '+playbackTime().toFixed(2)+'s',x+14,y+h-17)
    })
  }finally{
    ui('lod').value=level;shade(render);recall(saved);detail();dirty=true
  }
  canvas.toBlob(file=>{
    if(!file)return
    const a=document.createElement('a')
    a.download=(styles?'Styles_':'Views_')+name+'.png'
    a.href=URL.createObjectURL(file);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
  })
}
export const exportScene=()=>({group,scene,camera,renderer,motion,play,comparisonImages});
