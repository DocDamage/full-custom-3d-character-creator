"""Generate the logical preset catalog and verify its physical FBX bindings."""
from Art.shapes import catalog, PROFILES
from Art.sizing import PROPORTIONS, DETAIL_IDS, REAR_IDS
from pathlib import Path
import argparse
import json
import re

root = Path(__file__).resolve().parents[1]
dest = root / 'Plugins/HumanCharacterCreator/Source/CharacterCreatorRuntime/Public'
# The two retired physical keys remain in archived meshes. They have no
# live bindings, interaction rules, editor controls or randomization draws.
dormant = {'Beauty', 'BeautySmall'}
active = [key for key in PROPORTIONS if key not in dormant]
body = ['BodyMass', *active[:12], 'Stature', *active[12:]]
pairs = {'BodyMass': ('BuildLean', 'BuildHeavy')}
pairs.update({name: (name + 'Small', name) for name in active})
targets = {key for pair in pairs.values() for key in pair}

shapes = catalog(PROFILES[0])
groups = {name: spec['group'] for name, spec in shapes.items()}
for profile in PROFILES:
    actual = {name: spec['group'] for name, spec in catalog(profile).items()}
    if actual != groups:
        raise ValueError(f'Inconsistent morph groups in {profile}')
    found = {name for name, group in actual.items() if group == 'Body'}
    if found != targets | dormant:
        raise ValueError(f'{profile} missing {(targets | dormant) - found}, unexpected {found - targets - dormant}')

expressions = [name for name, group in groups.items() if group == 'Expression']
morphs = dict.fromkeys(body, 'Body')
morphs.update({name: group for name, group in groups.items() if group not in ('Body', 'Expression')})
assert len(morphs) == 76 and len(expressions) == 5 and len(targets) == 110
assert all(re.fullmatch('[A-Za-z]+', name) for name in [*groups, *morphs])
# Adjacent shrink fields can otherwise pull the same surface through
# itself. Attenuate only overlapping *rendered* keys. Inputs remain intact.
interactions = []
def influence(driver, amount, *children):
    assert driver in targets and set(children) <= targets
    interactions.extend((driver,child,amount) for child in children)
influence('BuildLean', .58, 'WaistSizeSmall','BellySizeSmall','HipSizeSmall','ChestSizeSmall',
          'GlutesSmall','UpperArmSizeSmall','ForearmSizeSmall','ThighSizeSmall','CalfSizeSmall',
          'MuscleSmall','ShoulderWidthSmall','NeckSizeSmall','BreastSizeSmall')
influence('MuscleSmall',.52,'UpperArmSizeSmall','ForearmSizeSmall','ThighSizeSmall',
          'CalfSizeSmall','ChestSizeSmall','ShoulderWidthSmall','NeckSizeSmall')
influence('ChestSizeSmall',.62,'ShoulderWidthSmall','BreastSizeSmall','NeckSize','UpperArmSizeSmall')
influence('HipSizeSmall',.64,'GlutesSmall','ThighSizeSmall')
influence('WaistSizeSmall',.67,'BellySizeSmall')
influence('HipSizeSmall',.40,'WaistSizeSmall')
influence('ChestSizeSmall',.29,'WaistSizeSmall')
influence('HandSizeSmall',.72,'WristSize','WristSizeSmall')
influence('FootSizeSmall',.72,'AnkleSize','AnkleSizeSmall')
influence('HeadSizeSmall',.66,'NeckSize','NeckSizeSmall')
influence('ShoulderWidthSmall',.43,'NeckSize')
influence('NeckLengthSmall',.48,'NeckSize')
influence('UpperArmLengthSmall',.38,'Muscle','UpperArmSize')
influence('ShinLengthSmall',.39,'FootSize')
# Eye sockets, nose and lips share tissue. Keep the three adjustments
# visible where adjacent endpoints meet, including when the head is small.
for driver in ('EyeScale','EyeScaleSmall','MouthScale','MouthScaleSmall'):
    influence(driver,.23,'NoseScale','NoseScaleSmall')
for driver in ('NoseScale','NoseScaleSmall'):
    influence(driver,.20,'EyeScale','EyeScaleSmall','MouthScale','MouthScaleSmall')

# Protect the shared central seam, and reserve room to lift a short torso.
detail_keys = [name+suffix for name in DETAIL_IDS for suffix in ('', 'Small')]
for source,amount in [('ChestSizeSmall',.62),('BuildLean',.30),('BreastSizeSmall',.60)]:
    influence(source,amount,*detail_keys)
for source in ('BreastLift','BreastLiftSmall','BreastHeight','BreastHeightSmall',
               'BreastLevel','BreastLevelSmall'):
    influence('TorsoLengthSmall',.58,source)
    for child in ('BreastLift','BreastHeight','BreastLevel'):
        if not source.startswith(child):
            influence(source,.28,child,child+'Small')
influence('BreastSpacingSmall',.40,'BreastCleavage','BreastWidth')
influence('BreastSpacing',.34,'BreastWidth','BreastAngle')
influence('BreastWidth',.30,'BreastSpacing','BreastSpacingSmall')
influence('BreastWidthSmall',.34,'BreastSpacingSmall','BreastAngleSmall')
influence('BreastSize',.33,'BreastLiftSmall','BreastHeight','BreastLevel','BreastLevelSmall')
for key in ('BreastUpper','BreastLower','BreastProjection','BreastRoundness','BreastBalance','BreastAngle'):
    for name in (key,key+'Small'):
        influence(name,.18,*(b+s for b in ('BreastUpper','BreastLower','BreastProjection','BreastRoundness','BreastBalance','BreastAngle') if key!=b for s in ('','Small')))

rear_keys = [name+suffix for name in REAR_IDS for suffix in ('','Small')]
for source,amount in [('HipSizeSmall',.61),('GlutesSmall',.57),('BuildLean',.25)]:
    influence(source,amount,*rear_keys)
for source in ('GluteLift','GluteLiftSmall','GluteHeight','GluteHeightSmall',
               'GluteLevel','GluteLevelSmall'):
    influence('ThighLengthSmall',.5,source)
    for child in ('GluteLift','GluteHeight','GluteLevel'):
        if not source.startswith(child):
            influence(source,.30,child,child+'Small')
influence('GluteSpacingSmall',.48,'GluteCrease','GluteWidth')
influence('GluteSpacing',.42,'GluteWidth','GluteAngle')
influence('GluteWidth',.38,'GluteSpacing','GluteSpacingSmall')
influence('GluteWidthSmall',.36,'GluteSpacingSmall','GluteAngleSmall')
influence('Glutes',.34,'GluteLiftSmall','GluteHeight','GluteLevel','GluteLevelSmall')
# Reserve room for the wider lower arc at opposing extremes. Positive
# rear size keeps its full strength. All four reductions fade to zero at rest.
influence('Glutes',.18,'BellySize')
influence('Glutes',.12,'ThighSizeSmall')
influence('Glutes',.06,'HipSizeSmall','ThighLengthSmall')
for key in ('GluteUpper','GluteLower','GluteProjection','GluteRoundness','GluteBalance','GluteAngle'):
    for name in (key,key+'Small'):
        influence(name,.21,*(b+s for b in ('GluteUpper','GluteLower','GluteProjection','GluteRoundness','GluteBalance','GluteAngle') if key!=b for s in ('','Small')))

# Leave clearance when a region is both compressed and rotated or spread.
# Only the specified pairs interact. The user's saved positions stay intact.
for parent,child,margin in (
    ('BreastCleavage','BreastWidth',.29), ('BreastSize','BreastLiftSmall',.20),
    ('GlutesSmall','GluteRoundnessSmall',.30), ('GlutesSmall','GluteProjectionSmall',.20),
    ('GlutesSmall','GluteLowerSmall',.20)):
    # Earlier rules can already reduce the child's amplitude when its parent
    # is at maximum. Apply this second reduction to the remaining displacement.
    existing = next((w for a,b,w in interactions if (a,b)==(parent,child)),0.)
    influence(parent,margin,child)
    influence(child,round(margin*(1.-existing),5),parent)

# Physical wardrobe definitions stay separate from head preset IDs.
# An absent Finish selects the default palette. It never refers to a mesh.
# Runtime guards check a representative local pair. The editor also checks
# each per-mesh manifest, including targets present on only one profile.
armor_fit = {'Head':'HeadSize','Shoulders':'ShoulderWidth','Cape':'TorsoLength',
             'Chest':'ChestSize','BackGear':'TorsoLength','Hands':'HandSize',
             'Belt':'WaistSize','Legs':'ThighSize','Feet':'FootSize'}
armor_sets = {
    'Dawn': {'profiles': PROFILES, 'slots': list(armor_fit)},
    'Samurai': {'profiles': PROFILES, 'slots': [s for s in armor_fit if s!='Cape']},
    'Obsidian': {'profiles': ['Female'], 'slots': [s for s in armor_fit if s not in ('Head','BackGear')]},
    'Mirror': {'profiles': ['Female'], 'slots': [s for s in armor_fit if s not in ('Head','BackGear','Cape')]},
}
finishes = ['Frost','Ember']
equipment = {'Outfit':['OutfitA','OutfitB','OutfitSport'], 'Hair':['Hair'],
             **{slot:[style+slot for style,spec in armor_sets.items() if slot in spec['slots']]
                for slot in armor_fit}, 'Finish':finishes}
result = {'interactions':interactions,'version': 5, 'profiles': PROFILES, 'morphs': morphs, 'expressions': expressions,
          'materials': {'SkinTone': [0, 1, 0.15]}, 'equipment': equipment, 'armorSets': armor_sets}


code = '''// Generated by Tools/catalog.py. Edit the generator to change starter definitions.
#pragma once
#include "Hcc/Core.h"
#include "HccHeadData.h"
#include "HccStyleData.h"
#include "HccVaultData.h"
#include <span>

namespace hcc {
struct BodyBinding {
    const char* id;
    const char* negative;
    const char* positive;
};
// Display order is independent of the sorted wire format and randomization order.
inline constexpr BodyBinding bodyControls[] = {
'''
for name in body:
    negative, positive = pairs.get(name, ('', ''))
    code += f'    {{"{name}", "{negative}", "{positive}"}},\n'
code += '''};

struct SizeInteraction { const char* source; const char* target; float strength; };
inline constexpr SizeInteraction sizeInteractions[] = {
'''
for source, target, strength in interactions:
    code+=f'    {{"{source}", "{target}", {strength}f}},\n'
code += '''};

struct ArmorBinding { const char* slot; const char* item; const char* fit; };
struct ArmorSet {
    const char* id;
    const char* name;
    std::span<const ArmorBinding> parts;
    IdSet profiles;
};
'''
labels = {style: 'Dawnwarden' if style=='Dawn' else style for style in armor_sets}
for style,spec in armor_sets.items():
    code += 'inline constexpr ArmorBinding '+labels[style].lower()+'[] = {\n'
    for slot in spec['slots']:
        assert armor_fit[slot] in pairs
        code += f'    {{"{slot}", "{style+slot}", "{armor_fit[slot]}"}},\n'
    code += '};\n'
code += 'inline const ArmorSet armorSets[] = {\n'
for style,spec in armor_sets.items():
    profiles=','.join(map(json.dumps,spec['profiles']))
    name = labels[style]
    code += f'    {{"{style}", "{name}", {name.lower()}, {{{profiles}}}}},\n'
code += '''};
inline constexpr const char* armorFinishes[] = {''' + ','.join(map(json.dumps,finishes)) + '''};

inline const Catalog& starter() {
    static const Catalog data = [] {
        Catalog c;
        c.version = 5;
        c.schema = 2;
        c.profiles = {"Male","Female"};
        for (const auto& control : bodyControls)
            c.controls.emplace(control.id, Control{"Body",-1,1,0,false,c.profiles});
        auto morph = [&](const char* id, const char* group) {
            c.controls.emplace(id, Control{group,0,1,0,false,c.profiles});
        };
'''
for name, group in morphs.items():
    if group != 'Body':
        code += f'        morph("{name}", "{group}");\n'
code += '''        c.controls.emplace("SkinTone", Control{"Skin",0,1,0.15f,true,c.profiles});
        c.items.emplace("OutfitSport", Item{"Outfit",c.profiles,1,0});
        c.items.emplace("OutfitA", Item{"Outfit",c.profiles,1,0});
        c.items.emplace("OutfitB", Item{"Outfit",c.profiles,1,0});
        c.items.emplace("Hair", Item{"Hair",c.profiles,0,0});
        for (const auto& style : armorSets)
            for (const auto& part : style.parts)
                c.items.emplace(part.item, Item{part.slot,style.profiles,0,0});
        for (const char* finish : armorFinishes)
            c.items.emplace(finish, Item{"Finish",c.profiles,0,0});
        for (const auto& style : styles)
            c.items.emplace(style.code,Item{style.slot,c.profiles,0,0});
        for (const auto& v : vaultAccessories)
            c.items.emplace(v.code,Item{v.slot,c.profiles,0,0});
        for (const auto& v : vaultSuits) {
            const auto profiles=*v.profile ? IdSet{v.profile} : c.profiles;
            for (int i=1;i<=9;i++) {
                const auto number=std::to_string(i);
                c.items.emplace(std::string(v.code)+"."+number,Item{"Layer"+number,profiles,0,0});
            }
        }
        for (const auto& setting : styleChoices) {
            const bool color=std::string_view(setting.slot)=="Dye";
            c.items.emplace(setting.code,Item{setting.slot,c.profiles,0,0,color ? "Hair" : "Wings"});
        }
        for (const auto& head : headPresets)
            c.items.emplace(head.id, Item{"Face",{head.profile},0,0});
        return c;
    }();
    return data;
}
inline const IdSet& expressions() {
    static const IdSet ids = {''' + ','.join(json.dumps(x) for x in expressions) + '''};
    return ids;
}
} // namespace hcc
'''

def head_table():
    """Pack the exact same preset data used by the offline preview into native code."""
    heads = json.loads((root/'SourceArt/Heads.json').read_text(encoding='utf-8'))
    scales = ['EyeScale', 'NoseScale', 'EarScale', 'MouthScale']
    keys = [key for key, group in morphs.items() if group in ('Head','Mouth','Nose','Ears')] + scales
    if len(keys) != 24 or not all(morphs[k]=='Body' for k in scales):
        raise ValueError('Unexpected head controls')
    lines = [
        '// Generated by Tools/catalog.py from SourceArt/Heads.json.',
        '#pragma once', '#include <array>', '#include <iterator>', '', 'namespace hcc {',
        '// Every row stores all head parameters. Unspecified inputs reset to neutral.',
        'inline constexpr const char* headControls[] = {',
        *[f'    "{key}",' for key in keys], '};',
        'struct HeadPreset {',
        '    const char* id;',
        '    const char* profile;',
        '    const char* code;',
        '    const char* group;',
        '    int sheet, row, col;',
        '    std::array<float, std::size(headControls)> values;',
        '    std::array<float, 3> rgb; // sRGB, 0 to 1',
        '};',
        'inline constexpr HeadPreset headPresets[] = {',
    ]
    def scalar(v, low=0):
        if type(v) not in (int,float) or not low <= v <= 1:
            raise ValueError(f'Invalid head parameter {v}')
        return repr(float(v))+'f'

    used = {item for ids in equipment.values() for item in ids}
    cells = set()
    for head in heads:
        identity = head['id']
        cell = tuple(head[k] for k in ('sheet','row','col'))
        values = head['values']
        if (identity in used or not re.fullmatch(r'[A-Za-z0-9_.-]{1,64}',identity) or
                head['profile'] not in PROFILES or not head['code'] or not head['group'] or
                any(type(n) is not int or n < 0 for n in cell) or cell in cells or
                len(head['rgb']) != 3 or not values or set(values)-set(keys)):
            raise ValueError(f'Invalid or duplicate head {identity}, {cell}')
        used.add(identity)
        cells.add(cell)
        labels = ', '.join(json.dumps(head[k], ensure_ascii=False) for k in ('id','profile','code','group'))
        location = ', '.join(map(str,cell))
        inputs = ', '.join(scalar(values.get(k,0), -1 if k in scales else 0) for k in keys)
        color = ', '.join(scalar(v) for v in head['rgb'])
        lines.append(f'    {{{labels}, {location}, {{{inputs}}}, {{{color}}}}},')
    if len(heads)!=280 or len({k[0] for k in cells})!=5 or {h['profile'] for h in heads}!=set(PROFILES):
        raise ValueError('Expected 280 heads from five sheets for both profiles')
    return '\n'.join([*lines,'};', '} // namespace hcc', ''])


def section_table():
    """Map controlled GLB directory order to shared semantic region IDs."""
    import struct
    lines=['// Generated by Tools/catalog.py from original GLB material names.',
           '#pragma once','#include <string_view>','#include <algorithm>','#include <iterator>',
           'namespace hcc {',
           'struct ShaderSection { const char* code; unsigned side,slot; const char* region; };',
           'inline constexpr ShaderSection shaderSections[] = {']
    regions={r['id'] for r in json.loads((root/'SourceArt/ColorRegions.json').read_text())['regions']}
    seen={}
    for folder in ('Styles','Vault'):
        for path in sorted((root/'Content'/folder).glob('*.glb')):
            with path.open('rb') as f:
                f.seek(12)
                size,tag=struct.unpack('<I4s',f.read(8))
                assert tag==b'JSON'
                meta=json.loads(f.read(size))
                f.seek(8,1)
                kind,count=struct.unpack('<4sI',f.read(8))
                assert kind in (b'CLS1',b'CLV1')
            code=meta['nodes'][0]['name']
            slot=meta['nodes'][0]['extras']['slot']
            slots={}
            for m,mesh in enumerate(meta['meshes']):
                side=0
                if slot=='Suit':piece='Outfits.'+code+'.'+str(m+1)
                elif slot=='Hair':piece='Hair.'+code
                elif slot=='Wings':
                    side={'Left':1,'Right':2,'Mount':0}[mesh['name'].split('_')[-1]]
                    piece='Wings.'+code+('.Mount','.Right','.Left')[side]
                elif slot=='Cape':piece='Capes.'+code
                else:piece='Accessories.'+code
                for primitive in mesh['primitives']:
                    i=primitive['material']
                    material=meta['materials'][i]['name']
                    region=piece if slot=='Hair' else piece+'.'+re.split('[ _]',material)[-1]
                    if region not in regions:raise ValueError(f'{path.name} missing {region}')
                    slots[i]=(side,region)
            assert len(slots)==count
            offsets=[0,0,0]
            for i in range(count):
                side,region=slots[i]
                key=(code,side,offsets[side])
                if seen.setdefault(key,region)!=region:raise ValueError(f'Inconsistent material region {key}')
                offsets[side]+=1
    for (code,side,index),region in sorted(seen.items()):
        lines.append(f'    {{"{code}",{side},{index},"{region}"}},')
    lines+=['};','inline const char* sectionRegion(std::string_view id,unsigned side,unsigned slot) {',
            '    const auto end=std::end(shaderSections);',
            '    auto it=std::lower_bound(std::begin(shaderSections),end,id,',
            '        [](const ShaderSection& a,std::string_view b){return std::string_view(a.code)<b;});',
            '    for (;it!=end && it->code==id;++it) if (it->side==side && it->slot==slot) return it->region;',
            '    return "";','}',
            'struct BroochSpan { const char* code; unsigned slot,begin,end; };',
            'inline constexpr BroochSpan broochSpans[] = {']
    for code,slot,begin,end in json.loads((root/'SourceArt/BroochMasks.json').read_text()):
        assert (code,0,slot) in seen and 'Capes.'+code+'.Clasp' in regions
        lines.append(f'    {{"{code}",{slot},{begin},{end}}},')
    return '\n'.join([*lines,'};','} // namespace hcc',''])

def shader_table():
    """Validate tables once and produce immutable C++ metadata, independent of UI state."""
    data = json.loads((root/'SourceArt/ShaderStyles.json').read_text(encoding='utf-8'))
    areas = json.loads((root/'SourceArt/ColorRegions.json').read_text(encoding='utf-8'))
    def identifier(value):
        if not re.fullmatch(r'[A-Za-z0-9_.-]{1,64}',value) or value in ('__proto__','prototype','constructor'):
            raise ValueError('Invalid rendering ID '+value)
        return value
    def row(*fields):
        return '    {'+', '.join(json.dumps(x,ensure_ascii=False) for x in fields)+'},'
    if data['revision'] != 1 or areas['revision'] != 1:
        raise ValueError('Update preset migration code for new rendering revisions')
    families=data['families']
    ids=[identifier(item['id']) for item in data['styles']]
    # Numeric shader branch IDs are part of the material contract. A layout
    # change needs an explicit corresponding change in CharacterSurface.hlsl.
    branches=['Realistic','Anime','SuperheroComic','HandPainted','NoirInk','Manga',
              'Cartoon','DarkFantasy','Watercolor','Clay','RetroPS1']
    if ids!=branches or len(set(families))!=8:
        raise ValueError('Unexpected shader catalog')
    lines=['// Generated by Tools/catalog.py from SourceArt/ShaderStyles.json and ColorRegions.json.',
           '#pragma once','namespace hcc {',
           f'inline constexpr unsigned shaderRevision={data["revision"]};',
           'struct ShaderDef { const char* id; const char* label; unsigned index; };',
           'inline constexpr ShaderDef shaderStyles[] = {']
    for index,item in enumerate(data['styles']):
        lines.append(row(item['id'],item['label'],index))
    lines+=['};','struct ShaderControl { const char* style; const char* key; const char* label;',
            '    unsigned low,high,step,initial; bool family; };',
            'inline constexpr ShaderControl shaderControls[] = {']
    for item in data['styles']:
        style=item['id']
        for key,initial in item['defaults'].items():
            spec=data['controls'][identifier(key)]
            lo,hi,step=(spec[k] for k in ('min','max','step'))
            if (not all(type(x) is int for x in (lo,hi,step,initial)) or not 0<=lo<=initial<=hi
                    or step<=0 or (hi-lo)%step or (initial-lo)%step or key in families):
                raise ValueError(f'Invalid control {style}/{key}')
            lines.append(row(style,key,spec['label'],lo,hi,step,initial,False))
        if style!='Realistic':
            for key in families:
                lines.append(row(style,identifier(key),key,0,100,5,100,True))
    lines+=['};','struct ColorRegion { const char* id; const char* label; const char* family;',
            '    const char* level; const char* group; const char* match; const char* parent; };',
            'inline constexpr ColorRegion colorRegions[] = {']
    ids={identifier(r['id']) for r in areas['regions']}
    if len(ids)!=len(areas['regions']) or len(ids)<768:
        raise ValueError('Empty or duplicate color region')
    for r in sorted(areas['regions'],key=lambda rec:rec['id']):
        if r['family'] not in families or r['level'] not in ('Piece','Material','Detail'):
            raise ValueError('Invalid region '+r['id'])
        parent=r['id'].rpartition('.')[0]
        if r['id']=='Armor.SamuraiBelt.FrontKnot': parent='Armor.SamuraiBelt.SamuraiBraid'
        elif r['id']=='Body.Face': parent='Body.Skin'
        if parent not in ids:parent=''
        lines.append(row(*(r[k] for k in ('id','label','family','level','group','match')),parent))
    return '\n'.join([*lines,'};','} // namespace hcc',''])

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--check',action='store_true',help='Check committed catalog and native tables')
args = parser.parse_args()
outputs = {
    root/'SourceArt/Catalog.json': json.dumps(result, indent=2)+'\n',
    dest/'HccStarterCatalog.h': code,
    dest/'HccHeadData.h': head_table(),
    dest/'HccShaderData.h': shader_table(),
    dest/'HccShaderSections.h': section_table(),
}
for path,text in outputs.items():
    if args.check:
        if not path.is_file() or path.read_text(encoding='utf-8') != text:
            raise SystemExit(f'{path.name} is stale. Run python Tools/catalog.py')
    else:
        path.write_bytes(text.encode('utf-8'))
if args.check:
    print('PASS catalog, native controls, heads and shader definitions match source data')
