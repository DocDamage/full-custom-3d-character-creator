"""Paired body targets in the original unposed coordinate system.

All dimensions are expressed in hundredths of the profile's rest height. Sample
the same continuous displacement field on each garment, including seam returns.
Do not bind a shoulder or armpit vertex to the opposite side of a narrow fold.
"""
import numpy as np
if __package__:
    from .contours import REAR_IDS, rear_fields, beauty_fields
    from .chest import fullness, detail_fields, DETAIL_IDS
else:
    from contours import REAR_IDS, rear_fields, beauty_fields
    from chest import fullness, detail_fields, DETAIL_IDS

PROPORTIONS = ['BellySize','WaistSize','ChestSize','HipSize','ShoulderWidth','Muscle',
               'UpperArmSize','ForearmSize','ThighSize','CalfSize','NeckSize','Glutes',
               'HandSize','FingerLength','FootSize','ToeLength','HeadSize','NeckLength',
               'TorsoLength','UpperArmLength','ForearmLength','ThighLength','ShinLength',
               'WristSize','AnkleSize','BreastSize','EyeScale','NoseScale','MouthScale','EarScale']+DETAIL_IDS+REAR_IDS+['Beauty']
BODY_KEYS = ['BuildLean','BuildHeavy']+[k+s for k in PROPORTIONS for s in ('','Small')]

def smooth(a,b,x):
    u=np.clip((x-a)/(b-a),0.,1.)
    return u*u*(3.-2.*u)

def band(x,a,b,c,d):
    return smooth(a,b,x)*smooth(d,c,x)

def body_fields(points, height, profile, skin_triangles=None, *, layer=None):
    """Return physical, one-sided deltas. Each logical control selects one side."""
    scale=float(height)/100
    p=np.asarray(points,dtype=np.float64)/scale
    x,y,z=p.T
    a,side=np.abs(x),np.sign(x)
    female=profile=='Female'
    center=-2.85 if female else -1.5
    y0=center+1.65*smooth(65,49,z)
    fields={}
    def xyz(dx=0.,dy=0.,dz=0.):
        return np.column_stack(np.broadcast_arrays(dx,dy,dz))
    def pair(name,field,large,small,reduce=None):
        fields[name]=large*field
        fields[name+'Small']=-small*(reduce if reduce is not None else field)

    # One set of local axes for the arm, sleeve, palm and digits. "along" is
    # measured before deformation. Distal segments follow length adjustments.
    shoulder=np.array((9.7,-1.3,79.35) if female else (10.76,-1.,79.7))
    elbow=np.array((19.53,-1.55,68.59) if female else (20.35,-.9,68.75))
    wrist=np.array((26.41,-10.,61.06) if female else (28.13,-12.,61.31))
    def axis(start,end):
        vec=end-start
        relative=xyz(a,y,z)-start
        t=(relative@vec)/(vec@vec)
        radial=relative-t[:,None]*vec
        radial[:,0]*=side
        return t,radial
    upper,arm=axis(shoulder,elbow)
    lower,fore=axis(elbow,wrist)
    outer=smooth(8.,14.,a)*band(z,50,53,82,88)*np.maximum(smooth(9.8,16.,a),smooth(54,63,z))
    lower_mask=smooth(14.,19.,a)*band(z,46,53,73,80)
    deltoid=arm*(outer*band(upper,-.2,.39,.65,1.08))[:,None]
    arm=deltoid*smooth(10.4,13.4,a)[:,None]
    fore*=(lower_mask*band(lower,-.09,.28,.56,1.05))[:,None]
    sleeve_room=xyz(side*2.7*smooth(9.5,14.5,a)*band(z,48.,53.,76.,82.))
    pair('UpperArmSize',arm+sleeve_room*.72,1.86,.72,arm)
    pair('ForearmSize',fore,2.08,.73)
    def extend(vec,t,mask):
        return xyz(side*vec[0],vec[1],vec[2])*(np.clip(t,0.,1.)*mask)[:,None]
    pair('UpperArmLength',extend(elbow-shoulder,upper,outer),1.64,.56)
    pair('ForearmLength',extend(wrist-elbow,lower,lower_mask),1.8,.68)
    pair('WristSize',axis(elbow,wrist)[1]*(lower_mask*band(lower,.52,.90,1.02,1.49))[:,None],1.85,.67)
    hand_axis=np.array([3.2,-7.7,-7.2] if female else [3.4,-8.4,-7.35])
    palm,rad=axis(wrist,wrist+hand_axis)
    handzone=smooth(20,24,a)*band(z,45,52,66,73)
    hand=(xyz(x-side*wrist[0],y-wrist[1],z-wrist[2])*(
          smooth(-.015,.23,palm)*handzone)[:,None])
    # Do not taper the longitudinal component of the shrink near the wrist.
    small_hand=rad*(handzone*smooth(-.16,.14,palm))[:,None]+extend(hand_axis,np.maximum(0.,palm)*.5,handzone)*2
    pair('HandSize',hand,2.45,.72,small_hand)
    fingers=xyz(side*.16,-.57,-.81)*((np.maximum(0.,palm-.49)*np.linalg.norm(hand_axis))*handzone)[:,None]
    pair('FingerLength',fingers,2.35,.72)

    # Foot growth keeps the ground plane fixed, with toes and boots using
    # the same forward axis. Length controls move everything above their joint.
    ankle=10.29 if female else 11.43
    foot_y=1.90 if female else .88
    foot_mask=smooth(9.,3.,z)
    foot=xyz(1.03*(x-side*ankle)*foot_mask,(y+foot_y)*foot_mask,
             .62*np.minimum(z,3.)*smooth(12.,4.,z))
    pair('FootSize',foot,2.2,.72)
    pair('ToeLength',xyz(dy=np.minimum(y+(9.2 if female else 8.65),0.)*smooth(8.,4.,z)),3.6,.82)
    ankle_band=band(z,1.,5.8,8.,14.)
    pair('AnkleSize',xyz((x-side*(ankle-.088*(z-4.)))*ankle_band,
                         np.clip(y+foot_y,-2.,2.3)*ankle_band),1.8,.70)
    for key,start,end,large,small in [
        ('ShinLength',6.,29.,32.,15.),('ThighLength',29.,51.,32.,14.),
        ('TorsoLength',53.,81.,32.,15.),('NeckLength',82.4,87.2,10.,3.)]:
        rise=np.clip((z-start)/(end-start),0.,1.)
        if key=='TorsoLength':
            # The entire dangling arm follows its shoulder up or down.
            rise=rise+(1.-rise)*smooth(10.,17.,a)*smooth(46.,52.,z)
        pair(key,xyz(dz=rise),large,small)

    # Flaring the torso moves the armpits and sleeves outward to make room.
    trunkmask=smooth(21,11,a)
    waist=band(z,46,57,64,75)
    chest=band(z,61,71,76,83.8)
    pelvis=band(z,34,47,53,63)
    armspace=smooth(10.,17.,a)*band(z,48,53,75,82)
    waist_x=11.*np.tanh(x/11.)*waist*(1.-armspace)
    trunk=xyz(waist_x,(y-y0)*waist*trunkmask)
    hip=xyz(x*pelvis*(1.-armspace),(y+1.1)*pelvis*smooth(18,11,a))
    bust=xyz(12.*np.tanh(x/12.)*chest*(1.-armspace),(y-center)*chest*trunkmask)
    shoulders=xyz(side*smooth(1.,14.,a)*np.maximum(band(z,62,76,81,86),armspace))
    belly=band(z,44,55,60,71)*smooth(1,-7,y)*smooth(12,1,a)
    belly_spread=np.tanh((z-57.5)/3.0)*band(z,40.,53.,62.,74.)*smooth(1,-7,y)*smooth(12,1,a)
    front=xyz(.088*waist_x*belly,-belly,.19*belly_spread-.03*belly)
    seatmask=band(z,36,46,51,60)*smooth(-2.7,4.7,y)*smooth(15.,7.,a)
    seat_spread=np.tanh((z-48.5)/2.7)*band(z,34.,45.,52.,62.)*smooth(-2.7,4.7,y)*smooth(15.,7.,a)
    seat=xyz(.05*x*seatmask,seatmask,.22*seat_spread)
    # Keep reduction separate from enlargement so old negative values still fit.
    pecmask=band(z,64.,71.8,74.,81.)*smooth(11.3,6.1,a)
    pec=pecmask*smooth(-1.5,-8.5,y)*(.82+.18*smooth(.1,4.8,a))
    fields['BreastSize']=fullness(p,profile,layer)
    fields['BreastSizeSmall']=-.60*xyz(.12*x*pec,(y-center)*pecmask*smooth(2.,-3.5,y))
    fields.update(detail_fields(p, profile, layer))
    pair('WaistSize',trunk+xyz(side*9.3*armspace),1.77,.73,trunk)
    # Chest width opens the rib cage laterally. Reserve most depth for fullness.
    fields['ChestSize']=(bust+xyz(side*10.5*armspace))*np.array([1.58,.52,1.])
    fields['ChestSizeSmall']=-.68*bust
    pair('HipSize',hip+xyz(side*12.*armspace),1.23,.66,hip)
    pair('BellySize',front,17.,.68,xyz(dy=(y-y0)*waist*trunkmask*smooth(2.,-4.,y)))
    fields['GlutesSmall']=-.72*xyz(.24*x*seatmask,(y+1.3)*pelvis*smooth(-3.,2.,y)*smooth(15.,8.,a))
    pair('ShoulderWidth',shoulders,16.,6.5,xyz(side*smooth(.0,16.,a)*band(z,47,60,81,86)))
    thigh=band(z,26.,36.,42.,52.)*smooth(19.,13.,a)
    cx=(5.94 if female else 6.25)+.104*(47.-z)
    legs=xyz((x-side*cx)*thigh*smooth(.1,4.6,a),(y+(3.1 if female else 1.9))*thigh)
    calf=band(z,6.,15.,21.,30.)
    calves=xyz((x-side*((9.28 if female else 9.95)+.073*(21.-z)))*calf,(y+(1.15 if female else .15))*calf)
    pair('ThighSize',legs+xyz(side*3.8*thigh*smooth(.0,3.3,a)),1.76,.72,legs*smooth(.3,3.9,a)[:,None])
    pair('CalfSize',calves+xyz(side*1.72*calf),1.91,.625,calves)
    neck=band(z,78.,84.,85.5,89.75)*smooth(15.,3.,a)
    collar=xyz(4.4*np.tanh(x/4.4)*neck,np.clip(y+1.15,-2.85,4.)*neck)
    pair('NeckSize',collar,1.99,.71,xyz(x*neck,(y+1.15)*neck*smooth(-7.,-3.5,y)))
    pair('Muscle',.52*bust+4.*shoulders+.95*deltoid+.69*fore+.55*legs+.45*calves+.30*collar-.1*trunk,
         1.23,.51)
    # The mass silhouette has one smooth envelope. Adding all the individual
    # extremes here would make seams at the hip and pinch the elbow.
    trunk_gain=(.55*band(z,26.,48.,73.,84.5)+.63*band(z,39.,59.,62.,79.))
    sleeve=smooth(9.,15.,a)*band(z,48.,53.,75.,84.)
    broad=xyz(12.*np.tanh(x/12.)*trunk_gain*(1.-sleeve)+side*10.8*sleeve,
              (y-y0)*trunk_gain*(1.-sleeve)*smooth(34,47,z))
    # Fill the joints between the tapered muscle bellies too.
    joints=xyz((x-side*(8.65 if female else 9.2)),y+(2.3 if female else 1.2))*band(z,12.,26.,31.,42.)[:,None]
    limbs=.56*legs+.43*calves+.24*joints+.70*arm+.55*fore+.39*collar
    fields['BuildLean']=(-.48*trunk-.32*hip-.35*bust-.43*front-.61*seat
                         -.33*legs-.38*calves-.11*joints-.37*arm-.33*fore-.24*collar-1.30*shoulders)
    fields['BuildHeavy']=broad+5.2*front+2.5*seat+limbs

    # One continuous field across skull, eyes, brows, eyelashes, teeth, hair.
    headmask=smooth(84.8,89.8,z)
    head=xyz(x*headmask,(y+2.25)*headmask,np.maximum(z-86.65,0.))
    pair('HeadSize',head,2.30,.70,xyz(x*smooth(83.,87.,z),(y+2.25)*smooth(83.,87.,z),np.maximum(z-86.65,0.)))
    fields.update(rear_fields(p, profile))
    features = face_fields(p,profile,skin_triangles)
    fields.update(features)
    fields.update(beauty_fields(p,profile,features))
    return {name:np.asarray(fields[name]*scale,dtype=np.float32) for name in BODY_KEYS}

def face_fields(p,profile,skin_triangles):
    """Face deformation in neutral units. Modules share the same coordinates."""
    x,y,z=p.T
    a,s=np.abs(x),np.sign(x)
    female=profile=='Female'
    def xyz(*args):
        return np.column_stack(np.broadcast_arrays(*args))
    cx,cy,cz=(1.81,-7.46,93.4) if female else (1.75,-7.84,93.60)
    # Increase the opening vertically and outwards. Move inner lids less to
    # leave a bridge between the sockets. Brows follow the upper lid.
    eye_zone=smooth(-4.2,-6.8,y)*smooth(4.95,2.8,a)*band(z,90.9,92.66,94.14,96.6)
    eye=eye_zone*smooth(.08,.84,a)
    eye_gate=smooth(-3.8,-6.66,y)*band(z,89.98,92.68,94.42,97.8)
    eyex=np.clip(a-.84,0.,1.67)*.86*smooth(5.4,2.6,a)*eye_gate
    eyez=np.clip(z-cz,-.71,.71)*1.47*eye_gate*smooth(5.3,2.55,a)*smooth(.20,1.05,a)
    eye_plus=xyz(s*eyex,(.71*(y-cy)-.60)*eye,eyez)
    eye_minus=xyz(s*(cx-a),(cy-y),(cz-z))*(.72*eye)[:,None]
    nz=91.42
    nose_zone=band(z,89.94,90.86,91.9,93.97)*smooth(2.45,.86,a)
    nosebase=-8.02 if female else -8.29
    nose=nose_zone*smooth(nosebase+1.2,nosebase-.85,y)
    nose_plus=xyz(1.28*s*np.minimum(a,.79)*nose_zone*smooth(nosebase+1.75,nosebase,y),2.35*np.minimum(y-nosebase,0.)*nose,.48*(z-nz)*nose)
    nose_minus=xyz(-.74*x*nose,.82*(nosebase-y)*nose,-.62*(z-nz)*nose)
    mz=89.61
    mouthzone=band(z,86.0,89.08,90.08,92.27)*smooth(-4.15,-7.75,y)
    lip=mouthzone*smooth(4.1,1.43,a)
    mouth_plus=xyz(1.04*s*np.minimum(a,1.44)*lip,-.91*lip,np.clip(z-mz,-.40,.40)*1.35*lip)
    mouth_minus=xyz(-.73*x*lip,.31*lip,-.67*(z-mz)*lip)
    ey,ez=(-2.68,92.23) if female else (-2.72,92.63)
    # Ears are small folded islands directly against the scalp. Limit
    # deformation to the hm08 ear loops, feathering at the attachment.
    ear=np.zeros(len(x))
    if skin_triangles is not None:
        for lo,hi in [(5394,5544),(5561,5771),(11993,12143),(12158,12368)]:
            ear[lo:hi]=1.
        for _ in range(3):
            rim=np.zeros(len(x))
            np.maximum.at(rim,skin_triangles,(ear[skin_triangles].max(1)*.69)[:,None])
            ear=np.maximum(ear,rim)
        ear*=smooth(3.46,4.46,a)*band(y,-4.8,-3.36,-1.52,-.4)*band(z,88.7,90.57,94.,95.5)
    ear_plus=xyz(s*(1.85*(a-3.86)+.83)*ear,1.48*(y-ey)*ear,1.65*(z-ez)*ear)
    ear_minus=xyz(-s*.77*(a-3.8)*ear,-.69*(y-ey)*ear,-.72*(z-ez)*ear)
    return {'EyeScale':eye_plus,'EyeScaleSmall':eye_minus,'NoseScale':nose_plus,'NoseScaleSmall':nose_minus,
            'MouthScale':mouth_plus,'MouthScaleSmall':mouth_minus,
            'EarScale':ear_plus,'EarScaleSmall':ear_minus}
