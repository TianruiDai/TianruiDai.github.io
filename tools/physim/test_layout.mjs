// Run after npm run build. Exercise the same editor, planner and WASM as the site.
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
const {readRoom,readReplay,plan,scenes,distance,rectangle,clear}=require("../../app/physim/room/model.ts");
const {snapPoint,drawWall,findWall,cutDoor,sizeHome,shell,fittedShell}=require("../../app/physim/room/partitions.ts");
const asset=name=>readFileSync(new URL("../../public/walk/"+name,import.meta.url));
const env={mj:await init(),policy:loadPolicy(asset("velstand.onnx")),xml:asset("robot.xml").toString()};
const home=scenes[5].data;
const original=structuredClone(home);
function checked(s){
  assert(s);
  return readRoom(JSON.parse(JSON.stringify(s)));
}
function route(s){
  const path=plan(s);
  assert(path.length>=2);
  assert.deepEqual(path[0],s.start);
  assert.deepEqual(path.at(-1),s.goal);
  for(const wall of s.items){
    if(wall.kind==="door"&&!wall.closed)continue;
    const footprint=rectangle(wall,clear);
    for(let i=1;i<path.length;i++)assert(!footprint.hits(path[i-1],path[i]));
  }
  return path;
}
function walk(s,doors){
  const replay=readReplay(simulate(env,s,route(s)));
  assert.equal(replay.status,"arrived");
  const {frames}=replay;
  assert(distance(frames.at(-1).q,s.goal)<.12);
  assert(frames.every(f=>!f.contacts.length));
  // Crossing is measured on the simulated robot, independently of the route.
  for(const [axis,center,width] of doors){
    const index=frames.findIndex(f=>f.q[axis]>=0);
    assert(index>0&&Math.abs(frames[index].q[1-axis]-center)<width/2);
  }
}

const blank=checked(shell(home,1));
const resized=checked(sizeHome(checked(sizeHome(blank,0,4.8)),1,3.6));
assert.deepEqual(resized.room,[4.8,3.6]);
assert.deepEqual(snapPoint(resized,[-2.37,.023]),[-2.4,0]);
assert.deepEqual(snapPoint(resized,[2.33,1.99]),[2.4,1.8]);
assert.equal(sizeHome(home,0,2.4),null);
assert.equal(drawWall(home,[-3,-.5],[-2,-.5]),null); // sofa

// Keep anchored edges closed when a bare floor plan grows or shrinks.
for(const n of [3,4]){
  let layout=checked(shell(home,n));
  for(const [axis,value] of [[0,5.8],[1,4.4],[0,8],[1,8]]){
    layout=checked(sizeHome(layout,axis,value));
    assert.equal(layout.room[axis],value);
    const [x,y]=layout.room.map(d=>d/2);
    const edges=[[-x,0],[x,0],[0,y]];
    if(n===4)edges.push([0,-y]);
    for(const p of edges)assert(layout.items.some(w=>rectangle(w,1e-7).hits(p,p)));
    route(layout);
  }
}

// A 90 cm opening in a 1 m segment still leaves exactly 10 cm of wall.
const panel=checked(drawWall(resized,[-.5,0],[.5,0]));
const cut=checked(cutDoor(panel,panel.items[0],[0,0],.9));
assert(Math.abs(cut.items.reduce((sum,w)=>sum+w.size[0],0)-.1)<1e-7);
assert(!findWall(cut,[0,0]));

const s={...resized,start:[-1.5,-1.1],goal:[1.4,.9]};
const across=checked(drawWall(s,[-2.4,0],[2.4,0]));
assert.equal(across.items.length,1);
assert.deepEqual(plan(across),[]);
assert.equal(drawWall(across,[1,0],[-1,0]),null);

// A T abuts the existing partition. A crossing stroke splits into two pieces.
const tee=checked(drawWall(across,[0,0],[0,-1.8]));
assert.equal(tee.items.length,2);
const stem=findWall(tee,[0,-1]);
assert(Math.abs(stem.position[1]+stem.size[0]/2+.05)<1e-7);
const crossed=checked(drawWall(across,[0,1.8],[0,-1.8]));
assert.equal(crossed.items.length,3);
assert.deepEqual(plan(crossed),[]);
assert.equal(findWall(crossed,[1,1]),undefined);
assert.equal(cutDoor(crossed,findWall(crossed,[0,1]),[0,1],2),null);

// Cut two openings in sequence. Both are needed to reach the opposite corner.
const first=checked(cutDoor(crossed,findWall(crossed,[0,-.9]),[0,-.9],.75));
assert.equal(first.items.length,4);
assert.deepEqual(plan(first),[]);
const both=checked(cutDoor(first,findWall(first,[1.4,0]),[1.4,0],.9));
assert.equal(both.items.length,5);
assert(!findWall(both,[0,-.9])&&!findWall(both,[1.4,0]));
walk(both,[[0,-.9,.75],[1,1.4,.9]]);

// Cover the 0.1 m size controls with geometry checks before full simulation.
for(let w=24;w<=120;w++)for(let h=24;h<=120;h++)for(const n of [1,2,3,4]){
  const layout=readRoom(shell({...home,room:[w/10,h/10]},n));
  assert(plan(layout).length>=2,`No route in ${n} rooms on ${w/10} x ${h/10} m`);
}

// Every quadrant must be reachable, even on narrow or minimum-sized slabs.
for(const room of [[2.4,2.4],[8,2.4],[2.4,8],[8,8],[12,12],[12,2.4],[2.4,12],home.room]){
  const [x,y]=room.map(d=>d/4);
  const gap=Math.min(.96,Math.min(...room)*.295);
  for(const n of [1,2,3,4]){
    const layout=checked(shell({...home,room},n));
    assert(layout.items.every(item=>item.kind==="wall"&&item.fixed));
    assert.equal(layout.items.length,[0,0,2,5,7][n]);
    for(const goal of [[-x,y],[x,-y],[x,y]])route({...layout,start:[-x,-y],goal});
    const doors=n===1?[]:n===2?[[0,0,gap]]:[[1,x,gap]];
    if(n===4)doors.unshift([0,-y,gap]);
    walk(layout,doors);
  }
}
// Resizing a template with doors must keep doors editable and traversable.
for(const n of [2,3,4]){
  let layout=checked(fittedShell(home,n));
  for(const d of [2.4,10.8,24]){
    layout=checked(sizeHome(checked(sizeHome(layout,0,d)),1,d));
    assert.equal(layout.items.filter(i=>i.kind==="door"&&!i.closed).length,n-1);
    route(layout);
  }
  if(n===4)walk(layout,[]);
}
assert.deepEqual(home,original);
console.log("DuckWalk: wall junctions, openings, resizing, 37,636 floor plans and 34 MuJoCo walks passed.");
