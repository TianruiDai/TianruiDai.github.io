import {readReplay, same, type Room} from "./model";

export type Service={url:string;token:string};
export function localService(value:string,key:string):Service {
  let url:URL;
  try {url=new URL(value);}catch{throw Error("url");}
  if(!["127.0.0.1","localhost"].includes(url.hostname)||url.protocol!=="http:"||
    url.username||url.password||url.search||url.hash||url.pathname!=="/")throw Error("url");
  const token=key.trim();
  if(!/^[!-~]{24,256}$/.test(token))throw Error("key");
  return {url:url.origin,token};
}

async function request(c:Service,path:string,signal:AbortSignal,scene?:Room){
  const response=await fetch(c.url+"/v1/"+path,{
    method:scene?"POST":"GET",signal,credentials:"omit",redirect:"error",
    referrerPolicy:"no-referrer",cache:"no-store",
    headers:{Authorization:"Bearer "+c.token,...scene?{"Content-Type":"application/json"}:{}},
    body:scene?JSON.stringify({engine:"duck",scene}):undefined,
  });
  if(!response.ok)throw Error(response.status===401?"key":response.status===429?"queue":"service");
  if(Number(response.headers.get("Content-Length"))>25000000)throw Error("invalid");
  return response.json();
}
export async function testService(c:Service,signal:AbortSignal){
  const health=await request(c,"health",signal);
  if(!health.engines?.includes("duck"))throw Error("engine");
}
export async function compute(c:Service,scene:Room,signal:AbortSignal){
  const {id}=await request(c,"jobs",signal,scene);
  if(!/^[a-f0-9]{32}$/.test(id))throw Error("invalid");
  const path="jobs/"+id;
  for(;;){
    await new Promise(resolve=>setTimeout(resolve,400));
    signal.throwIfAborted();
    const {status}=await request(c,path,signal);
    if(status==="done")break;
    if(status!=="queued"&&status!=="running")throw Error("job");
  }
  const data=readReplay(await request(c,path+"/result",signal));
  if(!same(scene,data.scene))throw Error("invalid");
  return data;
}
export async function loadDemo(index:number,scene:Room,signal:AbortSignal){
  const response=await fetch("/duck/"+index+".txt",{signal});
  if(!response.ok)throw Error("demo");
  const bytes=Uint8Array.from(atob(await response.text()),c=>c.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  const data=readReplay(await new Response(stream).json());
  if(!same(scene,data.scene))throw Error("invalid");
  return data;
}
