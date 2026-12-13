"""Rear and facial style targets for the two adult profiles."""
import numpy as np

REAR_IDS = [
    'GluteCrease','GluteSpacing','GluteWidth','GluteHeight','GluteProjection',
    'GluteLift','GluteUpper','GluteLower','GluteRoundness','GluteAngle',
    'GluteBalance','GluteLevel'
]

if __package__:
    from .chest import _ease, _curve
else:
    from chest import _ease, _curve


def rear_fields(points, profile):
    """Apply the same local fields to skin, trousers and hem returns."""
    x,y,z=points.T
    a=np.abs(x)
    side=np.tanh(x/2.8)
    h=z-49.5
    r=a-4.35
    back=_ease(-2.75,3.8,y)
    outer=_ease(12.6,7.1,a)
    fade=outer*back
    seat=fade*_ease(-10.,-2.1,h)*_ease(10.,2.4,h)
    region=seat*(.63+.37*_ease(0.,3.75,a))
    fields={}
    def shape(name,dx=0.,dy=0.,dz=0.,reduction=1.):
        d=np.column_stack(np.broadcast_arrays(dx,dy,dz))
        fields[name]=d
        fields[name+'Small']=-reduction*d

    # A smoothly varying cleft. Avoid displacing the inner leg edges and
    # the bottom of the crotch with the central crease.
    fold=_ease(44.,49.,z)*_ease(57.5,51.3,z)*back
    groove=_curve(a,[0.,1.25,2.7,4.6,7.],[ -1.18,-.18,.55,.24,0.])
    shape('GluteCrease',dy=groove*fold,reduction=.69)
    shape('GluteSpacing',dx=2.18*side*seat,reduction=.78)
    shape('GluteWidth',dx=2.42*np.tanh(r/3.55)*side*seat,reduction=.77)
    shape('GluteHeight',dz=2.50*np.tanh(h/3.95)*region,reduction=.75)
    shape('GluteProjection',dy=4.25*region,reduction=.50)
    shape('GluteLift',dz=3.13*seat,reduction=.93)
    upper=fade*_ease(-.7,3.55,h)*_ease(10.,4.2,h)
    lower=fade*_ease(.7,-3.05,h)*_ease(-9.1,-3.55,h)
    shape('GluteUpper',dy=2.87*upper,reduction=.63)
    shape('GluteLower',dy=2.62*lower,dz=-.45*lower,reduction=.52)
    radius=np.hypot(r/3.92,h/4.08)
    rim=_curve(radius,[0.,.3,.96,1.43,2.],[-.27,.01,1.,.45,0.])
    shape('GluteRoundness',dy=1.54*region*rim,reduction=.70)
    shape('GluteAngle',dy=2.04*np.tanh(r/2.59)*region)
    shape('GluteBalance',dy=2.49*side*region,reduction=1.)
    shape('GluteLevel',dz=2.28*side*seat)
    # Add a broad, low arch over the upper thigh. Side growth reaches
    # around the hip, while the lumbar area and belt taper off sooner.
    # Keep the projection control independent of this overall size field.
    levels=[35.,39.,42.,44.,46.,48.,50.,52.,54.,56.,59.,62.]
    if profile=='Female':
        depth=[0.,.58,1.75,3.32,4.72,5.15,5.08,4.69,3.74,2.05,.43,0.]
    else:
        depth=[0.,.48,1.56,2.94,4.49,5.05,4.95,4.50,3.37,1.87,.38,0.]
    width=_curve(z,levels,[0.,.20,.42,.60,.785,.932,1.,.94,.77,.51,.14,0.])
    settle=_curve(z,levels,[0.,-.13,-.58,-1.18,-1.77,-1.73,-1.2,-.51,.05,.18,.06,0.])
    lobe=_curve(a,[0.,1.2,2.9,4.65,6.5,8.35,10.,12.5],
                  [.71,.82,.976,1.,.974,.81,.47,0.])
    dx=(4.68 if profile=='Female' else 4.27)*np.tanh(x/7.2)*_ease(16.7,9.6,a)*_ease(-6.8,1.25,y)*width
    dy=_curve(z,levels,depth)*_ease(-3.7,2.54,y)*lobe
    dz=settle*outer*_ease(-2.7,3.1,y)
    fields['Glutes']=np.column_stack([dx,dy,dz])
    return fields


def beauty_fields(p,profile,features):
    """Two art-directed facial stylizations, independent of tint and expressions.

    The masks share their rest coordinates with the eyes, brows, lashes and
    oral meshes. A narrowed jaw and defined cheek or a stronger square jaw
    are stylistic choices for these profiles. No scoring or classification.
    """
    x,y,z=p.T
    a=np.abs(x)
    side=np.tanh(x/1.39)
    female=profile=='Female'
    front=_ease(-2.05,-6.95,y)
    def zone(lo,base,top,hi):
        return _ease(lo,base,z)*_ease(hi,top,z)
    def xyz(dx=0.,dy=0.,dz=0.):
        return np.column_stack(np.broadcast_arrays(dx,dy,dz))
    jaw=zone(86.05,87.98,89.41,91.66)*_ease(-.4,-4.95,y)*_ease(5.7,3.55,a)
    chin=zone(85.98,87.45,88.14,89.25)*front*_ease(2.91,.69,a)
    cheek=zone(89.54,91.32,92.25,93.29)*_ease(.82,2.65,a)*_ease(4.85,3.18,a)*front
    hollow=zone(88.56,89.62,90.35,91.55)*front*_ease(1.4,2.68,a)
    eye=zone(91.62,92.72,94.05,95.21)*_ease(.23,1.21,a)*_ease(4.45,3.11,a)*front
    brow=zone(92.91,94.1,94.68,95.88)*front*_ease(4.55,2.88,a)
    nose=zone(90.16,91.06,91.8,93.31)*_ease(1.65,.52,a)*_ease(-6.01,-8.49,y)
    lip=zone(88.48,89.1,90.14,90.86)*front*_ease(2.96,1.67,a)
    corner=lip*_ease(.16,1.62,a)
    temple=zone(89.72,91.72,93.86,96.22)*_ease(1.,-4.,y)*_ease(2.0,4.45,a)
    # Refined face. Shape the eye opening, cheek planes, brow arc, nose,
    # lip volume and jawline separately. Keep the mouth closed in Rest.
    pos=features['EyeScale']*(.172 if female else .127)
    pos+=features['NoseScaleSmall']*(.254 if female else .16)
    pos+=features['MouthScale']*(.132 if female else .095)
    pos+=xyz(side*((-.24 if female else .35)*jaw*_ease(1.08,2.76,a)+.085*cheek-.045*hollow),
             -.20*cheek+.09*hollow-(.08 if female else .29)*chin+.05*nose,
             (.17 if female else -.10)*chin+.235*corner+.05*cheek)
    pos+=xyz(dy=(-.045 if female else -.175)*brow,
             dz=(.10 if female else -.06)*brow+.072*eye*np.tanh((a-1.71)/.92))
    # Independent caricature endpoint. Tilt the eye line and brow, offset
    # the nasal tip, recess one cheek and stretch the jaw off its center.
    neg=.41*features['EyeScaleSmall']+.59*features['NoseScale']+.20*features['MouthScaleSmall']
    neg+=xyz(.61*nose-.50*chin-.28*lip+.53*side*jaw+.23*side*temple,
             -.48*brow+(.36-.35*side)*cheek-.55*chin-.45*hollow-.40*nose,
             .5*side*eye-.38*corner-.21*side*lip-.61*chin-.35*nose-.25*brow)
    # A common horizontal adjustment also moves the iris, keeping its
    # center aligned with the wider opening without shifting the nose.
    pos+=xyz(dx=-.093*side*eye)
    return {'Beauty':pos,'BeautySmall':neg}
