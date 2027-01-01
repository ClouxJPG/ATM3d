struct RenderParams {
  dims:vec4<f32>,
  camera:vec4<f32>,
  view:vec4<f32>,
};
@group(0) @binding(0) var<uniform> rp:RenderParams;
@group(0) @binding(1) var<storage,read> moisture:array<vec4<f32>>;

@vertex
fn vertexMain(@builtin(vertex_index) i:u32)->@builtin(position) vec4<f32>{
  var p=vec2<f32>(-1.0,-1.0);
  if(i==1u){p=vec2<f32>(3.0,-1.0);}
  if(i==2u){p=vec2<f32>(-1.0,3.0);}
  return vec4<f32>(p,0.0,1.0);
}
fn voxel(x:i32,y:i32,z:i32)->f32{
  let nx=i32(rp.dims.x);let ny=i32(rp.dims.y);let nz=i32(rp.dims.z);
  let xx=clamp(x,0,nx-1);let yy=clamp(y,0,ny-1);let zz=clamp(z,0,nz-1);
  let i=u32((zz*ny+yy)*nx+xx);
  let m=moisture[i];
  return max(0.0,m.y+m.z+m.w);
}
fn density(p:vec3<f32>)->f32{
  let g=(p/vec3<f32>(0.5,0.3333333,0.5)+vec3<f32>(1.0))*0.5*vec3<f32>(rp.dims.xyz)-vec3<f32>(0.5);
  let b=vec3<i32>(floor(g));let f=fract(g);
  let c000=voxel(b.x,b.y,b.z);let c100=voxel(b.x+1,b.y,b.z);
  let c010=voxel(b.x,b.y+1,b.z);let c110=voxel(b.x+1,b.y+1,b.z);
  let c001=voxel(b.x,b.y,b.z+1);let c101=voxel(b.x+1,b.y,b.z+1);
  let c011=voxel(b.x,b.y+1,b.z+1);let c111=voxel(b.x+1,b.y+1,b.z+1);
  let c00=mix(c000,c100,f.x);let c10=mix(c010,c110,f.x);
  let c01=mix(c001,c101,f.x);let c11=mix(c011,c111,f.x);
  let q=mix(mix(c00,c10,f.y),mix(c01,c11,f.y),f.z);
  return max(0.0,q*rp.dims.w);
}
@fragment
fn fragmentMain(@builtin(position) frag:vec4<f32>)->@location(0) vec4<f32>{
  let aspect=rp.view.x;
  let tanHalf=rp.view.y;
  let yaw=rp.camera.x;let pitch=rp.camera.y;let distance=rp.camera.z;
  let lookAt=vec3<f32>(0.0,0.0,0.0);
  let origin=lookAt+vec3<f32>(distance*cos(pitch)*sin(yaw),distance*sin(pitch),distance*cos(pitch)*cos(yaw));
  let forward=normalize(lookAt-origin);
  let right=normalize(cross(forward,vec3<f32>(0.0,1.0,0.0)));
  let up=normalize(cross(right,forward));
  let ndc=vec2<f32>((frag.x/rp.view.z)*2.0-1.0,1.0-(frag.y/rp.view.w)*2.0);
  let ray=normalize(forward+right*ndc.x*aspect*tanHalf+up*ndc.y*tanHalf);
  let inv=1.0/ray;
  let halfSize=vec3<f32>(0.5,0.3333333,0.5);
  let t0=(-halfSize-origin)*inv;
  let t1=(halfSize-origin)*inv;
  let lo=min(t0,t1);let hi=max(t0,t1);
  let near=max(max(lo.x,lo.y),lo.z);let far=min(min(hi.x,hi.y),hi.z);
  let sky=mix(vec3<f32>(0.018,0.035,0.060),vec3<f32>(0.10,0.18,0.27),clamp(ndc.y*0.5+0.5,0.0,1.0));
  if(far<=max(near,0.0)){return vec4<f32>(sky,1.0);}
  let start=max(near,0.0);let span=far-start;
  let ds=span/112.0;
  var t=start;var trans=1.0;var col=vec3<f32>(0.0);
  for(var s=0u;s<112u;s++){
    let pos=origin+ray*(t+0.5*ds);
    let q=density(pos);
    let d=clamp(q,0.0,2.0);
    if(d>0.008){
      let edge=clamp(d*0.72,0.0,0.22);
      let light=clamp(0.68+0.48*pos.y+0.10*dot(normalize(vec3<f32>(-0.4,0.8,-0.5)), -ray),0.28,1.25);
      let cloud=mix(vec3<f32>(0.30,0.39,0.48),vec3<f32>(0.91,0.95,1.0),light);
      let a=1.0-exp(-d*ds*8.0);
      col+=trans*a*cloud;
      trans*=1.0-a;
      if(trans<0.015){break;}
    }
    t+=ds;
  }
  return vec4<f32>(col+sky*trans,1.0);
}
