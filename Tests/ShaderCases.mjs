// node Tests/ShaderCases.mjs --emit | ShaderCheck | node Tests/ShaderCases.mjs --verify
import {readFileSync,writeFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
const load=k=>JSON.parse(readFileSync('SourceArt/'+k+'.json','utf8'));
const renderData={...load('ShaderStyles'),...load('ColorRegions')};
globalThis.window={renderData,labCatalog:{...load('Catalog'),heads:load('Heads'),styles:load('Styles'),
    vault:['Forge','Formal','Beasts','Props'].flatMap(load)}};
const {write,read,roll,defaultRender,canRender}=await import('../Tools/Preview/wire.js');
const source=readFileSync('Examples/Look_Female_Samurai.hcc','utf8');
const s=read(source);
assert.deepEqual(s.render,defaultRender());
const r=s.render;
r.style='NoirInk';r.tweaks={Anime:{Metal:65,Outline:9},NoirInk:{Coverage:55,Edge:20,Hair:75}};
r.colors={'Armor.SamuraiBelt.FrontKnot':{enabled:true,mode:'Custom',hex:'ea1634'},
          'Eyes.Left.Iris':{enabled:true,mode:'Custom',hex:'0ab5ff'},
          'Capes.CP-06':{enabled:true,mode:'Original',hex:''},
          'Capes.CP-06.Clasp':{enabled:true,mode:'Monochrome',hex:''},
          'Wings.FTH-08.Right':{enabled:false,mode:'Original',hex:''}};
const good=write(s);
assert.equal(write(read(good)),good);
const fixture='Tests/Shader_Travel.hcc';
if(process.argv.includes('--fixture'))writeFileSync(fixture,good);
else assert.equal(readFileSync(fixture,'utf8'),good);
for(const bad of [
  good.slice(0,-1),good+'!',good.replace('HCC 2','HCC 1'),good.replace('catalog 5','catalog 4'),
  good.replace('defaults 1','defaults 2'),good.replace('NoirInk','Unknown'),
  good.replace('ea1634','Ea1634'),good.replace('ea1634','e0000x'),good.replace('ea1634','-'),
  good.replace('Original -','Original ea1634'),good.replace(' 0 Original',' 3 Original'),
  good.replace('Eyes.Left.Iris','Eyes.Both.Iris'),good.replace('Capes.CP-06.Clasp','Capes.CP-06'),
  good.replace('Anime Metal 65','Anime Metal 66'),good.replace('Anime Metal 65','Anime Outline 9'),
  good.replace('Anime Metal 65','NoirInk Pattern 75'),good.replace('NoirInk Hair 75','NoirInk Hair 075'),
  good.replace('colors 5','colors 99999'),good.replace('tweaks 5','tweaks 0'),
  source.replace('HCC 1','HCC 2'),source.replace('end\n','shader Anime\nend\n')]){
  assert.throws(()=>read(bad));
}
const base=read(source),colored=read(good);
roll(base,1234,new Set());roll(colored,1234,new Set());
assert.deepEqual(base.v,colored.v);
assert.deepEqual(colored.render,r);
const cases=[];
for(const {id} of renderData.styles) {
  r.style=id;
  const bytes=write(s);
  assert.equal(write(read(bytes)),bytes);cases.push(bytes)
}
const areas=renderData.regions.slice().sort((a,b)=>b.id.length-a.id.length);
r.colors=Object.fromEntries(areas.slice(0,768).map(({id})=>[id,{enabled:true,mode:'Custom',hex:'123456'}]));
for(const {id,defaults} of renderData.styles.slice(1)){
  r.tweaks[id]=Object.fromEntries(Object.keys(defaults).map(k=>[k,renderData.controls[k].max]));
  for(const key of renderData.families)r.tweaks[id][key]=100
}
const large=write(s);
assert.equal(write(read(large)),large);assert(large.length<=65536);cases.push(large);
r.colors[areas[768].id]={enabled:true,mode:'Original',hex:''};
assert.equal(canRender(s,r),false);assert.throws(()=>write(s));
const check=process.argv.includes('--verify');
if(check)assert.equal(readFileSync(0,'utf8'),cases.join(''));
if(process.argv.includes('--emit'))process.stdout.write(cases.join(''));
else console.log('PASS 11 styles, 768 longest IDs and all tweaks in',large.length,'bytes, migrated catalog 4, strict malformed inputs and same-seed draws'+(check?', exact JS → C++ → JS bytes':''));
