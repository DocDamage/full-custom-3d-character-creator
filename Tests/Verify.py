"""Verify packaged inputs and reports. Requires only Python 3.10+."""
from collections import Counter
from pathlib import Path
import csv
import math
import hashlib
import json
import sys

ROOT=Path(__file__).resolve().parents[1]
ARCHIVE=ROOT/'SourceArt/Heads/LegacyCatalog3.json'
RETIRED={'Beauty','BeautySmall'}
FIT={'Head':'HeadSize','Shoulders':'ShoulderWidth','Cape':'TorsoLength',
     'Chest':'ChestSize','BackGear':'TorsoLength','Hands':'HandSize',
     'Belt':'WaistSize','Legs':'ThighSize','Feet':'FootSize'}

def need(test,problem):
    if not test:
        raise ValueError(problem)

def load(path):
    return json.loads((ROOT/path).read_text(encoding='utf-8'))

def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

def verify_rear(profile,digest):
    comparison=load('Docs/Tests/RearFit.json')
    report=load('Docs/Tests/RearFitAll.json')['current'][profile]
    previous=comparison['legacy'][profile]['samples']
    now=comparison['current'][profile]
    need(report['masterSha256']==now['masterSha256']==digest,'stale rear test')
    samples=report['samples']
    need(set(map(int,samples))==set(range(-100,101)),'incomplete rear sweep')
    need(len(now['samples'])==9 and all(samples[k]==v for k,v in now['samples'].items()),
         'rear comparisons disagree')
    for layer in ('Body','Base','OutfitA','OutfitB'):
        last=float('-inf')
        for step in range(-100,101):
            m=samples[str(step)][layer]
            need(m['reversals']==0 and m['backCm']>last,'rear fold or reversed size')
            if layer!='Body':
                need(m['contactPairs']==0,'rear clothing contact')
            last=m['backCm']
            if step>=50:
                need(0<m['gainCm']<min(m['heightCm'],m['widthCm']),'pointed profile')
                need(m['widthGainCm']>=.5*m['gainCm'] and m['lowerGainCm']>=.90*m['gainCm'],
                     'insufficient width or lower fullness')
        new=samples['100'][layer]
        old=previous['100'][layer]
        need(new['gainCm']<old['gainCm'] and new['widthGainCm']>old['widthGainCm'],
             'rear shape regression')
    print(profile,'verified 201 rear size positions and 603 garment checks')

def check_catalog(catalog):
    both=['Male','Female']
    shared=['Shoulders','Chest','Hands','Belt','Legs','Feet']
    sets={'Dawn':{'profiles':both,'slots':list(FIT)},
          'Samurai':{'profiles':both,'slots':['Head','Shoulders','Chest','BackGear','Hands','Belt','Legs','Feet']},
          'Obsidian':{'profiles':['Female'],'slots':['Shoulders','Cape','Chest','Hands','Belt','Legs','Feet']},
          'Mirror':{'profiles':['Female'],'slots':shared}}
    need(catalog['profiles']==both and catalog['armorSets']==sets,'armor profiles and slots')
    need(catalog['equipment']=={'Hair':['Hair'],'Outfit':['OutfitA','OutfitB','OutfitSport'],'Finish':['Frost','Ember'],
         **{slot:[style+slot for style,spec in sets.items() if slot in spec['slots']] for slot in FIT}},
         'equipment catalog')
    # Reconstruct the only permitted schema changes from the reference used
    # by the original mesh checks. Face is composed separately at runtime.
    expected=load(ARCHIVE)
    need(expected['version']==3 and expected['morphs'].pop('Beauty')=='Body','catalog 3 reference')
    expected['version']=4
    rules=expected['interactions']
    expected['interactions']=[row for row in rules if not RETIRED.intersection(row[:2])]
    need(len(rules)-len(expected['interactions'])==12 and load('SourceArt/LegacyCatalog4.json')==expected,'catalog 4 delta')
    need(catalog==dict(expected,version=5),'unexpected changes to catalog 5 geometry or equipment')
    styles=load('SourceArt/ShaderStyles.json')
    regions=load('SourceArt/ColorRegions.json')
    ids={r['id'] for r in regions['regions']}
    need(styles['revision']==regions['revision']==1 and len(set(s['id'] for s in styles['styles']))==11,
         'shader style table')
    need(len(ids)==len(regions['regions']) and {'Eyes.Left.Iris','Eyes.Right.Iris','Armor.SamuraiBelt.FrontKnot'}<=ids,
         'invalid or missing color regions')
    print('Verified HCC 2 catalog 5, 11 shader styles and',len(ids),'unique targets')
    heads=load('SourceArt/Heads.json')
    identities={h['id'] for h in heads}
    need(len(heads)==len(identities)==280 and
         Counter(h['profile'] for h in heads)=={'Female':140,'Male':140},'head inventory')
    cells={(sheet,row,col) for sheet in range(1,6) for row in range(4 if sheet==1 else 6)
           for col in range(10)}
    need({(h['sheet'],h['row'],h['col']) for h in heads}==cells,'head sheet coverage')
    need(not identities.intersection(item for ids in catalog['equipment'].values() for item in ids),
         'duplicate head and wardrobe IDs')
    print('Verified catalog 3 to 4 changes, 280 unique heads and complete coverage of five sheets')

def check_collection(source,profile,sets,body_keys,digest):
    info=load(source/'Collection.json')
    need(info['profile']==profile and info['sourceSha256']==digest,'collection source '+profile)
    need(info['masterSha256']==sha(source/f'SK_{profile}_Collection.blend'),'collection master '+profile)
    styles={style:spec['slots'] for style,spec in sets.items() if style!='Dawn' and profile in spec['profiles']}
    files={f'SK_{profile}_{style}{slot}.fbx':(style,slot) for style,slots in styles.items() for slot in slots}
    need(info['fbx'].keys()==files.keys(),'collection inventory '+profile)
    palette=info['palette']
    need('finishes' not in info and palette,'collection palette '+profile)
    for name,(rgb,rough,metal) in palette.items():
        need(name.startswith(tuple(styles)) and len(rgb)==3 and all(0<=v<=1 for v in [*rgb,rough,metal]),
             'invalid collection material '+name)
    if 'dyes' in info:
        need(info['dyes'].keys()==styles.keys(),'underlayer styles '+profile)
        for style,dyes in info['dyes'].items():
            colors=([.015,.022,.05],[.016,.023,.035],[.023,.015,.011]) if style=='Samurai' else (
                [.315,.006,.024],[.144,.006,.018],[.17,.016,.04])
            need(dyes==dict(zip(('TrailLeather','TrailTwill','TrailBoots'),colors)),style+' underlayer tints')
    for name,(style,slot) in files.items():
        item=info['fbx'][name]
        need(item['vertices']>0 and item['triangles']>0,name+' geometry')
        need(item['sha256']==sha(source/name),name+' digest')
        sections=set(item['materials'])
        need(0<len(sections)==len(item['materials']) and sections<=palette.keys() and
             all(s.startswith(style) for s in sections),name+' sections')
        control=FIT[slot]
        keys=set(item['keys'])
        need(len(keys)==len(item['keys']) and {control,control+'Small'}<=keys<=body_keys,name+' fit')
    print(profile,'verified collection master,',len(files),'armor FBX files, fit keys and palettes')

def check_armor(source, profile, equipment, body_keys, digest):
    armor=load(source/'Dawnwarden.json')
    need(armor['profile']==profile and armor['sourceSha256']==digest,'armor source '+profile)
    need(armor['masterSha256']==sha(source/f'SK_{profile}_Dawnwarden.blend'),'armor master '+profile)
    # Each slot needs its local fit pair. Other regional targets are optional
    # because the surfaces cover different parts of the two characters.
    need(set(armor['finishes'])==set(equipment['Finish']),'finish IDs')
    materials={'DawnSteel','DawnEdge','DawnGold','DawnCloth','DawnHide','DawnStone','DawnLining'}
    for palette in [armor['palette'],*armor['finishes'].values()]:
        need(set(palette)==materials,'incomplete armor palette')
        for rgb,rough,metal in palette.values():
            need(len(rgb)==3 and all(0<=v<=1 for v in [*rgb,rough,metal]),'invalid armor material')
    need(len(armor['fbx'])==len(FIT),'armor count '+profile)
    report_path=ROOT/'Docs/Tests/Dawnwarden.json'
    report=load(report_path)['profiles'][profile] if report_path.is_file() else None
    if report is not None:
        need(report['masterSha256']==armor['masterSha256'] and report['sourceSha256']==digest,
             'stale armor report '+profile)
        need(report['bones']==163 and len(report['parts'])==9 and
             report['isolatedEndpoints']==sum(len(r['keys']) for r in armor['fbx'].values()),
             'incomplete armor report '+profile)
        for pose,frames in [('Rest',1),('Idle',9),('Walk',9)]:
            clip=report['contactSamples'][pose]
            need(len(clip['frames'])==frames and set(clip['pairs'])==set(report['parts']) and
                 all(len(layer[k])==frames for layer in clip['pairs'].values() for k in ('skin','outfit')),
                 'incomplete armor samples '+profile+' '+pose)
    seen=set()
    for slot,control in FIT.items():
        filename=f'SK_{profile}_Dawn{slot}.fbx'
        record=armor['fbx'][filename]
        need(record['vertices']>0 and record['triangles']>0,filename+' geometry')
        need(record['sha256']==sha(source/filename),filename+' digest')
        sections=set(record['materials'])
        need(0<len(sections)==len(record['materials']) and sections<=materials,filename+' sections')
        seen.update(sections)
        keys=set(record['keys'])
        need(len(keys)==len(record['keys']) and {control,control+'Small'}<=keys<=body_keys,filename+' fit')
        if report is not None:
            sample=report['parts']['Dawn'+slot]
            need(sample['sha256']==record['sha256'] and sample['materialSlots']==record['materials'] and
                 all(sample[k]==record[k] for k in ('vertices','triangles')) and
                 sample['isolatedEndpoints']==len(keys),filename+' reimport record')
            need(1<=sample['maxInfluences']<=4 and sample['maxWeightSumError']<.0001 and
                 sample['maxSkinWeightChange']<.0001 and sample['maxBindElementError']<.01 and
                 sample['maxBasisOrShapeCoordinateErrorCm']<.01,filename+' reimport tolerances')
    need(seen==materials,'unused armor material '+profile)
    print(profile,'verified Dawnwarden master, 9 armor FBX files, fit keys and 3 finishes')

def verify_chart(profile,source,digest):
    art=ROOT/'SourceArt'
    chart=art/('Matrix.json' if profile=='Female' else 'MaleMatrix.json')
    config=load(chart)
    report=load('Docs/Tests/'+('' if profile=='Female' else 'Male')+'MatrixFit.json')
    training=load('Docs/Tests/Training.json')
    data=load(art/'FitBindings.json')
    record=data['profiles'][profile]
    wear=training['profiles'][profile]
    item=load(source/'Sports.json')
    filename='SK_'+profile+'_OutfitSport.fbx'
    spec=item['fbx'][filename]
    need(spec['sha256']==sha(source/filename)==wear['fbxSha256'],filename)
    need(set(spec['materials'])=={'SportTank','SportShorts','SportBand','SportPiping'},filename+' materials')
    need(wear['keys']==len(spec['keys']) and wear['maxInfluences']<=4 and wear['fbxErrorCm']<.001,'sports FBX')
    need(wear['masterSha256']==sha(source/f'SK_{profile}_Dawnwarden.blend')==
         item['masterSha256']==record['masterSha256'],'sports assembly')
    need(report['masterSha256']==digest and report['profile']==profile==config['profile'],'profile master')
    need(sha(chart)==report['matrixSha256']==wear['chartSha256']==record['chartSha256'],'chart digest')
    # Existing Matrix reports cover the original 14 meshes per profile.
    # Reconstruct the tested catalog by removing only the three new sets.
    # Signed controls, interactions and every original item must still match.
    tested=load(ARCHIVE)
    tested.pop('armorSets')
    for slot in FIT:
        tested['equipment'][slot]=tested['equipment'][slot][:1]
    historical=hashlib.sha256((json.dumps(tested,indent=2)+'\n').encode('utf-8')).hexdigest()
    valid={historical,sha(ARCHIVE)}
    need(all(doc['catalogSha256'] in valid for doc in (report,training,data)),'catalog')
    need(sha(art/'FitBounds.csv')==data['fitBoundsSha256'],'changed bounds')
    need(report['states']==wear['positions']==wear['armorStates']==400 and
         report['directionChecks']==4560 and report['garmentChecks']==1200,'matrix count')
    for doc,tests in ((report,['contacts','reversals','monotonicFailures']),
                      (wear,['contacts','reversals','armorContacts','armorReversals'])):
        need(not any(doc[key] for key in tests),'chart issue '+profile)
    need(len(record['fbx'])==14,'missing FBX bindings')
    for part,f in record['fbx'].items():
        need(sha(source/part)==f['sha256'],'stale bound mesh '+part)
    need(len(record['weights'])==400 and record['weights']['05-05']=={},'matrix weight count')
    need(config['baseline']==5 and config['unit']=='hundredths','unexpected scale')
    cols=set()
    for key in ('chest','pelvis'):
        controls=config[key]['keys']
        rows=config[key]['steps']
        need(not cols.intersection(controls) and len(set(controls))==len(controls),'chart keys')
        cols.update(controls)
        need(len(rows)==len(set(map(tuple,rows)))==20 and not any(rows[4]) and
             all(len(row)==len(controls) and all(type(k) is int and abs(k)<=100 for k in row)
                 for row in rows),'chart values')
    targets={k+suffix for k in cols for suffix in ('','Small')}
    for name,spec in record['fbx'].items():
        need(set(spec['targets'])<=targets, name+' chart target')
    need(targets==set(record['fbx'][f'SK_{profile}.fbx']['targets']),'missing body targets')
    for i in range(1,21):
        for j in range(1,21):
            weights=record['weights'][f'{i:02}-{j:02}']
            need(set(weights)<=targets and all(0<v<=1 for v in weights.values()),'bad weight')
    expected={(i,j,layer,region) for i in range(1,21) for j in range(1,21)
              for layer in ('Body','OutfitSport','OutfitB') for region in ('Torso','Seat','UpperThigh')}
    with (art/'FitBounds.csv').open(newline='') as f:
        rows=csv.reader(f)
        next(rows)
        for who,i,j,layer,region,*bounds in rows:
            if who!=profile:continue
            expected.remove((int(i),int(j),layer,region))
            b=list(map(float,bounds))
            need(len(b)==6 and all(math.isfinite(v) for v in b) and all(a<c for a,c in zip(b,b[3:])),'bounds')
    need(not expected,'missing matrix bounds')
    motion=load('Docs/Tests/SportsMotion.json')['profiles'][profile]
    preview=load('Docs/Tests/PreviewMotion.json')
    need(motion['masterSha256']==wear['masterSha256'] and motion['samples']==162 and
         len(motion['contacts'])==motion['casesWithContact'],'stale animation sample')
    need(preview['samples']==324 and not preview['contacts'],'LOD0 preview sportswear contacts')
    need(all(b<a for a,b in zip(load('Docs/Tests/Lod.json')[profile]['visible']['OutfitSport'],
              load('Docs/Tests/Lod.json')[profile]['visible']['OutfitSport'][1:])),'detail order')
    print(profile,'verified 400 pairs, 3600 regional bounds, sportswear FBX, armor and clothing reports')

def verify_armory():
    art=ROOT/'SourceArt'
    catalog=sha(ARCHIVE)
    chart=load('Docs/Tests/SizeArmor.json')
    original=load(art/'FitBindings.json')
    bindings=load(art/'ArmoryBindings.json')
    need(bindings['catalogSha256']==catalog==chart['catalogSha256'],'armory catalog')
    need(bindings['originalBindingsSha256']==sha(art/'FitBindings.json') and
         bindings['fitBoundsSha256']==sha(art/'FitBounds.csv'),'original fitting inputs')
    for profile,n in [('Male',17),('Female',30)]:
        src=art/profile
        digest=sha(src/f'SK_{profile}_Collection.blend')
        bind=bindings['profiles'][profile]
        old=original['profiles'][profile]
        r=chart['profiles'][profile]
        tested=load('Docs/Tests/Collection.json')['profiles'][profile]
        need(r['masterSha256']==bind['masterSha256']==digest==tested['masterSha256'],profile+' armor source')
        need(r['chartSha256']==bind['chartSha256']==old['chartSha256'] and
             bind['weights']==old['weights'] and len(bind['weights'])==400,profile+' fitting inputs')
        need(len(bind['fbx'])==n+5 and all(bind['fbx'][k]==v for k,v in old['fbx'].items()),profile+' bindings')
        for name,record in bind['fbx'].items():
            need(sha(src/name)==record['sha256'],'mesh digest '+name)
        need(r['steps']==list(range(1,21)) and r['states']==400 and len(set(r['armorPieces']))==n and
             r['meshStates']==400*n and r['layerChecks']==1200*n and
             not r['reversals'] and not r['contacts'],profile+' armor size sweep')
    m=load('Docs/Tests/ArmorMotion.json')
    need(m['checks']==9396 and m['samples']==324 and not m['contacts'],'armored preview motion')
    print('PASS 57 FBX bindings, 800 chart combinations, 56400 rest checks and 9396 motion checks')

def verify_vault():
    entries=[d for k in ('Forge','Formal','Beasts','Props') for d in load('SourceArt/'+k+'.json')]
    need(len(entries)==len(set(e['code'] for e in entries))==246,'vault codes')
    sheets={e['sheet'] for e in entries}
    need(len(sheets)==48 and all((ROOT/'SourceArt/Vault'/(key+'.webp')).is_file() for key in sheets),'reference sheets')
    files=set()
    for e in entries:
        if e['slot']=='Suit':
            need(len(e['pieces'])==9,'nine layers per outfit')
            for profile in ([e['profile']] if 'profile' in e else ['Female','Male']):
                files.add(e['code']+'-'+profile+'.glb')
        else:
            files.add(e['code']+'.glb')
    folder=ROOT/'Content/Vault'
    need(len(files)==261 and files=={f.name for f in folder.glob('*.glb')},'outfit and accessory files')
    with (folder/'Index.csv').open(encoding='utf8') as csvfile:
        index=list(csv.DictReader(csvfile))
    need(len(index)==261 and files=={e['File'] for e in index},'vault index')
    for f in index:
        with (folder/f['File']).open('rb') as glb:
            need(glb.read(4)==b'glTF','missing GLB header')
            glb.seek(12)
            length=int.from_bytes(glb.read(4),'little')
            glb.seek(length+28)
            need(glb.read(4)==(b'CLV1' if f['Slot']=='Suit' else b'CLS1'),'missing native payload')
    need(all((folder/(p+'.fit')).is_file() for p in ('Female','Male')),'fitting fields')
    print('PASS 246 designs on 48 source sheets, 261 GLBs with native payloads and both fitting fields')

def run():
    manifest=load('Docs/AssetManifest.json')
    files=manifest['files']
    index={f['path']: f for f in files}
    need(len(index)==len(files),'duplicate manifest entries')
    for rel,entry in index.items():
        p=(ROOT/rel).resolve()
        need(p.is_relative_to(ROOT) and p.is_file(),rel)
        need(p.stat().st_size==entry['bytes'] and sha(p)==entry['sha256'],rel)
        if 'upstream' in entry:
            need(entry.get('license')=='CC0-1.0',rel)
    print('Verified SHA-256 for',len(index),'manifest entries')
    art=ROOT/'SourceArt'
    catalog=load('SourceArt/Catalog.json')
    check_catalog(catalog)
    verify_armory()
    verify_vault()
    logical={k for k,g in catalog['morphs'].items() if g=='Body'}
    need(len(logical)==56 and {'Stature','BodyMass'}<=logical and catalog['version']==5,'signed controls')
    body={'BuildLean','BuildHeavy'}
    for key in logical-{'Stature','BodyMass'}:
        body.update((key+'Small',key))
    face=set(catalog['morphs'])-logical
    physical=body|face|set(catalog['expressions'])
    need(len(body)==110 and len(face)==20 and len(physical)==135,'active channel count')
    need(all(a in body and b in body and 0<c<1 for a,b,c in catalog['interactions']),'interaction rules')
    # The original FBX files, masters and sizing reports still include the
    # two inert physical endpoints. Check their full historical inventories.
    source_body=body|RETIRED
    source_physical=physical|RETIRED
    need(len(source_body)==112 and len(source_physical)==137,'source channel count')
    sizing=load('Docs/Tests/Sizing.json')['current']
    chest=load('Docs/Tests/ChestFit.json')['current']
    tally=Counter()
    for profile in catalog['profiles']:
        source=art/profile
        build=load(source/'Build.json')
        checks=load(source/'Validation.json')
        need(len(build['boneParents'])==checks['bones']==163,profile)
        need(set(build['morphs'])==source_physical and set(build['components']['Body']['keys'])==source_physical,profile)
        need(set(sizing[profile]['keys'])==source_body and sizing[profile]['directionChecks']==438,'sizing report')
        need(sizing[profile]['masterSha256']==sha(source/f'SK_{profile}.blend'),'stale sizing report')
        digest=sha(source/f'SK_{profile}.blend')
        check_armor(source,profile,catalog['equipment'],source_body,digest)
        check_collection(source,profile,catalog['armorSets'],source_body,digest)
        need(chest[profile]['masterSha256']==digest,'stale chest report')
        verify_rear(profile,digest)
        verify_chart(profile,source,digest)
        example=load('Docs/Tests/ExampleFit.json')[profile]
        need(example['masterSha256']==digest and example['checked']==6 and not example['overlaps'],
             'example fit report')
        region={k for k in body if k.startswith(('Breast','Glute'))}
        need(len(region)==52,'region controls')
        for section in ('Base','OutfitA','OutfitB'):
            need(region <= set(build['components'][section]['keys']),section+' regional controls')
        for report in ('ProjectedFit','RawFit'):
            fit=load('Docs/Tests/'+report+'.json')[profile]
            need(fit['masterSha256']==digest and fit['checked']==18831,report+' coverage')
            need(not any(len(x[0])<=1 for x in fit['overlaps']),report+' isolated contact')
        fit=load('Docs/Tests/ProjectedFit.json')[profile]
        need(not any(len(keys)==2 and 'Glutes' in keys for keys,_,_ in fit['overlaps']),
             'positive rear size pair contact')
        for prefix in ('Breast','Glute'):
            need(not any(len(k)==2 and all(key.startswith(prefix) for key in k)
                         for k,layer,n in fit['overlaps']),prefix+' regional pair contact')
        need(checks['source']['Body']['isolatedEndpoints']==137,'isolated endpoints')
        for group in ('source','fbx'):
            for mesh in checks[group].values():
                need(not any(len(row['keys'])==1 for row in mesh['reversals']),'isolated flip')
        print(profile,'combined stress cases with turned triangles',len(checks['source']['Body']['reversals']))
        need(len(build['fbx'])==4 and len(checks['clips'])==2,'export count')
        for rel,record in build['fbx'].items():
            need(record['sha256']==sha(source/rel),rel)
            need(checks['fbx'][rel]['triangles']==record['triangles'],rel)
            part=rel.removesuffix('.fbx').split('_')[-1]
            required=source_physical
            if part in ['OutfitA','OutfitB','Hair']:
                required=set(build['components'][part]['keys'])
                if part!='Hair':
                    need({'BuildLean','BuildHeavy','BreastSize','BreastSizeSmall','Glutes','GlutesSmall',
                          'FootSize','FootSizeSmall','ThighLength','ThighLengthSmall'}<=required,rel)
                else:
                    need({'HeadSize','HeadSizeSmall','NeckLength','NeckLengthSmall'}<=required,rel)
            need(set(record['keys'])==required==set(checks['fbx'][rel]['keyDisplacements']),rel)
        for name,clip in checks['clips'].items():
            need(clip['sha256']==sha(source/(name+'.fbx')),name)
            for shape,data in clip['samples'].items():
                for contacts in data['trianglePairOverlapsExcludingSkinCovered'].values():
                    tally['samples']+=len(contacts)
                    tally[shape]+=sum(v>0 for v in contacts)
        presets=list((ROOT/'Presets').glob(profile+'_*.hcc'))
        need(len(presets)==6,'preset count '+profile)
        for preset in presets:
            lines=preset.read_text(encoding='ascii').splitlines()
            need(lines[:3]==['HCC 1','catalog 4','profile '+profile] and lines[5]=='morphs 76' and
                 [line.partition(' ')[0] for line in lines[6:82]]==sorted(catalog['morphs']) and
                 lines[82]=='materials 1' and 'Outfit OutfitSport' in lines,preset.name)
        print(profile,'verified 4 original meshes, 2 motion files, 6 fit references and declared body channels')
    print('Animated garment contacts by shape test (known limitation)',dict(tally))
    need(tally['samples']==756,'incomplete report')
    project=load('CharacterLab.uproject')
    need(project['EngineAssociation']=='5.9','project target')
    plugin=ROOT/'Plugins/HumanCharacterCreator'
    modules=load(plugin/'HumanCharacterCreator.uplugin')['Modules']
    for module in modules:
        path=plugin/'Source'/module['Name']
        need((path/(module['Name']+'.Build.cs')).is_file(),'missing module rule')
        if module['Type']=='Runtime':
            for p in path.rglob('*'):
                if p.suffix in ('.cpp','.h','.cs'):
                    text=p.read_text()
                    need(not any(x in text for x in ['UnrealEd','CharacterCreatorEditor','EditorScriptingUtilities']),p)
    for py in (ROOT/'Tools').rglob('*.py'):
        if not {'node_modules','.venv','__pycache__'}.intersection(py.parts):
            compile(py.read_bytes(),str(py),'exec')
    print('PASS project descriptors, Python syntax and static runtime dependency screen')
    print('Unreal compilation, import and Windows packaging require the installed toolchain.')
if __name__=='__main__':
    try:
        run()
    except (OSError,ValueError,KeyError,SyntaxError) as exc:
        sys.exit(f'FAIL {exc}')
