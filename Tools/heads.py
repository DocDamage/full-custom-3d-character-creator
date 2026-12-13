"""Turn calibrated front-view landmarks into editable, rig-compatible presets."""
import json, sys
from pathlib import Path
root = Path(__file__).resolve().parents[1] / 'SourceArt'
rows = [
'W B W B','AF MEF MXF AM MEM MXM','ELF ORC GOB TIE VAM UND',
'DRG DWR BST AQU ELE SCI','CEL GIA GNM SYL ELD CLK']
groups=[
['Human · W','Human · B']*2,
['Asian','Middle Eastern','Mexican & South American']*2,
['Elves & dark elves','Orcs & half-orcs','Goblins & hobgoblins','Tieflings & fiends','Vampires & ghouls','Undead & corrupted'],
['Dragonborn & reptilian','Dwarves & duergar','Beastfolk','Aquatic & deep ones','Elementals','Synth & alien'],
['Celestials','Giants & titans','Gnomes & halflings','Sylvan & dryads','Eldritch & void','Clockwork']]
def clamp(x,lo=0,hi=1):
    return round(min(hi,max(lo,x)),4)
def build(s,r,c,p):
    prefix=rows[s-1].split()[r]
    code=f'{prefix}-{c+1:02d}'
    profile='Female' if (r<len(groups[s-1])/2 if s<=2 else c<5) else 'Male'
    eyes=p['dist']/p['width']
    h=p['bottom']-p['top']
    jaw=(p['bottom']-p['mouth'])/h
    w=p['width']/h
    # All measurements are in portrait space, relative to the cranium.
    # Smooth blend ranges leave room for subsequent manual edits on either rig.
    length=(p['mouth']-p['y'])/h
    eyeheight=(p['y']-p['top'])/h
    aspect=clamp((w-.67)*1.65,-.18,.29)
    wide=clamp((eyes-.43)*2.5,-.21,.40)
    deep=clamp((length-.3)*2.0,-.16,.2)
    chin=clamp((jaw-.16)*3,-.12,.29)
    nasal=(p['mouth']-p['y'])/p['dist']
    v=dict(EyeScale=clamp(wide+(.505-eyeheight)*.9,-.32,.38),
           MouthScale=clamp((length-.32)*1.8,-.22,.23),
           NoseScale=clamp((nasal-1)*.39,-.21,.21),
           EarScale=clamp((.72-w)*.72,-.18,.18),
           ChinWidth=clamp(.12+aspect+chin*.4),ChinHeight=clamp(.035+chin),
           ChinProjection=clamp(.04+chin*.9),TempleWidth=clamp(.07+aspect),
           Cheekbones=clamp(.06+wide*.6),CheekVolume=clamp(.04+aspect*.6),
           NoseWidth=clamp(.05+aspect*.64),NoseLength=clamp(.06+deep),
           NoseProjection=clamp(.06+(nasal-.95)*.46),NostrilWidth=clamp(.07+aspect*.42),
           NoseBridge=clamp(.03+deep*.38),NoseTipUp=clamp(.035-deep*.68),
           MouthWidth=clamp(.09+wide*.4),UpperLip=clamp(.07-chin*.32),
           LowerLip=clamp(.08-chin*.28),Philtrum=clamp(.045+deep*.55),
           EarLobe=clamp(.04+chin*.48),EarAngle=clamp(.045+wide*.23))
    # Additional silhouettes follow the art direction for each row. Keep the
    # human portrait proportions entirely measurement-driven.
    animal=prefix=='BST' and c in (0,1,2,3,5,6,7)
    mods={
     'ELF':dict(EarScale=.30,EarAngle=.24,Cheekbones=.32,ChinHeight=.13,NoseScale=-.07),
     'ORC':dict(ChinWidth=.55,ChinProjection=.4,NoseWidth=.39,NoseScale=.14,EyeScale=-.1,Cheekbones=.2,MouthScale=.23),
     'GOB':dict(EarScale=.47,EarAngle=.31,NoseScale=.24 if c>0 else -.12,NoseProjection=.26,EyeScale=.24),
     'TIE':dict(EarAngle=.19,Cheekbones=.29,TempleWidth=.11),
     'VAM':dict(Cheekbones=.33,ChinHeight=.19,CheekVolume=-.25,NoseScale=-.09),
     'UND':dict(Cheekbones=.4,CheekVolume=-.28,NoseScale=-.32,EyeScale=.14,MouthWidth=.3),
     'DRG':dict(EarScale=-.69,NoseWidth=.35,MouthScale=.24,ChinHeight=.13,ChinWidth=.23),
     'DWR':dict(ChinWidth=.54,TempleWidth=.33,CheekVolume=.2,NoseScale=.16,NoseWidth=.18),
     'BST':dict(EarScale=-.72,NoseWidth=.37,EyeScale=.21,MouthWidth=.23) if animal else dict(EarAngle=.18,ChinWidth=.17),
     'AQU':dict(EarScale=-.67,EyeScale=.32 if c in (2,7) else .1,NoseScale=-.24),
     'ELE':dict(TempleWidth=.12,Cheekbones=.22),
     'SCI':dict(EyeScale=.41,NoseScale=-.42,MouthScale=-.25,EarScale=-.56) if c in (0,5,8) else dict(TempleWidth=.07),
     'CEL':dict(Cheekbones=.13,NoseScale=-.06),
     'GIA':dict(ChinWidth=.58,ChinProjection=.25,TempleWidth=.35,NoseWidth=.28,Cheekbones=.28,EyeScale=-.12),
     'GNM':dict(EyeScale=.33 if c<7 else .01,NoseScale=-.19 if c<7 else .21,EarScale=.26,EarAngle=.23,CheekVolume=.26),
     'SYL':dict(Cheekbones=.3,EarScale=.32,EarAngle=.26),
     'ELD':dict(TempleWidth=.16,Cheekbones=.26,NoseScale=-.16,CheekVolume=-.22),
     'CLK':dict(ChinWidth=.21,TempleWidth=.14,Cheekbones=.16,EarScale=-.24)}
    for key,amount in mods.get(prefix,{}).items():
        v[key]=clamp(v[key]+amount,-.8 if key.endswith('Scale') else 0,.82)
    # Equal landmark ratios still occur in a few panels. Model differences
    # visible in their cheeks, brows, bridge and chin individually.
    v.update({
        'ELF-05':dict(ChinWidth=.28,NoseBridge=.22,Cheekbones=.52),
        'UND-03':dict(ChinHeight=.16,MouthWidth=.54,TempleWidth=.21),
        'CEL-04':dict(NoseProjection=.16,ChinHeight=.08,UpperLip=.16),
        'CEL-08':dict(ChinProjection=.21,Cheekbones=.28,LowerLip=.13),
        'ELD-08':dict(ChinWidth=.4,NoseWidth=.22,EyeScale=-.11)
    }.get(code,{}))
    return dict(id=profile[0]+code.replace('-',''),profile=profile,code=code,group=groups[s-1][r],
        sheet=s,row=r,col=c,values=v,rgb=[round(n/255,5) for n in p['rgb']],fit={k:v for k,v in p.items() if k!='rgb'})
points=json.loads((root/'Heads/Landmarks.json').read_text())
heads=[build(s,r,c,points[f'{s}-{r}-{c}']) for s,g in enumerate(groups,1) for r in range(len(g)) for c in range(10)]
assert len({p['id'] for p in heads})==280
assert sum(p['profile']=='Female' for p in heads)==140
assert len({tuple(sorted(p['values'].items())) for p in heads})==280
out=root/'Heads.json'
data=json.dumps(heads,indent=1,ensure_ascii=False)+'\n'
if '--check' in sys.argv:assert out.read_text(encoding='utf8')==data
else:out.write_text(data,encoding='utf8')
