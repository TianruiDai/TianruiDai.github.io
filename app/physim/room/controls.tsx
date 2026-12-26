import {useState,useRef,useEffect,type ReactNode} from "react";
import {Glyph,type SymbolName} from "../icons";
import {clamp,round,cap,names,template,isLight,type Item,type Kind,type Point,type Vector} from "./model";
import {localService,testService,type Service} from "./backend";

export type Text=(zh:string,en:string)=>string;
export function Icon({icon,label,action,disabled,children}:{icon:SymbolName;label:string;action:()=>void;disabled?:boolean;children?:ReactNode}){
  return <button type="button" title={label} aria-label={label} disabled={disabled} onClick={action}><Glyph n={icon}/>{children}</button>;
}
export function Num({label,n,update,min=-4,max=4,step=.01,disabled=false}:{label:string;n:number;update:(v:number)=>void;min?:number;max?:number;step?:number;disabled?:boolean}){
  const [value,setValue]=useState<string>();
  const cancel=useRef(false);
  return <label className="dr-num"><span>{label}</span><input type="number" aria-label={label} step={step} min={min} max={max}
    disabled={disabled} value={value??Number(n.toFixed(4))}
    onChange={e=>setValue(e.target.value)} onBlur={()=>{
      if(!cancel.current&&value&&Number.isFinite(+value))update(round(clamp(+value,min,max)));
      cancel.current=false;setValue(undefined);
    }} onKeyDown={e=>{
      if(e.key==="Escape")cancel.current=true;
      if(e.key==="Enter"||e.key==="Escape")e.currentTarget.blur();
    }}/></label>;
}
export function XY({p,update}:{p:Point;update:(v:Point)=>void}){
  return <div className="dr-row"><Num label="X" n={p[0]} update={x=>update([x,p[1]])}/><Num label="Y" n={p[1]} update={y=>update([p[0],y])}/></div>;
}
export function Range({label,v,update,min=0,max=1,unit=""}:{label:string;v:number;update:(v:number)=>void;min?:number;max?:number;unit?:string}){
  return <label className="dr-range"><span className="dr-between">{label}<output>{v.toFixed(2)}{unit}</output></span>
    <input type="range" aria-label={label} min={min} max={max} step=".01" value={v} onChange={e=>update(+e.target.value)}/></label>;
}

const lines={
  sofa:"M3 11V8Q3 5 7 5H17Q21 5 21 8V11M6 14H18M5 18V20M19 18V20M6 16V13A2 2 0 0 0 2 13V17Q2 18 4 18H20Q22 18 22 17V13A2 2 0 0 0 18 13V16M12 6V11",
  table:"M2 8L6 5H18L22 8V11H2ZM4 11V20M20 11V20M8 11V16M16 11V16",
  cabinet:"M3 6H21V18H3ZM5 18V20M19 18V20M12 6V18M9 11V13M15 11V13",
  coffee:"M2 11L6 7H18L22 11V13H2ZM4 13V18M20 13V18M4 16H20",
  chair:"M6 13V6Q6 3 8 3H16Q18 3 18 6V13M6 10H18M4 13H20V16H4ZM6 16V21M18 16V21",
  plant:"M6 13H18L16 21H8ZM12 13Q13 3 3 3Q3 11 12 11M12 13Q12 4 21 4Q21 11 12 12",
  wall:"M2 5H22V19H2ZM2 10H22M2 14H22M8 5V10M16 5V10M12 10V14M8 14V19M16 14V19",
  crate:"M3 3H21V21H3ZM6 6L18 18M6 18L18 6",
  ball:"M3 12A9 9 0 1 0 21 12A9 9 0 1 0 3 12M4 8Q14 6 16 20M15 4Q16 13 6 18"
};

export function Furniture({t,l,items,b,select,insert,update,remove}:{t:Text;l:number;items:Item[];b?:Item;select:(id:string)=>void;insert:(k:Kind,src?:Item)=>void;update:(p:Partial<Item>)=>void;remove:()=>void}){
  function resize(b:Item,i:number,v:number){
    const size=[...b.size] as Vector;
    size[i]=v;
    if(b.kind==="ball")size.fill(v);
    if(b.kind==="plant"&&!i)size[1]=v;
    update({size});
  }
  return <>
    <div className="dr-between"><h3>{t("添加物体","Add objects")}</h3><small>{items.length} / {cap}</small></div>
    <div className="dr-add">{(Object.keys(names) as Kind[]).map(k=>
      <button key={k} onClick={()=>insert(k)} disabled={items.length>=cap}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" style={{color:template(k).color}}>
          <path d={lines[k]}/></svg>{names[k][l]}</button>)}</div>
    {items.length>0&&<div className="dr-row dr-objects">
      <select aria-label={t("当前物体","Selected object")} value={b?.id??""} onChange={e=>select(e.target.value)}>
        <option value="">{t("选择物体","Select an object")}</option>
        {items.map(o=><option key={o.id} value={o.id}>{names[o.kind][l]} · {o.id.toUpperCase()}</option>)}
      </select>
      {b&&<><Icon icon="copy" label={t("复制","Duplicate")} action={()=>insert(b.kind,b)}/>
        <Icon icon="trash" label={t("删除","Delete")} action={remove}/></>}</div>}
    {!b?<p>{t("点击上方图标添加家具，或在房间里点选物体。","Add furniture above or select an object in the room.")}</p>:<div className="dr-props" key={b.id}>
      <XY p={b.position} update={position=>update({position})}/>
      <div className="dr-row">{b.size.map((v,i)=>b.kind==="ball"&&i>0||b.kind==="plant"&&i===1?null:
        <Num key={i} n={v} min={.05} max={i===2||b.kind==="ball"?2.4:5} label={i===0&&["ball","plant"].includes(b.kind)?t("直径","Ø"):[t("宽","W"),t("深","D"),t("高","H")][i]} update={n=>resize(b,i,n)}/>)}</div>
      <div className="dr-row">
        <Num n={b.yaw*180/Math.PI} label={t("旋转 °","Yaw °")} step={5} min={-360} max={360} update={n=>update({yaw:n*Math.PI/180})}/>
        <label className="dr-color">{t("颜色","Color")}<input type="color" value={b.color} onChange={e=>update({color:e.target.value})}/></label>
      </div>
      <div className="dr-between"><h3>{t("物理属性","Physics")}</h3>
        <label className="dr-check"><input type="checkbox" checked={b.fixed} disabled={b.kind==="wall"} onChange={e=>update({fixed:e.target.checked})}/>{t("固定","Fixed")}</label></div>
      {!b.fixed&&<Num label={t("质量 kg","Mass kg")} n={b.mass} min={.01} max={250} update={mass=>update({mass})}/>}
      <Range label={t("摩擦系数","Friction")} v={b.friction} max={1.5} update={friction=>update({friction})}/>
      <Range label={t("反弹强度","Rebound")} v={b.restitution} update={restitution=>update({restitution})}/>
      <p>{isLight(b)?t("规划时允许接触，实际位移由后端计算。","Contact allowed. Motion is computed by the backend."):t("路线会避开此物体。长度单位为米。","The route avoids this object. Lengths in metres.")}</p>
    </div>}
  </>;
}

export function Connect({service,t,finish}:{service?:Service;t:Text;finish:(s?:Service)=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const check=useRef<AbortController|null>(null);
  useEffect(()=>{dialog.current?.showModal();return ()=>check.current?.abort();},[]);
  async function connect(data:FormData){
    setBusy(true);setError("");
    const a=check.current=new AbortController();
    const id=setTimeout(()=>a.abort(),8500);
    try {
      const c=localService(String(data.get("url")),String(data.get("token")));
      await testService(c,a.signal);
      finish(c);
    }catch(e){
      const m=e instanceof Error?e.message:"";
      setError(m==="url"?t("请输入本机 HTTP 地址。","Use a local HTTP address."):m==="key"?t("请核对终端中的会话令牌。","Check the session token."):m==="engine"?t("此服务未启用 MicroDuck。","MicroDuck is disabled on this service."):t("无法连接。请检查终端和浏览器的本地网络权限。","Check the terminal and local network permission."));
    }finally{clearTimeout(id);setBusy(false);}
  }
  return <dialog ref={dialog} className="dr-dialog" onCancel={()=>finish(service)}>
    <div className="dr-between"><h2>{t("仿真后端","Simulation backend")}</h2><Icon icon="close" label={t("关闭","Close")} action={()=>finish(service)}/></div>
    <p>{t("自定义房间用本机 CPU 计算步态和碰撞。首次运行需安装 Python 3.12，并联网下载模型。","Your CPU computes gait and contact. Install Python 3.12 and allow model downloads on the first run.")}</p>
    <div className="dr-row"><a href="/physim-backend.zip" download><Glyph n="save"/>{t("下载后端工具包","Download backend")}</a>
      <a href="https://github.com/TianruiDai/TianruiDai.github.io/blob/main/tools/physim/MICRODUCK.md" target="_blank" rel="noreferrer">{t("安装说明","Setup guide")} ↗</a></div>
    <p>{t("解压后，Windows 双击 start-duck.cmd，Linux 在目录下运行 sh start-duck.sh。保持终端开启，粘贴 Session token。","Unzip and run start-duck.cmd on Windows or sh start-duck.sh on Linux. Keep the terminal open and paste the session token.")}</p>
    {service?<><p>{service.url} · MicroDuck</p><button className="dr-primary" onClick={()=>finish()}>{t("断开连接","Disconnect")}</button></>:
      <form onSubmit={e=>{e.preventDefault();connect(new FormData(e.currentTarget));}}>
        <label>{t("服务地址","Service address")}<input type="url" autoComplete="off" name="url" required defaultValue="http://127.0.0.1:8765"/></label>
        <label>{t("会话令牌","Session token")}<input type="password" autoComplete="off" name="token" maxLength={256} required/></label>
        <p role="status">{error||t("令牌只在当前页面内存中使用。","The token stays in memory until you leave.")}</p>
        <button type="submit" disabled={busy} className="dr-primary">{busy?t("正在连接…","Connecting…"):t("连接后端","Connect")}</button>
      </form>}
  </dialog>;
}
