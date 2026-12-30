import * as THREE from "three";
import {createWorld} from "./world.js";

try{
const host=document.getElementById("view");
const scene=new THREE.Scene();
scene.background=new THREE.Color(0xe98e72);
scene.fog=new THREE.FogExp2(0xc98b78,.00034);
const camera=new THREE.PerspectiveCamera(67,innerWidth/innerHeight,.1,9000);
const renderer=new THREE.WebGLRenderer({antialias:innerWidth>=700,powerPreference:"high-performance"});renderer.setPixelRatio(Math.min(devicePixelRatio,innerWidth<700?1.15:1.5));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.28;host.appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffd9c0,0x4c5360,1.55));
const sun=new THREE.DirectionalLight(0xffb17e,2.15);
sun.position.set(-900,260,-2600);scene.add(sun);

// Layered sunset sky: cool upper atmosphere fading into rose, amber and a bright horizon.
const skyGeo=new THREE.SphereGeometry(7800,48,32);
const skyPos=skyGeo.attributes.position,skyColors=[];
const skyStops=[
 {h:-.12,c:new THREE.Color(0xe9a078)},
 {h:.02,c:new THREE.Color(0xe58c78)},
 {h:.16,c:new THREE.Color(0x9b7184)},
 {h:.42,c:new THREE.Color(0x465b7b)},
 {h:1,c:new THREE.Color(0x202e50)}
];
for(let i=0;i<skyPos.count;i++){
 const h=skyPos.getY(i)/7800;
 let k=0;while(k<skyStops.length-2&&h>skyStops[k+1].h)k++;
 const a=skyStops[k],b=skyStops[k+1];
 const t=THREE.MathUtils.clamp((h-a.h)/(b.h-a.h),0,1);
 const col=a.c.clone().lerp(b.c,t);
 skyColors.push(col.r,col.g,col.b);
}
skyGeo.setAttribute("color",new THREE.Float32BufferAttribute(skyColors,3));
const sky=new THREE.Mesh(skyGeo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,fog:false}));
scene.add(sky);

// Soft solar disc and broad atmospheric aureole.
function glowTexture(inner,outer){
 const c=document.createElement("canvas");c.width=c.height=256;
 const x=c.getContext("2d"),g=x.createRadialGradient(128,128,2,128,128,126);
 g.addColorStop(0,inner);g.addColorStop(.18,inner);g.addColorStop(.48,outer);g.addColorStop(1,"rgba(255,145,95,0)");
 x.fillStyle=g;x.fillRect(0,0,256,256);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}
const sunGlow=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture("rgba(255,225,184,.9)","rgba(255,157,113,.22)"),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
sunGlow.scale.set(1050,1050,1);scene.add(sunGlow);
const sunDisc=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTexture("rgba(255,239,205,1)","rgba(255,194,145,.96)"),transparent:true,depthWrite:false}));
sunDisc.scale.set(190,190,1);scene.add(sunDisc);
const mat=(c,m=.1,r=.7)=>new THREE.MeshStandardMaterial({color:c,metalness:m,roughness:r,flatShading:false});
function makeGrainTexture(){const c=document.createElement("canvas");c.width=c.height=128;const x=c.getContext("2d");x.fillStyle="#c9c7c0";x.fillRect(0,0,128,128);for(let i=0;i<1800;i++){const v=105+Math.random()*90;x.fillStyle="rgba("+v+","+v+","+v+","+(Math.random()*.11)+")";x.fillRect(Math.random()*128,Math.random()*128,1+Math.random()*2,1+Math.random()*2)}const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2,2);t.colorSpace=THREE.SRGBColorSpace;return t}
const facadeTexture=makeGrainTexture();facadeTexture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
function makeLeafTexture(){const c=document.createElement("canvas");c.width=c.height=128;const x=c.getContext("2d");x.fillStyle="#315b35";x.fillRect(0,0,128,128);const colors=["#426f3c","#568448","#6d9650","#315d38","#789b54","#274e32"];for(let i=0;i<850;i++){x.fillStyle=colors[(Math.random()*colors.length)|0];x.globalAlpha=.5+Math.random()*.5;x.beginPath();x.ellipse(Math.random()*128,Math.random()*128,2+Math.random()*5,1+Math.random()*3,Math.random()*Math.PI,0,Math.PI*2);x.fill()}x.globalAlpha=1;const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;return t}
const leafMat=new THREE.MeshStandardMaterial({color:0xffffff,map:makeLeafTexture(),roughness:1,metalness:0});
const plane=new THREE.Group();plane.scale.setScalar(1.38);scene.add(plane);
const bodyMat=mat(0x687d8b,.55,.35),wingMat=mat(0x879ba5,.45,.4),dark=mat(0x263a48,.45,.35),canopyMat=new THREE.MeshPhysicalMaterial({color:0x183e58,metalness:.45,roughness:.12,clearcoat:1,transparent:true,opacity:.9});
function mesh(g,m,p=plane,x=0,y=0,z=0){const o=new THREE.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o}
function plate(vertices,m){let v=vertices;if(vertices.length===12){const a=vertices.slice(0,3),b=vertices.slice(3,6),c=vertices.slice(6,9),d=vertices.slice(9,12);v=[...a,...b,...c,...a,...c,...d]}const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(v,3));g.computeVertexNormals();const material=m.clone();material.side=THREE.DoubleSide;return mesh(g,material)}
// Swept-wing single-seat jet: pointed nose, broad delta wings, twin tails, intake and twin exhausts.
mesh(new THREE.CylinderGeometry(.48,.72,8.9,16,1),bodyMat,plane,0,0,.1).rotation.x=Math.PI/2;
mesh(new THREE.ConeGeometry(.48,2.65,16),bodyMat,plane,0,0,-5.65).rotation.x=-Math.PI/2;
mesh(new THREE.ConeGeometry(.68,1.05,16),dark,plane,0,0,4.95).rotation.x=Math.PI/2;
mesh(new THREE.SphereGeometry(.52,18,12),canopyMat,plane,0,.49,-1.7).scale.set(.82,.72,2.15);
mesh(new THREE.BoxGeometry(.08,.08,2.8),dark,plane,0,.08,-1.8);
for(const s of [-1,1]){
 plate([0,-.08,-1.8,s*6.7,-.08,1.65,s*5.2,-.08,2.35,0,-.08,1.2],wingMat);
 plate([s*.48,-.08,1.8,s*2.7,-.08,4.25,s*.48,-.08,3.8],dark);
 const tail=mesh(new THREE.BoxGeometry(.13,1.55,1.95),wingMat,plane,s*1.35,.8,3.35);tail.rotation.z=s*.16;
 const intake=mesh(new THREE.BoxGeometry(.48,.58,1.25),dark,plane,s*.7,-.3,1.4);intake.rotation.x=-.1;
 const exhaust=mesh(new THREE.CylinderGeometry(.27,.34,.65,14),dark,plane,s*.48,-.12,4.5);exhaust.rotation.x=Math.PI/2;
 mesh(new THREE.TorusGeometry(.29,.055,8,16),mat(0x9caeb8,.7,.25),plane,s*.48,-.12,4.83).rotation.x=Math.PI/2;
}
const tailFinL=mesh(new THREE.BoxGeometry(.12,1.6,1.45),dark,plane,-.62,.92,3.65);tailFinL.rotation.z=-.12;
const tailFinR=mesh(new THREE.BoxGeometry(.12,1.6,1.45),dark,plane,.62,.92,3.65);tailFinR.rotation.z=.12;
const nosePitot=mesh(new THREE.CylinderGeometry(.025,.025,1.15,6),dark,plane,0,0,-7.0);nosePitot.rotation.x=Math.PI/2;
const controlL=mesh(new THREE.BoxGeometry(1.7,.07,.45),dark,plane,-3.3,-.1,1.6),controlR=mesh(new THREE.BoxGeometry(1.7,.07,.45),dark,plane,3.3,-.1,1.6);

const {updateStreaming,waveUniforms,oceanTime,clouds}=createWorld({THREE,scene,renderer,plane,mat,facadeTexture,leafMat});
// Flight model: responsive attitude controls, coordinated turns and gentle self-level assist.
const v=new THREE.Vector3(0,0,-145),forward=new THREE.Vector3(),up=new THREE.Vector3();
let throttle=.68,brake=0,rollInput=0,pitchInput=0,rudder=0,rollRate=0,pitchRate=0,yawRate=0,paused=false,camMode=0;
let speed=145,verticalSpeed=0,bankAngle=0;
const clock=new THREE.Clock(),camPos=new THREE.Vector3(),camAim=new THREE.Vector3(),wantedCam=new THREE.Vector3(),smoothAim=new THREE.Vector3(),cameraUp=new THREE.Vector3(0,1,0);let cameraReady=false,lastSpeed=speed,lastVertical=0;
plane.position.set(0,245,1120);
updateStreaming();
clouds.forEach((c,i)=>{c.position.set((i%6-3)*420,420+(i%4)*90,plane.position.z-900-Math.floor(i/6)*700)});
const $=id=>document.getElementById(id);
$("throttle").addEventListener("input",e=>{throttle=+e.target.value/100;$("thrValue").textContent=e.target.value+"%";$("thrMini").textContent=e.target.value+"%"});
$("brake").addEventListener("input",e=>{brake=+e.target.value/100;$("brakeValue").textContent=e.target.value+"%"});
const joy=$("joy"),knob=$("knob");let pointer=null;
function moveStick(e){const r=joy.getBoundingClientRect(),max=r.width*.34;let dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2;const len=Math.hypot(dx,dy);if(len>max){dx*=max/len;dy*=max/len}knob.style.transform="translate("+dx+"px,"+dy+"px)";rollInput=THREE.MathUtils.clamp(dx/max,-1,1);pitchInput=THREE.MathUtils.clamp(-dy/max,-1,1)}
function centerStick(){pointer=null;rollInput=0;pitchInput=0;knob.style.transform="translate(0px,0px)"}
joy.addEventListener("pointerdown",e=>{pointer=e.pointerId;joy.setPointerCapture(pointer);moveStick(e)});joy.addEventListener("pointermove",e=>{if(e.pointerId===pointer)moveStick(e)});joy.addEventListener("pointerup",centerStick);joy.addEventListener("pointercancel",centerStick);joy.addEventListener("lostpointercapture",centerStick);
function hold(id,value){const el=$(id);const down=e=>{e.preventDefault();rudder=value;el.classList.add("active")},up=()=>{if(rudder===value)rudder=0;el.classList.remove("active")};el.addEventListener("pointerdown",down);el.addEventListener("pointerup",up);el.addEventListener("pointercancel",up);el.addEventListener("pointerleave",up)}
hold("leftYaw",1);hold("rightYaw",-1);
$("pause").onclick=e=>{paused=!paused;e.currentTarget.textContent=paused?"▶":"Ⅱ";$("status").textContent=paused?"PAUSED":"CITY ROUTE · FOLLOW THE RIVER"};
$("reset").onclick=()=>{plane.position.set(0,245,1120);plane.quaternion.identity();speed=145;v.set(0,0,-145);rollRate=pitchRate=yawRate=0;centerStick();$("status").textContent="ROUTE RESET"};
$("camera").onclick=e=>{camMode=(camMode+1)%3;e.currentTarget.textContent=["CAM 3P","CAM WIDE","CAM COCKPIT"][camMode]};
const keys={};addEventListener("keydown",e=>{keys[e.key.toLowerCase()]=true});addEventListener("keyup",e=>keys[e.key.toLowerCase()]=false);
function animate(){
 requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);waveUniforms.uTime.value+=dt;oceanTime.uTime.value+=dt;
 if(!paused){
  const kRoll=(keys.a||keys.arrowleft?-1:0)+(keys.d||keys.arrowright?1:0),kPitch=(keys.w||keys.arrowup?1:0)+(keys.s||keys.arrowdown?-1:0);
  const rx=kRoll||rollInput,py=kPitch||pitchInput;
  // Joystick is direct and progressive; releasing it smoothly levels the aircraft.
  const targetBank=-rx*.78;
  const bankNow=Math.atan2(2*(plane.quaternion.w*plane.quaternion.z+plane.quaternion.x*plane.quaternion.y),1-2*(plane.quaternion.y**2+plane.quaternion.z**2));
  const bankError=targetBank-bankNow;
  rollRate=THREE.MathUtils.damp(rollRate,THREE.MathUtils.clamp(bankError*3.4,-1.35,1.35),5.5,dt);
  pitchRate=THREE.MathUtils.damp(pitchRate,py*.72,4.2,dt);
  const coordinated=Math.sin(bankNow)*.72;
  yawRate=THREE.MathUtils.damp(yawRate,rudder*.58+coordinated,2.4,dt);
  plane.rotateZ(rollRate*dt);plane.rotateX(-pitchRate*dt);plane.rotateY(yawRate*dt);
  bankAngle=bankNow;
  const targetSpeed=92+throttle*205;
  speed=THREE.MathUtils.damp(speed,targetSpeed,1.0,dt);
  speed=Math.max(65,speed-brake*125*dt);
  forward.set(0,0,-1).applyQuaternion(plane.quaternion).normalize();
  const pitchAngle=Math.asin(THREE.MathUtils.clamp(forward.y,-1,1));
  // Speed follows the nose; lift and gravity add a small, smooth flight-path response.
  verticalSpeed=THREE.MathUtils.damp(verticalSpeed,Math.sin(pitchAngle)*speed*.82,1.8,dt);
  verticalSpeed-=Math.max(0,1-throttle)*2.1*dt;
  plane.position.addScaledVector(forward,speed*dt);
  plane.position.y+=verticalSpeed*dt;
  updateStreaming();
  if(plane.position.y<42){plane.position.y=42;verticalSpeed=Math.max(5,verticalSpeed)}
  if(plane.position.y>1800){plane.position.y=1800;verticalSpeed=Math.min(0,verticalSpeed)}
 }
 forward.set(0,0,-1).applyQuaternion(plane.quaternion).normalize();
 sky.position.copy(plane.position);
 const sunsetPos=plane.position.clone().add(new THREE.Vector3(-900,260,-2600));
 sunGlow.position.copy(sunsetPos);sunDisc.position.copy(sunsetPos);
 const right=new THREE.Vector3(1,0,0).applyQuaternion(plane.quaternion),airUp=new THREE.Vector3(0,1,0).applyQuaternion(plane.quaternion);
 // Chase camera sits close behind and slightly above the tail. It looks FORWARD past the aircraft,
 // not backwards behind it. Acceleration gently pushes the camera opposite the aircraft's motion.
 const longitudinalG=THREE.MathUtils.clamp((speed-lastSpeed)/Math.max(dt,.001)/9.81,-1.2,1.2);
 const verticalG=THREE.MathUtils.clamp((verticalSpeed-lastVertical)/Math.max(dt,.001)/9.81,-1.2,1.2);
 lastSpeed=speed;lastVertical=verticalSpeed;
 if(camMode===2){
  wantedCam.copy(plane.position).addScaledVector(forward,1.9).addScaledVector(airUp,1.05);
  camAim.copy(plane.position).addScaledVector(forward,85);
 }else{
  const back=camMode===1?24:10.5,height=camMode===1?8:4.1;
  const lateralG=THREE.MathUtils.clamp(-Math.sin(bankAngle)*1.15,-1.15,1.15);
  wantedCam.copy(plane.position).addScaledVector(forward,-back).addScaledVector(airUp,height)
    .addScaledVector(right,lateralG*.75).addScaledVector(airUp,-verticalG*.32).addScaledVector(forward,longitudinalG*.45);
  camAim.copy(plane.position).addScaledVector(forward,camMode===1?42:19).addScaledVector(airUp,1.1);
 }
 if(!cameraReady){camPos.copy(wantedCam);smoothAim.copy(camAim);cameraReady=true}
 // Spring-damper follow: camera position trails more than its look target, with no frame-rate dependence.
 camPos.lerp(wantedCam,1-Math.exp(-(camMode===2?12:5.2)*dt));
 smoothAim.lerp(camAim,1-Math.exp(-(camMode===2?14:4.8)*dt));
 camera.position.copy(camPos);
 const horizonUp=new THREE.Vector3(0,1,0).lerp(airUp,camMode===2?1:.07).normalize();
 cameraUp.lerp(horizonUp,1-Math.exp(-2.8*dt)).normalize();camera.up.copy(cameraUp);
 camera.lookAt(smoothAim);
 renderer.render(scene,camera);
 const heading=(THREE.MathUtils.radToDeg(Math.atan2(-forward.x,-forward.z))+360)%360;
 $("speed").textContent=Math.round(speed*3.6);$("alt").textContent=Math.round(plane.position.y);$("heading").textContent=String(Math.round(heading)).padStart(3,"0")+"°";$("vs").textContent=(verticalSpeed>=0?"+":"")+Math.round(verticalSpeed);$("bank").textContent=Math.round(bankAngle*57.2958)+"°";
}
animate();
addEventListener("resize",()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});

}catch(err){document.getElementById("fatal").classList.add("show");document.getElementById("fatalText").textContent=err?.message||"Проверь подключение к интернету и поддержку WebGL."}
