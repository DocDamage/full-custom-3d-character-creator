// Authoring space is linear. Three performs the final display transform.
// Noise lives in bind space. Only print screens and pixel dithering use pixels.
const header=`
varying vec4 vLab;
varying vec3 vPaper;
uniform vec4 labLight, labParam, labInk;
uniform float labFamily[8];
uniform sampler2D labRules;
uniform float labPick, labHover;
uniform vec3 labKey;
float grey(vec3 x){return dot(x,vec3(.2126,.7152,.0722));}
float randCell(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float daub(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(randCell(i),randCell(i+vec2(1,0)),f.x),
             mix(randCell(i+vec2(0,1)),randCell(i+vec2(1)),f.x),f.y);
}
vec4 labRead(float id){return texelFetch(labRules,ivec2(int(mod(id,128.)),int(floor(id/128.))),0);}
float band(float a,float k,float w){return smoothstep(k-w,k+w,a);}
vec3 colored(vec3 a,float sat){return max(vec3(0.),mix(vec3(grey(a)),a,sat));}
`;
const shade=`
float family=floor(vLab.w+.001);
bool skin=family==0., metal=family==3., hair=family==2., eye=family==1.;
float kind=labLight.x;
float amount=labFamily[int(clamp(family,0.,7.))];
vec3 src=diffuseColor.rgb;
vec3 n=LAB_NORMAL;
vec3 V=normalize(vViewPosition);
float facing=clamp(dot(n,V),0.,1.);
float edge=1.-facing;
vec3 L=normalize((viewMatrix*vec4(labKey,0.)).xyz);
float keyLight=dot(n,L);
float shade=clamp(.43+.55*keyLight+.065*n.y,0.,1.);
float glint=max(0.,dot(n,normalize(L+V)));
float val=sqrt(clamp(grey(src),0.,1.));
float tone=sqrt(clamp(grey(outgoingLight),0.,1.));
float edgeWhite=pow(edge,3.);
float detailMix=fract(vLab.w+.001)>.22?1.:0.;
LAB_IRIS
vec3 ids=floor(vLab.xyz+.5);
ids.z*=detailMix;
float best=ids.z>0.?ids.z:ids.y;
float id=labPick==3.?ids.x:labPick==2.?ids.y:best;
vec2 panel=vec2(vPaper.x+.45*vPaper.z,vPaper.y-.32*vPaper.z);
float contrast=labLight.z;
vec3 pigment=colored(src,labLight.w);
vec3 ink=outgoingLight;
bool faceArea=skin&&ids.z>0.;
float score=mix(.54,shade,.52+.66*contrast);
float spec=pow(glint,metal?25.:42.);
vec3 lightColor=normalize(labInk.yzw)*1.732;
if(kind==1.){
  // Fine cel silhouette, broad face lights, secondary reflected band.
  float light=band(score,.44,skin?.105:.021);
  float bounce=band(score,.17,.018);
  ink=pigment*mix(vec3(.19,.16,.28)+.22*bounce,vec3(1.12,1.07,1.02),light);
  if(faceArea)ink=mix(ink,pigment, .22);
  if(hair)ink+=vec3(.24,.22,.23)*band(glint,.86,.03)*(1.-band(glint,.972,.025));
  if(metal)ink+=.62*band(spec,.58,.04);
  ink*=1.-.60*band(edge,.76,.06);
  ink*=mix(vec3(1.),lightColor,.25);
}else if(kind==2.||kind==5.){
  vec2 grid=mat2(.866,.5,-.5,.866)*gl_FragCoord.xy/max(3.7,labInk.x*5.4);
  float dots=1.-band(length(fract(grid)-.5),.41-.32*shade,.075);
  dots*=labParam.y*smoothstep(.25,.85,labInk.x)*(1.-band(shade,.76,.12));
  if(kind==2.){
    ink=pigment*(.065+.55*band(score,.33,.022)+.72*band(score,.67,.022));
    ink=mix(ink,vec3(.004,.004,.009),max(.94*band(edge,.64,.015),dots*.96));
    ink+=vec3(.97,.95,.80)*band(spec,metal?.36:.89,.038);
  }else{
    float t=mix(.22+.6*val,score*.54+.46*val,amount);dots*=amount;
    float paper=band(t,.35,.02)*(.48+.52*band(t,.66,.015));
    ink=vec3(paper*(1.-dots)*(1.-band(edge,.76,.03))+band(spec,.77,.045));
  }
}else if(kind==3.||kind==8.||kind==7.){
  vec2 local=mat2(.93,-.37,.37,.93)*panel;
  float fall=1.-smoothstep(.55,2.8,length(fwidth(local)));
  float strokes=daub(local*vec2(.21,1.32)+.27*daub(local*.38))-.5;
  float grain=daub(local*vec2(.44,5.))-0.5;
  float wash=daub(panel*.28)-.5;
  float brush=labParam.x*(skin?.48:1.)*(.45*wash+fall*(strokes+.42*grain));
  if(kind==3.){
    float mass=floor(clamp(score+.14*brush,0.,1.)*5.)/5.;
    ink=pigment*mix(vec3(.24,.30,.54),vec3(1.53,1.22,.96),mass)+.021*vec3(.46,.6,1);
    ink*=1.+.35*brush;
    ink+=vec3(1.,.73,.32)*.19*band(glint+.11*brush,.88,.08);
  }else if(kind==7.){
    ink=pow(pigment,vec3(1.07))*(.12+pow(max(0.,score),1.48)*1.08)*vec3(.95,.91,.82);
    ink+=vec3(.047,.089,.13)*(.28+edgeWhite+max(0.,-n.x)*.3);
    ink+=vec3(1.,.68,.43)*pow(glint,metal?18.:42.)*(metal?.73:.13);
    ink*=1.+(metal?.35:.13)*grain*fall;
  }else{
    vec3 washTint=mix(vec3(.65,.74,.94),vec3(1.17,1.06,.92),shade);
    float pool=clamp(.75-.43*score+.24*edgeWhite+.28*brush,0.,1.);
    ink=mix(vec3(.96,.90,.78),pigment*washTint,pool);
    ink*=1.+.11*brush-.23*edgeWhite;
  }
}else if(kind==4.){
  // Binary ink with one antialiased threshold. No inherited hue or screens.
  float cut=.23+.8*labParam.z;
  float x=shade*.44+val*.48+.08*tone+.18*(amount-.5)*(shade-.5);
  if(faceArea||eye)x=mix(x,.37*shade+.63*val,.6)+.015;
  if(metal)x+=.28*spec;
  x=max(x,edgeWhite*(.38+1.65*labParam.w)*(.56+.44*shade));
  float aa=clamp(fwidth(x)*.61,.003,.047);
  float white=band(x,cut,aa);
  ink=vec3(white);
  vec4 rule=labRead(ids.x),mRule=labRead(ids.y),dRule=labRead(ids.z);
  rule=mRule.a>.1?mRule:rule;
  rule=dRule.a>.1?dRule:rule;
  if(rule.a>.1&&rule.a<.91){
    vec3 dye=rule.a>.49?pow(rule.rgb,vec3(2.2)):src;
    float form=band(shade+.22*val,.19,.04)*(.27+.69*shade+.23*white);
    ink=mix(dye*form,vec3(1.),band(spec,.86,.08)*.82);
  }
}else if(kind==6.){
  ink=pigment*(.30+1.04*smoothstep(-.12,1.13,score));
  ink+=.27*pow(glint,9.)+.16*pow(edge,2.)*vec3(.8,.89,1.);
}else if(kind==9.){
  vec3 clay=mix(vec3(.56,.37,.25),pigment,labParam.w);
  ink=clay*(.28+.92*smoothstep(-.22,1.19,score))+.147*pow(glint,8.)+.052*edgeWhite;
}else if(kind==10.){
  float pattern=mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.)-.5;
  vec3 stepColor=clamp(pigment*(.29+score)+.09*spec,0.,1.);
  ink=floor(sqrt(stepColor)*22.+.5+.69*pattern)/22.;
  ink=ink*ink;
}
if(kind==4.||kind==5.)outgoingLight=ink;
else if(kind>0.)outgoingLight=mix(outgoingLight,max(vec3(0),ink),labLight.y*amount);
if(labHover>0.&&any(equal(ids,vec3(labHover)))){
  outgoingLight=mix(outgoingLight,vec3(.16,1.,.77),.32+.46*edge);
}
`;
const picking=`
if(labPick>0.){
  if(gl_FragColor.a<.29)discard;
  gl_FragColor=vec4(mod(id,256.)/255.,floor(id/256.)/255.,0.,1.);
}`;
export function attachShading(mat,uniforms){
  if(mat.portraitBake)return;
  const prior=mat.onBeforeCompile,priorKey=mat.customProgramCacheKey();
  mat.portraitBake=prior;
  const eyes=mat.name==='Eyes',basic=mat.isMeshBasicMaterial;
  mat.customProgramCacheKey=()=>priorKey+'-lab-3-'+(eyes?'iris':basic?'lit':'std');
  mat.onBeforeCompile=function(s,r){
    prior.call(this,s,r);
    Object.assign(s.uniforms,uniforms);
    s.vertexShader='attribute vec4 labRegion; attribute vec3 labRest; varying vec4 vLab; varying vec3 vPaper;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvLab=labRegion; vPaper=labRest;');
    const code=shade.replace('LAB_NORMAL',basic?'vec3(0.,0.,1.)':'normal').replace('LAB_IRIS',eyes?
      'detailMix=length(vec2(abs(vEye.x),vEye.y)-eyeCenter)<.617?1.:0.;':'');
    s.fragmentShader=header+s.fragmentShader.replace('#include <opaque_fragment>',
      (basic?'vec3 vViewPosition=vec3(0.,0.,1.);':'')+code+'\n#include <opaque_fragment>')
      .replace('#include <dithering_fragment>','#include <dithering_fragment>\n'+picking);
  };
  mat.needsUpdate=true
}
