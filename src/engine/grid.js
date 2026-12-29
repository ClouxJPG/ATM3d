export class Grid3D{
 constructor(nx=28,ny=28,nz=28){this.nx=nx;this.ny=ny;this.nz=nz;this.n=nx*ny*nz;this.dx=24000/(nx-1);this.dy=18000/(ny-1);this.dz=24000/(nz-1);this.fields={u:new Float32Array(this.n),v:new Float32Array(this.n),w:new Float32Array(this.n),p:new Float32Array(this.n),theta:new Float32Array(this.n),qv:new Float32Array(this.n),qc:new Float32Array(this.n),qi:new Float32Array(this.n),rain:new Float32Array(this.n),snow:new Float32Array(this.n),hail:new Float32Array(this.n),div:new Float32Array(this.n)};this.scratch={};for(const k of Object.keys(this.fields))this.scratch[k]=new Float32Array(this.n)}
 index(x,y,z){return(z*this.ny+y)*this.nx+x}
 sample(a,x,y,z){x=Math.max(0,Math.min(this.nx-1,x));y=Math.max(0,Math.min(this.ny-1,y));z=Math.max(0,Math.min(this.nz-1,z));const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z),x1=Math.min(X+1,this.nx-1),y1=Math.min(Y+1,this.ny-1),z1=Math.min(Z+1,this.nz-1),tx=x-X,ty=y-Y,tz=z-Z,c=(i,j,k)=>a[this.index(i,j,k)],a0=(c(X,Y,Z)*(1-tx)+c(x1,Y,Z)*tx)*(1-ty)+(c(X,y1,Z)*(1-tx)+c(x1,y1,Z)*tx)*ty,a1=(c(X,Y,z1)*(1-tx)+c(x1,Y,z1)*tx)*(1-ty)+(c(X,y1,z1)*(1-tx)+c(x1,y1,z1)*tx)*ty;return a0*(1-tz)+a1*tz}
 each(fn){for(let z=1;z<this.nz-1;z++)for(let y=1;y<this.ny-1;y++)for(let x=1;x<this.nx-1;x++){const i=this.index(x,y,z);fn(i,x,y,z)}}
 swap(k){const a=this.fields[k];this.fields[k]=this.scratch[k];this.scratch[k]=a}
 fillInitial(p){
  const f=this.fields,base=273.15+(p.surfaceTemp??8),rh=(p.humidity??75)/100,kind=p.kind??"unstable";
  const profiles={
   supercell:{count:5,power:1.75,spread:.052,moisture:.15},
   unstable:{count:9,power:1.2,spread:.043,moisture:.10},
   moist:{count:12,power:.82,spread:.052,moisture:.20},
   winter:{count:6,power:.5,spread:.055,moisture:.16},
   dry:{count:7,power:.62,spread:.038,moisture:.035},
   stable:{count:4,power:.2,spread:.045,moisture:.045}
  };
  const profile=profiles[kind]||profiles.unstable;
  const phase=({supercell:1.1,unstable:2.4,moist:3.7,winter:4.9,dry:6.1,stable:7.3}[kind]||.6);
  const cells=[];
  const cols=Math.ceil(Math.sqrt(profile.count)),rows=Math.ceil(profile.count/cols);
  for(let c=0;c<profile.count;c++){
   const col=c%cols,row=Math.floor(c/cols),jx=.5+.205*Math.sin(c*12.71+phase),jz=.5+.205*Math.cos(c*8.37-phase);
   const x=.14+(col+jx)/cols*.72,z=.14+(row+jz)/rows*.72;
   const a=phase+c*2.399963;
   cells.push({x,z,strength:profile.power*(.78+.22*Math.sin(c*4.1+phase)),width:profile.spread*(.82+.28*Math.cos(c*2.7+phase))});
  }
  for(let z=0;z<this.nz;z++)for(let y=0;y<this.ny;y++)for(let x=0;x<this.nx;x++){
   const i=this.index(x,y,z),height=y/(this.ny-1)*18,T=base-(p.lapseRate??6.5)*Math.min(height,12)-Math.max(0,height-12)*2.1,pressure=1000*Math.exp(-height/8.4),tc=T-273.15,es=6.112*Math.exp((T<273.15?22.46*tc/(tc+272.62):17.67*tc/(tc+243.5))),qs=.622*es/Math.max(20,pressure-es);
   let thermal=0,moistureWave=0;
   for(const cell of cells){
    const dx=(x/(this.nx-1)-cell.x)/cell.width,dz=(z/(this.nz-1)-cell.z)/cell.width;
    const plume=Math.exp(-(dx*dx+dz*dz)*2.6);
    thermal+=cell.strength*plume;
    moistureWave+=profile.moisture*plume;
   }
   const wave=.012*Math.sin(x*.71+phase)*Math.cos(z*.63-phase);
   f.theta[i]=T+thermal*(y===0?3.5:1.0)+(kind==="winter"?-Math.max(0,1-height/2)*1.5:0);
   f.qv[i]=Math.max(.00005,qs*rh*(.965+moistureWave+wave));
   f.u[i]=(p.wind??8)*(.48+.75*height/18)+(kind==="supercell"?15*height/18:0);
   f.v[i]=kind==="supercell"?-2+height*.85:0;
   f.w[i]=0;f.qc[i]=0;f.qi[i]=0;f.rain[i]=0;f.snow[i]=0;f.hail[i]=0;
  }
  for(let z=1;z<this.nz-1;z++)for(let x=1;x<this.nx-1;x++){
   let lift=0;
   for(const cell of cells){
    const dx=(x/(this.nx-1)-cell.x)/cell.width,dz=(z/(this.nz-1)-cell.z)/cell.width;
    lift+=Math.exp(-(dx*dx+dz*dz)*2.6)*cell.strength;
   }
   const i=this.index(x,1,z);
   f.w[i]+=(kind==="supercell"?1.2:.26)*lift;
  }
 }}
