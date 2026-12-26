import weights from "./ranking.json";
import {clear,distance,isLight,openDoor,staged,plan,rectangle,span,type Point,type Room} from "./model";

type Box=ReturnType<typeof rectangle>;
type Option={path:Point[];x:number[]};

const visible=(p:Point,q:Point,boxes:Box[])=>!boxes.some(r=>r.hits(p,q));
const inside=(s:Room,p:Point)=>p.every((v,i)=>Number.isFinite(v)&&Math.abs(v)<=s.room[i]/2-clear+1e-7);
export function valid(s:Room,p:Point[],hard:Box[]){
  return p.length>=2&&p.length<=130&&distance(s.start,p[0])<1e-7&&distance(s.goal,p[p.length-1])<1e-7&&
    p.every((q,i)=>inside(s,q)&&(i===0||visible(p[i-1],q,hard)));
}

// A* on visible corners of rotated, expanded footprints. Extra margin applies
// per obstacle: keep the nominal clearance if a start/goal is already close.
export function search(s:Room,extra:number,avoidLight:boolean,turnBias:number){
  return staged(s,room=>findPath(room,extra,avoidLight,turnBias),avoidLight);
}
function findPath(s:Room,extra:number,avoidLight:boolean,turnBias:number){
  const {start,goal}=s;
  const boxes=s.items.flatMap(item=>{
    const light=isLight(item);
    if(light&&!avoidLight)return [];
    const expanded=rectangle(item,clear+extra);
    if(expanded.hits(start,start)||expanded.hits(goal,goal)){
      if(light)return [];
      return [rectangle(item,clear)];
    }
    return [expanded];
  });
  if(visible(start,goal,boxes))return [start,goal];
  const points=[start,goal,...boxes.flatMap(r=>r.corners(.012))
    .filter(p=>inside(s,p)&&visible(p,p,boxes))];
  const n=points.length;
  const costs=points.map(()=>Infinity),parent=points.map(()=>-1),closed=new Uint8Array(n);
  const h=points.map(p=>distance(p,goal));
  costs[0]=0;
  for(;;){
    let a=-1,best=Infinity;
    for(let i=0;i<n;i++)if(!closed[i]&&costs[i]+h[i]<best){a=i;best=costs[i]+h[i];}
    if(a<0)return [];
    if(a===1){
      const result:Point[]=[];
      for(let j=a;j!==-1;j=parent[j])result.push(points[j]);
      return result.reverse();
    }
    closed[a]=1;
    for(let b=1;b<n;b++){
      if(closed[b])continue;
      const c=costs[a]+distance(points[a],points[b])+(b===1?0:turnBias);
      if(c<costs[b]&&visible(points[a],points[b],boxes)){parent[b]=a;costs[b]=c;}
    }
  }
}

// Per-path feature order is also the training schema. We score each light
// object at most once so inserting collinear waypoints cannot inflate risk.
function features(s:Room,path:Point[]){
  let bend=0,sharp=0,closeTurns=0;
  for(let i=1;i<path.length-1;i++){
    const a=path[i-1],b=path[i],c=path[i+1];
    const x=b[0]-a[0],y=b[1]-a[1],u=c[0]-b[0],v=c[1]-b[1];
    const angle=Math.atan2(Math.abs(x*v-y*u),x*u+y*v);
    bend+=angle;
    sharp+=angle*angle;
    closeTurns+=angle*Math.max(0,1-Math.min(distance(a,b),distance(b,c))/.4);
  }
  let hits=0,near=0,mass=0,wall=0;
  for(const item of s.items){
    if(openDoor(item))continue;
    function passes(pad:number){
      const box=rectangle(item,pad);
      return path.some((p,j)=>j>0&&box.hits(path[j-1],p));
    }
    if(!isLight(item)){if(passes(.24))wall++;continue;}
    if(passes(.045)){hits++;mass+=item.mass/.35;}
    if(passes(.115))near++;
  }
  return [span(path)/s.speed,bend,sharp,closeTurns,path.length-2,hits,near,mass,wall];
}

export function routes(s:Room):Option[]{
  const original=plan(s);
  if(!original.length)return [];
  const hard=s.items.filter(b=>!isLight(b)&&!openDoor(b)&&b.kind!=="stairs").map(b=>rectangle(b,clear));
  const options:Option[]=[];
  function add(path:Point[]){
    if(!valid(s,path,hard)||options.some(o=>path.length===o.path.length&&path.every((p,i)=>distance(p,o.path[i])<1e-6)))return;
    options.push({path,x:features(s,path)});
  }
  add(original);
  // If the direct segment already has clearance there is no detour to rank.
  if(original.length===2&&!s.items.some(i=>rectangle(i,.24).hits(s.start,s.goal)))return options;
  add(search(s,0,true,0));
  add(search(s,.066,true,.16));
  add(search(s,.125,false,.24));
  return options;
}

function score(option:Option){
  return option.x.reduce((cost,f,j)=>cost+weights[j]*f,0);
}

export function aiPlan(s:Room):Point[]{
  const options=routes(s);
  if(!options.length)return [];
  return options.reduce((a,b)=>score(b)<score(a)?b:a).path;
}
