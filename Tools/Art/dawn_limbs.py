"""Dawnwarden limb pieces in the hm08 rest pose, centimeters.

Station measurements describe the outside of the trail clothes, before the
allowances for the leather backing, plate gauge and raised ornament. Sweep
from the wrist toward the elbow, and from the ground toward the hip.
"""
from math import sin, cos, pi, sqrt, copysign
import numpy as np
import wardrobe


class _Forge:
    """Build the left piece and its flat UV charts, then reflect the pair."""

    def __init__(self):
        self.s = wardrobe.Surface()
        self.charts = []

    def strip(self, rows, color, wrap=False):
        s = self.s
        if wrap:
            rows = [row + [row[0]] for row in rows]
        p = np.array([[s.xyz[i] for i in row] for row in rows])
        u = np.r_[0., np.linalg.norm(np.diff(p, axis=1), axis=2).mean(0).cumsum()]
        v = np.r_[0., np.linalg.norm(np.diff(p, axis=0), axis=2).mean(1).cumsum()]
        self.charts.append((len(s.uv), u[-1], v[-1]))
        for j, (low, high) in enumerate(zip(rows, rows[1:])):
            for i in range(len(low)-1):
                ids = [low[i], low[i+1], high[i+1], high[i]]
                s.face(ids, color(i,j), [(u[i],v[j]), (u[i+1],v[j]),
                                         (u[i+1],v[j+1]), (u[i],v[j+1])])

    def shell(self, point, rings, n, accent=None):
        """Continuous turnbacks. Each row specifies the material above it."""
        a = [(2*i/n-1)*pi for i in range(n)]
        rows = [[self.s.point(point(t, z, lift)) for t in a]
                for z, lift, _ in rings]
        def slot(i,j):
            mat = rings[j][2]
            return accent(a[i]+pi/n, j, mat) if accent else mat
        self.strip(rows+[rows[0]], slot, True)

    def plate(self, point, cols, rows, color, depth=.38):
        """A curved sheet, closed at its four edges."""
        def grid(lift):
            return [[self.s.point(point(x,y,lift)) for x in cols] for y in rows]
        face, back = grid(0), grid(-depth)
        self.strip(face, color)
        self.strip(back[::-1], lambda i,j: 6)
        def border(sheet):
            return (sheet[0][:-1]+[r[-1] for r in sheet[:-1]]+
                    sheet[-1][:0:-1]+[r[0] for r in sheet[:0:-1]])
        self.strip([border(back), border(face)], lambda i,j: 1, True)

    def stamp(self, point, x, y, w, h, kind='stone'):
        """A flush rivet, a pointed inlay or a cut stone in a stepped bezel."""
        if kind == 'stone':
            rings = [(1.,-.08,2), (1.,.16,2), (.79,.31,6), (.69,.30,5), (.45,.61,5)]
        elif kind == 'rivet':
            rings = [(1.,-.11,6), (1.,.09,2), (.69,.28,2)]
        else:
            rings = [(1.,-.05,kind), (1.,.10,kind), (.71,.24,kind)]
        n = 6 if kind == 'rivet' else 4
        shape = np.array([(cos(2*pi*i/n), sin(2*pi*i/n)) for i in range(n)])
        s = self.s
        grid = [[s.point(point(x+w*u*r, y+h*v*r, lift)) for u,v in shape]
                for r,lift,_ in rings]
        self.strip(grid, lambda i,j: rings[j][2], True)
        for k in (0,-1):
            r,lift,mat = rings[k]
            pole = s.point(point(x,y,lift+(.11 if k else 0.)))
            # Use physical dimensions even when x and y are surface parameters.
            xyz = np.array([s.xyz[i] for i in grid[k]])
            span = .5*np.linalg.norm(xyz[:n//2]-xyz[n//2:], axis=1)[[0,n//4]]
            uv = shape*span*(1, 1 if k else -1)+span
            self.charts.append((len(s.uv), *list(2*span)))
            for i in range(n):
                j = (i+(1 if k else -1)) % n
                s.face([pole,grid[k][i],grid[k][j]], mat if k else 6,
                       [span,uv[i],uv[j]])

    def pair(self):
        # Pack the charts into shelves. Each half occupies a separate UV island set.
        s = self.s
        uv = np.array(s.uv)
        charts = [(a, b, w, h) for (a,w,h), b in zip(self.charts,
                  [item[0] for item in self.charts[1:]] + [len(uv)])]
        pad = .27
        width = max(max(c[2] for c in charts), sqrt(sum(w*h for _,_,w,h in charts)*.59))
        x = y = top = 0.
        for a,b,w,h in sorted(charts, key=lambda c:-c[3]):
            if x+w > width:
                x,y = 0.,top+pad
            uv[a:b] += (x+pad, y+pad)
            x += w+pad
            top = max(top, y+h)
        uv /= (2*(width+2*pad), top+2*pad)
        out = wardrobe.Surface()
        for side in (1,-1):
            offset = len(out.xyz)
            for x,y,z in s.xyz:
                out.point((side*x,y,z))
            start = 0
            for ids,slot in zip(s.faces,s.slots):
                tex = uv[start:start+len(ids)].copy()
                if side < 0:
                    tex[:,0] = 1-tex[:,0]
                out.face([i+offset for i in ids[::side]],slot,list(tex[::side]))
                start += len(ids)
        return out


def _section(stations):
    z,*fields = np.array(stations).T
    def sample(t):
        return (np.interp(t,z,col) for col in fields)
    return sample


def _hands(female):
    f = _Forge()
    if female:
        wrist,elbow = (41.98,-15.90,97.07),(31.05,-2.46,109.05)
        sections = [(0,-.10,.01,1.74,2.38),(3,-.01,.10,2.16,2.41),
                    (6.0,-.04,.28,4.11,4.07),(8,-.05,.33,4.56,4.44),
                    (14,-.26,.35,4.84,4.66),(19,-.31,.21,5.02,4.88)]
    else:
        wrist,elbow = (48.68,-20.76,106.09),(35.22,-1.56,118.96)
        sections = [(0,-.10,0,2.16,2.87),(4,-.02,-.11,2.70,2.98),
                    (9.4,0,-.15,4.85,4.95),(12,-.06,-.20,5.36,5.12),
                    (17,-.22,-.46,5.54,5.30),(24,-.06,-1.15,5.58,5.65)]
    axis = np.subtract(elbow,wrist)
    axis /= np.linalg.norm(axis)
    across = np.cross(axis,[0,-1,0])
    across /= np.linalg.norm(across)
    back = np.cross(axis,across)
    sample = _section(sections)
    length = 16.6 if female else 20.5
    def wrap(a,t,lift):
        z = .45+t*length+max(0.,1-abs(a)*.77)*2.4*t*t
        cx,cy,rx,ry = sample(z)
        r = 1.08+lift+.46*max(0.,1-abs(a)*1.5)
        u,v = sin(a+.60)*(rx+r), -cos(a+.60)*(ry+r)
        return wrist+axis*z+across*(cx+u)+back*(cy+v)

    # Rolled edges, narrow gold piping and two leather closures on the inside.
    f.shell(wrap, [(0,-.48,1),(0,.14,1),(.014,.32,2),(.061,.32,1),
                   (.075,0,0),(.153,0,2),(.174,.10,0),(.30,0,0),
                   (.46,0,0),(.59,0,0),(.77,0,0),(.837,0,2),(.853,.08,0),
                   (.91,.09,1),(.936,.41,2),(.983,.51,1),(1,.32,1),
                   (1,-.40,6),(.77,-.48,6),(.57,-.48,6),(.46,-.48,6),
                   (.32,-.48,6),(.15,-.48,6)],24,
            lambda a,j,m: 4 if abs(a)>1.35 and j in (6,10) else m)
    # The raised forearm leaf follows the turned cut of the upper cuff.
    def leaf(u,t,lift):
        a = u*(.73+.52*t)
        h = .126+.10*abs(u)+t*(.79-.21*abs(u))
        bevel = min(1.,(1-abs(u))*8,t*24,(1-t)*24)
        return wrap(a,h,lift+.25+.29*bevel+.19*(1-abs(u)))
    coords = [-1,-.91,-.84,-.59,-.32,-.09,0,.09,.32,.59,.84,.91,1]
    f.plate(leaf, coords, [0,.034,.071,.25,.45,.61,.75,.93,.97,1],
            lambda i,j: 1 if i in (0,11) or j in (0,8) else
                        2 if i in (1,10) or j in (1,7) else 0, .32)
    f.stamp(leaf,0,.54,.316,.167)
    f.stamp(leaf,0,.257,.082,.115,2)
    f.stamp(leaf,0,.815,.077,.095,2)
    for side in (-1,1):
        for y in (.18,.81):
            f.stamp(leaf,side*.67,y,.060,.032,'rivet')
        for t in (.232,.802):
            f.stamp(wrap,side*1.64,t,.083,.024,'rivet')

    # Two interlocking metacarpal scales end just before the knuckles.
    size = .834 if female else 1.
    def knuckle(u,t,lift):
        z = -9.4+t*10.1+.90*abs(u)*(1-t)
        v = u*(4.20-1.46*t)-.46
        depth = 2.89+.15*z-.057*v*v-.18*abs(u)
        return wrist+size*(axis*z+back*v+across*(depth+lift))
    for low,high in ((0,.49),(.49,1)):
        def scale(u,t,lift):
            y = low+(high-low)*t+.057*abs(u)
            return knuckle(u,y,lift+.27*(1-t))
        f.plate(scale,[-1,-.92,-.65,-.34,0,.34,.65,.92,1],[0,.055,.145,.56,1],
                lambda i,j: 1 if i in (0,7) or j==0 else 2 if j==1 else 0, .30)
    f.stamp(knuckle,0,.736,.32,.159,2)
    return f.pair()


def _legs(female, height):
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
                    (68,10.31,-5.26,9.18,9.58)]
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

    def shin(a,t,lift):
        z = ankle+(knee-4.1-ankle)*t+max(0.,cos(a))*(1.2*t-.87)-2.25*t**3*max(0.,-cos(a))**2
        return wrap(a,z,1.19+lift+.60*max(0.,1-abs(a))+.79*t**5*max(0.,-cos(a))**2)
    f.shell(shin, [(0,-.46,1),(0,.15,1),(.012,.36,2),(.048,.25,1),
                   (.058,0,0),(.181,0,4),(.196,.09,4),(.26,.09,0),(.27,0,0),
                   (.42,0,0),(.56,0,0),(.70,0,4),(.71,.09,4),(.775,.09,0),
                   (.785,0,0),(.906,0,1),(.928,.26,2),(.971,.26,1),
                   (1,.17,1),(1,-.48,6),(.79,-.38,6),(.68,-.38,6),(.56,-.38,6),
                   (.43,-.38,6),(.324,-.38,6),(.20,-.38,6),(.10,-.38,6)],24)

    def ridge(u,t,lift):
        a = u*(.70+.68*t)
        y = .032+.137*abs(u)+t*(.951-.25*abs(u))
        bevel = min(1.,(1-abs(u))*9,t*25,(1-t)*25)
        return shin(a,y,lift+.28+.32*bevel+.54*max(0.,1-abs(u)*2.6))
    f.plate(ridge, [-1,-.93,-.879,-.63,-.37,-.15,0,.15,.37,.63,.879,.93,1],
            [0,.024,.046,.19,.35,.50,.664,.76,.835,.94,.968,1],
            lambda i,j: 1 if i in (0,11) or j in (0,10) else
                        2 if i in (1,10) or j in (1,9) else
                        1 if i in (5,6) else 0, .37)
    for side in (-1,1):
        f.stamp(ridge,side*.275,.65,.075,.22,2)
        for t in (.20,.81):
            f.stamp(ridge,side*.72,t,.056,.020,'rivet')
            f.stamp(shin,side*1.67,.228 if t<.5 else .742,.073,.017,'rivet')

    # The top edge of each cuisse slopes below the inner thigh. A stiff
    # outside wing carries the upper binding and clears the hanging tassets.
    def thigh(a,t,lift):
        inside = max(0.,-sin(a))
        lo = knee+4.05+1.50*max(0.,-cos(a))
        hi = .419*height-6.70*inside**2-1.68*max(0.,-cos(a))
        z = lo+(hi-lo)*t
        return wrap(a,z,1.35+lift+.37*max(0.,1-abs(a)))
    f.shell(thigh, [(0,-.48,1),(0,.14,1),(.035,.30,2),(.082,.33,1),(.11,0,0),
                    (.30,0,0),(.50,0,0),(.676,0,0),(.78,0,2),(.802,.07,0),
                    (.89,0,1),(.924,.18,2),(.982,.18,1),(1,.08,1),(1,-.47,6),
                    (.79,-.47,6),(.59,-.47,6),(.36,-.47,6),(.17,-.47,6)],
            24, lambda a,j,m: (4 if abs(a)>1.83 and j in (4,7) else m))
    def wing(u,t,lift):
        a = .34+u*(1.26+.18*t)
        y = .045+.29*abs(u)+t*(.875-.37*abs(u))
        bevel = min(1.,(1-abs(u))*9,t*23,(1-t)*23)
        return thigh(a,y,lift+.29+.29*bevel+.20*(1-abs(u)))
    f.plate(wing,[-1,-.94,-.76,-.55,-.30,-.09,0,.09,.30,.55,.76,.94,1],
            [0,.041,.095,.28,.49,.69,.887,.951,1],
            lambda i,j: 1 if i in (0,11) or j in (0,7) else
                        2 if j in (1,6) else 0, .33)
    f.stamp(wing,0,.53,.12,.30,2)
    for side in (-1,1):
        for t in (.24,.77):
            f.stamp(wing,side*.80,t,.045,.048,'rivet')

    # Independent poleyn and backing strap leave the back of the joint flexible.
    def strap(a,t,lift):
        return wrap(a,knee+t,1.49+lift+1.39*max(0.,-cos(a)))
    f.shell(strap,[(-2.,-.40,1),(-2.,0,4),(-1.7,.05,4),(1.7,.05,4),
                   (2.,0,1),(2.,-.40,6),(0.,-.40,6)],20)
    def guard(u,t,lift):
        w = abs(u)
        a = u*(1.64-.43*abs(t)**1.8)
        z = knee+t*(8.21-4.61*w**1.4)
        bevel = min(1.,(1-w)*10,(1-abs(t))*9)
        r = 2.12+.27*bevel+(1.-abs(t))*(1.73-.82*w)+lift
        return wrap(a,z,r)
    f.plate(guard, [-1,-.94,-.85,-.68,-.49,-.28,-.15,0,.15,.28,.49,.68,.85,.94,1],
            [-1,-.901,-.808,-.58,-.31,0,.31,.58,.808,.901,1],
            lambda i,j: 1 if i in (0,13) or j in (0,9) else
                        2 if i in (1,12) or j in (1,8) else 0, .52)
    f.stamp(guard,0,0,.149,.467)
    for side in (-1,1):
        f.stamp(guard,side*.30,0,.155,.108,2)
        f.stamp(guard,side*.73,0,.046,.105,'rivet')
    return f.pair()


def _feet(female):
    f = _Forge()
    # Same stations as the stack of lames across the instep. The final
    # neck ends below the greave so either slot can be worn independently.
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
        y -= .86*toe*front**10
        width = w*(1.-.19*toe*max(0.,-cos(a)))+r
        return (x+square(sin(a))*width, y-square(cos(a))*(d+r), z)

    rings = [(-1.28,-.33,6),(-1.28,.04,6),(-.98,.32,6),(-.03,.32,2),
             (.35,.29,1),(.57,.10,0),(1.88,.10,0),(2.83,.02,0),
             (3.45,.04,1),(3.73,.23,2),(3.95,.24,6),(4.09,.03,0)]
    for z in (4.76,5.91,7.29,8.83):
        rings.extend([(z,.08,1),(z+.27,.32,1),(z+.37,.18,6),(z+.45,.00,0)])
    rings.extend([(top-1.40,.0,1),(top-1.08,.21,2),(top-.31,.21,1),
                  (top,.08,1),(top,-.39,6),(top-1.80,-.39,6),(8,-.39,6),(7,-.30,6),
                  (6,-.25,6),(5.5,-.22,6),(5,-.25,6),(4,-.39,6),(3,-.39,6),(1,-.39,6)])
    f.shell(shoe,rings,28,lambda a,j,m: 4 if abs(a)>1.47 and 11<=j<=27 else m)
    # Small raised chevron at the toe, two brass pivots and a collar stone.
    def toe(a,z,lift):
        return shoe(a,z,lift+.21)
    f.stamp(toe,0,2.13,.224,1.09,2)
    f.stamp(shoe,0,top-1.64,.235,1.08)
    for side in (-1,1):
        for z in (2.11,6.08,9.01):
            f.stamp(shoe,side*1.71,z,.081,.49,'rivet')
    return f.pair()


def limbs(profile, height):
    """Return three independent, mirrored equipment surfaces."""
    female = profile == 'Female'
    return {'Hands': _hands(female), 'Legs': _legs(female, height), 'Feet': _feet(female)}
