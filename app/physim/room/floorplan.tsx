import {useMemo,useRef,useState,type PointerEvent} from "react";
import {Glyph} from "../icons";
import {Dialog} from "./dialogs";
import {Icon,Num,type Text} from "./controls";
import {DoorSettings,StairSettings} from "./architecture";
import {bound,cap,clamp,distance,extent,move,plan,readRoom,rectangle,round,structure,template,type Item,type Point,type Room} from "./model";
import {drawWall,findWall,fittedShell,sizeHome,snapPoint,stairCourse} from "./partitions";
import {fitDoor,placeDoor,sealDoor} from "./doors";

type Tool="wall"|"door"|"stairs"|"delete"|"start"|"goal"|"pan";
function PlanIcon({n}:{n:number}){
  return <svg viewBox="0 0 42 30" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square">
    <rect x="2" y="2" width="38" height="26" rx="2"/>
    {n===2&&<path d="M21 3v8m0 8v8"/>}
    {n>=3&&<path d="M21 3v12M3 15h4m8 0h12m8 0h4"/>}
    {n===4&&<path d="M21 15v3m0 7v2"/>}
  </svg>;
}
function Symbol({o,active}:{o:Item;active:boolean}){
  const [w,d]=o.size;
  const props={x:-w/2,y:-d/2,width:w,height:d};
  if(o.kind==="door"){
    const color=active?"#18b187":o.closed?"#d75b39":"#109576";
    return <>
      <rect {...props} fill={o.closed?color:"var(--tint)"} stroke={color} strokeWidth=".027"/>
      {[-1,1].map(k=><g key={k} transform={"scale("+k+" 1)"}>
        <path d={"M"+w*.44+" -.12v.24"} stroke={color} strokeWidth=".07"/>
        <path d={"M0 .155h"+w*.32+"l-.074 -.074"} fill="none" stroke={color} strokeWidth=".032" strokeLinecap="round"/>
      </g>)}
      {active&&<rect x={-w/2-.04} y={-d/2-.18} width={w+.08} height={d+.4} rx=".065" stroke={color} fill="none" strokeWidth=".023" strokeDasharray=".05 .03"/>}
    </>;
  }
  if(o.kind==="stairs"){
    const step=(w-o.landing!)/(o.steps!-1);
    return <>
      <rect {...props} fill={o.color} fillOpacity=".53" stroke={active?"#10ae82":"#ab7238"} strokeWidth={active?.055:.02}/>
      {Array.from({length:o.steps!-1},(_,i)=><line key={i} x1={-w/2+step*(i+1)} x2={-w/2+step*(i+1)} y1={-d/2} y2={d/2} stroke="#a97244" strokeWidth=".016"/>)}
      <path d={`M${-.4*w} 0H${w*.38}l-.12 .09m.12 -.09l-.12 -.09`} stroke="#894d1c" strokeWidth=".036" fill="none"/>
    </>;
  }
  if(o.kind==="wall")return <rect {...props} rx=".01" fill={active?"#d75b39":"var(--ink)"}/>;
  if(o.kind==="ball"||o.kind==="plant")return <circle r={w/2} fill={o.color}/>;
  return <>
    <rect {...props} rx=".044" fill={o.color} fillOpacity=".54" stroke={o.color} strokeWidth=".018"/>
    {["bed","sofa","chair"].includes(o.kind)&&<rect x={-w*.43} y={d*.21} width={w*.86} height={d*.2} rx=".04" fill={o.color}/>}
  </>;
}
function findFeature(s:Room,p:Point){
  return s.items.find(o=>(o.kind==="door"||o.kind==="stairs")&&rectangle(o,o.kind==="door"?.16:.025).hits(p,p));
}
function wallStroke(s:Room,p:Point,q:Point,auto:boolean){
  const next=drawWall(s,p,q);
  if(!next||!auto)return next;
  const longest=next.items.slice(s.items.length).sort((a,b)=>b.size[0]-a.size[0])[0];
  return longest.size[0]>=1.65?placeDoor(next,longest.position,1.1)??next:next;
}
function addStair(s:Room,p:Point){
  if(s.items.length>=cap)return null;
  let i=1;
  while(s.items.some(o=>o.id==="f"+i))i++;
  return {...s,items:[...s.items,{...template("stairs"),id:"f"+i,position:p}]};
}
type Gesture={at:Point;item?:Item;center:Point;client:Point;scale:number};
export function FloorPlan({s,initial,apply,close,t}:{s:Room;initial:Tool;apply:(room:Room)=>void;close:()=>void;t:Text}){
  const [history,save]=useState<Room[]>([s]),[tool,pick]=useState<Tool>(initial);
  const [start,mark]=useState<Point>(),[cursor,aim]=useState<Point>(),[selected,select]=useState("");
  const [gesture,press]=useState<Gesture>(),[automatic,toggle]=useState(true);
  const [zoom,scale]=useState(1),[center,pan]=useState<Point>([0,0]);
  const lastDrag=useRef(0);
  const [error,warn]=useState("");
  const draft=history[history.length-1];
  const path=useMemo(()=>plan(draft),[draft]);
  const [w,h]=draft.room,[x,y]=[w/2,h/2],pad=.071*Math.max(w,h);
  const focus=draft.items.find(b=>b.id===selected&&(b.kind==="door"||b.kind==="stairs"));
  const hint={
    wall:t("拖动画墙，或依次点选两端","Drag a wall or tap two endpoints"),
    door:t("沿墙放置移门，拖动可换位置","Place a door on a wall or drag an existing one"),
    stairs:t("点地面放楼梯，箭头为上行方向","Place stairs on the floor. Arrow points up."),
    delete:t("点选墙段、移门或楼梯","Select a partition, door or stair"),
    start:t("点击地面放置起点","Tap to place the start"),
    goal:t("点击地面放置终点","Tap to place the goal"),
    pan:t("拖动图纸平移","Drag the plan to pan")
  }[tool];
  const hovering=cursor&&tool==="delete"?(findFeature(draft,cursor)??findWall(draft,cursor)):undefined;
  const end:Point|undefined=start&&cursor?(Math.abs(cursor[0]-start[0])>=Math.abs(cursor[1]-start[1])?[cursor[0],start[1]]:[start[0],cursor[1]]):undefined;
  function clear(){mark(undefined);aim(undefined);press(undefined);warn("");}
  function switchTool(k:Tool){pick(k);clear();select("");}
  function fit(){scale(1);pan([0,0]);}
  function edit(next:Room|null,id="",group=false){
    clear();
    if(!next){warn(t("空间不足，请检查墙段或家具。","Check the wall length and furniture."));return;}
    try{readRoom(next);}catch{warn(t("超出范围或发生重叠","Outside the floor or overlapping"));return;}
    const now=performance.now();
    const merging=group&&now-lastDrag.current<380&&lastDrag.current>0;
    lastDrag.current=group?now:0;
    save([...history.slice(-60,merging?-1:undefined),next]);select(id);
  }
  function point(e:PointerEvent<SVGSVGElement>):Point{
    const mat=e.currentTarget.getScreenCTM()!.inverse();
    const at=new DOMPoint(e.clientX,e.clientY).matrixTransform(mat);
    return snapPoint(draft,[at.x,-at.y]);
  }
  function candidate(p:Point){
    const item=gesture?.item;
    if(item&&gesture){
      if(distance(p,gesture.at)<.075)return draft;
      const next:Point=[item.position[0]+p[0]-gesture.at[0],item.position[1]+p[1]-gesture.at[1]];
      return item.kind==="door"?placeDoor(draft,next,item.size[0],item.id):move(draft,item.id,next);
    }
    if(tool==="wall"&&start)return wallStroke(draft,start,p,automatic);
    if(tool==="door")return placeDoor(draft,p,1.1);
    if(tool==="stairs")return addStair(draft,p);
    return null;
  }
  const preview=cursor&&(gesture||tool==="door"||tool==="wall"&&start)&&!(tool==="door"&&!gesture&&findFeature(draft,cursor))?candidate(cursor):null;
  function down(e:PointerEvent<SVGSVGElement>){
    if(e.button!==0||!e.isPrimary)return;
    e.currentTarget.setPointerCapture(e.pointerId);warn("");
    const p=point(e);aim(p);
    const feature=findFeature(draft,p);
    const item=feature&&(tool===feature.kind||tool==="wall"&&!start)?feature:undefined;
    press({at:p,item,center,client:[e.clientX,e.clientY],scale:e.currentTarget.getScreenCTM()!.a});
    if(item){mark(undefined);}
    else if(tool==="wall"&&!start)mark(p);
  }
  function motion(e:PointerEvent<SVGSVGElement>){
    if(!e.isPrimary)return;
    if(gesture&&tool==="pan"){
      const g=gesture;
      pan([clamp(g.center[0]-(e.clientX-g.client[0])/g.scale,-x,x),clamp(g.center[1]-(e.clientY-g.client[1])/g.scale,-y,y)]);
    }else aim(point(e));
  }
  function up(e:PointerEvent<SVGSVGElement>){
    if(!e.isPrimary||!e.currentTarget.hasPointerCapture(e.pointerId))return;
    const p=point(e);press(undefined);
    if(tool==="pan")return;
    if(tool==="start"||tool==="goal"){edit(move(draft,tool,p));return;}
    if(tool==="delete"){
      const ob=findFeature(draft,p)??findWall(draft,p);
      if(ob)edit(ob.kind==="door"?sealDoor(draft,ob.id):{...draft,items:draft.items.filter(o=>o!==ob)});
      return;
    }
    if(!gesture?.item&&tool==="wall"&&(!start||distance(start,p)<.09))return;
    const next=candidate(p);
    if(gesture?.item){
      select(gesture.item.id);pick(gesture.item.kind==="door"?"door":"stairs");mark(undefined);
    }
    if(next===draft)return;
    if(!next&&tool==="door"){warn(t("移门需要吸附到足够长的墙段","Place the door on a longer partition"));return;}
    edit(next,gesture?.item?.id??(tool==="wall"?"":next?.items.at(-1)?.id));
  }
  function update(part:Partial<Item>){
    if(!focus)return;
    if(focus.kind==="door"&&part.size){edit(fitDoor(draft,focus.id,part.size[0]),focus.id,true);return;}
    const next={...draft,items:draft.items.map(o=>o===focus?{...o,...part}:o)};
    edit(move(next,focus.id,bound(next,focus.id,focus.position)),focus.id);
  }
  const tools=[["wall",t("画墙","Wall")],["door",t("移门","Door")],["stairs",t("楼梯","Stairs")],["delete",t("拆除","Erase")],["start","A"],["goal","B"]] as const;
  const shown=preview??draft;
  const unit=clamp(Math.max(w,h)/7.2/zoom,.64,3);
  return <Dialog title={t("设计户型","Floor plan")} t={t} close={close} wide>
    <div className="dr-blueprint">
      <div className="dr-bp-main">
        <div className="dr-bp-tools">
          {tools.map(([key,text])=><button key={key} onClick={()=>switchTool(key)} aria-pressed={tool===key}>
            {key==="door"||key==="stairs"?<svg viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none">
              <path d={key==="door"?"M3 21V3H21V21ZM12 3V21M9 11V14M15 11V14":"M2 20H22V4H17V8H12V12H7V16H2Z"}/></svg>:
              key==="wall"||key==="delete"?<Glyph n={key==="wall"?"plan":"trash"}/>:null}{text}</button>)}
          <Icon icon="undo" label={t("撤销一步","Undo edit")} disabled={!start&&history.length===1}
            action={()=>{if(!start)save(history.slice(0,-1));select("");clear();}}/>
        </div>
        <svg className="dr-map" style={{cursor:tool==="pan"?"grab":gesture?.item?"grabbing":"crosshair"}}
          viewBox={[center[0]-(x+pad)/zoom,center[1]-(y+pad)/zoom,(w+2*pad)/zoom,(h+2*pad)/zoom].join(" ")}
          aria-label={t("户型图","House plan")} onPointerDown={down} onPointerUp={up} onPointerCancel={clear} onPointerMove={motion}
          onPointerLeave={()=>aim(undefined)}>
          <defs><pattern id="dw-grid" width=".5" height=".5" patternUnits="userSpaceOnUse">
            <path d="M.5 0H0V.5" fill="none" stroke="var(--dots)" strokeWidth=".016"/><circle r=".018" fill="var(--stroke)"/>
          </pattern></defs>
          <g transform="scale(1,-1)">
            <rect x={-x} y={-y} width={w} height={h} fill="var(--paper)" stroke="var(--ink)" strokeWidth={.07*unit}/>
            <rect x={-x} y={-y} width={w} height={h} fill="url(#dw-grid)"/>
            {shown.items.map(o=><g key={o.id} transform={`translate(${o.position.join(" ")}) rotate(${o.yaw*180/Math.PI})`}>
              <Symbol o={o} active={o.id===selected||o===hovering||!!preview&&preview.items.at(-1)===o}/>
            </g>)}
            <polyline points={path.map(p=>p.join(",")).join(" ")} stroke="#16976a" strokeWidth={.035*unit} strokeDasharray={.066*unit} fill="none"/>
            {start&&end&&!preview&&<line x1={start[0]} y1={start[1]} x2={end[0]} y2={end[1]} stroke="#e27b42" strokeWidth=".1"/>}
            {start&&<circle cx={start[0]} cy={start[1]} r={.083*unit} fill="#138769"/>}
            {cursor&&tool!=="pan"&&<circle cx={cursor[0]} cy={cursor[1]} r={.06*unit} fill="#25996b" stroke="white" strokeWidth=".02"/>}
          </g>
          {[draft.start,draft.goal].map(([a,b],i)=><g key={i} transform={`translate(${a} ${-b}) scale(${unit})`}>
            <circle r=".16" fill={i?"#d96028":"#17795a"} stroke="white" strokeWidth=".02"/>
            <text y=".057" fill="white" fontSize=".18" fontWeight="700" textAnchor="middle">{i?"B":"A"}</text>
          </g>)}
          <g fontSize={Math.max(w,h)*.025} textAnchor="middle" fill="var(--quiet)">
            <text y={-y-pad*.32}>{w.toFixed(2)} m</text><text transform="rotate(-90)" y={-x-pad*.32}>{h.toFixed(2)} m</text>
          </g>
        </svg>
        <div className="dr-between dr-hint"><span role="status" className={error?"dr-dialog-error":""}>{error||hint}</span>
          <div className="dr-mapzoom">
            {start&&end&&<b>{round(distance(start,end))} m</b>}
            <button aria-pressed={tool==="pan"} onClick={()=>switchTool(tool==="pan"?"wall":"pan")}>{t("平移","Pan")}</button>
            <Icon icon="minus" label={t("缩小图纸","Zoom plan out")} action={()=>{if(zoom<=1.5)fit();else scale(zoom/1.5);}}/>
            <Icon icon="plus" label={t("放大图纸","Zoom plan in")} action={()=>scale(Math.min(6,zoom*1.5))}/>
            <Icon icon="fit" label={t("适应图纸","Fit plan")} action={fit}/>
          </div>
        </div>
      </div>
      <div className="dr-bp-side">
        {focus?<div className="dr-inspect">
          <button className="dr-tobase" onClick={()=>switchTool("wall")}><Glyph n="back"/>{t("户型","Home")}</button>
          {focus.kind==="door"?<DoorSettings door={focus} t={t} update={update} remove={()=>edit(sealDoor(draft,focus.id))}/>:
            <StairSettings b={focus} t={t} update={update} course={d=>edit(stairCourse(draft,focus,d),focus.id)}/>}
        </div>:<>
          <h3>{t("空白户型","Empty plans")}</h3>
          <div className="dr-presets">{[1,2,3,4].map(n=><button key={n} onClick={()=>{fit();pick("wall");edit(fittedShell(draft,n));}}>
            <PlanIcon n={n}/>{n}{t(" 室",n===1?" rm":" rms")}</button>)}</div>
          <div className="dr-between"><h3>{t("尺寸","Size")} · m</h3><b>{(w*h).toFixed(1)} m²</b></div>
          <div className="dr-row">{draft.room.map((v,i)=><Num key={i} n={v} label={i?t("深","D"):t("宽","W")} min={2.4} max={extent} step={.1} update={v=>{fit();edit(sizeHome(draft,i,v));}}/>)}</div>
          <label className="dr-door">{t("画墙自带移门","Auto door")}<input type="checkbox" checked={automatic} onChange={e=>toggle(e.target.checked)}/></label>
          <button className="dr-empty" onClick={()=>edit({...draft,items:draft.items.filter(structure)})}><Glyph n="chair"/>{t("移除家具","Remove furniture")}</button>
        </>}
      </div>
    </div>
    <div className="dr-actions dr-floor-actions">
      <span className={path.length?"dr-clear":"dr-dialog-error"}>{path.length?t("A → B 可通行","A → B connected"):t("A → B 不通，请调整通道","A → B blocked. Check openings.")}</span>
      <button onClick={close}>{t("取消","Cancel")}</button>
      <button className="dr-go" onClick={()=>apply(draft)}>{t("应用户型","Apply")}</button>
    </div>
  </Dialog>;
}
