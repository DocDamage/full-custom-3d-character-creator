// node Tests/StyleCases.mjs --emit | StyleCheck
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {strict as assert} from 'node:assert';
const load=name=>JSON.parse(readFileSync('SourceArt/'+name+'.json','utf8'));
const styles=load('Styles'),heads=load('Heads');
globalThis.window={labCatalog:{...load('Catalog'),styles,heads}};
const {read,write,isHood}=await import('../Tools/Preview/wire.js');
const {applyHead}=await import('../Tools/Preview/gallery.js');
const {full}=await import('../Tools/Preview/armor.js');
const emit=process.argv.includes('--emit'),examples=process.argv.includes('--examples');
if(examples)mkdirSync('Examples/Styles',{recursive:true});
const [hair,cape,wings]=['Hair','Cape','Wings'].map(slot=>styles.items.filter(d=>d.slot===slot));
assert.equal(new Set(styles.items.map(d=>d.code)).size,180);
assert.equal(wings.find(d=>d.code==='MECH-06').cell,6);
assert.equal(wings.find(d=>d.code==='MECH-07').cell,5);
const both=new Set();
for(const profile of ['Female','Male']){
  const source=read(readFileSync('Presets/'+profile+'_Average.hcc','utf8'));
  for(let i=0;i<60;i++){
    const s=structuredClone(source);
    s.name=profile+'_'+String(i+1).padStart(2,'0');
    applyHead(s,heads.filter(h=>h.profile===profile)[i*2]);
    s.cut=hair[i].code;s.hair=true;s.cloak=cape[i].code;s.wings=wings[i].code;
    s.dye=styles.settings.Dye[i%12];s.fold=(i%16)*5;s.span=50+(i%23)*5;
    const save=write(s);assert.equal(write(read(save)),save);
    assert(!save.includes('Beauty'));assert.equal(isHood(read(save)),cape[i].hood);
    for(const code of [s.cut,s.cloak,s.wings]){
      assert.throws(()=>read(save.replace(code,code.split('-')[0]+'-99')));
      both.add(profile+code)
    }
    assert.throws(()=>read(save.replace('Hair '+s.cut,'Hair Hair')));
    assert.throws(()=>read(save.replace('Wings '+s.wings,'Wings '+s.cut)));
    assert.throws(()=>read(save.replace('Dye '+s.dye,'Dye Unknown')));
    if(emit)process.stdout.write(save);
    if(examples)writeFileSync('Examples/Styles/'+s.name+'.hcc',save);
    full(s,'Dawn');assert(!s.cloak&&s.armor.Cape==='DawnCape');
    assert.equal(write(read(write(s))),write(s))
  }
}
assert.equal(both.size,360);
if(!emit)console.log('PASS 120 composite looks, 180 styles on each profile, 12 colors, every size and fold, armor cape replacement and invalid preset rejection.')
