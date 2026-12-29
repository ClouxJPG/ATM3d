import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";

const TAU=Math.PI*2;
const clamp01=v=>Math.max(0,Math.min(1,v));
const smoothstep=(a,b,v)=>{const t=clamp01((v-a)/(b-a));return t*t*(3-2*t)};
const mix=(a,b,t)=>a+(b-a)*t;

function hash2(x,z){
 const n=Math.sin(x*127.1+z*311.7)*43758.5453123;
 return n-Math.floor(n);
}
function noise2(x,z){
 const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz;
 const u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
 const a=hash2(ix,iz),b=hash2(ix+1,iz),c=hash2(ix,iz+1),d=hash2(ix+1,iz+1);
 return mix(mix(a,b,u),mix(c,d,u),v);
}
function fbm(x,z){
 return noise2(x,z)*.52+noise2(x*2.03+13,z*2.03-7)*.27+noise2(x*4.1-9,z*4.1+5)*.14+noise2(x*8.2+3,z*8.2+17)*.07;
}
function hash3(x,y,z){const n=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453123;return n-Math.floor(n)}
function noise3(x,y,z){
 const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z),fx=x-ix,fy=y-iy,fz=z-iz;
 const u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy),w=fz*fz*(3-2*fz);
 const h=(a,b,c)=>hash3(ix+a,iy+b,iz+c);
 const x00=mix(h(0,0,0),h(1,0,0),u),x10=mix(h(0,1,0),h(1,1,0),u);
 const x01=mix(h(0,0,1),h(1,0,1),u),x11=mix(h(0,1,1),h(1,1,1),u);
 return mix(mix(x00,x10,v),mix(x01,x11,v),w);
}
function fbm3(x,y,z){
 return noise3(x,y,z)*.55+noise3(x*2.03+11,y*2.03-7,z*2.03+5)*.29+noise3(x*4.07-3,y*4.07+13,z*4.07-9)*.16;
}
function seeded(seed){
 let s=seed>>>0;
 return ()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};
}

export class AtmosphereScene{
 constructor(host,grid){
  this.host=host;this.grid=grid;this.clock=new THREE.Clock();this.scene=new THREE.Scene();
  this.scene.background=new THREE.Color(0x9bcce4);this.scene.fog=new THREE.FogExp2(0xc8d9dc,.00072);
  this.camera=new THREE.PerspectiveCamera(55,1,.1,5000);this.camera.position.set(48,36,82);
  const mobile=matchMedia("(max-width:850px)").matches;
  this.renderer=new THREE.WebGLRenderer({antialias:!mobile,alpha:false,powerPreference:"high-performance"});
  this.mobile=mobile;this.renderer.setPixelRatio(Math.min(devicePixelRatio,mobile?.78:1.2));this.renderer.setSize(host.clientWidth,host.clientHeight);
  this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.18;
  host.appendChild(this.renderer.domElement);
  this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.enableDamping=true;this.controls.dampingFactor=.065;this.controls.minDistance=12;this.controls.maxDistance=2400;this.controls.maxPolarAngle=Math.PI*.485;this.controls.target.set(0,16,-14);
  this.scene.add(new THREE.HemisphereLight(0xe9f7ff,0x596c45,2.25));
  const sun=new THREE.DirectionalLight(0xffedcf,2.9);sun.position.set(-150,210,-115);this.scene.add(sun);
  this.buildSky();this.buildTerrain();this.buildTerrainGrid();this.buildSun();this.buildDomain();this.buildSimulationClouds();
  this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(host);this.mode="cloud";this.update();this.render();
 }

 valleyCenter(z){return 9*Math.sin(z*.0105)+4.5*Math.sin(z*.027)}
 terrainHeight(x,z){
  const center=this.valleyCenter(z),distance=Math.abs(x-center);
  const wall=smoothstep(22,158,distance);
  const broad=wall*(22+13*fbm(x*.008,z*.008));
  const shoulder=Math.exp(-Math.pow((distance-106)/58,2))*(7+8*noise2(x*.015,z*.014));
  const folds=2.2*Math.sin(z*.019+x*.008)+1.35*Math.sin(x*.043-z*.031)+2.25*(fbm(x*.025,z*.025)-.5)+.7*(noise2(x*.09,z*.09)-.5);
  const spurA=Math.exp(-Math.pow((x-(center-142-12*Math.sin(z*.012)))/48,2))*(5+8*fbm(x*.018,z*.018));
  const spurB=Math.exp(-Math.pow((x-(center+150+10*Math.sin(z*.014)))/54,2))*(5+9*fbm(x*.017,z*.017));
  return -1.3+broad+shoulder+folds+spurA+spurB;
 }

 buildSky(){
  const geo=new THREE.SphereGeometry(900,40,24);
  const mat=new THREE.ShaderMaterial({
   side:THREE.BackSide,depthWrite:false,
   uniforms:{top:{value:new THREE.Color(0x367db3)},mid:{value:new THREE.Color(0x8dbfd8)},horizon:{value:new THREE.Color(0xe4e9e2)}},
   vertexShader:"varying vec3 vDir;void main(){vec4 w=modelMatrix*vec4(position,1.0);vDir=normalize(w.xyz-cameraPosition);gl_Position=projectionMatrix*viewMatrix*w;}",
   fragmentShader:"uniform vec3 top;uniform vec3 mid;uniform vec3 horizon;varying vec3 vDir;void main(){float h=normalize(vDir).y;float a=smoothstep(-.2,.35,h);float b=smoothstep(.18,.84,h);vec3 c=mix(horizon,mid,a);c=mix(c,top,b);float glow=pow(max(0.0,1.0-abs(h+.025)*4.4),5.0);c+=vec3(.18,.13,.075)*glow;gl_FragColor=vec4(c,1.0);}"
  });
  this.scene.add(new THREE.Mesh(geo,mat));
 }

 buildTerrain(){
  const size=720,segments=100,geo=new THREE.PlaneGeometry(size,size,segments,segments);
  geo.rotateX(-Math.PI/2);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,-8);
  geo.computeVertexNormals();
  this.ground=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0x78966a,roughness:1,metalness:0}));
  this.ground.receiveShadow=true;this.scene.add(this.ground);
 }

 buildTerrainGrid(){
  const positions=[],extent=360,spacing=24;
  for(let v=-extent;v<=extent;v+=spacing){
   positions.push(v,-7.72,-extent,v,-7.72,extent);
   positions.push(-extent,-7.72,v,extent,-7.72,v);
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  this.terrainGrid=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0x416b60,transparent:true,opacity:.22,depthWrite:false}));
  this.scene.add(this.terrainGrid);
 }

 buildRiver(){
  const segments=150,positions=[],indices=[],uv=[];
  for(let i=0;i<=segments;i++){
   const z=280-i*(560/segments),center=this.valleyCenter(z)+2.4*Math.sin(z*.031);
   const dx=(this.valleyCenter(z+1)+2.4*Math.sin((z+1)*.031))-(this.valleyCenter(z-1)+2.4*Math.sin((z-1)*.031));
   const inv=1/Math.sqrt(1+(dx*.5)**2),px=inv,pz=-dx*.5*inv;
   const width=1.25+Math.sin(i*.085)*.42;
   for(const side of [-1,1]){
    const x=center+px*width*side,zz=z+pz*width*side;
    positions.push(x,this.terrainHeight(x,zz)+.2,zz);uv.push(side<0?0:1,i/segments);
   }
   if(i<segments){const a=i*2,b=a+1,c=a+2,d=a+3;indices.push(a,c,b,b,c,d)}
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
  const water=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0x5c9ca6,roughness:.27,metalness:.12,transparent:true,opacity:.88,side:THREE.DoubleSide}));
  this.scene.add(water);
 }

 addMountain(cx,cz,radius,height,seed,snowLine=.82){
  const segments=28,rings=18,random=seeded(seed),positions=[],colors=[],indices=[];
  const base=this.terrainHeight(cx,cz)-3,peakX=(random()-.5)*radius*.16,peakZ=(random()-.5)*radius*.16;
  const rockDark=new THREE.Color(0x56635f),rockLight=new THREE.Color(0x929b91),snowColor=new THREE.Color(0xe0e6e2),c=new THREE.Color();
  for(let ring=0;ring<rings;ring++){
   const t=ring/rings;
   for(let j=0;j<segments;j++){
    const a=j/segments*TAU;
    const irregular=.79+.13*Math.sin(a*3+seed)+.09*Math.sin(a*5+seed*.7)+.055*(noise2(Math.cos(a)*3+seed,Math.sin(a)*3-seed)-.5);
    const rr=radius*Math.pow(1-t,.83)*irregular;
    const x=cx+Math.cos(a)*rr+peakX*t*t,z=cz+Math.sin(a)*rr+peakZ*t*t;
    const yy=base+height*t+Math.sin(a*4+seed)*2.1*t+(noise2(x*.045,z*.045)-.5)*height*.035*t;
    positions.push(x,yy,z);
    c.copy(rockDark).lerp(rockLight,smoothstep(.12,.76,t));
    if(t>snowLine&&seed%3!==0)c.lerp(snowColor,smoothstep(snowLine,.99,t)*.95);
    colors.push(c.r,c.g,c.b);
   }
  }
  const apex=positions.length/3;positions.push(cx+peakX,base+height,cz+peakZ);colors.push(snowColor.r,snowColor.g,snowColor.b);
  for(let ring=0;ring<rings-1;ring++)for(let j=0;j<segments;j++){
   const a=ring*segments+j,b=ring*segments+(j+1)%segments,c=(ring+1)*segments+j,d=(ring+1)*segments+(j+1)%segments;
   indices.push(a,c,b,b,c,d);
  }
  const last=(rings-1)*segments;
  for(let j=0;j<segments;j++)indices.push(last+j,apex,last+(j+1)%segments);
  const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,flatShading:true,side:THREE.DoubleSide});
  const mountain=new THREE.Mesh(geo,mat);mountain.frustumCulled=false;this.scene.add(mountain);
 }

 buildMountains(){
  const peaks=[
   [-205,-305,61,112,11,.83],[-115,-326,54,132,17,.80],[-22,-350,65,112,21,.85],
   [86,-332,58,142,27,.82],[190,-310,66,119,33,.84],[278,-258,53,96,39,.86],
   [-286,-180,55,91,43,.86],[285,-105,49,86,49,.86],[-275,45,57,92,55,.84],
   [270,95,58,98,61,.85],[-188,220,58,104,67,.83],[185,230,62,110,73,.84]
  ];
  peaks.forEach(p=>this.addMountain(...p));
 }

 buildForest(){
  const max=1300,treeGeo=new THREE.ConeGeometry(1,1,7),trunkGeo=new THREE.CylinderGeometry(.075,.14,1,6);
  const canopyMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:1}),upperMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:1}),trunkMat=new THREE.MeshStandardMaterial({color:0x67513a,roughness:1});
  this.treeLower=new THREE.InstancedMesh(treeGeo,canopyMat,max);this.treeUpper=new THREE.InstancedMesh(treeGeo,upperMat,max);this.treeTrunks=new THREE.InstancedMesh(trunkGeo,trunkMat,max);
  const stands=[[-104,-175,54],[-145,-55,48],[112,-160,56],[145,-20,48],[-112,92,52],[118,122,52],[-205,85,42],[210,145,44]];
  const o=new THREE.Object3D(),rnd=seeded(91237);let n=0;
  for(let s=0;s<stands.length;s++){
   const [cx,cz,spread]=stands[s],count=s<6?145:90;
   for(let k=0;k<count&&n<max;k++){
    const a=rnd()*TAU,r=Math.sqrt(rnd())*spread,x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r;
    if(Math.abs(x-this.valleyCenter(z))<31||Math.hypot(x,z)<19)continue;
    const ground=this.terrainHeight(x,z),h=3.1+rnd()*5.4,w=.72+rnd()*.62;
    o.position.set(x,ground+h*.13,z);o.scale.set(.12,h*.27,.12);o.rotation.y=rnd()*TAU;o.updateMatrix();this.treeTrunks.setMatrixAt(n,o.matrix);
    o.position.set(x,ground+h*.43,z);o.scale.set(w,h*.64,w);o.rotation.y=rnd()*TAU;o.updateMatrix();this.treeLower.setMatrixAt(n,o.matrix);
    o.position.set(x,ground+h*.72,z);o.scale.set(w*.68,h*.55,w*.68);o.rotation.y=rnd()*TAU;o.updateMatrix();this.treeUpper.setMatrixAt(n,o.matrix);
    const shade=.78+rnd()*.36,lowerColor=new THREE.Color(0x315b43).multiplyScalar(shade),upperColor=new THREE.Color(0x4a7651).multiplyScalar(shade);
    this.treeLower.setColorAt(n,lowerColor);this.treeUpper.setColorAt(n,upperColor);n++;
   }
  }
  for(const mesh of [this.treeLower,this.treeUpper,this.treeTrunks]){mesh.count=n;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;mesh.frustumCulled=false;this.scene.add(mesh)}
 }

 buildGrass(){
  const blade=new THREE.BufferGeometry();
  blade.setAttribute("position",new THREE.Float32BufferAttribute([-.045,0,0,.045,0,0,.018,.48,0,-.045,0,0,.018,.48,0,-.02,.52,.025],3));blade.computeVertexNormals();
  const count=3400;this.grass=new THREE.InstancedMesh(blade,new THREE.MeshStandardMaterial({color:0xffffff,side:THREE.DoubleSide,roughness:1}),count);
  const o=new THREE.Object3D(),rnd=seeded(7319);let n=0;
  for(let i=0;i<count*2&&n<count;i++){
   const z=-36+rnd()*205,center=this.valleyCenter(z),x=center+(rnd()-.5)*112;
   if(Math.abs(x-center)<4.2||Math.hypot(x,z)<10)continue;
   const h=this.terrainHeight(x,z),scale=.45+rnd()*.85;
   o.position.set(x,h-.04,z);o.scale.set(scale,scale,scale);o.rotation.y=rnd()*TAU;o.updateMatrix();this.grass.setMatrixAt(n,o.matrix);
   this.grass.setColorAt(n,new THREE.Color(rnd()>.5?0x84a85b:0x668d4d));n++;
  }
  this.grass.count=n;this.grass.instanceMatrix.needsUpdate=true;if(this.grass.instanceColor)this.grass.instanceColor.needsUpdate=true;this.grass.frustumCulled=false;this.scene.add(this.grass);
 }

 buildRocks(){
  const geo=new THREE.IcosahedronGeometry(1,0),mat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,flatShading:true});
  this.rocks=new THREE.InstancedMesh(geo,mat,210);const o=new THREE.Object3D(),rnd=seeded(8831);let n=0;
  for(let i=0;i<210;i++){
   const z=-210+rnd()*405,side=rnd()>.5?1:-1,x=this.valleyCenter(z)+side*(42+rnd()*105),h=this.terrainHeight(x,z),size=.45+rnd()*2.2;
   o.position.set(x,h+size*.22,z);o.scale.set(size*(.8+rnd()*.8),size*(.35+rnd()*.55),size*(.7+rnd()*.7));o.rotation.set(rnd()*1.1,rnd()*TAU,rnd()*1.1);o.updateMatrix();this.rocks.setMatrixAt(n,o.matrix);
   this.rocks.setColorAt(n,new THREE.Color(rnd()>.5?0x777e78:0x92958a));n++;
  }
  this.rocks.count=n;this.rocks.instanceMatrix.needsUpdate=true;if(this.rocks.instanceColor)this.rocks.instanceColor.needsUpdate=true;this.rocks.frustumCulled=false;this.scene.add(this.rocks);
 }

 buildSun(){
  const p=new THREE.Vector3(-205,145,-255),disc=new THREE.Mesh(new THREE.SphereGeometry(10,24,16),new THREE.MeshBasicMaterial({color:0xfff1cf}));disc.position.copy(p);this.scene.add(disc);
  const glow=new THREE.Mesh(new THREE.SphereGeometry(22,24,16),new THREE.MeshBasicMaterial({color:0xffdca2,transparent:true,opacity:.13,depthWrite:false}));glow.position.copy(p);this.scene.add(glow);
 }

 buildDomain(){
  const w=720,h=270,d=720;this.scale={x:w/(this.grid.nx-1),y:h/(this.grid.ny-1),z:d/(this.grid.nz-1)};
  const floorY=-8,box=new THREE.BoxGeometry(w,h,d);
  this.box=new THREE.LineSegments(new THREE.EdgesGeometry(box),new THREE.LineBasicMaterial({color:0x315e73,transparent:true,opacity:.62}));this.box.position.y=floorY+h/2;this.scene.add(this.box);
  const floor=new THREE.GridHelper(720,28,0x397d83,0x649b79);floor.position.y=floorY;this.scene.add(floor);
 }


 buildCloudDeck(){
  const centers=[
   [4,55,-12,32,22],[-38,61,-82,35,25],[62,58,-118,34,24],
   [-92,65,-164,39,27],[116,68,-218,42,30],[-8,60,55,30,22]
  ];
  const perCluster=30,total=centers.length*perCluster,geo=new THREE.SphereGeometry(1,18,12);
  const mat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.96,depthWrite:false});
  this.cloudDeck=new THREE.InstancedMesh(geo,mat,total);this.cloudDeck.frustumCulled=false;
  const o=new THREE.Object3D(),rnd=seeded(44021);let n=0;
  for(let c=0;c<centers.length;c++){
   const [cx,cy,cz,spreadX,spreadZ]=centers[c];
   for(let j=0;j<perCluster;j++){
    const angle=rnd()*TAU,radius=Math.sqrt(rnd()),x=cx+Math.cos(angle)*radius*spreadX,z=cz+Math.sin(angle)*radius*spreadZ;
    const r=7.5+rnd()*10.5,y=cy+(1-radius)*8+(rnd()-.5)*7+(j%6===0?5:0);
    o.position.set(x,y,z);o.scale.set(r*(1.15+rnd()*.65),r*(.55+rnd()*.32),r*(.9+rnd()*.55));o.rotation.y=rnd()*TAU;o.updateMatrix();this.cloudDeck.setMatrixAt(n,o.matrix);
    const shade=.91+rnd()*.09;this.cloudDeck.setColorAt(n,new THREE.Color(j%5===0?0xdce9f2:0xffffff).multiplyScalar(shade));n++;
   }
  }
  this.cloudDeck.count=n;this.cloudDeck.instanceMatrix.needsUpdate=true;
  if(this.cloudDeck.instanceColor)this.cloudDeck.instanceColor.needsUpdate=true;
  this.scene.add(this.cloudDeck);
 }

 buildSimulationClouds(){
  const size=this.mobile?32:48,data=new Uint8Array(size*size*size);
  this.cloudTexture=new THREE.Data3DTexture(data,size,size,size);
  this.cloudTexture.format=THREE.RedFormat;this.cloudTexture.type=THREE.UnsignedByteType;
  this.cloudTexture.minFilter=THREE.LinearFilter;this.cloudTexture.magFilter=THREE.LinearFilter;
  this.cloudTexture.wrapS=THREE.ClampToEdgeWrapping;this.cloudTexture.wrapT=THREE.ClampToEdgeWrapping;this.cloudTexture.wrapR=THREE.ClampToEdgeWrapping;
  this.cloudTexture.unpackAlignment=1;this.cloudTexture.generateMipmaps=false;this.cloudTexture.needsUpdate=true;
  const steps=this.mobile?52:76;
  const vertexShader=`
   varying vec3 vWorld;
   void main(){vec4 world=modelMatrix*vec4(position,1.0);vWorld=world.xyz;gl_Position=projectionMatrix*viewMatrix*world;}
  `;
  let fragmentShader=`
   precision highp float;precision highp sampler3D;
   uniform sampler3D uCloud;uniform vec3 uBoxMin;uniform vec3 uBoxMax;
   varying vec3 vWorld;
   float hash31(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
   float noise3(vec3 p){
    vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
    float n000=hash31(i),n100=hash31(i+vec3(1,0,0)),n010=hash31(i+vec3(0,1,0)),n110=hash31(i+vec3(1,1,0));
    float n001=hash31(i+vec3(0,0,1)),n101=hash31(i+vec3(1,0,1)),n011=hash31(i+vec3(0,1,1)),n111=hash31(i+vec3(1,1,1));
    return mix(mix(mix(n000,n100,f.x),mix(n010,n110,f.x),f.y),mix(mix(n001,n101,f.x),mix(n011,n111,f.x),f.y),f.z);
   }
   float fbm(vec3 p){
    float n=0.0,a=.56;n+=noise3(p)*a;p=p*2.03+vec3(13.1,-7.2,4.7);a*=.5;
    n+=noise3(p)*a;p=p*2.01+vec3(-8.4,5.3,11.8);a*=.5;
    n+=noise3(p)*a;p=p*2.04+vec3(3.2,9.1,-6.5);a*=.5;
    n+=noise3(p)*a;return n/.9375;
   }
   void main(){
    vec3 ro=cameraPosition,rd=normalize(vWorld-ro),inv=1.0/rd;
    vec3 ta=(uBoxMin-ro)*inv,tb=(uBoxMax-ro)*inv;
    vec3 tmin=min(ta,tb),tmax=max(ta,tb);
    float t0=max(max(tmin.x,tmin.y),max(tmin.z,0.0));
    float t1=min(tmax.x,min(tmax.y,tmax.z));
    if(t1<=t0)discard;
    float ds=(t1-t0)/float(__STEPS__);
    vec4 accum=vec4(0.0);vec3 extent=uBoxMax-uBoxMin;
    vec3 sunDir=normalize(vec3(-.55,.72,-.42));
    for(int i=0;i<__STEPS__;i++){
     float t=t0+(float(i)+.5)*ds;vec3 pos=ro+rd*t,uv=(pos-uBoxMin)/extent;
     float base=texture(uCloud,uv).r;
     if(base>.012){
      float broad=fbm(pos*.014),detail=fbm(pos*.052+vec3(4.0,1.7,-3.0)),fine=noise3(pos*.145+vec3(-7.0,3.0,8.0));
      float erosion=(broad-.5)*.22+(detail-.5)*.30+(fine-.5)*.13;
      float shape=clamp(base+erosion,0.0,1.0);
      float density=smoothstep(.035,.24,shape)*smoothstep(.008,.075,base);
      if(density>.002){
       float silver=clamp(.62+.25*detail+.13*uv.y,0.0,1.0);
       vec3 cloudColor=mix(vec3(.29,.37,.43),vec3(.91,.94,.96),silver);
       cloudColor*=.88+.20*clamp(dot(rd,sunDir)*.5+.5,0.0,1.0);
       float alpha=1.0-exp(-density*.048*ds);
       accum.rgb+=(1.0-accum.a)*cloudColor*alpha;accum.a+=(1.0-accum.a)*alpha;
       if(accum.a>.985)break;
      }
     }
    }
    if(accum.a<.008)discard;
    gl_FragColor=vec4(accum.rgb,accum.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }
  `.replaceAll("__STEPS__",String(steps));
  this.cloudMat=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,uniforms:{uCloud:{value:this.cloudTexture},uBoxMin:{value:new THREE.Vector3(-360,-8,-360)},uBoxMax:{value:new THREE.Vector3(360,262,360)}},vertexShader,fragmentShader,transparent:true,depthWrite:false,side:THREE.BackSide});
  this.cloudVolume=new THREE.Mesh(new THREE.BoxGeometry(720,270,720),this.cloudMat);
  this.cloudVolume.position.set(0,127,0);this.cloudVolume.frustumCulled=false;this.cloudVolume.visible=false;this.scene.add(this.cloudVolume);
  this.cloudGeo=new THREE.SphereGeometry(1,8,6);this.clouds=new THREE.InstancedMesh(this.cloudGeo,new THREE.MeshBasicMaterial({color:0x79aeca,transparent:true,opacity:.5,depthWrite:false}),this.grid.n);this.clouds.count=0;this.clouds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.scene.add(this.clouds);this.dummy=new THREE.Object3D();
  const max=this.grid.n;this.linePositions=new Float32Array(max*2*3);this.lineColors=new Float32Array(max*2*3);this.lineGeometry=new THREE.BufferGeometry();
  this.lineGeometry.setAttribute("position",new THREE.BufferAttribute(this.linePositions,3).setUsage(THREE.DynamicDrawUsage));this.lineGeometry.setAttribute("color",new THREE.BufferAttribute(this.lineColors,3).setUsage(THREE.DynamicDrawUsage));this.lineGeometry.setDrawRange(0,0);
  this.vectorLines=new THREE.LineSegments(this.lineGeometry,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.8}));this.scene.add(this.vectorLines);
  this.cloudData=data;this.cloudSize=size;this.lastCloudUpdate=0;
 }
 update(){
  const g=this.grid,f=g.fields,d=this.dummy;let n=0,lines=0;
  if(this.mode==="cloud"){
   const size=this.cloudSize,data=this.cloudData;
   const saturation=(T,pressure)=>{const tc=T-273.15,es=6.112*Math.exp((T<273.15?22.46*tc/(tc+272.62):17.67*tc/(tc+243.5)));return .622*es/Math.max(30,pressure-es)};
   for(let z=0;z<size;z++)for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const nx=x/(size-1),ny=y/(size-1),nz=z/(size-1),gx=nx*(g.nx-1),gy=ny*(g.ny-1),gz=nz*(g.nz-1);
    const theta=g.sample(f.theta,gx,gy,gz),qv=g.sample(f.qv,gx,gy,gz),qc=Math.max(0,g.sample(f.qc,gx,gy,gz)),qi=Math.max(0,g.sample(f.qi,gx,gy,gz)),w=g.sample(f.w,gx,gy,gz),height=ny*18;
    const pressure=1000*Math.exp(-height/8.4),qs=saturation(theta,pressure),relativeHumidity=qv/Math.max(.00001,qs),supersaturation=Math.max(0,qv-qs),condensate=qc+qi+supersaturation*.8,condensed=smoothstep(.000003,.00009,condensate),humidityCloud=smoothstep(.68,.84,relativeHumidity),buoyancyLift=.35+.65*smoothstep(-.5,2.5,w),cloudAmount=Math.max(condensed,humidityCloud*.88);
    const tSurface=g.sample(f.theta,gx,0,gz),qSurface=g.sample(f.qv,gx,0,gz),tcs=tSurface-273.15,ess=6.112*Math.exp(17.67*tcs/(243.5+tcs)),qss=.622*ess/Math.max(30,1000-ess),rh=clamp01(qSurface/Math.max(.00001,qss));
    const gamma=Math.log(Math.max(.01,rh))+17.67*tcs/(243.5+tcs),dew=243.5*gamma/(17.67-gamma),lcl=Math.max(180,Math.min(9000,125*Math.max(0,tcs-dew)));
    const cloudBase=smoothstep(lcl-220,lcl+420,height*1000),topFade=1-smoothstep(15.2,17.4,height),humiditySupport=smoothstep(.00001,qs*.98,qv);
    const physical=cloudAmount*buoyancyLift*cloudBase*topFade*Math.max(.72,humiditySupport);
    data[(z*size+y)*size+x]=Math.round(255*clamp01(physical));
   }
   this.cloudTexture.needsUpdate=true;this.cloudVolume.visible=true;this.clouds.visible=false;this.vectorLines.visible=false;return;
  }
  this.cloudVolume.visible=false;this.clouds.visible=true;
  for(let z=1;z<g.nz-1;z++)for(let y=1;y<g.ny-1;y++)for(let x=1;x<g.nx-1;x++){
   const i=g.index(x,y,z),qv=f.qv[i],speed=Math.hypot(f.u[i],f.v[i],f.w[i]),val=this.mode==="vapor"?qv*20:this.mode==="temperature"?Math.abs(f.theta[i]-300)/8:speed/12;
   const visible=this.mode==="vapor"?qv>.007:this.mode==="temperature"?Math.abs(f.theta[i]-300)>.4:speed>.4;
   if(!visible||n>=g.n)continue;
   const xx=(x/(g.nx-1)-.5)*720,yy=-8+y/(g.ny-1)*270,zz=(z/(g.nz-1)-.5)*720,size=2.5+Math.min(1,val)*5;
   d.position.set(xx,yy,zz);d.scale.set(size*1.35,size*.75,size);d.updateMatrix();this.clouds.setMatrixAt(n,d.matrix);
   const c=new THREE.Color();if(this.mode==="temperature")c.setHSL(.65-Math.min(1,val)*.55,.88,.48);else if(this.mode==="vapor")c.setHSL(.53,.65,.36+Math.min(1,val)*.3);else c.setHSL(.53-Math.min(1,val)*.2,.85,.48);this.clouds.setColorAt(n,c);n++;
   if(this.mode==="wind"&&(x+y+z)%4===0&&lines<g.n){const q=lines*3;this.linePositions[q]=xx;this.linePositions[q+1]=yy;this.linePositions[q+2]=zz;this.linePositions[q+3]=xx+f.u[i]*.025;this.linePositions[q+4]=yy+f.w[i]*.025;this.linePositions[q+5]=zz+f.v[i]*.025;this.lineColors[q]=.05;this.lineColors[q+1]=.45;this.lineColors[q+2]=.65;this.lineColors[q+3]=.1;this.lineColors[q+4]=.8;this.lineColors[q+5]=1;lines++}
  }
  this.clouds.count=n;this.clouds.instanceMatrix.needsUpdate=true;if(this.clouds.instanceColor)this.clouds.instanceColor.needsUpdate=true;
  this.lineGeometry.attributes.position.needsUpdate=true;this.lineGeometry.attributes.color.needsUpdate=true;this.lineGeometry.setDrawRange(0,lines*2);this.vectorLines.visible=this.mode==="wind";
 }
 setMode(m){this.mode=m;this.update()}
 resize(){const w=this.host.clientWidth,h=this.host.clientHeight;if(!w||!h)return;this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h)}
 resetCamera(){this.camera.position.set(48,55,92);this.controls.target.set(0,28,-14);this.controls.update()}
 render(){
  this.controls.update();this.renderer.render(this.scene,this.camera);
 }
 dispose(){this.resizeObserver.disconnect();this.controls.dispose();this.renderer.dispose()}
}