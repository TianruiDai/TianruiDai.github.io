import {clamp,extent,overlap,readRoom,rectangle,template,type Item,type Point,type Room} from "./model";

const eps=1e-7,snap=.3,minStub=.05;
type Run={axis:Item;parts:Item[];lo:number;hi:number};
function local(w:Item,p:Point):Point{
  const c=Math.cos(w.yaw),s=Math.sin(w.yaw),x=p[0]-w.position[0],y=p[1]-w.position[1];
  return [x*c+y*s,y*c-x*s];
}
function matches(w:Item,b:Item){
  return b.kind==="wall"&&Math.abs(Math.sin(w.yaw-b.yaw))<eps&&
    Math.abs(local(w,b.position)[1])<eps&&Math.abs(w.size[1]-b.size[1])<eps&&Math.abs(w.size[2]-b.size[2])<eps;
}
// Stable sub-nanometre rounding avoids accumulating noise while dragging.
const tidy=(n:number)=>Math.round(n*1e10)/1e10;
function segment(w:Item,axis:Item,x:number,length:number):Item{
  return {...w,yaw:axis.yaw,fixed:true,size:[tidy(length),axis.size[1],axis.size[2]],
    position:[tidy(axis.position[0]+x*Math.cos(axis.yaw)),tidy(axis.position[1]+x*Math.sin(axis.yaw))]};
}

// Grow only through shared end faces. A separate opening must not disappear
// when a neighbouring sliding door moves or changes width.
function run(s:Room,axis:Item,parts:Item[]):Run{
  const ends=(p:Item)=>{
    const x=local(axis,p.position)[0];
    return [x-p.size[0]/2,x+p.size[0]/2];
  };
  let lo=ends(parts[0])[0],hi=ends(parts.at(-1)!)[1];
  for(;;){
    const adjacent=s.items.find(b=>{
      if(!matches(axis,b)||parts.includes(b))return false;
      const [a,z]=ends(b);
      return Math.abs(a-hi)<eps||Math.abs(z-lo)<eps;
    });
    if(!adjacent)return {axis,parts,lo,hi};
    const [a,z]=ends(adjacent);
    if(a<lo){lo=a;parts.unshift(adjacent);}
    else{hi=z;parts.push(adjacent);}
  }
}

// Rebuild one run atomically. A door is always last and keeps its ID and
// open/closed state. Do not leave slivers narrower than the editor minimum.
function rebuild(s:Room,r:Run,opening?:{door:Item;x:number;width:number}):Room|null{
  const {axis,parts,lo,hi}=r;
  const items=s.items.filter(b=>!parts.includes(b));
  const walls=parts.filter(b=>b.kind==="wall");
  const used=new Set(s.items.map(b=>b.id));
  if(opening)used.add(opening.door.id);
  function wall(from:number,to:number){
    if(to-from<eps)return;
    const n=Math.ceil((to-from)/extent),length=(to-from)/n;
    for(let i=0;i<n;i++){
      const style=walls.shift()??parts.find(b=>b.kind==="wall")??template("wall");
      const id=items.some(o=>o.id===style.id)||!parts.includes(style)?nextID(used):style.id;
      items.push({...segment(style,axis,from+length*(i+.5),length),id});
    }
  }
  if(opening){
    const {width,door}=opening;
    if(width>hi-lo+eps)return null;
    let left=clamp(opening.x-width/2,lo,hi-width);
    if(left-lo<minStub)left=lo;
    else if(hi-left-width<minStub)left=hi-width;
    if(hi-lo-width<minStub&&hi-lo-width>eps)return null;
    wall(lo,left);
    wall(left+width,hi);
    items.push(segment(door,axis,left+width/2,width));
  }else wall(lo,hi);
  const result={...s,items};
  try{readRoom(result);return result;}catch{return null;}
}
function nextID(used:Set<string>){
  let n=1;
  while(used.has("f"+n))n++;
  const id="f"+n;
  used.add(id);
  return id;
}
function create(s:Room){
  return {...template("door"),closed:false,id:nextID(new Set(s.items.map(o=>o.id)))};
}
function valid(p:Point,width:number){
  return Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Number.isFinite(width)&&width>=.55&&width<=2.4;
}

// Legacy floor plans express doorways as gaps between two walls. Only a
// targeted empty gap between matching end faces may be turned into a door.
function gap(s:Room,p:Point){
  let best:{r:Run;x:number;distance:number}|undefined;
  for(const a of s.items){
    if(a.kind!=="wall")continue;
    const [x,y]=local(a,p),edge=a.size[0]/2;
    if(Math.abs(x)<=edge+eps||Math.abs(y)>snap||Math.abs(x)>edge+2.4)continue;
    for(const b of s.items){
      if(a===b||!matches(a,b))continue;
      const far=local(a,b.position)[0]-Math.sign(x)*b.size[0]/2;
      const size=Math.abs(far)-edge;
      if(size<.55-eps||size>2.4+eps||Math.sign(x)!==Math.sign(far)||Math.abs(x)>=Math.abs(far))continue;
      const distance=Math.abs(y);
      if(best&&best.distance<=distance)continue;
      const fill=segment(a,a,far-Math.sign(x)*size/2,size);
      if(s.items.some(o=>o!==a&&o!==b&&overlap(o,fill)))continue;
      best={r:run(s,a,x>0?[a,b]:[b,a]),x,distance};
    }
  }
  return best;
}

export function bridgeGap(s:Room,p:Point,width:number):Room|null{
  if(!valid(p,width))return null;
  const g=gap(s,p);
  return g?rebuild(s,g.r,{door:create(s),x:g.x,width}):null;
}
export function sealDoor(s:Room,id:string):Room{
  const door=s.items.find(o=>o.id===id&&o.kind==="door");
  return door?rebuild(s,run(s,door,[door]))??s:s;
}
export function fitDoor(s:Room,id:string,width:number):Room|null{
  const door=s.items.find(o=>o.id===id&&o.kind==="door");
  return door&&valid(door.position,width)?rebuild(s,run(s,door,[door]),{door,x:0,width}):null;
}
export function placeDoor(s:Room,p:Point,width:number,id?:string):Room|null{
  if(!valid(p,width))return null;
  const door=id===undefined?create(s):s.items.find(o=>o.id===id&&o.kind==="door");
  if(!door)return null;
  const base=id===undefined?s:sealDoor(s,id);
  if(base.items.some(o=>o.kind!=="wall"&&rectangle(o).hits(p,p)))return null;
  let nearest:{w:Item;x:number;distance:number}|undefined;
  for(const w of base.items){
    if(w.kind!=="wall")continue;
    const [x,y]=local(w,p),distance=Math.hypot(y,Math.max(0,Math.abs(x)-w.size[0]/2));
    if(distance<=snap&&(!nearest||nearest.distance>distance))nearest={w,x,distance};
  }
  const g=gap(base,p);
  if(g&&(!nearest||nearest.distance>g.distance))return rebuild(base,g.r,{door,x:g.x,width});
  if(!nearest)return null;
  return rebuild(base,run(base,nearest.w,[nearest.w]),{door,x:nearest.x,width});
}
