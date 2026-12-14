// Local centimetres in the imported reference pose. The same tint continues
// across body sections and through the neck even when portrait strength is zero.
float3 q = Rest.xyz - HccOrigin.rgb;
float3 p = float3(dot(q,HccLeft.rgb),q.z * Ref.z,dot(q,HccFront.rgb));
float male = Ref.x;
float eye = lerp(148.56,162.12,male);
float gap = lerp(5.81,6.18,male);
float crown = lerp(158.98,173.04,male);
float lip = lerp(142.40,154.86,male);
float chin = lerp(137.97,150.39,male);
float depth = p.z - male*1.54;
float lateral = abs(p.x)/lerp(6.8,7.22,male);
float brow = (p.y-eye)/(crown-eye);
float lower = (eye-p.y)/(eye-lip);
float jaw = (lip-p.y)/(lip-chin);
float sy = lower<0 ? lerp(Eye.y,Bounds.x,brow) :
    (lower<1 ? lerp(Eye.y,Mouth.y,lower) : lerp(Mouth.y,Bounds.y,jaw));
float center = lerp(Eye.x,Mouth.x,smoothstep(.05,.9,lower));
float edgeWeight = smoothstep(.43,.97,lateral)*.64+smoothstep(.22,.88,abs(lower))*.36;
float sx = center + p.x*lerp(Eye.z/gap,.475*Bounds.z/lerp(6.8,7.22,male),edgeWeight);
float2 uv=(float2(sx,sy)+.5)/4096.;
float3 portrait=Texture2DSample(Atlas,AtlasSampler,uv).rgb;
float mask = (1-smoothstep(.68,.97,lateral))*(1-smoothstep(.56,.96,brow))
            *(1-smoothstep(.58,1.,jaw))*smoothstep(6.35,11.1,depth);
// The rig already supplies separate brows. Fade out the painted pair
// above each eye while keeping the bridge, eyelids and forehead detail.
float arch = smoothstep(.035,.115,brow)*(1.-smoothstep(.30,.48,brow));
mask *= 1.-arch*smoothstep(.04,.19,lateral);
float3 c = Skin.rgb;
float rear = (1.-smoothstep(2.,10.,depth))*smoothstep(crown-16.,crown-8.,p.y);
float cap = max(smoothstep(crown-6.,crown-.45,p.y),rear*.85);
c=lerp(c,SampleTone.rgb,cap*.9*Ref.y);
c=lerp(c,portrait*Mouth.z,mask*Ref.y*.93);
// Underpainting is limited to the upper occiput, behind the ears.
float fill=(1.-smoothstep(-1.,2.,depth))*smoothstep(eye-2.,eye+3.,p.y);
c=lerp(c,RootDye.rgb,fill*Surface.y);
float2 tile = float2(p.x+.34*p.z,p.y)*1.7;
tile.x += .5*floor(frac(tile.y*.5)*2.);
float scales = smoothstep(.34,.50,length(frac(tile)-.5));
float fur=sin(tile.x*27.+sin(tile.y*3.+tile.x*5.));
if(Surface.x==1.) c*=1.07-.29*scales;
if(Surface.x==2.) c*=1.+.115*fur;
if(Surface.x==3.) c=lerp(c,dot(c,float3(.25,.6,.15)).xxx,.26)*1.26;
// Two independent projected markings, bound to the neutral mesh.
float2 a=(p.xy-MarkA.xy)/max(.1,MarkA.z);
float2 b=(p.xy-MarkB.xy)/max(.1,MarkB.z);
float2 t=float2(dot(a,OrientA.xy),dot(a,float2(-OrientA.y,OrientA.x)));
float2 s=float2(dot(b,OrientB.xy),dot(b,float2(-OrientB.y,OrientB.x)));
float gate=smoothstep(1.,4.,p.z);
float ring=abs(length(t)-.78);
float star=abs(length(t)-(.46+.17*cos(5.*atan2(t.y,t.x+.00001))));
float ink=(1.-smoothstep(.03,.075,min(ring,star)))*OrientA.z;
float scar=(1.-smoothstep(.018,.105,abs(s.x+.048*sin(7.*s.y))))*(1.-smoothstep(.4,.97,abs(s.y)))*OrientB.z;
c=lerp(c,float3(.012,.027,.046),ink*gate);
c=lerp(c,c*float3(1.48,.76,.68)+.034,scar*gate);
return max(0.,c);
