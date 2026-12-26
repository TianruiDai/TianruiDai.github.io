// The policy supplies motor commands. The floating base and all movable
// objects are integrated by MuJoCo, including when the walker falls.
import {surface,world} from "./world.js?v=loft";

const STEP=.005, SUBSTEPS=8, CONTROL=4, DT=SUBSTEPS*STEP;
const MAX_STEPS=5999, SETTLE_STEPS=Math.round(1.2/DT);
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const heading=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));

function target(pos,R,root,path,index,speed){
  while(index<path.length-1&&dist(pos,path[index])<.078)index++;
  const a=path[index-1],b=path[index],dx=b[0]-a[0],dy=b[1]-a[1];
  const u=clamp(((pos[0]-a[0])*dx+(pos[1]-a[1])*dy)/Math.max(1e-10,dx*dx+dy*dy),0,1);
  const t=Math.min(1,u+.19/Math.max(1e-5,dist(a,b)));
  const yaw=heading(pos,[a[0]+t*dx,a[1]+t*dy])-Math.atan2(R[root*9+3],R[root*9]);
  const error=Math.atan2(Math.sin(yaw),Math.cos(yaw));
  speed=Math.min(speed,.12+Math.max(0,dist(pos,b)-.1));
  return [Math.abs(error)>.6?0:Math.max(.25,2.46*speed-.07),clamp(6*error+.1,-1.84,1.84),index];
}

function id(mj,model,type,name){
  const value=mj.mj_name2id(model,mj.mjtObj["mjOBJ_"+type].value,name);
  if(value<0)throw Error("Missing "+type+" "+name);
  return value;
}

function walk(mj,m,d,policy,scene,path,onProgress){
  const {jointNames,home}=policy;
  const root=id(mj,m,"BODY","trunk_base");
  const gyro=m.sensor_adr[id(mj,m,"SENSOR","imu_ang_vel")];
  const joints=jointNames.map(name=>id(mj,m,"JOINT",name));
  const qid=joints.map(j=>m.jnt_qposadr[j]),vid=joints.map(j=>m.jnt_dofadr[j]);
  const motors=jointNames.map(name=>id(mj,m,"ACTUATOR",name));
  const items=scene.items.map((_,i)=>id(mj,m,"BODY","furniture"+i));
  // A negative code distinguishes the robot from floor and wall contacts.
  const owner=Int32Array.from(m.geom_bodyid,b=>m.body_rootid[b]===root?-2:items.indexOf(b));
  const angle=heading(path[0],path[1]);
  const stairs=scene.items.filter(o=>o.kind==="stairs");
  const goalZ=surface(stairs,scene.goal);
  d.qpos.set([...path[0],surface(stairs,path[0])+.12,Math.cos(angle/2),0,0,Math.sin(angle/2)]);
  for(let j=0;j<14;j++)d.qpos[qid[j]]=d.ctrl[motors[j]]=home[j];
  mj.mj_forward(m,d);
  const obs=new Float32Array(61),lag=Float64Array.from(home);
  const touched=new Set(),frames=[];
  // Share fixed transforms across frames so larger homes do not allocate
  // an identical seven-number array for each wall at every recorded step.
  const fixed=scene.items.map(o=>o.fixed);
  function record(){
    const pos=d.xpos,rot=d.xquat;
    const poses=items.map((i,k)=>fixed[k]&&frames.length?frames[0].items[k]:
      [pos[3*i],pos[3*i+1],pos[3*i+2],rot[4*i+1],rot[4*i+2],rot[4*i+3],rot[4*i]]);
    frames.push({q:Array.from(d.qpos.subarray(0,22)),items:poses,contacts:Array.from(touched)});
    touched.clear();
  }
  function control(vx,wz){
    const {sensordata,xmat,qpos,qvel,ctrl}=d;
    for(let i=0;i<3;i++){
      obs[i]=sensordata[gyro+i];
      obs[i+3]=-xmat[root*9+6+i];
    }
    for(let i=0;i<14;i++){
      obs[6+i]=qpos[qid[i]]-home[i];obs[20+i]=qvel[vid[i]];
    }
    obs[48]=vx;obs[50]=wz;
    const action=policy.run(obs);
    for(let j=0;j<14;j++){
      ctrl[motors[j]]=lag[j]; // 20 ms action delay
      lag[j]=home[j]+action[j];obs[j+34]=action[j];
    }
  }
  function contacts(){
    const n=d.ncon;
    if(!n||items.length===0)return;
    const list=d.contact;
    try{
      for(let j=0;j<n;j++){
        const c=list.get(j);
        const a=owner[c.geom1],b=owner[c.geom2];
        c.delete();
        if(a===-2&&b>=0)touched.add(scene.items[b].id);
        if(b===-2&&a>=0)touched.add(scene.items[a].id);
      }
    }finally{list.delete();}
  }
  record();
  const length=path.slice(1).reduce((sum,b,i)=>sum+dist(path[i],b),0);
  const nominal=Math.max(1,length/scene.speed/DT);
  let limit=Math.min(MAX_STEPS,Math.ceil(nominal*1.9+(8+path.length*1.5)/DT)),fallFrame;
  let index=1,stopped=0,status="timeout",last=performance.now();
  for(let f=0;f<limit;f++){
    for(let k=0;k<SUBSTEPS;k++){
      if(fallFrame===undefined&&k%CONTROL===0){
        const [vx,wz,next]=target(d.qpos,d.xmat,root,path,index,scene.speed);
        index=next;
        if(stopped||f<5)control(0,0);else control(vx,wz);
      }
      mj.mj_step(m,d);
      contacts();
    }
    if(Math.abs(d.time-(f+1)*DT)>1e-5||!d.qpos.every(Number.isFinite))throw Error("Unstable integration");
    mj.mj_fwdPosition(m,d);
    record();
    const pos=d.qpos;
    // Keep integrating contacts after a fall with the last servo targets.
    // A subsequent slide across the goal must not change the outcome.
    if(fallFrame!==undefined)continue;
    // Use the lower tread when the feet straddle a riser.
    if(pos[2]<surface(stairs,pos,.07)+.06||d.xmat[root*9+8]<.4){
      status="fallen";
      fallFrame=frames.length-1;
      limit=Math.min(MAX_STEPS,fallFrame+SETTLE_STEPS);
      continue;
    }
    const remaining=Math.hypot(dist(pos,scene.goal),surface(stairs,pos)-goalZ);
    if(remaining<.085||stopped){
      if(++stopped>=12){
        if(remaining<.12){status="arrived";break;}
        stopped=0;
      }
    }
    if(f>=124&&dist(frames[f-123].q,pos)<.043){status="blocked";break;}
    if(performance.now()-last>85){
      last=performance.now();
      onProgress((f+1)*DT);
    }
  }
  return {schema:"physim/duck/replay/1",scene,path,status,dt:DT,frames,fallFrame};
}

export function simulate({mj,xml,policy},scene,path,onProgress=()=>{}){
  if(path.length<2||path.length>130||dist(path[0],scene.start)>1e-5||dist(path.at(-1),scene.goal)>1e-5)
    throw Error("Invalid path");
  const model=mj.MjModel.from_xml_string(world(xml,scene));
  try{
    const data=new mj.MjData(model);
    try{return walk(mj,model,data,policy,scene,path,onProgress);}
    finally{data.delete();}
  }finally{model.delete();}
}
