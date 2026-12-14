Shader "CharacterLab/$STYLE" {
 Properties {
  _MainTex ("Base color", 2D) = "white" {}
  _Color ("Tint",Color) = (1,1,1,1)
  HccMain ("Style, strength, family", Vector) = ($main,0)
  HccCurve ("Shadow, saturation, outline", Vector) = ($curve,0)
  HccPattern ("Brush, dots, tint", Vector) = ($pattern,0)
  HccInk ("Coverage, rim", Vector) = ($ink,0)
  HccFamily ("Metal, hair, soft", Vector) = (0.05,0,0,0)
  HccAccent ("Ink accent", Vector) = (-2,0,0,0)
 }
 SubShader {
  Tags {"RenderType"="TransparentCutout" "Queue"="AlphaTest"}
  Cull Off
  Pass {
   CGPROGRAM
   #pragma target 3.5
   #pragma vertex vert
   #pragma fragment frag
   #include "UnityCG.cginc"
   sampler2D _MainTex;
   float4 _MainTex_ST, _Color, HccMain, HccCurve, HccPattern, HccInk, HccFamily, HccAccent;
   struct Varying {
    float4 pos:SV_POSITION;
    float2 uv:TEXCOORD0;
    float3 local:TEXCOORD1;
    float3 normal:TEXCOORD2;
    float3 view:TEXCOORD3;
    float4 tint:COLOR;
   };
   Varying vert(appdata_full v){
    Varying o;
    o.pos=UnityObjectToClipPos(v.vertex);
    o.uv=TRANSFORM_TEX(v.texcoord,_MainTex);
    o.local=v.vertex.xyz*100.0;
    o.normal=UnityObjectToWorldNormal(v.normal);
    o.view=WorldSpaceViewDir(v.vertex);
    o.tint=v.color*_Color;
    return o;
   }
   float3 surface(float3 HccBase,float3 HccRest,float3 HccNormal,float3 HccView,float2 HccUV){
    float3 HccLeft=float3(1,0,0), HccFront=float3(0,-1,0), HccSpace=float3(0,0,1);
    float3 HccOrigin=0, HccGlow=0, HccSpecific=-2, HccOther=-2, HccOtherIris=-2;
    /*SURFACE*/
   }
   float4 frag(Varying i):SV_Target {
    float4 c=tex2D(_MainTex,i.uv)*i.tint;
    clip(c.a-.35);
    return float4(surface(c.rgb,i.local.xzy*float3(1,-1,1),i.normal.xzy,i.view.xzy,i.uv),1);
   }
   ENDCG
  }
 }
}
