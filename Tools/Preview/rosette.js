// A cosmetic shield for the studio preview. Coordinates use the same
// centimeter-space palette and axes as the other procedural accessories.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export function rosette(){
  const root=new T.Group();
  root.name='Rosette';
  const buckets=new Map();
  function add(geo,tint,x,y,z,angle=0,back=false){
    const mesh=geo.index?geo.toNonIndexed():geo;
    if(back)mesh.rotateY(Math.PI/2);
    else mesh.rotateZ(angle).translate(0,0,12).rotateY(1.12);
    mesh.translate(x,y,z);
    const rgb=new T.Color(tint),colors=new Float32Array(mesh.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3)rgb.toArray(colors,i);
    mesh.setAttribute('color',new T.BufferAttribute(colors,3));
    const key=back?'Interior':tint===gold||tint===bronze?'Gilt':'Enamel';
    if(!buckets.has(key))buckets.set(key,[]);
    buckets.get(key).push(mesh);
  }
  const gold=0xe5b866,bronze=0x916238,navy=0x102e49,teal=0x007b80,opal=0x83efe8;
  const dot=(r,x,y,z,c)=>add(new T.SphereGeometry(r,12,8).translate(x,y,z),c,0,0,0);
  const rim=(r,t,z,c)=>add(new T.TorusGeometry(r,t,8,80).translate(0,0,z),c,0,0,0);
  add(new T.CylinderGeometry(23,22.6,1.55,80).rotateX(Math.PI/2),navy,0,0,0);
  rim(22.7,1,0,bronze);
  rim(22.55,.47,.94,gold);
  rim(20.1,.23,.99,gold);
  rim(17.5,.17,.96,teal);
  rim(7.2,.32,1,gold);
  for(let i=0;i<16;i++){
    const a=Math.PI*i/8;
    const petal=new T.Shape();
    petal.moveTo(0,6.4);petal.quadraticCurveTo(4.6,11,0,i%2?15.5:19.2);
    petal.quadraticCurveTo(-4.6,11,0,6.4);
    add(new T.ExtrudeGeometry(petal,{depth:.32,bevelThickness:.15,bevelSize:.12,bevelSegments:2,
      curveSegments:7}).translate(0,0,.95),i%2?teal:gold,0,0,0,a);
    dot(.43,21.3*Math.cos(a),21.3*Math.sin(a),1,gold);
  }
  add(new T.SphereGeometry(6.5,36,16).scale(1,1,.47).translate(0,0,1),teal,0,0,0);
  rim(4.1,.32,3.3,gold);
  add(new T.OctahedronGeometry(3.6).scale(1,1,.55).translate(0,0,3.8),opal,0,0,0);
  // A padded ridge crossing the avatar's local palm marker.
  const axis=new T.Vector3(-.38,.38,.85).normalize();
  const rotation=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis);
  add(new T.CapsuleGeometry(1.32,10,5,16).applyQuaternion(rotation).rotateY(-Math.PI/2),0x553342,0,0,0,0,true);
  for(const sign of [-1,1]){
    const curve=new T.QuadraticBezierCurve3(axis.clone().multiplyScalar(-5*sign),
      new T.Vector3(3,sign*3,-sign*6),new T.Vector3(12,sign*4,5-sign*7));
    add(new T.TubeGeometry(curve,12,.9,12,false).rotateY(-Math.PI/2),bronze,0,0,0,0,true);
  }
  for(const [key,parts] of buckets){
    const geometry=mergeGeometries(parts);
    // Vertex color supplies the finish. Extrusion UVs are unbounded design
    // coordinates and aren't suitable for the runtime attachment format.
    geometry.deleteAttribute('uv');
    geometry.setIndex(Array.from({length:geometry.attributes.position.count},(_,i)=>i));
    geometry.computeBoundingBox();
    const material=new T.MeshStandardMaterial({name:key,vertexColors:true,side:T.DoubleSide,
      metalness:key==='Gilt' ? .6 : .12,roughness:.42});
    const mesh=new T.Mesh(geometry,material);
    // Preview only: no shader region, never saved or exported.
    mesh.userData.previewOnly=true;root.add(mesh);
    for(const p of parts)p.dispose();
  }
  return root;
}
