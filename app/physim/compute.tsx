import { useEffect, useRef, useState } from "react";
import { parseScene } from "./scenes";
import type { Scene, Replay } from "./types";
import { Glyph } from "./icons";

type Engine="arena"|"nedo";
const info={arena:"Isaac Lab Arena",nedo:"NeDO"};
type Job="idle"|"checking"|"connected"|"submitted"|"queued"|"running"|"error"|"offline"|"failed";
const messages:Record<Job,[string,string]>={
  idle:["仅连接你自己启动的服务。令牌不会写入场景或浏览器存储。","Use your own service. Tokens are kept in memory only."],
  checking:["正在连接…","Connecting…"],
  connected:["已连接。点击计算后才会发送当前场景。","Connected. Only submitting a job sends the current scene."],
  submitted:["正在提交场景…","Submitting scene…"],queued:["任务已排队…","Queued…"],running:["求解中，请保留此窗口。完成后将自动打开回放。","Keep this panel open. The replay will load when ready."],
  error:["连接失败。请检查服务地址、令牌和浏览器的本地网络权限。","Check the service URL, token and local network permission."],
  offline:["服务已连接，未配置求解器。","Connected. No solvers configured."],
  failed:["任务或回放读取失败，请检查服务终端和求解器环境。","Could not finish the job or read the replay. Check the service terminal and solver environment."],
};

function endpoint(raw:string){
  const url=new URL(raw.trim());
  if(url.username||url.password||url.search||url.hash||
    !(url.protocol==="https:"||url.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(url.hostname)))
    throw Error("Invalid service URL");
  return url.href.replace(/\/$/,"")+"/v1";
}

export default function Compute({zh,scene,finish}:{zh:boolean;scene:Scene;finish:(r:Replay,engine:string)=>void}){
  const [origin,setOrigin]=useState("http://127.0.0.1:8765");
  const [token,setToken]=useState("");
  const [list,setList]=useState<Engine[]>([]);
  const [engine,setEngine]=useState<Engine>("arena");
  const [seconds,setSeconds]=useState(4);
  const [job,setJob]=useState<Job>("idle");
  const running=useRef<AbortController|null>(null);
  useEffect(()=>()=>running.current?.abort(),[]);
  const busy=["checking","submitted","queued","running"].includes(job);
  const soft=scene.bodies.some(b=>b.kind==="soft");
  const dynamic=scene.bodies.some(b=>b.kind==="rigid"&&!b.fixed);
  const allow=(e:Engine)=>e==="arena"||soft&&(!dynamic||list.includes("arena"));
  const enabled=list.filter(allow);
  const ready=scene.bodies.length&&enabled.includes(engine)&&job==="connected";
  async function execute(submit:boolean){
    running.current?.abort();
    const ctl=running.current=new AbortController();
    const signal=ctl.signal;
    setJob(submit?"submitted":"checking");
    async function call(path:string,body?:string){
      const timeout=setTimeout(()=>ctl.abort("timeout"),60000);
      try {
        const res=await fetch(endpoint(origin)+path,{
          credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal,
          headers:{Authorization:"Bearer "+token.trim(),...(body?{"Content-Type":"application/json"}:{})},
          method:body?"POST":"GET",body
        });
        const max=path.endsWith("/result")?25*1024*1024:10240;
        if(!res.ok||!res.body||Number(res.headers.get("content-length"))>max)throw Error("Response");
        const reader=res.body.getReader(), decoder=new TextDecoder();
        let total=0, text="";
        for(;;){
          const {value,done}=await reader.read();
          if(done)break;
          total+=value.byteLength;
          if(total>max){await reader.cancel();throw Error("Size");}
          text+=decoder.decode(value,{stream:true});
        }
        return text+decoder.decode();
      }finally{clearTimeout(timeout);}
    }
    try{
      if(!submit){
        const {engines}=JSON.parse(await call("/health"));
        if(!Array.isArray(engines))throw Error();
        const items=(["arena","nedo"] as const).filter(e=>engines.includes(e));
        setList(items);setEngine(items[0]??"arena");setJob(items.length?"connected":"offline");return;
      }
      const {id}=JSON.parse(await call("/jobs",JSON.stringify({engine,seconds,scene})));
      if(typeof id!=="string"||!/^[a-f0-9]{32}$/.test(id))throw Error();
      for(let i=0;i<1800 && !signal.aborted;i++){
        const {status}=JSON.parse(await call("/jobs/"+id));
        if(status==="done"){
          const replay=parseScene(await call("/jobs/"+id+"/result"));
          if(replay.schema!=="physim/replay/1")throw Error();
          if(!signal.aborted)finish(replay,info[engine]);
          return;
        }
        if(!["running","queued"].includes(status))throw Error();
        setJob(status);await new Promise(resolve=>setTimeout(resolve,1500));
      }
      if(!signal.aborted)setJob("failed");
    }catch{
      if(!signal.aborted||signal.reason==="timeout"){setList([]);setJob(submit?"failed":"error");}
    }
  }
  if(!window.isSecureContext)return <p className="ps-private">
    {zh?"此 HTTP 页面仅支持本地预览和文件回放。要连接求解服务，请从 HTTPS 主页打开。":"Use the HTTPS website for service connections. Local previews and file replays work here."}
    <a href="https://tianruidai.github.io/physim/" target="_blank" rel="noopener noreferrer">PhySim · HTTPS <Glyph n="arrow"/></a>
  </p>;
  return <div className="ps-connect">
    <label>{zh?"服务地址":"Service URL"}<input type="url" dir="ltr" spellCheck={false} value={origin} disabled={busy} onChange={e=>{setOrigin(e.target.value);setJob("idle");setList([]);}}/></label>
    <label>{zh?"访问令牌":"Access token"}<input type="password" autoComplete="off" value={token} disabled={busy}
      placeholder={zh?"从服务启动终端复制":"From the service terminal"} onChange={e=>{setToken(e.target.value);setJob("idle");setList([]);}}/></label>
    {list.length>0?<div className="ps-engine">
      <select aria-label={zh?"求解器":"Solver"} disabled={busy} value={engine} onChange={e=>setEngine(e.target.value as Engine)}>
        {list.map(e=><option key={e} value={e} disabled={!allow(e)}>{info[e]}</option>)}</select>
      <select aria-label={zh?"模拟时长":"Duration"} disabled={busy} value={seconds} onChange={e=>setSeconds(+e.target.value)}>
        {[1,2,4,6,8].map(t=><option key={t} value={t}>{t} s</option>)}</select>
      <button className="ps-export" disabled={!ready} onClick={()=>void execute(true)}>{zh?"提交计算":"Run job"}</button>
    </div>:<button className="ps-export" disabled={!token.trim()||busy||!origin} onClick={()=>void execute(false)}>{zh?"连接服务":"Connect"}</button>}
    <p role="status">{list.length&&!enabled.length?(zh?"NeDO 需要柔性体。有运动刚体时，需同时配置 Arena。":"NeDO requires a soft body and Arena for moving rigid objects."):messages[job][zh?0:1]}</p>
  </div>;
}
