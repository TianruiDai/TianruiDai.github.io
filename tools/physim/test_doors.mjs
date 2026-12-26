// Exercise the same door geometry, pathfinding and MuJoCo replay as the page.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
import init from "../../public/walk/mujoco.js";
import {simulate} from "../../public/walk/engine.js";
import {loadPolicy} from "../../public/walk/policy.js";

const require=createRequire(import.meta.url);
require.extensions[".ts"]=(mod,file)=>mod._compile(ts.transpileModule(readFileSync(file,"utf8"),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}
}).outputText,file);
const {readRoom,readReplay,defaults,template,rectangle,cap,plan}=require("../../app/physim/room/model.ts");
const {aiPlan}=require("../../app/physim/room/planner.ts");
const {placeDoor,bridgeGap,fitDoor,sealDoor}=require("../../app/physim/room/doors.ts");
const close=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const wall=(n,pos,w,yaw=0)=>({...template("wall"),id:"f"+n,position:pos,size:[w,.13,.76],yaw});
const room=items=>readRoom({...defaults,room:[8,8],items,start:[0,-1.5],goal:[0,1.5]});
function checked(s){
  assert(s);
  return readRoom(JSON.parse(JSON.stringify(s)));
}
const at=(s,p)=>s.items.find(b=>rectangle(b).hits(p,p));
const base=room([wall(1,[0,0],8)]);
const original=structuredClone(base);
const open=checked(placeDoor(base,[.65,.16],1));
const door=open.items.at(-1);
assert.equal(door.kind,"door");
assert.equal(door.closed,false);
assert.deepEqual(door.size,[1,.13,.76]);
close(door.position[0],.65);
close(door.position[1],0);
assert.equal(open.items.length,3);
const sealed=checked(sealDoor(open,door.id));
assert.deepEqual(sealed,base);
assert.deepEqual(base,original);

// Repeated drags must not create tiny stubs, lose the panel state, or leave
// an opening behind at the old position.
for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2,.31,1.7,-.72]){
  const p=(a,b=0)=>[Math.cos(yaw)*a-Math.sin(yaw)*b,Math.sin(yaw)*a+Math.cos(yaw)*b];
  const slab=room([wall(1,[0,0],6,yaw)]);
  let draft=checked(placeDoor(slab,p(.22),.8));
  const d=draft.items.at(-1);
  d.closed=true;
  for(const width of [.55,.75,1.2,1.65,2.4]){
    for(const x of [-3,-2.57,-1,.3,0,1,2.99,3]){
      draft=checked(placeDoor(draft,p(x,.17),width,d.id));
      const now=draft.items.at(-1);
      assert(now.closed&&now.id===d.id&&now.kind==="door");
      close(now.size[0],width);
      close(now.yaw,yaw);
      assert(draft.items.length<=3&&draft.items.every(o=>o.size[0]>=.05));
      close(draft.items.reduce((n,o)=>n+o.size[0],0),6);
      const filled=checked(sealDoor(draft,d.id));
      assert.equal(filled.items.length,1);
      close(filled.items[0].size[0],6);
    }
  }
  draft=checked(placeDoor(draft,p(.3),1,d.id));
  draft=checked(fitDoor(draft,d.id,1.25));
  close(draft.items.at(-1).position[0],p(.3)[0]);
  close(draft.items.at(-1).position[1],p(.3)[1]);
}

// Cross-wall moves rotate the panel. Other doors and nearby gaps survive.
const across=room([wall(1,[0,0],6),wall(2,[3.5,0],6,Math.PI/2)]);
const one=checked(placeDoor(across,[-1.5,0],.8));
const a=one.items.at(-1);
const two=checked(placeDoor(one,[1.5,0],1.2));
const b=two.items.at(-1);
assert.equal(placeDoor(two,b.position,.9,a.id),null);
const moved=checked(placeDoor(two,[3.53,.8],.75,a.id));
assert.equal(at(moved,a.position).kind,"wall");
assert.deepEqual(at(moved,b.position),b);
assert.equal(at(moved,[3.5,.8]).id,a.id);
close(at(moved,[3.5,.8]).yaw,Math.PI/2);

// Convert exactly one legacy gap, including opposite orientations.
const gaps=room([wall(2,[0,0],1),wall(3,[-2,0],1,Math.PI),wall(4,[2,0],1)]);
const bridged=checked(bridgeGap(gaps,[-1,0],.75));
assert.equal(at(bridged,[-1,0]).kind,"door");
assert(!at(bridged,[1,0]));
assert.deepEqual(checked(placeDoor(gaps,[-1,0],.75)),bridged);
const filled=checked(sealDoor(bridged,bridged.items.at(-1).id));
assert(!at(filled,[1,0]));
assert.equal(at(filled,[-1,0]).kind,"wall");
const blocked=room([...gaps.items,{...template("crate"),id:"f8",position:[-1,0]}]);
assert.equal(placeDoor(blocked,[-1,0],.75),null);
assert.equal(bridgeGap(blocked,[-1,0],.75),null);
const broken=room([wall(1,[-.25,0],.5),wall(2,[.25,0],.5,Math.PI)]);
assert.equal(checked(placeDoor(broken,[0,0],.9)).items.length,2);
assert.equal(placeDoor(broken,[0,0],1.2),null);
assert.equal(checked(placeDoor(broken,[0,0],1)).items.length,1);

// A full room cannot create extra parts, but an existing panel can be sealed.
const many=room([base.items[0],...Array.from({length:cap-1},(_,i)=>wall(2+i,[(i%10)*.25,.35+.28*Math.floor(i/10)],.2))]);
assert.equal(placeDoor(many,[0,0],.8),null);
for(const w of [NaN,Infinity,.54,0,-2,2.41,"1",null]){
  assert.equal(placeDoor(base,[0,0],w),null);
  assert.equal(fitDoor(open,door.id,w),null);
}
for(const p of [[],null,[0,0,1],[0,NaN],[Infinity,0],[0,.31]])assert.equal(placeDoor(base,p,1),null);
assert.equal(placeDoor(base,[0,0],1,"missing"),null);
assert.equal(fitDoor(open,"missing",1),null);
assert.equal(sealDoor(open,"missing"),open);
// Even when a caller supplies the same straight path, a closed door must
// geometrically block the robot. An open track has no collision geometry.
const through=checked(placeDoor(base,[0,0],1));
const closed=structuredClone(through);
closed.items.at(-1).closed=true;
const straight=[through.start,through.goal];
for(const route of [plan,aiPlan]){
  assert.deepEqual(route(through),straight);
  assert.deepEqual(route(closed),[]);
}
const asset=name=>readFileSync(new URL("../../public/walk/"+name,import.meta.url));
const env={mj:await init(),policy:loadPolicy(asset("velstand.onnx")),xml:asset("robot.xml").toString()};
const free=readReplay(simulate(env,through,straight)),stop=readReplay(simulate(env,closed,straight));
assert.equal(free.status,"arrived");
assert(!free.frames.some(f=>f.contacts.length));
assert.notEqual(stop.status,"arrived");
assert(stop.frames.every(f=>f.q[1]<0));
assert(stop.frames.some(f=>f.contacts.includes(closed.items.at(-1).id)));
console.log("DuckWalk doors: snapping, resizing, 280 drags, opening conversion, closures and rejected edits passed.");
