import living from "../../../tools/physim/living.json";

export type Point=[number,number];
export type Vector=[number,number,number];
export const names={
  sofa:["沙发","Sofa"],coffee:["茶几","Coffee table"],cabinet:["矮柜","Cabinet"],
  table:["餐桌","Table"],chair:["椅子","Chair"],plant:["绿植","Plant"],
  bed:["床","Bed"],desk:["书桌","Desk"],counter:["橱柜","Counter"],
  wall:["隔墙","Wall"],crate:["木箱","Crate"],ball:["小球","Ball"]
};
export type Kind=keyof typeof names;
export type Item={id:string;kind:Kind;position:Point;size:Vector;yaw:number;color:string;mass:number;fixed:boolean;friction:number;restitution:number};
export type Room={schema:"physim/duck/1";room:Point;items:Item[];start:Point;goal:Point;speed:number;floorFriction:number};
export type Frame={q:number[];items:number[][];contacts:string[]};
export type Replay={schema:"physim/duck/replay/1";scene:Room;path:Point[];dt:number;frames:Frame[];fallFrame?:number;status:"arrived"|"fallen"|"blocked"|"timeout"};
export type PickId="start"|"goal"|string;
export const cap=48,extent=12;
export const defaults=living as Room;
export const clamp=(x:number,min:number,max:number)=>Math.min(max,Math.max(min,x));
export const round=(n:number)=>Math.round(n*1e4)/1e4;
export const distance=(a:number[],b:number[])=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export const span=(p:Point[])=>p.slice(1).reduce((s,q,i)=>s+distance(p[i],q),0);
export const clear=.19;
const pieces={
  bed:{size:[1.42,1.88,.74],color:"#8caeab",mass:52},
  desk:{size:[1.15,.58,.76],color:"#ca9263",mass:24},
  counter:{size:[1.56,.6,.89],color:"#86a69a",mass:55}
};
export function template(kind:Kind):Item{
  if(kind==="bed"||kind==="desk"||kind==="counter"){
    const piece=pieces[kind];
    return {id:"f1",kind,position:[0,0],yaw:0,fixed:true,friction:.6,restitution:.1,...piece,size:[...piece.size] as Vector};
  }
  const i=defaults.items.find(x=>x.kind===kind);
  if(i)return {...i,yaw:0};
  return {id:"f1",kind,position:[0,0],yaw:0,fixed:kind==="wall",friction:.5,restitution:.1,
    mass:kind==="wall"?100:.14,color:kind==="wall"?"#e5ded2":"#dda160",
    size:kind==="wall"?[1.4,.11,1.32]:[.23,.23,.23]};
}
function preset(k:Kind,n:number,x:number,y:number,change:Partial<Item>={}):Item{
  return {...template(k),id:"f"+n,position:[x,y],...change};
}
export const scenes:{title:string[];data:Room}[]=[
  {title:["客餐厅","Living room"],data:defaults},
  {title:["绕行隔墙","Partition"],data:{...defaults,start:[-1.55,-.4],goal:[1.6,-.4],items:[
    preset("wall",1,0,-.74,{yaw:Math.PI/2,size:[2.3,.12,1.15]}),preset("cabinet",2,1.35,1.51),
    preset("plant",3,-2.06,1.55),preset("sofa",4,-.93,1.4),preset("plant",5,2,1),preset("crate",6,-1.5,-1.15)]}},
  {title:["推物实验","Push test"],data:{...defaults,room:[3.2,2.5],start:[-1.14,-.35],goal:[1.17,-.35],items:[
    preset("crate",1,.03,-.36,{size:[.11,.11,.11],mass:.04}),preset("ball",2,.54,.25),
    preset("plant",3,1.21,.9),preset("cabinet",4,-.61,.94)]}},
  {title:["空房间","Empty room"],data:{...defaults,items:[],start:[-1.6,-1.2],goal:[1.55,1.15]}},
  {title:["碰球挑战","Ball challenge"],data:{...defaults,room:[3,2.4],start:[-.8,0],goal:[.85,0],speed:.3,
    items:[preset("ball",1,0,0,{size:[.1,.1,.1],mass:.3,friction:.85,restitution:.35})]}},
  {title:["林间小家","Woodland home"],data:{...defaults,room:[7.2,5.6],start:[-2.48,-2.2],goal:[1.08,1.04],speed:.25,items:[
    // Three openings connect the bedroom, lounge, study and kitchen.
    preset("wall",1,-2.49,.05,{size:[2.22,.12,.74]}),
    preset("wall",2,.27,.05,{size:[.9,.12,.74]}),
    preset("wall",3,2.85,.05,{size:[1.5,.12,.74]}),
    preset("wall",4,.05,1.455,{size:[2.69,.12,.8],yaw:Math.PI/2}),
    preset("wall",5,.05,-.305,{size:[.59,.12,.74],yaw:Math.PI/2}),
    preset("wall",6,.05,-2.56,{size:[.48,.12,.74],yaw:Math.PI/2}),
    // Bedroom and nightstands.
    preset("bed",7,-1.89,1.77,{size:[1.52,1.9,.74],color:"#8da9bc"}),
    preset("cabinet",8,-3.03,2.47,{size:[.54,.44,.46]}),
    preset("cabinet",9,-.75,2.47,{size:[.54,.44,.46]}),
    preset("plant",10,-3.21,.56,{size:[.48,.48,.94]}),
    // Kitchen and breakfast table.
    preset("counter",11,1.81,2.35,{size:[2.15,.58,.84]}),
    preset("plant",12,3.23,2.41),
    preset("table",13,2.67,1.13,{size:[.98,.64,.72]}),
    preset("chair",14,2.67,.51,{yaw:3.1,size:[.42,.43,.8]}),
    preset("chair",15,1.87,1.15,{yaw:1.48,size:[.42,.43,.8],color:"#7ba69f"}),
    // Lounge and study.
    preset("sofa",16,-2.26,-.47),
    preset("coffee",17,-2.26,-1.31,{size:[.98,.49,.37]}),
    preset("cabinet",18,-3.33,-1.47,{yaw:Math.PI/2}),
    preset("plant",19,-3.33,-.42),
    preset("desk",20,2.83,-.4,{size:[1.3,.59,.76]}),
    preset("chair",21,2.77,-1.07,{yaw:Math.PI+.2,color:"#8aa59e"}),
    preset("cabinet",22,3.33,-2.01,{yaw:-Math.PI/2,size:[1.1,.38,.53]}),
    preset("plant",23,3.31,-1.09,{size:[.35,.35,.68]}),
    preset("ball",24,-1.04,-1.56,{size:[.19,.19,.19]})
  ]}}
];

export function rectangle(i:Item,padding=0){
  const a=["ball","plant"].includes(i.kind)?0:i.yaw;
  const [x,y]=i.position,c=Math.cos(a),s=Math.sin(a),u=i.size[0]/2+padding,v=i.size[1]/2+padding;
  const corners=(padding=0)=>{
    const result:Point[]=[];
    for(const du of [u+padding,-u-padding])for(const dv of [v+padding,-v-padding])result.push([x+c*du-s*dv,y+s*du+c*dv]);
    return result;
  };
  function hits(p:Point,q:Point){
    const dx=p[0]-x,dy=p[1]-y,vx=q[0]-p[0],vy=q[1]-p[1];
    let entry=0,exit=1;
    for(const [base,d,limit] of [[dx*c+dy*s,vx*c+vy*s,u],[dy*c-dx*s,vy*c-vx*s,v]]){
      if(Math.abs(d)<1e-10){if(Math.abs(base)>limit)return false;}
      else {
        const lo=(-limit-base)/d,hi=(limit-base)/d;
        entry=Math.max(entry,Math.min(lo,hi));exit=Math.min(exit,Math.max(lo,hi));
        if(entry>exit)return false;
      }
    }
    return true;
  }
  return {x,y,c,s,u,v,corners,hits};
}
function offset(item:Item){
  const {u,v,c,s}=rectangle(item);
  return [u*Math.abs(c)+v*Math.abs(s),v*Math.abs(c)+u*Math.abs(s)];
}
export function bound(s:Room,id:string,p:Point):Point {
  const b=s.items.find(x=>x.id===id);
  const limits=b?offset(b):[clear,clear];
  return p.map((x,j)=>{
    const a=Math.max(0,Math.floor((s.room[j]/2-limits[j]+1e-7)*1000)/1000);
    return clamp(round(x),-a,a);
  }) as Point;
}
export function overlap(a:Item,b:Item){
  const r=rectangle(a),t=rectangle(b);
  const v=r.corners(),w=t.corners();
  for(const {c,s} of [r,t])for(const [dx,dy] of [[c,s],[-s,c]]){
    const proj=([x,y]:Point)=>dx*x+dy*y;
    if(Math.max(...v.map(proj))<=Math.min(...w.map(proj))+1e-7||Math.max(...w.map(proj))<=Math.min(...v.map(proj))+1e-7)return false;
  }
  return true;
}
export function inside(i:Item,s:Room){return offset(i).every((a,j)=>a+Math.abs(i.position[j])<=s.room[j]/2+1e-6);}
export function isLight(b:Item){return !b.fixed&&["ball","crate"].includes(b.kind)&&b.mass<=.35&&Math.max(...b.size)<=.4;}
export function add(s:Room,kind:Kind,src?:Item):Item|null{
  if(s.items.length>=cap)return null;
  let n=1;
  while(s.items.some(b=>b.id==="f"+n))n++;
  const b={...src||template(kind),id:"f"+n};
  const candidates:Point[]=[];
  for(let x=-Math.floor(s.room[0]*5);x<=Math.floor(s.room[0]*5);x++)for(let y=-Math.floor(s.room[1]*5);y<=Math.floor(s.room[1]*5);y++)
    candidates.push([x/10,y/10]);
  const anchor:Point=src?.position??[0,0];
  for(const p of candidates.sort((a,b)=>distance(a,anchor)-distance(b,anchor))){
    b.position=p;
    if(!inside(b,s))continue;
    const r=rectangle(b,clear);
    if(!r.hits(s.start,s.start)&&!r.hits(s.goal,s.goal)&&!s.items.some(o=>overlap(o,b)))return b;
  }
  return null;
}
export function move(s:Room,id:string,p:Point){
  const position=bound(s,id,p);
  if(id==="start"||id==="goal")return {...s,[id]:position};
  return {...s,items:s.items.map(b=>b.id===id?{...b,position}:b)};
}

export function plan(s:Room):Point[]{
  const {start,goal,items}=s;
  if(distance(start,goal)<.25 || items.some((b,i)=>!inside(b,s)||items.slice(i+1).some(o=>overlap(o,b))))return [];
  const boxes=items.filter(b=>!isLight(b)).map(b=>rectangle(b,clear));
  const free=(p:Point,q:Point)=>!boxes.some(r=>r.hits(p,q));
  if(!free(start,start)||!free(goal,goal)||items.some(b=>isLight(b)&&rectangle(b,.12).hits(start,start)))return [];
  if(free(start,goal))return [start,goal];
  const pts=[start,goal,...boxes.flatMap(b=>b.corners(.012)).filter(p=>p.every((v,i)=>Math.abs(v)<=s.room[i]/2-clear)&&free(p,p))];
  const dist=pts.map(()=>Infinity),prev=pts.map(()=>-1),done=new Set<number>();
  dist[0]=0;
  while(done.size<pts.length){
    let i=-1;
    for(let k=0;k<pts.length;k++)if(!done.has(k)&&Number.isFinite(dist[k])&&(i===-1||dist[k]<dist[i]))i=k;
    if(i<0)break;
    if(i===1){
      const route:Point[]=[];
      while(i!==-1){route.unshift(pts[i]);i=prev[i];}
      return route;
    }
    done.add(i);
    for(let j=0;j<pts.length;j++){
      const cost=dist[i]+distance(pts[i],pts[j]);
      if(cost<dist[j]&&free(pts[i],pts[j])){dist[j]=cost;prev[j]=i;}
    }
  }
  return [];
}
const num=(v:unknown,min:number,max:number)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
const vec=(v:unknown,n:number,min:number,max:number)=>Array.isArray(v)&&v.length===n&&v.every(x=>num(x,min,max));
function verify(ok:unknown){if(!ok)throw new Error("Invalid MicroDuck file");}
export function readRoom(s:Room):Room{
  verify(s?.schema==="physim/duck/1"&&vec(s.room,2,2.4,extent)&&num(s.speed,.12,.3)&&num(s.floorFriction,.05,1.5));
  for(const p of [s.start,s.goal])verify(vec(p,2,-extent/2,extent/2)&&p.every((v,i)=>Math.abs(v)<=s.room[i]/2-clear+1e-7));
  verify(Array.isArray(s.items)&&s.items.length<=cap);
  const ids=new Set<string>();
  const items=s.items.map(b=>{
    const {id,kind,size,position,yaw,color,fixed,mass,friction,restitution}=b;
    verify(typeof id==="string"&&/^f[1-9][0-9]{0,5}$/.test(id)&&!ids.has(id));
    verify(typeof kind==="string"&&Object.hasOwn(names,kind)&&typeof color==="string"&&/^#[0-9a-f]{6}$/i.test(color));
    verify(vec(position,2,-extent/2,extent/2)&&vec(size,3,.05,kind==="wall"?extent:5)&&size[2]<=2.4&&num(yaw,-Math.PI*2-.000001,Math.PI*2+.000001));
    verify((kind!=="ball"||size.every(v=>v===size[0]))&&(kind!=="plant"||size[0]===size[1]));
    verify(typeof fixed==="boolean"&&(kind!=="wall"||fixed)&&num(mass,.01,250)&&num(friction,0,1.5)&&num(restitution,0,1));
    verify(inside(b,s));ids.add(id);
    return {id,kind,position,yaw,size,color,mass,friction,restitution,fixed};
  });
  verify(!items.some((b,i)=>items.slice(i+1).some(o=>overlap(o,b))));
  return {schema:s.schema,room:s.room,items,start:s.start,goal:s.goal,speed:s.speed,floorFriction:s.floorFriction};
}
export function readReplay(r:Replay){
  verify(r?.schema==="physim/duck/replay/1"&&num(r.dt,.001,1)&&Array.isArray(r.frames)&&r.frames.length>1&&r.frames.length<=3600);
  const s=readRoom(r.scene);
  if(r.fallFrame!==undefined)verify(r.status==="fallen"&&Number.isInteger(r.fallFrame)&&r.fallFrame>=0&&r.fallFrame<r.frames.length);
  verify(["arrived","fallen","blocked","timeout"].includes(r.status)&&Array.isArray(r.path)&&r.path.length>=2&&r.path.length<=130&&r.path.every(p=>vec(p,2,-extent/2,extent/2)));
  for(const f of r.frames){
    verify(vec(f.q,22,-100,100)&&Array.isArray(f.items)&&f.items.length===s.items.length&&f.items.every(p=>vec(p,7,-100,100)));
    verify(Array.isArray(f.contacts)&&f.contacts.length<=s.items.length&&f.contacts.every(id=>s.items.some(b=>b.id===id)));
  }
  return {...r,scene:s};
}
export function same(a:Room,b:Room){return JSON.stringify(readRoom(a))===JSON.stringify(readRoom(b));}

export function sample(path:Point[],travel:number){
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],l=distance(a,b);
    if(travel<=l||i===path.length-1){
      const t=clamp(travel/(l||1),0,1);
      return {p:[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t] as Point, yaw:Math.atan2(b[1]-a[1],b[0]-a[0])};
    }
    travel-=l;
  }
  return {p:path[0],yaw:0};
}
