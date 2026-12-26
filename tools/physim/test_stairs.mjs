// Node 22.18+ after npm run build. Runs the real browser physics and policy.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
import init from "../../public/walk/mujoco.js";
import {loadPolicy} from "../../public/walk/policy.js";
import {simulate} from "../../public/walk/engine.js";
import {world,surface} from "../../public/walk/world.js";

const require=createRequire(import.meta.url);
require.extensions[".ts"]=(mod,file)=>mod._compile(ts.transpileModule(readFileSync(file,"utf8"),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}
}).outputText,file);
const {template,ground,worldXY,readRoom,readReplay,distance}=require("../../app/physim/room/model.ts");
const asset=name=>readFileSync(new URL("../../public/walk/"+name,import.meta.url));
const env={mj:await init(),policy:loadPolicy(asset("velstand.onnx")),xml:asset("robot.xml").toString()};
const approx=(a,b,eps=1e-7)=>assert(Math.abs(a-b)<eps,a+" vs "+b);

function scene(stairs,reverse=false,door){
  const L=stairs.size[0],p=worldXY(stairs,-(L/2+.8)),q=worldXY(stairs,L/2-.42);
  return readRoom({schema:"physim/duck/1",room:[6,5],speed:.3,floorFriction:.9,
    start:reverse?q:p,goal:reverse?p:q,items:door?[stairs,door]:[stairs]});
}
function walk(s){
  // Use the prescribed line even when checking the physical effect of
  // a closed door. A planner would reject this crossing before simulation.
  const result=readReplay(simulate(env,s,[s.start,s.goal]));
  assert(result.frames.length<=6000);
  approx(result.frames[0].q[2],ground(s,s.start)+.12);
  return result;
}
function checkArrival(s){
  const r=walk(s);
  assert.equal(r.status,"arrived");
  const last=r.frames.at(-1);
  assert(distance(last.q,s.goal)<.12);
  approx(last.q[2],ground(s,s.goal)+.116,.01);
  assert(r.frames.some(f=>f.contacts.includes("f1")));
  return r;
}
const stair=template("stairs");
for(const st of [stair,{...stair,position:[.4,-.15],yaw:Math.PI/2},
  {...stair,size:[3,1.2,.12],steps:12}]){
  const up=scene(st),down=scene(st,true);
  const [L,W,H]=st.size,dx=(L-st.landing)/(st.steps-1);
  // Check every box in the compiled MuJoCo model, not just the planner.
  const m=env.mj.MjModel.from_xml_string(world(env.xml,up));
  try{
    for(let j=0;j<st.steps;j++){
      const index=env.mj.mj_name2id(m,env.mj.mjtObj.mjOBJ_GEOM.value,"part_0_"+j);
      assert(index>=0);
      const width=j===st.steps-1?st.landing:dx;
      approx(m.geom_size[3*index]*2,width);
      approx(m.geom_size[3*index+1]*2,W);
      approx(m.geom_pos[3*index]-m.geom_size[3*index],-L/2+dx*j);
      const expected=H*(j+1)/st.steps;
      approx(H/2+m.geom_pos[3*index+2]+m.geom_size[3*index+2],expected);
      for(const pt of [-L/2+dx*j,-L/2+dx*j+width/2]){
        const q=worldXY(st,pt);
        approx(ground(up,q),expected);
        approx(surface([st],q),expected);
      }
    }
  }finally{m.delete();}
  for(const s of [up,down]){
    const r=checkArrival(s);
    const heights=new Set(r.frames.map(f=>surface([st],f.q)));
    assert.equal(heights.size,st.steps+1);
  }
}
// Same policy and path, different riser heights. Failure must remain possible.
const steep=walk(scene({...stair,size:[1.4,1.2,.08]}));
assert.equal(steep.status,"fallen");
assert(steep.fallFrame>0);
assert.equal(walk(scene({...stair,size:[1.4,1.2,.4]})).status,"blocked");

const door={...template("door"),id:"f2",position:[-1.11,0],yaw:Math.PI/2};
const opened=checkArrival(scene(stair,false,door));
assert(opened.frames.every(f=>f.items.length===2&&!f.contacts.includes("f2")));
const closed=walk(scene(stair,false,{...door,closed:true}));
assert(closed.frames.some(f=>f.contacts.includes("f2")));
assert(!closed.frames.some(f=>f.contacts.includes("f1")));
assert.notEqual(closed.status,"arrived");
console.log("DuckWalk: ascending, descending, rotated stairs, riser heights, falls, obstruction and sliding doors passed.");
