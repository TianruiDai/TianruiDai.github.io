import init from "./mujoco.js";
import {loadPolicy} from "./policy.js";
import {simulate} from "./engine.js?v=home";

async function asset(file){
  const res=await fetch(new URL(file,import.meta.url),{credentials:"omit"});
  if(!res.ok)throw Error(file+" failed: "+res.status);
  return new Uint8Array(await res.arrayBuffer());
}
async function start(){
  const [mj,xml,network]=await Promise.all([init(),asset("robot.xml"),asset("velstand.onnx")]);
  return {mj,xml:new TextDecoder().decode(xml),policy:loadPolicy(network)};
}
let runtime;
self.onmessage=async({data:{scene,path}})=>{
  try{
    runtime??=start();
    const env=await runtime;
    self.postMessage({type:"step",time:0});
    const replay=simulate(env,scene,path,time=>self.postMessage({type:"step",time}));
    self.postMessage({type:"done",replay});
  }catch(error){
    console.error("DuckWalk simulation failed",String(error));
    self.postMessage({type:"failed"});
  }
};
