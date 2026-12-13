"""Crescent kabuto, fitted dō, sode, kusazuri and a detachable sashimono.
All cutting curves use percentages of rest height. Forge packs a UV island
for every trim, plate and tie, then converts the assembly to centimeters.
"""
from math import pi, sin, cos, sqrt, hypot
import numpy as np
from dawn_crown import Forge
from dawn_plate import Shell

LACQUER, IRON, GOLD, RED, LEATHER, IVORY, INDIGO, WINE, BLACK = range(9)


def pin(f, at, x, z, r, mat=GOLD, d=0., n=8):
    rows = [[at(x+r*u*cos(i*2*pi/n), z+r*u*sin(i*2*pi/n), d+h*r)
             for i in range(n)] for u,h in [(1,-.35), (1,.19), (.65,.48)]]
    f.strip(rows, [mat,mat], True, (None,mat))


def mon(f, at, radius, depth=0, color=GOLD):
    # Three discs enclosed by a rolled circular border. All four elements
    # follow the parent curvature, including the folds of the silk standard.
    s=radius
    rows=[[at(s*u*cos(i*pi/18),s*u*sin(i*pi/18),depth+h*s)
           for i in range(36)] for u,h in [(1,-.02),(1,.03),(.96,.064),(.87,.064),(.84,.03),(.84,-.02)]]
    f.strip(rows,[color]*5,True)
    for a in (pi/2,-pi/6,7*pi/6):
        x,z=.445*s*cos(a),.445*s*sin(a)
        pin(f,at,x,z,.332*s,color,depth-.016*s,16)


def tape(f,at,one,two,w,mat=RED,d=0.,rise=.14):
    """A convex braid, with its ends tucked below the surface."""
    x,z=one
    dx,dz=two[0]-x,two[1]-z
    n=w/hypot(dx,dz)
    rows=[[at(x+t*dx-u*n*dz, z+t*dz+u*n*dx, h+d+v*w)
           for u,v in [(-1,-.37),(0,.43),(1,-.37)]]
          for t,h in [(0,-.11),(.22,rise),(.78,rise),(1,-.11)]]
    f.strip(rows,[mat]*3,flip=True)


def cross(f,at,x,z,w,h,mat=RED):
    for sign in (-1,1):
        tape(f,at,(x-w*sign,z-h),(x+w*sign,z+h),.195,mat,rise=.18+.06*sign)


def helmet(f,female):
    cy=-2.82 if female else -2.94
    # Ribbed iron bowl under a stepped gold tehen.
    levels=[(93.94,5.61,6.78),(93.96,6.12,7.34),(94.19,6.23,7.41),
            (94.47,6.14,7.34),(95.12,6.14,7.23),(95.28,6.07,7.22),
            (95.40,5.94,7.08),(96.55,5.76,6.90),(97.90,5.23,6.39),
            (99.22,4.42,5.45),(100.34,3.28,4.14),(101.,2.11,2.72),
            (101.21,1.48,1.87),(101.39,1.55,1.93),(101.55,1.41,1.77),
            (101.60,.97,1.13),(101.79,.94,1.10),(101.92,.71,.85),
            (101.92,.46,.56),(101.56,.40,.49)]
    rows=[]
    for j,(z,w,h) in enumerate(levels):
        row=[]
        for i in range(64):
            a=(i//4+[0,.06,.50,.94][i%4])*pi/8
            rib=.22 if not i%4 and 6<=j<=11 else 0
            row.append(((w+rib)*sin(a),cy-(h+rib)*cos(a),
                        z-.83*(1-cos(a))*max(0,1-(z-94)/5)))
        rows.append(row)
    f.strip(rows,[BLACK,GOLD,GOLD,IRON,GOLD,GOLD]+[LACQUER]*6+
            [GOLD,GOLD,IRON,GOLD,GOLD,GOLD,BLACK],True,(None,BLACK))
    # Shikoro. The outer wings of each lame curl up below the ears.
    for j in range(5):
        def skirt(a,h,d):
            t=j+1-h
            k=(1.05+cos(a))/1.66
            r=6.16+.87*t+d
            return r*sin(a),cy-(r+.97)*cos(a),93.56-1.67*t+1.18*k**3+.39*max(0,t-3)**2
        ang=np.linspace(.95+.021*j,2*pi-.95-.021*j,25)
        rows=[[skirt(a,t,d) for a in ang] for t,d in [(0,-.34),(0,.18),(.19,.25),(.33,.14),(1.27,-.03)]]
        f.strip(rows,lambda i,k: BLACK if not k else GOLD if i in (0,23) or k==1 and j in (0,4) else IRON if k==1 else LACQUER)
        for a in np.linspace(1.24,2*pi-1.24,11):
            def face(u,v,d):return skirt(a+u/(7+j),v*.57+.64,d+.18)
            tape(f,face,(-.38,-.70),(.38,.70),.20,IVORY if j==3 else RED)
    # Dark underside of the neck protection between the flared edges.
    f.strip([[skirt(a,t,-.48) for a in np.linspace(1.03,2*pi-1.03,21)]
             for t in [0,1.6,3.4,5]], [BLACK]*3,flip=True)
    # Embossed fukigaeshi with small family badges.
    for side in (-1,1):
        f.side=side
        def wing(u,v,d):
            return 7.25+u+.22*v,cy-4.36+.42*u-.16*v+.16*u*u-d,93.19+v+.16*u*u
        us=[-2.43,-2.27,-1.68,-.84,0,.84,1.60,2.07,2.22]
        rows=[[wing(u,v,d) for u in us] for v,d in [(-1.83,-.19),(-1.79,.08),(-1.58,.10),(-.13,0),(1.3,0),(1.52,.10),(1.57,-.18)]]
        f.strip(rows,lambda i,j:GOLD if i in (0,7) or j in (1,4) else LACQUER)
        mon(f,lambda x,z,d:wing(x,z-.13,d+.21),1.25)
    f.side=1
    # The brim flares forward, sweeping up at the corners.
    rows=[]
    for t,dz in [(0,0),(.72,0),(.91,.06),(1,.06),(1,-.19),(.91,-.23),(.03,-.28)]:
        row=[]
        for a in np.linspace(-1.27,1.27,21):
            row.append(((6.1+1.31*t)*sin(a),cy-(7.14+2.97*t)*cos(a),
                        94.36+dz-t*(.52-.76*sin(a)**2)+.33*cos(3*a)))
        rows.append(row)
    f.strip(rows,[LACQUER,IRON,GOLD,GOLD,RED,LEATHER],flip=True)
    # The broad maedate has two distinct arcs and a raised central arris.
    # A closed section gives the gilding a return on the reverse.
    rows=[]
    for a in np.linspace(-1.30,1.30,39):
        t=abs(a)/1.30
        x=13.85*sin(a)
        z=95.31+13.56*(1-cos(a))
        w=1.45*(1-t**2)+.044
        row=[]
        for u,v in [(-1,0),(-.88,.32),(-.11,.48),(.84,.28),(1,0),(.80,-.17),(-.85,-.17)]:
            row.append((x-u*w*sin(a),-11.55+4.84*t*t-v*(1-.54*t)-.12*(z-95),z+u*w*cos(a)))
        rows.append(row)
    f.strip(rows,[GOLD]*38,True,(GOLD,GOLD),flip=True)
    def base(x,z,d):return x,-10.27-.18*z-1.94*d,95.86+z
    pin(f,base,0,0,1.42,IRON,.12,16)
    def crest(x,z,d):return x,-12.12-d,95.48+z
    pin(f,crest,0,0,1.50,IRON,0,20)
    mon(f,crest,1.15,.76)
    mask(f,cy)


def mask(f,cy):
    # Half-mask. Recessed cheeks, a pronounced nose and a gilded grin.
    rows=[]
    for z,w,h,extra,rise in [(86.30,3.47,5.86,.40,.33),(86.52,3.58,6.18,.47,.34),
            (87.28,3.90,6.46,.54,.42),(88.35,4.12,6.43,.48,.56),
            (89.55,4.48,6.64,.43,.48),(90.53,4.81,6.66,.62,.45),
            (91.12,5.21,6.61,1.51,.54),(91.78,5.53,6.46,1.05,.52),
            (92.06,5.57,6.31,.64,.51)]:
        row=[]
        for a in np.linspace(-pi/2,pi/2,29):
            k=cos(a)
            row.append((w*sin(a),cy-h*k-extra*k**34,z+rise*(1-k)+
                    max(0,z-91)*(.57*k**28-.48*sin(3*a)**2)))
        rows.append(row)
    f.strip(rows,[GOLD,IRON,LACQUER,LACQUER,IRON,LACQUER,LACQUER,IRON])
    def mouth(x,z,d):return x,-10.39+.236*x*x-d,z+89.09+.11*x*x
    us=[-2.33,-1.83,-1.28,-.69,0,.69,1.28,1.83,2.33]
    rows=[[mouth(x,v*(1-.145*x*x),d) for x in us] for v,d in
          [(-.89,-.27),(-.64,.12),(-.43,.07),(.33,.07),(.53,.12),(.86,-.32)]]
    f.strip(rows,[IRON,GOLD,BLACK,GOLD,IRON])
    for sign in (-1,1):
        f.side=sign
        rows=[[mouth(x+s*w,z,d) for s,d in [(-1,.04),(0,.37),(1,.04)]]
              for x,z,w in [(1.46,-.62,.22),(1.56,-.24,.21),(1.75,.39,.02)]]
        f.strip(rows,[IVORY,IVORY])
        for j in range(2):
            tape(f,mouth,(.19+j*.49,-.43),(.19+j*.49,.41),.14,GOLD,.09,.09)
        def cheek(x,z,d):return 3.43+x,-8.27+1.5*x-d,z+90.29+.41*x
        tape(f,cheek,(-.80,-.40),(1.58,.16),.18,GOLD,.15)
        pin(f,cheek,.82,-.71,.33,GOLD,.25)
    f.side=1


def sode(f,female):
    for side in (1,-1):
        f.side=side
        def face(u,v,d):
            t=v/17
            x=21.97-11.96*t-.60*female
            z=68.84+12.04*t-.60*female
            a=u*.161
            c=cos(a)
            b=sin(a)
            lift=(6.61+.59*t+d)*c
            return (x+(.83-.60*t*t)*lift,-2.30+1.47*t+(6.35-.49*sin(pi*t)+d)*b-.27*female,
                    z+(.71+.19*t*t)*lift-.42*abs(b))
        # Broad parallel-edged shoulder boards, stacked over a flexible hinge.
        for j in range(6):
            def panel(u,v,d):return face(u,v+j*2.80,d+.45-.17*v)
            us=[-10.8,-10.53,-10.19,-9,-7.5,-6,-4,-2,0,2,4,6,7.5,9,10.19,10.53,10.8]
            rows=[[panel(u,v,d) for u in us] for v,d in
                  [(0,-.53),(0,.06),(.16,.24),(.47,.24),(.63,.07),(2.68,0),(3.35,-.22)]]
            def slot(i,k):
                if i in (0,15) or not k:return IRON
                if i in (1,14) or k==2 and j in (0,5):return GOLD
                if k in (1,2):return IRON
                return INDIGO if j==5 else LACQUER
            f.strip(rows,slot)
            def knots(u,v,d):return panel(u,v,d+.17)
            for x in [-8.54,-5.91,-2.94,0,2.94,5.91,8.54]:
                if j==5:
                    pin(f,knots,x,1.65,.48)
                else:
                    cross(f,knots,x,1.64,.82,.83,IVORY if j==1 else RED)
        f.strip([[face(u,v,-.39) for u in np.linspace(-10.8,10.8,15)]
                 for v in [0,5.6,11.2,17.1]], [BLACK]*3,flip=True)
        for x in (-7.32,7.32):
            def boss(u,v,d):return face(u+x,v+15.53,d+.40)
            pin(f,boss,0,0,1.33,GOLD,.13,12)
            pin(f,boss,0,0,1.,LACQUER,.71,12)
            pin(f,boss,0,0,.48,GOLD,1.09)
    f.side=1


def cuirass(f,p):
    # Armholes rise from a complete lower shell into two separate plates.
    # Flatten the front center to take a large raised mon.
    def shape(a,z,d):
        w,b,c=p.dims(z)
        s=sin(a)
        return (s*(w+d+.68), (c-b)*.5-cos(a)*((b+c)*.5+d+.79+.92*s*s), z-1.09*s**14*max(0,1-abs(z-69)/4))
    for j in range(5):
        def lame(a,t,d):
            z=57.21+2.31*j+t-.46*cos(a)
            return shape(a,z,d+.42-.17*t)
        rows=[[lame(a,t,d) for a in np.linspace(0,2*pi,40,endpoint=False)]
              for t,d in [(0,-.46),(0,.13),(.28,.17),(.49,.05),(1.57,.03),(2.94,-.09)]]
        f.strip(rows,[BLACK,GOLD if j==4 else IRON,IRON,LACQUER,LACQUER],True)
        for a in [k*pi/8 for k in range(16) if k%8]:
            def knot(x,z,d):return lame(a+x*.09,z,d+.10)
            if abs(cos(a))>.6:
                cross(f,knot,0,1.42,.66,.69)
            else:
                tape(f,knot,(-.53,.76),(.53,2.12),.22)
    for back in (False,True):
        def panel(u,t,d):
            z=68.14+t*(12.9+2.35*u*u)+(.79 if back else -.24)*(1-t)
            k=max(0.,1.-t*2.99)
            a=(pi if back else 0)+u*(.865+.706*k*k)
            return shape(a,z,d+.24)
        rows=[[panel(u,t,d) for u in np.r_[-1,-.965,-.927,np.linspace(-.84,.84,19),.927,.965,1]]
              for t,d in [(0,-.37),(0,.22),(.025,.33),(.056,.29),(.087,.05),(.16,0),(.25,0),
                          (.34,0),(.47,0),(.58,0),(.70,0),(.82,0),(.89,.04),(.94,.25),(.974,.28),(1,.10),(1,-.3)]]
        f.strip(rows,lambda i,j:IRON if i in (0,23) or j in (0,1,14,15)
                else GOLD if i in (1,22) or j in (2,13) else LACQUER)
        for x in np.linspace(-.81,.81,9):
            pin(f,lambda u,v,d:panel(u/10+x,v/13+.88,d+.15),0,0,.32)
        for sign in (-1,1):
            def edge(x,z,d):return panel(sign*.787+x/9,z/13,d+.11)
            for k in range(4):
                cross(f,edge,0,.99+2.44*k,.58,.75,RED)
            def peg(x,z,d):return panel(sign*.631+x/10,.771+z/13,d+.17)
            pin(f,peg,0,0,1.02,GOLD,0,12)
            pin(f,peg,0,0,.64,IRON,.48,10)
        if not back:
            def face(x,z,d):
                h=z+74
                w,b,c=p.dims(h)
                a=np.arcsin(x/(w+.92))
                return shape(a,h,.65+d)
            mon(f,face,4.48)
    # Shoulder straps and short, flared neck protection.
    for side in (1,-1):
        f.side=side
        rows=[]
        for y,z in [(-9.66,78.43),(-9,80.19),(-7.32,82.81),(-5.,84.45),(-1.46,85.63),
                    (1.17,85.35),(3.91,84.30),(6.10,82.18),(7.,79.29)]:
            rows.append([(7.31+x,y+.06*x,z+1.08-.18*x) for x in [-2.19,-1.98,-1.68,-.16,.16,1.68,1.98,2.19]])
        f.strip(rows,lambda i,j:GOLD if i in (1,5) else RED if i==3 else IRON)
    f.side=1
    rows=[]
    for z,w,r in [(79.73,9.03,9.19),(80.16,9.45,9.31),(80.55,9.36,9.23),(81.93,8.63,8.31),
                  (82.14,8.65,8.32),(83.48,7.25,6.97),(83.81,7.34,7.09),
                  (85.72,5.94,5.54),(85.95,5.92,5.58),(86.,5.44,5.16)]:
        rows.append([(w*sin(a),-.70-r*cos(a),z+(86.98-z)*.88*sin(a)**2-.24*cos(a))
                    for a in np.linspace(0,2*pi,36,endpoint=False)])
    f.strip(rows,[IRON,GOLD,LACQUER,RED,LACQUER,RED,LACQUER,GOLD,IRON],True)


def belt(f,p):
    # A soft bound obi with three ridged passes of scarlet cord.
    ang=np.linspace(0,2*pi,56,endpoint=False)
    rows=[[p.point(a,z-.22*cos(a),d) for a in ang] for z,d in [
        (53.25,.22),(53.25,1.21),(53.55,1.29),(54,1.22),(54.18,1.42),
        (54.66,1.49),(55.06,1.28),(55.47,1.58),(56.02,1.36),
        (56.59,1.48),(57.05,1.35),(57.31,1.18),(57.52,1.26),(57.70,1.21),(57.70,.44)]]
    f.strip(rows,[LEATHER,GOLD,WINE,RED,RED,WINE,RED,RED,WINE,RED,RED,WINE,GOLD,LEATHER],True)
    def knot(x,z,d):
        return p.project(x,55.34+z,1.64+d+.15*max(0,-z-1))
    for sign in (-1,1):
        for i in range(11):
            x=sign*(1.72+i*1.39)
            def braid(u,v,d):
                return p.point(x/14+u*.084,55.22+v,1.51+d)
            tape(f,braid,(-sign*.57,-1.61),(sign*.57,1.56),.45,RED)
        tape(f,knot,(-.33*sign,1.1),(2.9*sign,-3.9),.63,RED,.28,.62)
    pin(f,knot,0,0,1.92,GOLD,.69,16)
    pin(f,knot,0,0,1.61,IRON,1.41,16)
    mon(f,lambda x,z,d:knot(x,z,d+2.19),1.28)
    # Eight distinct suspensions. The panels fan apart as the hips flex.
    for k in range(8):
        a=(k+.5)*pi/4
        for j in range(4):
            def panel(u,v,d):
                t=j+1-v/3
                z=53.91-3*t+.8*sin(a)**2-.30*(1-u*u)
                side=abs(sin(a))>.8
                r=(.70+.12*t if side else .93+.34*t+.09*t*t)+.22*(1-u*u)+d-.14*v
                x,y,z=p.point(a+u*(.381-.010*t),z,r)
                if side:
                    x*=1-(.105 if p.f else .042)*max(0,1-abs(t-1.77)/1.48)
                    y-=.95*max(0,cos(a+u*.38)-.27)*max(0,1-abs(t-1.91)/2.25)*2
                return x,y-.17*t*t*cos(a),z
            us=[-1,-.93,-.85,-.45,0,.45,.85,.93,1]
            rows=[[panel(u,v,d) for u in us] for v,d in
                  [(0,-.46),(0,.07),(.29,.16),(.47,.05),(2.64,.02),(3.46,-.11)]]
            f.strip(rows,lambda i,m:IRON if m==0 or i in (0,7) else GOLD if m==1 and j==3
                    or i in (1,6) else IRON if m==1 else LACQUER)
            def ties(u,v,d):return panel(u/5,v,d+.1)
            for x in (-2.81,0,2.81):
                cross(f,ties,x,1.74,.66,.96,IVORY if j==2 else RED)


        f.strip([[panel(u,v,-.49+.13*v) for u in [-1,-.5,0,.5,1]]
                 for v in [0,3,6,9,12]], [BLACK]*4,flip=True)


def standard(f,p):
    # A socket, two broad straps and a tapered lacquered mast.
    y=10.39 if p.f else 11.32
    def pole(z):
        return 3.28+.064*(z-60),y+.10*(z-60),z
    for z in [64.,75.2]:
        x,b,_=pole(z)
        length=(6.14 if p.f else 5.29) if z>70 else (6.67 if p.f else 6.33)
        rows=[]
        for h,r in [(-1.65,1.18),(-1.40,1.29),(-.91,1.34),(.91,1.34),(1.4,1.29),(1.65,1.18)]:
            rows.append([(x+r*sin(t),b-abs(cos(t))*(length if cos(t)>0 else -r),z+h) for t in np.linspace(0,2*pi,12,endpoint=False)])
        f.strip(rows,[GOLD,IRON,LEATHER,IRON,GOLD],True,(IRON,IRON))
    def rod(path,mats):
        rows=[]
        for z,r in path:
            x,b,_=pole(z)
            rows.append([(x+r*sin(t),b-r*cos(t),z) for t in np.linspace(0,2*pi,12,endpoint=False)])
        f.strip(rows,mats,True,(GOLD,GOLD))
    rod([(60,.72),(60.6,.79),(61.2,.70),(80,.62),(80.55,.67),(81.1,.59),
         (116,.42),(117,.43),(117.35,.68),(117.94,.68),(118.27,.39)],
        [GOLD,GOLD,LACQUER,GOLD,GOLD,LACQUER,GOLD,IRON,GOLD,GOLD])
    x,b,z=pole(116.86)
    f.strip([[(x+u,b+r*cos(t),z+r*sin(t)) for t in np.linspace(0,2*pi,10,endpoint=False)]
             for u,r in [(-1.49,.30),(-1.02,.38),(-.79,.31),(12.63,.28),(12.94,.45),(13.44,.42)]],
            [GOLD,GOLD,IRON,GOLD,GOLD],True,(GOLD,GOLD))
    # Double-faced silk. Project the mon and borders onto the same folds.
    def silk(u,v,d):
        h=85.12+v
        x,b,z=pole(h)
        k=(31.62-v)/31.62
        return x+.39+u+.44*k*sin(.29*v),b+.84*sin(.46*u+.28*v)*(k+.06*u)-d,z-.26*sin(.43*u)*k
    us=[0,.30,.55,1.06,2.23,3.65,4.81,6.12,7.2,8.3,9.55,10.73,11.23,11.48,11.75]
    vs=[0,.55,1.04,2,2.49,*np.linspace(3.60,29.44,16),30.72,31.,31.63]
    for sign in (1,-1):
        def at(u,v,d):
            return silk(5.87+sign*u,22.72+v,sign*(.24+d))
        rows=[[silk(u,v,.05*sign) for u in us] for v in vs]
        f.strip(rows,lambda i,j:WINE if i in (0,13) or j==0 else GOLD if i in (1,12) or j in (1,3,21) else RED,flip=sign<0)
        mon(f,at,4.27)
        for x in [-.44,.44]:
            tape(f,at,(x,-16.74),(x,-6.61),.22,GOLD)
    for z in [87,94.5,102,109.5,116]:
        rod([(z-.42,.67),(z+.42,.67)],[WINE])
        for sign in (-1,1):
            rows=[]
            for h in (z-.42,z+.42):
                a,b,_=pole(h)
                rows.append([(a,b-.66*sign,h),silk(.73,h-85.12,.115*sign)])
            f.strip(rows,[WINE],flip=sign<0)


def upper(profile,height):
    p=Shell(profile)
    out={}
    for key,make,arg in [('Head',helmet,p.f),('Shoulders',sode,p.f),('Chest',cuirass,p),
                         ('Belt',belt,p),('BackGear',standard,p)]:
        f=Forge(height/100)
        make(f,arg)
        out[key]=f.finish()
    return out
