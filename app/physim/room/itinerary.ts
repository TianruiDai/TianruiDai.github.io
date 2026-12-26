import {clamp,clear,distance,isLight,openDoor,readRoom,rectangle,span,type Point,type Room} from "./model";
import {search,valid} from "./planner";

function check(ok:unknown):asserts ok {
  if(!ok)throw Error("Invalid or unreachable itinerary");
}

// The controller stops near B, even if there are waypoints left to visit.
function passesGoal(a:Point,b:Point,goal:Point){
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const t=clamp(((goal[0]-a[0])*dx+(goal[1]-a[1])*dy)/(dx*dx+dy*dy||1),0,1);
  return distance([a[0]+t*dx,a[1]+t*dy],goal)<.12;
}

// A remote model can only suggest intermediate destinations. Distances,
// obstacles, contact eligibility, endpoints and the gait remain local.
export function itinerary(s:Room,command:unknown):Point[]{
  check(command&&typeof command==="object"&&!Array.isArray(command));
  check(Object.keys(command).length===2&&Object.hasOwn(command,"mode")&&Object.hasOwn(command,"via"));
  const {mode,via}=command as {mode:unknown;via:unknown};
  check((mode==="avoid"||mode==="direct")&&Array.isArray(via)&&via.length<=6);
  const scene=readRoom(s),{start,goal,items}=scene;
  check(distance(start,goal)>=.25&&!items.some(i=>isLight(i)&&rectangle(i,.12).hits(start,start)));
  const avoid=mode==="avoid";
  const boxes=items.filter(i=>!openDoor(i)&&i.kind!=="stairs"&&(avoid||!isLight(i))).map(i=>rectangle(i,clear));
  const stops:Point[]=[start];
  for(const value of via){
    let p:Point;
    if(typeof value==="string"){
      const item=items.find(i=>i.id===value);
      check(!avoid&&item&&isLight(item));
      p=item.position;
    }else{
      check(Array.isArray(value)&&value.length===2&&Number.isFinite(value[0])&&Number.isFinite(value[1]));
      p=[value[0],value[1]];
    }
    check(p.every((v,i)=>Math.abs(v)<=scene.room[i]/2-clear+1e-7));
    check(stops.every(q=>distance(p,q)>=.12)&&distance(p,goal)>=.12);
    stops.push(p);
  }
  stops.push(goal);
  check(stops.every(p=>!boxes.some(b=>b.hits(p,p))));
  const path:Point[]=[start];
  for(let i=1;i<stops.length;i++){
    const leg=search({...scene,start:stops[i-1],goal:stops[i]},0,avoid,0);
    check(leg.length>=2);
    path.push(...leg.slice(1));
  }
  // Keep a time reserve for turns within the 240 s replay limit.
  check(valid(scene,path,boxes)&&span(path)<=Math.min(3*Math.hypot(...scene.room),200*scene.speed));
  for(let i=1;i<path.length-1;i++)check(!passesGoal(path[i-1],path[i],goal));
  return path;
}
