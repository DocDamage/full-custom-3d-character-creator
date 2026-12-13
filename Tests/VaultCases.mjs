import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {strict as assert} from 'node:assert';
const load=k=>JSON.parse(readFileSync('SourceArt/'+k+'.json','utf8'));
const vault=['Forge','Formal','Beasts','Props'].flatMap(load),heads=load('Heads'),styles=load('Styles');
globalThis.window={labCatalog:{...load('Catalog'),heads,styles,vault}};
const {read,write,suitAt,vaultIndex,covered}=await import('../Tools/Preview/wire.js');
const {applyHead}=await import('../Tools/Preview/gallery.js');
const {switchProfile}=await import('../Tools/Preview/armor.js');
assert.equal(vaultIndex.size,246);
const emit=process.argv.includes('--emit'),examples=process.argv.includes('--examples');
if(examples)mkdirSync('Examples/Vault',{recursive:true});
let n=0;
function check(s){
  const data=write(s);assert.equal(write(read(data)),data);
  assert(!data.includes('Beauty'));n++;
  if(emit)process.stdout.write(data)
}
for(const profile of ['Female','Male']){
  const base=read(readFileSync('Presets/'+profile+'_Average.hcc','utf8'));
  const catalog=vault.filter(d=>!d.profile||d.profile===profile);
  const suits=catalog.filter(d=>d.slot==='Suit');
  const assets=catalog.filter(d=>d.slot!=='Suit');
  const faces=heads.filter(h=>h.profile===profile);
  for(const [i,d] of suits.entries()){
    const s=structuredClone(base);s.name=d.code+'-'+profile;
    for(let k=1;k<=9;k++)s.extra['Layer'+k]=d.code+'.'+k;
    s.outfit='OutfitSport';s.hair=true;s.cut=profile==='Male'?'MHS-04':'FHB-03';s.dye='Espresso';
    applyHead(s,faces[i%9]);
    check(s);
    const text=write(s);
    if(examples)writeFileSync('Examples/Vault/'+s.name+'.hcc',text);
    assert.throws(()=>read(text.replace(d.code+'.2',d.code+'.1')));
    assert.throws(()=>read(text.replace(d.code+'.3',d.code+'.03')));
    assert.equal(suitAt(s,2),d.code);
    if(d.code==='ARM-01')assert(covered(s));
    switchProfile(s,profile==='Female'?'Male':'Female');
    assert.equal(suitAt(s,0),d.profile?'':d.code)
  }
  for(const d of assets){
    const s=structuredClone(base);s.extra[d.slot]=d.code;
    check(s);
    const text=write(s);
    assert.throws(()=>read(text.replace(d.code,'XX-99')));
    assert.throws(()=>read(text.replace(d.code,d.slot==='Horns'?'TL-01':'HN-01')))
  }
  for(let i=0;i<10;i++){
    const s=structuredClone(base);s.name='Mixed-'+profile+'-'+(i+1);
    s.outfit='OutfitSport';s.cut=profile==='Male'?'MHS-07':'FHB-03';s.hair=true;s.dye='Ink';
    applyHead(s,faces[50+i%5]);
    for(let k=2;k<10;k++)s.extra['Layer'+k]=suits[(i+k)%15].code+'.'+k;
    const prefix=i%3+1;
    Object.assign(s.extra,{Horns:'HN-'+String(1+i*3).padStart(2,'0'),Tail:'TL-'+String(2+i*3).padStart(2,'0'),
      Pouch:'GE'+prefix+'-07',Prop:'ST'+prefix+'-03',Quiver:'BW'+prefix+'-04'});
    check(s);if(examples)writeFileSync('Examples/Vault/'+s.name+'.hcc',write(s))
  }
}
assert.equal(n,503);
if(!emit)console.log('PASS 39 suits, 444 accessory cases and 20 mixed looks. Wrong slots, invalid IDs and profile mismatches tested.')
