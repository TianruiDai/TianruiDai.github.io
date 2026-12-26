"use client";

import { useState, useRef, useEffect, type ReactNode } from "react";
import { useLanguage } from "@/components/Language";
import { type Body, type Scene, type Replay, type Vec3 } from "./types";
import { addBody, capacity, displayName, parseScene, presets } from "./scenes";
import { Glyph, Swatch, type SymbolName } from "./icons";
import { Slider, Properties } from "./fields";
import Compute from "./compute";
import type { Viewport } from "./viewport";

const storedKey="physim-project-v1";
const solverLink="https://github.com/TianruiDai/TianruiDai.github.io/tree/main/tools/physim";
const shapes=[["rigid","sphere"],["rigid","box"],["soft","sphere"],["soft","box"]] as const;
type Menu="add"|"scene"|"backend"|"restore"|null;

function Button({n,label,action,disabled,pressed,children}:{n:SymbolName;label:string;action:()=>void;disabled?:boolean;pressed?:boolean;children?:ReactNode}){
  return <button aria-label={label} title={label} disabled={disabled} aria-pressed={pressed} className="ps-icon" onClick={action}>
    <Glyph n={n}/>{children}</button>;
}
function download(scene:Scene|Replay){
  const url=URL.createObjectURL(new Blob([JSON.stringify(scene,null,2)],{type:"application/json"}));
  const link=document.createElement("a");link.href=url;link.download=scene.schema==="physim/1"?"scene.json":"replay.json";link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function update(s: Scene,id:string,patch:Partial<Body>): Scene {
  return {...s,bodies:s.bodies.map(b=>{
    if(b.id!==id)return b;
    const n={...b,...patch};
    if(n.shape==="sphere")n.size=[n.size[0],n.size[0],n.size[0]];
    n.position=[n.position[0],n.position[1],Math.max(n.position[2],n.size[2]/2)];
    return n;
  })};
}
function loadStorage(){
  const slots:Record<number,Scene>={};
  let index=0;
  try {
    const disk=JSON.parse(localStorage.getItem(storedKey)??"null");
    if(disk) {
      for(let i=0;i<=presets.length;i++)if(disk.slots[i]){
        const scene=parseScene(JSON.stringify(disk.slots[i]));
        if(scene.schema==="physim/1")slots[i]=scene;
      }
      if(Number.isInteger(disk.index)&&slots[disk.index])index=disk.index;
    }
  } catch {/* A damaged or unavailable cache never prevents a new scene. */}
  return {index,slots};
}

export default function Studio(){
  const zh=useLanguage().language==="zh";
  const host=useRef<HTMLDivElement>(null);
  const file=useRef<HTMLInputElement>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const [view,setView]=useState<Viewport>();
  const [failed,setFailed]=useState(false);
  const [index,setIndex]=useState(0);
  const [s,setScene]=useState<Scene>(presets[0].scene);
  const slots=useRef<Record<number,Scene>>({});
  const [hasImport,setHasImport]=useState(false);
  const [ready,setReady]=useState(false);
  const [cache,setCache]=useState(true);
  const [solver,setSolver]=useState("");
  const [replay,setReplay]=useState<Replay>();
  const [sel,select]=useState("b1");
  const [menu,setMenu]=useState<Menu>(null);
  const [grid,setGrid]=useState(true);
  const [speed,setSpeed]=useState(1);
  const [time,setTime]=useState(0);
  const [playing,setPlaying]=useState(false);
  const [full,setFull]=useState(false);
  const [angle,setAngle]=useState<"orbit"|"front"|"top">("orbit");
  const [error,setError]=useState(false);
  const fitNext=useRef(true);
  const active=s.bodies.find(b=>b.id===sel);
  const disabled=!s.bodies.length || !view;
  const canAdd=s.bodies.length<capacity;
  const canEdit=!replay;
  const end=replay? (replay.frames.length-1)*replay.dt : undefined;

  useEffect(()=>{
    let disposed=false;
    let stage:Viewport|undefined;
    void import("./viewport").then(({Viewport})=>{
      if(disposed||!host.current)return;
      const {slots:saved,index:idx}=loadStorage();
      slots.current=saved;setHasImport(!!saved[presets.length]);
      if(saved[idx]){setIndex(idx);setScene(saved[idx]);select(saved[idx].bodies[0]?.id??"");}
      stage=new Viewport(host.current,select,(id,p:Vec3)=>{
        setPlaying(false);setTime(0);setScene(prev=>update(prev,id,{position:p}));
      },()=>setAngle("orbit"));
      setView(stage);setReady(true);
    }).catch(()=>{if(!disposed){setFailed(true);setReady(true);}});
    return ()=>{disposed=true;stage?.destroy();};
  },[]);
  useEffect(()=>{
    if(!ready)return;
    view?.setScene(s,replay);
    if(fitNext.current){view?.fit();fitNext.current=false;}
    if(replay)return;
    slots.current[index]=s;
    try {localStorage.setItem(storedKey,JSON.stringify({index,slots:slots.current}));}
    catch {queueMicrotask(()=>setCache(false));}
  },[view,s,index,replay,ready]);
  useEffect(()=>{view?.select(sel);},[view,sel,s,replay]);
  useEffect(()=>{view?.gridOn(grid);},[view,grid]);
  useEffect(()=>{
    if(!playing||!view)return;
    let frame=0,prev=performance.now(),remaining=0;
    function run(now:number){
      if(!view)return;
      remaining+=Math.min(.08,(now-prev)/1000)*speed;prev=now;
      const dt=Math.floor(remaining*120)/120;
      if(dt>0){view.step(dt);remaining-=dt;setTime(view.time);}
      if(view.ended)setPlaying(false);
      else frame=requestAnimationFrame(run);
    }
    frame=requestAnimationFrame(run);
    return ()=>cancelAnimationFrame(frame);
  },[view,playing,speed]);
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(e.key==="Escape"){setMenu(null);setFull(false);}
      if(e.code==="Space"&&!menu&&!disabled&&!e.repeat&&(e.target===document.body||e.target===host.current)){
        e.preventDefault();if(view?.ended){view.reset();setTime(0);}setPlaying(x=>!x);
      }
    }
    function outside(e:PointerEvent){if(!(e.target as Element)?.closest?.(".ps-picker"))setMenu(m=>m==="scene"||m==="add"?null:m);}
    document.addEventListener("keydown",key);document.addEventListener("pointerdown",outside);
    return ()=>{document.removeEventListener("keydown",key);document.removeEventListener("pointerdown",outside);};
  },[menu,disabled,view]);
  useEffect(()=>{
    const d=dialog.current;
    if(menu==="backend"||menu==="restore")d?.showModal();else d?.close();
  },[menu]);
  useEffect(()=>{
    if(!full)return;
    const last=document.body.style.overflow;
    document.body.style.overflow="hidden";
    return ()=>{document.body.style.overflow=last;};
  },[full]);

  function reset(){setPlaying(false);setTime(0);view?.reset();}
  function change(next:Scene,id=sel,fit=false){
    setMenu(null);setPlaying(false);setTime(0);setError(false);setReplay(undefined);setSolver("");
    if(fit){setAngle("orbit");fitNext.current=true;}
    if(next===s&&!replay){view?.reset();if(fit){view?.fit();fitNext.current=false;}}
    setScene(next);select(id);
  }
  function open(i:number,fresh=false){
    const next=(!fresh&&slots.current[i])||presets[i]?.scene||presets[0].scene;
    setIndex(i);change(next,next.bodies[0]?.id??"",true);
  }
  function add(kind:Body["kind"],shape:Body["shape"],src?:Body){
    if(!canAdd)return;
    const b=addBody(s,kind,shape,src);
    change({...s,bodies:[...s.bodies,b]},b.id,true);
  }
  function remove(id:string){
    const bodies=s.bodies.filter(b=>b.id!==id);
    change({...s,bodies},bodies[0]?.id??"");
  }
  function finish(r:Replay,engine:string){
    change(r.scene,r.scene.bodies[0]?.id??"",true);setReplay(r);setSolver(engine);
  }
  async function read(f:File){
    try {
      if(f.size>25*1024*1024)throw new Error();
      const opened=parseScene(await f.text());
      if(opened.schema==="physim/1"){
        setHasImport(true);setIndex(presets.length);change(opened,opened.bodies[0]?.id??"",true);
      }else{
        finish(opened,"");
      }
    }catch{setError(true);}
  }
  function play(){
    if(view?.ended)reset();
    setPlaying(!playing);
  }
  const name=(i:number)=>i===presets.length?(zh?"导入场景":"Imported scene"):zh?presets[i].zh:presets[i].en;
  const scope=zh?"物理场景构建":"Physics scene builder";
  const importText=zh?"导入场景或回放":"Import scene or replay";
  const backends=zh?"仿真后端":"Backends";
  const restore=zh?"恢复初始场景":"Restore preset";
  const title=replay?(zh?"仿真回放":"Replay"):name(index);
  const state=playing?(zh?"运行中":"Running"):time>0?(view?.ended?(zh?"已结束":"Ended"):(zh?"已暂停":"Paused")):(zh?"就绪":"Ready");
  return <main id="top" className="ps wrap">
    <div className="ps-banner">
      <div className="ps-title"><h1>Phy<span>Sim</span></h1><h2>{scope}</h2><a className="ps-duck" href="/physim/">MicroDuck<Glyph n="arrow"/></a></div>
      <div className="ps-actions">
        <button onClick={()=>{setPlaying(false);setMenu("backend");}}><Glyph n="code"/>{backends}</button>
        <input hidden ref={file} type="file" accept=".json,application/json" aria-label={importText} onChange={e=>{
          const f=e.target.files?.[0];if(f)void read(f);e.target.value="";
        }}/>
        <button title={importText} disabled={!ready} onClick={()=>file.current?.click()}><Glyph n="upload"/>{zh?"导入":"Import"}</button>
        <button className="ps-export" disabled={!ready} onClick={()=>download(s)}><Glyph n="save"/>{zh?"导出场景":"Export"}</button>
      </div>
    </div>
    {error&&<div role="alert" className="ps-alert">{zh?"导入失败。请选择有效的 PhySim 场景或回放 JSON，大小不超过 25 MB。":"Choose a valid PhySim scene or replay JSON up to 25 MB."}
      <Button n="close" label={zh?"关闭":"Close"} action={()=>setError(false)}/></div>}
    <div className="ps-work">
      <aside className="ps-tree">
        <header className="ps-heading"><Glyph n="scene"/>{zh?"场景":"Scene"}
          {!replay&&index<presets.length&&<Button n="reset" label={restore} action={()=>setMenu("restore")}/>}
        </header>
        <div className="ps-tree-in">
          <div className="ps-picker">
            <button className="ps-choice" aria-expanded={menu==="scene"} disabled={!ready} onClick={()=>setMenu(menu==="scene"?null:"scene")}>
              {title}<Glyph n="chevron"/></button>
            {menu==="scene"&&<div className="ps-pop ps-presets">
              {Array.from({length:presets.length+(hasImport?1:0)},(_,i)=>
                <button key={i} onClick={()=>open(i)}>{name(i)}{!replay&&index===i&&<Glyph n="check"/>}</button>)}
            </div>}
          </div>
          <div className="ps-count">{zh?"场景物体":"Objects"}<small>{s.bodies.length} / {capacity}</small></div>
          <div className="ps-objects">
            {s.bodies.map(b=><button key={b.id} aria-pressed={sel===b.id} onClick={()=>select(b.id)}>
              <Swatch item={b} /><span>{displayName(b,zh)}</span>{b.fixed&&<Glyph n="lock"/>}
            </button>)}
          </div>
          {canEdit?<div className="ps-picker ps-insert">
            <button className="ps-add" aria-expanded={menu==="add"} disabled={!canAdd||!ready} onClick={()=>setMenu(menu==="add"?null:"add")}>
              <Glyph n="plus"/>{!canAdd?(zh?"已达上限":"Limit reached"):(zh?"添加物体":"Add object")}</button>
            {menu==="add"&&<div className="ps-pop ps-shapes">{shapes.map(([kind,shape])=>
              <button key={kind+shape} onClick={()=>add(kind,shape)}>
                <Swatch item={{kind,shape,color:kind==="rigid"?"#687be5":"#14b399"}}/>
                {kind==="soft"?(zh?"柔性":"Soft "):(zh?"刚性":"Rigid ")}{shape==="sphere"?(zh?"球":"sphere"):(zh?"块":"box")}
              </button>)}</div>}
          </div>:<button className="ps-add" onClick={()=>{setHasImport(true);setIndex(presets.length);change(s,sel,true);}}>{zh?"编辑初始场景":"Edit initial scene"}</button>}
        </div>
        <section className="ps-world"><div className="ps-heading"><Glyph n="earth"/>{zh?"环境":"Environment"}</div>
          <fieldset disabled={!canEdit}><Slider label={zh?"重力":"Gravity"} unit="m/s²" min={0} max={20} step={.01} value={s.gravity} onChange={gravity=>change({...s,gravity})}/></fieldset>
        </section>
      </aside>

      <section className={"ps-main"+(full?" ps-full":"")} aria-label={zh?"仿真视图":"Simulation view"}>
        <div className="ps-stage">
          <div ref={host} className="ps-host" tabIndex={0} aria-label={zh?"三维视图":"3D viewport"}/>
          {!view&&<div className="ps-wait">{failed?(zh?"视图加载失败，请刷新页面":"View unavailable. Reload the page."):(zh?"正在加载三维视图…":"Loading 3D view…")}</div>}
          {view&&!s.bodies.length&&<button className="ps-empty" onClick={()=>add("soft","sphere")}><Glyph n="plus"/>{zh?"添加柔性球":"Add soft sphere"}</button>}
          <div className="ps-mode"><i data-active={playing}/>{replay?(solver||(zh?"文件回放":"File replay")):(zh?"本地预览":"Local preview")}</div>
          <div className="ps-view">
            <label><select aria-label={zh?"视角":"View"} value={angle} onChange={e=>{const a=e.target.value as typeof angle;setAngle(a);view?.fit(a);}}>
              <option value="orbit">{zh?"透视":"Orbit"}</option><option value="top">{zh?"俯视":"Top"}</option>
              <option value="front">{zh?"正视":"Front"}</option>
            </select><Glyph n="chevron"/></label>
            <Button n="grid" pressed={grid} label={zh?"网格":"Grid"} action={()=>setGrid(!grid)}/>
            <Button n="fit" label={zh?"视图居中":"Frame all"} action={()=>{setAngle("orbit");view?.fit();}}/>
            <Button n={full?"shrink":"expand"} label={full?(zh?"退出全屏":"Exit full screen"):(zh?"全屏":"Full screen")} action={()=>setFull(!full)}/>
          </div>
          <div className="ps-hint">{zh?(time===0&&!replay?"拖动物体平移 · 拖动空白处旋转 · 滚轮缩放":"拖动空白处旋转 · 滚轮缩放"):(time===0&&!replay?"Drag to move · Orbit on background · Scroll to zoom":"Drag to orbit · Scroll to zoom")}</div>
        </div>
        <div className="ps-control">
          <button className="ps-play" onClick={play} disabled={disabled}><Glyph n={playing?"pause":"play"}/>
            {playing?(zh?"暂停":"Pause"):view?.ended?(zh?"重播":"Replay"):time>0?(zh?"继续":"Resume"):(zh?"运行":"Run")}</button>
          <Button n="step" label={zh?"单步":"Step"} disabled={disabled||playing||view?.ended} action={()=>{view?.step(replay?.dt??1/60);setTime(view?.time??0);}}/>
          <Button n="reset" label={zh?"重置":"Reset"} disabled={disabled} action={reset}/>
          <output><span>{state}</span>{time.toFixed(2)}{end!==undefined?" / "+end.toFixed(2):""} s</output>
          <label><select aria-label={zh?"播放速度":"Speed"} value={speed} onChange={e=>setSpeed(+e.target.value)}>
            {[.1,.25,.5,1,2].map(v=><option key={v} value={v}>{v}×</option>)}
          </select><Glyph n="chevron"/></label>
        </div>
      </section>

      <aside className="ps-panel">
        <header className="ps-heading"><Glyph n="settings"/>{zh?"物体属性":"Properties"}
          {canEdit&&active&&<div>
            <Button n="copy" disabled={!canAdd} label={zh?"复制物体":"Duplicate"} action={()=>add(active.kind,active.shape,active)}/>
            <Button n="trash" label={zh?"删除物体":"Delete"} action={()=>remove(active.id)}/>
          </div>}
        </header>
        {active?<fieldset disabled={!canEdit} className="ps-inspect" key={active.id+"-"+index}>
          <Properties b={active} zh={zh} edit={p=>change(update(s,active.id,p),sel,Boolean(p.position))}/>
        </fieldset>:<p>{zh?"添加物体后可在这里设置属性。":"Add an object to edit its properties."}</p>}
      </aside>
    </div>
    <div className="ps-note">{replay&&<button onClick={()=>download(replay)}><Glyph n="save"/>{zh?"保存回放":"Save replay"}</button>}<span>{replay?(replay.meshes?(zh?"网格回放":"Mesh replay"):(zh?"位姿回放":"Pose replay")):
      cache?(zh?"场景自动保存在此浏览器":"Scenes saved in this browser"):(zh?"本地保存不可用，请导出场景":"Storage unavailable. Export to save.")}</span>
      <span>{zh?"单位":"Units"} · m / kg / s <b/> Z ↑</span></div>
    <dialog ref={dialog} onCancel={()=>setMenu(null)} className="ps-dialog" aria-label={menu==="restore"?restore:backends}>
      <header>{menu==="restore"?restore:backends}<Button n="close" label={zh?"关闭":"Close"} action={()=>setMenu(null)}/></header>
      {menu==="restore"?<>
        <p>{zh?"恢复后会覆盖当前场景的修改，其他场景不受影响。":"This replaces your changes to this preset only."}</p>
        <button className="ps-export" onClick={()=>open(index,true)}>{restore}</button>
      </>:menu==="backend"?<>
        <p>{zh?"本地预览用三轴伸缩近似柔性体形变。修改参数会回到初始状态。":"The local preview approximates deformation with three elastic axes. Editing parameters resets time."}</p>
        <Compute zh={zh} scene={s} finish={finish}/>
        <h3>Isaac Lab Arena</h3>
        <p>{zh?"在 GPU 主机上计算刚体运动和柔性体形变。":"Compute rigid motion and soft body deformation on a GPU host."}</p>
        <h3>NeDO</h3>
        <p>{zh?"用四面体网格求解柔性体。动态刚体可由 Arena 轨迹驱动，柔性体不会反向改变这条轨迹。":"Simulate tetrahedral soft bodies. A recorded Arena trajectory can drive moving rigid bodies without feedback from soft bodies."}</p>
        <p>{zh?"也可导出场景在主机上离线求解，完成后点「导入」打开回放 JSON。":"You can also export the scene, solve offline and import the replay JSON."}</p>
        <div className="ps-downloads"><a href="/physim-backend.zip" download><Glyph n="save"/>{zh?"下载后端工具包":"Get backend tools"}</a>
        <a href={solverLink} target="_blank" rel="noopener noreferrer">{zh?"运行说明":"Instructions"}<Glyph n="arrow"/></a></div>
      </>:null}
    </dialog>
  </main>;
}
