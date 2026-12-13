"""Source of truth for gallery cards, HCC equipment and native controls."""
from pathlib import Path
import json,sys
root=Path(__file__).resolve().parents[1]
dest=root/'Plugins/HumanCharacterCreator/Source/CharacterCreatorRuntime/Public'
# Each row is in sheet order. The sixth and seventh mechanical cards are reversed.
groups={
'Hair':[
('FHS','Short & medium','Textured pixie cut|Classic blunt bob|Asymmetrical crop|Wavy lob / long bob|Undercut bob|French bob|Curly crop / short ringlets|Layered mullet / wolf cut|Textured shag|Tapered natural crop'),
('FHL','Long & flowing','Long straight with bangs|Long layered straight|Loose beach waves|Classic long waves|Deep voluminous curls|Long spiral ringlets|Side-swept waves|Half-up half-down waves|Layered blowout|Extra long straight / waist length'),
('FHB','Braids, buns & updos','High sleek ponytail|Braided crown updo|High topknot bun|Low messy chignon|Box braids / long braids|Space buns / double buns|Double Dutch braids|Cornrows into low bun|High messy bun with wisps|Dreadlock bun updo'),
('MHS','Short & fades','Classic buzz cut|Classic side part|High skin fade with textured crop|Short quiff with low fade|Pompadour with undercut|Slicked back undercut|Textured crew cut|Caesar cut|Curly high top fade|Short curly drop fade'),
('MHL','Medium & long','Medium messy shag|Medium curly mop|Classic slicked back|Curtains / 90s middle part|Man bun / top knot|Long layered waves|Surfer shag / shoulder waves|Half-up top knot|Medium layered fringe|Long straight'),
('MHT','Textured, braids & locs','Short dreadlocks / locs|Long dreadlocks|Cornrows|Braided undercut / man bun braids|Two-strand twists with fade|Medium afro twists|Dreadlock high top|Dreadlock ponytail|Classic afro|Zig-zag cornrows / pattern braids')],
'Cape':[
('CP','Classic & noble','Knightly cape|Fur-lined winter cloak|Royal ceremonial|Traveler’s hooded cloak|Vampire high-collar cape|Dual-tone hero cape|Ranger hooded mantle|Split duelist half-cape|Heavy traveling greatcoat|Elven leaf-brooch cape'),
('CP','Hero & tactical','Classic hero cape|Scalloped bat vigilante cape|Tactical combat cape|Asymmetrical tactical half-cape|Tattered shroud & cowl|High-tech glider cape|Armored mantle cape|Split-tail trench cape|Cybernetic utility cape|Stealth optical shroud'),
('CP','Fantasy & magic','Archmage hooded cloak|Necromancer cultist cowl|Druid wildwood cloak|Mystic runed shroud|Runebound sorcerer mantle|Paladin holy mantle|Alchemist utility cloak|Voidcaster shadow cloak|Desert nomad shroud|Frost mage ice mantle'),
('CP','Horror & wasteland','Shredded wraith shroud|Post-apocalyptic scavenger cloak|Barbarian pelt & hide cape|Executioner heavy cowl|Plague doctor waxed cloak|Cursed ghostly wrap|Thief ragged cloak|Swamp stalker moss cloak|Pirate captain sea-worn cape|Fiend spiked dark cape'),
('CP','Tech & cybernetics','Carbon-fiber tech cape|Cyberpunk neon-lined shroud|Holographic energy cape|Exo-suit armored cape|Starship captain greatcape|Bounty hunter tech cape|Nanotech segmented cape|EVA hazard cape|Heavy mech-mantle|Synth-leather cyber-cloak'),
('CP','Elemental & mythic','Phoenix fire cape|Celestial starlight cloak|Crystalline frost cape|Storm lightning cloak|Spectral ghostly shroud|Living flora / forest mantle|Abyssal void cloak|Divine radiance golden cape|Oceanic waterfall cape|Dragon-scale overcloak')],
'Wings':[
('FTH','Feathered & celestial','Angelic white|Golden celestial|Dark raven|Eagle raptor|Phoenix fire|Fallen angel|Barn owl|Seraphim multi-tier|Peacock mythic|Shadow dark angel'),
('DRC','Dragon & bat','Green dragon|Red wyvern|Black dragon|Bat wing|Albino dragon|Bronze dragon|Spiked wyrm|Sea-serpent fin-wing|Ancient dragon|Shadow draconic'),
('INS','Insect & fairy','Fairy gossamer|Monarch butterfly|Dragonfly|Luna moth|Cicada|Honeybee / wasp|Beetle elytra|Sylvan leaf|Glasswing|Fae moth'),
('FND','Fiend & horror','Pit fiend|Skeletal bone|Succubus / incubus|Eldritch tendril|Gargoyle stone|Brimstone magma|Chitinous horror|Shadow imp|Flesh / sinew|Tattered fiend'),
('MECH','Mechanical & cybernetic','Steampunk clockwork|Cyber-jet thruster|Segmented razor blades|Biomechanical piston|Solar energy foil|Nano plasma shards|Industrial iron|VTOL drone rotor|Clockwork filigree|Heavy aerospace'),
('ELE','Elemental & energy','Blazing fire|Crystalline frost|Lightning storm|Spectral ghostly|Void nebula|Amethyst gem crystal|Arcane light-rune|Umbral shadow smoke|Water cascade|Living nature flora')]}
dyes=dict(Ink='1c1a21',Espresso='39231c',Chestnut='6c4030',Honey='c78c4a',Blond='f3d498',Copper='ac4925',Rose='be4664',Aubergine='603080',Ocean='235d9e',Jade='168477',Silver='a6a5ad',Pearl='eee9df')
hoods={4,7,15,20,21,22,31,34,37,38}
entries=[]
for slot,sets in groups.items():
 for sheet,(prefix,title,items) in enumerate(sets,1):
    assert len(items.split('|'))==10
    for cell,name in enumerate(items.split('|')):
        n=cell+1
        if prefix=='MECH' and n in (6,7):n=13-n
        if slot=='Cape':n+=10*(sheet-1)
        entries.append(dict(code=f'{prefix}-{n:02}',slot=slot,group=title,name=name,sheet=sheet,cell=cell,hood=slot=='Cape' and n in hoods))
assert len(set(t['code'] for t in entries))==180
settings=dict(Dye=list(dyes),Span=[f'Span{x}' for x in range(50,161,5) if x!=100],Fold=[f'Fold{x}' for x in range(5,76,5)])
def write(p,text):
 if '--check' in sys.argv:assert p.read_text(encoding='utf-8')==text,p
 else:p.write_text(text,encoding='utf-8')
write(root/'SourceArt/Styles.json',json.dumps(dict(items=entries,dyes=dyes,settings=settings),indent=1,ensure_ascii=False)+'\n')
s="""// Generated by Tools/styles.py
#pragma once
namespace hcc {
struct StyleEntry { const char* code; const char* slot; const char* group; const char* name; bool hood; };
inline constexpr StyleEntry styles[] = {
"""
for h in entries:
 fields=', '.join(json.dumps(h[k],ensure_ascii=False) for k in ['code','slot','group','name','hood'])
 s+='  {'+fields+'},\n'
s+='''};
struct StyleChoice { const char* code; const char* slot; unsigned value; };
inline constexpr StyleChoice styleChoices[] = {
'''
for slot,items in settings.items():
 for code in items:
    n=('0x'+dyes[code]) if slot=='Dye' else code[len(slot):]
    s+=f'  {{"{code}","{slot}",{n}}},\n'
s+='};\n}\n'
write(dest/'HccStyleData.h',s)
print('Verified 18 sets, 180 unique styles, 12 colors and wing settings')
