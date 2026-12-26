"use client";
import {useState,useRef,useEffect,useEffectEvent,useMemo} from "react";
import {useLanguage} from "@/components/Language";
import {Glyph} from "../icons";
import {Connect,Furniture,Icon,Num,Range,XY} from "./controls";
import {add,bound,defaults,distance,inside,move,names,overlap,plan,readReplay,readRoom,same,sample,scenes,span,type Item,type Kind,type Point,type Room,type Replay} from "./model";
import {loadDemo,compute,type Service} from "./backend";
import type {Camera,Stage} from "./viewport";

const storeKey="physim-microduck-room-1";
const states={arrived:["已抵达","Arrived"],fallen:["已跌倒","Fell"],timeout:["已超时","Timed out"],blocked:["受阻","Blocked"]};
const views={orbit:["三维","3D"],top:["俯视","Top"],follow:["跟随","Follow"]};
type Mark="start"|"goal"|"";
type Tab="task"|"objects"|"room";
function download(data:Room|Replay){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,data.schema==="physim/duck/1"?2:0)],{type:"application/json"}));
  const link=document.createElement("a");link.href=url;link.download=data.schema==="physim/duck/1"?"duck-room.json":"duck-replay.json";
  link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function contactLog(replay?:Replay){
  const first=new Map<string,number>();
  replay?.frames.forEach((f,i)=>{for(const id of f.contacts)if(!first.has(id))first.set(id,i*replay.dt);});
  return Array.from(first);
}

export default function RoomLab(){
  const l=useLanguage().language==="zh"?0:1,t=(zh:string,en:string)=>l?en:zh;
  const [s,setRoom]=useState(defaults),[id,select]=useState(""),[mark,setMark]=useState<Mark>("");
  const [tab,setTab]=useState<Tab>("task"),[camera,setCamera]=useState<Camera>("orbit");
  const [surface,setSurface]=useState<"flat"|"3d"|"wait"|"failed">("wait");
  const [clock,seek]=useState(0),[running,run]=useState(false),[rate,setRate]=useState(1);
  const [dialog,show]=useState(false),[service,connect]=useState<Service>(),[busy,work]=useState(false);
  const [expanded,expand]=useState(false),[note,notify]=useState(""),[saved,save]=useState<Room>();
  const [cache,remember]=useState<Record<number,Replay>>({}),[failed,fail]=useState(-1),[result,record]=useState<Replay>();
  const [previous,undo]=useState<Room>();
  const host=useRef<HTMLDivElement>(null),stage=useRef<Stage|null>(null),file=useRef<HTMLInputElement>(null);
  const pending=useRef<AbortController|null>(null),stamp=useRef(0);
  const route=useMemo(()=>plan(s),[s]);
  const idx=useMemo(()=>scenes.findIndex(a=>same(s,a.data)),[s]);
  const replay=result??cache[idx];
  const waiting=idx!==-1&&!replay&&failed!==idx;
  const length=span(route);
  const total=replay?replay.dt*(replay.frames.length-1):length/s.speed;
  const b=s.items.find(o=>o.id===id);
  const log=useMemo(()=>contactLog(replay),[replay]);
  const frame=replay?.frames[Math.min(replay.frames.length-1,Math.round(clock/replay.dt))];
  const position=frame?.q??sample(route.length?route:[s.start],clock*s.speed).p;
  const done=clock>0&&clock>=total;
  const blocked=!route.length;
  const feedback=done&&replay?states[replay.status][l]:running?t("行走中","Walking"):done?t("预演结束","Preview ended"):clock?t("已暂停","Paused"):t("待机","Ready");

  function stop(){run(false);seek(0);}
  function bringIntoView(){
    if(window.innerWidth<=900&&!expanded)host.current?.scrollIntoView({block:"center"});
  }
  function endJob(){pending.current?.abort();pending.current=null;work(false);}
  function change(next:Room,r?:Replay,group=false){
    if(group&&same(s,next))return;
    const now=performance.now();
    if(!group||stamp.current===0||now-stamp.current>380)undo(s);
    stamp.current=group?now:0;
    endJob();stop();notify("");record(r);setRoom(next);
  }
  function pick(key:string){
    const task=key==="start"||key==="goal";
    setMark("");select(task?"":key);setTab(task?"task":"objects");
  }
  function drag(key:string,p:Point){
    const n=move(s,key,p);
    const item=n.items.find(x=>x.id===key);
    if(item&&n.items.some(x=>x!==item&&overlap(x,item)))return notify(t("物体不能重叠。","Objects may not overlap."));
    change(n,undefined,true);
  }
  const onDrag=useEffectEvent(drag);
  const onPick=useEffectEvent(pick);
  useEffect(()=>{
    let active=true;
    import("./viewport").then(({Stage})=>{
      if(!active||!host.current)return;
      const v=stage.current=new Stage(host.current,{pick:key=>onPick(key),drag:(key,p)=>onDrag(key,p),orbit:()=>setCamera("orbit")});
      setSurface(v.flat?"flat":"3d");
    }).catch(()=>{if(active)setSurface("failed");});
    try {
      const data=localStorage.getItem(storeKey);
      if(data)Promise.resolve(readRoom(JSON.parse(data))).then(a=>{if(active)save(a);});
    }catch{}
    return ()=>{active=false;stage.current?.destroy();stage.current=null;pending.current?.abort();};
  },[]);
  useEffect(()=>{
    if(!waiting)return;
    const ctl=new AbortController();
    loadDemo(idx,s,ctl.signal).then(data=>{if(!ctl.signal.aborted)remember(prev=>({...prev,[idx]:data}));})
      .catch(()=>{if(!ctl.signal.aborted)fail(idx);});
    return ()=>ctl.abort();
  },[waiting,idx,s]);
  useEffect(()=>{
    if(idx!==-1)return;
    const h=setTimeout(()=>{try{localStorage.setItem(storeKey,JSON.stringify(s));save(s);}catch{}},450);
    return ()=>clearTimeout(h);
  },[s,idx]);
  useEffect(()=>{stage.current?.load(s,replay?.path??route);},[s,route,surface,replay]);
  useEffect(()=>{stage.current?.select(tab==="objects"?id:"",mark);},[tab,id,mark,surface]);
  useEffect(()=>{stage.current?.playhead(clock,replay);},[clock,replay,surface,s]);
  useEffect(()=>{
    if(!running)return;
    let last=performance.now(),animation=0;
    function tick(now:number){
      const dt=Math.min((now-last)/1000,.2)*rate;last=now;
      seek(v=>Math.min(v+dt,total));animation=requestAnimationFrame(tick);
    }
    animation=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(animation);
  },[running,rate,total]);
  useEffect(()=>{if(done&&running){const f=requestAnimationFrame(()=>run(false));return ()=>cancelAnimationFrame(f);}},[done,running]);
  useEffect(()=>{
    if(!note)return;
    const h=setTimeout(()=>notify(""),4500);
    return ()=>clearTimeout(h);
  },[note]);
  useEffect(()=>{
    const handler=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!dialog){setMark("");expand(false);}};
    window.addEventListener("keydown",handler);return ()=>window.removeEventListener("keydown",handler);
  },[dialog]);
  function view(v:Camera){stage.current?.setView(v);setCamera(v);}
  function replace(next:Room,r?:Replay){
    change(next,r);select("");setMark("");setTab("task");view("orbit");
  }
  function update(p:Partial<Item>){
    if(!b)return;
    const item={...b,...p};
    const next={...s,items:s.items.map(o=>o===b?item:o)};
    item.position=bound(next,b.id,item.position);
    if(!inside(item,next)||s.items.some(o=>o!==b&&overlap(o,item)))return notify(t("空间不足，请先移动物体。","Not enough space. Move the object first."));
    change(next,undefined,true);
  }
  function insert(k:Kind,src?:Item){
    const item=add(s,k,src);
    if(!item)return notify(t("没有足够的空位。","No free space."));
    change({...s,items:[...s.items,item]});pick(item.id);
  }
  function resize(axis:number,value:number){
    const next={...s,room:s.room.map((v,i)=>i===axis?value:v) as Point};
    if(s.items.some(o=>!inside(o,next)))return notify(t("请先移动靠墙的物体。","Move furniture away from the wall first."));
    change({...next,start:bound(next,"start",s.start),goal:bound(next,"goal",s.goal)});
  }
  async function read(input:File){
    try{
      if(input.size>25e6)throw Error();
      const data=JSON.parse(await input.text());
      if(data.schema==="physim/duck/1")replace(readRoom(data));
      else{const r=readReplay(data);replace(r.scene,r);}
    }catch{notify(t("请选择有效的 MicroDuck 房间或回放文件。","Choose a valid MicroDuck scene or replay."));}
  }
  async function solve(){
    if(!service){show(true);return;}
    stop();setMark("");work(true);notify("");
    const ctl=pending.current=new AbortController();
    const timeout=setTimeout(()=>ctl.abort(),180000);
    try{
      const data=await compute(service,s,ctl.signal);
      if(pending.current===ctl){record(data);bringIntoView();run(true);}
    }catch(e){
      if(pending.current===ctl)notify(e instanceof Error&&e.message==="queue"?t("队列已满，稍后重试。","Queue full. Try again."):t("计算未完成，请检查后端终端或重新连接。","Check the backend terminal or reconnect."));
    }finally{
      clearTimeout(timeout);
      if(pending.current===ctl){pending.current=null;work(false);}
    }
  }
  function play(){
    if(!running)bringIntoView();
    setMark("");
    if(done)seek(0);
    run(!running);
  }
  const modes=[["task",t("行走任务","Walk")],["objects",t("家具","Furniture")],["room",t("房间","Room")]] as const;
  const modeText=busy?t("正在计算…","Computing…"):waiting?t("读取轨迹…","Loading…"):replay?result?t("物理回放","Replay"):t("MuJoCo 回放","MuJoCo replay"):t("路线预演","Route only");
  const noPlay=blocked||busy||waiting||surface==="wait"||surface==="failed";
  const canRestore=!!saved&&idx!==-1;
  return <main className="dr" id="top">
    <div className="dr-head dr-between">
      <div className="dr-brand"><h1>Phy<span>Sim</span></h1><h2>MicroDuck <span>{t("室内行走","Indoor walk")}</span></h2></div>
      <div className="dr-tools">
        <a href="/physim/bodies/"><Glyph n="box"/>{t("刚柔体实验","Body lab")}</a>
        <Icon icon="upload" label={t("导入","Import")} action={()=>file.current?.click()}>{t("导入","Import")}</Icon>
        <input hidden type="file" ref={file} accept=".json" onChange={e=>{const f=e.target.files?.[0];if(f)read(f);e.target.value="";}}/>
        <Icon icon="save" label={t("导出场景","Export scene")} action={()=>download(s)}>{t("导出场景","Export scene")}</Icon>
        <button className="dr-connect" onClick={()=>show(true)}><i className={service?"online":""}/>{service?t("已连接","Connected"):t("仿真后端","Backend")}</button>
      </div>
    </div>
    <div className="dr-work">
      <section className={"dr-left"+(expanded?" dr-full":"")} aria-label="MicroDuck">
        <div className="dr-view">
          <div className="dr-host" ref={host}/>
          <div className="dr-top dr-between">
            <div className="dr-tabs">{surface==="flat"?<span>{t("平面视图","Floor plan")}</span>:(Object.keys(views) as Camera[]).map(v=>
              <button key={v} value={v} aria-pressed={camera===v} onClick={e=>view(e.currentTarget.value as Camera)}>{views[v][l]}</button>)}</div>
            <div className="dr-zoom">
              <button aria-label={t("缩小","Zoom out")} onClick={()=>stage.current?.zoom(.82)}>−</button>
              <Icon icon="plus" label={t("放大","Zoom in")} action={()=>stage.current?.zoom(1/.82)}/>
              <Icon icon="fit" label={t("重置视角","Fit")} action={()=>view("orbit")}/>
              <Icon icon={expanded?"shrink":"expand"} label={t("切换全屏","Toggle fullscreen")} action={()=>expand(!expanded)}/>
            </div>
          </div>
          {surface==="wait"&&<div className="dr-load">{t("正在搭建房间…","Setting up the room…")}</div>}
          {surface==="failed"&&<div className="dr-load">{t("场景加载失败，请刷新。","Reload to retry.")}</div>}
          {(note||blocked||mark)&&<button className="dr-note" role="status" onClick={()=>{notify("");setMark("");}}>{note||(mark?
            mark==="start"?t("点地面放置起点 A","Click to place A"):t("点地面放置终点 B","Click to place B"):t("路线不通，请移动端点或家具。","No clear route. Move an endpoint or object."))}
            {(note||mark)&&<Glyph n="close"/>}</button>}
          <div className="dr-guide dr-between">
            <span>{clock>0?t("回到起点后可拖动物体","Reset to drag objects"):surface==="flat"?t("拖动家具或端点","Drag objects or endpoints"):t("拖动空白处旋转 · 滚轮缩放 · 拖动物体摆放","Drag to orbit · Scroll to zoom · Drag objects to move")}</span>
            <b>{s.room[0]} × {s.room[1]} m</b>
          </div>
        </div>
        <div className="dr-deck">
          <div className="dr-transport">
            <button className="dr-play" aria-label={running?t("暂停","Pause"):t("播放","Play")} disabled={noPlay} onClick={play}><Glyph n={running?"pause":"play"}/></button>
            <Icon icon="reset" label={t("回到起点","Reset")} action={stop}/>
            <div className="dr-track">
              <input type="range" aria-label={t("时间轴","Timeline")} value={clock} step="any" max={total||1} min={0} disabled={noPlay} onChange={e=>{run(false);seek(+e.target.value);setMark("");}}/>
              {log.map(([key,at])=><i key={key} style={{left:(100*at/total)+"%"}}/>)}
            </div>
            <output>{clock.toFixed(2)} <span>/ {total.toFixed(2)} s</span></output>
            <select aria-label={t("播放速度","Playback speed")} value={rate} onChange={e=>setRate(+e.target.value)}>
              {[.25,.5,1,1.5,2,4].map(v=><option key={v} value={v}>{v}×</option>)}</select>
          </div>
          <div className="dr-stats">
            <span className="dr-source"><i className={replay?"online":""}/>{modeText}</span>
            <div>{t("状态","Status")} <b>{blocked?t("无路径","No route"):feedback}</b></div>
            <div>{t("距终点","To goal")} <b>{distance(position,s.goal).toFixed(2)} m</b></div>
            <div>{t("已接触物体","Touched")} <b>{replay?log.filter(([,at])=>at<=clock).length:"—"}</b></div>
            {replay&&<Icon icon="save" label={t("导出回放","Save replay")} action={()=>download(replay)}>{t("导出回放","Save replay")}</Icon>}
          </div>
        </div>
      </section>
      <aside className="dr-side">
        <div className="dr-tabs dr-menu">{modes.map(([key,title])=>
          <button key={key} aria-pressed={key===tab} onClick={()=>{setMark("");setTab(key);}}>{title}</button>)}</div>
        <div className="dr-scroll" key={tab}>
          {tab==="task"&&<>
            <div className="dr-between"><h3>{t("场景","Scene")}</h3>
              <button className="dr-undo" disabled={!previous} onClick={()=>{if(previous)replace(previous);}}><Glyph n="reset"/>{t("撤销","Undo")}</button></div>
            <select className="dr-scenes" aria-label={t("场景","Scene")} value={idx} onChange={e=>{
              const k=+e.target.value;if(k>=0)replace(scenes[k].data);else if(saved)replace(saved);
            }}>
              {idx===-1&&<option value={-1}>{t("自定义房间","Custom room")}</option>}
              {scenes.map((p,i)=><option key={i} value={i}>{p.title[l]}</option>)}
              {canRestore&&<option value={-2}>{t("恢复上次编辑","Restore last edit")}</option>}
            </select>
            <div className="dr-points">{(["start","goal"] as const).map((k,i)=>
              <section key={k}><div className="dr-between">
                <h3><i>{i?"B":"A"}</i>{i?t("终点","Goal"):t("起点","Start")}</h3>
                <button aria-pressed={mark===k} onClick={()=>{stop();if(camera==="follow")view("top");if(mark!==k)bringIntoView();setMark(mark===k?"":k);}}>
                  <Glyph n="fit"/>{mark===k?t("取消","Cancel"):t("地图选点","Place")}</button>
              </div><XY p={s[k]} update={p=>drag(k,p)}/></section>)}</div>
            <Range label={t("目标步速","Target speed")} min={.12} max={.3} unit=" m/s" v={s.speed} update={speed=>change({...s,speed},undefined,true)}/>
            <div className="dr-info dr-between">{t("规划路程","Planned distance")}<b>{blocked?"—":length.toFixed(2)+" m"}</b></div>
            {log.map(([key,at])=>{
              const o=s.items.find(i=>i.id===key)!;
              return <button key={key} className="dr-jump" onClick={()=>{run(false);setMark("");seek(at);bringIntoView();if(surface==="3d")view("follow");}}>
                <i/>{t("首次接触","First contact")} · {names[o.kind][l]}<b>{at.toFixed(2)} s</b><Glyph n="arrow"/></button>;
            })}
            {!replay&&!waiting&&<p>{t("路线预演不计算碰撞。连接后端后可模拟步态和物体接触。","Route preview omits collisions. Connect the backend to simulate gait and contacts.")}</p>}
          </>}
          {tab==="objects"&&<Furniture {...{t,l,b,insert,update,select}} items={s.items} remove={()=>{change({...s,items:s.items.filter(o=>o!==b)});select("");}}/>}
          {tab==="room"&&<>
            <h3>{t("房间尺寸","Room dimensions")} · m</h3>
            <div className="dr-row">{s.room.map((n,i)=><Num key={i} n={n} label={i?t("深","D"):t("宽","W")} min={2.4} max={8} step={.1} update={v=>resize(i,v)}/>)}</div>
            <Range label={t("地面摩擦系数","Floor friction")} min={.05} max={1.5} v={s.floorFriction} update={floorFriction=>change({...s,floorFriction},undefined,true)}/>
            <p>{t("房间中心为原点。俯视时，X 向右，Y 向上。每条边可在 2.4 到 8 米之间调整。","The origin is at the centre. In top view, X points right and Y points up. Each side can span 2.4–8 m.")}</p>
            <h3>{t("分隔空间","Floor plan")}</h3>
            <button className="dr-outline" onClick={()=>insert("wall")}><Glyph n="plus"/>{t("添加隔墙","Add a wall")}</button>
            <p>{t("拖动隔墙改变布局。在「家具」里调整长度、厚度和旋转角度。","Drag partitions into place. Use Furniture to set length, thickness and angle.")}</p>
            <button className="dr-outline" disabled={!s.items.length} onClick={()=>{change({...s,items:[]});select("");}}>{t("清空家具与隔墙","Clear objects and walls")}</button>
          </>}
        </div>
        <div className="dr-bottom">
          {busy?<button className="dr-primary" onClick={endJob}>{t("停止等待","Stop waiting")}</button>:
          service?<button className="dr-primary" disabled={blocked} onClick={solve}><Glyph n="play"/>{t("运行仿真","Run simulation")}</button>:
          replay||waiting?<button className="dr-primary" disabled={noPlay} onClick={play}><Glyph n={running?"pause":"play"}/>{running?t("暂停回放","Pause replay"):done?t("重新播放","Play again"):t("播放仿真","Play simulation")}</button>:
          <><button className="dr-secondary" onClick={play} disabled={noPlay}>{running?t("暂停","Pause"):t("路线预演","Preview")}</button>
          <button className="dr-primary" onClick={()=>show(true)}>{t("连接后端","Connect")}</button></>}
        </div>
      </aside>
    </div>
    {dialog&&<Connect service={service} t={t} finish={v=>{if(!v)endJob();connect(v);show(false);}}/>}
  </main>;
}
