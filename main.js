const $=s=>document.querySelector(s);
const statusEl=$("#status"),canvas=$("#slice"),ctx=canvas.getContext("2d",{alpha:false});
let device,solver,run=false,raf=0,steps=0;
function status(s){statusEl.textContent=s}
function resize(){const d=window.devicePixelRatio||1;canvas.width=Math.floor(canvas.clientWidth*d);canvas.height=Math.floor(canvas.clientHeight*d);if(solver)draw(solver.moistData)}
window.addEventListener("resize",resize);
function draw(data){if(!solver||!data)return;const {nx,ny,nz}=solver,y=Math.floor(ny*Number($("#level").value)/100),img=ctx.createImageData(nx,nz),tmp=document.createElement("canvas");tmp.width=nx;tmp.height=nz;for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){const i=(z*ny+y)*nx+x,q=data[i*4+1]+data[i*4+2],a=Math.min(1,q*1500),k=(z*nx+x)*4;img.data[k]=Math.round(15+190*a);img.data[k+1]=Math.round(22+205*a);img.data[k+2]=Math.round(30+220*a);img.data[k+3]=255;}tmp.getContext("2d").putImageData(img,0,0);ctx.fillStyle="#05090e";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.imageSmoothingEnabled=false;ctx.drawImage(tmp,0,0,canvas.width,canvas.height)}
function groups(pipeline,fi,fo,mi,mo,pi,po){return device.createBindGroup({layout:solver.bindLayout,entries:[{binding:0,resource:{buffer:solver.uniform}},{binding:1,resource:{buffer:solver.fields[fi]}},{binding:2,resource:{buffer:solver.fields[fo]}},{binding:3,resource:{buffer:solver.moisture[mi]}},{binding:4,resource:{buffer:solver.moisture[mo]}},{binding:5,resource:{buffer:solver.pressure[pi]}},{binding:6,resource:{buffer:solver.pressure[po]}}]})}
function dispatch(pass,pipeline,group){pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(Math.ceil(solver.nx/4),Math.ceil(solver.ny/4),Math.ceil(solver.nz/4))}
async function init(){
 if(!navigator.gpu)throw Error("WebGPU недоступен. Нужен браузер с поддержкой WebGPU.");
 const adapter=await navigator.gpu.requestAdapter({powerPreference:"high-performance"});if(!adapter)throw Error("GPU-адаптер не найден.");
 device=await adapter.requestDevice();device.lost.then(x=>status("GPU отключён: "+x.message));
 const nx=48,ny=32,nz=48,count=nx*ny*nz,dx=250,dt=.08;
 const source=await fetch("./physics.wgsl").then(r=>{if(!r.ok)throw Error("Не загрузился physics.wgsl");return r.text()});
 const module=device.createShaderModule({code:source}),info=await module.getCompilationInfo(),errors=info.messages.filter(x=>x.type==="error");if(errors.length)throw Error(errors.map(x=>"строка "+x.lineNum+": "+x.message).join("\n"));
 const uniform=device.createBuffer({size:48,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
 const fields=[0,1].map(()=>device.createBuffer({size:count*16,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST}));
 const moisture=[0,1].map(()=>device.createBuffer({size:count*16,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST}));
 const pressure=[0,1].map(()=>device.createBuffer({size:count*4,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST}));
 const f0=new Float32Array(count*4),m0=new Float32Array(count*4),p0=new Float32Array(count);
 for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const i=(z*ny+y)*nx+x,h=y*dx;m0[i*4]=Math.max(.001,.0105*Math.exp(-h/2300));m0[i*4+3]=1e8;}
 for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const r2=(x-nx*.5)**2+(z-nz*.5)**2;if(y<5)f0[((z*ny+y)*nx+x)*4+3]=.8*Math.exp(-r2/100)*Math.exp(-y/4);}
 for(const b of fields)device.queue.writeBuffer(b,0,f0);for(const b of moisture)device.queue.writeBuffer(b,0,m0);for(const b of pressure)device.queue.writeBuffer(b,0,p0);
 const params=new ArrayBuffer(48),u=new DataView(params);[nx,ny,nz,count].forEach((v,i)=>u.setUint32(i*4,v,true));[dx,dt,1/dx,.8,.015,.7,.12,.7].forEach((v,i)=>u.setFloat32(16+i*4,v,true));device.queue.writeBuffer(uniform,0,params);
 const bindLayout=device.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform"}},{binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:2,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:3,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:4,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:5,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:6,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}}]});
 const pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[bindLayout]});
 const entries={};for(const name of ["advect","pressureJacobi","project","microphysics"]){entries[name]=device.createComputePipeline({layout:pipelineLayout,compute:{module,entryPoint:name}})}
 solver={nx,ny,nz,count,fields,moisture,pressure,uniform,pipelines:entries,bindLayout,moistData:m0,fi:0,mi:0,pi:0,step:0};
 resize();draw(m0);status("GPU готов. Сетка "+nx+" × "+ny+" × "+nz+" · "+count.toLocaleString("ru-RU")+" ячеек.");$("#start").disabled=false;
}
async function tick(){if(!run)return;const s=solver,e=device.createCommandEncoder();let fo=1-s.fi,mo=1-s.mi;
 let pass=e.beginComputePass();dispatch(pass,s.pipelines.advect,groups(s.pipelines.advect,s.fi,fo,s.mi,mo,s.pi,1-s.pi));pass.end();
 let pi=s.pi;for(let n=0;n<12;n++){const po=1-pi;pass=e.beginComputePass();dispatch(pass,s.pipelines.pressureJacobi,groups(s.pipelines.pressureJacobi,fo,s.fi,mo,s.mi,pi,po));pass.end();pi=po;}
 pass=e.beginComputePass();dispatch(pass,s.pipelines.project,groups(s.pipelines.project,fo,s.fi,mo,s.mi,pi,1-pi));pass.end();
 pass=e.beginComputePass();dispatch(pass,s.pipelines.microphysics,groups(s.pipelines.microphysics,s.fi,fo,mo,s.mi,pi,1-pi));pass.end();
 device.queue.submit([e.finish()]);s.pi=pi;s.step++;steps++;
 if(steps%5===0){const bytes=s.count*16,read=device.createBuffer({size:bytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ}),enc=device.createCommandEncoder();enc.copyBufferToBuffer(s.moisture[s.mi],0,read,0,bytes);device.queue.submit([enc.finish()]);await read.mapAsync(GPUMapMode.READ);s.moistData=new Float32Array(read.getMappedRange().slice(0));read.unmap();read.destroy();draw(s.moistData);$("#steps").textContent=s.step+" шагов";}
 raf=requestAnimationFrame(tick)}
$("#start").addEventListener("click",()=>{if(!solver)return;run=!run;$("#start").textContent=run?"Пауза":"Запустить";if(run)tick();else cancelAnimationFrame(raf)});
$("#level").addEventListener("input",()=>draw(solver?.moistData));
$("#reset").addEventListener("click",()=>location.reload());
init().catch(e=>{status("Ошибка инициализации: "+e.message);$("#start").disabled=true});
