import {useState,useRef,type ReactNode,type CSSProperties} from "react";
import {Glyph,type SymbolName} from "../icons";
import {clamp,round,cap,extent,names,template,isLight,type Item,type Kind,type Point,type Vector} from "./model";

export type Text=(zh:string,en:string)=>string;
export function Icon({icon,label,action,disabled,children}:{icon:SymbolName;label:string;action:()=>void;disabled?:boolean;children?:ReactNode}){
  return <button type="button" title={label} aria-label={label} disabled={disabled} onClick={action}><Glyph n={icon}/>{children}</button>;
}
export function Num({label,n,update,min=-extent/2,max=extent/2,step=.01,disabled=false}:{label:string;n:number;update:(v:number)=>void;min?:number;max?:number;step?:number;disabled?:boolean}){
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
    <input type="range" style={{"--fill":(v-min)/(max-min)*100+"%"} as CSSProperties} aria-label={label} min={min} max={max} step=".01" value={v} onChange={e=>update(+e.target.value)}/></label>;
}

const lines={
  sofa:"M3 11V8Q3 5 7 5H17Q21 5 21 8V11M6 14H18M5 18V20M19 18V20M6 16V13A2 2 0 0 0 2 13V17Q2 18 4 18H20Q22 18 22 17V13A2 2 0 0 0 18 13V16M12 6V11",
  table:"M2 8L6 5H18L22 8V11H2ZM4 11V20M20 11V20M8 11V16M16 11V16",
  cabinet:"M3 6H21V18H3ZM5 18V20M19 18V20M12 6V18M9 11V13M15 11V13",
  coffee:"M2 11L6 7H18L22 11V13H2ZM4 13V18M20 13V18M4 16H20",
  chair:"M6 13V6Q6 3 8 3H16Q18 3 18 6V13M6 10H18M4 13H20V16H4ZM6 16V21M18 16V21",
  plant:"M6 13H18L16 21H8ZM12 13Q13 3 3 3Q3 11 12 11M12 13Q12 4 21 4Q21 11 12 12",
  bed:"M4 12V6Q4 4 6 4H18Q20 4 20 6V12M6 11V9Q6 8 7 8H17Q18 8 18 9V11M12 8V11M2 17V13Q2 11 4 11H20Q22 11 22 13V17ZM4 17V20M20 17V20",
  desk:"M2 11H22M4 11V20M20 11V20M13 11V16H20M16 13.5H17M6 11L9 5H13M11 8L13 5L16 8Z",
  counter:"M2 9H22M3 9V20H21V9M12 9V20M12 14.5H21M9 13V15M16 12H17M16 17H17M5 9V5A2 2 0 0 1 9 5V6M15 6H20",
  door:"M3 21V3H21V21ZM12 3V21 M9 11V14 M15 11V14",
  stairs:"M2 20H22V4H17V8H12V12H7V16H2ZM2 10L9 3M4 3H9V8",
  wall:"M2 5H22V19H2ZM2 10H22M2 14H22M8 5V10M16 5V10M12 10V14M8 14V19M16 14V19",
  crate:"M3 3H21V21H3ZM6 6L18 18M6 18L18 6",
  ball:"M3 12A9 9 0 1 0 21 12A9 9 0 1 0 3 12M4 8Q14 6 16 20M15 4Q16 13 6 18"
};

export function Furniture({t,l,items,b,select,insert,update,remove,children}:{children?:ReactNode;t:Text;l:number;items:Item[];b?:Item;select:(id:string)=>void;insert:(k:Kind,src?:Item)=>void;update:(p:Partial<Item>)=>void;remove:()=>void}){
  function resize(b:Item,i:number,v:number){
    const size=[...b.size] as Vector;
    size[i]=v;
    if(b.kind==="ball")size.fill(v);
    if(b.kind==="plant"&&!i)size[1]=v;
    update({size});
  }
  return <>
    {!b&&<div className="dr-between"><h3>{t("添加","Add")}</h3><small>{items.length} / {cap}</small></div>}
    <div className={b?"dr-add dr-palette":"dr-add"}>{(Object.keys(names) as Kind[]).map(k=>
      <button key={k} aria-label={names[k][l]} title={names[k][l]} onClick={()=>insert(k)} disabled={items.length>=cap}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" style={{color:template(k).color}}>
          <path d={lines[k]}/></svg>{!b&&names[k][l]}</button>)}</div>
    {items.length>0&&<div className="dr-row dr-objects">
      <select aria-label={t("当前物体","Selected object")} value={b?.id??""} onChange={e=>select(e.target.value)}>
        <option value="">{t("选择物体","Select an object")}</option>
        {items.map(o=><option key={o.id} value={o.id}>{names[o.kind][l]} · {o.id.toUpperCase()}</option>)}
      </select>
      {b&&<>{b.kind!=="door"&&<Icon icon="copy" label={t("复制","Duplicate")} action={()=>insert(b.kind,b)}/>}
        <Icon icon="trash" label={t("删除","Delete")} action={remove}/></>}</div>}
    {!b?null:<div className="dr-props" key={b.id}>
      {children}
      {b.kind!=="door"&&<>
      <XY p={b.position} update={position=>update({position})}/>
      {b.kind!=="stairs"&&<div className="dr-row">{b.size.map((v,i)=>b.kind==="ball"&&i>0||b.kind==="plant"&&i===1?null:
        <Num key={i} n={v} min={.05} max={i===2||b.kind==="ball"?2.4:b.kind==="wall"?extent:5} label={i===0&&["ball","plant"].includes(b.kind)?t("直径","Ø"):[t("宽","W"),t("深","D"),t("高","H")][i]} update={n=>resize(b,i,n)}/>)}</div>}
      <div className="dr-row">
        <Num n={b.yaw*180/Math.PI} label={t("旋转 °","Yaw °")} step={5} min={-360} max={360} update={n=>update({yaw:n*Math.PI/180})}/>
        <label className="dr-color">{t("颜色","Color")}<input type="color" value={b.color} onChange={e=>update({color:e.target.value})}/></label>
      </div>
      {b.kind!=="stairs"&&<div className="dr-between"><h3>{t("物理","Physics")}<small>{isLight(b)?t("可移动","Movable"):t("绕行","Detour")}</small></h3>
        <label className="dr-check"><input type="checkbox" checked={b.fixed} disabled={b.kind==="wall"} onChange={e=>update({fixed:e.target.checked})}/>{t("固定","Fixed")}</label></div>}
      {!b.fixed&&<Num label={t("质量 kg","Mass kg")} n={b.mass} min={.01} max={250} step={.005} update={mass=>update({mass})}/>}
      <Range label={t("摩擦","Friction")} v={b.friction} max={1.5} update={friction=>update({friction})}/>
      <Range label={t("反弹","Rebound")} v={b.restitution} update={restitution=>update({restitution})}/>
      </>}

    </div>}
  </>;
}
