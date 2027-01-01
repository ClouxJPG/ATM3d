struct Params {
  nx:u32, ny:u32, nz:u32, count:u32,
  dx:f32, dt:f32, invDx:f32, buoyancy:f32,
  damping:f32, condensation:f32, autoconv:f32, fallSpeed:f32,
};
@group(0) @binding(0) var<uniform> p:Params;
@group(0) @binding(1) var<storage,read> src:array<vec4<f32>>;
@group(0) @binding(2) var<storage,read_write> dst:array<vec4<f32>>;
@group(0) @binding(3) var<storage,read> moistIn:array<vec4<f32>>;
@group(0) @binding(4) var<storage,read_write> moistOut:array<vec4<f32>>;
@group(0) @binding(5) var<storage,read> pressureIn:array<f32>;
@group(0) @binding(6) var<storage,read_write> pressureOut:array<f32>;

fn index(x:i32,y:i32,z:i32)->u32 {
  let xx=clamp(x,0,i32(p.nx)-1); let yy=clamp(y,0,i32(p.ny)-1); let zz=clamp(z,0,i32(p.nz)-1);
  return u32((zz*i32(p.ny)+yy)*i32(p.nx)+xx);
}
fn at(x:i32,y:i32,z:i32)->vec4<f32>{return src[index(x,y,z)];}
fn scalar(x:i32,y:i32,z:i32)->f32{return pressureIn[index(x,y,z)];}
fn saturation(y:u32,theta:f32)->f32 {
  let height=f32(y)*p.dx/1000.0;
  let environmental=max(0.003,0.0145*exp(-0.065*height));
  return environmental*exp(0.06*clamp(theta,-15.0,15.0));
}
@compute @workgroup_size(4,4,4)
fn advect(@builtin(global_invocation_id) id:vec3<u32>) {
 if(id.x>=p.nx||id.y>=p.ny||id.z>=p.nz){return;}
 let i=index(i32(id.x),i32(id.y),i32(id.z));
 let v=src[i].xyz;
 let back=vec3<f32>(f32(id.x),f32(id.y),f32(id.z))-v*p.dt*p.invDx;
 let q=clamp(back,vec3<f32>(0.0),vec3<f32>(f32(p.nx-1u),f32(p.ny-1u),f32(p.nz-1u)));
 let b=vec3<i32>(floor(q)); let f=fract(q);
 let c000=at(b.x,b.y,b.z); let c100=at(b.x+1,b.y,b.z);
 let c010=at(b.x,b.y+1,b.z); let c110=at(b.x+1,b.y+1,b.z);
 let c001=at(b.x,b.y,b.z+1); let c101=at(b.x+1,b.y,b.z+1);
 let c011=at(b.x,b.y+1,b.z+1); let c111=at(b.x+1,b.y+1,b.z+1);
 let c00=mix(c000,c100,f.x); let c10=mix(c010,c110,f.x);
 let c01=mix(c001,c101,f.x); let c11=mix(c011,c111,f.x);
 let adv=mix(mix(c00,c10,f.y),mix(c01,c11,f.y),f.z);
 let m000=moistIn[index(b.x,b.y,b.z)]; let m100=moistIn[index(b.x+1,b.y,b.z)];
 let m010=moistIn[index(b.x,b.y+1,b.z)]; let m110=moistIn[index(b.x+1,b.y+1,b.z)];
 let m001=moistIn[index(b.x,b.y,b.z+1)]; let m101=moistIn[index(b.x+1,b.y,b.z+1)];
 let m011=moistIn[index(b.x,b.y+1,b.z+1)]; let m111=moistIn[index(b.x+1,b.y+1,b.z+1)];
 let m00=mix(m000,m100,f.x); let m10=mix(m010,m110,f.x);
 let m01=mix(m001,m101,f.x); let m11=mix(m011,m111,f.x);
 let m=mix(mix(m00,m10,f.y),mix(m01,m11,f.y),f.z);
 let lap=at(i32(id.x)-1,i32(id.y),i32(id.z)).w+at(i32(id.x)+1,i32(id.y),i32(id.z)).w+
 at(i32(id.x),i32(id.y)-1,i32(id.z)).w+at(i32(id.x),i32(id.y)+1,i32(id.z)).w+
 at(i32(id.x),i32(id.y),i32(id.z)-1).w+at(i32(id.x),i32(id.y),i32(id.z)+1).w-6.0*src[i].w;
 var out=adv;
 out.w=adv.w+p.dt*0.015*lap;
 let sponge=smoothstep(0.78,1.0,max(abs(f32(id.x)/f32(p.nx-1u)*2.0-1.0),abs(f32(id.z)/f32(p.nz-1u)*2.0-1.0)));
 out.xyz*=1.0-p.dt*(p.damping*sponge+0.002);
 // Moist-air buoyancy: thermal and water-vapour contributions,
 // reduced by the weight of suspended liquid and ice.
 let environmentalVapour=0.0145*exp(-0.065*f32(id.y)*p.dx/1000.0);
 out.y+=p.dt*p.buoyancy*(out.w+183.0*(m.x-environmentalVapour)-300.0*(m.y+m.z+m.w));
 // Environmental lapse is 8.5 K/km; a rising parcel cools relative to it.
 out.w-=0.0013*max(out.y,0.0)*p.dt;
 if(id.y==0u){out.y=max(out.y,0.0);}
 if(id.y==p.ny-1u){out.y=min(out.y,0.0);}
 dst[i]=out;
 moistOut[i]=m;
}
@compute @workgroup_size(4,4,4)
fn pressureJacobi(@builtin(global_invocation_id) id:vec3<u32>) {
 if(id.x>=p.nx||id.y>=p.ny||id.z>=p.nz){return;}
 let x=i32(id.x);let y=i32(id.y);let z=i32(id.z);let i=index(x,y,z);
 let div=(at(x+1,y,z).x-at(x-1,y,z).x+at(x,y+1,z).y-at(x,y-1,z).y+at(x,y,z+1).z-at(x,y,z-1).z)*0.5*p.invDx;
 let sum=pressureIn[index(x-1,y,z)]+pressureIn[index(x+1,y,z)]+pressureIn[index(x,y-1,z)]+pressureIn[index(x,y+1,z)]+pressureIn[index(x,y,z-1)]+pressureIn[index(x,y,z+1)];
 pressureOut[i]=(sum-(div/max(p.dt,0.0001))*p.dx*p.dx)/6.0;
}
@compute @workgroup_size(4,4,4)
fn project(@builtin(global_invocation_id) id:vec3<u32>) {
 if(id.x>=p.nx||id.y>=p.ny||id.z>=p.nz){return;}
 let x=i32(id.x);let y=i32(id.y);let z=i32(id.z);let i=index(x,y,z);
 let gx=(scalar(x+1,y,z)-scalar(x-1,y,z))*0.5*p.invDx;
 let gy=(scalar(x,y+1,z)-scalar(x,y-1,z))*0.5*p.invDx;
 let gz=(scalar(x,y,z+1)-scalar(x,y,z-1))*0.5*p.invDx;
 var v=src[i];v.xyz-=vec3<f32>(gx,gy,gz)*p.dt;dst[i]=v;
}
@compute @workgroup_size(4,4,4)
fn microphysics(@builtin(global_invocation_id) id:vec3<u32>) {
 if(id.x>=p.nx||id.y>=p.ny||id.z>=p.nz){return;}
 let x=i32(id.x);let y=i32(id.y);let z=i32(id.z);
 let i=index(x,y,z);
 var m=moistIn[i];
 var state=src[i];
 let qsat=saturation(id.y,state.w);

 // Saturation adjustment: condensation releases latent heat; evaporation cools.
 let excess=m.x-qsat;
 if(excess>0.0){
   let cond=min(m.x,excess*clamp(p.condensation*p.dt,0.0,1.0));
   m.x-=cond;m.y+=cond;state.w+=2500.0*cond;
 }else{
   let evap=min(m.y,(-excess)*0.08*p.dt);
   m.y-=evap;m.x+=evap;state.w-=2500.0*evap;
 }

 // Warm-rain autoconversion and collection.
 let rain=max(0.0,m.y-0.001)*p.autoconv*p.dt;
 m.y-=rain;m.z+=rain;

 // Simple mixed-phase conversion. This is a bulk approximation, not a CM1
 // double-moment or spectral-bin microphysics scheme.
 let cold=clamp((-state.w-8.0)/12.0,0.0,1.0);
 let freeze=min(m.y,m.y*cold*0.025*p.dt);
 m.y-=freeze;m.w+=freeze;state.w+=333.0*freeze;
 let warm=clamp(state.w/4.0,0.0,1.0);
 let melt=min(m.w,m.w*warm*0.04*p.dt);
 m.w-=melt;m.z+=melt;state.w-=333.0*melt;

 // Sedimentation of rain and ice: downward transfer from the cell above.
 let fall=clamp(p.fallSpeed*p.dt/p.dx,0.0,0.8);
 let above=index(x,y+1,z);
 let rainAbove=select(0.0,moistIn[above].z,y+1<i32(p.ny));
 let iceAbove=select(0.0,moistIn[above].w,y+1<i32(p.ny));
 let rainOut=m.z*fall;
 let iceOut=m.w*fall;
 m.z=m.z-rainOut+rainAbove*fall;
 m.w=m.w-iceOut+iceAbove*fall;

 // Evaporation of falling rain in subsaturated air.
 let evap=min(m.z,max(0.0,qsat-m.x)*0.04*p.dt);
 m.z-=evap;m.x+=evap;state.w-=2500.0*evap;

 let sponge=smoothstep(0.78,1.0,max(abs(f32(id.x)/f32(p.nx-1u)*2.0-1.0),abs(f32(id.z)/f32(p.nz-1u)*2.0-1.0)));
 m*=1.0-0.02*sponge*p.dt;
 moistOut[i]=max(m,vec4<f32>(0.0));
 dst[i]=state;
}
