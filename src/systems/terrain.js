// Procedural mountain terrain and waterfall geometry.
export function createTerrainSystem({THREE,scene,oceanTime,seeded,OCEAN_X,OCEAN_Z}){
function makeErodedIsland(seed,cx,cz,rx,rz,peak){
 const N=76,heights=new Float32Array(N*N),rand=seeded(seed);
 const sample=(x,z)=>heights[Math.max(0,Math.min(N-1,z))*N+Math.max(0,Math.min(N-1,x))];
 for(let z=0;z<N;z++)for(let x=0;x<N;x++){
  const u=(x/(N-1)-.5)*2,v=(z/(N-1)-.5)*2,d=Math.sqrt(u*u+v*v);
  const edge=Math.max(0,1-d);
  const ridge=Math.pow(edge,1.28);
  const warpX=x+Math.sin(z*.105+seed)*5.5+Math.sin(z*.027-seed)*8;
  const warpZ=z+Math.cos(x*.087-seed)*5.0+Math.sin(x*.031+seed)*7;
  const broad=(Math.sin(warpX*.115+seed)*Math.cos(warpZ*.083-seed*.7)+Math.sin((warpX+warpZ)*.061+seed*1.9)*.55)*.12;
  const ridges=Math.pow(Math.abs(Math.sin(warpX*.19+Math.sin(warpZ*.07)*1.8+seed)),2.1)*.18;
  const gullies=Math.pow(Math.max(0,Math.sin(warpZ*.31+Math.sin(warpX*.045)*2.4+seed*.4)),9)*.13;
  const crag=(rand()-.5)*.045;
  const asym=1+.13*Math.sin(Math.atan2(v,u)*3+seed)+.08*Math.cos(Math.atan2(v,u)*5-seed);
  heights[z*N+x]=Math.max(0,peak*(ridge+broad+ ridges-gullies+crag)*Math.max(0,1-d*.12)*asym);
 }
 // Droplet-based hydraulic erosion: downhill flow transports sediment, deposits it on slowing,
 // and gradually cuts branching channels into the island slopes. Computed once, never per frame.
 for(let drop=0;drop<3200;drop++){
  let x=2+rand()*(N-4),z=2+rand()*(N-4),dx=0,dz=0,water=1,sed=0;
  for(let step=0;step<28;step++){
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


return {islandData,waterfalls};
}
