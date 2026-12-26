// Node 22.18+. Mock every request, including failure and cancellation.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";

const require=createRequire(import.meta.url);
require.extensions[".ts"]=(mod,file)=>mod._compile(ts.transpileModule(readFileSync(file,"utf8"),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}
}).outputText,file);

let reply;
const calls=[];
globalThis.fetch=async (url,options)=>{
  calls.push({url:String(url),options});
  return reply(options.signal);
};
const {requestRoute,endpoint,PlanningError}=require("../../app/physim/room/external.ts");
const {scenes}=require("../../app/physim/room/model.ts");
const room=structuredClone(scenes[0].data);
const token="DUMMY-UNIT-TEST-ONLY";
const config={url:"https://api.deepseek.com",model:"deepseek-flash",task:"先碰小球，再到 B"};
const call=(changes={},key=token,signal=new AbortController().signal)=>
  requestRoute(room,{...config,...changes},key,signal);
const reject=(code,...args)=>assert.rejects(call(...args),
  error=>error instanceof PlanningError&&error.code===code&&!String(error).includes(token));
const answer=content=>new Response(JSON.stringify({choices:[{message:{content}}]}));
const avoid='{"mode":"avoid","via":[]}';
const direct='{"mode":"direct","via":["f9"]}';

// Invalid config and destination changes must not send any data.
for(const url of ["","http://example.com","//example.com","https://user:pass@example.com",
  "https://example.com/?tag=1","https://example.com/#tag","https://example.com/@other",
  "https://example.com\\other","https://example.com\n.example","https://example.com:65536"]){
  assert.equal(endpoint(url),undefined);
  await reject("url",{url});
}
for(const key of ["","   ","a b","test\r\nline","x".repeat(2049)])await reject("config",{},key);
for(const cfg of [{model:" "},{model:"x".repeat(161)},{task:""},{task:"x".repeat(501)},
  {task:token},{model:token},{url:"https://example.com/"+token}])await reject("config",cfg);
assert.equal(calls.length,0);

// Only geometry, contact eligibility, endpoints and the task leave the page.
room.secret=token;
room.items[0].privateNote=token;
reply=()=>answer(direct);
const control=new AbortController();
const result=await call({},token,control.signal);
assert.deepEqual(result,{mode:"direct",path:[room.start,room.items.find(i=>i.id==="f9").position,room.goal]});
assert.equal(calls.length,1);
const {url,options}=calls[0];
assert.equal(url,"https://api.deepseek.com/chat/completions");
for(const [name,value] of Object.entries({method:"POST",mode:"cors",credentials:"omit",
  cache:"no-store",redirect:"error",referrerPolicy:"no-referrer"}))assert.equal(options[name],value);
assert.equal(options.signal,control.signal);
const headers=new Headers(options.headers);
assert.equal(headers.get("authorization"),"Bearer "+token);
assert.equal(headers.get("content-type"),"application/json");
assert(!options.body.includes(token));
const payload=JSON.parse(options.body);
assert.equal(payload.model,config.model);
assert.equal(payload.stream,false);
assert.deepEqual(payload.messages.map(m=>m.role),["system","user"]);
const sent=JSON.parse(payload.messages[1].content);
assert.deepEqual(Object.keys(sent).sort(),["A","B","items","room","task"]);
assert.deepEqual([sent.A,sent.B,sent.room,sent.task],[room.start,room.goal,room.room,config.task]);
assert.deepEqual(sent.items.filter(i=>i.touchable).map(i=>i.id),["f9"]);
for(const item of sent.items)assert.deepEqual(Object.keys(item).sort(),["id","kind","position","size","touchable","yaw"]);

reply=()=>answer("```json\n"+avoid+"\n```");
assert((await call({url:"https://openrouter.ai/api/v1/",model:"openrouter/auto"})).path.length>2);
assert.equal(calls.at(-1).url,"https://openrouter.ai/api/v1/chat/completions");
assert.equal(JSON.parse(calls.at(-1).options.body).model,"openrouter/auto");
const custom="https://planner.example:8443/v1/chat/completions";
await call({url:custom+"/"});
assert.equal(calls.at(-1).url,custom);

// No retries, fallback endpoints, raw provider errors or model-supplied actions.
for(const [status,code] of [[401,"auth"],[403,"auth"],[402,"quota"],[429,"quota"],[400,"model"],[500,"model"]]){
  reply=()=>new Response(token,{status});
  const n=calls.length;
  await reject(code);
  assert.equal(calls.length,n+1);
}
reply=()=>{throw Error(token);};
await reject("network");
for(const response of [new Response(null),new Response("invalid"),answer(null),answer("not JSON"),
  answer(avoid+" ".repeat(4096)),answer(" ".repeat(262144)+avoid)]){
  reply=()=>response;
  await reject("response");
}
for(const proposal of [{mode:"direct",via:["f1"]},{mode:"avoid",via:["f9"]},
  {mode:"direct",via:[[20,20]]},{mode:"direct",via:[],url:"https://other.example"}]){
  reply=()=>answer(JSON.stringify(proposal));
  const n=calls.length;
  await reject("path");
  assert.equal(calls.length,n+1);
}
// Even a late successful response cannot apply once the dialog has closed.
reply=()=>{control.abort();return answer(direct);};
await assert.rejects(call({},token,control.signal));
console.log("DuckWalk external planner passed: mock destinations, privacy, responses and cancellation.");
