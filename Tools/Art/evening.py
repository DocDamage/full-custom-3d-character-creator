"""Headless plate suits fitted to the female character, in percent of stature.
The breast, gorget, petals, tassets, buckles and folds are actual mesh surfaces.
"""
from math import sin,cos,pi,exp,sqrt
import numpy as np
from wardrobe import Surface
from dawn_plate import Shell,grid,jewel,pack_charts
STEEL,EDGE,GOLD,RED,HIDE,STUD,BLACK,WINE,SEAM=range(9)
angles=np.arange(64)*pi/32

def stud(s,x,y,z,r=.17,m=STUD,forward=True):
    sense=1 if forward else -1
    def place(a,b,d):return a,y-sense*d*r*1.4,b
    jewel(s,place,x,z,r,r,0,.5,not forward,m,m,8)

def breast(p):
    s=Surface()
    # The four lames telescope under the forward point of the breastplate.
    for j in range(4):
        z=56.23+j*2.38
        p.lower(s,z,z+3.29,[SEAM,EDGE,STEEL,STEEL,STEEL,SEAM],
                [(0,-.25),(0,.14),(.048,.3),(.13,.32),(.48,.18),(.93,.02),(1,-.20)],.62+j*.28,.17)
        for side in (-1,1):
            for a in (.73,1.07):
                pt=p.point(side*a,z+.88-(.62+j*.28)*cos(a)**6,.5)
                stud(s,*pt,.175,GOLD)
    for back in (False,True):
        def sheet(u,t,d):
            w=abs(u)
            base=66.6-(.7 if back else 2.24)*(1-w)**1.45
            z=base*(1-t)+(81.8+1.85*w*w)*t
            cut=min(1,max(0,(t-.006)/.42))
            a=(pi if back else 0)+u*(pi/2-.73*cut*cut*(3-2*cut))
            x,y,z=p.point(a,z,d+.22)
            if not back:y-=.29*exp(-abs(x)*.76)+.27*sin(t*pi)
            return x,y,z
        ts=[(0,-.24),(0,.28),(.012,.37),(.032,.18),(.07,.04),
            *[(t,0.) for t in np.linspace(.11,.94,18)],(.978,.08),(.99,.2),(1,.12),(1,-.56)]
        us=np.r_[-1,-.978,np.linspace(-.93,.93,39),.978,1]
        grid(s,[[sheet(u,t,d) for u in us] for t,d in ts],
             lambda i,j: SEAM if j in (0,len(ts)-2) else EDGE if i in (0,len(us)-2) or j in (1,len(ts)-3) else STEEL)
        for sign in (-1,1):
            for t in (.17,.32,.47,.64,.80,.93):
                stud(s,*sheet(sign*.935,t,.13),.158,GOLD,not back)
    # Sculpted pointed gorget. The keel follows the convex front of the shell.
    def gorget(a,t,d):
        l=sin(a); c=cos(a); f=max(c,0)
        z=83.62-9.85*f**5.8-.92*max(0,-c)**4+1.1*l*l
        end=85.27-.45*c+1.34*l*l
        x0=9.35*l
        _,y0,_=p.project(x0,z,1.05+.47*f**12)
        if c<0:y0=6.76*(-c)**.78-.26
        else:y0=y0*min(1,c*2.6)-.26*max(0,1-c*2.6)
        return (x0*(1-t)+5.44*l*t+d*l,
                y0*(1-t)+(-.59-5.32*c)*t-.43*sin(t*pi)*c-d*c,z*(1-t)+end*t)
    ts=[(0,-.28),(0,.07),(.031,.26),(.055,.27),(.085,.11),(.11,0),(.26,0),(.42,0),
        (.61,0),(.8,0),(.93,0),(.972,.13),(1,.2)]
    grid(s,[[gorget(a,t,d) for a in angles] for t,d in ts],
         lambda i,j: [BLACK,EDGE,EDGE,EDGE,SEAM,STEEL,STEEL,STEEL,STEEL,STEEL,STEEL,EDGE][j],wrap=True)
    for sign in (-1,1):
        for a in (.135,.317,.519,.72,.95):
            stud(s,*gorget(sign*a,.185,.12),.135,STUD)
    # Neck ring with rolled lip, dark lining, and a row of rivets.
    def ring(a,t,d):
        return (5.44-.48*t+d)*sin(a),-.59-(5.32-.295*t+d)*cos(a),85.27-.45*cos(a)+1.34*sin(a)**2+(2.29-1.18*max(0,cos(a))**2)*t
    rows=[(-.035,-.2),(.0,.23),(.09,.24),(.13,.03),(.8,.03),(.88,.13),(.98,.15),(1,-.06),(.96,-.45),(.65,-.41)]
    grid(s,[[ring(a,t,d) for a in angles] for t,d in rows],
         lambda i,j:[BLACK,EDGE,EDGE,STEEL,EDGE,EDGE,EDGE,STEEL,BLACK][j],wrap=True)
    for a in np.arange(-3,4)*.32:stud(s,*ring(a,.58,.11),.132,STUD)
    return s

def pauldrons():
    s=Surface()
    for side in (-1,1):
        # Raised outside lip on a dished, gold shoulder shell.
        def dome(a,r,z,d=0):
            x=side*(12.35+6.07*r*sin(a)+.24*(1-z))
            y=-.86-6.94*r*cos(a)
            low=74.1+3.87*abs(cos(a))**3+.72*max(0,-sin(a))
            return x,y,low+(85.51+1.14*sin(a)+2.74*max(0,-sin(a))**1.12-low)*z+d
        rows=[(.923,.04,0),(.976,0,0),(1,.014,0),(1.008,.036,0),(1,.07,0),
              (.992,.25,0),(.953,.47,0),(.864,.65,0),(.726,.787,0),
              (.64,.855,0),(.654,.87,0),(.727,.93,.19),(.745,.95,.2),(.71,.963,.18),
              (.661,.93,.14),(.5,.925,0),(.32,.975,0),(.17,.996,0),(.035,1,0)]
        def opening(spec):
            r,z,d=spec
            cut=.21+1.3607*min(1,max(0,(z-.64)/.26))
            return [dome(a,r,z,d) for a in np.linspace(-cut,pi+cut,53)]
        grid(s,[opening(row) for row in rows],
             lambda i,j:BLACK if j in (0,9) else EDGE if j==1 else GOLD,side<0,False)
        for a in (-.072,.16,.68,2.47,3,3.20):
            stud(s,*dome(a,1.008,.158),.16,GOLD,cos(a)>0)
        # Fluted flower-shaped besagew. Every petal has a separate folded rim.
        def petal(x,z,d):
            return side*(9.86+x),-11.36+.49*x+.245*z-d,73.0+z
        n=8
        for k in range(n):
            rows=[]
            for r,w,t in [(0.19,.12,.12),(.74,.29,.12),(1.67,.663,.13),(2.45,.959,.13),(2.99,1.01,.11),
                          (3.35,.84,.1),(3.61,.43,.12),(3.64,.09,.08),(3.64,.09,-.17)]:
                row=[]
                for f in (-1,-.89,-.15,0,.15,.89,1):
                    a=k*2*pi/n
                    x=r*cos(a)-f*w*sin(a)
                    z=r*sin(a)+f*w*cos(a)
                    row.append(petal(x,z,t+.26*(1-abs(f))+.04*f))
                rows.append(row)
            grid(s,rows,lambda i,j:EDGE if i in (0,5) or j==6 else STEEL,side>0)
        jewel(s,petal,0,0,.51,.51,.35,.53,side<0,EDGE,GOLD,12)
    return s

def girdle(p):
    s=Surface()
    # Padded jacket beneath the lower lames.
    p.lower(s,47.08,53.35,[SEAM,WINE,RED,RED,RED,RED,WINE],
            [(0,-.54),(0,.06),(.076,.29),(.22,.45),(.58,.44),(.78,.2),(.94,0),(1,-.43)],.5)
    for i,(x,y,z) in enumerate(s.xyz):
        fall=min(1,max(0,(53-z)/3))
        s.xyz[i]=(x*(1-.061*fall),y-1.79*fall*max(0,-y/10)**1.2-1.27*fall*exp(-((abs(x)-8.32)/3.1)**2)*max(0,-y/10)*max(0,-y/10)**1.2,z)
    for j in range(3):
        z=50.49+j*2.18
        p.lower(s,z,z+2.98,[SEAM,EDGE,STEEL,STEEL,STEEL,SEAM],
                [(0,-.15),(0,.3),(.082,.4),(.24,.31),(.85,.03),(1,-.17),(1,-.3)],.94,.53)
    p.lower(s,56.13,58.33,[SEAM,EDGE,GOLD,GOLD,GOLD,SEAM],
            [(0,-.35),(0,.19),(.07,.35),(.21,.38),(.86,.28),(.98,.21),(1,-.15)],.67,.7)
    for side in (-1,1):
        for z in [51.62,53.82,56.88]:
            for a in (.52,.86):
                stud(s,*p.point(side*a,z-.94*cos(a)**6,1.06),.169,GOLD)
        # Curved hip plate and two buckled straps. A very soft central ridge
        # catches light at the point of each shield.
        def shield(u,t,d):
            end=39.92+2.33*abs(u)**.87+.65*u
            z=end+(51.03+.74*u-end)*t
            a=.553+(.508-.052*t)*u
            x,y,z=p.point(a,z,1.44+.74*(1-t)+d)
            return side*x*(1-.05*max(u,0)),y-.64-1.36*(1-t)-.17*(1-abs(u)),z
        ts=[(0,-.22),(0,0),(.014,.09),(.04,.08),(.16,0),(.36,0),(.54,0),(.77,0),(.965,0),(.99,.086),(1,.05),(1,-.21)]
        us=np.r_[-1,-.979,np.linspace(-.91,.91,19),.979,1]
        grid(s,[[shield(u,t,d) for u in us] for t,d in ts],lambda i,j:SEAM if j in (0,10) else GOLD,side<0)
        for u in (-.634,.611):
            x0,y0,z0=shield(u,.71,.16)
            x1,y1,z1=p.point(.553+u*.44,53.94,1.)
            def strap(x,z,d):
                t=max(0,min((z-z0)/(z1-z0),1))
                return side*(x+abs(x0)*(1-t)+x1*t),y0*(1-t)+y1*t-.47*sin(pi*t)+.32*x-d,z
            rows=[]
            for t,w,d in [(0,.27,-.08),(.03,.49,.08),(.14,.58,.12),(.38,.57,.1),(.48,.56,.23),
                          (.64,.57,.17),(.91,.57,.06),(1,.55,0),(1,.47,-.24)]:
                rows.append([strap(x*w,z0+(z1-z0)*t,d-.12*abs(x)**8) for x in [-1,-.77,.77,1]])
            grid(s,rows,HIDE,side<0)
            jewel(s,strap,0,z0+.69,.21,.21,.06,.373,side<0,STUD,STUD)
            jewel(s,strap,0,z1-.56,.19,.19,.03,.367,side<0,STUD,STUD)
            jewel(s,strap,0,z0+1.89,.729,.804,.27,.362,side<0,STUD,HIDE,16)
    return s

def train():
    s=Surface()
    def point(u,t,d):
        x=u*np.interp(t,[0,.22,.54,.78,.95,1],[22.,19.6,15.9,13.7,12.95,9.28])
        z=1.67+81.6*t+abs(u)**2*(3.15*(1-t)+1.98*t)+(.49+.53*cos(5*pi*u))*(1-t)**6
        y=np.interp(t,[0,.3,.51,.78,.925,.972,1],[25.21,18.,14.78,11.92,9.54,7.26,6.15])
        y-=abs(u)**2*(5.85-3.1*t)
        y+=(1.72-1.21*t)*cos(5*pi*u+.56*t*t)+(.35-.19*t)*cos(10*pi*u+.34*t)
        return x,y+d,z
    us=np.r_[-1,-.985,np.linspace(-.96,.96,73),.985,1]
    ts=np.r_[0,.008,np.linspace(.015,.94,31),.96,.973,.984,1]
    front=[[point(u,t,-.154) for u in us] for t in ts]
    rear=[[point(u,t,0.) for u in us] for t in ts]
    grid(s,rear,lambda i,j:SEAM if j==0 or i in (0,len(us)-2) else BLACK,True)
    grid(s,front,BLACK)
    for edge in (0,-1):
        grid(s,[rear[edge],front[edge]],SEAM,edge==0)
        grid(s,[[row[edge] for row in rear],[row[edge] for row in front]],SEAM,edge!=0)
    return s

def court(profile,height,style):
    assert profile=='Female' and style in ('Mirror','Obsidian')
    p=Shell(profile)
    result={'Chest':breast(p),'Shoulders':pauldrons(),'Belt':girdle(p)}
    if style=='Obsidian':result['Cape']=train()
    for s in result.values():
        pack_charts(s)
        s.xyz=(np.array(s.xyz)*height/100).tolist()
    return result
