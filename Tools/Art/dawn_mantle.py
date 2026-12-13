"""Tailored mantle, embroidered train, and detachable leather folio."""
from math import sin,cos,pi
import numpy as np
from wardrobe import Surface
from dawn_plate import grid, crest, jewel, blade, STEEL,SILVER,GOLD,CLOTH,LEATHER,STONE,DARK

def mantle(p):
    s=Surface()
    angles=np.linspace(0,2*pi,48,endpoint=False)
    rows=[]
    for t in (0,.03,.092,.135,.22,.38,.56,.72,.81,.86,.95,1):
        row=[]
        for a in angles:
            radius=10.42-4.12*t
            drop=(4.95-3.11*sin(a)**2)*(1-t)
            height=85.97-.9*cos(a)+(1.97 if p.f else 2.10)*sin(a)**2-drop
            depth=(5.93+3.95*(1-t))*(1-.095*max(0,-cos(a))*t)
            row.append((radius*sin(a),-.57-depth*cos(a),height))
        rows.append(row)
    grid(s,rows,lambda i,j: [DARK,GOLD,CLOTH,CLOTH,CLOTH,CLOTH,CLOTH,DARK,CLOTH,GOLD,DARK][j],wrap=True)
    # Inward return at the standing collar.
    grid(s,[rows[-1],[(x*.94,y*.94,z-.14) for x,y,z in rows[-1]],
            [(x*.94,y*.94,z-.55) for x,y,z in rows[-1]]],DARK,wrap=True)
    def pin(x,z,d): return x,-9.41+.20*abs(x)-d,z
    for side in (-1,1):
        jewel(s,pin,side*5.52,81.65,1.22,1.38,.91,.99,False)
    # Sides fan out from the shoulders. The lower edge recedes from the stepping legs.
    def point(u,t,depth):
        x=u*np.interp(t,[0,.24,.57,.84,1],[21.2,18.1,14.65,12.37,9.64])
        z=12.4+70.34*t+abs(u)**1.55*(9.1*(1-t)+1.9*t)
        y=np.interp(t,[0,.25,.44,.62,.78,.91,.966,1],[19.4,16.5,13.22,11.91,10.37,9.23,8.64,6.33])
        y-=abs(u)**2*(3.13+.55*t)
        y+=abs(u)**2*max(0,1-abs(.92-t)*12)*.86
        y+=(1.36-.94*t)*cos(4*pi*u+.19*t)+(.24-.17*t)*cos(8*pi*u+.4*t)
        return x,y+depth,z
    us=np.r_[-1,-.978,-.953,-.936,-.918,np.linspace(-.90,.90,59),.918,.936,.953,.978,1]
    ts=np.r_[0,.007,.018,.025,.031,np.linspace(.051,.9,23),.93,.953,.97,.986,1]
    front=[[point(u,t,-.16) for u in us] for t in ts]
    rear=[[point(u,t,0) for u in us] for t in ts]
    def color(i,j):
        edge=min(i,len(us)-2-i)
        if edge==0 or j==0:return DARK
        return GOLD if edge in (1,3) or j in (1,3) else CLOTH
    grid(s,rear,color,True)
    grid(s,front,color)
    for a,b in ((rear,front),):
        for edge in (0,-1):
            grid(s,[a[edge],b[edge]],GOLD,edge==0)
            grid(s,[[row[edge] for row in a],[row[edge] for row in b]],DARK,edge!=0)
    # Large sun brocade follows the fluted folds, with a central drop.
    def embroidery(x,z,d):
        return point(x/19.25,(z-12.4)/70.34,.17+d*.36)
    crest(s,embroidery,0,36,1.38,True)
    blade(s,embroidery,[(0,28.6),(0,24),(0,18.62)],.48,.23,GOLD,True)
    jewel(s,embroidery,0,24.2,.94,1.61,.29,.81,True,n=4)
    return s

def folio(p):
    s=Surface()
    # A strapped field journal, canting diagonally on a padded back plate.
    def surface(u,v,h): return .970*u+.243*v,10.93+h-.13*v,71.63+.970*v-.243*u
    def block(cx,cz,rx,rz,start,depth,mat,brim,bevel=.19):
        rows=[]
        b=min(bevel,.46*depth,.4*rx,.4*rz)
        for shift,z in ((b,0),(0,b),(0,depth-b),(b,depth)):
            a,c=rx-shift,rz-shift
            outline=[(a-b,c),(-a+b,c),(-a,c-b),(-a,-c+b),(-a+b,-c),(a-b,-c),(a,-c+b),(a,c-b)]
            rows.append([surface(cx+x,cz+y,start+z) for x,y in outline])
        grid(s,rows,lambda i,j:brim if j!=1 else mat,True,True)
        for n,back in ((0,False),(-1,True)):
            ids=list(range(len(s.xyz)-(32 if not back else 8),len(s.xyz)-(24 if not back else 0)))
            if back:ids.reverse()
            s.charts.append((len(s.uv),rx*2,rz*2))
            s.face(ids,mat,[(.5+.45*cos(2*pi*i/8),.5+.45*sin(2*pi*i/8)) for i in ids])
    for side in (-1,1):
        # Straps run up to two attachment loops on the back of the collar.
        route=[(2.21,7.74,71.63),(2.38,7.46,74.),(3.11,6.78,76.43),
               (4.57,5.72,79.54),(5.08,5.42,80.46),(5.22,5.16,81.15),
               (5.39,4.99,81.86),(5.5,4.86,82.1),(5.54,4.41,82.45)]
        grid(s,[[(side*x+u,y+d+(0 if p.f else .94),z) for u,d in [(-.88,-.18),(-.85,.16),(-.67,.20),
                (.67,.20),(.85,.16),(.88,-.18)]] for x,y,z in route],
             lambda i,j:GOLD if j==4 or i in [1,3] else LEATHER,True)
    block(0,0,3.01,4.32,-4.19,4.35,DARK,LEATHER)
    block(0,0,4.47,5.92,-.65,.62,LEATHER,GOLD)
    block(0,0,4.21,5.61,-.05,1.95,GOLD,SILVER)
    block(0,0,4.47,5.92,1.81,.49,LEATHER,GOLD)
    block(4.17,0,.45,5.94,-.72,3.08,LEATHER,DARK)
    for t in (-1,1):
        for v in (3.13,4.83):
            block(4.18,t*v,.53,.21,-.84,3.33,GOLD,GOLD)
        for u in (-1,1):
            block(u*3.63,t*5.27,.85,.69,2.21,.25,GOLD,GOLD)
            jewel(s,surface,u*3.62,t*5.26,.24,.24,2.45, .24, True,STEEL,STEEL)
        block(0,t*4.39,3.64,.075,2.26,.17,GOLD,GOLD)
        block(t*3.36,0,.075,4.41,2.26,.17,GOLD,GOLD)
    block(-4.12,0,.88,.74,-.82,3.41,STEEL,GOLD)
    jewel(s,surface,-3.86,0,.45,.45,2.58,.35,True,GOLD,GOLD)
    crest(s,lambda x,z,d:surface(x,z,2.33+d),0.,0.,.43,True)
    return s
