"""Mirrored chest volumes in units of 1% of the character's rest height.

The garment surfaces follow the same vertical and lateral flow. Cloth spans
the center of the chest with less indentation than the skin beneath it.
"""
import numpy as np


def _ease(start, end, v):
    q = np.clip((v-start)/(end-start), 0., 1.)
    return q*q*(3.-2.*q)


def _curve(v, knots, values):
    """Cubic Hermite profile with flat extrema, no ringing at the limits."""
    x, y = np.asarray(knots, float), np.asarray(values, float)
    h = np.diff(x)
    slope = np.diff(y) / h
    m = np.zeros_like(y)
    left, right = slope[:-1], slope[1:]
    mask = left*right > 0.
    m[1:-1][mask] = 2.*left[mask]*right[mask]/(left[mask]+right[mask])
    idx = np.clip(np.searchsorted(x, v)-1, 0, len(h)-1)
    t = np.clip((v-x[idx])/h[idx], 0., 1.)
    return (y[idx] + (y[idx+1]-y[idx])*(t*t*(3.-2.*t)) +
            h[idx]*t*(1.-t)*((1.-t)*m[idx] - t*m[idx+1]))


def fullness(points, profile, layer=None):
    """Positive endpoint only. Keep rib width independent of forward growth."""
    x, y, z = points.T
    a = abs(x)
    front = _ease(-1.6, -6.9, y)
    if profile == 'Female':
        # Broaden each side around its own center. The high point settles
        # slightly down, with a steeper return underneath and a long upper slope.
        levels = [61., 64., 66., 67.5, 69., 70.5, 71.5, 72.8, 74., 75.6, 77.5, 79.5, 82.]
        forward = _curve(z, levels,
                         [0.,0.,.22,1.45,4.20,6.08,6.28,6.34,6.2,5.6,3.7,1.28,0.])
        vertical = _curve(z, levels,
                          [0.,-.53,-1.62,-2.37,-2.98,-3.07,-2.86,-1.91,-1.02,-.26,.12,.10,0.])
        outer = _ease(11.6, 6., a)
        bridge = {None: .56, 'Base': .77, 'OutfitA': .86, 'OutfitB': .91}.get(layer, .56)
        lobe = _curve(a,[0.,1.4,3.4,4.85,5.65,7.05,8.6,10.8],
                      [bridge,bridge+.35*(1.-bridge),.956,1.,.99,.92,.45,0.])
        width = _curve(z,[63.,66.,69.,71.7,73.,75.,78.,81.],
                       [0.,.14,.70,.99,1.,.89,.44,0.])
        dx = 2.86*np.tanh(x/6.5)*_ease(14.,8.,a)*_ease(-.1,-6.,y)*width
        dz = vertical*front*outer
        dy = -forward*front*lobe
    else:
        # Broader pectoral region with shallower curvature on this profile.
        levels = [64., 67., 69.5, 71., 73., 75., 77., 79.5, 81.6]
        forward = _curve(z,levels,[0.,.23,2.47,4.13,4.72,4.50,3.37,1.09,0.])
        band = _ease(11.9,6.,a)
        dx = 2.1*np.tanh(x/6.5)*_ease(14.,8.,a)*_ease(-.6,-6.,y)*forward/4.72
        dy = -forward*front*band*(.84+.16*_ease(0.,4.7,a))
        dz = _curve(z,levels,[0.,-.52,-1.16,-1.2,-.52,.26,.43,.18,0.])*band*front
    return np.column_stack((dx,dy,dz))

DETAIL_IDS = [
    'BreastCleavage','BreastSpacing','BreastWidth','BreastHeight',
    'BreastProjection','BreastLift','BreastUpper','BreastLower',
    'BreastRoundness','BreastAngle','BreastBalance','BreastLevel'
]

def detail_fields(points, profile, layer=None):
    """Sculpt-local breast and pectoral controls in normalized coordinates."""
    x,y,z = points.T
    a = np.abs(x)
    is_female = profile == 'Female'
    strength = 1. if is_female else .68
    # Keep the centre line fixed under lateral shifts. Blend into the ribs
    # before the shoulder or back. Masks in x and z are shared by all layers.
    front = _ease(-1.4, -6.55, y)
    center = 4.65 if is_female else 4.85
    mid = 73.25 if is_female else 73.8
    h = z-mid
    radial = _ease(11.4,6.4,a)*front
    band = _ease(-7.,-1.9,h)*_ease(8.8,2.1,h)
    surface = band*radial
    mirror = np.tanh(x/2.35)
    mass = .56+.44*_ease(.05,3.7,a)
    region = surface*mass
    fields = {}

    def signed(name, dx=0., dy=0., dz=0., gain=1., reduction=1.):
        delta = np.column_stack(np.broadcast_arrays(dx,dy,dz))*strength
        fields[name] = gain*delta
        fields[name+'Small'] = -reduction*delta

    # Inner slope definition changes depth around the sternum, independently
    # of the distance between the apices. The sewn layers bridge this hollow.
    high = _ease(-3.8,.65,h)*_ease(7.9,2.1,h)
    groove = np.exp(-(a/1.28)**2)
    inner = _curve(a,[0.,1.2,2.5,3.5,5.9,7.5],[0.,.56,1.,.97,.20,0.])
    forward = (1.68*inner-1.04*groove)*high*front
    gather = -.87*np.tanh(x/1.42)*_ease(6.65,1.26,a)*high*front
    signed('BreastCleavage',gather,-forward,reduction=.42)

    # Shift each side as a unit vs scaling the footprint about its own axis.
    signed('BreastSpacing', 1.88*mirror*surface,reduction=.79)
    span = np.tanh((a-center)/2.85)*mirror
    signed('BreastWidth', 2.02*span*surface, reduction=.79)
    signed('BreastHeight',dz=2.1*np.tanh(h/2.65)*region,reduction=.73)
    signed('BreastProjection',dy=-3.65*region,reduction=.48)
    signed('BreastLift',dz=2.85*surface*(.79+.21*mass),reduction=.96)

    # Independent upper and lower contours with a gentle transition at the apex.
    high_pole = _ease(-.78,2.95,h)*_ease(8.55,3.35,h)*radial*mass
    low_pole = _ease(.83,-2.05,h)*_ease(-6.65,-2.35,h)*radial*mass
    signed('BreastUpper',dy=-2.62*high_pole,reduction=.58)
    signed('BreastLower',dy=-2.06*low_pole,dz=-.52*low_pole,reduction=.54)

    # Bring forward the perimeter relative to the center of each volume.
    # Unlike projection this does not translate the tip of the profile.
    radius = np.hypot((a-center)/3.75, (h+.45)/3.45)
    rim = _curve(radius,[0.,.3,.87,1.45,1.9],[-.24,.02,1.,.39,0.])
    signed('BreastRoundness',dy=-1.32*rim*region,reduction=.65)
    signed('BreastAngle',dy=-1.85*np.tanh((a-center)/2.3)*region)
    # Positive is character left, seen on the viewer's right from the front.
    signed('BreastBalance',dy=-2.14*mirror*region)
    signed('BreastLevel',dz=2.0*mirror*surface)
    assert len(fields)==2*len(DETAIL_IDS)
    return fields


def neckline_contour(points,height):
    """Sculpt a shallow natural fold in the female rest shape below the collarbones."""
    x,y,z = points.T/(height*.01)
    inner = _curve(abs(x),[0.,.68,1.9,3.3,5.3,6.4],[-.43,-.18,.21,.31,.07,0.])
    points[:,1] -= height*.01*inner*_ease(-3.1,-7.1,y)*_ease(70.,74.,z)*_ease(80.3,75.6,z)
