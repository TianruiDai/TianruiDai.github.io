// Node 22.18+ after npm run build. No credentials or live planner required.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
import init from "../../public/walk/mujoco.js";
import {loadPolicy} from "../../public/walk/policy.js";
import {simulate} from "../../public/walk/engine.js";

const require=createRequire(import.meta.url);
require.extensions[".ts"]=(mod,file)=>mod._compile(ts.transpileModule(readFileSync(file,"utf8"),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}
}).outputText,file);
const {itinerary}=require("../../app/physim/room/itinerary.ts");
const {scenes,rectangle,clear,distance}=require("../../app/physim/room/model.ts");
const [room,divider,push,empty]=scenes.map(scene=>scene.data);
const direct={mode:"direct",via:[]},avoid={mode:"avoid",via:[]};
const touch={mode:"direct",via:["f9"]};
const ball=room.items.find(item=>item.id==="f9");
const original=structuredClone(room);
assert.deepEqual(itinerary(room,direct),[room.start,room.goal]);
assert.deepEqual(itinerary(room,touch),[room.start,ball.position,room.goal]);
assert.deepEqual(itinerary(empty,{mode:"avoid",via:[[0,0]]}),[empty.start,[0,0],empty.goal]);
assert.deepEqual(itinerary(push,{mode:"direct",via:["f1"]})[1],push.items[0].position);
for(const [s,command] of [[room,avoid],[divider,direct],[divider,avoid]]){
  const path=itinerary(s,command);
  assert(path.length>2);
  assert.deepEqual(path[0],s.start);
  assert.deepEqual(path.at(-1),s.goal);
  const box=rectangle(s===room?ball:s.items[0],clear);
  for(let i=1;i<path.length;i++)assert(!box.hits(path[i-1],path[i]));
}

for(const c of [null,{},false,"direct",[],{via:[]},{mode:"avoid"},{mode:"none",via:[]},
  {...direct,goal:[1,0]},JSON.parse('{"mode":"direct","via":[],"__proto__":{}}'),Object.create(direct),
  ...["f9",null,[null],["f1"],["f999"],[ball.position,ball.position],[["0",1]],[[0,null]],[[Infinity,0]],
    [[1,NaN]],[[1,1,0]],[[0]],[[3,0]],[[2.36,0]],[room.start],[room.goal],[room.items[0].position],
    Array.from({length:7},(_,i)=>[i*.14,-1])].map(via=>({...direct,via})),
  {...avoid,via:["f9"]},{...avoid,via:[ball.position]}]){
  assert.throws(()=>itinerary(room,c));
}
for(const changes of [{fixed:true},{mass:.36},{size:[.41,.41,.41]}]){
  const modified={...room,items:[{...ball,...changes}]};
  assert.throws(()=>itinerary(modified,touch));
  assert(itinerary(modified,direct).length>2);
}
const blocked=structuredClone(divider);
blocked.items=[{...blocked.items[0],size:[3.8,.12,1.15],position:[0,0]}];
assert.throws(()=>itinerary(blocked,direct));
const hall={...empty,start:[-1,0],goal:[1,0]};
assert.throws(()=>itinerary(hall,{...direct,via:[[1.5,0]]})); // early arrival
assert.throws(()=>itinerary(hall,{...direct,via:[[2,1],[-2,1],[2,-1],[-2,-1],[2,0]]}));
assert.deepEqual(room,original);

const asset=name=>readFileSync(new URL("../../public/walk/"+name,import.meta.url));
const env={mj:await init(),policy:loadPolicy(asset("velstand.onnx")),xml:asset("robot.xml").toString()};
for(const command of [touch,avoid]){
  const replay=simulate(env,room,itinerary(room,command));
  const contacts=replay.frames.filter(f=>f.contacts.includes(ball.id));
  const moved=distance(replay.frames.at(-1).items[room.items.indexOf(ball)],ball.position);
  console.log(command.mode,replay.status,contacts.length,"contact frames, ball moved",moved.toFixed(3),"m");
  assert.equal(contacts.length>0,command===touch);
  assert.equal(moved>.1,command===touch);
}
