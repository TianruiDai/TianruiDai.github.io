import {worldXY,plan,clear,bound,cap,clamp,inside,overlap,rectangle,round,same,template,type Item,type Point,type Room} from "./model";
import {bridgeGap} from "./doors";

export function snapPoint(s:Room,p:Point):Point{
  return p.map((v,i)=>{
    const limit=s.room[i]/2;
    return Math.abs(v)>limit-.13?Math.sign(v)*limit:clamp(Math.round(v*10)/10,-limit,limit);
  }) as Point;
}
function segment(wall:Item,from:number,to:number):Item{
  const mid=(from+to)/2;
  return {...wall,size:[to-from,wall.size[1],wall.size[2]],
    position:[wall.position[0]+Math.cos(wall.yaw)*mid,wall.position[1]+Math.sin(wall.yaw)*mid]};
}
function append(s:Room,pieces:Item[]):Room|null{
  if(!pieces.length||pieces.length+s.items.length>cap)return null;
  const items=s.items.slice();
  let n=1;
  for(const wall of pieces){
    if(!inside(wall,s)||items.some(b=>overlap(wall,b)))return null;
    while(items.some(b=>b.id==="f"+n))n++;
    items.push({...wall,id:"f"+n});
  }
  return {...s,items};
}
// A stroke may cross existing partitions. Trim it at their faces to avoid
// overlapping collision volumes, including T joints at either end.
export function drawWall(s:Room,a:Point,b:Point):Room|null{
  const i=Math.abs(a[0]-b[0])>=Math.abs(a[1]-b[1])?0:1,j=1-i;
  const at=a[j],lo=Math.min(a[i],b[i]),hi=Math.max(a[i],b[i]);
  let spans=[[lo,hi]];
  for(const ob of s.items){
    if(ob.kind!=="wall")continue;
    const {c,u,v}=rectangle(ob);
    if(Math.abs(c)>.00001&&Math.abs(c)<.999999)continue;
    const r=Math.abs(c)>.5?[u,v]:[v,u];
    if(Math.abs(ob.position[j]-at)>=r[j]+.05-1e-7)continue;
    const left=ob.position[i]-r[i],right=ob.position[i]+r[i];
    spans=spans.flatMap(([x,y])=>[[x,Math.min(left,y)],[Math.max(right,x),y]]).filter(([x,y])=>y-x>.09);
  }
  const base:Item={...template("wall"),size:[1,.1,.78],position:i?[at,0]:[0,at],yaw:i?Math.PI/2:0};
  return append(s,spans.filter(([x,y])=>y-x>.09).map(([x,y])=>segment(base,x,y)));
}
export function findWall(s:Room,p:Point){
  const hit=s.items.filter(o=>o.kind==="wall");
  for(const r of [0,.09,.16]){
    const wall=hit.find(o=>rectangle(o,r).hits(p,p));
    if(wall)return wall;
  }
}
export function cutDoor(s:Room,w:Item,p:Point,width:number):Room|null{
  const half=w.size[0]/2;
  if(2*half<width+.1||w.kind!=="wall")return null;
  const x=(p[0]-w.position[0])*Math.cos(w.yaw)+(p[1]-w.position[1])*Math.sin(w.yaw);
  let a=clamp(x-width/2,-half,half-width);
  if(a+half<.08)a=-half;
  else if(half-a-width<.08)a=half-width;
  const ranges=[[-half,a],[a+width,half]].filter(([u,v])=>v-u>.05);
  return append({...s,items:s.items.filter(o=>o!==w)},ranges.map(([lo,hi])=>segment(w,lo,hi)));
}
export function sizeHome(s:Room,i:number,value:number){
  const room:Point=[...s.room];room[i]=value;
  const ratio=value/s.room[i];
  // Regenerate blank templates so the doors retain their absolute width.
  const fitted=[2,3,4].find(n=>s.items.filter(o=>o.kind==="door").length===n-1&&same({...s,items:fittedShell(s,n).items},s));
  const count=fitted??[2,3,4].find(n=>[0,0,2,5,7][n]===s.items.length&&same({...s,items:shell(s,n).items},s));
  const scaled=(p:Point)=>p.map((v,k)=>k===i?round(v*ratio):v) as Point;
  if(count){
    const next=(fitted?fittedShell:shell)({...s,room},count);
    return {...next,start:bound(next,"start",scaled(s.start)),goal:bound(next,"goal",scaled(s.goal))};
  }
  // Extend custom orthogonal walls anchored on a perimeter face.
  const items=s.items.map(o=>{
    if(o.kind!=="wall"||Math.abs(Math.abs(Math.cos(o.yaw))-(i?0:1))>1e-8)return o;
    const half=o.size[0]/2,limit=s.room[i]/2,offset=(value-s.room[i])/2;
    const dir=Math.sign(i?Math.sin(o.yaw):Math.cos(o.yaw)),center=dir*o.position[i];
    const lo=Math.abs(center-half+limit)<1e-7?-half-offset:-half;
    const hi=Math.abs(center+half-limit)<1e-7?half+offset:half;
    return segment(o,lo,hi);
  });
  const next={...s,room,items};
  if(items.some((o,j)=>o.size[0]<.05||!inside(o,next)||items.slice(j+1).some(i=>overlap(o,i))))return null;
  return {...next,start:bound(next,"start",s.start),goal:bound(next,"goal",s.goal)};
}
// Empty floor plans with open doorways and no furniture, scaled to the slab.
export function shell(s:Room,rooms:number){
  const [x,y]=s.room.map(v=>v/2);
  const exit=Math.min(.96,y*.59,x*.59)/2;
  let out:Room={...s,items:[],start:[round(-x*.75),round(-y*.76)],goal:[round(x*.72),round(y*.71)]};
  function wall(a:Point,b:Point){out=drawWall(out,a,b)??out;}
  if(rooms===2){wall([0,-y],[0,-exit]);wall([0,exit],[0,y]);}
  if(rooms>=3){
    for(const k of [-1,1]){
      wall([k*x,0],[k*(x/2+exit),0]);wall([0,0],[k*(x/2-exit),0]);
    }
    wall([0,0],[0,y]);
    if(rooms===4){wall([0,-y],[0,-y/2-exit]);wall([0,0],[0,-y/2+exit]);}
  }
  return out;
}

// Generate actual editable sliders for openings in the blank floor plans.
export function fittedShell(s:Room,rooms:number){
  const empty=shell(s,rooms);
  const [x,y]=s.room.map(v=>v/2);
  const w=Math.min(.96,y*.59,x*.59);
  const portals:Point[]=rooms===2?[[0,0]]:rooms>=3?[[-x/2,0],[x/2,0]]:[];
  if(rooms===4)portals.push([0,-y/2]);
  return portals.reduce((out,p)=>bridgeGap(out,p,w)??out,empty);
}

export function stairCourse(s:Room,b:Item,down:boolean):Room|null{
  if(b.kind!=="stairs")return null;
  const foot=worldXY(b,-b.size[0]/2-.8),top=worldXY(b,b.size[0]/2-Math.min(.42,b.landing!/2));
  const next={...s,start:down?top:foot,goal:down?foot:top};
  if([top,foot].some(p=>p.some((v,i)=>Math.abs(v)>s.room[i]/2-clear)))return null;
  return plan(next).length?next:null;
}
