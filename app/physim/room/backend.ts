import {readRoom,readReplay,same,type Room,type Replay,type Point} from "./model";

type Update={type:"step";time:number}|{type:"done";replay:Replay}|{type:"failed"};

// A worker owns a single simulation. Terminating it cancels synchronous WASM
// immediately, even mid-step, and frees the whole heap on mobile devices.
export function compute(scene:Room,path:Point[],signal:AbortSignal,progress:(seconds:number)=>void):Promise<Replay>{
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const worker=new Worker("/walk/worker.js?v=loft",{type:"module",name:"DuckWalk"});
    function finish(err?:unknown,replay?:Replay){
      signal.removeEventListener("abort",cancel);
      worker.terminate();
      if(replay)resolve(replay);
      else reject(err??Error("Simulation failed"));
    }
    function cancel(){finish(signal.reason);}
    signal.addEventListener("abort",cancel,{once:true});
    worker.onerror=()=>finish(Error("Engine initialization failed"));
    worker.onmessageerror=()=>finish(Error("Invalid engine output"));
    worker.onmessage=({data}:MessageEvent<Update>)=>{
      if(data.type==="step"){progress(data.time);return;}
      try{
        if(data.type!=="done")throw Error("Solver failed");
        const replay=readReplay(data.replay);
        if(!same(replay.scene,scene)||JSON.stringify(replay.path)!==JSON.stringify(path))throw Error("Mismatched result");
        finish(null,replay);
      }catch(error){finish(error);}
    };
    try{worker.postMessage({scene:readRoom(scene),path});}catch(error){finish(error);}
  });
}
