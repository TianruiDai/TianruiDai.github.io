import { useState } from "react";
import type { Body,Vec3 } from "./types";
import { displayName,palette } from "./scenes";
import { Glyph } from "./icons";

type NumberProps = { label:string; value:number; min:number; max:number; step:number; onChange:(v:number)=>void };
function Numeric({label,value,min,max,step,onChange}:NumberProps) {
  const [draft,setDraft]=useState<string>();
  function finish(raw:string){
    if(raw.trim() && Number.isFinite(Number(raw))){
      const n=Math.min(max,Math.max(min,Math.round(Number(raw)*1000)/1000));
      if(n!==value)onChange(n);
    }
    setDraft(undefined);
  }
  return <input type="number" aria-label={label} lang="en" min={min} max={max} step={step}
    value={draft??+value.toFixed(3)} onChange={e=>setDraft(e.target.value)}
    onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();if(e.key==="Escape")setDraft(undefined);}}
    onBlur={e=>finish(e.target.value)} />;
}
export function Slider(p:NumberProps & {unit?:string}) {
  const id=p.label;
  return <div className="ps-slider">
    <div className="ps-caption"><span>{p.label} {p.unit&&<small>{p.unit}</small>}</span><Numeric {...p}/></div>
    <input type="range" aria-label={id} min={p.min} max={p.max} step={p.step} value={p.value}
      style={{background:"linear-gradient(90deg, var(--ps-fill) "+(100*(p.value-p.min)/(p.max-p.min))+"%, var(--line) 0)"}}
      onChange={e=>p.onChange(+e.target.value)}/>
  </div>;
}

export function Properties({b,zh,edit}:{b:Body;zh:boolean;edit:(p:Partial<Body>)=>void}){
  function vector(title:string,key:"position"|"velocity"|"size",unit:string){
    return <div>
      <div className="ps-caption">{title} <small>{unit}</small></div>
      <div className="ps-xyz">{["X","Y","Z"].map((axis,j)=>{
        const size=key==="size",height=key==="position"&&j===2;
        return <label key={axis}><span>{axis}</span><Numeric label={title+" "+axis} min={size?.25:height?b.size[2]/2:-6}
          max={size?3:height?8:6} value={b[key][j]} step={.05} onChange={n=>{
            const v:Vec3=[...b[key]];v[j]=n;edit({[key]:v});
          }}/></label>;
      })}</div>
    </div>;
  }
  return <div className="ps-fields">
    <div className="ps-fieldset">
      <div className="ps-name">
        <input type="text" aria-label={zh?"物体名称":"Object name"} value={b.name}
          onChange={e=>edit({name:e.target.value})} maxLength={32} placeholder={displayName({...b,name:""},zh)}/>
        <label className="ps-color" style={{backgroundColor:b.color}}>
          <input type="color" aria-label={zh?"颜色":"Color"} list="ps-palette" value={b.color} onChange={e=>edit({color:e.target.value})}/>
          <datalist id="ps-palette">{palette.map(c=><option key={c} value={c}/>)}</datalist>
        </label>
      </div>
      <div className="ps-seg">{(["rigid","soft"] as const).map(kind=><button key={kind} aria-pressed={b.kind===kind}
        onClick={()=>edit({kind,fixed:kind==="rigid"&&b.fixed})}>{kind==="rigid"?(zh?"刚体":"Rigid"):(zh?"柔性体":"Soft")}</button>)}</div>
      <div className="ps-row"><span>{zh?"形状":"Shape"}</span>
        <div className="ps-shape">{(["sphere","box"] as const).map(shape=><button key={shape} onClick={()=>edit({shape})}
          aria-pressed={b.shape===shape}><Glyph n={shape}/>{shape==="sphere"?(zh?"球体":"Sphere"):(zh?"方块":"Box")}</button>)}</div>
      </div>
      {b.shape==="sphere"?<Slider label={zh?"直径":"Diameter"} unit="m" min={.25} max={3} step={.01}
        value={b.size[0]} onChange={n=>edit({size:[n,n,n]})}/>:vector(zh?"尺寸":"Dimensions","size","m")}
      {b.kind==="rigid"&&<label className="ps-row">{zh?"固定位置":"Fixed body"}<input type="checkbox" checked={b.fixed}
        onChange={e=>edit({fixed:e.target.checked,velocity:[0,0,0]})}/></label>}
    </div>
    <div className="ps-fieldset">
      {vector(zh?"初始位置":"Position","position","m")}
      {!b.fixed&&vector(zh?"初速度":"Velocity","velocity","m/s")}
    </div>
    <div className="ps-fieldset">
      {!b.fixed&&<Slider label={zh?"质量":"Mass"} value={b.mass} min={.1} max={50} unit="kg" step={.1} onChange={mass=>edit({mass})}/>}
      {b.kind==="soft"&&<Slider label={zh?"硬度":"Stiffness"} value={b.stiffness} min={0} max={1} step={.01} onChange={stiffness=>edit({stiffness})}/>}
      <Slider label={zh?"摩擦系数":"Friction"} value={b.friction} min={0} max={1} step={.01} onChange={friction=>edit({friction})}/>
      <Slider label={zh?"恢复系数":"Restitution"} value={b.restitution} min={0} max={1} step={.01} onChange={restitution=>edit({restitution})}/>
    </div>
  </div>;
}
