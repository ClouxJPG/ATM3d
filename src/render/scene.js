import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";

export class AtmosphereScene{
 constructor(host,grid){
  this.host=host;this.grid=grid;this.clock=new THREE.Clock();this.scene=new THREE.Scene();
  this.scene.background=new THREE.Color(0x9bcce4);this.scene.fog=new THREE.FogExp2(0xc5dce3,.0015);
  this.camera=new THREE.PerspectiveCamera(48,1,.1,900);this.camera.position.set(23,17,29);
  const mobile=matchMedia("(max-width:850px)").matches;
  this.renderer=new THREE.WebGLRenderer({antialias:!mobile,alpha:false,powerPreference:"high-performance"});
  this.renderer.setPixelRatio(Math.min(devicePixelRatio,mobile?1.15:1.45));this.renderer.setSize(host.clientWidth,host.clientHeight);
  this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.12;
  host.appendChild(this.renderer.domElement);
  this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.enableDamping=true;this.controls.dampingFactor=.065;this.controls.minDistance=9;this.controls.maxDistance=260;this.controls.maxPolarAngle=Math.PI*.49;this.controls.target.set(0,13,0);
  this.scene.add(new THREE.HemisphereLight(0xe5f6ff,0x647b50,2.0));
  const sun=new THREE.DirectionalLight(0xffedcf,2.7);sun.position.set(-90,125,-110);this.scene.add(sun);
  this.buildSky();this.buildTerrain();this.buildMountains();this.buildForest();this.buildSun();this.buildDomain();this.buildCloudDeck();this.buildSimulationClouds();
  this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(host);this.mode="cloud";this.update();this.render();
 }
 buildSky(){
  const geo=new THREE.SphereGeometry(480,32,20);
  const mat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{top:{value:new THREE.Color(0x397fb4)},mid:{value:new THREE.Color(0x8dbfd8)},horizon:{value:new THREE.Color(0xe4e9e2)}},vertexShader:"varying vec3 vDir;void main(){vec4 w=modelMatrix*vec4(position,1.0);vDir=normalize(w.xyz-cameraPosition);gl_Position=projectionMatrix*viewMatrix*w;}",fragmentShader:"uniform vec3 top;uniform vec3 mid;uniform vec3 horizon;varying vec3 vDir;void main(){float h=normalize(vDir).y;float a=smoothstep(-.18,.34,h);float b=smoothstep(.22,.85,h);vec3 c=mix(horizon,mid,a);c=mix(c,top,b);float glow=pow(max(0.0,1.0-abs(h+.015)*5.0),5.0);c+=vec3(.20,.15,.09)*glow;gl_FragColor=vec4(c,1.0);}"});
  this.scene.add(new THREE.Mesh(geo,mat));
 }
 terrainHeight(x,z){return .5*Math.sin(x*.018)*Math.cos(z*.021)+.28*Math.sin(z*.045+x*.027)+.12*Math.cos(x*.075-z*.04)}
 buildTerrain(){
  const size=420,seg=110,geo=new THREE.PlaneGeometry(size,size,seg,seg);geo.rotateX(-Math.PI/2);
  const p=geo.attributes.position,colors=[];
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),h=this.terrainHeight(x,z);p.setY(i,h);const n=.5+.5*Math.sin(x*.09+Math.cos(z*.04))*Math.cos(z*.08);colors.push(.12+n*.045,.27+n*.105,.085+n*.025)}
  geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
  this.ground=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));this.ground.position.y=-.35;this.scene.add(this.ground);
 }
 buildMountains(){
  this.mountainGroups=[];
  const makeRange=(radius,count,minH,maxH,mat,offset=0)=>{
   const group=new THREE.Group();
   for(let i=0;i<count;i++){
    const a=(i/count)*Math.PI*2+offset,r=radius+(i%4)*8,h=minH+(i*17%Math.max(1,maxH-minH)),rad=h*(.55+(i%3)*.09);
    const geo=new THREE.ConeGeometry(rad,h,6,1);const m=new THREE.Mesh(geo,mat);
    m.position.set(Math.cos(a)*r,h*.47-1,Math.sin(a)*r);m.rotation.y=a*.37;group.add(m);
   }this.scene.add(group);this.mountainGroups.push(group);
  };
  makeRange(175,42,18,44,new THREE.MeshStandardMaterial({color:0x78979a,roughness:1,flatShading:true}),.04);
  makeRange(235,48,25,65,new THREE.MeshStandardMaterial({color:0x9aafb0,roughness:1,flatShading:true}),.1);
  makeRange(300,54,30,82,new THREE.MeshStandardMaterial({color:0xb8c9c8,roughness:1,flatShading:true}),.02);
 }
 buildForest(){
  const geo=new THREE.ConeGeometry(1,1,5),mat=new THREE.MeshStandardMaterial({color:0x315e4a,roughness:1});
  this.trees=new THREE.InstancedMesh(geo,mat,1500);const o=new THREE.Object3D();let n=0;
  for(let i=0;i<1500;i++){const a=Math.random()*Math.PI*2,r=35+Math.random()*125,x=Math.cos(a)*r,z=Math.sin(a)*r;if(Math.abs(x)<18&&Math.abs(z)<18)continue;const h=2+Math.random()*5;o.position.set(x,this.terrainHeight(x,z)+h*.45,z);o.scale.set(.7+Math.random()*.7,h,.7+Math.random()*.7);o.rotation.y=Math.random()*6.28;o.updateMatrix();this.trees.setMatrixAt(n++,o.matrix)}
  this.trees.count=n;this.scene.add(this.trees);
  const blade=new THREE.BufferGeometry();blade.setAttribute("position",new THREE.Float32BufferAttribute([-.035,0,0,.035,0,0,.012,.38,0,-.035,0,0,.012,.38,0,-.012,.42,.015],3));blade.computeVertexNormals();
  this.grass=new THREE.InstancedMesh(blade,new THREE.MeshStandardMaterial({color:0x80a94c,side:THREE.DoubleSide,roughness:1}),1900);let used=0;
  for(let i=0;i<1900;i++){const x=(Math.random()-.5)*48,z=(Math.random()-.5)*48;if(Math.abs(x)<7&&Math.abs(z)<7)continue;o.position.set(x,this.terrainHeight(x,z)-.1,z);const s=.55+Math.random()*.8;o.scale.setScalar(s);o.rotation.y=Math.random()*6.28;o.updateMatrix();this.grass.setMatrixAt(used++,o.matrix)}
  this.grass.count=used;this.scene.add(this.grass);
 }
 buildSun(){
  const p=new THREE.Vector3(-125,105,-210),disc=new THREE.Mesh(new THREE.SphereGeometry(8,20,14),new THREE.MeshBasicMaterial({color:0xfff4d6}));disc.position.copy(p);this.scene.add(disc);
  const glow=new THREE.Mesh(new THREE.SphereGeometry(17,20,14),new THREE.MeshBasicMaterial({color:0xffdca2,transparent:true,opacity:.12,depthWrite:false}));glow.position.copy(p);this.scene.add(glow);
 }
 buildDomain(){
  const w=12,h=8,d=12;this.scale={x:w/(this.grid.nx-1),y:h/(this.grid.ny-1),z:d/(this.grid.nz-1)};
  const box=new THREE.BoxGeometry(w,h,d);this.box=new THREE.LineSegments(new THREE.EdgesGeometry(box),new THREE.LineBasicMaterial({color:0x315e73,transparent:true,opacity:.55}));this.box.position.y=h/2+1;this.scene.add(this.box);
  const floor=new THREE.GridHelper(12,12,0x397d83,0x649b79);floor.position.y=.02;this.scene.add(floor);
 }
 buildCloudDeck(){
  const geo=new THREE.SphereGeometry(1,10,7),mat=new THREE.MeshStandardMaterial({color:0xf8fcff,roughness:1});
  this.cloudDeck=new THREE.InstancedMesh(geo,mat,420);const o=new THREE.Object3D();let n=0;
  const centers=[[-52,27,-58],[-25,31,-88],[12,28,-96],[48,25,-67],[65,32,-28],[-66,29,8],[-43,34,65],[8,29,83],[57,27,62],[0,37,-12],[-82,38,-125],[92,36,-118]];
  centers.forEach((c,ci)=>{for(let j=0;j<35;j++){const x=c[0]+(Math.random()-.5)*27,y=c[1]+(Math.random()-.5)*6,z=c[2]+(Math.random()-.5)*22,r=3.2+Math.random()*4.8;o.position.set(x,y,z);o.scale.set(r*1.55,r*.62,r*.95);o.rotation.y=Math.random()*6.28;o.updateMatrix();this.cloudDeck.setMatrixAt(n++,o.matrix)}});
  this.cloudDeck.count=n;this.scene.add(this.cloudDeck);
 }
 buildSimulationClouds(){
  this.cloudGeo=new THREE.SphereGeometry(.12,7,5);this.cloudMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,transparent:true,opacity:.85});
  this.clouds=new THREE.InstancedMesh(this.cloudGeo,this.cloudMat,this.grid.n);this.clouds.count=0;this.clouds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.scene.add(this.clouds);this.dummy=new THREE.Object3D();
  const max=this.grid.n;this.linePositions=new Float32Array(max*2*3);this.lineColors=new Float32Array(max*2*3);this.lineGeometry=new THREE.BufferGeometry();this.lineGeometry.setAttribute("position",new THREE.BufferAttribute(this.linePositions,3).setUsage(THREE.DynamicDrawUsage));this.lineGeometry.setAttribute("color",new THREE.BufferAttribute(this.lineColors,3).setUsage(THREE.DynamicDrawUsage));this.lineGeometry.setDrawRange(0,0);this.vectorLines=new THREE.LineSegments(this.lineGeometry,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.8}));this.scene.add(this.vectorLines);
 }
 update(){
  const g=this.grid,f=g.fields,d=this.dummy;let n=0,lines=0;
  for(let z=1;z<g.nz-1;z++)for(let y=1;y<g.ny-1;y++)for(let x=1;x<g.nx-1;x++){
   const i=g.index(x,y,z),qc=f.qc[i],qv=f.qv[i],speed=Math.hypot(f.u[i],f.v[i],f.w[i]);
   const val=this.mode==="cloud"?qc*500:this.mode==="vapor"?qv*20:this.mode==="temperature"?Math.abs(f.theta[i]-300)/8:speed/12;
   const visible=this.mode==="cloud"?qc>.00008:this.mode==="vapor"?qv>.007:this.mode==="temperature"?Math.abs(f.theta[i]-300)>.4:speed>.4;
   if(!visible||n>=g.n)continue;
   const xx=(x/(g.nx-1)-.5)*12,yy=y/(g.ny-1)*8+1.1,zz=(z/(g.nz-1)-.5)*12,size=this.mode==="cloud"?.12+Math.min(1,val)*.32:.055+Math.min(1,val)*.1;
   d.position.set(xx,yy,zz);d.scale.set(size*1.35,size*.75,size);d.updateMatrix();this.clouds.setMatrixAt(n,d.matrix);
   const c=new THREE.Color();if(this.mode==="temperature")c.setHSL(.65-Math.min(1,val)*.55,.88,.48);else if(this.mode==="vapor")c.setHSL(.53,.65,.36+Math.min(1,val)*.3);else if(this.mode==="wind")c.setHSL(.53-Math.min(1,val)*.2,.85,.48);else c.setRGB(.82,.88,.96);this.clouds.setColorAt(n,c);n++;
   if(this.mode==="wind"&&(x+y+z)%4===0&&lines<g.n){const q=lines*3;this.linePositions[q]=xx;this.linePositions[q+1]=yy;this.linePositions[q+2]=zz;this.linePositions[q+3]=xx+f.u[i]*.025;this.linePositions[q+4]=yy+f.w[i]*.025;this.linePositions[q+5]=zz+f.v[i]*.025;this.lineColors[q]=.05;this.lineColors[q+1]=.45;this.lineColors[q+2]=.65;this.lineColors[q+3]=.1;this.lineColors[q+4]=.8;this.lineColors[q+5]=1;lines++}
  }
  this.clouds.count=n;this.clouds.instanceMatrix.needsUpdate=true;if(this.clouds.instanceColor)this.clouds.instanceColor.needsUpdate=true;
  this.lineGeometry.attributes.position.needsUpdate=true;this.lineGeometry.attributes.color.needsUpdate=true;this.lineGeometry.setDrawRange(0,lines*2);this.vectorLines.visible=this.mode==="wind";
 }
 setMode(m){this.mode=m;this.update()}
 resize(){const w=this.host.clientWidth,h=this.host.clientHeight;if(!w||!h)return;this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h)}
 resetCamera(){this.camera.position.set(23,17,29);this.controls.target.set(0,13,0);this.controls.update()}
 render(){const t=this.clock.getElapsedTime();this.cloudDeck.position.x=Math.sin(t*.012)*2;this.controls.update();this.renderer.render(this.scene,this.camera)}
 dispose(){this.resizeObserver.disconnect();this.controls.dispose();this.renderer.dispose()}
}