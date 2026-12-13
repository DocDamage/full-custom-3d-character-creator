"""Dawnwarden open sallet and articulated shoulder plates.

Coordinates are percentages of rest height. Each turned edge, setting and
flute has a separate UV island and follows the curvature of the parent plate.
"""
from math import cos, sin, pi, sqrt
import numpy as np
import wardrobe


BLUE, SILVER, GOLD, WINE, HIDE, JEWEL, LINING = range(7)


class Forge:
    """Lay out swept sections with an arc-length UV chart per strip."""

    def __init__(self, scale):
        self.s, self.scale, self.charts = wardrobe.Surface(), scale, []
        self.side = 1

    def strip(self, rows, material, closed=False, caps=False, flip=False):
        p = np.asarray(rows, float)
        p[:, :, 0] *= self.side
        ids = [[self.s.point(q * self.scale) for q in row] for row in p]
        if closed:
            p = np.concatenate((p, p[:, :1]), axis=1)
            for row in ids:
                row.append(row[0])
        u = np.r_[0, np.linalg.norm(np.diff(p, axis=1), axis=2).mean(0)].cumsum()
        v = np.r_[0, np.linalg.norm(np.diff(p, axis=0), axis=2).mean(1)].cumsum()
        start = len(self.s.uv)
        rev = (self.side < 0) != flip

        def face(idx, slot, uv):
            self.s.face(idx[::-1] if rev else idx, slot, uv[::-1] if rev else uv)

        for j in range(len(v)-1):
            for i in range(len(u)-1):
                slot = material(i, j) if callable(material) else material[j]
                face([ids[j][i], ids[j][i+1], ids[j+1][i+1], ids[j+1][i]], slot,
                     [(u[i], v[j]), (u[i+1], v[j]), (u[i+1], v[j+1]), (u[i], v[j+1])])
        self.charts.append((start, len(self.s.uv), u[-1], v[-1]))
        if caps:
            for k, slot in zip((0, -1), caps):
                if slot is None:
                    continue
                start = len(self.s.uv)
                center = self.s.point(p[k, :-1].mean(0)*self.scale)
                r = u[-1]/(2*pi)
                uv = [(r*(1+cos(2*pi*t/u[-1])), r*(1+sin(2*pi*t/u[-1]))) for t in u]
                for i in range(len(u)-1):
                    a, b = (i+1, i) if k == 0 else (i, i+1)
                    face([center, ids[k][a], ids[k][b]], slot, [(r, r), uv[a], uv[b]])
                self.charts.append((start, len(self.s.uv), 2*r, 2*r))

    def finish(self):
        # Shelf pack, with a gutter on every side of each chart.
        gap = .15
        width = max(max(w+2*gap for _, _, w, _ in self.charts),
                    1.12*sqrt(sum((w+2*gap)*(h+2*gap) for _, _, w, h in self.charts)))
        uv = np.asarray(self.s.uv)
        x = y = line = 0.
        for a, b, w, h in sorted(self.charts, key=lambda item: -item[3]):
            if x+w+2*gap > width:
                y += line
                x = line = 0.
            uv[a:b] += (x+gap, y+gap)
            x += w+2*gap
            line = max(line, h+2*gap)
        self.s.uv = (uv/max(width, y+line)).tolist()
        return self.s


def jewel(f, at, rx, rz, roundel=False):
    """Bezel and cut stone. at(u,v,lift) is the local face of the metal."""
    count = 12 if roundel else 4
    rows = [[at(rx*r*cos(i*2*pi/count), rz*r*sin(i*2*pi/count), d)
             for i in range(count)] for r, d in
            [(1., -.46), (1., .10), (.9, .22), (.72, .22), (.62, .14),
             (.53, .24), (.25, .42)]]
    f.strip(rows, [LINING, GOLD, SILVER if roundel else GOLD, BLUE, GOLD, JEWEL],
            True, (None, JEWEL))


def quill(f, at, tip, width, slot):
    """An embossed, two-facet ray sweeping out from the central setting."""
    x, z = tip
    l = sqrt(x*x+z*z)
    rows = []
    for t, w in [(0, .18), (.22, .96), (.37, 1.), (.76, .50), (1, .035)]:
        rows.append([at(x*t-z/l*u*w*width, z*t+x/l*u*w*width, d*w)
                     for u, d in [(-1, -.06), (-.76, .09), (0, .22), (.76, .09),
                                  (1, -.06), (0, -.21)]])
    f.strip(rows, [slot]*4, True, (slot, slot), flip=True)


def _sallet(f, female):
    # Profile of the shell from the rolled nape up to the finial.
    levels = [87, 89, 92, 94.6, 96, 97.8, 99, 100, 100.65, 101, 101.20]
    widths = [4.9, 5.1, 5.38, 5.36, 5.06, 4.61, 4.03, 3.18, 2.25, 1.38, .44]
    depths = [6.47, 6.58, 6.71, 6.81, 6.69, 6.23, 5.49, 4.37, 3.07, 1.93, .64]
    cy = -2.79 if female else -2.93

    def dome(a, z, d=0):
        rx = np.interp(z, levels, widths)
        ry = np.interp(z, levels, depths)
        return (sin(a)*(rx+d), cy-cos(a)*(ry+d), z)

    def edge(a):
        return np.interp(abs(a)*180/pi,
                         [0, 18, 27, 36, 45, 54, 63, 72, 90, 117, 144, 180],
                         [94.54, 95.05, 95.18, 95.13, 94.81, 94.1,
                          92.6, 90.68, 89.95, 89.63, 88.93, 88.17])

    angles = np.arange(-20, 20)*pi/20
    bars = [(.16, -.40), (.0, -.29), (0, .04), (.075, .19), (.21, .20),
            (.28, .08), (.63, .06), (.72, .17), (.83, .15), (.91, .0)]
    rows = [[dome(a, edge(a)+dz, d) for a in angles] for dz, d in bars]
    mats = [LINING, HIDE, GOLD, GOLD, SILVER, BLUE, GOLD, GOLD, BLUE]
    for t in [.28, .54, .79, 1.]:
        rows.append([dome(a, (edge(a)+.91)*(1-t)+96.44*t) for a in angles])
        mats.append(BLUE)
    for z in [97.28, 98, 98.78, 99.4, 100., 100.65, 101., 101.2]:
        rows.append([dome(a, z) for a in angles])
        mats.append(BLUE)
    f.strip(rows, mats, True, (None, BLUE))

    # A raised comb running uninterrupted from the brow to the nape.
    rows = []
    for a in np.linspace(.16, pi+.84, 25):
        z = 94.95+6.26*sin(a)
        depth = np.interp(z, levels, depths)
        y = cy - (depth if a < pi/2 else -depth)
        if abs(a-pi/2) < .18:
            y = cy-8.22*cos(a)
        row = []
        for x, d in [(-.86, -.23), (-.77, .07), (-.61, .11), (-.50, .31),
                     (0., .46), (.50, .31), (.61, .11), (.77, .07), (.86, -.23)]:
            row.append((x, y-cos(a)*d, z+sin(a)*d))
        rows.append(row)
    f.strip(rows, lambda i, j: [SILVER, GOLD, BLUE, GOLD, GOLD, BLUE, GOLD, SILVER][i])

    def brow(x, z, d):
        z += 96.62
        rx, ry = (np.interp(z, levels, data) for data in (widths, depths))
        return (x, cy-ry*sqrt(max(.02, 1-(x/rx)**2))-.22-d, z)

    for side in (1, -1):
        f.side = side
        for tip, width, metal in [((1.84, 3), .31, GOLD), ((3.08, 2.15), .31, SILVER),
                                  ((3.86, .85), .36, GOLD), ((3.9, -.56), .25, GOLD)]:
            quill(f, brow, tip, width, metal)
        _cheek(f, cy)
    f.side = 1
    jewel(f, lambda x, z, d: brow(x, z, d+.31), 1.22, 2.38)
    _plume(f, cy)


def _cheek(f, cy):
    # Straight-cut lower jaw, swept eye opening and overlapping temple plate.
    # Each section describes leading corner, cheek ridge, and ear hinge.
    sections = [
        ((2.42, -8.01, 87.23), (2.59, -7.86, 87.32), (2.75, -7.7, 87.48)),
        ((2.50, -8.31, 87.59), (3.12, -7.63, 87.9), (3.69, -6.26, 88.19)),
        ((2.72, -8.55, 88.34), (3.91, -7.25, 88.86), (5.05, -4.60, 89.36)),
        ((2.86, -8.72, 90.09), (4.64, -7.31, 90.2), (5.82, -3.51, 90.34)),
        ((2.55, -8.96, 91.52), (4.88, -7.04, 91.36), (5.9, -2.60, 91.32)),
        ((3.58, -8.07, 92.42), (4.91, -6.63, 92.57), (5.68, -2.45, 92.67)),
        ((3.87, -7.94, 94.51), (5.03, -6.49, 94.23), (5.65, -2.5, 94.09)),
        ((3.5, -7.62, 95.42), (4.72, -6.13, 95.19), (5.19, -2.61, 94.86))]
    rim = [(-1., -.20), (-1., 0), (-.92, .10), (-.79, .08), (-.72, .0),
           (-.17, .06), (-.07, .13), (.0, .24), (.08, .15), (.20, .03),
           (.76, -.035), (.85, .06), (.96, .07), (1, 0.), (1, -.24)]
    mats = [HIDE, GOLD, GOLD, SILVER, BLUE, BLUE, SILVER, GOLD,
            BLUE, BLUE, BLUE, GOLD, GOLD, LINING]
    rows = []
    for front, ridge, back in np.asarray(sections):
        row = []
        for t, d in rim:
            x, y, z = ridge + abs(t)*((front if t < 0 else back)-ridge)
            row.append((x+.83*d, y-.55*d+cy+2.93, z))
        rows.append(row)
    f.strip(rows, lambda i, j: mats[i])

    def hinge(y, z, d):
        return (5.64+d-.10*y-.05*z*z, cy+.08+y, 93.17+z)

    for tip, width, metal in [((.24, 4.22), .42, GOLD), ((2.52, 4.93), .48, SILVER),
                              ((4.29, 4.08), .49, GOLD), ((5.42, 2.72), .39, SILVER)]:
        def wing(y, z, d):
            return (5.6+d+.16*z-.042*y*y, cy+.08+y, 93.17+z)
        quill(f, wing, tip, width, metal)
    jewel(f, lambda y, z, d: hinge(y, z, d+.2), 1.69, 1.69, True)


def _plume(f, cy):
    # A folded silk crest. The section rotates with the spine as the cloth
    # sweeps back, then tapers down into a trailing point.
    path = np.asarray([(-1.9, 101.1, .65, .43), (-2.22, 102.08, .86, .56),
                       (-2.05, 103.3, 1.07, .86), (-1.32, 104.05, 1.24, 1.03),
                       (-.25, 104.38, 1.36, 1.15), (1.38, 104.11, 1.4, 1.29),
                       (3.21, 103.11, 1.35, 1.51), (4.91, 101.48, 1.23, 1.54),
                       (6.20, 99.31, 1.05, 1.39), (7.37, 97.06, .92, 1.2),
                       (8.42, 95.72, .77, 1.14), (9.56, 94.94, .65, 1.05),
                       (10.69, 94.39, .50, .77), (11.84, 93.48, .19, .42),
                       (12.4, 92.50, .03, .065)])
    rows = []
    for j, (y, z, w, h) in enumerate(path):
        dy, dz = (path[min(len(path)-1, j+1)]-path[max(0, j-1)])[:2]
        l = sqrt(dy*dy+dz*dz)
        row = []
        for i in range(20):
            a = i*pi/10 + .032*j
            fold = 1 if i % 2 else .79
            r = h*cos(a)*fold
            row.append((w*sin(a)*fold, cy+y-r*dz/l, z+r*dy/l))
        rows.append(row)
    f.strip(rows, lambda i, j: GOLD if j == 0 else WINE, True, (GOLD, WINE))


def _shoulder(f, female):
    # Swept elliptical arcs follow the arm from the clavicle to the sleeve.
    # x and z are the center of each arc, dx and dz its outward / upward rise.
    cuts = np.array([
        # x    z       dx    dz    y     radius
        [7.79, 81.32, -.52, 5.55, -.64, 6.61],
        [8.81, 80.41,  .72, 6.07, -.76, 6.68],
        [10.5, 79.65, 1.58, 6.64, -.85, 6.44],
        [11.9, 78.92, 2.42, 6.71, -.91, 6.06],
        [13.3, 78.25, 3.52, 6.15, -.94, 5.78],
        [14.0, 77.25, 3.92, 5.47, -.97, 5.22],
        [14.9, 76.12, 4.20, 4.92, -.99, 4.91],
        [15.7, 74.95, 4.32, 4.51, -.99, 4.66],
        [16.8, 73.96, 4.34, 4.15, -.98, 4.50]])
    def shell(t, a, d):
        k = min(int(t), len(cuts)-2)
        x, z, dx, dz, y, r = cuts[k]*(1-t+k)+cuts[k+1]*(t-k)
        c, s = cos(a), sin(a)
        if female:
            # Both profiles use the same cape yoke. Keep its clearance at
            # the back, then taper to the narrower shoulder and upper arm.
            blend = min(1., max(0., (.5-s)*1.75))
            fit = max(blend*blend*(3-2*blend), min(1., max(0., (t-3)*.32)))
            x -= fit*(.55-.22*max(0., 1.-t))
            z -= fit*.58
            dx -= fit*.13
            dz -= fit*.03
            y -= fit*(.36+.28*max(0., 1.-t)*max(0., -s))
            r -= fit*.13
        # Overlapping plates share one surface, separated along its normal.
        x += (dx+d*(.18+.078*t))*c
        y += (r+d)*s
        z += (dz+d*(1.-.042*t))*c
        return (x, y, z)

    angles = np.r_[1.60, 1.58, np.linspace(1.49, -1.49, 17), -1.58, -1.60]
    for index, (start, end, rise) in enumerate([(0, 4, .49), (3.39, 6, .11), (5.32, 8, -.13)]):
        h = 1 if not index else .72
        step = .1*h
        contour = [(start, -.28), (start, -.02), (start+.06, .15),
                   (start+.18, .22), (start+.27, .11), (start+.36, .0)]
        mats = [LINING, GOLD, GOLD, SILVER, BLUE]
        for t in np.linspace(start+.49, end-5*step, 7 if not index else 4):
            contour.append((t, .0))
            mats.append(BLUE)
        contour.extend([(end-4.15*step, .075), (end-3.58*step, .08),
                        (end-3*step, .03), (end-2.15*step, .13),
                        (end-.88*step, .20), (end, .10), (end, -.21)])
        mats.extend([GOLD, GOLD, BLUE, BLUE, GOLD, SILVER, LINING])
        rows = []
        for t, d in contour:
            row = []
            for i, a in enumerate(angles):
                # A pointed overlap on the high point of each lame.
                w = (t-start)/(end-start)
                sweep = w*.38*max(0., 1-abs(a)*1.54)
                bevel = -.24 if i in (0, len(angles)-1) else .05 if abs(a)>1.48 else 0.
                row.append(shell(t+sweep, a*(1-index*.042), rise+(d+bevel)*h))
            rows.append(row)
        def edge(i, j):
            k = min(i, len(angles)-2-i)
            return SILVER if k == 0 else GOLD if k == 1 else mats[j]
        f.strip(rows, edge)

    # A radial brooch follows the front of the convex cap.
    def pin(u, v, d):
        return shell(1.80+u*.619, -1.185+v*.143, .57+d)

    for n in range(9):
        a = n*pi/8
        length = 2.34+2.0*sin(a)**2 + (.45 if n % 2 == 0 else -.19)
        quill(f, pin, (cos(a)*length*.87, sin(a)*length), .36,
              GOLD if n % 2 == 0 else SILVER)
    jewel(f, lambda x, z, d: pin(x, z, d+.22), 1.34, 1.96)


def crown(profile, height):
    """Return two independent, unbound wardrobe surfaces in centimeters."""
    head, shoulders = Forge(height/100), Forge(height/100)
    _sallet(head, profile == 'Female')
    for side in (1, -1):
        shoulders.side = side
        _shoulder(shoulders, profile == 'Female')
    return {'Head': head.finish(), 'Shoulders': shoulders.finish()}
