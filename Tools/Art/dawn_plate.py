"""Original Dawnwarden patterns. Local coordinates in hundredths of rest height.
The plate is lofted around OutfitB measurements. Brooches and inlay use the
same surface equation so they follow both the female and male forms.
"""
from math import cos, sin, pi, copysign, exp, hypot
import numpy as np
from wardrobe import Surface

STEEL, SILVER, GOLD, CLOTH, LEATHER, STONE, DARK = range(7)

def grid(s, rows, material, flip=False, wrap=False):
    # Record each strip as its own texture chart. Add a texel gutter
    # between the pieces even where two of them share a material.
    if not hasattr(s,'charts'):s.charts=[]
    points=np.asarray(rows)
    if wrap:points=np.concatenate([points,points[:,:1]],axis=1)
    w=np.linalg.norm(np.diff(points,axis=1),axis=2).sum(1).mean()
    h=np.linalg.norm(np.diff(points,axis=0),axis=2).sum(0).mean()
    s.charts.append((len(s.uv),w,h))
    n = len(rows[0])
    cols = n if wrap else n-1
    ids = [[s.point(p) for p in row] for row in rows]
    for j in range(len(rows)-1):
        for i in range(cols):
            quad = [(i,j),(i+1,j),(i+1,j+1),(i,j+1)]
            if flip: quad.reverse()
            s.face([ids[b][a%n] for a,b in quad],
                   material(i,j) if callable(material) else material,
                   [(a/cols,b/(len(rows)-1)) for a,b in quad])

def jewel(s, project, x,z,rx,rz,base=0,high=.65,back=False,metal=GOLD,gem=STONE,n=8):
    # Rolled bezel and a raised stone, separately faceted at the crown.
    spec = [(1,base-.23), (1,base+.12), (.90,base+.25),(.76,base+.27),
            (.69,base+.20),(.66,base+.32),(.43,base+high)]
    rows=[[project(x+rx*u*cos(2*pi*i/n),z+rz*u*sin(2*pi*i/n),d)
           for i in range(n)] for u,d in spec]
    grid(s,rows,lambda i,j:metal if j<4 else gem,back,True)
    # Reuse rim indices so the table is welded.
    k=len(s.xyz)-n
    ids=list(range(k,k+n))
    if back: ids.reverse()
    s.charts.append((len(s.uv),rx,rz))
    s.face(ids,gem,[(.5+.46*cos(2*pi*(i-k)/n),.5+.46*sin(2*pi*(i-k)/n)) for i in ids])

def blade(s,project,arc,width,level=.10,metal=GOLD,back=False):
    # A tapered, folded strip following a quadratic arc in the panel.
    a,b,c=map(np.asarray,arc)
    rows=[]
    for t in (0,.14,.32,.52,.74,.92,1):
        mid=a*(1-t)**2+2*t*(1-t)*b+c*t*t
        dx,dz=(1-t)*(b-a)+t*(c-b)
        tangent=np.array((dz,-dx))/hypot(dx,dz)
        w=width*(.036+.964*(1-t)**.67)
        rows.append([project(*(mid+u*w*tangent),level+v*w) for u,v in
                     ((-1,-.06),(-.86,.12),(0,.54),(.86,.12),(1,-.06))])
    grid(s,rows,metal,back)

def crest(s,project,x,z,r,back=False):
    for sign in [-1,1]:
        for start,ctrl,end,w,mat in [
            ((.98,.67),(3.65,1.65),(6.38,4.42),.53,GOLD),
            ((1.24,-.34),(4.09,.52),(7.25,2.63),.47,SILVER),
            ((.86,-1.30),(2.96,-1.24),(5.81,.12),.41,GOLD),
            ((.36,1.44),(1.35,2.12),(1.88,4.25),.26,GOLD),
            ((.32,-1.5),(1.19,-2.80),(2.74,-3.82),.26,SILVER)]:
            blade(s,project,[(x+sign*u*r,z+v*r) for u,v in (start,ctrl,end)],r*w,.18*r,mat,back)
    for sign in [-1,1]:
        blade(s,project,[(x,z+sign*r*y) for y in (1,3,5.72)],r*.37,.16*r,GOLD,back)
    jewel(s,project,x,z,1.84*r,2.53*r,.27*r,1.07*r,back,n=4)

def spow(q):
    return copysign(abs(q)**.80,q) if abs(q)>1e-8 else 0.

class Shell:
    def __init__(self,profile):
        self.f=profile=='Female'
        # z, half span, forward reach, back reach
        female=[[41,14.4,10.2,4.4],[46,14.2,10.2,5.9],[50,13.15,9.7,7.2],
                [53,12.1,10.0,7.6],[56,11.68,11.0,6.8],[59,11.1,10.9,5.1],
                [62,10.,10.92,3.94],[66,9.65,11.57,3.83],[69,10.15,12.2,4.4],
                [73,11.4,12.85,5.47],[76,11.73,11.93,6.23],[79,11.66,9.79,6.33],
                [82,11.35,7.5,5.75],[84,10,6.5,4.94],[86,5.9,6,4.2]]
        male=[[41,13.9,8.84,5.3],[46,13.24,8.9,6.3],[50,12.3,8.85,7.5],
              [53,11.9,9.4,7.66],[56,11.11,9.9,7.1],[59,10.48,10.,6.24],
              [62,10.27,9.72,5.51],[66,10.7,10.14,5.96],[69,11.05,10.65,6.42],
              [73,11.95,11.13,6.99],[76,12.44,10.87,7.45],[79,12.56,9.16,7.19],
              [82,12,7.3,6.08],[84,10.9,6.52,5.5],[86,6,6.,4.8]]
        self.z,self.w,self.front,self.back=np.array(female if self.f else male).T
    def dims(self,z):
        return tuple(float(np.interp(z,self.z,t)) for t in (self.w,self.front,self.back))
    def point(self,a,z,lift=0):
        w,f,b=self.dims(z)
        x=spow(sin(a))*(w+lift)
        y=(b-f)/2-spow(cos(a))*((f+b)/2+lift)
        if cos(a)>0: y-=.49*exp(-abs(x)*.88)
        return x,y,z
    def project(self,x,z,lift):
        w,f,b=self.dims(z)
        y=(b-f)/2-(.5*(f+b))*(1-min(.99,abs(x)/w)**2.5)**.4-.49*exp(-abs(x)*.88)
        return x,y-lift,z
    def lower(self,s,z0,z1,materials,bevel,dip=0,bulge=0):
        def point(t,offset,a):
            z=z0+(z1-z0)*t-dip*max(0,cos(a))**6
            return self.point(a,z,bulge+offset)
        rows=[[point(t,d,2*pi*i/48) for i in range(48)] for t,d in bevel]
        grid(s,rows,lambda i,j:materials[j],wrap=True)

def cuirass(pattern):
    p=pattern
    s=Surface()
    # Tucked edges on four individual overlapping abdominal lames.
    for j,z in enumerate((56.75,59,61.25,63.5)):
        p.lower(s,z,z+3.16,[DARK,SILVER,GOLD if j in (0,3) else SILVER,STEEL,STEEL,DARK],
                [(0,-.18),(0,.21),(.08,.36),(.15,.36),(.22,.25),(.95,.02),(1,-.16)],1.05)
    # Cut armholes by separating the front and back sections above the floating ribs.
    for back in [False,True]:
        def panel(t,u,off):
            # Front keel, upward-pointed sides and a dished neckline.
            bottom=65.99-(.66 if back else 2.02)*(1-abs(u))**1.5
            top=(83.0 if back else 81.2)+2.76*abs(u)**1.3
            z=bottom+(top-bottom)*t
            cut=min(1,max(0,(t-.025)/.325))
            arc=pi/2-(.73 if back else .76)*cut*cut*(3-2*cut)
            return p.point((pi if back else 0)+u*arc,z,off+.08)
        vals=[(0,-.39),(0,.20),(.014,.32),(.032,.30),(.045,.12),(.066,.02),
              *[(v,0) for v in np.linspace(.12,.89,13)],(.915,.05),(.943,.18),
              (.971,.19),(.987,.25),(1,.11),(1,-.47)]
        aa=np.r_[-1,-.986,-.95,np.linspace(-.90,.90,27),.95,.986,1]
        rows=[[panel(t,u,d) for u in aa] for t,d in vals]
        def plate(i,j):
            if j in (0,len(vals)-2):return DARK
            if j in (1,20,22) or i in (0,len(aa)-2):return SILVER
            if j in (2,21) or i in (1,len(aa)-3):return GOLD
            return STEEL
        grid(s,rows,plate)
    crest(s,p.project,0,73.24,1.07 if not p.f else 1.)
    # Two sweeping chevrons lead into the central keel.
    for side in (-1,1):
        for j in (0,1):
            blade(s,p.project,[(side*x,z+j*1.38) for x,z in
                  ((.55,65.50),(4.47,66.8),(8.7,70.2))],.29,.23,SILVER if j else GOLD)
    jewel(s,p.project,0,66.19,.72,1.04,.33,.44,False,n=4)
    # Flared gorget. The final rings fold under toward the neck.
    rings=[(80.46,8.4,8.32,-.96),(80.36,8.45,8.76,-.97),(80.56,8.45,8.72,-.97),
           (81.04,8.11,8.18,-.9),(81.38,8.03,7.92,-.88),(82.64,7.34,6.37,-.75),
           (84.14,6.29,5.62,-.55),(85.07,5.86,5.16,-.50),(85.27,5.99,5.27,-.5),
           (85.56,5.97,5.24,-.50),(85.71,5.75,4.99,-.52),(85.60,5.36,4.71,-.53),
           (85.34,5.54,4.8,-.53)]
    angles=np.linspace(0,2*pi,40,endpoint=False)
    grid(s,[[((w+.24)*sin(a),y-(d+.21)*cos(a),z+(3.72-.41*(z-80.36))*sin(a)**4+(.76 if p.f else 1.06*sin(a)**2)-.55*cos(a)+.78*max(0.,-cos(a))) for a in angles]
            for z,w,d,y in rings],lambda i,j:[DARK,GOLD,GOLD,SILVER,STEEL,STEEL,STEEL,SILVER,GOLD,GOLD,SILVER,DARK][j],wrap=True)
    return s

def girdle(p):
    s=Surface()
    # Dark belt, twin piping and faceted clasp.
    p.lower(s,54.55,58.51,[DARK,GOLD,GOLD,LEATHER,LEATHER,LEATHER,GOLD,GOLD,DARK],
            [(0,-.36),(0,.10),(.045,.28),(.116,.24),(.145,.06),(.855,.06),
             (.884,.24),(.955,.28),(1,.10),(1,-.36)],.47,.49)
    def clasp(x,z,d):return p.project(x,z,d+1.16)
    jewel(s,clasp,0,56.03,3.24,2.46,-.29,.24,False,GOLD,STEEL)
    jewel(s,clasp,0,56.03,1.65,1.93,.34,.80,False,n=4)
    for side in (-1,1):
        for x in (4.6,7.68):
            jewel(s,clasp,side*x,56.39,.40,.43,.05,.36,False,GOLD,GOLD)
        # Paired segmented tassets. Each has an inset gold edge and ridged fluting.
        for j in range(3):
            rows=[]
            us=[-1,-.93,-.84,-.64,-.33,-.06,0,.06,.33,.64,.84,.93,1]
            for t,d in [(0,-.33),(0,.08),(.084,.23),(.16,.18),(.23,.03),(.85,-.20),(1,-.42)]:
                row=[]
                for u in us:
                    z=51.42-3.26*j+t*4.29-.86*(1-abs(u))+.54*u
                    a=side*(.708+.292*u+.016*j)
                    depth=1.04+.38*j+.55*(1-abs(u))+.15*exp(-10*abs(u))+d
                    x,y,_=p.point(a,z,depth)
                    row.append((x,y-.40-.5*j,z))
                rows.append(row)
            grid(s,rows,lambda i,k:DARK if k==0 else GOLD if k==2 or i in (0,11)
                 else SILVER if k==1 or i in (5,6) else STEEL,side<0)
    # Narrow wine-red pennon under the belt, edged with a twin stripe.
    def pennon(x,z,d=0):
        y=-np.interp(z,[32,44,48,52,55],[10.5,10.31,9.94,9.98,11.12] if p.f else [8.68,8.29,8.42,9.23,9.9])
        return x,y-.25*cos(x*1.45)-d-.36*max(0,54.6-z),z
    us=np.r_[-1,-.96,-.9,np.linspace(-.8,.8,13),.9,.96,1]
    ts=[0,.02,.044,.075,.14,.27,.4,.5,.65,.76,.90,1]
    rows=[[pennon((3.13+1.33*t)*u,36+19*t+4.12*abs(u)*(1-t)) for u in us] for t in ts]
    grid(s,rows,lambda i,j:GOLD if i in (1,len(us)-3) or j==1 else DARK if i in (0,len(us)-2) or not j else CLOTH)
    grid(s,[[(x,y+.12,z) for x,y,z in row] for row in rows],DARK,True)
    crest(s,pennon,0,43.93,.365)
    return s


def pack_charts(s):
    # Rows use mean edge lengths to avoid wasting space on narrow trim.
    gutter=.20
    boxes=[(start,stop,w+.40,h+.40) for (start,w,h),stop in
           zip(s.charts,[c[0] for c in s.charts[1:]]+[len(s.uv)])]
    width=max(max(b[2] for b in boxes),sum(w*h for a,b,w,h in boxes)**.5)
    uv=np.array(s.uv,dtype=float)
    x=y=line=0.
    for start,stop,w,h in sorted(boxes,key=lambda b:-b[3]):
        if x+w>width:
            y+=line
            line=x=0.
        uv[start:stop]=uv[start:stop]*[w-.4,h-.4]+[x+gutter,y+gutter]
        line=max(line,h)
        x+=w
    s.uv=uv/max(width,y+line)
