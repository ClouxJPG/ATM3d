const $=s=>document.querySelector(s);
const statusEl=$("#status"),canvas=$("#slice"),ctx=canvas.getContext("2d",{alpha:false});
let device,solver,run=false,raf=0,steps=0;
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
 $("#levelValue").textContent=val("level")+"%";
}
function applyPreset(name){
 const p=presets[name];if(!p)return;
 for(const [k,v] of Object.entries(p))$("#"+k).value=v;
 updateLabels();
}
function resize(){
 const d=window.devicePixelRatio||1;
 canvas.width=Math.max(1,Math.floor(canvas.clientWidth*d));
 canvas.height=Math.max(1,Math.floor(canvas.clientHeight*d));
 if(solver)draw(solver.moistData);
}
window.addEventListener("resize",resize);
function draw(data){
 if(!solver||!data)return;
 const {nx,ny,nz}=solver,y=Math.min(ny-1,Math.floor(ny*val("level")/100));
 const img=ctx.createImageData(nx,nz),tmp=document.createElement("canvas");
 tmp.width=nx;tmp.height=nz;
 for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){
  const i=(z*ny+y)*nx+x,q=Math.max(0,data[i*4+1]+data[i*4+2]),a=1-Math.exp(-q*5000),k=(z*nx+x)*4;
  img.data[k]=Math.round(15+190*a);img.data[k+1]=Math.round(22+205*a);img.data[k+2]=Math.round(30+220*a);img.data[k+3]=255;
 }
 tmp.getContext("2d").putImageData(img,0,0);
 ctx.fillStyle="#05090e";ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.imageSmoothingEnabled=false;ctx.drawImage(tmp,0,0,canvas.width,canvas.height);
}
function groups(fi,fo,mi,mo,pi,po){
 return device.createBindGroup({layout:solver.bindLayout,entries:[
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
async function init(){
 $("#start").disabled=true;status("Запрашивается GPU…");
 if(!navigator.gpu)throw Error("WebGPU недоступен. Открой страницу в браузере с поддержкой WebGPU.");
 const adapter=await navigator.gpu.requestAdapter({powerPreference:"high-performance"});
 if(!adapter)throw Error("GPU-адаптер не найден.");
 device=await adapter.requestDevice();
 device.lost.then(x=>status("GPU отключён: "+x.message));
 const nx=48,ny=32,nz=48,count=nx*ny*nz,dx=250,dt=.08;
 status("Загружается и компилируется вычислительное ядро…");
 const response=await fetch("./physics.wgsl");
 if(!response.ok)throw Error("Не загрузился physics.wgsl");
 const module=device.createShaderModule({code:await response.text()});
 const info=await module.getCompilationInfo(),errors=info.messages.filter(x=>x.type==="error");
 if(errors.length)throw Error(errors.map(x=>"строка "+x.lineNum+": "+x.message).join("\n"));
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
  // Initialize vapor at the requested relative humidity for the local parcel temperature.
  // The warm thermal seed has a higher saturation mixing ratio than the environment.
  // A small transient supersaturation is initialized only inside the warm updraft seed.
  // This represents short-lived vapor excess before condensation removes it.
  const seedSupersaturation=1+0.02*Math.min(1,Math.max(0,theta/Math.max(thermal,0.1)));
  m0[i*4]=qsat*humidity*Math.exp(0.06*theta)*seedSupersaturation;
  m0[i*4+3]=1e8;
  f0[i*4]=windX;f0[i*4+2]=windZ;
  f0[i*4+3]=theta;
 }
 for(const b of fields)device.queue.writeBuffer(b,0,f0);
 for(const b of moisture)device.queue.writeBuffer(b,0,m0);
 for(const b of pressure)device.queue.writeBuffer(b,0,p0);
 const params=new ArrayBuffer(48),u=new DataView(params);
 [nx,ny,nz,count].forEach((v,i)=>u.setUint32(i*4,v,true));
 [dx,dt,1/dx,.8,.015,.7,.12,.7].forEach((v,i)=>u.setFloat32(16+i*4,v,true));
 device.queue.writeBuffer(uniform,0,params);
 const bindLayout=device.createBindGroupLayout({entries:[
  {binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform"}},
  {binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},
  {binding:2,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},
  {binding:3,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},
  {binding:4,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},
  {binding:5,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},
  {binding:6,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}}
 ]});
 const pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[bindLayout]}),pipelines={};
 for(const name of ["advect","pressureJacobi","project","microphysics"])
  pipelines[name]=device.createComputePipeline({layout:pipelineLayout,compute:{module,entryPoint:name}});
 solver={nx,ny,nz,count,fields,moisture,pressure,uniform,pipelines,bindLayout,moistData:m0,fi:0,mi:0,pi:0,step:0};
 resize();draw(m0);
 status("GPU готов · "+nx+" × "+ny+" × "+nz+" · "+count.toLocaleString("ru-RU")+" ячеек · параметры применены.");
 $("#start").disabled=false;
}
async function tick(){
 if(!run||!solver)return;
 const s=solver,e=device.createCommandEncoder(),fo=1-s.fi,mo=1-s.mi;
 let pass=e.beginComputePass();
 dispatch(pass,s.pipelines.advect,groups(s.fi,fo,s.mi,mo,s.pi,1-s.pi));pass.end();
 let pi=s.pi;
 for(let n=0;n<12;n++){
  const po=1-pi;pass=e.beginComputePass();
  dispatch(pass,s.pipelines.pressureJacobi,groups(fo,s.fi,mo,s.mi,pi,po));pass.end();pi=po;
 }
 pass=e.beginComputePass();dispatch(pass,s.pipelines.project,groups(fo,s.fi,mo,s.mi,pi,1-pi));pass.end();
 pass=e.beginComputePass();dispatch(pass,s.pipelines.microphysics,groups(s.fi,fo,mo,s.mi,pi,1-pi));pass.end();
 device.queue.submit([e.finish()]);s.pi=pi;s.step++;steps++;
 if(steps%5===0){
  const bytes=s.count*16,read=device.createBuffer({size:bytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  const enc=device.createCommandEncoder();enc.copyBufferToBuffer(s.moisture[s.mi],0,read,0,bytes);device.queue.submit([enc.finish()]);
  await read.mapAsync(GPUMapMode.READ);s.moistData=new Float32Array(read.getMappedRange().slice(0));read.unmap();read.destroy();
  draw(s.moistData);$("#steps").textContent=s.step+" шагов";
 }
 if(run)raf=requestAnimationFrame(tick);
}
$("#start").addEventListener("click",()=>{
 if(!solver)return;run=!run;$("#start").textContent=run?"Пауза":"Запустить";
 if(run)tick();else cancelAnimationFrame(raf);
});
$("#reset").addEventListener("click",()=>location.reload());
$("#fullscreen").addEventListener("click",async()=>{
 const el=$("#viewport");
 try{
  if(document.fullscreenElement){await document.exitFullscreen();}
  else if(el.requestFullscreen){await el.requestFullscreen();}
  else status("Полноэкранный режим не поддерживается этим браузером.");
 }catch(e){status("Не удалось открыть полный экран: "+e.message);}
});
$("#preset").addEventListener("change",e=>applyPreset(e.target.value));
for(const id of ["humidity","thermal","windX","windZ","seedRadius"])
 $("#"+id).addEventListener("input",()=>{$("#preset").value="custom";updateLabels();});
$("#level").addEventListener("input",()=>{updateLabels();draw(solver?.moistData);});
updateLabels();resize();
init().catch(e=>{status("Ошибка инициализации: "+e.message);$("#start").disabled=true;});
