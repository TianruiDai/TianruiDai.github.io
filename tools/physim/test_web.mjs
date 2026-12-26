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
const {stairCourse}=require("../../app/physim/room/partitions.ts");
const {aiPlan}=require("../../app/physim/room/planner.ts");
const asset=name=>readFileSync(new URL("../../public/walk/"+name,import.meta.url));
const env={mj:await init(),policy:loadPolicy(asset("velstand.onnx")),xml:asset("robot.xml").toString()};

function run(scene,path){
  const r=readReplay(simulate(env,readRoom(scene),path));
  assert.equal(r.status,"arrived");
  assert.equal(r.fallFrame,undefined);
  const [x,y]=r.frames.at(-1).q;
  assert(Math.hypot(x-scene.goal[0],y-scene.goal[1])<.12);
  assert(r.frames.some(f=>Math.abs(f.q[10]-r.frames[0].q[10])>.01));
  return r.frames;
}
for(const {data} of [...scenes.slice(0,4),scenes[5]]){
  const safe=run(data,aiPlan(data)),short=run(data,plan(data));
  if(data===scenes[0].data||data===scenes[2].data||data===scenes[5].data){
    assert(!safe.some(f=>f.contacts.length));
    const i=data.items.findIndex(item=>!item.fixed&&["ball","crate"].includes(item.kind));
    assert(short.some(f=>f.contacts.includes(data.items[i].id)));
    const a=short[0].items[i],b=short.at(-1).items[i];
    assert(Math.hypot(a[0]-b[0],a[1]-b[1])>.1);
  }
}

// The same start, goal and walking policy can yield three different outcomes.
const challenge=scenes[4].data;
const ball=challenge.items.findIndex(b=>b.kind==="ball"&&!b.fixed);
assert(ball>=0);
assert.equal(challenge.items[ball].mass,.3);
const hit=f=>f.contacts.includes(challenge.items[ball].id);
function moved(frames){
  const pos=frames.at(-1).items[ball],start=frames[0].items[ball];
  return Math.hypot(pos[0]-start[0],pos[1]-start[1])>.1;
}
const detour=run(challenge,aiPlan(challenge));
assert(!detour.some(hit)&&!moved(detour));
const direct=plan(challenge);
assert.equal(direct.length,2);
const fall=readReplay(simulate(env,readRoom(challenge),direct));
assert.equal(fall.status,"fallen");
const {frames,fallFrame,dt}=fall;
assert(Number.isInteger(fallFrame));
const contact=frames.findIndex(hit);
assert(contact>0&&contact<fallFrame);
assert(frames.length<=6000&&(frames.length-1-fallFrame)*dt>=1);
const last=frames.at(-1);
assert(last.q[2]<.09);
assert(Math.hypot(...last.q.slice(0,3).map((x,i)=>x-frames[fallFrame].q[i]))>.01);
assert(moved(frames));
const light=structuredClone(challenge);
light.items[ball].mass=.035;
const kicked=run(light,direct);
assert(kicked.some(hit)&&moved(kicked));

const scene=structuredClone(scenes[1].data);
scene.start[0]-=.2;
scene.goal[0]+=.25;
run(scene,aiPlan(scene));
scene.items[0].size[0]=3.8;
scene.items[0].position=[0,0];
assert.deepEqual(aiPlan(scene),[]);
const villa=scenes[7].data;
assert(run(villa,aiPlan(villa)).every(frame=>!frame.contacts.length));
for(const {data} of scenes.slice(6,8)){
  const stair=data.items.find(b=>b.kind==="stairs");
  assert(stair);
  for(const descending of [false,true]){
    const course=stairCourse(data,stair,descending);
    assert(course);
    const frames=run(course,aiPlan(course));
    assert(frames.some(f=>f.contacts.includes(stair.id)));
    const rise=frames.at(-1).q[2]-frames[0].q[2];
    assert(Math.abs(rise-(descending?-1:1)*stair.size[2])<.015);
  }
}
console.log("DuckWalk: eight scenes, two planners, ball contact, fall, stairs, custom endpoints and blocked path passed.");
