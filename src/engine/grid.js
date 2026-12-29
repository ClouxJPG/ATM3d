export class Grid3D{
 constructor(nx=28,ny=28,nz=28){this.nx=nx;this.ny=ny;this.nz=nz;this.n=nx*ny*nz;this.dx=24000/(nx-1);this.dy=18000/(ny-1);this.dz=24000/(nz-1);this.fields={u:new Float32Array(this.n),v:new Float32Array(this.n),w:new Float32Array(this.n),p:new Float32Array(this.n),theta:new Float32Array(this.n),qv:new Float32Array(this.n),qc:new Float32Array(this.n),qi:new Float32Array(this.n),rain:new Float32Array(this.n),snow:new Float32Array(this.n),hail:new Float32Array(this.n),div:new Float32Array(this.n)};this.scratch={};for(const k of Object.keys(this.fields))this.scratch[k]=new Float32Array(this.n)}
 index(x,y,z){return(z*this.ny+y)*this.nx+x}
 sample(a,x,y,z){x=Math.max(0,Math.min(this.nx-1,x));y=Math.max(0,Math.min(this.ny-1,y));z=Math.max(0,Math.min(this.nz-1,z));const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z),x1=Math.min(X+1,this.nx-1),y1=Math.min(Y+1,this.ny-1),z1=Math.min(Z+1,this.nz-1),tx=x-X,ty=y-Y,tz=z-Z,c=(i,j,k)=>a[this.index(i,j,k)],a0=(c(X,Y,Z)*(1-tx)+c(x1,Y,Z)*tx)*(1-ty)+(c(X,y1,Z)*(1-tx)+c(x1,y1,Z)*tx)*ty,a1=(c(X,Y,z1)*(1-tx)+c(x1,Y,z1)*tx)*(1-ty)+(c(X,y1,z1)*(1-tx)+c(x1,y1,z1)*tx)*ty;return a0*(1-tz)+a1*tz}
 each(fn){for(let z=1;z<this.nz-1;z++)for(let y=1;y<this.ny-1;y++)for(let x=1;x<this.nx-1;x++){const i=this.index(x,y,z);fn(i,x,y,z)}}
 swap(k){const a=this.fields[k];this.fields[k]=this.scratch[k];this.scratch[k]=a}
 fillInitial(p){
  const f=this.fields,base=273.15+(p.surfaceTemp??8),rh=Math.max(.05,Math.min(1.02,(p.humidity??75)/100)),kind=p.kind??"unstable";
  const profiles={
   supercell:{count:1,amplitude:2.1,radius:1750,depth:850,moisture:1.025},
   unstable:{count:2,amplitude:1.8,radius:1550,depth:900,moisture:1.035},
   moist:{count:3,amplitude:1.45,radius:1750,depth:950,moisture:1.055},
   winter:{count:1,amplitude:1.05,radius:1900,depth:1000,moisture:1.015},
   dry:{count:1,amplitude:1.55,radius:1450,depth:800,moisture:1.0},
   stable:{count:1,amplitude:.12,radius:1800,depth:950,moisture:1.0}
  };
  const profile=profiles[kind]||profiles.unstable;
  const centers=[];
  const candidates=kind==="supercell"?[[.43,.49]]:kind==="unstable"?[[.38,.46],[.63,.57]]:kind==="moist"?[[.34,.42],[.53,.61],[.69,.39]]:kind==="winter"?[[.47,.52]]:kind==="dry"?[[.56,.46]]:[[.5,.5]];
  for(let c=0;c<profile.count;c++){const q=candidates[c%candidates.length];centers.push({x:q[0],z:q[1],amp:profile.amplitude*(1+.035*Math.sin(c*4.7))})}
  for(let z=0;z<this.nz;z++)for(let y=0;y<this.ny;y++)for(let x=0;x<this.nx;x++){
   const i=this.index(x,y,z),height=y/(this.ny-1)*18,T=base-(p.lapseRate??6.5)*Math.min(height,12)-Math.max(0,height-12)*2.1,pressure=1000*Math.exp(-height/8.4),tc=T-273.15,es=6.112*Math.exp((T<273.15?22.46*tc/(tc+272.62):17.67*tc/(tc+243.5))),qs=.622*es/Math.max(20,pressure-es),rhHeight=Math.max(.18,rh*(.98-.20*height/18));
   let thermal=0,moistureFactor=1;
   for(const cell of centers){
    const dx=(x/(this.nx-1)-cell.x)*24000,dz=(z/(this.nz-1)-cell.z)*24000,dv=(height-1.35)/profile.depth;
    const r2=(dx*dx+dz*dz)/(profile.radius*profile.radius)+dv*dv;
    const bubble=Math.exp(-1.5*r2);
    thermal+=cell.amp*bubble;
    moistureFactor+=((profile.moisture-1)*bubble);
   }
   const seed=.018*Math.sin(x*1.71+z*.37)*Math.cos(z*1.13-y*.21);
   f.theta[i]=T+thermal+seed;
   f.qv[i]=Math.max(.00002,qs*rhHeight*moistureFactor);
   const shear=height/18;
   f.u[i]=(p.wind??8)*(.28+.88*shear)+(kind==="supercell"?13*shear:0);
   f.v[i]=kind==="supercell"?-3+14*shear:kind==="shear"?-2+7*shear:0;
   f.w[i]=0;f.qc[i]=0;f.qi[i]=0;f.rain[i]=0;f.snow[i]=0;f.hail[i]=0;
  }
 }
}