import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const canvas=document.querySelector("#view");
const status=document.querySelector("#status");
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:"high-performance"});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
renderer.setSize(innerWidth,innerHeight);
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.15;

const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(42,innerWidth/innerHeight,.1,100);
const uniforms={
 uTime:{value:0},uCameraPos:{value:new THREE.Vector3()},uCameraBasis:{value:new THREE.Matrix4()},
 uResolution:{value:new THREE.Vector2(innerWidth,innerHeight)},uCoverage:{value:.68},uDensity:{value:1.25},
 uScale:{value:1},uHeight:{value:1},uSun:{value:2.2},uSoft:{value:.55},uWind:{value:.15},
 uPreset:{value:0},uSteps:{value:72}
};
const material=new THREE.ShaderMaterial({uniforms,vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:`
precision highp float;
varying vec2 vUv;
uniform float uTime,uCoverage,uDensity,uScale,uHeight,uSun,uSoft,uWind,uPreset,uSteps;
uniform vec2 uResolution;
uniform vec3 uCameraPos;
uniform mat4 uCameraBasis;
float hash31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float noise3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float n000=hash31(i),n100=hash31(i+vec3(1,0,0)),n010=hash31(i+vec3(0,1,0)),n110=hash31(i+vec3(1,1,0)),n001=hash31(i+vec3(0,0,1)),n101=hash31(i+vec3(1,0,1)),n011=hash31(i+vec3(0,1,1)),n111=hash31(i+vec3(1,1,1));return mix(mix(mix(n000,n100,f.x),mix(n010,n110,f.x),f.y),mix(mix(n001,n101,f.x),mix(n011,n111,f.x),f.y),f.z);}
float fbm(vec3 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=noise3(p)*a;p=p*2.02+vec3(17.1,9.2,13.7);a*=.5;}return v;}
vec2 boxHit(vec3 ro,vec3 rd,vec3 lo,vec3 hi){vec3 inv=1./rd;vec3 a=(lo-ro)*inv,b=(hi-ro)*inv;vec3 mn=min(a,b),mx=max(a,b);return vec2(max(max(mn.x,mn.y),mn.z),min(min(mx.x,mx.y),mx.z));}
float cloudShape(vec3 p){
 float type=uPreset;
 vec3 q=p;
 q.xz*=.19/uScale;
 q.y*=.31/(uScale*uHeight);
 q.xz+=vec2(uTime*uWind*.018,-uTime*uWind*.011);
 float broad=fbm(q*1.05);
 float detail=fbm(q*2.65+vec3(4.3,1.7,8.2));
 float fine=fbm(q*6.2+vec3(2.1,9.4,1.3));
 float n=broad*.62+detail*.27+fine*.11;
 float base=1.0;
 float vertical=1.;
 if(type<.5){vertical=smoothstep(-1.25,-.65,p.y)* (1.-smoothstep(1.0,1.8,p.y));}
 else if(type<1.5){vertical=smoothstep(-.28,-.02,p.y)*(1.-smoothstep(.20,.42,p.y));n=broad*.72+detail*.28;}
 else if(type<2.5){vertical=smoothstep(-1.4,-.9,p.y)*(1.-smoothstep(1.8,2.4,p.y));}
 else{vertical=smoothstep(-1.2,-.75,p.y)*(1.-smoothstep(1.8,2.2,p.y));}
 float shapeNoise=n-(1.-uCoverage)*.47;
 float body=smoothstep(.43-uCoverage*.18,.69,shapeNoise);
 if(type<.5){float radial=length(p.xz*vec2(.17,.17));body*=1.-smoothstep(2.9,4.2,radial);}
 if(type>1.5&&type<2.5){float tower=1.-smoothstep(1.15,2.15,length(p.xz)*.12);body=mix(body,body*tower,.36);}
 if(type>2.5){float cap=smoothstep(.1,.8,p.y);body=mix(body,body*(.7+cap*.3),.45);}
 return clamp(body*vertical,0.,1.);
}
void main(){
 vec2 screen=(vUv*2.-1.);screen.x*=uResolution.x/uResolution.y;
 vec3 rd=normalize((uCameraBasis*vec4(screen.x*.414,screen.y*.414,-1.,0.)).xyz);
 vec3 ro=uCameraPos;
 vec3 skyTop=vec3(.18,.31,.46),skyHorizon=vec3(.72,.79,.84);
 float skyMix=smoothstep(-.28,.72,rd.y);
 vec3 col=mix(skyHorizon,skyTop,skyMix);
 float sunDot=max(dot(rd,normalize(vec3(-.48,.57,.67))),0.);
 col+=vec3(1.,.79,.57)*pow(sunDot,90.)*.9+vec3(1.,.87,.72)*pow(sunDot,9.)*.14;
 if(rd.y<-.035){float ground=smoothstep(-.035,-.16,rd.y);col=mix(col,vec3(.16,.21,.23),ground*.82);}
 vec2 hit=boxHit(ro,rd,vec3(-5.4,-2.2,-5.4),vec3(5.4,2.8,5.4));
 if(hit.y>max(hit.x,0.)){
  float start=max(hit.x,0.),end=hit.y;
  float stepLen=(end-start)/max(uSteps,1.);
  float trans=1.;vec3 accum=vec3(0.);
  vec3 lightDir=normalize(vec3(-.48,.57,.67));
  for(int i=0;i<96;i++){
   if(float(i)>=uSteps||trans<.025)break;
   float t=start+(float(i)+.5)*stepLen;
   vec3 p=ro+rd*t;
   float den=cloudShape(p)*uDensity;
   if(den>.012){
    float shadow=0.;vec3 sp=p;
    for(int j=0;j<5;j++){sp+=lightDir*.17;shadow+=cloudShape(sp)*.2;}
    float light=exp(-shadow*2.4);
    float powder=1.-exp(-den*stepLen*1.8);
    float phase=.35+.65*max(dot(rd,lightDir),0.);
    vec3 shade=mix(vec3(.30,.39,.49),vec3(1.0,.94,.84),clamp(light*(.55+uSun*.22)+uSoft*.22,0.,1.));
    shade*=.72+phase*.38;
    accum+=trans*shade*powder;
    trans*=exp(-den*stepLen*(1.55-uSoft*.35));
   }
  }
  col=accum+col*trans;
 }
 float haze=exp(-max(0.,-rd.y)*2.5);
 col=mix(col,vec3(.67,.75,.80),.08*haze);
 gl_FragColor=vec4(col,1.);
}`,depthTest:false,depthWrite:false});
const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);scene.add(quad);
let radius=12.8,azimuth=-.68,elevation=.19,auto=false,drag=null,pinch=null,lastTap=0;
function updateCamera(){const target=new THREE.Vector3(0,0,0);camera.position.set(target.x+radius*Math.cos(elevation)*Math.sin(azimuth),target.y+radius*Math.sin(elevation),target.z+radius*Math.cos(elevation)*Math.cos(azimuth));camera.lookAt(target);camera.updateMatrixWorld(true);uniforms.uCameraPos.value.copy(camera.position);uniforms.uCameraBasis.value.copy(camera.matrixWorld);uniforms.uResolution.value.set(innerWidth*renderer.getPixelRatio(),innerHeight*renderer.getPixelRatio())}
updateCamera();
const params={coverage:["coverage","coverageOut",v=>v+"%",v=>v/100],density:["density","densityOut",v=>(v/100).toFixed(2),v=>v/100],scale:["scale","scaleOut",v=>(v/100).toFixed(2)+"×",v=>v/100],height:["height","heightOut",v=>(v/100).toFixed(2)+"×",v=>v/100],sun:["sun","sunOut",v=>(v/100).toFixed(1),v=>v/100],soft:["soft","softOut",v=>(v/100).toFixed(2),v=>v/100],wind:["wind","windOut",v=>(v/100).toFixed(2),v=>v/100]};
for(const [key,[id,out,format,convert]] of Object.entries(params)){const input=document.getElementById(id),output=document.getElementById(out);const apply=()=>{const v=+input.value;output.textContent=format(v);uniforms["u"+key[0].toUpperCase()+key.slice(1)].value=convert(v)};input.addEventListener("input",apply);apply()}
const presets={cumulus:{label:"CUMULUS",values:{coverage:68,density:125,scale:100,height:100},id:0},stratus:{label:"STRATUS",values:{coverage:90,density:82,scale:145,height:48},id:1},tower:{label:"TOWERING CUMULUS",values:{coverage:72,density:155,scale:86,height:160},id:2},anvil:{label:"CUMULONIMBUS / ANVIL",values:{coverage:82,density:175,scale:95,height:175},id:3}};
function setPreset(name){const p=presets[name];uniforms.uPreset.value=p.id;document.querySelector("#presetName").textContent=p.label;document.querySelectorAll(".preset").forEach(b=>b.classList.toggle("active",b.dataset.preset===name));for(const [k,v] of Object.entries(p.values)){const input=document.getElementById(k);input.value=v;input.dispatchEvent(new Event("input"))}}
document.querySelectorAll(".preset").forEach(b=>b.addEventListener("click",()=>setPreset(b.dataset.preset)));
document.querySelector("#resetView").addEventListener("click",()=>{radius=12.8;azimuth=-.68;elevation=.19;updateCamera()});
document.querySelector("#autoRotate").addEventListener("click",e=>{auto=!auto;e.currentTarget.textContent="Автообзор: "+(auto?"вкл.":"выкл.")});
document.querySelector("#quality").addEventListener("change",e=>{const q=+e.target.value;renderer.setPixelRatio(Math.min(devicePixelRatio*q,1.5));renderer.setSize(innerWidth,innerHeight);uniforms.uSteps.value=q<.7?42:q<.9?58:76;document.querySelector("#qualityLabel").textContent=q<.7?"PERFORMANCE":q<.9?"BALANCED":"HIGH QUALITY";updateCamera()});
const panel=document.querySelector(".control-panel"),panelBody=document.querySelector("#panelBody");document.querySelector("#panelToggle").addEventListener("click",e=>{const hidden=panelBody.hidden;panelBody.hidden=!hidden;e.currentTarget.textContent=hidden?"−":"+"});
function zoom(delta){radius=THREE.MathUtils.clamp(radius*Math.exp(delta*.001),5.5,26)}
canvas.addEventListener("wheel",e=>{e.preventDefault();zoom(e.deltaY)},{passive:false});
canvas.addEventListener("pointerdown",e=>{canvas.setPointerCapture(e.pointerId);if(e.pointerType==="touch"){const now=performance.now();if(now-lastTap<300){radius=12.8;azimuth=-.68;elevation=.19;lastTap=0;updateCamera();return}lastTap=now}drag={id:e.pointerId,x:e.clientX,y:e.clientY};});
canvas.addEventListener("pointermove",e=>{if(!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;azimuth-=dx*.006;elevation=THREE.MathUtils.clamp(elevation+dy*.004,-1.15,1.15);drag.x=e.clientX;drag.y=e.clientY;updateCamera()});
function endDrag(e){if(drag?.id===e.pointerId)drag=null}canvas.addEventListener("pointerup",endDrag);canvas.addEventListener("pointercancel",endDrag);
canvas.addEventListener("touchstart",e=>{if(e.touches.length===2){pinch=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);drag=null}},{passive:true});
canvas.addEventListener("touchmove",e=>{if(e.touches.length===2&&pinch!==null){const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);radius=THREE.MathUtils.clamp(radius*pinch/d,5.5,26);pinch=d;updateCamera()}},{passive:true});
canvas.addEventListener("touchend",()=>{pinch=null},{passive:true});
let last=performance.now(),frames=0,fpsTime=last;
function animate(now){requestAnimationFrame(animate);const dt=Math.min(.05,(now-last)/1000);last=now;uniforms.uTime.value=now*.001;if(auto){azimuth+=dt*.13;updateCamera()}renderer.render(scene,camera);frames++;if(now-fpsTime>1000){document.querySelector("#fps").textContent=Math.round(frames*1000/(now-fpsTime))+" FPS";frames=0;fpsTime=now}}
try{if(!renderer.capabilities.isWebGL2)throw new Error("Требуется WebGL 2");status.textContent="Объёмный рендер готов";document.querySelector(".status-dot").style.background="#83d6bd";setPreset("cumulus");requestAnimationFrame(animate)}catch(error){status.textContent="WebGL недоступен: "+error.message;console.error(error)}
addEventListener("resize",()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);updateCamera()});
