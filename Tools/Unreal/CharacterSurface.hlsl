// Character Lab V1. Linear input and output. The graph handles alpha separately.
// Ink and surface effects are confined to visible fragments by normal depth testing.
// Pre-skinned position anchors the masks to authored coordinates during animation.
float3 p = HccRest.xyz - HccOrigin.rgb;
float3 rest = float3(dot(p,HccLeft.rgb),p.z * HccSpace.z,dot(p,HccFront.rgb));
float3 n = normalize(HccNormal.xyz);
float3 viewDir = normalize(HccView.xyz);
float3 lightDir = normalize(float3(-.34,-.52,.79));
float lambert = saturate(.55 + .52 * dot(n,lightDir));
float3 base = max(0.,HccBase.rgb);
float gray = dot(base,float3(.2126,.7152,.0722));
float3 inkBase = lerp(gray.xxx,base,HccCurve.y);
int styleID = (int)round(HccMain.x);
float strength=HccMain.y, family=HccMain.z;
float shadow=HccCurve.x, lineWidth=HccCurve.z;
float brush=HccPattern.x, screen=HccPattern.y, tintAmount=HccPattern.z;
float metal=HccFamily.x, hair=HccFamily.y, soft=HccFamily.z;
float rim=1.-saturate(abs(dot(n,viewDir)));
float glint=pow(saturate(dot(n,normalize(lightDir+viewDir))),lerp(19.,64.,metal));
float spec=(.09+.94*metal+.26*hair)*glint;
float3 natural=base*(.23+lambert*.96)+spec+HccGlow.rgb;
float contrast=lerp(1.,.6,soft);
float band=smoothstep(.40-.045*soft,.43+.045*soft,lambert);
float shade=lerp(1.,.26+.67*band+.22*step(.81,lambert),shadow*contrast);
float2 paper=rest.xy+float2(.3,.24)*rest.z;
float fwidthUV=max(length(ddx(paper)),length(ddy(paper)));
float detail=(1.-smoothstep(.16,.85,fwidthUV))*(1.-.72*soft);
float2 dots=frac(paper*1.65)-.5;
float halfTone=(1.-smoothstep(.18,.26,length(dots)))*screen*detail;
float stroke=sin(paper.x*6.+sin(paper.y*2.6))*sin(paper.y*.84+.37*paper.x)*detail;
float grain=(frac(52.982*frac(dot(floor(paper*3.),float2(.06711,.00584))))-.5)*detail;
float edgeWidth=clamp(fwidth(rim)*lineWidth*.75,0.,.35);
float outline=(1.-smoothstep(0.,max(.001,edgeWidth),1.-rim))*step(.01,lineWidth);
float3 color=natural;
if(styleID==1) {
    color=inkBase*shade+(.18+.32*metal)*smoothstep(.21,.33,glint);
    color+=hair*.16*smoothstep(.9,.96,sin(4.5*n.z+1.3*n.x));
} else if(styleID==2) {
    color=inkBase*lerp(.07,1.12,shade)*(1.-halfTone*(1.-band)) + step(.48,glint)*(.22+metal);
} else if(styleID==3) {
    color=inkBase*lerp(float3(.42,.52,.73),float3(1.25,1.11,.91),saturate(lambert+.23*stroke*brush))*lerp(1.,shade,.5)+spec*.56;
} else if(styleID==4 || styleID==5) {
    float3 accent=HccAccent.rgb;
    int mask=(int)round(HccSpace.x);
    bool male=HccSpace.y>.5;
    float eyeHeight=male ? 162.145 : 148.585;
    if(mask==1 || mask==5) {
        // Only braided cords and knot hardware on the equipped samurai belt.
        float2 knot=float2(abs(rest.x),rest.y-(male ? 95.8 : 88.));
        knot/=male ? 1.087 : 1.;
        bool hardware=knot.x<3.15 && knot.y<3.05 && knot.y> -3.18 && rest.z>(male ? 19.6 : 19.3);
        bool cords=knot.y> -7. && knot.y<2.4 && abs(knot.x+.69*knot.y-.50)<1.45;
        cords=cords && rest.z>(knot.y< -3.25 ? 18.45 : 20.62);
        if(mask==5 ? cords : hardware) accent=HccSpecific.rgb;
    } else if(mask==2) {
        float2 delta=float2(abs(rest.x)-(male ? 3.24 : 3.05),rest.y-eyeHeight);
        bool iris=dot(delta,delta)<.617*.617;
        if(rest.x>0.) accent=iris ? HccSpecific.rgb : HccAccent.rgb;
        else accent=iris ? HccOtherIris.rgb : HccOther.rgb;
    } else if(mask==3 && HccUV.x>5.) {
        accent=HccSpecific.rgb;
    } else if(mask==4 && rest.y>(male ? 150. : 137.5) && rest.z>(male ? 6. : 4.5)) {
        accent=HccSpecific.rgb;
    }
    float key=.58*lambert + .34*sqrt(saturate(gray)) + .16*metal*glint + .04*soft;
    float threshold=.22+.62*HccInk.x;
    float aa=clamp(fwidth(key)*.6,.004,.06);
    float white=smoothstep(threshold-aa,threshold+aa,key);
    float edgeLight=smoothstep(.98-HccInk.y*.35,1.,rim)*smoothstep(.36,.65,lambert);
    float light=max(white,edgeLight)*1.45;
    color=light.xxx;
    if(styleID==4) {
        // Negative sentinels mean monochrome (-2) or resolved surface (-1).
        if(accent.x> -1.5) {
            float3 dye=accent.x<0. ? base : accent;
            float tone=smoothstep(.13,.76,key)*lerp(.58,1.1,white);
            color=dye*tone*(.75+.4*sqrt(saturate(gray)))+.22*smoothstep(.8,.91,key);
        }
    } else {
        float tone=lerp(.55,key,shadow);
        color=lerp(.035,1.15,smoothstep(.19,.84,tone))*(1.-halfTone*(1.-white));
    }
    color=lerp(dot(natural,float3(.2126,.7152,.0722)).xxx,color,family);
    strength=1.;
} else if(styleID==6) {
    color=inkBase*(.68+.6*smoothstep(.15,.92,lambert))*lerp(1.,shade,.44)+.24*rim*rim+spec*.48;
} else if(styleID==7) {
    color=inkBase*(.11+pow(lambert,1.8)*.89)*lerp(1.,shade,.67)*float3(.81,.87,1.03)+.045*grain+spec;
} else if(styleID==8) {
    color=lerp(float3(1.04,.99,.90),inkBase,.61+.17*brush*stroke)*lerp(1.,shade,.51)+grain*.1*brush;
    color*=1.-.24*rim*brush;
} else if(styleID==9) {
    color=lerp(float3(.62,.53,.44),base,tintAmount)*(.28+.84*lambert)*lerp(1.,shade,.4)+.04*glint;
} else if(styleID==10) {
    float dither=frac(dot(floor(paper*2.),float2(.5,.75)))-.375;
    color=floor(saturate(inkBase*shade+spec+dither*.065)*15.+.5)/15.;
}
return max(0.,lerp(natural,color*(1.-outline*.92),strength));
