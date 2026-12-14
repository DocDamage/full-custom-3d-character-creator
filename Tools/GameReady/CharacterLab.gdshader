shader_type spatial;
render_mode unshaded, cull_disabled;
uniform sampler2D albedo_map : source_color, hint_default_white;
uniform vec4 tint : source_color = vec4(1.0);
uniform vec3 main_settings = vec3($main);
uniform vec3 curve = vec3($curve);
uniform vec3 pattern = vec3($pattern);
uniform vec3 ink = vec3($ink);
uniform vec3 family = vec3(0.05,0.0,0.0);
uniform vec3 accent = vec3(-2.0,0.0,0.0);
varying vec3 rest;

void vertex(){
    rest = VERTEX*100.0;
}

void fragment(){
    vec4 sample_color=texture(albedo_map,UV)*tint*COLOR;
    if(sample_color.a<0.35)discard;
    vec3 base=sample_color.rgb;
    vec3 n=normalize(NORMAL);
    vec3 sun=normalize(vec3(-0.34,0.79,0.52));
    float l=clamp(0.55+0.52*dot(n,sun),0.0,1.0);
    float gray=dot(base,vec3(0.2126,0.7152,0.0722));
    vec3 paint=mix(vec3(gray),base,curve.y);
    float rim=1.0-clamp(abs(dot(n,VIEW)),0.0,1.0);
    float glint=pow(clamp(dot(n,normalize(sun+VIEW)),0.0,1.0),mix(19.0,64.0,family.x));
    float spec=(0.09+0.94*family.x+0.26*family.y)*glint;
    vec3 natural=base*(0.23+l*0.96)+spec;
    float band=smoothstep(0.40-0.045*family.z,0.43+0.045*family.z,l);
    float shade=mix(1.0,0.26+0.67*band+0.22*step(0.81,l),curve.x*mix(1.0,0.6,family.z));
    vec2 paper=rest.xy+vec2(0.3,0.24)*rest.z;
    float detail=(1.0-smoothstep(0.16,0.85,max(length(dFdx(paper)),length(dFdy(paper)))))*(1.0-0.72*family.z);
    float dots=(1.0-smoothstep(0.18,0.26,length(fract(paper*1.65)-0.5)))*pattern.y*detail;
    float stroke=sin(paper.x*6.0+sin(paper.y*2.6))*sin(paper.y*0.84+0.37*paper.x)*detail;
    float grain=(fract(52.982*fract(dot(floor(paper*3.0),vec2(0.06711,0.00584))))-0.5)*detail;
    float edge=clamp(fwidth(rim)*curve.z*0.75,0.001,0.35);
    float outline=(1.0-smoothstep(0.0,edge,1.0-rim))*step(0.01,curve.z);
    int style=int(round(main_settings.x));
    vec3 c=natural;
    if(style==1){
        c=paint*shade+(0.18+0.32*family.x)*smoothstep(0.21,0.33,glint);
        c+=family.y*0.16*smoothstep(0.9,0.96,sin(4.5*n.y+1.3*n.x));
    }else if(style==2){
        c=paint*mix(0.07,1.12,shade)*(1.0-dots*(1.0-band))+step(0.48,glint)*(0.22+family.x);
    }else if(style==3){
        c=paint*mix(vec3(0.42,0.52,0.73),vec3(1.25,1.11,0.91),clamp(l+0.23*stroke*pattern.x,0.0,1.0))*mix(1.0,shade,0.5)+spec*0.56;
    }else if(style==4||style==5){
        float key=0.58*l+0.34*sqrt(gray)+0.16*family.x*glint+0.04*family.z;
        float threshold=0.22+0.62*ink.x;
        float aa=clamp(fwidth(key)*0.6,0.004,0.06);
        float white=smoothstep(threshold-aa,threshold+aa,key);
        float edge_light=smoothstep(0.98-ink.y*0.35,1.0,rim)*smoothstep(0.36,0.65,l);
        c=vec3(max(white,edge_light)*1.45);
        if(style==5)c=vec3(mix(0.035,1.15,smoothstep(0.19,0.84,mix(0.55,key,curve.x)))*(1.0-dots*(1.0-white)));
        else if(accent.x> -1.5)c=(accent.x<0.0?base:accent)*smoothstep(0.13,0.76,key)*mix(0.58,1.1,white)*(0.75+0.4*sqrt(gray))+0.22*smoothstep(0.8,0.91,key);
        c=mix(vec3(dot(natural,vec3(0.2126,0.7152,0.0722))),c,main_settings.z);
    }else if(style==6){
        c=paint*(0.68+0.6*smoothstep(0.15,0.92,l))*mix(1.0,shade,0.44)+0.24*rim*rim+spec*0.48;
    }else if(style==7){
        c=paint*(0.11+pow(l,1.8)*0.89)*mix(1.0,shade,0.67)*vec3(0.81,0.87,1.03)+0.045*grain+spec;
    }else if(style==8){
        c=(mix(vec3(1.04,0.99,0.90),paint,0.61+0.17*pattern.x*stroke)*mix(1.0,shade,0.51)+grain*0.1*pattern.x)*(1.0-0.24*rim*pattern.x);
    }else if(style==9){
        c=mix(vec3(0.62,0.53,0.44),base,pattern.z)*(0.28+0.84*l)*mix(1.0,shade,0.4)+0.04*glint;
    }else if(style==10){
        float dither=fract(dot(floor(paper*2.0),vec2(0.5,0.75)))-0.375;
        c=floor(clamp(paint*shade+spec+dither*0.065,vec3(0.0),vec3(1.0))*15.0+0.5)/15.0;
    }
    ALBEDO=max(vec3(0.0),mix(natural,c*(1.0-outline*0.92),main_settings.y));
}
