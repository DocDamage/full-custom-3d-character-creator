// Windows native import smoke test. Start from Tests/StudioExport.mjs outputs.
// Every run uses new engine projects under Saved and never opens a user project.
import {spawnSync} from 'node:child_process'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {cpSync,copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const [blender,unity,unreal]=process.argv.slice(2)
assert(blender&&unity&&unreal,'Supply full paths to Blender, Unity and UnrealEditor-Cmd')
for(const exe of [blender,unity,unreal])assert(existsSync(exe),'Missing '+exe)
const root=join(mkdtempSync(resolve('Saved','Import-')),'NativeQA')
const path=(...parts)=>join(root,...parts)
console.log('Test files and logs:',root)
for(const dir of ['Fbx','UE/Config','UE/Content','Unity/Assets/Editor','Unity/Packages','Unity/ProjectSettings']){
  mkdirSync(path(dir),{recursive:true})
}
function run(exe,args,log,expected){
  const proc=spawnSync(exe,args,{windowsHide:true,stdio:log?'ignore':'pipe',encoding:'utf8'})
  if(proc.error)throw proc.error
  const details=log&&existsSync(log)?readFileSync(log,'utf8'):proc.stdout||''
  const lines=details.split(/\r?\n/)
  for(const line of lines)if(/^(LogPython: )?PASS |BindPose Matrix generation|invalid bind poses/i.test(line))console.log(line)
  if(/BindPose Matrix generation|invalid bind poses|rebind using the time zero pose/i.test(details)){
    throw Error('Unreal rejected the exported bind pose. See '+log)
  }
  if(proc.status!==0||expected&&!expected.every(name=>details.includes(name))){
    console.error(lines.filter(l=>/Error:|Exception|error CS/.test(l)).slice(-12).join('\n'))
    throw Error('Check failed in '+exe+' (exit '+proc.status+'). '+(log||proc.stderr||details.slice(-700)))
  }
}
for(const profile of ['Female','Male'])for(const target of ['unity','unreal']){
  const name=profile+'_'+target
  const glb=path('Fbx',name+'.glb'),dir=path('Fbx',name+'_FBX')
  copyFileSync('Saved/Check_'+profile+'.glb',glb)
  const prefix=['-b','--factory-startup','--python-exit-code','1','-P']
  run(blender,[...prefix,'Tools/Art/convert_character.py','--',glb,target])
  run(blender,[...prefix,'Tests/CheckFbx.py','--',target,dir],null,['PASS '+target])
  if(target==='unity'){
    const file='SK_'+name+'.fbx'
    mkdirSync(path('Unity/Assets',profile))
    copyFileSync(join(dir,file),path('Unity/Assets',profile,file))
    cpSync(join(dir,'Textures'),path('Unity/Assets',profile,'Textures'),{recursive:true})
  }
}
copyFileSync('Tests/CheckUnity.cs',path('Unity/Assets/Editor/CheckUnity.cs'))
writeFileSync(path('Unity/Packages/manifest.json'),JSON.stringify({dependencies:{'com.unity.modules.animation':'1.0.0'}}))
writeFileSync(path('Unity/ProjectSettings/ProjectVersion.txt'),'m_EditorVersion: 6000.7.0f1\n')
const unityLog=path('Unity.log')
run(unity,['-batchmode','-nographics','-quit','-projectPath',path('Unity'),'-executeMethod','CheckUnity.Run','-logFile',unityLog],
  unityLog,['PASS Unity','PASS texture Female Skin','PASS texture Male Eyes','A_Female_Idle','A_Female_Walk','A_Male_Idle','A_Male_Walk'])
const uproject=path('UE/LabImport.uproject'),ueLog=path('UE.log')
writeFileSync(uproject,JSON.stringify({FileVersion:3,EngineAssociation:'5.9',
  Plugins:['PythonScriptPlugin','EditorScriptingUtilities'].map(Name=>({Name,Enabled:true}))}))
const script=resolve('Tests/CheckUnreal.py').replaceAll('\\','/')
run(unreal,[uproject,'-run=pythonscript','-script='+script,'-unattended','-nosplash','-nop4','-nullrhi','-nosound',
  '-NoLogTimes','-NoShaderCompile','-abslog='+ueLog],ueLog,['PASS Character Lab native import','PASS texture Female Skin','PASS texture Male Eyes'])
