// River and open-ocean rendering system.
import {createTerrainSystem} from "./terrain.js";
export function createWaterSystem({THREE,scene,riverX,CHUNK,seeded}){
const riverChunks=new Map();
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
 shader.fragmentShader=shader.fragmentShader.replace("#include <normal_fragment_begin>",`#include <normal_fragment_begin>\n vec3 riverGeomNormal=normalize(cross(dFdx(vRiverWorld),dFdy(vRiverWorld)));\n if(riverGeomNormal.y<0.0)riverGeomNormal=-riverGeomNormal;\n normal=normalize(mix(normal,riverGeomNormal,.96));`);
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
waterMat.customProgramCacheKey=()=>"skyline-gerstner-stable-water-v7";

function buildRiverChunk(iz){
 const z0=iz*CHUNK-CHUNK/2;
 if(z0+CHUNK/2>OCEAN_Z-2700&&z0-CHUNK/2<OCEAN_Z+2700)return;
 const verts=[],idx=[],rows=160,cols=32;
 for(let i=0;i<=rows;i++){const z=z0+i*CHUNK/rows,cx=riverX(z);for(let j=0;j<=cols;j++){const u=j/cols;verts.push(cx-88+u*176,-4,z)}}
 for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){const a=i*(cols+1)+j,b=a+cols+1;idx.push(a,b,a+1,a+1,b,b+1)}
 const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(verts,3));geo.setIndex(idx);geo.computeVertexNormals();
 const water=new THREE.Mesh(geo,waterMat);water.frustumCulled=true;scene.add(water);riverChunks.set(iz,water);
}

// Remote ocean basin: a natural destination beyond the city, with islands carved by hydraulic erosion.
const OCEAN_X=2250,OCEAN_Z=-2550,OCEAN_RADIUS=2700;
const oceanMat=new THREE.MeshStandardMaterial({color:0x07536b,metalness:.22,roughness:.24,side:THREE.DoubleSide});
const oceanGeo=new THREE.PlaneGeometry(6200,6200,144,144);
const ocean=new THREE.Mesh(oceanGeo,oceanMat);ocean.rotation.x=-Math.PI/2;ocean.position.set(OCEAN_X,-7.65,OCEAN_Z);scene.add(ocean);
const oceanTime={uTime:{value:0}};
oceanMat.onBeforeCompile=sh=>{
 sh.uniforms.uTime=oceanTime.uTime;
 sh.vertexShader=sh.vertexShader.replace("#include <common>","#include <common>\nuniform float uTime; varying vec3 vOceanPos;");
 sh.vertexShader=sh.vertexShader.replace("#include <begin_vertex>",`vec3 transformed=position;
 transformed.y+=.75*sin(position.x*.018+uTime*.7)*cos(position.y*.013-uTime*.48)+.28*sin(position.y*.047+uTime);
 vOceanPos=(modelMatrix*vec4(transformed,1.0)).xyz;`);
 sh.fragmentShader=sh.fragmentShader.replace("#include <common>","#include <common>\nuniform float uTime; varying vec3 vOceanPos;");
 sh.fragmentShader=sh.fragmentShader.replace("#include <normal_fragment_begin>","#include <normal_fragment_begin>\\nvec3 oceanGeomNormal=normalize(cross(dFdx(vOceanPos),dFdy(vOceanPos)));\\nif(oceanGeomNormal.y<0.0)oceanGeomNormal=-oceanGeomNormal;\\nnormal=normalize(mix(normal,oceanGeomNormal,.92));");
 sh.fragmentShader=sh.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
 float rip=sin(vOceanPos.x*.035+vOceanPos.z*.027+uTime)*.5+.5;
 float streak=pow(max(0.0,sin(vOceanPos.x*.012-vOceanPos.z*.018-uTime*.7)),14.0);
 diffuseColor.rgb*=vec3(.48+.13*rip,.72+.16*rip,.82+.16*rip);
 diffuseColor.rgb+=vec3(.08,.16,.18)*streak;`);
};
oceanMat.customProgramCacheKey=()=>"skyline-open-ocean-v2";
const {islandData,waterfalls}=createTerrainSystem({THREE,scene,oceanTime,seeded,OCEAN_X,OCEAN_Z});

return {waveUniforms,waterMat,riverChunks,buildRiverChunk,oceanTime,OCEAN_X,OCEAN_Z,OCEAN_RADIUS,islandData,waterfalls};
}
