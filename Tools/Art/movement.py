"""Additional room at the front of the waist, elbow fold and rear of the knee."""
import numpy as np

def sweep(profile,key,points,h):
    pts=np.asarray(points,dtype=float)*100/h
    x,y,z=pts.T
    left=np.abs(x)
    front=np.clip(-y/7,0,1)
    def bell(axis,c,s):return np.exp(-((axis-c)/s)**2)
    if key in ('ObsidianBelt','MirrorBelt'):
        # The gambeson and the first lame lift over the forward-moving thigh.
        offset=1.30*bell(left,7.2,4.4)*front*np.clip((53.24-z)/1.55,0,1)
        offset+=1.06*bell(left,12.0,2.2)*np.clip(-y/3,0,1)*bell(z,48.2,3.3)
        y-=offset
    if key=='SamuraiBelt':
        # Curve the plate edges above the hip flexors.
        y-=(1.65 if profile=='Male' else .82)*bell(left,11.4,3.4)*bell(z,48.,4.5)*front
    if key=='SamuraiLegs' and profile=='Male':
        y+=1.45*bell(z,29.5,2.7)*np.clip(y/3.,0,1)
    if key=='SamuraiHands' and profile=='Male':
        x-=np.sign(x)*.73*bell(z,65.9,2.65)*np.clip((20-left)/2.,0,1)*bell(y,0.,3.6)
    return pts*h/100
