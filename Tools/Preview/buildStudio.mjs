// Rebuild from the checked-in offline data, without a Blender installation.
import {buildSync} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {readFileSync as read, writeFileSync as write, mkdirSync, existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {join} from 'node:path'
const here=fileURLToPath(new URL('.',import.meta.url))
process.chdir(join(here,'../..'))
const text=f=>read(f,'utf8'),hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const html=text('CharacterLab.html')
const data=html.match(/<script>(window\.renderData=[\s\S]*?);window\.geometry=/)?.[1]
if(!data||!data.includes('window.fitLibrary='))throw Error('Missing embedded reference catalog')
function packed(profile){
  return [1,2].map(i=>{
    const js=text('Offline/'+profile+'.'+i+'.js')
    const prefix='window.geometry.'+profile+(i===1?'=':'+=')+'"'
    if(!js.startsWith(prefix)||!js.endsWith('";\n'))throw Error('Corrupt '+profile+' part '+i)
    return js.slice(prefix.length,-3)
  }).join('')
}
if(process.argv.includes('--extract')){
  mkdirSync('Saved/Pack',{recursive:true})
  const lod=JSON.parse(data.split('window.lodData=')[1].split(';window.labCatalog=')[0])
  for(const profile of ['Female','Male']){
    const bin=Buffer.from(packed(profile),'base64'),base='Saved/Pack/'+profile
    write(base+'.gz',bin);write(base+'.glb',gunzipSync(bin));write(base+'.lod.gz',Buffer.from(lod[profile],'base64'))
  }
  process.exit()
}
const {outputFiles:[js]}=buildSync({absWorkingDir:here,entryPoints:['app.js'],bundle:true,minify:true,legalComments:'none',write:false,loader:{'.cmd':'text','.py':'text'}})
const copyright='<!--\n'+text('Tools/Preview/node_modules/three/LICENSE')+'\nMakeHuman CC0 core + system art, https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html\n-->'
const looks=Object.fromEntries(['Scarlet','Aeriel','Multi'].map(n=>[n,text('Examples/Shaders/'+n+'.hcc')]))
const output=text('Tools/Preview/index.html').replace('<!--LICENSE-->',()=>copyright)
  .replace('/*CSS*/',()=>text('Tools/Preview/style.css')+'\n'+text('Tools/Preview/studio.css'))
  .replace('/*DATA*/',()=>data.replace(/;window\.studioLooks=[\s\S]*$/,'')+';window.studioLooks='+JSON.stringify(looks)+';window.geometry={};')
  .replace('/*LOGIC*/',()=>js.text.replaceAll('</script','<\\/script'))
write('CharacterLab.html',output)
await import('./standalone.mjs')
if(process.argv.includes('--manifest')){
  const name='Docs/AssetManifest.json',manifest=JSON.parse(text(name))
  const extra=process.argv.slice(process.argv.indexOf('--manifest')+1)
  for(const path of extra)if(!manifest.files.some(f=>f.path===path))manifest.files.push({path,source:'project'})
  for(const entry of manifest.files){
    if(!existsSync(entry.path))throw Error('Missing '+entry.path)
    const bytes=read(entry.path),sha=hash(bytes)
    if(sha!==entry.sha256 && !extra.includes(entry.path))throw Error('Unexpected change in '+entry.path)
    Object.assign(entry,{sha256:sha,bytes:bytes.length})
  }
  manifest.files.sort((a,b)=>a.path===b.path?0:a.path<b.path?-1:1)
  write(name,JSON.stringify(manifest,null,2)+'\n')
}
console.log('Git distribution',Buffer.byteLength(output),'bytes')
