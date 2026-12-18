// Coordinates refer to pixel centres on the original, unmodified WebP sheets.
// Store them on the rig's rest vertices, never in camera space. Morphs, skinning
// and LOD switches then carry the fitted surface with them.
import * as T from 'three';
import {studioHeader,studioFragment,studioUniforms,updateStudio} from './surface.js';

let ready;
function textures(){
  const loader=new T.TextureLoader();
  return ready??=Promise.all(window.headSheets.map(async url=>{
    if(!url)return null;
    const tex=await loader.loadAsync(url);
    tex.colorSpace=T.SRGBColorSpace;
    tex.anisotropy=4;
    return tex
  }))
}
const reference={
  Female:{eye:148.56,gap:5.81,crown:158.98,mouth:142.40,chin:137.97,side:6.8,depth:0},
  Male:{eye:162.12,gap:6.18,crown:173.04,mouth:154.86,chin:150.39,side:7.22,depth:1.54}
};
const sat=t=>Math.min(1,Math.max(t,0));
const soft=(a,b,v)=>{const t=sat((v-a)/(b-a));return t*t*(3-2*t)};
const lerp=(a,b,t)=>a+(b-a)*t;

function surface(p,atlas,gain,skin,studio){
  const g=p.geometry;
  const attr=new T.BufferAttribute(new Float32Array(p.restPosition.length),3).setUsage(T.DynamicDrawUsage);
  g.setAttribute('portraitUV',attr);
  const mat=p.material;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.sourceSheet=atlas;shader.uniforms.skinRgb=skin;
    shader.uniforms.skinMultiplier=gain;
    Object.assign(shader.uniforms,studio);
    shader.vertexShader='attribute vec3 portraitUV; varying vec3 vPortrait; varying vec3 vHead;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPortrait=portraitUV;vHead=position;');
    shader.fragmentShader=studioHeader+'\nuniform vec3 skinRgb; uniform sampler2D sourceSheet; uniform float skinMultiplier; varying vec3 vPortrait; varying vec3 vHead;\n'+
      shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        // Reduce the inherited hair shadow and stubble on the shaved scalp.
        float cap=smoothstep(CROWN-6.0,CROWN-0.45,vHead.y);
        float rear=(1.0-smoothstep(2.2,11.0,vHead.z))*smoothstep(CROWN-16.,CROWN-8.,vHead.y);
        cap=max(cap,rear*.88);
        if(skinRgb.x>=0.0) diffuseColor.rgb=mix(diffuseColor.rgb,skinRgb*skinMultiplier,cap*0.95);
        vec3 front=texture2D(sourceSheet,vPortrait.xy).rgb;
        if(vPortrait.z>0.1){
          vec2 d=vec2(1.0/2048.0,1.0/1152.0),uv=vPortrait.xy;
          vec3 a=texture2D(sourceSheet,uv+vec2(d.x,0)).rgb+texture2D(sourceSheet,uv-vec2(d.x,0)).rgb
                +texture2D(sourceSheet,uv+vec2(0,d.y)).rgb+texture2D(sourceSheet,uv-vec2(0,d.y)).rgb;
          front=clamp(front+0.26*(front-a*0.25),front*.70,front*1.32);
        }
        // Neutralise baked studio light near the projected portrait's edge.
        // Keep high-frequency facial detail and the centre of the face intact.
        vec3 base=diffuseColor.rgb;
        vec3 target=max(skinRgb,vec3(0.0))*skinMultiplier;
        float border=smoothstep(.0,.53,vPortrait.z)*(1.-smoothstep(.55,.91,vPortrait.z));
        vec3 matched=mix(base,target,border*.47);
        vec3 photo=front*skinMultiplier;
        vec3 ratio=clamp((base+vec3(.035))/(target+vec3(.035)),vec3(.64),vec3(1.48));
        photo*=mix(vec3(1.),ratio,min(.7,border));
        diffuseColor.rgb=mix(base,mix(matched,photo,smoothstep(.03,.98,vPortrait.z)),faceMix.x);
        ${studioFragment}
      `.replaceAll('CROWN',skin.crown.toFixed(3)))
  };
  mat.customProgramCacheKey=()=> 'fitted-portrait-1';
  return attr
}

function uvMap(rest,attr,h,ref){
  const buf=attr.array;
  buf.fill(0);attr.needsUpdate=true;
  if(!h)return;
  const f=h.fit;
  const species=h.code.split('-')[0],beast=species==='BST'&&[0,1,2,3,5,6,7].includes(h.col);
  const nonhuman=beast||['AQU','UND','DRG','SCI','ELD','CLK','GOB'].includes(species);
  for(let i=0;i<rest.length;i+=3){
    const x=rest[i],y=rest[i+1],z=rest[i+2]-ref.depth;
    if(y<ref.chin-1||z<5)continue;
    const lower=(ref.eye-y)/(ref.eye-ref.mouth);
    const brow=(y-ref.eye)/(ref.crown-ref.eye);
    const chin=(ref.mouth-y)/(ref.mouth-ref.chin);
    const sy=lower<0?lerp(f.y,f.top,brow):lower<1?lerp(f.y,f.mouth,lower):lerp(f.mouth,f.bottom,chin);
    const distance=Math.abs(x)/ref.side;
    const center=lerp(f.x,f.mouthx,soft(.05,.9,lower));
    // Register pupils and lip seam precisely. Blend toward the silhouette as
    // the surface turns away to avoid sampling ears or the sheet background.
    const weight=soft(.43,.97,distance)*.64+soft(.22,.88,Math.abs(lower))*.36;
    const pxPerCm=lerp(f.dist/ref.gap,.475*f.width/ref.side,weight);
    const sx=center+x*pxPerCm;
    const edge=(1-soft(.60,.96,distance))*(1-soft(.52,.97,brow))*(1-soft(.55,1,chin));
    // Ivory geometry replaces the fainter printed tusks near the lip corners.
    const tusk=species==='ORC'&&![2,4].includes(h.col)
      ?soft(.19,.37,distance)*(1-soft(.62,.81,distance))*soft(.56,.88,lower)*(1-soft(1.12,1.44,lower)):0;
    const mask=edge*soft(6.35,11.1,z)*(1-tusk*.94);
    if(!mask)continue;
    buf[i]=(sx+.5)/2048;buf[i+1]=1-(sy+.5)/1152;
    buf[i+2]=mask*(nonhuman?.986:.94)
  }
}

// Anatomical changes supplementary to the 24 editable targets. Smooth fields
// act on the same rest-space coordinates across teeth, lids and facial skin.
function form(h,ref){
  if(!h)return null;
  const k=h.code.split('-')[0],c=h.col;
  const animal=k==='BST'&&[0,1,2,3,5,6,7].includes(c);
  const longEar=({ELF:2.7,GOB:3.8,GNM:1.75,SYL:2,ORC:1.1,TIE:1.05,VAM:.55})[k]??0;
  const muzzle=animal?([1,6].includes(c)?3.05:1.85):k==='DRG'?2.75:k==='ORC'?.94:0;
  const width=({ORC:.17,GIA:.19,DWR:.13,GNM:.1,UND:-.05,ELF:-.068,DRG:.065})[k]??0;
  const jaw=({ORC:.23,GIA:.19,DWR:.14,UND:-.08,ELF:-.07,GNM:-.13,DRG:-.09})[k]??0;
  const alien=k==='SCI'&&[0,5,8].includes(c);
  const shape=h.fit,aspect=shape.width/(shape.bottom-shape.top);
  const ratio=T.MathUtils.clamp((aspect-.7)*.72,-.07,.085);
  const chin=T.MathUtils.clamp(((shape.bottom-shape.mouth)/(shape.bottom-shape.top)-.18)*1.5,-.055,.05);
  return rest=>{
    const off=new Float32Array(rest.length);
    for(let i=0;i<rest.length;i+=3){
      const x=rest[i],y=rest[i+1]-ref.eye,z=rest[i+2]-ref.depth;
      if(y< -15)continue;
      const nx=Math.abs(x)/ref.side,base=soft(-15,-7,y);
      const lower=soft(0,-7,y),front=soft(3,10,z);
      const side=soft(.99,1.19,nx)*soft(8.3,5.3,z)*soft(-1.2,2.3,z);
      const point=longEar*side*soft(-4.5,0,y)*soft(1.55,.05,y);
      const broad=ratio+width+(alien?.17*soft(-2,4,y):0);
      off[i]=base*(x*(broad+lower*front*(jaw-(alien?.21:0)))+Math.sign(x)*point);
      off[i+1]=base*(point*.84+y*lower*front*chin+(alien?.12*Math.max(y,0):0));
      off[i+2]=base*(muzzle*soft(.2,-4.8,y)*soft(5,13,z)*(1-soft(.4,.92,nx))
                       -point*.22+z*ratio*.32)
    }
    return off
  }
}

export async function createPortrait(g,profile){
  const sheets=await textures(),ref=reference[profile],atlas={value:sheets[1]},gain={value:1};
  const parts=g.parts.filter(p=>p.restPosition&&/^(Skin$|Eyes|Brows|Lashes|Hair|Teeth|Tongue)/.test(p.material.name));
  const skin={value:new T.Color(-1,-1,-1),crown:ref.crown};
  const eyes=eyeMaterial(parts.find(p=>p.material.name==='Eyes'),ref);
  const studio=studioUniforms();
  const mapped=g.parts.filter(p=>p.restPosition&&/^Skin(Covered)?$/.test(p.material.name))
    .map(p=>[p,surface(p,atlas,gain,skin,studio)]);
  const color=new T.Color();
  let id;
  return (head,t,scale,options,dye)=>{
    updateStudio(studio,options,dye,ref);
    if(head?.id!==id){
      id=head?.id;
      eyes(head);
      skin.value.setRGB(-1,-1,-1);
      atlas.value=sheets[head?.sheet??1];
      for(const [p,attr] of mapped)uvMap(p.restPosition,attr,head,ref);
      const field=form(head,ref);
      for(const p of parts)p.identityOffset=field?.(p.restPosition);
      if(head){
        const [r,g,b]=head.rgb;
        color.setRGB(r,g,b,T.SRGBColorSpace);
        skin.value.copy(color);color.r/=.64;color.g/=.40;color.b/=.30
      }
    }
    for(const p of parts)p.identityScale=scale;
    gain.value=1-.8*t;
    return head?color:null
  }
}

// Use the eyeball mesh and rest-space pupil centres to retain sharp irises and
// specular response. A tiny photograph mapped across a lid blurs when blinking.
function eyeMaterial(p,ref){
  const mat=p.material;
  const rgb={value:new T.Color()},style={value:-1};
  const center={value:new T.Vector2(ref.gap*.53,ref.eye+.025)};
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{irisTone:rgb,eyeMode:style,eyeCenter:center});
    s.vertexShader='varying vec2 vEye;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvEye=position.xy;');
    s.fragmentShader='uniform vec3 irisTone; uniform float eyeMode; uniform vec2 eyeCenter; varying vec2 vEye;\n'+
      s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      if(eyeMode>=0.0){
        vec2 o=(vec2(abs(vEye.x),vEye.y)-eyeCenter)/0.617;
        float d=length(o);
        float a=atan(o.y,o.x);
        float fibers=sin(a*41.0+cos(d*18.0))*.085+cos(a*65.0+d*7.0)*.067+cos(a*19.0)*.09;
        vec3 iris=irisTone*(0.86+fibers-0.36*o.y)*mix(1.0,0.16,smoothstep(.77,1.0,d));
        float pd=eyeMode==1.0 ? length(o*vec2(2.45,0.58)) : d;
        iris=mix(vec3(.006,.004,.003),iris,smoothstep(.37,.44,pd));
        vec3 white=vec3(.61,.56,.52)*mix(1.0,.35,smoothstep(.75,2.7,d));
        if(eyeMode==1.0)white*=.085;
        vec3 eyeColor=mix(iris,white,smoothstep(.96,1.045,d));
        if(eyeMode==2.0)eyeColor=irisTone;
        if(eyeMode==3.0)eyeColor=vec3(.006,.005,.009);
        float glint=1.0-smoothstep(.06,.155,length(vec2(sign(vEye.x)*o.x-.23,o.y-.25)));
        diffuseColor.rgb=eyeColor*mix(1.0,.56,smoothstep(-.05,.58,o.y))+glint*vec3(.55);
      }`).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
       if(eyeMode==2.0)totalEmissiveRadiance+=irisTone*.38;`);
  };
  mat.customProgramCacheKey=()=> 'rest-space-iris';
  return h=>{
    if(!h){style.value=-1;return}
    center.value.x=ref.gap*(.525+Math.max(0,h.values.EyeScale)*.085);
    const k=h.code.split('-')[0],i=h.col;
    const slit=k==='DRG'||(k==='BST'&&[0,1,2,3,5,6,7].includes(i));
    const luminous=k==='CEL'||k==='ELD'&&[1,4,5,8].includes(i)||k==='ELE'&&[1,6].includes(i)||k==='ELF'&&[2,7].includes(i);
    const hollow=k==='SCI'&&[0,2,5,7,8].includes(i)||k==='UND'&&[1,2,6,7,9].includes(i)||k==='ELD'&&[0,2,3,9].includes(i);
    style.value=hollow?3:luminous?2:slit?1:0;
    const tones=[0x52646c,0x6f644a,0x73523d,0x51392b,0x54422e,0x4b3826,0x695038,0x614734,0x797262,0x72533f];
    rgb.value.set(luminous?(k==='ELE'?0xff780f:k==='ELD'?0xa8aaff:0xc7deff):slit?0xca9644:
      k==='VAM'?0xb0362a:k==='AQU'?0x499a9d:tones[(i+h.row*3)%10])
  }
}
