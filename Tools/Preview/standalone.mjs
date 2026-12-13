// Rebuild the portable edition using the checked-in scripts as data, never eval.
import {createHash} from 'node:crypto'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const root=new URL('../../',import.meta.url),read=file=>readFileSync(new URL(file,root),'utf8')
const html=read('CharacterLab.html'),marker=';window.geometry={};'
if(!html.includes(marker))throw Error('Missing offline geometry marker')
const parts={}
for(const profile of ['Female','Male']){
  parts[profile]=[1,2].map(i=>{
    const data=read('Offline/'+profile+'.'+i+'.js'),prefix='window.geometry.'+profile+(i===1?'=':'+=')+'"'
    if(!data.startsWith(prefix)||!data.endsWith('";\n'))throw Error('Invalid geometry '+profile+' '+i)
    return data.slice(prefix.length,-3)
  }).join('')
}
const result=html.replace(marker,()=>';window.geometry='+JSON.stringify(parts)+';')
mkdirSync(new URL('Saved/',root),{recursive:true})
const dest=new URL('Saved/CharacterLab.html',root)
writeFileSync(dest,result)
console.log(fileURLToPath(dest),createHash('sha256').update(result).digest('hex'))
