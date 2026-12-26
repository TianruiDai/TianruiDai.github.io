// Run with Node 22.18+ after npm run build. No Python service or remote assets.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
import init from "../../public/walk/mujoco.js";
import {loadPolicy} from "../../public/walk/policy.js";
import {simulate} from "../../public/walk/engine.js";

const require=createRequire(import.meta.url);
// Load the same typed layout and path search used in the exported Next page.
require.extensions[".ts"]=(mod,file)=>mod._compile(ts.transpileModule(readFileSync(file,"utf8"),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}
}).outputText,file);
const {scenes,plan,readReplay,readRoom}=require("../../app/physim/room/model.ts");
const {aiPlan}=require("../../app/physim/room/planner.ts");
const asset=name=>readFileSync(new URL("../../public/walk/"+name,import.meta.url));
const env={mj:await init(),policy:loadPolicy(asset("velstand.onnx")),xml:asset("robot.xml").toString()};

function run(scene,path){
  const r=readReplay(simulate(env,readRoom(scene),path));
  assert.equal(r.status,"arrived");
  const [x,y]=r.frames.at(-1).q;
  assert(Math.hypot(x-scene.goal[0],y-scene.goal[1])<.12);
  assert(r.frames.some(f=>Math.abs(f.q[10]-r.frames[0].q[10])>.01));
  return r.frames;
}
for(const {data} of scenes){
  const safe=run(data,aiPlan(data)),short=run(data,plan(data));
  if(data===scenes[0].data||data===scenes[2].data){
    assert(!safe.some(f=>f.contacts.length));
    assert(short.some(f=>f.contacts.length));
    const i=data.items.findIndex(item=>!item.fixed&&["ball","crate"].includes(item.kind));
    const a=short[0].items[i],b=short.at(-1).items[i];
    assert(Math.hypot(a[0]-b[0],a[1]-b[1])>.1);
  }
}
const scene=structuredClone(scenes[1].data);
scene.start[0]-=.2;
scene.goal[0]+=.25;
run(scene,aiPlan(scene));
scene.items[0].size[0]=3.8;
scene.items[0].position=[0,0];
assert.deepEqual(aiPlan(scene),[]);
console.log("DuckWalk: four rooms, two planners, custom endpoints and blocked path passed.");
