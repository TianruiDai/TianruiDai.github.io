import {itinerary} from "./itinerary";
import {isLight,readRoom,type Room,type Point} from "./model";

export type RemoteRoute={path:Point[];mode:"avoid"|"direct"};
export type Config={url:string;model:string;task:string};
type Problem="url"|"config"|"auth"|"quota"|"network"|"model"|"response"|"path";
export class PlanningError extends Error{
  constructor(public code:Problem){super(code);}
}

// Only a manually chosen HTTPS destination can receive the one-request key.
// Neither the room importer nor the model response can supply an endpoint.
export function endpoint(value:string){
  const raw=value.trim();
  if(!/^https:\/\/[a-z0-9.[\]:-]+(?:\/[a-z0-9._~/-]*)?$/i.test(raw))return;
  try{
    const url=new URL(raw);
    if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash)return;
    const path=url.pathname.replace(/\/+$/,"");
    url.pathname=path.endsWith("/chat/completions")?path:path+"/chat/completions";
    return url;
  }catch{return;}
}

const guide=`Plan for a small walking robot in a furnished home. Return ONE JSON object only.
{"mode":"avoid","via":[]} or {"mode":"direct","via":["f9",[0.4,-0.7]]}.
A and B are supplied locally. Do NOT include A or B in via. The local pathfinder automatically goes around walls and heavy furniture between waypoints, through open doors. Closed doors block travel. Stairs ascend along local +X rotated by yaw. To visit a landing target its center, not a stair edge. Coordinates are metres [x,y] from the floor centre, +x right, +y up in plan view. Yaw in radians. Keep 0.19 m beyond the footprint of every solid and inside the boundary. Keep each waypoint at least 0.12 m from every other stop.
Use avoid to go around every item. Use direct to allow touching movable balls or crates marked touchable. To hit a specific object include its exact lowercase ID in via in direct mode. Do not invent IDs. For location requests use intermediate [x,y] points in free space. Use at most 6 stops. Use [] for travel without required stops. No code, tools, explanations or other keys.`;

async function jsonReply(response:Response){
  const reader=response.body?.getReader();
  if(!reader)throw new PlanningError("response");
  const decoder=new TextDecoder();
  let content="",size=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.length;
      if(size>262144){void reader.cancel().catch(()=>{});throw new PlanningError("response");}
      content+=decoder.decode(value,{stream:true});
    }
    const msg=JSON.parse(content+decoder.decode())?.choices?.[0]?.message?.content;
    if(typeof msg!=="string"||msg.length>4096)throw Error();
    const text=msg.trim();
    const fenced=text.startsWith("```")&&text.endsWith("```");
    return JSON.parse(fenced?text.slice(3,-3).replace(/^json/i,"").trim():text);
  }catch{throw new PlanningError("response");}
  finally{reader.releaseLock();}
}

export async function requestRoute(s:Room,c:Config,token:string,signal:AbortSignal):Promise<RemoteRoute>{
  const url=endpoint(c.url),key=token.trim(),model=c.model.trim(),task=c.task.trim();
  if(!url)throw new PlanningError("url");
  if(!/^[!-~]{1,2048}$/.test(key)||!model||model.length>160||!task||task.length>500)throw new PlanningError("config");
  const room=readRoom(s);
  const data={task,room:room.room,A:room.start,B:room.goal,items:room.items.map(b=>({
    id:b.id,kind:b.kind,position:b.position,size:b.size,yaw:b.yaw,touchable:isLight(b),closed:b.closed,steps:b.steps,landing:b.landing
  }))};
  const body=JSON.stringify({model,stream:false,messages:[
    {role:"system",content:guide},{role:"user",content:JSON.stringify(data)}
  ]});
  if(key.length>6&&(body.includes(key)||url.href.includes(key)))throw new PlanningError("config");
  signal.throwIfAborted();
  let res:Response;
  try{
    res=await fetch(url,{method:"POST",mode:"cors",cache:"no-store",referrerPolicy:"no-referrer",
      redirect:"error",credentials:"omit",signal,headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},body});
  }catch{throw new PlanningError("network");}
  if(!res.ok){
    void res.body?.cancel().catch(()=>{});
    if([401,403].includes(res.status))throw new PlanningError("auth");
    if([402,429].includes(res.status))throw new PlanningError("quota");
    throw new PlanningError("model");
  }
  const cmd=await jsonReply(res);
  signal.throwIfAborted();
  try{return {path:itinerary(room,cmd),mode:cmd.mode};}
  catch{throw new PlanningError("path");}
}
