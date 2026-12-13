// Run with Node from the project root. For native equivalence, pipe the
// output of "node Tests/Catalog.mjs --heads" to "CrossCheck --heads".
import {readFileSync,readdirSync} from 'node:fs';
import {strict as assert} from 'node:assert';

const file=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const heads=JSON.parse(file('SourceArt/Heads.json'));
globalThis.window={labCatalog:{...JSON.parse(file('SourceArt/Catalog.json')),heads}};
const {read,write,names,headIndex,isBody}=await import('../Tools/Preview/wire.js');
const {applyHead,faceKeys}=await import('../Tools/Preview/gallery.js');
const emit=process.argv.includes('--heads');
assert.equal(names.length,76);
assert.equal(names.filter(isBody).length,56);
assert.equal(headIndex.size,280);
assert.equal(new Set(faceKeys).size,24);
assert(!names.includes('Beauty'));

function roundtrip(bytes){
  const s=read(bytes);
  const canonical=write(s);
  if(bytes.startsWith('HCC 1\ncatalog 4\n')){
    assert.equal(canonical,bytes.replace('HCC 1\ncatalog 4','HCC 2\ncatalog 5')
      .replace('\nend\n','\nshader Realistic\ndefaults 1\ntweaks 0\ncolors 0\nend\n'))
  }else assert.equal(canonical,bytes);
  assert(!Object.hasOwn(s.v,'Beauty'));
  return s
}

for(const dir of ['Presets','Examples']){
  const files=readdirSync(new URL('../'+dir+'/',import.meta.url)).filter(name=>name.endsWith('.hcc'));
  assert(files.length>0);
  for(const name of files)roundtrip(file(dir+'/'+name))
}
for(const [i,fixture] of ['Legacy_Travel','Sizing_Travel','Look_Travel'].entries()){
  const original=file('Tests/'+fixture+'.hcc');
  assert(original.startsWith('HCC 1\ncatalog '+(i+1)+'\n'));
  const upgraded=write(read(original));
  assert(upgraded.startsWith('HCC 2\ncatalog 5\n'));
  assert(upgraded.includes('\nmorphs 76\n'));
  assert(!upgraded.includes('\nBeauty '));
  assert.equal(roundtrip(upgraded).head,'');
  if(i===2){
    const expected=original.replace('HCC 1\ncatalog 3','HCC 2\ncatalog 5').replace('\nend\n','\nshader Realistic\ndefaults 1\ntweaks 0\ncolors 0\nend\n').replace('morphs 77','morphs 76')
      .replace('Beauty beae203a\n','');
    assert.equal(upgraded,expected);
    // Validate retired values before discarding them during import.
    for(const word of ['80000000','00000001','bf800001','7f800000','7fc00000']){
      assert.throws(()=>read(original.replace('Beauty beae203a','Beauty '+word)))
    }
    assert.throws(()=>read(original.replace('equipment 2\n','equipment 3\nFace MW01\n')));
    assert.throws(()=>read(original.replace('catalog 3','catalog 4')))
  }
}

const stream=[];
for(const h of heads){
  const base=file('Presets/'+h.profile+'_Average.hcc');
  const s=read(base);
  s.name=h.id;
  const plain=write(s);
  applyHead(s,h);
  const bytes=write(s);
  stream.push(bytes);
  const restored=roundtrip(bytes);
  assert.equal(restored.head,h.id);
  assert.equal(restored.profile,h.profile);
  assert(bytes.includes('\nFace '+h.id+'\n'));
  assert.throws(()=>read(bytes.replace('Face '+h.id+'\n','Face Unknown\n')));
  const other=h.profile==='Male'?'Female':'Male';
  assert.throws(()=>read(bytes.replace('profile '+h.profile+'\n','profile '+other+'\n')));
  for(const key of faceKeys)assert.equal(restored.v[key],Math.fround(h.values[key]??0));
  // Edits after selecting a head must survive an ordinary preset reload.
  restored.v.EyeScale=-.25;
  restored.v.HeadSize=.5;
  restored.armor.Head='DawnHead';
  const edited=roundtrip(write(restored));
  assert.equal(edited.head,h.id);
  assert.equal(edited.v.EyeScale,-.25);
  applyHead(edited,null);
  assert.equal(edited.head,'');
  assert.equal(edited.v.HeadSize,.5);
  assert.equal(edited.armor.Head,'DawnHead');
  assert(faceKeys.every(key=>edited.v[key]===0));
  applyHead(s,null);
  assert.equal(write(s),plain)
}
if(emit)process.stdout.write(stream.join(''));
else console.log('PASS catalog 1–4 migration, catalog 5 saves, all presets and examples, 280 head round trips, profile restrictions and independent helm and face edits.');
