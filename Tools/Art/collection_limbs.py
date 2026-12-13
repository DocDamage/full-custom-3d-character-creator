"""Articulated harness and gusoku components for the hm08 rest pose (cm).

All measurements follow the underlying body and OutfitB. The elbow is
sectioned across the bisector of the two arm bones to leave a flexible crook.
"""
from math import sin, cos, pi, copysign
import bpy
import numpy as np
from dawn_limbs import _Forge, _section


def _unit(v):
    return v/np.linalg.norm(v)


def _stud(f, surface, a, t, dx, dy, mat=2):
    """Small faceted dome with a dark seat."""
    n = 6
    coords = np.array([(cos(2*pi*i/n), sin(2*pi*i/n)) for i in range(n)])
    s = f.s
    pts = [[s.point(surface(a+x*dx*r,t+y*dy*r,lift)) for x,y in coords]
           for r,lift in [(1.,-.11),(.85,.145)]]
    f.strip(pts, lambda i,j:mat, True)
    for row, side in zip(pts, (-1,1)):
        pole = s.point(surface(a,t,.225 if side>0 else -.115))
        uv = (coords*(1,side)+1)*.34
        f.charts.append((len(s.uv),.68,.68))
        for i in range(n):
            j=(i+side)%n
            s.face([pole,row[i],row[j]],mat if side>0 else 8,[(.34,.34),uv[i],uv[j]])


def _digits(f, female, samurai, wrist, axis, outer, back):
    """Follow the five individual digit axes, including the opposed thumb."""
    rig = bpy.data.objects['Body'].parent
    scale = 1. if female else 1.22
    for i in range(1,6):
        root = np.array(rig.data.bones[f'finger{i}_1_L'].head_local)
        tip = np.array(rig.data.bones[f'finger{i}_3_L'].tail_local)
        line = root-tip
        tangent = _unit(np.cross(line, outer if i>1 else -back))
        normal = _unit(np.cross(tangent,line))
        def digit(u,t,lift):
            w = (1.05 if i==1 else .845 if i<5 else .69)*(.85+.32*t)
            d = (.99 if i==1 else .838 if i<5 else .724)
            d += .17*sin(t*pi)+.12*t
            if i==1:
                d += .49*t+.30*sin(t*pi)
            d += .09*min(1.,abs(t-.34)*22,abs(t-.65)*22)
            x = w*sin(u*1.18) - (.56*t if i==1 else .02)
            y = d+.66*w*(cos(u*1.18)-1)+lift
            z = t*(.68 if i==1 else 1.13)-.015+.036*u*u
            return tip+line*z+scale*(x*tangent+y*normal)
        f.plate(digit,[-1,-.54,0,.54,1],[0,.084,.29,.34,.39,.60,.65,.70,.86,1],
                lambda x,j: 8 if j in (2,5) else 1 if j in (0,3,6) else
                2 if j==7 and not samurai else 0,.18)

    def hand(u,t,lift):
        z = -9.94+10.56*t+.96*max(0,u)*(1-t)
        v = u*(4.42-1.83*t)-.35*(1-t)
        d = 2.42+.179*z-.044*v*v+.19*sin(pi*t)
        return wrist+scale*(axis*z+back*v+outer*(d+lift))
    for low,high in ((0,.36),(.36,1)):
        def lame(u,t,lift):
            y = low+(high-low)*t+.049*abs(u)
            return hand(u,y,lift+.26*(1-t)+.10)
        f.plate(lame,[-1,-.92,-.63,-.36,0,.36,.63,.92,1],[0,.08,.23,.67,1],
                lambda x,j: 1 if x in (0,7) or j==0 else
                2 if j==1 and (samurai or low==0) else 0,.27)
    if samurai:
        for x,t in [(0,.72),(-.25,.565),(.25,.565)]:
            _stud(f,lame,x,(t-.36)/.64,.19,.099)
    else:
        for x in (-.73,.73):
            _stud(f,lame,x,.18,.078,.046)


def _hands(female, samurai, mirror):
    f = _Forge()
    if female:
        wrist,elbow,shoulder = (41.98,-15.90,97.07),(31.05,-2.46,109.05),(15.36,-2.08,126.18)
        fore = [(0,-.10,.01,1.74,2.38),(3,-.01,.10,2.16,2.41),
                (6,-.04,.28,4.11,4.07),(8,-.05,.33,4.56,4.44),
                (14,-.26,.35,4.84,4.66),(19,-.31,.21,5.02,4.88)]
        upper = [(3,-.36,.38,4.74,5.10),(8,-.17,.36,4.86,5.41),
                 (12,.08,.29,5.08,5.42),(16,.43,.34,5.49,5.88)]
        bend = [(-7,-.25,-2.06,4.70,4.75),(-3,-.30,-.75,4.82,4.85),
                (0,-.33,-.13,4.73,4.84),(3,-.35,-.88,4.73,5.41),(7,-.21,-2.13,4.85,5.67)]
    else:
        wrist,elbow,shoulder = (48.68,-20.76,106.09),(35.22,-1.56,118.96),(18.65,-1.78,137.94)
        fore = [(0,-.10,0,2.16,2.87),(4,-.02,-.11,2.70,2.98),
                (9.4,0,-.15,4.85,4.95),(12,-.06,-.20,5.36,5.12),
                (17,-.22,-.46,5.54,5.30),(24,-.06,-1.15,5.58,5.65)]
        upper = [(3,-.31,-.80,5.46,5.95),(8,-.44,-.13,5.54,6.10),
                 (12,-.51,.22,5.74,6.20),(16,-.53,.49,6.04,6.40)]
        bend = [(-7,.08,-3.59,5.46,5.53),(-3,.03,-2.30,5.45,5.59),
                (0,-.07,-1.77,5.39,5.59),(3,-.20,-2.21,5.46,6.03),(7,-.14,-3.28,5.54,6.34)]
    axis = _unit(np.subtract(elbow,wrist))
    up = _unit(np.subtract(shoulder,elbow))
    across = _unit(np.cross(axis,[0,-1,0]))
    back = np.cross(axis,across)
    _lining(f,wrist,axis,across,back,samurai)
    glove_faces = len(f.s.faces)
    _digits(f,female,samurai,wrist,axis,across,back)
    def barrel(org,z,measure):
        x = _unit(np.cross(z,[0,-1,0]))
        y = np.cross(z,x)
        sample = _section(measure)
        def point(a,h,r):
            cx,cy,w,d = sample(h)
            return org+z*h+x*(cx+(w+r)*sin(a))+y*(cy-(d+r)*cos(a))
        return point

    lower = barrel(wrist,axis,fore)
    length = 16.22 if female else 21.36
    def arm(a,t,r):
        z = -.32+length*t+.77*t**3*(1.-cos(a))
        turn = (1.03 if female else 1.20)+r
        if samurai:
            turn += .32*max(0.,cos(10*a))*min(1.,t*7)
        return lower(a,z,turn)
    cuff = 3 if samurai else 1 if mirror else 2
    f.shell(arm,[(0,-.39,1),(0,.06,1),(.026,.23,0),(.13,.13,1),
                 (.148,.38,cuff),(.27,.65,cuff),(.278,.87,1),(.296,.87,8),
                 (.304,.02,0),(.43,.03,0),(.52,.03,0),(.64,.03,0),
                 (.77,.03,0),(.92,.02,1),(.93,.21,0),(.99,.21,1),
                 (1,.04,1),(1,-.38,6),(.78,-.40,6),(.51,-.40,6),
                 (.37,-.40,6),(.24,-.4,6),(.12,-.40,6)],30 if samurai else 20,
            lambda a,j,m: (3 if j in (9,12) else 1 if cos(10*a)<0 else m)
            if samurai and 8<=j<=13 else 4 if not samurai and j==9 and (a<.2 or a>2.) else m)
    if samurai:
        for a in (0,.63,1.26,1.89,2.51):
            for t in (.37,.86):
                _stud(f,arm,a,t,.057,.021)
    else:
        # Long overlapping seam on the vambrace. Rivets at both borders.
        def seam(a,t,r):
            return arm(a,t,r+.19)
        f.plate(seam,[1.12,1.18,1.39,1.45],[.32,.43,.52,.64,.77,.92],
                lambda i,j: 0 if i!=1 else 8,.25)
        for a in (1.12,1.45):
            for t in (.36,.49,.62,.75,.875):
                _stud(f,seam,a,t,.052,.016,5 if mirror else 2)
    bicep = barrel(elbow,up,upper)
    def rerebrace(a,t,r):
        z = 5.78+8.96*t+1.05*cos(a)*(1.-t)+.65*sin(a)
        # Angle the inner lip down to clear the rib cage during forward swing.
        z -= (5.05 if female else 3.65)*t*max(0.,-sin(a))**1.75
        return bicep(a,z,(1.22 if female else 1.67)+r)
    f.shell(rerebrace,[(0,-.36,1),(0,.14,1),(.056,.21,0),(.22,.16,8),
                       (.24,0,1),(.26,.14,0),(.52,.15,8),(.54,0,1),
                       (.57,.14,0),(.84,.15,8),(.86,0,0),(1,0,1),
                       (1,-.36,6),(.62,-.36,6),(.29,-.36,6)],24,
            lambda a,j,m: 3 if samurai and j in (2,5,8) and cos(a*6)>0 else
            4 if abs(a)>1.92 and j in (2,8) else m)
    for a in (-.74,.05,.83,1.61,2.2):
        for t in (.14,.69):
            _stud(f,rerebrace,a,t,.052,.035,5 if mirror else 2)

    joint = barrel(elbow,_unit(axis+up),bend)
    def band(a,z,r):
        return joint(a,z,1.04+r)
    f.shell(band,[(-1.04,-.29,8),(-1.04,0,3 if samurai else 4),
                  (1.04,0,8),(1.04,-.29,6)],20)
    # Rigid couter covering the point of the elbow. The leading side
    # opens out as a flared double fan to shield the flexion crease.
    def couter(u,t,r):
        a = 2.87+1.47*u*(1-.14*t*t)
        z = (4.68-2.77*u*u)*t
        return joint(a,z,r+(1.48 if female else 2.18)+(1.-t*t)*(1.67-.75*u*u))
    f.plate(couter, np.linspace(-1,1,13),[-1,-.91,-.60,-.25,0,.25,.60,.91,1],
            lambda i,j: 2 if not samurai or j in (0,7) else 0,.38)
    def wing(u,t,r):
        a = 1.34+u*(.91-.33*abs(t))
        z = (.32+6.*max(0.,1.-u*u)**.68)*t
        fluted = 1.27*(1-abs(t))**3 + .36*(1.-u*u)
        return joint(a,z,1.55+fluted+r)
    if not samurai:
        f.plate(wing,[-1,-.94,-.76,-.52,-.22,0,.22,.52,.76,.94,1],
                [-1,-.91,-.52,-.14,0,.14,.52,.91,1],lambda i,j:2,.35)
        for t in (-.46,.46):
            _stud(f,wing,.54,t,.078,.083,5)
    else:
        _stud(f,couter,-.43,0,.29,.52,2)
        _stud(f,couter,-.43,0,.16,.31,1)
    pair = f.pair()
    # Restore the same quad diagonal as the underlying hand after reflection.
    # A shifted diagonal cuts into the skin at the sharply bent thumb web.
    start = len(f.s.uv)
    for i in range(len(f.s.faces),len(f.s.faces)+glove_faces):
        q = pair.faces[i]
        pair.faces[i] = q[-1:]+q[:-1]
        uv = pair.uv[start:start+4]
        pair.uv[start:start+4] = uv[-1:]+uv[:-1]
        start += 4
    return pair


def _lining(f,wrist,axis,outer,back,samurai):
    """A fitted glove open at the wrist, split into hand and wrist UV charts."""
    mesh = bpy.data.objects['Body'].data
    xyz = np.array([v.co[:] for v in mesh.vertices])
    frame = (xyz-wrist)@np.array([outer,back,axis]).T
    faces = np.array([p.vertices[:] for p in mesh.polygons])
    mask = (abs(frame[faces,:2]).max((1,2))<16)&(frame[faces,2].mean(1)<1.7)
    ids = np.unique(faces[mask])
    pts = {i:f.s.point(xyz[i]+np.array(mesh.vertices[int(i)].normal)*.15) for i in ids}
    uv = np.array([v.uv[:] for v in mesh.uv_layers.active.data]).reshape((-1,4,2))[mask]
    for chart in (False,True):
        select = (uv[:,:,1].mean(1)>.5)==chart
        paper = uv[select]*173.
        paper -= paper.min((0,1))
        f.charts.append((len(f.s.uv),*paper.max((0,1))))
        for face,tex in zip(faces[mask][select],paper):
            f.s.face([pts[i] for i in face],6 if samurai else 4,tex)


def _legs(female,height,samurai,mirror):
    f = _Forge()
    if female:
        knee,ankle = 44.7,12.5
        stations = [(10,16.69,-3.00,3.91,4.98),(13,16.74,-2.41,4.07,4.72),
                    (17,16.57,-2.13,4.64,5.23),(21,16.25,-1.87,5.37,5.90),
                    (26,15.59,-1.70,6.44,6.71),(31,15.38,-1.77,6.99,7.32),
                    (35,15.18,-2.02,6.95,7.15),(39,14.39,-2.68,6.81,6.71),
                    (42,13.47,-3.87,6.89,6.81),(45,12.63,-4.91,6.97,6.94),
                    (49,11.87,-5.30,7.08,7.47),(54,11.55,-5.54,7.24,8.13),
                    (59,11.19,-5.67,7.74,8.85),(63,10.80,-5.71,8.43,9.17),
                    (68,10.31,-5.26,9.18,9.58),(71,10.,-4.35,9.52,10.29)]
    else:
        knee,ankle = 50.9,13.2
        stations = [(10,20.05,-1.55,4.37,6.17),(13,19.77,-.92,4.30,5.68),
                    (17,19.26,-.54,4.76,5.63),(22,18.60,-.23,5.54,5.92),
                    (28,17.86,.07,6.58,6.61),(33,17.40,.31,7.38,7.38),
                    (37,17.21,.37,7.60,7.73),(41,16.99,.19,7.39,7.75),
                    (46,16.22,-.50,6.92,7.59),(49,15.41,-1.21,6.86,7.57),
                    (53,14.26,-2.40,7.05,7.55),(57,13.49,-2.98,7.46,7.79),
                    (61,12.97,-3.14,8.00,8.31),(67,12.46,-3.27,8.86,9.34),
                    (71,11.96,-3.23,9.28,9.79),(75,11.36,-3.07,9.59,10.09)]
    sample = _section(stations)
    def wrap(a,z,r):
        x,y,w,d = sample(z)
        return (x+(w+r)*sin(a), y-(d+r)*cos(a), z)

    def shin(a,t,r):
        # Sweep the foot of each greave down at both ankle bones.
        z = ankle+(knee-3.75-ankle)*t-.55*cos(a)*(1-t)-1.81*max(0.,-cos(a))*t**4
        flute = .36*max(0.,cos(a*9)) if samurai else .76*max(0.,1-abs(a)*2.3)
        return wrap(a,z,1.17+flute+r+.94*t**4*max(0.,-cos(a)))
    rings = [(0,-.38,1),(0,.17,1),(.023,.22,0),(.055,.05,0),
             (.17,.02,1),(.181,.32,4),(.24,.32,1),(.25,.01,0),
             (.41,0,0),(.56,0,0),(.70,0,1),(.711,.32,4),(.77,.32,1),(.781,.00,0),
             (.92,.03,0),(.96,.02,1),(1,.22,1),(1,-.40,6),
             (.81,-.41,6),(.65,-.41,6),(.46,-.41,6),(.29,-.41,6),(.14,-.41,6)]
    def finish(a,j,m):
        if j>16:
            return m
        if j in (4,5,6,10,11,12) and (samurai or abs(a)>.95):
            return 3 if samurai and m==4 else m
        if abs(a)>1.77:
            return 6 if samurai else 7
        if samurai and j in (1,15):
            return 2
        return 1 if samurai and cos(9*a)<0. else 0
    def greave(a,t,r):
        if not samurai and .16<t<.8 and abs(a)<1.:
            r = min(r,.025)
        return shin(a,t,r)
    f.shell(greave,rings,36 if samurai else 24,finish)
    for t in (.21,.74):
        def buckle(a,h,r):
            return shin(a,h,r+.32)
        for side in (-1,1):
            _stud(f,buckle,side*1.21,t,.069,.017,2 if samurai else 5)
        if samurai:
            for side in (-1,1):
                def tie(u,v,r):
                    return shin(.67+.38*u,t+.03*side*u+.009*v,r+.46+.08*side)
                f.plate(tie,[-1,-.5,0,.5,1],[-1,0,1],lambda i,j:8,.22)
            _stud(f,lambda a,y,r:shin(a,y,.52+r),.67,t,.12,.02)
        else:
            _stud(f,buckle,1.70,t,.068,.016,5)
    def thigh(a,t,r):
        inside = max(0.,-sin(a))
        lo = knee+3.42+1.83*max(0.,-cos(a))
        hi = .436*height-8.00*inside**2-2.34*max(0.,-cos(a))
        z = lo+(hi-lo)*t
        return wrap(a,z,1.24+r+.32*max(0.,cos(a)))
    if samurai:
        # Four stepped courses of lames. The crossed ties repeat the ivory
        # and red lacing of the suspended skirt.
        def course(a,t,r):
            return thigh(a,t,r+.115*cos(10*a))
        shell = [(0,-.36,1)]
        for k in range(4):
            t=k*.25
            shell.extend([(t,.17,2),(t+.024,.36,0),(t+.13,.25,0),
                          (t+.206,.14,0),(t+.228,.09,8)])
        shell.extend([(1,.08,1),(1,-.34,6),(.8,-.34,6),(.55,-.34,6),
                      (.33,-.34,6),(.16,-.34,6)])
        def finish(a,j,m):
            if not (1<=j<=20):
                return m
            if abs(a)>1.78:
                return 6 if j%5!=3 else 8
            if cos(10*a)<-.5:
                return 1
            return m
        f.shell(course,shell,30,finish)
        for row in range(4):
            for a in (-1.257,-.628,0,.628,1.257):
                for sign in (-1,1):
                    def bind(u,t,r):
                        return course(a+.036*u+.105*t*sign,.13+.25*row+.059*t,
                                      r+.38-.085*t+.064*sign)
                    f.plate(bind,[-1,1],[-1,1],lambda i,j:5 if row==1 else 3,.20)
    else:
        def finish(a,j,m):
            if j>12:
                return m
            if abs(a)>1.94:
                return 4 if j in (2,9) else 6
            if abs(a)>1.59:
                return 8
            return m
        f.shell(thigh,[(0,-.40,1),(0,.14,1),(.036,.18,0),(.15,0,0),(.31,0,1),
                       (.326,.16,8),(.34,.04,0),(.51,.02,0),(.71,.03,0),
                       (.80,.06,0),(.91,.08,0),(.96,.06,1),(1,.21,1),
                       (1,-.36,6),(.76,-.36,6),(.53,-.36,6),(.33,-.36,6),(.16,-.36,6)],24,finish)
        for a in (1.49,1.72):
            for t in (.09,.29,.46,.65,.84,.94):
                _stud(f,thigh,a,t,.039,.017,5 if mirror else 2)
    # Poleyn on a separate band at the knee hinge.
    def strap(a,z,r):
        return wrap(a,knee+z,r+1.44+1.38*max(0.,-cos(a)))
    f.shell(strap,[(-1.41,-.27,8),(-1.41,0,3 if samurai else 4),
                   (1.41,0,8),(1.41,-.27,6)],20)
    def cup(u,t,r):
        a = u*(1.65-.29*t*t)
        z = knee+t*(5.35-2.78*abs(u)**1.65)
        return wrap(a,z,r+1.97+(1.-t*t)*(1.92-.93*u*u)+.23*(1-abs(u)))
    f.plate(cup,np.linspace(-1,1,15),[-1,-.92,-.73,-.42,-.14,0,.14,.42,.73,.92,1],
            lambda i,j: 2 if not samurai or j in (0,9) else 0,.4)
    if samurai:
        for a in (-.68,0,.68):
            _stud(f,cup,a,0,.055,.134)
    else:
        def fan(u,t,r):
            w = (1-u*u)**.63
            z = knee+t*(.79+6.63*w)
            a = 1.62+.66*u+.13*abs(t)
            ridge = 1.33*(1-abs(t))**3+.39*w
            return wrap(a,z,2.12+ridge+r)
        f.plate(fan,[-1,-.94,-.71,-.37,0,.37,.71,.94,1],
                [-1,-.92,-.57,-.12,0,.12,.57,.92,1],lambda i,j:2,.39)
        for t in (-.24,.24):
            _stud(f,fan,.18,t,.092,.075,5)
        _stud(f,cup,-.82,0,.042,.11,5)
    return f.pair()


def _feet(female,samurai):
    f = _Forge()
    # The collar ends below the greave so either slot can be worn alone.
    if female:
        stations = [(0,17.15,-9.68,5.80,11.83), (1.8,17.15,-9.68,5.80,11.83),
                    (3,17.15,-9.46,5.61,11.57),(4,17.14,-8.00,5.16,10.06),
                    (5,17.06,-6.25,4.60,8.31),(6,16.95,-5.16,4.41,7.23),
                    (8,16.76,-3.76,4.12,5.78),(10,16.69,-3.,3.93,5.03),
                    (12,16.74,-2.56,4.,4.76)]
        top = 11.38
    else:
        stations = [(0,20.32,-8.74,6.13,13.84),(2,20.32,-8.74,6.13,13.84),
                    (3,20.20,-8.20,6.,13.45),(4,20.10,-7.12,5.63,12.39),
                    (5,20.12,-5.69,5.35,10.96),(6,20.13,-4.5,5.12,9.72),
                    (8,20.11,-2.75,4.64,7.58),(10,20.05,-1.55,4.41,6.23),
                    (12,19.88,-1.07,4.32,5.83)]
        top = 12.06
    sample = _section(stations)
    def shoe(a,z,lift):
        x,y,w,d = sample(z)
        toe = max(0.,min(1.,(8.5-z)/5.))
        # A blunt toe, gently displaced toward the big toe, and a narrow heel.
        def square(v):
            return copysign(abs(v)**(1.-.357*toe),v)
        r = 1.11+lift
        front = max(0.,cos(a))
        x += -.91*toe*front**4
        if samurai:
            # The tabi seam divides the big toe from the four smaller toes.
            notch = max(0.,1-abs(a+.224)*5.3)
            y -= toe*front**6*(1.73-1.54*notch)
        else:
            y -= (1.32*front**6+1.76*front**17)*toe
        width = w*(1.-.19*toe*max(0.,-cos(a)))+r
        return (x+square(sin(a))*width, y-square(cos(a))*(d+r), z)

    upper = 6 if samurai else 7
    rings = [(-1.28,-.33,8),(-1.28,.04,8),(-.98,.32,4 if samurai else 8),
             (-.11,.32,2 if samurai else 8),(.29,.39,4 if samurai else 7),
             (.62,.12,upper),(1.9,.06,upper),(3.,.03,upper),(4.,.04,upper),
             (5.,.08,upper),(6.,.08,upper),(7.,.06,upper),(8.,.03,upper),
             (9.,.04,upper),(top-1.09,0,upper),(top-.68,.18,3 if samurai else 7),
             (top,.16,8),(top,-.37,6),(top-1.82,-.39,6),(8,-.35,6),(7,-.30,6),
             (6,-.25,6),(5,-.25,6),(4,-.39,6),(3,-.39,6),(1,-.39,6)]
    f.shell(shoe,rings,28,lambda a,j,m: 8 if samurai and -.45<a<0 and j in (6,7) else m)
    if samurai:
        for side in (-1,1):
            def cord(u,t,r):
                a = -.217*(1.-t)+side*1.74*t+.071*u*cos(t*2.88)
                h = 3.10+3.63*sin(t*2.88)-u*.35*side
                return shoe(a,h,r+.36+.14*(1.-abs(u)))
            f.plate(cord,[-1,0,1],np.linspace(0,1,14),lambda i,j:4,.29)
    else:
        def ankle(u,t,r):
            a = u*(1.93-.57*t)
            z = 1.82+8.87*max(0.,cos(a))**1.33
            return shoe(a,z+(top+.09-z)*t,.33+r)
        f.plate(ankle,np.linspace(-1,1,19),[0,.095,.27,.44,.62,.81,1],
                lambda i,j:1 if j==0 else 0,.28)
        for side in (-1,1):
            _stud(f,ankle,side*.83,.17,.043,.047,5)
    return f.pair()


def limbs(profile,height,style):
    """Return independently skinnable paired gauntlets, leg defenses and footwear."""
    female = profile=='Female'
    samurai = style=='Samurai'
    mirror = style=='Mirror'
    return {'Hands':_hands(female,samurai,mirror),
            'Legs':_legs(female,height,samurai,mirror),'Feet':_feet(female,samurai)}
