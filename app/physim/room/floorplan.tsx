import {useMemo,useState,type PointerEvent} from "react";
import {Glyph} from "../icons";
import {Dialog} from "./dialogs";
import {Icon,Num,type Text} from "./controls";
import {extent,move,plan,readRoom,round,type Point,type Room} from "./model";
import {cutDoor,drawWall,findWall,shell,sizeHome,snapPoint} from "./partitions";

type Tool="wall"|"door"|"delete"|"start"|"goal";
const doorIcon="M3 4v16h3v-7h12v7h3V4h-3v6H6V4z";
function PlanIcon({n}:{n:number}){
  return <svg viewBox="0 0 42 30" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square">
    <rect x="2" y="2" width="38" height="26" rx="2"/>
    {n===2&&<path d="M21 3v8m0 8v8"/>}
    {n>=3&&<path d="M21 3v12M3 15h4m8 0h12m8 0h4"/>}
    {n===4&&<path d="M21 15v3m0 7v2"/>}
  </svg>;
}
export function FloorPlan({s,apply,close,t}:{s:Room;apply:(room:Room)=>void;close:()=>void;t:Text}){
  const [history,save]=useState<Room[]>([s]),[tool,pick]=useState<Tool>("wall");
  const [start,mark]=useState<Point>(),[cursor,aim]=useState<Point>(),[width,setWidth]=useState(.9);
  const [error,warn]=useState("");
  const draft=history[history.length-1];
  const path=useMemo(()=>plan(draft),[draft]);
  const [w,h]=draft.room;
  const [x,y]=[w/2,h/2],pad=.36;
  const hint={
    wall:t("拖动画墙，或依次点选两端","Drag a wall or tap two endpoints"),
    door:t("点选隔墙，留出门洞","Tap a partition to cut a doorway"),
    delete:t("点击要拆除的墙段","Tap a wall to remove it"),
    start:t("点击地面放置起点","Tap to place the start"),
    goal:t("点击地面放置终点","Tap to place the goal")
  }[tool];
  const wall=cursor&&findWall(draft,cursor);
  const end:Point|undefined=start&&cursor?(Math.abs(cursor[0]-start[0])>=Math.abs(cursor[1]-start[1])?[cursor[0],start[1]]:[start[0],cursor[1]]):undefined;
  function clear(){mark(undefined);aim(undefined);warn("");}
  function edit(next:Room|null){
    clear();
    if(!next){warn(t("空间不足，请避开家具或调整墙段。","Not enough space. Check walls and furniture."));return;}
    try{readRoom(next);save([...history.slice(-60),next]);}catch{warn(t("位置超出范围或有重叠","Outside the floor or overlapping"));}
  }
  function point(e:PointerEvent<SVGSVGElement>):Point{
    const mat=e.currentTarget.getScreenCTM()!.inverse();
    const at=new DOMPoint(e.clientX,e.clientY).matrixTransform(mat);
    return snapPoint(draft,[at.x,-at.y]);
  }
  function down(e:PointerEvent<SVGSVGElement>){
    if(e.button!==0||!e.isPrimary)return;
    e.currentTarget.setPointerCapture(e.pointerId);warn("");
    const p=point(e);aim(p);
    if(tool==="wall"&&!start)mark(p);
  }
  function up(e:PointerEvent<SVGSVGElement>){
    if(!e.isPrimary||!e.currentTarget.hasPointerCapture(e.pointerId))return;
    const p=point(e),ob=findWall(draft,p);
    if(tool==="wall"){
      if(!start||Math.hypot(start[0]-p[0],start[1]-p[1])<.09)return;
      edit(drawWall(draft,start,p));
    }else if(tool==="start"||tool==="goal")edit(move(draft,tool,p));
    else if(!ob)warn(t("请选择一段隔墙","Select a partition"));
    else if(tool==="delete")edit({...draft,items:draft.items.filter(o=>o!==ob)});
    else if(ob.size[0]<width+.1)warn(t("墙段太短，请减小门宽","Reduce the doorway width"));
    else edit(cutDoor(draft,ob,p,width));
  }
  const tools=[["wall",t("画墙","Wall")],["door",t("开门","Door")],["delete",t("拆墙","Erase")],["start","A"],["goal","B"]] as const;
  return <Dialog title={t("设计户型","Floor plan")} t={t} close={close} wide>
    <div className="dr-blueprint">
      <div className="dr-bp-main">
        <div className="dr-bp-tools">
          {tools.map(([key,text])=><button key={key} onClick={()=>{pick(key);clear();}} aria-pressed={tool===key}>
            {key==="door"?<svg viewBox="0 0 24 24" fill="currentColor"><path d={doorIcon}/></svg>:
              key==="wall"||key==="delete"?<Glyph n={key==="wall"?"plan":"trash"}/>:null}{text}</button>)}
          <Icon icon="undo" label={t("撤销一步","Undo edit")} disabled={!start&&history.length===1}
            action={()=>{if(!start)save(history.slice(0,-1));clear();}}/>
        </div>
        <svg className="dr-map" viewBox={[-x-pad,-y-pad,w+2*pad,h+2*pad].join(" ")} aria-label={t("户型图","House plan")}
          onPointerDown={down} onPointerUp={up} onPointerCancel={clear} onPointerMove={e=>{if(e.isPrimary)aim(point(e));}}
          onPointerLeave={()=>aim(undefined)}>
          <defs>
            <pattern id="dw-grid" width=".5" height=".5" patternUnits="userSpaceOnUse">
              <path d="M.5 0H0V.5" fill="none" stroke="var(--dots)" strokeWidth=".016"/>
              <circle r=".018" fill="var(--stroke)"/>
            </pattern>
          </defs>
          <g transform="scale(1,-1)">
            <rect x={-x} y={-y} width={w} height={h} fill="var(--paper)" stroke="var(--ink)" strokeWidth=".075"/>
            <rect x={-x} y={-y} width={w} height={h} fill="url(#dw-grid)"/>
            <polyline points={path.map(p=>p.join(",")).join(" ")} stroke="#24a67a" strokeWidth=".035" strokeDasharray=".065 .07" fill="none"/>
            {draft.items.map(o=>{
              const [a,b]=o.size,hard=o.kind==="wall";
              const active=(tool==="delete"||tool==="door")&&o===wall;
              return <g key={o.id} transform={"translate("+o.position.join(" ")+") rotate("+o.yaw*180/Math.PI+")"}>
                {o.kind==="ball"||o.kind==="plant"?<circle r={a/2} fill={o.color}/>:<>
                  <rect x={-a/2} y={-b/2} width={a} height={b} rx={hard?.01:.044}
                    fill={hard?(active?(tool==="door"?"#14ae7d":"#dc6048"):"var(--ink)"):o.color} fillOpacity={hard?1:.55} stroke={hard?"none":o.color} strokeWidth=".018"/>
                  {!hard&&["bed","sofa","chair"].includes(o.kind)&&<rect x={-a*.43} y={b*.21} width={a*.86} height={b*.2} rx=".04" fill={o.color}/>}
                </>}
              </g>;
            })}
            {start&&end&&<line x1={start[0]} y1={start[1]} x2={end[0]} y2={end[1]} stroke="#15b489" strokeWidth=".1"/>}
            {start&&<circle cx={start[0]} cy={start[1]} r=".083" fill="#138769"/>}
            {cursor&&<circle cx={cursor[0]} cy={cursor[1]} r=".06" fill="#25996b" stroke="white" strokeWidth=".02"/>}
          </g>
          {[draft.start,draft.goal].map(([a,b],i)=><g key={i} transform={"translate("+a+" "+(-b)+")"}>
            <circle r=".16" fill={i?"#d96028":"#17795a"} stroke="white" strokeWidth=".02"/>
            <text y=".057" fill="white" fontSize=".18" fontWeight="700" textAnchor="middle">{i?"B":"A"}</text>
          </g>)}
          <g fontSize={Math.max(w,h)*.024} textAnchor="middle" fill="var(--quiet)">
            <text y={-y-.13}>{w.toFixed(2)} m</text>
            <text transform="rotate(-90)" y={-x-.12}>{h.toFixed(2)} m</text>
          </g>
        </svg>
        <div className="dr-between dr-hint"><span role="status" className={error?"dr-dialog-error":""}>{error||hint}</span>
          <b>{start&&end?round(Math.hypot(start[0]-end[0],start[1]-end[1]))+" m":"0.5 m"}</b></div>
      </div>
      <div className="dr-bp-side">
        <h3>{t("空白户型","Empty plans")}</h3>
        <div className="dr-presets">{[1,2,3,4].map(n=><button key={n} onClick={()=>{pick("wall");edit(shell(draft,n));}}>
          <PlanIcon n={n}/>{n}{t(" 室",n===1?" rm":" rms")}</button>)}</div>
        <div className="dr-between"><h3>{t("尺寸","Size")} · m</h3><b>{(w*h).toFixed(1)} m²</b></div>
        <div className="dr-row">{draft.room.map((v,i)=><Num key={i} n={v} label={i?t("深","D"):t("宽","W")} min={2.4} max={extent} step={.1} update={v=>edit(sizeHome(draft,i,v))}/>)}</div>
        <label className="dr-door">{t("门宽","Door width")}<select value={width} onChange={e=>{setWidth(+e.target.value);pick("door");clear();}}>
          {[.6,.75,.9,1.2,1.5].map(n=><option key={n} value={n}>{n.toFixed(2)} m</option>)}</select></label>
        <button className="dr-empty" onClick={()=>edit({...draft,items:draft.items.filter(i=>i.kind==="wall")})}><Glyph n="chair"/>{t("移除家具","Remove furniture")}</button>
      </div>
    </div>
    <div className="dr-actions dr-floor-actions">
      <span className={path.length?"dr-clear":"dr-dialog-error"}>{path.length?t("A → B 可通行","A → B connected"):t("A → B 不通，请开门或移动端点","A → B blocked. Adjust doors or endpoints.")}</span>
      <button onClick={close}>{t("取消","Cancel")}</button>
      <button className="dr-go" onClick={()=>apply(draft)}>{t("应用户型","Apply")}</button>
    </div>
  </Dialog>;
}
