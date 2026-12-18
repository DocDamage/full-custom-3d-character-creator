import {exportCharacter} from './export-rig.js';
import python from '../Art/convert_character.py';
import windows from '../Art/Convert.cmd';

const destinations={
  glb:['GLB · Blender, web & other 3D apps','Rigged GLB with embedded textures, vertex colors and all visible equipment. Open with a glTF 2.0 importer.'],
  godot:['Godot · GLB','Copy the rigged GLB into your Godot project. Open the imported scene to access the skeleton, materials and any animation clips.'],
  unreal:['Unreal Engine · FBX conversion kit','Extract the ZIP. Run Convert.cmd with Blender installed to make a skeletal FBX and separate animation files. The kit includes a GLB and instructions for macOS and Linux.'],
  unity:['Unity · FBX conversion kit','Extract the ZIP. Run Convert.cmd with Blender installed to make an FBX with embedded clips. Use Generic rig import. The kit includes a GLB and instructions for macOS and Linux.'],
  mixamo:['Mixamo · T-pose OBJ','Unrigged character in fitted sportswear. Excludes equipment, hair, textures and animation to help the auto-rigger. Upload the OBJ to Mixamo yourself.'],
  obj:['OBJ · Static geometry','Rest pose with all visible equipment and UV coordinates. Geometry only. Choose GLB for colors, textures and motion.']
};
const utf8=s=>new TextEncoder().encode(s);
const crcTable=Uint32Array.from({length:256},(_,v)=>{
  for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0);
  return v
});
// A small, uncompressed ZIP. Names are generated locally and all are ASCII.
// The GLB already contains compressed images.
function kitZip(files){
  const pieces=[],dir=[];
  let offset=0,dirLength=0;
  for(const [key,bytes] of Object.entries(files)){
    let crc=0xffffffff;
    for(const byte of bytes)crc=crcTable[(crc^byte)&255]^(crc>>>8);
    const name=utf8(key),h=new DataView(new ArrayBuffer(30));
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);
    h.setUint16(12,33,true);h.setUint32(14,crc^0xffffffff,true);
    h.setUint32(18,bytes.length,true);h.setUint32(22,bytes.length,true);
    h.setUint16(26,name.length,true);
    const d=new DataView(new ArrayBuffer(46));
    d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);
    new Uint8Array(d.buffer,6,26).set(new Uint8Array(h.buffer,4));
    d.setUint32(42,offset,true);
    dir.push(d,name);dirLength+=46+name.length;
    pieces.push(h,name,bytes);offset+=30+name.length+bytes.length
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);end.setUint16(8,dir.length/2,true);end.setUint16(10,dir.length/2,true);
  end.setUint32(12,dirLength,true);end.setUint32(16,offset,true);
  return new Blob([...pieces,...dir,end],{type:'application/zip'})
}

async function packageKit(blob,stem,target){
  const file=stem+'.glb';
  const guide=`Character Lab  /  ${target==='unreal'?'Unreal Engine':'Unity'}

Extract this folder first. The GLB is already usable in Blender and other glTF tools.
FBX conversion runs on your computer and needs Blender. No upload or engine install is required.

Windows
Run Convert.cmd inside this folder. If Blender is in a custom location, set BLENDER_EXE
to the full path of blender.exe. You can also use the command below.

macOS or Linux
Open a terminal in this folder. Substitute the Blender executable path if necessary.
blender -b --factory-startup --python-exit-code 1 -P convert_character.py -- "${file}" ${target}

The converter creates a new folder beside the GLB. Use the generated SK_ file.
${target==='unreal'?
'Import it as a new Skeletal Mesh, then import any separate animation FBX files against that Skeleton. Select Replace for vertex color import.':
'Copy the FBX and Textures folder into Assets. Choose Generic on the Rig tab, then inspect the takes on the Animation tab.'}
The source GLB uses metres and Y up. Review character height and orientation after import.
For painted parts, multiply vertex color by the base color in your engine material.
Check lash transparency, double-sided surfaces and texture assignments after FBX import.
This rig has its own bone names. A different animation skeleton requires retargeting.
`;
  return kitZip({[file]:new Uint8Array(await blob.arrayBuffer()),'Convert.cmd':utf8(windows.replace(/\r?\n/g,'\r\n')),
    'convert_character.py':utf8(python),'Read Me.txt':utf8(guide)})
}

export function installExport({getScene,getState,status}){
  const $=id=>document.getElementById(id),dlg=document.createElement('dialog');
  dlg.id='exportDialog';dlg.setAttribute('aria-labelledby','exportTitle');
  dlg.innerHTML=`<style>
  #exportDialog{padding:24px;border:1px solid #465457;border-radius:14px;width:min(460px,93vw);background:#191f23;color:#eef5f6;box-shadow:0 24px 70px #05080c77}
  #exportDialog::backdrop{background:#080d11ad}
  #exportDialog h2{font-size:21px;margin:0 0 19px;letter-spacing:-.03em}
  #exportDialog select{width:100%;margin:7px 0}
  #exportDialog p{line-height:1.52;font-size:13px;color:#c3cdd1;margin:9px 0 17px}
  #exportDialog small{display:block;color:#a5b1b8;font-size:12px;line-height:1.5;margin:12px 0 20px}
  #exportDialog input{accent-color:#a1e1cb;margin:0 5px 0 0}
  #exportNote{overflow-wrap:anywhere;color:var(--green);font-size:12px;margin:0 0 12px}
  </style><h2 id="exportTitle">Export character</h2>
  <label for="exportTarget">Destination</label><select id="exportTarget"></select>
  <p id="exportHelp"></p>
  <div id="materialPreview" hidden></div>
  <div id="exportSummary"></div>
  <label id="clipLine"><input type="checkbox" id="exportClips" checked> Include Idle and Walk</label>
  <small>Full detail · Current shape and expression baked in<br>3D files use standard materials. Shader Style effects stay in the preview. Save HCC for editable settings and PNG for the rendered look.</small>
  <div role="status" id="exportNote"></div>
  <div class="row"><button id="exportCancel">Close</button><span class="fill"></span>
  <button class="primary" id="exportGo">Download</button></div>`;
  document.body.append(dlg);
  const target=$('exportTarget'),go=$('exportGo'),cancel=$('exportCancel'),clips=$('exportClips'),note=$('exportNote');
  for(const [value,[label]] of Object.entries(destinations))target.add(new Option(label,value));
  let busy=false;
  const format=()=>['unity','unreal'].includes(target.value)?'zip':['mixamo','obj'].includes(target.value)?'obj':'glb';
  const title=()=>($('name').value.trim()||getState().name||'Hero').replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,64);
  function inspect(){
    const {group,comparisonImages}=getScene()
    if(!group?.fit)return
    const mix=target.value==='mixamo',rigged=format()!=='obj'
    const mats=new Set(),bones=new Set()
    let tris=0,verts=0,bad=0
    const sport=mix||group.parts.some(p=>p.visible&&p.material.name==='SportShorts')
    function visit(p){
      if(p.isBone)bones.add(p.name)
      if(!p.isMesh||p.userData.previewOnly)return
      const mesh=(sport&&p.sportLevels?p.sportLevels:p.detailLevels)?.[0]??p.geometry
      const a=mesh.attributes.position
      if(!a||!mesh.index||mesh.index.count%3||!a.array.every(Number.isFinite)){bad++;return}
      tris+=mesh.index.count/3;verts+=a.count;mats.add(p.material.name)
    }
    if(mix)group.parts.filter(p=>/^(Skin(Covered)?|Sport.*|Eyes|Teeth|Tongue)$/.test(p.material.name)).forEach(visit)
    else group.scene.traverseVisible(visit)
    const mb=(verts*(rigged?56:63)+tris*(rigged?12:36))/1048576
    const lines=[tris.toLocaleString()+' full-detail triangles · '+verts.toLocaleString()+' vertices',
      rigged?bones.size+' joints · '+mats.size+' surfaces · '+(clips.checked?'Idle and Walk':'No animation'):'Static geometry · No skeleton, textures or clips',
      'Approx. '+mb.toFixed(1)+' MB of mesh data before textures and packaging']
    if(rigged)lines.push('Metres · Y up · Standard materials · No cloth simulation')
    if(!mix&&group.styles?.pose?.active)lines.push(rigged&&clips.checked?'Two-handed pose · baked into both clips':'Two-handed pose · static')
    if(!document.getElementById('guardBadge').hidden)lines.push('The fitted shape was adjusted to prevent folded triangles.')
    if(!tris||bad||rigged&&!bones.size)lines.push('Invalid geometry or missing rig. Reopen the preset before exporting.')
    go.disabled=!!(bad||!tris||rigged&&!bones.size)
    const summary=$('exportSummary')
    summary.textContent=lines.join('\n')
    const preview=$('materialPreview')
    preview.hidden=!rigged||getState().render.style==='Realistic'
    preview.replaceChildren()
    if(!preview.hidden){
      const compare=document.createElement('button')
      compare.textContent='Compare studio and standard materials'
      compare.onclick=()=>{
        const label=document.createElement('div')
        label.textContent='Studio look                         Standard materials'
        try{preview.replaceChildren(comparisonImages(),label)}
        catch{note.textContent='Comparison unavailable. You can still download your model.'}
      }
      preview.append(compare)
    }
  }
  function refresh(){
    inspect()
    $('exportHelp').textContent=destinations[target.value][1];
    $('clipLine').hidden=format()==='obj';note.textContent='';
    go.textContent='Download '+format().toUpperCase()
  }
  target.onchange=clips.onchange=refresh;
  $('export').onclick=()=>{
    if($('save').disabled){status('Finish loading or exit Compare first');return}
    refresh();dlg.showModal()
  };
  dlg.oncancel=e=>{if(busy)e.preventDefault()};
  cancel.onclick=()=>dlg.close();
  go.onclick=async()=>{
    if(busy)return;
    busy=go.disabled=cancel.disabled=target.disabled=clips.disabled=true;
    const mode=target.value,ext=format(),name=title();
    const suffix=mode==='glb'?'':'_'+({mixamo:'Mixamo_T',godot:'Godot',unity:'Unity',unreal:'Unreal',obj:'Static'}[mode]);
    const stem='CL_'+name+suffix,file=stem+'.'+ext;
    note.textContent='Preparing '+file+'…';
    try{
      await new Promise(resolve=>setTimeout(resolve,35));
      let blob=await exportCharacter(getScene(),name,mode,clips.checked);
      if(ext==='zip')blob=await packageKit(blob,stem,mode);
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);
      a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
      note.textContent=file+' · '+(blob.size/1048576).toFixed(1)+' MB';
      status('Exported '+ext.toUpperCase())
    }catch(e){note.textContent='Export failed. '+e.message;console.error(e)}
    finally{busy=go.disabled=cancel.disabled=target.disabled=clips.disabled=false}
  }
}
