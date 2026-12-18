import * as T from 'three';
import {bindRegions,byNo,index} from './colorRegions.js';
import {attachShading} from './ink.js';

const data=window.renderData,watched=new Set();
const palette=new Uint8Array(128*4*Math.ceil((index.size+1)/128));
const table=new T.DataTexture(palette,128,palette.length/512);
const u={labRules:{value:table},labLight:{value:new T.Vector4()},labParam:{value:new T.Vector4()},
  labInk:{value:new T.Vector4()},labFamily:{value:new Float32Array(8)},labPick:{value:0},
  labHover:{value:0},labKey:{value:new T.Vector3()}};
let current,requested,opts,mode=0,redraw=()=>{},hold='',hover='',pick='',onPick,onHover;
export const activeRegions=()=>[...watched].sort((a,b)=>a.label.localeCompare(b.label));
export const defaults=id=>data.styles.find(t=>t.id===id).defaults;
import {fitFinish} from './surface.js';
export function register(g,profile,studio={}){
  watched.clear();
  g.scene.traverseVisible(m=>{
    if(!m.isMesh||m.userData.previewOnly)return;
      for(const r of bindRegions(m,profile)){
        watched.add(r);
        if(r.id.startsWith('Outfits.')&&r.level!=='Piece')fitFinish(m,r.family,studio)
      }
    attachShading(m.material,u)
  })
}
export function shade(r,draw=redraw){
  if(!r)return;
  redraw=draw;requested=r;
  const id=hold==='original'?'Realistic':r.style;
  current=id;mode=data.styles.findIndex(d=>d.id===id);
  const v=opts={...defaults(id),...r.tweaks[id]};
  u.labLight.value.set(mode,(v.Strength??100)/100,(v.Shadow??50)/100,(v.Saturation??100)/100);
  u.labParam.value.set((v.Brush??0)/100,(v.Pattern??0)/100,(v.Coverage??50)/100,(v.Edge??v.Tint??0)/100);
  data.families.forEach((k,i)=>u.labFamily.value[i]=(v[k]??100)/100);
  palette.fill(0);
  if(id==='NoirInk'&&hold!=='mono')for(const [target,rule] of Object.entries(r.colors)){
    if(!rule.enabled)continue;
    const n=index.get(target).no*4,hex=parseInt(rule.hex,16);
    palette.set([hex>>16,(hex>>8)&255,hex&255,{Original:80,Custom:160,Monochrome:255}[rule.mode]],n)
  }
  table.needsUpdate=true;redraw()
}
export function previewHold(which){hold=which;shade(requested)}
export function highlight(target=''){
  hover=target;u.labHover.value=index.get(hover)?.no||0;redraw()
}
export function pickMode(level='',select,over){
  pick=level;onPick=select;onHover=over;
  document.getElementById('stage').classList.toggle('picking',!!level);
  highlight()
}
const screen=new T.Scene(),screenCamera=new T.OrthographicCamera(-1,1,1,-1,0,2);
const uniforms={frame:{value:null},radius:{value:new T.Vector2()},tint:{value:new T.Vector3()},line:{value:0}};
screen.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  depthTest:false,depthWrite:false,transparent:true,uniforms,
  vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`
  varying vec2 v;
  uniform sampler2D frame;
  uniform vec2 radius;
  uniform vec3 tint;
  uniform float line;
  void main(){
    vec4 pixel=texture2D(frame,v);
    float outline=0.;
    if(line>0.&&pixel.a<1.){
      for(int i=0;i<8;i++){
        float a=.785398*float(i);
        outline=max(outline,smoothstep(.89,1.,texture2D(frame,v+radius*vec2(cos(a),sin(a))).a));
      }
    }
    outline*=line*(1.-pixel.a);
    float alpha=outline+pixel.a;
    if(alpha<.001)discard;
    gl_FragColor=vec4((pixel.rgb+tint*outline)/alpha,alpha);
    #include <colorspace_fragment>
  }`
})));
const screenSize=new T.Vector2();
let layer,ids,fail=false;
const target=()=>new T.WebGLRenderTarget(1,1,{minFilter:T.NearestFilter,magFilter:T.NearestFilter});
function captureID(ctx,x,y){
  const {renderer,scene,camera,platform}=ctx(),c=renderer.domElement,box=c.getBoundingClientRect();
  if(!pick)return;
  const px=Math.floor((x-box.left)/box.width*c.width),py=Math.floor((y-box.top)/box.height*c.height);
  if(px<0||px>=c.width||py<0||py>=c.height)return;
  ids??=target();
  const saved=camera.projectionMatrix.clone(),old=renderer.shadowMap.autoUpdate;
  // Project the requested pixel onto a 1x1 buffer. This also preserves the
  // asymmetric orthographic frame when the viewport has been panned.
  const crop=new T.Matrix4().set(c.width,0,0,c.width-2*px-1,0,c.height,0,2*py+1-c.height,0,0,1,0,0,0,0,1);
  camera.projectionMatrix.premultiply(crop);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  const rgba=new Uint8Array(4);
  try{
    u.labPick.value={Detail:1,Material:2,Piece:3}[pick];
    renderer.shadowMap.autoUpdate=false;platform.visible=false;
    renderer.setRenderTarget(ids);renderer.render(scene,camera);
    renderer.readRenderTargetPixels(ids,0,0,1,1,rgba)
  }finally{
    renderer.setRenderTarget(null);platform.visible=true;u.labPick.value=0;
    renderer.shadowMap.autoUpdate=old;
    camera.projectionMatrix.copy(saved);camera.projectionMatrixInverse.copy(saved).invert()
  }
  return byNo(rgba[0]+256*rgba[1])
}
export function connectPicker(ctx){
  const c=ctx().renderer.domElement;
  let down=null,job=0;
  c.addEventListener('pointerdown',e=>{if(pick&&e.button===0)down=[e.clientX,e.clientY]});
  const cancel=()=>{down=null;cancelAnimationFrame(job);highlight();onHover?.()};
  c.addEventListener('pointerleave',cancel);c.addEventListener('pointercancel',cancel);
  c.addEventListener('pointermove',e=>{
    if(!pick||e.buttons)return;
    cancelAnimationFrame(job);
    job=requestAnimationFrame(()=>{
      const r=captureID(ctx,e.clientX,e.clientY);
      highlight(r?.id);onHover?.(r)
    })
  });
  c.addEventListener('pointerup',e=>{
    if(down&&pick&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<4){
      const r=captureID(ctx,e.clientX,e.clientY);
      if(r)onPick?.(r.id)
    }
    down=null
  })
}
export function drawScene(renderer,scene,camera,platform,g,key,clean=false){
  const before=u.labHover.value;
  if(clean||hold)u.labHover.value=0;
  const shadows=renderer.shadowMap.autoUpdate,auto=renderer.autoClear;
  try{
    const size=renderer.getDrawingBufferSize(screenSize),tall=size.y/1080;
    u.labInk.value.set(tall,key.color.r,key.color.g,key.color.b);
    u.labKey.value.subVectors(key.position,key.target.position);
    const strength=(opts?.Strength??100)/100;
    if(!mode||!strength||(!opts.Outline&&current!=='RetroPS1')||fail){
      renderer.render(scene,camera);return
    }
    const scale=current==='RetroPS1'?Math.min(1,270/size.y):1;
    if(!layer){layer=target();layer.texture.colorSpace=T.SRGBColorSpace}
    const samples=scale<1?0:Math.min(renderer.capabilities.maxSamples,4);
    if(samples!==layer.samples){layer.dispose();layer.samples=samples}
    layer.setSize(Math.round(size.x*scale),Math.round(size.y*scale));
    platform.visible=false;renderer.setRenderTarget(layer);renderer.render(scene,camera);
    renderer.setRenderTarget(null);platform.visible=true;g.scene.visible=false;
    renderer.shadowMap.autoUpdate=false;renderer.render(scene,camera);
    renderer.autoClear=false;g.scene.visible=true;
    uniforms.frame.value=layer.texture;
    const radius=Math.min(7,opts.Outline*.25*tall);
    uniforms.line.value=Math.min(1,radius)*strength;
    uniforms.radius.value.set(Math.max(1,radius)/size.x,Math.max(1,radius)/size.y);
    uniforms.tint.value.set(...(current==='Anime'?[.032,.012,.031]:current==='Watercolor'?[.23,.16,.105]:[0,0,0]));
    renderer.render(screen,screenCamera)
  }catch(e){
    if(fail||!mode)throw e;
    fail=true;renderer.setRenderTarget(null);platform.visible=g.scene.visible=true;renderer.autoClear=true;
    document.getElementById('status').textContent='Using direct shading without outlines';
    console.warn(e);renderer.render(scene,camera)
  }finally{
    u.labHover.value=before;renderer.autoClear=auto;renderer.shadowMap.autoUpdate=shadows
  }
}
