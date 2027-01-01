const $=s=>document.querySelector(s);
const statusEl=$("#status"),canvas=$("#slice"),viewport=$("#viewport");
let device,solver,run=false,raf=0,steps=0,renderContext,renderFormat,dragging=false,lastPointer=null;
let cameraYaw=.75,cameraPitch=.32,cameraDistance=2.15;
const presets={
 humid:{humidity:100,thermal:2.0,windX:0,windZ:0,seedRadius:5},
 dry:{humidity:48,thermal:1.8,windX:2,windZ:0,seedRadius:4},
 weak:{humidity:88,thermal:.35,windX:0,windZ:0,seedRadius:5},
 strong:{humidity:100,thermal:2.8,windX:1,windZ:-1,seedRadius:7}
};
function status(s){statusEl.textContent=s}
function val(id){return Number($("#"+id).value)}
function output(id,text){$("#"+id+"Value").textContent=text}
function updateLabels(){
 output("humidity",val("humidity")+"%");
 output("thermal",val("thermal").toFixed(1)+" K");
 output("windX",val("windX").toFixed(1)+" м/с");
 output("windZ",val("windZ").toFixed(1)+" м/с");
 output("seedRadius",val("seedRadius").toFixed(1)+" ячеек");
}
function applyPreset(name){
 const p=presets[name];if(!p)return;
 for(const [k,v] of Object.entries(p))$("#"+k).value=v;
 updateLabels();
}
function groups(fi,fo,mi,mo,pi,po){
 return device.createBindGroup({layout:solver.computeLayout,entries:[
  {binding:0,resource:{buffer:solver.uniform}},
  {binding:1,resource:{buffer:solver.fields[fi]}},
  {binding:2,resource:{buffer:solver.fields[fo]}},
  {binding:3,resource:{buffer:solver.moisture[mi]}},
  {binding:4,resource:{buffer:solver.moisture[mo]}},
  {binding:5,resource:{buffer:solver.pressure[pi]}},
  {binding:6,resource:{buffer:solver.pressure[po]}}
 ]});
}
function dispatch(pass,pipeline,group){
 pass.setPipeline(pipeline);pass.setBindGroup(0,group);
 pass.dispatchWorkgroups(Math.ceil(solver.nx/4),Math.ceil(solver.ny/4),Math.ceil(solver.nz/4));
}
function resize(){
 if(!device||!renderContext)return;
 const d=Math.min(window.devicePixelRatio||1,2);
 canvas.width=Math.max(1,Math.floor(canvas.clientWidth*d));
 canvas.height=Math.max(1,Math.floor(canvas.clientHeight*d));
 render();
}
function render(){
 if(!solver||!renderContext)return;
 const s=solver;
 const data=new Float32Array([
  s.nx,s.ny,s.nz,6000,
  cameraYaw,cameraPitch,cameraDistance,0,
  canvas.width/canvas.height,0.72,canvas.width,canvas.height
 ]);
 device.queue.writeBuffer(s.renderUniform,0,data);
 const group=device.createBindGroup({layout:s.renderLayout,entries:[
  {binding:0,resource:{buffer:s.renderUniform}},
  {binding:1,resource:{buffer:s.moisture[s.mi]}}
 ]});
 const encoder=device.createCommandEncoder();
 const pass=encoder.beginRenderPass({colorAttachments:[{
  view:renderContext.getCurrentTexture().createView(),
  clearValue:{r:.018,g:.035,b:.06,a:1},loadOp:"clear",storeOp:"store"
 }]});
 pass.setPipeline(s.renderPipeline);pass.setBindGroup(0,group);pass.draw(3);pass.end();
 device.queue.submit([encoder.finish()]);
}
function compileErrors(info){
 const errors=info.messages.filter(x=>x.type==="error");
 if(errors.length)throw Error(errors.map(x=>"строка "+x.lineNum+": "+x.message).join("\n"));
}
async function init(){
 $("#start").disabled=true;status("Запрашивается GPU…");
 if(!navigator.gpu)throw Error("WebGPU недоступен. Открой страницу в браузере с поддержкой WebGPU.");
 const adapter=await navigator.gpu.requestAdapter({powerPreference:"high-performance"});
 if(!adapter)throw Error("GPU-адаптер не найден.");
 device=await adapter.requestDevice();
 device.lost.then(x=>status("GPU отключён: "+x.message));
 renderContext=canvas.getContext("webgpu");
 if(!renderContext)throw Error("Не удалось создать WebGPU-контекст для 3D-просмотра.");
 renderFormat=navigator.gpu.getPreferredCanvasFormat();
 renderContext.configure({device,format:renderFormat,alphaMode:"opaque"});
 const nx=48,ny=32,nz=48,count=nx*ny*nz,dx=250,dt=1.0;
 status("Компилируются вычислительное ядро и объёмный 3D-рендерер…");
 const [physicsResponse,renderResponse]=await Promise.all([fetch("./physics.wgsl?v=a5da590"),fetch("./volume.wgsl?v=a5da590")]);
 if(!physicsResponse.ok)throw Error("Не загрузился physics.wgsl");
 if(!renderResponse.ok)throw Error("Не загрузился volume.wgsl");
 const physicsModule=device.createShaderModule({code:await physicsResponse.text()});
 const renderModule=device.createShaderModule({code:await renderResponse.text()});
 compileErrors(await physicsModule.getCompilationInfo());
 compileErrors(await renderModule.getCompilationInfo());
 const uniform=device.createBuffer({size:48,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
 const fields=[0,1].map(()=>device.createBuffer({size:count*16,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST}));
 const moisture=[0,1].map(()=>device.createBuffer({size:count*16,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST}));
 const pressure=[0,1].map(()=>device.createBuffer({size:count*4,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST}));
 const humidity=val("humidity")/100,thermal=val("thermal"),windX=val("windX"),windZ=val("windZ"),radius=val("seedRadius");
 const f0=new Float32Array(count*4),m0=new Float32Array(count*4),p0=new Float32Array(count);
 for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const i=(z*ny+y)*nx+x,h=y*dx,r2=(x-nx*.5)**2+(z-nz*.5)**2;
  const qsat=.0145*Math.exp(-.065*h/1000);
  const theta=thermal*Math.exp(-r2/(2*radius*radius))*Math.exp(-h/850);
  const seedSupersaturation=1+0.02*Math.min(1,Math.max(0,theta/Math.max(thermal,.1)));
  m0[i*4]=qsat*humidity*Math.exp(.06*theta)*seedSupersaturation;
  m0[i*4+3]=1e8;
  f0[i*4]=windX;f0[i*4+2]=windZ;f0[i*4+3]=theta;
 }
 for(const b of fields)device.queue.writeBuffer(b,0,f0);
 for(const b of moisture)device.queue.writeBuffer(b,0,m0);
 for(const b of pressure)device.queue.writeBuffer(b,0,p0);
 const params=new ArrayBuffer(48),u=new DataView(params);
 [nx,ny,nz,count].forEach((v,i)=>u.setUint32(i*4,v,true));
 [dx,dt,1/dx,.0327,.015,.7,.12,5.0].forEach((v,i)=>u.setFloat32(16+i*4,v,true));
 device.queue.writeBuffer(uniform,0,params);
 const computeLayout=device.createBindGroupLayout({entries:[
  {binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform"}},
  {binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},
  {binding:2,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},
  {binding:3,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},
  {binding:4,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},
  {binding:5,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},
  {binding:6,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}}
 ]});
 const computePipelineLayout=device.createPipelineLayout({bindGroupLayouts:[computeLayout]}),pipelines={};
 for(const name of ["advect","pressureJacobi","project","microphysics"])
  pipelines[name]=device.createComputePipeline({layout:computePipelineLayout,compute:{module:physicsModule,entryPoint:name}});
 const renderLayout=device.createBindGroupLayout({entries:[
  {binding:0,visibility:GPUShaderStage.FRAGMENT,buffer:{type:"uniform"}},
  {binding:1,visibility:GPUShaderStage.FRAGMENT,buffer:{type:"read-only-storage"}}
 ]});
 const renderPipelineLayout=device.createPipelineLayout({bindGroupLayouts:[renderLayout]});
 const renderPipeline=device.createRenderPipeline({layout:renderPipelineLayout,vertex:{module:renderModule,entryPoint:"vertexMain"},fragment:{module:renderModule,entryPoint:"fragmentMain",targets:[{format:renderFormat}]},primitive:{topology:"triangle-list"}});
 const renderUniform=device.createBuffer({size:48,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
 solver={nx,ny,nz,count,fields,moisture,pressure,uniform,pipelines,computeLayout,renderLayout,renderPipeline,renderUniform,fi:0,mi:0,pi:0,step:0};
 resize();render();
 status("GPU готов · объёмная 3D-визуализация · "+nx+" × "+ny+" × "+nz+" ячеек.");
 $("#start").disabled=false;
}
async function tick(){
 if(!run||!solver)return;
 const s=solver,e=device.createCommandEncoder(),fo=1-s.fi,mo=1-s.mi;
 let pass=e.beginComputePass();
 dispatch(pass,s.pipelines.advect,groups(s.fi,fo,s.mi,mo,s.pi,1-s.pi));pass.end();
 let pi=s.pi;
 for(let n=0;n<20;n++){
  const po=1-pi;pass=e.beginComputePass();
  dispatch(pass,s.pipelines.pressureJacobi,groups(fo,s.fi,mo,s.mi,pi,po));pass.end();pi=po;
 }
 pass=e.beginComputePass();dispatch(pass,s.pipelines.project,groups(fo,s.fi,mo,s.mi,pi,1-pi));pass.end();
 pass=e.beginComputePass();dispatch(pass,s.pipelines.microphysics,groups(s.fi,fo,mo,s.mi,pi,1-pi));pass.end();
 device.queue.submit([e.finish()]);s.pi=pi;s.fi=fo;s.step++;steps++;
 $("#steps").textContent=s.step+" шагов";
 render();
 raf=requestAnimationFrame(tick);
}
$("#start").addEventListener("click",()=>{
 if(!solver)return;run=!run;$("#start").textContent=run?"Пауза":"Запустить";
 if(run)tick();else cancelAnimationFrame(raf);
});
$("#reset").addEventListener("click",()=>location.reload());
$("#fullscreen").addEventListener("click",async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await viewport.requestFullscreen();}
 catch(e){status("Не удалось открыть полный экран: "+e.message);}
});
$("#preset").addEventListener("change",e=>applyPreset(e.target.value));
for(const id of ["humidity","thermal","windX","windZ","seedRadius"])
 $("#"+id).addEventListener("input",()=>{$("#preset").value="custom";updateLabels();});
canvas.addEventListener("pointerdown",e=>{dragging=true;lastPointer={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener("pointermove",e=>{
 if(!dragging||!lastPointer)return;
 const dx=e.clientX-lastPointer.x,dy=e.clientY-lastPointer.y;lastPointer={x:e.clientX,y:e.clientY};
 cameraYaw-=dx*.008;cameraPitch=Math.max(-1.15,Math.min(1.15,cameraPitch+dy*.008));render();
});
function endDrag(){dragging=false;lastPointer=null;}
canvas.addEventListener("pointerup",endDrag);canvas.addEventListener("pointercancel",endDrag);
canvas.addEventListener("wheel",e=>{e.preventDefault();cameraDistance=Math.max(1.2,Math.min(4,cameraDistance+e.deltaY*.002));render();},{passive:false});
window.addEventListener("resize",resize);
document.addEventListener("fullscreenchange",resize);
updateLabels();
init().catch(e=>{status("Ошибка инициализации: "+e.message);$("#start").disabled=true;});
