import {Glyph} from "../icons";
import {Num,type Text} from "./controls";
import {round,type Item} from "./model";

export function DoorSettings({door,t,update,remove}:{door:Item;t:Text;update:(p:Partial<Item>)=>void;remove?:()=>void}){
  const [w,d,h]=door.size;
  return <div className="dr-fitting">
    <div className="dr-between"><h3>{t("移门","Sliding door")}</h3><b>{w.toFixed(2)} m</b></div>
    <div className="dr-plan">
      <button aria-pressed={!door.closed} onClick={()=>update({closed:false})}>{t("开门","Open door")}</button>
      <button aria-pressed={door.closed} onClick={()=>update({closed:true})}>{t("关门","Close door")}</button>
    </div>
    <label className="dr-sizer">{t("门宽","Width")}
      <input aria-label={t("门宽","Door width")} type="range" min=".55" max="2.4" step=".01" value={w}
        style={{"--fill":((w-.55)/1.85*100)+"%"} as React.CSSProperties} onChange={e=>update({size:[+e.target.value,d,h]})}/>
    </label>
    {remove&&<button className="dr-seal" onClick={remove}><Glyph n="trash"/>{t("移除并补墙","Seal opening")}</button>}
  </div>;
}
export function StairSettings({b,t,update,course}:{b:Item;t:Text;update:(p:Partial<Item>)=>void;course:(down:boolean)=>void}){
  const n=b.steps!,landing=b.landing!,[len,w,h]=b.size,cm=100*h/n;
  const rise=t("单级 cm","Rise cm");
  function count(v:number){
    const steps=Math.round(v),depth=(len-landing)/(n-1);
    update({steps,size:[Math.min(8,Math.max(.6,round(landing+depth*(steps-1)))),w,Math.min(1.8,Math.max(.004,round(cm*steps/100)))]});
  }
  return <div className="dr-fitting">
    <div className="dr-between"><h3>{t("楼梯","Stairs")}</h3><b>+{round(h*100)} cm</b></div>
    <svg className="dr-profile" viewBox="0 0 210 52" aria-hidden="true">
      {Array.from({length:n},(_,j)=>{
        const width=190*(1-landing/len)/(n-1),height=36*(j+1)/n;
        return <rect key={j} x={9+j*width} y={45-height} width={j===n-1?190*landing/len:width-.7} height={height} rx=".8" fill={j===n-1?"var(--green)":"#c9955d"}/>;
      })}
      <path d="M5 46H205" stroke="var(--quiet)" strokeWidth=".75"/>
    </svg>
    <div className="dr-row">
      <Num label={t("级数","Steps")} min={2} max={12} n={n} step={1} update={count}/>
      <Num label={rise} min={.4} max={Math.min(20,180/n)} n={round(cm)} step={.1} update={v=>update({size:[len,w,Math.min(1.8,round(n*v/100))]})}/>
    </div>
    <div className="dr-row">
      <Num label={t("梯长 m","Run m")} min={Math.max(.6,landing+.08*(n-1))} max={8} n={len} step={.05} update={v=>update({size:[v,w,h]})}/>
      <Num label={t("梯宽 m","Width m")} min={.55} max={5} n={w} step={.05} update={v=>update({size:[len,v,h]})}/>
    </div>
    <div className="dr-row">
      <Num label={t("平台 m","Deck m")} min={.36} max={len-.08*(n-1)} n={landing} step={.05} update={v=>update({landing:v})}/>
      <button className="dr-turn" onClick={()=>update({yaw:(b.yaw+Math.PI/2)%(2*Math.PI)})}><Glyph n="reset"/>90°</button>
    </div>
    <div className="dr-experiment">
      <button aria-label={t("上楼","Climb")} onClick={()=>course(false)}>{t("上楼","Climb")} ↗</button>
      <button aria-label={t("下楼","Descend")} onClick={()=>course(true)}>{t("下楼","Descend")} ↘</button>
    </div>
  </div>;
}
