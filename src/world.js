// World composition: city, river, ocean, islands and atmosphere.
export function createWorld({THREE,scene,renderer,plane,mat}){
// Infinite procedural city: streamed chunks + shape grammar architecture.
const riverX=z=>Math.sin(z*.00125)*105+Math.sin(z*.0028)*27;
const groundMat=mat(0x72ad55,0,1);
const waveUniforms={uTime:{value:0}};
const waterMat=new THREE.MeshStandardMaterial({
 color:0x167b91,emissive:0x062b36,emissiveIntensity:.22,
 metalness:.12,roughness:.27,side:THREE.DoubleSide
});
waterMat.onBeforeCompile=shader=>{
 shader.uniforms.uTime=waveUniforms.uTime;
 shader.vertexShader=shader.vertexShader.replace("#include <common>",`#include <common>
 uniform float uTime;
 varying vec3 vRiverWorld;
 vec3 gerstnerPoint(vec3 p,float t){
  vec3 q=p;
  float f1=.19*(.82*p.x+.57*p.z)-1.15*t;
  float f2=.31*(-.48*p.x+.88*p.z)-.86*t;
  float f3=.105*(.98*p.x+.18*p.z)-.72*t;
  float f4=.48*(-.72*p.x+.69*p.z)-1.62*t;
  q.x+=.16*cos(f1)-.04*cos(f2)-.14*cos(f3)-.015*cos(f4);
  q.z+=.11*cos(f1)+.07*cos(f2)+.04*cos(f3)+.014*cos(f4);
  q.y+=.34*sin(f1)+.21*sin(f2)+.43*sin(f3)+.095*sin(f4);
  return q;
 }`);
 shader.vertexShader=shader.vertexShader.replace("#include <begin_vertex>",`vec3 transformed=gerstnerPoint(position,uTime);
 vRiverWorld=(modelMatrix*vec4(transformed,1.0)).xyz;`);
 shader.fragmentShader=shader.fragmentShader.replace("#include <common>",`#include <common>
 uniform float uTime;
 varying vec3 vRiverWorld;`);
 shader.fragmentShader=shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
 float center=sin(vRiverWorld.z*.00125)*105.0+sin(vRiverWorld.z*.0028)*27.0;
 float edge=abs(vRiverWorld.x-center);
 float broad=sin(vRiverWorld.x*.052+vRiverWorld.z*.027+uTime*.65)*.5+.5;
 float fine=sin(vRiverWorld.x*.19-vRiverWorld.z*.14+uTime*1.7)*.5+.5;
 float glint=pow(max(0.0,sin(vRiverWorld.x*.083+vRiverWorld.z*.13-uTime*.9)),18.0);
 vec3 deep=vec3(.008,.065,.09);
 vec3 mid=vec3(.018,.19,.23);
 vec3 shallow=vec3(.055,.32,.35);
 vec3 waterColor=mix(shallow,mid,smoothstep(7.0,48.0,edge));
 waterColor=mix(waterColor,deep,smoothstep(54.0,88.0,edge)*.72);
 waterColor+=vec3(.018,.035,.038)*broad+vec3(.008,.018,.02)*fine;
 waterColor+=vec3(.38,.49,.48)*glint*.38;
 diffuseColor.rgb*=waterColor;`);
};
waterMat.customProgramCacheKey=()=>"skyline-gerstner-stable-water-v6";
const ground=new THREE.Mesh(new THREE.PlaneGeometry(12000,12000),groundMat);ground.rotation.x=-Math.PI/2;ground.position.y=-8;scene.add(ground);
const buildingMats=[0xb8b4aa,0x9d9b96,0xc8c1b4,0x8e9697,0xb7a99a,0xd0c8b9,0x777f82].map(c=>{const m=mat(c,.08,.86);m.map=facadeTexture;m.needsUpdate=true;return m});
const glassMats=[0x294b60,0x416579,0x587989,0x253d50].map(c=>mat(c,.32,.2));
const trimMats=[0xddd5c6,0x777b7b,0xaaa69e].map(c=>mat(c,.12,.72));
const balconyMat=mat(0x515b60,.35,.55),roofMat=mat(0x686e70,.18,.8);
const roadMat=mat(0x59666a,0,.95),sidewalkMat=mat(0xb7b6a8,0,.95),parkMat=leafMat,lineMat=mat(0xe6dfc9,0,.9),trunkMat=mat(0x725b43,0,1);
const unitBox=new THREE.BoxGeometry(1,1,1),cityChunks=new Map(),riverChunks=new Map(),CHUNK=560,STREAM_RADIUS=innerWidth<700?1:2;
function box(parent,g,m,x,y,z,sx,sy,sz){const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);return o}
function seeded(seed){let s=seed>>>0;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296}}
function shapeBuilding(parent,x,z,r){
 const g=new THREE.Group();g.position.set(x,0,z);parent.add(g);
 const w=52+r()*42,d=48+r()*38,h=58+r()*154,style=Math.floor(r()*6);
 const facade=buildingMats[Math.floor(r()*buildingMats.length)],glass=glassMats[Math.floor(r()*glassMats.length)],trim=trimMats[Math.floor(r()*trimMats.length)];
 // Shape grammar: parcel -> podium -> massing rule -> facade bay grammar -> crown/roof grammar.
 // Massing rules: slab, setbacks, twin wings, perimeter courtyard, articulated tower, mixed-use base.
 const podiumH=style===5?Math.min(20,h*.3):Math.min(12,h*.18);
 box(g,unitBox,sidewalkMat,0,podiumH/2,0,w+10,podiumH,d+10);
 let masses=[];
 if(style===1||style===4){
  let yy=podiumH,ww=w,dd=d;const count=style===1?3:4;
  for(let k=0;k<count;k++){const hh=(h-podiumH)/count;ww*=style===1?.83:.9;dd*=style===1?.84:.91;const ox=(k%2?1:-1)*w*.035,oz=(k%2?-1:1)*d*.025;
   box(g,unitBox,facade,ox,yy+hh/2,oz,ww,hh,dd);masses.push({x:ox,z:oz,w:ww,d:dd,y:yy,h:hh});yy+=hh}
 }else if(style===2){
  for(const side of [-1,1]){const ww=w*.43,hh=(h-podiumH)*(side===1?.88:1);const ox=side*w*.22;box(g,unitBox,facade,ox,podiumH+hh/2,0,ww,hh,d*.82);masses.push({x:ox,z:0,w:ww,d:d*.82,y:podiumH,h:hh})}
 }else if(style===3){
  box(g,unitBox,facade,0,podiumH+(h-podiumH)/2,0,w,h-podiumH,d);
  box(g,unitBox,facade,0,podiumH+(h-podiumH)*.55,0,w*.68,(h-podiumH)*.9,d*.68);
  masses.push({x:0,z:0,w:w*.68,d:d*.68,y:podiumH+(h-podiumH)*.1,h:(h-podiumH)*.9});
 }else{
  box(g,unitBox,facade,0,podiumH+(h-podiumH)/2,0,w,h-podiumH,d);
  masses.push({x:0,z:0,w,d,y:podiumH,h:h-podiumH});
 }
 // Podium storefronts: dark glazing, stone piers, canopy and a continuous cornice.
 const shopCount=6;
 for(let side=0;side<4;side++){
  const front=side===0||side===1,sgn=(side===0||side===2)?-1:1;
  const span=front?w:d,dep=front?d:w;
  for(let i=0;i<shopCount;i++){
   const along=-span*.42+i*span*.168;
   const px=front?along:sgn*(dep/2+.12),pz=front?sgn*(dep/2+.12):along;
   box(g,unitBox,glass,px,podiumH*.48,pz,front?span*.125:.7,podiumH*.62,front?.65:span*.125);
   box(g,unitBox,trim,px-span*.067,podiumH*.48,pz,front?1.8:.7,podiumH*.72,front?.7:1.8);
  }
  box(g,unitBox,trim,front?0:sgn*(dep/2+.8),podiumH*.94,front?sgn*(dep/2+.8):0,front?w+3:1.5,1.8,front?1.5:d+3);
 }
 // Facade bay grammar. Each elevation receives recessed glazing, stone reveals,
 // lintels, sills, mullions and selected projecting balconies.
 const windowFrame=mat(0x4c5558,.35,.5),windowPane=glass;
 const frameGeo=new THREE.BoxGeometry(1,1,1),paneGeo=new THREE.BoxGeometry(1,1,1);
 const frames=[],panes=[],slabs=[],rails=[],fins=[];
 for(const mass of masses){
  const floors=Math.max(3,Math.floor(mass.h/10.5)),cols=Math.max(3,Math.floor(mass.w/12));
  const bayW=mass.w/(cols+1),bayH=mass.h/(floors+1);
  for(let face=0;face<4;face++){
   const isFront=face<2,sign=(face===0||face===2)?-1:1;
   const surface=isFront?mass.d/2:mass.w/2;
   for(let row=0;row<floors;row++)for(let col=0;col<cols;col++){
    const yy=mass.y+bayH*(row+1),along=-((isFront?mass.w:mass.d)/2)+bayW*(col+1);
    const px=mass.x+(isFront?along:sign*(surface+.16)),pz=mass.z+(isFront?sign*(surface+.16):along);
    const ww=bayW*.62,wh=bayH*.58;
    panes.push([px,yy,pz,isFront?ww:.55,wh,isFront?.55:ww]);
    // Deep reveal frame, projecting sill and lintel.
    frames.push([px-ww*.54,yy,pz,isFront?.55:1.0,wh+1.6,isFront?1.0:.55],[px+ww*.54,yy,pz,isFront?.55:1.0,wh+1.6,isFront?1.0:.55]);
    frames.push([px,yy-wh*.56,pz,isFront?ww+2:1.0,1.5,isFront?1.0:ww+2],[px,yy+wh*.56,pz,isFront?ww+2:1.0,1.5,isFront?1.0:ww+2]);
    if(row%3===1&&col%2===0&&r()>.28){
     const out=sign*(isFront?1:1);
     slabs.push([px,yy-wh*.68,pz+ (isFront?out:0),isFront?ww+3:3,1.1,isFront?2.8:ww+3]);
     rails.push([px,yy-wh*.22,pz+(isFront?out*1.35:0),isFront?ww+2:.8,2.1,isFront?.55:ww+2]);
    }
   }
   // Vertical pilasters articulate the elevation and frame each bay group.
   for(let c=0;c<=cols;c++){const along=-((isFront?mass.w:mass.d)/2)+c*bayW;
    fins.push([mass.x+(isFront?along:sign*(surface+.22)),mass.y+mass.h/2,mass.z+(isFront?sign*(surface+.22):along),isFront?1.8:.9,mass.h,isFront?.9:1.8]);
   }
  }
  // Strong floor bands and a cornice give the mass a readable architectural rhythm.
  for(let row=1;row<=floors;row++){const yy=mass.y+bayH*row;
   for(let face=0;face<4;face++){const isFront=face<2,sign=(face===0||face===2)?-1:1;
    box(g,unitBox,trim,mass.x,yy,mass.z+(isFront?sign*(mass.d/2+.2):0),isFront?mass.w+1.5:.9,.65,isFront?.9:mass.d+1.5);
    if(!isFront)box(g,unitBox,trim,mass.x+sign*(mass.w/2+.2),yy,mass.z,.9,.65,mass.d+1.5);
   }
  }
  box(g,unitBox,trim,mass.x,mass.y+mass.h+.5,mass.z,mass.w+2,1.2,mass.d+2);
 }
 function instanced(items,geo,material){if(!items.length)return;const im=new THREE.InstancedMesh(geo,material,items.length),o=new THREE.Object3D();items.forEach((v,i)=>{o.position.set(v[0],v[1],v[2]);o.scale.set(v[3],v[4],v[5]);o.updateMatrix();im.setMatrixAt(i,o.matrix)});im.instanceMatrix.needsUpdate=true;g.add(im)}
 instanced(panes,paneGeo,glass);instanced(frames,frameGeo,windowFrame);instanced(slabs,frameGeo,roofMat);instanced(rails,frameGeo,balconyMat);instanced(fins,frameGeo,trim);
 // Roof grammar: parapet, rooftop plant, lift core, vents and antenna.
 const roofY=h;
 for(let side=0;side<4;side++){const front=side<2,sgn=(side===0||side===2)?-1:1;box(g,unitBox,trim,front?0:sgn*(w/2),roofY+2,front?sgn*(d/2):0,front?w+2:2,4,front?2:d+2)}
 box(g,unitBox,roofMat,-w*.18,roofY+4,0,w*.28,8,d*.32);
 for(let k=0;k<4;k++){const vx=(r()-.5)*w*.55,vz=(r()-.5)*d*.55;box(g,unitBox,roofMat,vx,roofY+2,vz,5,4,5)}
 if(r()>.55){box(g,unitBox,trim,0,roofY+9,0,2,10,2);box(g,unitBox,trim,0,roofY+13,0,8,.7,.7)}
 // Entrance canopy, corner piers and small landscaped frontage.
 box(g,unitBox,trim,0,podiumH+2,-d*.5-5,w*.38,1.4,8);
 for(const side of [-1,1]){const tx=side*(w*.5+9),tz=d*.58;box(g,unitBox,trunkMat,tx,4,tz,2.2,8,2.2);const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(6+r()*2,1),parkMat);crown.position.set(tx,12,tz);g.add(crown)}
}
function buildCityChunk(ix,iz){
 const root=new THREE.Group();root.name="city-chunk-"+ix+"-"+iz;scene.add(root);
 const x0=ix*CHUNK,z0=iz*CHUNK;
 if(x0+CHUNK/2>OCEAN_X-2700&&x0-CHUNK/2<OCEAN_X+2700&&z0+CHUNK/2>OCEAN_Z-2700&&z0-CHUNK/2<OCEAN_Z+2700){cityChunks.set(ix+","+iz,root);return}
 const r=seeded((Math.imul(ix,73856093)^Math.imul(iz,19349663)^741)>>>0);
 // A connected street grid forms the block structure; parcels are filled by grammar-generated buildings.
 for(let k=0;k<5;k++){
  const p=-CHUNK/2+k*CHUNK/4,segment=CHUNK/56;
  // Build roads and sidewalks as short sections, never across the river.
  for(let n=0;n<56;n++){
   const sz=z0-CHUNK/2+(n+.5)*segment;
   const river=riverX(sz);
   for(const side of [-1,1]){
    const sx=x0+p+side*9;
    if(Math.abs(sx-river)<112)continue;
    box(root,unitBox,roadMat,x0+p,-2,sz,13,1,segment+.2);
    box(root,unitBox,sidewalkMat,sx,-1.7,sz,3,.6,segment+.2);
   }
  }
  // Cross streets stop on both banks instead of passing over the water.
  const crossZ=z0+p,across=CHUNK/56;
  for(let n=0;n<56;n++){
   const sx=x0-CHUNK/2+(n+.5)*across;
   if(Math.abs(sx-riverX(crossZ))<112)continue;
   box(root,unitBox,roadMat,sx,-2,crossZ,across+.2,1,13);
  }
 }
 for(let row=0;row<4;row++)for(let col=0;col<4;col++){
  const x=x0-CHUNK/2+CHUNK/8+col*CHUNK/4+(r()-.5)*18;
  const z=z0-CHUNK/2+CHUNK/8+row*CHUNK/4+(r()-.5)*18;
  if(Math.abs(x-riverX(z))<145)continue;
  if(r()>.88){box(root,unitBox,parkMat,x,-1,z,92,1,92);for(let t=0;t<4;t++){const tx=x+(r()-.5)*62,tz=z+(r()-.5)*62;box(root,unitBox,trunkMat,tx,4,tz,2,8,2);const c=new THREE.Mesh(new THREE.IcosahedronGeometry(6+r()*3,1),parkMat);c.position.set(tx,12,tz);root.add(c)}}else shapeBuilding(root,x,z,r);
 }
 cityChunks.set(ix+","+iz,root);
}
function buildRiverChunk(iz){
 const z0=iz*CHUNK-CHUNK/2;
 if(z0+CHUNK/2>OCEAN_Z-2700&&z0-CHUNK/2<OCEAN_Z+2700)return;
 const verts=[],idx=[],rows=160,cols=32;
 for(let i=0;i<=rows;i++){const z=z0+i*CHUNK/rows,cx=riverX(z);for(let j=0;j<=cols;j++){const u=j/cols;verts.push(cx-88+u*176,-4,z)}}
 for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){const a=i*(cols+1)+j,b=a+cols+1;idx.push(a,b,a+1,a+1,b,b+1)}
 const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(verts,3));geo.setIndex(idx);geo.computeVertexNormals();
 const water=new THREE.Mesh(geo,waterMat);water.frustumCulled=true;scene.add(water);riverChunks.set(iz,water);
}
function updateStreaming(){
 const ix=Math.floor(plane.position.x/CHUNK),iz=Math.floor(plane.position.z/CHUNK);
 for(let dz=-STREAM_RADIUS;dz<=STREAM_RADIUS;dz++)for(let dx=-STREAM_RADIUS;dx<=STREAM_RADIUS;dx++){const x=ix+dx,z=iz+dz,key=x+","+z;if(!cityChunks.has(key))buildCityChunk(x,z)}
 for(const [key,obj] of cityChunks){const [x,z]=key.split(",").map(Number);if(Math.abs(x-ix)>STREAM_RADIUS||Math.abs(z-iz)>STREAM_RADIUS){scene.remove(obj);obj.traverse(o=>{if(o.geometry&&o.geometry!==unitBox)o.geometry.dispose()});cityChunks.delete(key)}}
 for(let z=iz-(STREAM_RADIUS+1);z<=iz+(STREAM_RADIUS+1);z++)if(!riverChunks.has(z))buildRiverChunk(z);
 for(const [z,obj] of riverChunks)if(Math.abs(z-iz)>STREAM_RADIUS+1){scene.remove(obj);obj.geometry.dispose();riverChunks.delete(z)}
 ground.position.x=plane.position.x;ground.position.z=plane.position.z;ground.visible=Math.hypot(plane.position.x-OCEAN_X,plane.position.z-OCEAN_Z)>2850;
}

// Remote ocean basin: a natural destination beyond the city, with islands carved by hydraulic erosion.
const OCEAN_X=2250,OCEAN_Z=-2550,OCEAN_RADIUS=2700;
const oceanMat=new THREE.MeshStandardMaterial({color:0x07536b,metalness:.22,roughness:.24,side:THREE.DoubleSide});
const oceanGeo=new THREE.PlaneGeometry(6200,6200,1,1);
const ocean=new THREE.Mesh(oceanGeo,oceanMat);ocean.rotation.x=-Math.PI/2;ocean.position.set(OCEAN_X,-7.65,OCEAN_Z);scene.add(ocean);
const oceanTime={uTime:{value:0}};
oceanMat.onBeforeCompile=sh=>{
 sh.uniforms.uTime=oceanTime.uTime;
 sh.vertexShader=sh.vertexShader.replace("#include <common>","#include <common>\nuniform float uTime; varying vec3 vOceanPos;");
 sh.vertexShader=sh.vertexShader.replace("#include <begin_vertex>",`vec3 transformed=position;
 transformed.y+=.75*sin(position.x*.018+uTime*.7)*cos(position.y*.013-uTime*.48)+.28*sin(position.y*.047+uTime);
 vOceanPos=(modelMatrix*vec4(transformed,1.0)).xyz;`);
 sh.fragmentShader=sh.fragmentShader.replace("#include <common>","#include <common>\nuniform float uTime; varying vec3 vOceanPos;");
 sh.fragmentShader=sh.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
 float rip=sin(vOceanPos.x*.035+vOceanPos.z*.027+uTime)*.5+.5;
 float streak=pow(max(0.0,sin(vOceanPos.x*.012-vOceanPos.z*.018-uTime*.7)),14.0);
 diffuseColor.rgb*=vec3(.48+.13*rip,.72+.16*rip,.82+.16*rip);
 diffuseColor.rgb+=vec3(.08,.16,.18)*streak;`);
};
oceanMat.customProgramCacheKey=()=>"skyline-open-ocean-v1";
function makeErodedIsland(seed,cx,cz,rx,rz,peak){
 const N=76,heights=new Float32Array(N*N),rand=seeded(seed);
 const sample=(x,z)=>heights[Math.max(0,Math.min(N-1,z))*N+Math.max(0,Math.min(N-1,x))];
 for(let z=0;z<N;z++)for(let x=0;x<N;x++){
  const u=(x/(N-1)-.5)*2,v=(z/(N-1)-.5)*2,d=Math.sqrt(u*u+v*v);
  const edge=Math.max(0,1-d);
  const ridge=Math.pow(edge,1.28);
  const n=(Math.sin(x*.31+seed)*Math.cos(z*.24-seed)+Math.sin((x+z)*.12+seed*2)*.5)*.11;
  const crag=(rand()-.5)*.035;
  heights[z*N+x]=Math.max(0,peak*(ridge+n+crag)*Math.max(0,1-d*.12));
 }
 // Droplet-based hydraulic erosion: downhill flow transports sediment, deposits it on slowing,
 // and gradually cuts branching channels into the island slopes. Computed once, never per frame.
 for(let drop=0;drop<10500;drop++){
  let x=2+rand()*(N-4),z=2+rand()*(N-4),dx=0,dz=0,water=1,sed=0;
  for(let step=0;step<34;step++){
   const ix=x|0,iz=z|0,fx=x-ix,fz=z-iz;
   const h=sample(ix,iz)*(1-fx)*(1-fz)+sample(ix+1,iz)*fx*(1-fz)+sample(ix,iz+1)*(1-fx)*fz+sample(ix+1,iz+1)*fx*fz;
   const gx=(sample(ix+1,iz)-sample(ix-1,iz))*.5, gz=(sample(ix,iz+1)-sample(ix,iz-1))*.5;
   dx=dx*.22-gx*.78;dz=dz*.22-gz*.78;
   const len=Math.hypot(dx,dz);if(len<1e-5)break;dx/=len;dz/=len;
   x+=dx;z+=dz;if(x<2||z<2||x>N-3||z>N-3)break;
   const nx=x|0,nz=z|0,nfx=x-nx,nfz=z-nz;
   const nh=sample(nx,nz)*(1-nfx)*(1-nfz)+sample(nx+1,nz)*nfx*(1-nfz)+sample(nx,nz+1)*(1-nfx)*nfz+sample(nx+1,nz+1)*nfx*nfz;
   const delta=nh-h,capacity=Math.max(-delta*.85,.012)*water;
   if(sed>capacity){const deposit=Math.min(sed,(sed-capacity)*.28);heights[iz*N+ix]+=deposit;sed-=deposit}
   else{const erode=Math.min((capacity-sed)*.22,Math.max(0,heights[iz*N+ix])*.18);heights[iz*N+ix]-=erode;sed+=erode}
   water*=.965;if(water<.12)break;
  }
 }
 const pos=[],uv=[],indices=[];
 for(let z=0;z<N;z++)for(let x=0;x<N;x++){
  const u=x/(N-1),v=z/(N-1),h=heights[z*N+x];
  pos.push(cx+(u-.5)*rx*2,h-8,cz+(v-.5)*rz*2);uv.push(u,v);
 }
 for(let z=0;z<N-1;z++)for(let x=0;x<N-1;x++){const a=z*N+x,b=a+N;indices.push(a,b,a+1,a+1,b,b+1)}
 const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
 const rock=new THREE.MeshStandardMaterial({color:0x77766f,roughness:.94,metalness:.02});
 const island=new THREE.Mesh(geo,rock);scene.add(island);
 // Darker, wet-looking lower skirts and fractured rock strata.
 const skirt=new THREE.Mesh(new THREE.CylinderGeometry(0,1,1,8),rock);skirt.visible=false;
 return {geo,heights,N,cx,cz,rx,rz,peak};
}
const islandData=[
 makeErodedIsland(81,OCEAN_X-900,OCEAN_Z-380,430,520,610),
 makeErodedIsland(177,OCEAN_X+160,OCEAN_Z-720,510,420,790),
 makeErodedIsland(293,OCEAN_X+1050,OCEAN_Z+250,390,470,540),
 makeErodedIsland(419,OCEAN_X-1050,OCEAN_Z+800,330,410,460)
];
// Waterfall ribbons follow carved valleys down each mountain face; translucent moving water sheets.
const fallMat=new THREE.MeshStandardMaterial({color:0xa8e9f4,emissive:0x246b83,emissiveIntensity:.42,metalness:.12,roughness:.18,transparent:true,opacity:.88,side:THREE.DoubleSide,depthWrite:false});
const waterfalls=[];
function addWaterfall(data,angle,phase){
 const {cx,cz,rx,rz,peak}=data,pts=[];
 const startR=.12+phase*.025;
 for(let i=0;i<18;i++){
  const t=i/17,r=startR+t*.86,a=angle+Math.sin(t*7+phase)*.12;
  const x=cx+Math.cos(a)*rx*r,z=cz+Math.sin(a)*rz*r;
  const y=-8+peak*Math.pow(Math.max(0,1-r*r),1.28);
  pts.push(new THREE.Vector3(x,y+3,z));
 }
 const curve=new THREE.CatmullRomCurve3(pts),segments=64,verts=[],uv=[],ids=[];
 for(let i=0;i<=segments;i++){
  const t=i/segments,p=curve.getPoint(t),tangent=curve.getTangent(t),side=new THREE.Vector3(-tangent.z,0,tangent.x).normalize();
  const width=5+Math.sin(t*19+phase)*1.5;
  for(const sign of [-1,1]){const q=p.clone().addScaledVector(side,width*sign);verts.push(q.x,q.y,q.z);uv.push(sign===-1?0:1,t*5)}
  if(i<segments){const a=i*2;ids.push(a,a+1,a+2,a+1,a+3,a+2)}
 }
 const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(verts,3));g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));g.setIndex(ids);g.computeVertexNormals();
 const m=fallMat.clone();m.onBeforeCompile=sh=>{sh.uniforms.uFallTime=oceanTime.uTime;sh.vertexShader=sh.vertexShader.replace("#include <common>","#include <common>\nuniform float uFallTime;");sh.vertexShader=sh.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\ntransformed.x+=sin(uv.y*8.0+uFallTime*2.2)*.45;");sh.fragmentShader=sh.fragmentShader.replace("#include <color_fragment>","#include <color_fragment>\ndiffuseColor.rgb*=.82+.18*sin(vUv.y*28.0-uFallTime*4.0);");};
 const meshFall=new THREE.Mesh(g,m);scene.add(meshFall);waterfalls.push(meshFall);
}
islandData.forEach((d,i)=>{for(let k=0;k<(i===1?3:2);k++)addWaterfall(d,(k/(i===1?3:2))*Math.PI*2+.4,i*3+k)});

const cloudMat=new THREE.MeshStandardMaterial({color:0xd9a99a,emissive:0x492b36,emissiveIntensity:.18,roughness:1,transparent:true,opacity:.7});
const clouds=[];for(let i=0;i<24;i++){const c=new THREE.Group();for(let j=0;j<5;j++){const puff=new THREE.Mesh(new THREE.SphereGeometry(23+(i*j%23),9,7),cloudMat);puff.position.set((j-2)*22,(j%2)*8,(j%3)*15);puff.scale.set(1.55,.55,1);c.add(puff)}scene.add(c);clouds.push(c)}

return {updateStreaming,waveUniforms,oceanTime,clouds};
}
