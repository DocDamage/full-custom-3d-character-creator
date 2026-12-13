// Regenerate a bald sportswear starter HCC for each sheet portrait.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {strict as assert} from 'node:assert';
const root=new URL('../../',import.meta.url);
const data=f=>readFileSync(new URL(f,root),'utf8');
const heads=JSON.parse(data('SourceArt/Heads.json'));
globalThis.window={labCatalog:{...JSON.parse(data('SourceArt/Catalog.json')),heads}};
const {applyHead}=await import('./gallery.js');
const {read,write}=await import('./wire.js');
for(const h of heads){
  const s=read(data('Presets/'+h.profile+'_Average.hcc'));
  s.hair=false;
  s.name=h.profile+'_'+h.code;
  applyHead(s,h);
  const bytes=write(s);
  assert.equal(read(bytes).head,h.id);
  const dir=new URL('Examples/Heads/'+h.profile+'/',root);
  mkdirSync(dir,{recursive:true});
  writeFileSync(new URL(s.name+'.hcc',dir),bytes);
}
console.log(heads.length,'starter looks generated');
