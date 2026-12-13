// Interpolate the four nearest neutral skin samples. One tree per body.
// Re-use the same solver in the offline renderer and the skeletal GLB exporter.
import * as T from 'three';
import {layerContacts} from './layerContacts.js';
import {buildArmor} from './forgemodels.js';
import {buildFormal} from './formal.js';
export function design(code,profile){
  return code.startsWith('ARM-')?buildArmor(code,profile):buildFormal(code,profile)
}
export function binding(skins){
  const pts=[],skeleton=skins[0].skeleton;
  for(const skin of skins){
    const a=skin.restPosition,attr=skin.geometry.attributes;
    for(let i=0;i<a.length;i+=3)pts.push({i,a,attr,x:a[i],y:a[i+1],z:a[i+2]})
  }
  function sort(points,n=0){
    const axis='yxz'[n],i=points.length>>1;
    points.sort((a,b)=>a[axis]-b[axis]);
    const p=points[i];p.axis=axis;
    if(i)p.left=sort(points.slice(0,i),(n+1)%3);
    if(i+1<points.length)p.right=sort(points.slice(i+1),(n+1)%3);
    return p
  }
  const tree=sort(pts);
  const query={x:0,y:0,z:0},best=new Float64Array(4),near=[];
  function visit(p){
    const side=query[p.axis]-p[p.axis];
    const first=side<0?p.left:p.right,last=side<0?p.right:p.left;
    if(first)visit(first);
    const d=(query.x-p.x)**2+(query.y-p.y)**2+(query.z-p.z)**2;
    if(d<best[3]){
      let k=3;
      while(k&&d<best[k-1]){best[k]=best[k-1];near[k]=near[k-1];k--}
      near[k]=p;best[k]=d
    }
    if(last&&side*side<best[3])visit(last)
  }
  const tmp=new Float64Array(skeleton.bones.length),indices=[];
  const head=skeleton.bones.findIndex(b=>b.name==='head');
  return function bind(geo,slot){
    const position=geo.attributes.position,rest=position.array.slice(),n=position.count;
    const samples=new Array(n*4),w=new Float32Array(4*n),bones=new Uint16Array(4*n),weights=w.slice();
    for(let j=0;j<n;j++){
      const t=4*j;
      query.x=rest[j*3];query.y=rest[j*3+1];query.z=rest[j*3+2];
      best.fill(Infinity);visit(tree);
      let sum=0;
      for(let l=0;l<4;l++){
        const p=near[l],idx=p.i/3,weight=1/(.25+best[l]);
        samples[t+l]=p;w[t+l]=weight;sum+=weight;
        for(let k=0;k<4;k++){
          const b=p.attr.skinIndex.getComponent(idx,k),sw=p.attr.skinWeight.getComponent(idx,k);
          if(sw<=0)continue;
          if(!tmp[b])indices.push(b);
          tmp[b]+=weight*sw
        }
      }
      indices.sort((a,b)=>tmp[b]-tmp[a]);
      const total=indices.slice(0,4).reduce((v,k)=>v+tmp[k],0);
      for(let k=0;k<4;k++){
        w[t+k]/=sum;
        if(slot===0){bones[t+k]=head;weights[t+k]=k===0?1:0}
        else if(indices[k]!==undefined){bones[t+k]=indices[k];weights[t+k]=tmp[indices[k]]/total}
      }
      for(const k of indices)tmp[k]=0;
      indices.length=0
    }
    geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(bones,4));
    geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    let prev='';
    return ()=>{
      const stamp=skins.map(p=>p.geometry.attributes.position.version).join(',');
      if(prev===stamp)return;
      prev=stamp;
      const out=position.array;out.set(rest);
      for(let i=0,t=0;i<out.length;i+=3){
        for(let k=0;k<4;k++,t++){
          const p=samples[t],r=p.i,a=p.a,b=p.attr.position.array;
          out[i]+=w[t]*(b[r]-a[r]);out[i+1]+=w[t]*(b[r+1]-a[r+1]);out[i+2]+=w[t]*(b[r+2]-a[r+2])
        }
      }
      position.needsUpdate=true;geo.computeBoundingBox();
      if(stamp!=='0,0')geo.computeVertexNormals()
    }
  }
}

export function outfitFitter(g,profile,env){
  const skins=g.parts.filter(m=>/^Skin(Covered)?$/.test(m.material.name));
  const current=[],body=skins[0];
  const contacts=layerContacts(g);
  let bind,adjusted=0;
  function fit(ids,options={}){
    contacts.release();
    let fresh;
    for(let i=0;i<9;i++){
      const code=ids[i],old=current[i];
      if(old?.code!==code){
        if(old)for(const m of old.meshes){
          m.removeFromParent();m.geometry.dispose();m.material.dispose()
        }
        const set=current[i]={code,meshes:[]};
        if(code){
          bind??=binding(skins);fresh??=new Map();
          if(!fresh.has(code))fresh.set(code,design(code,profile));
          const src=fresh.get(code);
          src.updateMatrixWorld(true);
          src.children[i].traverse(m=>{
            if(!m.isMesh)return;
            const geo=m.geometry;
            geo.applyMatrix4(m.matrixWorld);
            const mesh=new T.SkinnedMesh(geo,m.material);
            mesh.material.envMap=env;mesh.material.envMapIntensity=.47;
            mesh.layer=i;
            mesh.name=code+'.'+(i+1);
            mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;
            mesh.updateFit=bind(geo,i);mesh.bindMode=body.bindMode;
            mesh.bind(body.skeleton,body.bindMatrix);
            body.parent.add(mesh);
            set.meshes.push(mesh)
          })
        }
      }
      for(const m of current[i].meshes)m.updateFit()
    }
    g.layers=current.flatMap(s=>s.meshes);
    adjusted=options.collisions?contacts.solve(g.layers,options):0
  }
  const each=fn=>current.forEach(s=>s.meshes.forEach(fn));
  return {fit,tick:contacts.tick,release:contacts.release,get adjusted(){return adjusted},get stats(){return contacts.stats},wire(w){each(m=>m.material.wireframe=w)},bounds(box){each(m=>box.union(m.geometry.boundingBox))},
    get triangles(){let n=0;each(m=>n+=m.geometry.index.count/3);return n}}
}
