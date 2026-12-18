// Project the pattern in rest space so scratches do not slide during animation.
float2 p=Coordinates.xy;
float h=sin(dot(p,float2(.84,.21))+cos(p.y*.61)*2.);
float pits=.5+.25*h+.25*sin(p.x*2.91+sin(p.y*3.2));
float rust=smoothstep(.78,1.,pits+Wear.y*.43)*Wear.y;
float dirt=Wear.z*(.36+.64*smoothstep(.12,.92,1.-pits));
float streak=abs(sin(dot(p,float2(1.6,3.79))+.8*h));
float scratch=(1.-smoothstep(.01,.075+fwidth(streak)*.28,streak))*smoothstep(.46,.82,pits)*Wear.x;
float3 c=lerp(Albedo.rgb,float3(.31,.075,.022),rust);
c=lerp(c,float3(.091,.052,.028),dirt);
return lerp(c,float3(.83,.78,.69),scratch);
