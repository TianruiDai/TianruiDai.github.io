"use client";
import Link from "next/link";
import {useState,useRef,useEffect,useEffectEvent,useMemo,type CSSProperties} from "react";
import {useLanguage} from "@/components/Language";
import {Glyph} from "../icons";
import {ThemeToggle} from "@/components/ThemeToggle";
import {Furniture,Icon,Num,Range,XY} from "./controls";
import {add,bound,distance,extent,ground,inside,move,names,overlap,plan,readReplay,readRoom,same,sample,scenes,span,type Item,type Kind,type Point,type Room,type Replay} from "./model";
import {compute} from "./backend";
import {aiPlan} from "./planner";
import {DoorSettings,StairSettings} from "./architecture";
import {placeDoor,sealDoor,fitDoor} from "./doors";
import {stairCourse,sizeHome} from "./partitions";
import {FloorPlan} from "./floorplan";
import {PlannerDialog} from "./dialogs";
import type {RemoteRoute} from "./external";
import type {Camera,Stage} from "./viewport";

const homeScene=scenes[7].data;
const storeKey="physim-microduck-room-1";
const states={arrived:["已抵达","Arrived"],fallen:["已跌倒","Fell"],timeout:["已超时","Timed out"],blocked:["受阻","Blocked"]};
const views={orbit:["3D","3D"],top:["俯视","Top"],follow:["跟随","Duck cam"]};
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
  const {language,changeLanguage}=useLanguage();
  const l=language==="zh"?0:1,t=(zh:string,en:string)=>l?en:zh;
  const [s,setRoom]=useState(homeScene),[id,select]=useState(""),[mark,setMark]=useState<Mark>("");
  const [tab,setTab]=useState<Tab>("task"),[camera,setCamera]=useState<Camera>("orbit");
  const [surface,setSurface]=useState<"flat"|"3d"|"wait"|"failed">("wait");
  const [clock,seek]=useState(0),[running,run]=useState(false),[rate,setRate]=useState(1);
  const [assist,setAssist]=useState(true),[busy,work]=useState(false),[seconds,progress]=useState(-1);
  const [expanded,expand]=useState(false),[note,notify]=useState(""),[saved,save]=useState<Room>();
  const [replay,record]=useState<Replay>();
  const [tool,setTool]=useState<"wall"|"door"|"stairs">("wall");
  const [panel,open]=useState<"model"|"floor">();
  const [remote,setRemote]=useState<RemoteRoute>();
  const [initial,remember]=useState(homeScene);
  const design=t("设计户型","Floor plan");
  const [previous,undo]=useState<Room>();
  const host=useRef<HTMLDivElement>(null),stage=useRef<Stage|null>(null),file=useRef<HTMLInputElement>(null);
  const portrait=useRef<HTMLCanvasElement>(null),menu=useRef<HTMLDetailsElement>(null);
  const pending=useRef<AbortController|null>(null),stamp=useRef(0);
  const route=useMemo(()=>remote?.path??(assist?aiPlan(s):plan(s)),[assist,s,remote]);
  const idx=useMemo(()=>scenes.findIndex(a=>same(s,a.data)),[s]);
  const fallAt=replay?.fallFrame===undefined?undefined:replay.fallFrame*replay.dt;
  const fallText=t("摔倒","Fall")+(fallAt===undefined?"":" · "+fallAt.toFixed(2)+" s");
  const length=span(route);
  const total=replay?replay.dt*(replay.frames.length-1):length/s.speed;
  const b=s.items.find(o=>o.id===id);
  const log=useMemo(()=>contactLog(replay),[replay]);
  const frame=replay?.frames[Math.min(replay.frames.length-1,Math.round(clock/replay.dt))];
  const position=frame?.q??sample(route.length?route:[s.start],clock*s.speed).p;
  const done=clock>0&&clock>=total;
  const blocked=!replay&&!route.length;
  const feedback=done&&replay?states[replay.status][l]:distance(position,s.goal).toFixed(2)+" m";

  function stop(){endJob();run(false);seek(0);}
  function reset(){
    stop();setMark("");record(undefined);progress(-1);notify("");select("");stage.current?.reset();
  }
  function show(panel:"floor"|"model",drawing:"wall"|"door"|"stairs"="wall"){
    setTool(drawing);
    endJob();run(false);setMark("");notify("");open(panel);
  }
  function bringIntoView(){
    if(window.innerWidth<=800&&!expanded)host.current?.scrollIntoView({block:"center"});
  }
  function endJob(){pending.current?.abort();pending.current=null;work(false);}
  function change(next:Room,r?:Replay,group=false){
    if(group&&same(s,next))return;
    const now=performance.now();
    if(!group||stamp.current===0||now-stamp.current>380)undo(s);
    stamp.current=group?now:0;
    stop();setRemote(undefined);open(undefined);record(r);setRoom(next);
    notify(remote&&!r?t("布局已改，切回本地规划。","Layout changed. Local routing restored."):"");
  }
  function pick(key:string){
    const task=key==="start"||key==="goal";
    setMark("");select(task?"":key);setTab(task?"task":"objects");
  }
  function drag(key:string,p:Point){
    const door=s.items.find(o=>o.kind==="door"&&o.id===key);
    if(door){
      const next=placeDoor(s,p,door.size[0],key);
      if(next)change(next,undefined,true);
      return;
    }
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
      const v=stage.current=new Stage(host.current,{pick:key=>onPick(key),drag:(key,p)=>onDrag(key,p),orbit:()=>setCamera("orbit")},portrait.current);
      setSurface(v.flat?"flat":"3d");
    }).catch(()=>{if(active)setSurface("failed");});
    try {
      const data=localStorage.getItem(storeKey);
      if(data)Promise.resolve(readRoom(JSON.parse(data))).then(a=>{if(active)save(a);});
    }catch{}
    return ()=>{active=false;stage.current?.destroy();stage.current=null;pending.current?.abort();};
  },[]);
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
    function away(e:Event){
      if(menu.current&&!menu.current.contains(e.target as Node))menu.current.open=false;
    }
    const handler=(e:KeyboardEvent)=>{
      if(e.key!=="Escape"||document.querySelector(".dr-sheet[open]"))return;
      if(menu.current?.open){menu.current.open=false;return;}
      setMark("");expand(false);
    };
    document.addEventListener("pointerdown",away);document.addEventListener("focusin",away);
    window.addEventListener("keydown",handler);
    return ()=>{document.removeEventListener("pointerdown",away);document.removeEventListener("focusin",away);window.removeEventListener("keydown",handler);};
  },[]);
  function view(v:Camera){if(v==="follow")setMark("");stage.current?.setView(v);setCamera(v);}
  function replace(next:Room,r?:Replay){
    change(next,r);select("");setMark("");setTab("task");view("orbit");
    if(r)setAssist(JSON.stringify(aiPlan(next))===JSON.stringify(r.path));
    else if(scenes.some(p=>p.data===next))setAssist(next!==scenes[2].data&&next!==scenes[4].data);
  }
  function chooseAI(value:boolean){
    if(value===assist&&!remote)return;
    setRemote(undefined);
    stop();notify("");setMark("");record(undefined);setAssist(value);
  }
  function update(p:Partial<Item>){
    if(!b)return;
    if(b.kind==="door"&&p.size){
      const fitted=fitDoor(s,b.id,p.size[0]);
      if(fitted)change(fitted,undefined,true);
      else notify(t("墙段长度不足","Not enough wall space"));
      return;
    }
    const item={...b,...p};
    const next={...s,items:s.items.map(o=>o===b?item:o)};
    item.position=bound(next,b.id,item.position);
    if(!inside(item,next)||s.items.some(o=>o!==b&&overlap(o,item)))return notify(t("空间不足，请先移动物体。","Not enough space. Move the object first."));
    try{readRoom(next);}catch{return notify(t("请调整楼梯尺寸","Check stair dimensions"));}
    change(next,undefined,true);
  }
  function stairs(item:Item,down:boolean){
    const next=stairCourse(s,item,down);
    if(!next)return notify(t("请在梯口留出空间","Leave space at the foot of the stairs"));
    change(next);pick("start");bringIntoView();
  }
  function insert(k:Kind,src?:Item){
    if(k==="door")return show("floor","door");
    const item=add(s,k,src);
    if(!item)return notify(t("没有足够的空位。","No free space."));
    change({...s,items:[...s.items,item]});pick(item.id);
  }
  function resize(axis:number,value:number){
    const next=sizeHome(s,axis,value);
    if(!next)return notify(t("请先移动靠墙的物体。","Move furniture away from the wall first."));
    change(next);
  }
  async function read(input:File){
    try{
      if(input.size>80e6)throw Error();
      const data=JSON.parse(await input.text());
      if(data.schema==="physim/duck/1"){const next=readRoom(data);remember(next);replace(next);}
      else{const r=readReplay(data);remember(r.scene);replace(r.scene,r);}
    }catch{notify(t("请选择有效的 MicroDuck 房间或回放文件。","Choose a valid MicroDuck scene or replay."));}
  }
  async function solve(){
    if(busy||!route.length)return;
    stop();setMark("");work(true);notify("");progress(-1);
    const ctl=pending.current=new AbortController();
    const timeout=setTimeout(()=>ctl.abort(),180000);
    try{
      const data=await compute(s,route,ctl.signal,at=>{if(pending.current===ctl)progress(at);});
      if(pending.current===ctl){record(data);run(true);}
    }catch{
      if(pending.current===ctl)notify(t("仿真失败，请检查网络或换用支持 WebAssembly 的浏览器。","Simulation failed. Check the connection and WebAssembly support."));
    }finally{
      clearTimeout(timeout);
      if(pending.current===ctl){pending.current=null;work(false);}
    }
  }
  function play(){
    if(busy){endJob();return;}
    if(!running)bringIntoView();
    setMark("");
    if(!replay){void solve();return;}
    if(done)seek(0);
    run(!running);
  }
  function jump(at:number){
    run(false);setMark("");seek(at);bringIntoView();
  }
  function restore(){if(previous)replace(previous);}
  const modes=[["task",t("路线","Route")],["objects",t("家具","Furniture")],["room",t("户型","Home")]] as const;
  const modeText=fallAt!==undefined&&clock>=fallAt?t("已摔倒","Fallen"):busy?(seconds<0?t("加载引擎…","Loading…"):t("仿真中","Simulating")):replay?t("物理回放","Replay"):t("本地仿真","On device");
  const noPlay=blocked||surface==="wait"||surface==="failed";
  const canRestore=!!saved&&idx!==-1;
  const ramps=s.items.filter(b=>b.kind==="stairs");
  const levels=[ground(s,s.start),ground(s,s.goal)];
  const sceneName=idx===-1?t("自定义","Custom"):scenes[idx].title[l];
  const home=t("返回主页","Home"),more=t("更多","More");
  const toggleView=t("切换全屏","Toggle fullscreen");
  const togglePlay=busy?t("取消仿真","Cancel simulation"):!replay?t("运行仿真","Simulate"):running?t("暂停","Pause"):done?t("重播","Replay"):t("播放","Play");
  return <main className={"dr"+(expanded?" dr-full":"")} id="top">
    <header className="dr-head">
      <div className="dr-brand">
        <Link href="/" prefetch={false} title={home} aria-label={home}><Glyph n="back"/></Link>
        <h1>Duck<span>Walk</span></h1>
        <label className="dr-scene">
          <Glyph n="home"/><span>{sceneName}</span><Glyph n="chevron"/>
          <select className="dr-scenes" aria-label={t("场景","Scene")} value={idx} onChange={e=>{
            const k=+e.target.value;const room=k>=0?scenes[k].data:saved;if(room){remember(room);replace(room);}
          }}>
            {idx===-1&&<option value={-1}>{t("自定义","Custom")}</option>}
            {[7,6,5,0,4,2,1,3].map(i=><option key={i} value={i}>{scenes[i].title[l]}</option>)}
            {canRestore&&<option value={-2}>{t("上次编辑","Last edit")}</option>}
          </select>
        </label>
        <button aria-label={design} title={design} className="dr-design" onClick={()=>show("floor")}><Glyph n="plan"/><span>{design}</span></button>
      </div>
      <div className="dr-tools">
        <Icon icon="undo" label={t("撤销","Undo")} action={restore} disabled={!previous}/>
        <div className="dr-prefs">
          <button className="language-toggle" onClick={()=>changeLanguage(l?"zh":"en")}>{l?"中文":"EN"}</button>
          <ThemeToggle/>
        </div>
        <details ref={menu} className="dr-more">
          <summary title={more} aria-label={more}><Glyph n="menu"/></summary>
          <div className="dr-options" onClick={e=>{if(menu.current&&(e.target as HTMLElement).closest("button"))menu.current.open=false;}}>
            <Icon icon="reset" label={t("还原初始场景","Restore original")} action={()=>replace(initial)}>{t("还原初始场景","Restore original")}</Icon>
            <Icon icon="upload" label={t("导入","Import")} action={()=>file.current?.click()}>{t("导入","Import")}</Icon>
            <Icon icon="save" label={t("导出场景","Export scene")} action={()=>download(s)}>{t("导出场景","Export scene")}</Icon>
            {replay&&<Icon icon="save" label={t("导出回放","Save replay")} action={()=>download(replay)}>{t("导出回放","Save replay")}</Icon>}
            <a href="/walk/NOTICE.txt" target="_blank" rel="noreferrer"><Glyph n="info"/>{t("模型与许可","Model credits")}</a>
            <div className="dr-compact">
              <Icon icon="undo" label={t("撤销","Undo")} action={restore} disabled={!previous}>{t("撤销","Undo")}</Icon>
              <button className="language-toggle" onClick={()=>changeLanguage(l?"zh":"en")}><Glyph n="earth"/>{l?"中文":"English"}</button>
              <ThemeToggle/>
            </div>
          </div>
        </details>
        <input hidden type="file" ref={file} accept=".json" onChange={e=>{const f=e.target.files?.[0];if(f)read(f);e.target.value="";}}/>
      </div>
    </header>
    <div className="dr-work">
      <section className="dr-left" aria-label="MicroDuck">
        <div className={"dr-view"+(camera==="follow"?" dr-follow":"")}>
          <div className="dr-host" ref={host}/>
          <div className="dr-top">
            {surface!=="flat"&&<div className="dr-tabs dr-cameras">{(Object.keys(views) as Camera[]).map(v=>
              <button key={v} value={v} title={v==="follow"?t("头部摄像头 · 第一视角","First-person head camera"):views[v][l]} aria-pressed={camera===v} onClick={e=>view(e.currentTarget.value as Camera)}>
                <Glyph n={v==="orbit"?"box":v==="top"?"plan":"camera"}/>{views[v][l]}</button>)}</div>}
            {expanded&&<span className="dr-mode" role="status">{modeText}</span>}
          </div>
          <div className="dr-zoom">
            <Icon icon="plus" label={t("放大","Zoom in")} action={()=>stage.current?.zoom(1/.82)}/>
            <Icon icon="minus" label={t("缩小","Zoom out")} action={()=>stage.current?.zoom(.82)}/>
            <Icon icon="fit" label={t("重置视角","Fit")} action={()=>view("orbit")}/>
          </div>
          {surface==="wait"&&<div className="dr-load" role="status">{t("加载中…","Loading…")}</div>}
          {surface==="failed"&&<div className="dr-load">{t("加载失败，请刷新。","Reload to retry.")}</div>}
          {(note||blocked||mark)&&<div className="dr-note" role="status">{note||(mark?
            mark==="start"?t("点选起点 A","Place A"):t("点选终点 B","Place B"):t("路径受阻，请调整位置","Route blocked. Move objects or endpoints."))}
            {(note||mark)&&<Icon icon="close" label={t("取消","Cancel")} action={()=>{notify("");setMark("");}}/>}</div>}
        </div>
        <div className="dr-transport">
          <button className={"dr-play"+(!replay?" dr-run":"")} aria-label={togglePlay} title={togglePlay} disabled={noPlay} onClick={play}>
            <Glyph n={busy?"close":running?"pause":"play"}/>{!replay&&<span>{busy?t("取消","Cancel"):togglePlay}</span>}
          </button>
          <button className="dr-reset" aria-label={t("重置","Reset")} title={t("重置仿真，保留布局","Reset simulation, keep the layout")} onClick={reset}>
            <Glyph n="reset"/><span>{t("重置","Reset")}</span>
          </button>
          <div className={"dr-track"+(busy?" dr-computing":"")}>
            <input type="range" aria-label={t("时间轴","Timeline")} value={clock} step="any" max={total||1} min={0} disabled={noPlay||!replay}
              style={{"--fill":(total?clock/total*100:0)+"%"} as CSSProperties}
              onChange={e=>{run(false);seek(+e.target.value);setMark("");}}/>
            {log.map(([key,at])=>{
              const item=s.items.find(i=>i.id===key)!;
              const text=t("首次接触","First contact")+" · "+names[item.kind][l]+" "+at.toFixed(2)+" s";
              return <button key={key} className="dr-cue" aria-label={text} title={text} style={{left:(100*at/total)+"%"}} onClick={()=>jump(at)}/>;
            })}
            {fallAt!==undefined&&<button className="dr-cue dr-fall" aria-label={fallText} title={fallText} style={{left:(100*fallAt/total)+"%"}} onClick={()=>jump(fallAt)}/>}
          </div>
          <output title={replay||busy?t("仿真时间","Simulation time"):t("规划路程","Path length")}>{replay?<>{clock.toFixed(2)} <span>/ {total.toFixed(2)} s</span></>:
            busy?seconds<0?t("加载中…","Loading…"):seconds.toFixed(1)+" s":blocked?"—":length.toFixed(2)+" m"}</output>
          <select aria-label={t("倍速","Playback speed")} value={rate} onChange={e=>setRate(+e.target.value)}>
            {[.25,.5,1,1.5,2,4].map(v=><option key={v} value={v}>{v}×</option>)}</select>
          <Icon icon={expanded?"shrink":"expand"} label={toggleView} action={()=>expand(!expanded)}/>
        </div>
      </section>
      <aside className={"dr-side"+(tab!=="task"?" dr-editing":"")}>
        <button className={"dr-monitor"+(surface==="flat"?" dr-flat":"")} disabled={surface!=="3d"}
          title={camera==="follow"?t("全景","Overview"):t("头部摄像头","Duck cam")} onClick={()=>{view(camera==="follow"?"orbit":"follow");bringIntoView();}}>
          <div className="dr-id"><strong>MicroDuck</strong><span role="status"><i className={replay?"online":""}/>{modeText}</span></div>
          <canvas ref={portrait} aria-hidden="true"/>
          <div className="dr-distance" title={t("距终点","Distance to goal")}><Glyph n="flag"/>{blocked?"—":feedback}</div>
          <span className="dr-monitor-icon"><Glyph n={camera==="follow"?"shrink":"expand"}/></span>
        </button>
        <div className="dr-tabs dr-menu">{modes.map(([key,title])=>
          <button key={key} aria-pressed={key===tab} onClick={()=>{setMark("");setTab(key);}}>
            <Glyph n={key==="task"?"route":key==="objects"?"chair":"plan"}/>{title}</button>)}</div>
        <div className="dr-scroll" key={tab}>
          {tab==="task"&&<>
            <div className="dr-plan" role="group" aria-label={t("路线规划","Route planning")}>
              <button aria-pressed={!remote&&assist} onClick={()=>chooseAI(true)} title={t("优先绕开小球和木箱","Prefer paths avoiding movable objects")}>
                <Glyph n="spark"/>{t("AI 避障","AI avoidance")}</button>
              <button aria-pressed={!remote&&!assist} onClick={()=>chooseAI(false)} title={t("允许接触轻物","Allow contact with light objects")}>
                <Glyph n="route"/>{t("最短路线","Shortest")}</button>
              <button aria-pressed={!!remote} onClick={()=>show("model")} title={t("连接外部 API","Connect a model API")}>
                <Glyph n="backend"/>{t("大模型","LLM")}</button>
            </div>
            {remote&&<button className="dr-remote" onClick={()=>show("model")}><i/>{remote.mode==="direct"?t("允许碰撞","Contact allowed"):t("绕开物体","Avoid objects")}<span>{t("重新规划","Replan")}</span><Glyph n="arrow"/></button>}
            <div className="dr-points">{(["start","goal"] as const).map((k,i)=>{
              const label=i?t("终点","Goal"):t("起点","Start");
              const place=mark===k?t("取消","Cancel"):t("点选","Place ")+label;
              return <section key={k} aria-label={label}>
                <i title={label}>{i?"B":"A"}</i>
                <XY p={s[k]} update={p=>drag(k,p)}/>
                <button title={place} aria-label={place} aria-pressed={mark===k} onClick={()=>{
                  stop();if(camera==="follow")view("top");if(mark!==k)bringIntoView();setMark(mark===k?"":k);
                }}><Glyph n="target"/></button>
              </section>;
            })}</div>
            <Range label={t("步速","Speed")} min={.12} max={.3} unit=" m/s" v={s.speed} update={speed=>change({...s,speed},undefined,true)}/>
            {ramps.length===1&&!levels.some(z=>z>0)&&<div className="dr-fast">
              <button title={t("编辑楼梯","Edit stairs")} onClick={()=>pick(ramps[0].id)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 20H22V4H17V8H12V12H7V16H2Z"/></svg>
                +{+(ramps[0].size[2]*100).toFixed(2)} cm
              </button>
              <button aria-label={t("上楼","Climb")} onClick={()=>stairs(ramps[0],false)}>{t("上楼","Climb")} ↗</button>
              <button aria-label={t("下楼","Descend")} onClick={()=>stairs(ramps[0],true)}>{t("下楼","Descend")} ↘</button>
            </div>}
            {levels.some(z=>z>0)&&<div className="dr-levels">
              <span>A +{+(levels[0]*100).toFixed(2)} cm</span>
              <button onClick={()=>change({...s,start:s.goal,goal:s.start})} title={t("交换起终点","Swap ends")}>⇄ {t("反向","Reverse")}</button>
              <span>B +{+(levels[1]*100).toFixed(2)} cm</span>
            </div>}
            {log.map(([key,at])=>{
              const o=s.items.find(i=>i.id===key)!;
              return <button key={key} className="dr-jump" onClick={()=>jump(at)}>
                <i/>{t("接触","Contact")} · {names[o.kind][l]}<b>{at.toFixed(2)} s</b><Glyph n="arrow"/></button>;
            })}
            {fallAt!==undefined&&<button className="dr-jump dr-fall" onClick={()=>jump(fallAt)}>
              <i/>{t("摔倒","Fall")}<b>{fallAt.toFixed(2)} s</b><Glyph n="arrow"/></button>}
          </>}
          {tab==="objects"&&<Furniture {...{t,l,b,insert,update,select}} items={s.items} remove={()=>{change(b?.kind==="door"?sealDoor(s,b.id):{...s,items:s.items.filter(o=>o!==b)});select("");}}>
            {b?.kind==="stairs"&&<StairSettings b={b} t={t} update={update} course={down=>stairs(b,down)}/>}
            {b?.kind==="door"&&<DoorSettings door={b} t={t} update={update}/>}
          </Furniture>}
          {tab==="room"&&<>
            <button className="dr-outline" onClick={()=>show("floor")}><Glyph n="plan"/>{design}</button>
            <h3>{t("尺寸","Size")} · m</h3>
            <div className="dr-row">{s.room.map((n,i)=><Num key={i} n={n} label={i?t("深","D"):t("宽","W")} min={2.4} max={extent} step={.1} update={v=>resize(i,v)}/>)}</div>
            <Range label={t("地面摩擦","Floor friction")} min={.05} max={1.5} v={s.floorFriction} update={floorFriction=>change({...s,floorFriction},undefined,true)}/>
            <div className="dr-quick">{(["wall","door","stairs"] as const).map(k=>
              <button key={k} onClick={()=>show("floor",k)}><Glyph n="plus"/>{names[k][l]}</button>)}</div>
            <button className="dr-outline" disabled={!s.items.length} onClick={()=>{change({...s,items:[]});select("");}}><Glyph n="trash"/>{t("清空房间","Clear room")}</button>
          </>}
        </div>
      </aside>
    </div>
    {panel==="model"&&<PlannerDialog s={s} t={t} close={()=>open(undefined)} apply={p=>{
      stop();record(undefined);setRemote(p);setTab("task");bringIntoView();
    }}/>}
    {panel==="floor"&&<FloorPlan initial={tool} s={s} t={t} close={()=>open(undefined)} apply={room=>{
      open(undefined);if(!same(room,s))replace(room);bringIntoView();
    }}/>}
  </main>;
}
