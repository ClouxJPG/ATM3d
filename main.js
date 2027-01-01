const $=s=>document.querySelector(s);
const statusEl=$("#status"), canvas=$("#slice"), ctx=canvas.getContext("2d",{alpha:false});
let device,solver,run=false,raf=0,last=0,steps=0;
function status(s){statusEl.textContent=s}
function resize(){const d=Math.min(device?.limits.maxTextureDimension2D||2048,window.devicePixelRatio||1);canvas.width=Math.floor(canvas.clientWidth*d);canvas.height=Math.floor(canvas.clientHeight*d)}
window.addEventListener("resize",resize);
function draw(field){if(!solver)return;const {nx,ny,nz,moist}=solver;const y=Math.floor(ny*Number($("#level").value)/100);const img=ctx.createImageData(nx,nz);for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){const i=(z*ny+y)*nx+x, q=moist[i*4+1]+moist[i*4+2], a=Math.min(1,q*1500), k=(z*nx+x)*4;img.data[k]=Math.round(15+190*a);img.data[k+1]=Math.round(22+205*a);img.data[k+2]=Math.round(30+220*a);img.data[k+3]=255;}const tmp=document.createElement("canvas");tmp.width=nx;tmp.height=nz;tmp.getContext("2d").putImageData(img,0,0);ctx.imageSmoothingEnabled=false;ctx.fillStyle="#080d14";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(tmp,0,0,canvas.width,canvas.height)}
async function init(){
 if(!navigator.gpu)throw Error("WebGPU недоступен. Открой сайт в браузере с поддержкой WebGPU.");
 const adapter=await navigator.gpu.requestAdapter({powerPreference:"high-performance"});if(!adapter)throw Error("Не удалось получить GPU-адаптер.");
 device=await adapter.requestDevice();device.lost.then(x=>status("GPU отключён: "+x.message));
 const nx=48,ny=32,nz=48,count=nx*ny*nz,dx=250,dt=.08;
 const source=await fetch("./physics.wgsl").then(r=>{if(!r.ok)throw Error("Не загрузился physics.wgsl");return r.text()});
 const module=device.createShaderModule({code:source});const info=await module.getCompilationInfo();const errors=info.messages.filter(x=>x.type==="error");if(errors.length)throw Error(errors.map(x=>x.message).join("\n"));
 const uniform=device.createBuffer({size:48,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
 const fields=[0,1].map(()=>device.createBuffer({size:count*16,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST}));
 const moisture=[0,1].map(()=>device.createBuffer({size:count*16,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST}));
 const pressure=[0,1].map(()=>device.createBuffer({size:count*4,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST}));
 const f0=new Float32Array(count*4),m0=new Float32Array(count*4),p0=new Float32Array(count);
 for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const i=(z*ny+y)*nx+x,h=y*dx;f0[i*4+3]=0;m0[i*4]=Math.max(.001,.0105*Math.exp(-h/2300));m0[i*4+3]=1e8;}
 // A weak, broad thermal perturbation is an initial condition, not a cloud or updraft command.
 for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const r2=((x-nx*.5)**2+(z-nz*.5)**2);if(y<5)f0[((z*ny+y)*nx+x)*4+3]=.8*Math.exp(-r2/100)*Math.exp(-y/4);}
 device.queue.writeBuffer(fields[0],0,f0);device.queue.writeBuffer(fields[1],0,f0);device.queue.writeBuffer(moisture[0],0,m0);device.queue.writeBuffer(moisture[1],0,m0);device.queue.writeBuffer(pressure[0],0,p0);device.queue.writeBuffer(pressure[1],0,p0);
 const make=(name,a,b,c)=>{const layout=device.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform"}},{binding:1,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:2,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:3,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:4,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}},{binding:5,visibility:GPUShaderStage.COMPUTE,buffer:{type:"read-only-storage"}},{binding:6,visibility:GPUShaderStage.COMPUTE,buffer:{type:"storage"}}]});const pipeline=device.createComputePipeline({layout:device.createPipelineLayout({bindGroupLayouts:[layout]}),compute:{module,entryPoint:name}});const group=device.createBindGroup({layout,entries:[{binding:0,resource:{buffer:uniform}},{binding:1,resource:{buffer:a}},{binding:2,resource:{buffer:b}},{binding:3,resource:{buffer:c}},{binding:4,resource:{buffer:moisture[1]}},{binding:5,resource:{buffer:pressure[0]}},{binding:6,resource:{buffer:pressure[1]}}]});return{pipeline,group};};
 const params=new ArrayBuffer(48),u=new DataView(params);[nx,ny,nz,count].forEach((v,i)=>u.setUint32(i*4,v,true));[dx,dt,1/dx,0.8,0.015,0.7,0.12,0.7].forEach((v,i)=>u.setFloat32(16+i*4,v,true));device.queue.writeBuffer(uniform,0,params);
 solver={nx,ny,nz,moist:m0,fields,moisture,pressure,uniform,make,step:0};
 solver.adv=make("advect",fields[0],fields[1],moisture[0]);solver.jac=make("pressureJacobi",fields[1],fields[0],moisture[0]);solver.proj=make("project",fields[1],fields[0],moisture[0]);solver.micro=make("microphysics",fields[0],fields[1],moisture[0]);
 status("Сетка создана: "+nx+" × "+ny+" × "+nz+" · "+count.toLocaleString("ru-RU")+" ячеек");
 resize();draw(m0);$("#start").disabled=false;
}
function dispatch(pipeline,group){const pass=solver.encoder.beginComputePass();pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(Math.ceil(solver.nx/4),Math.ceil(solver.ny/4),Math.ceil(solver.nz/4));pass.end()}
async function tick(){if(!run)return;const s=solver;const e=device.createCommandEncoder();s.encoder=e;
 dispatch(s.adv.pipeline,s.adv.group);
 for(let i=0;i<8;i++)dispatch(s.jac.pipeline,s.jac.group);
 dispatch(s.proj.pipeline,s.proj.group);dispatch(s.micro.pipeline,s.micro.group);
 device.queue.submit([e.finish()]);s.step++;steps++;
 if(steps%4===0){const bytes=s.nx*s.ny*s.nz*16;const read=device.createBuffer({size:bytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});const enc=device.createCommandEncoder();enc.copyBufferToBuffer(s.moisture[0],0,read,0,bytes);device.queue.submit([enc.finish()]);await read.mapAsync(GPUMapMode.READ);s.moist=new Float32Array(read.getMappedRange().slice(0));read.unmap();read.destroy();draw(s.moist);$("#steps").textContent=String(s.step);}
 raf=requestAnimationFrame(tick)}
$("#start").addEventListener("click",()=>{if(!solver)return;run=!run;$("#start").textContent=run?"Пауза":"Запустить";if(run)tick();else cancelAnimationFrame(raf)});
$("#level").addEventListener("input",()=>draw(solver?.moist));
$("#reset").addEventListener("click",()=>location.reload());
init().catch(e=>{status("Ошибка: "+e.message);$("#start").disabled=true;});
