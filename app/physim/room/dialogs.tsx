import {useEffect,useRef,useState,type ReactNode} from "react";
import {Glyph} from "../icons";
import {Icon,type Text} from "./controls";
import {isLight,type Room} from "./model";
import {endpoint,PlanningError,requestRoute,type Config,type RemoteRoute} from "./external";

export function Dialog({title,close,t,children,wide=false}:{title:string;close:()=>void;t:Text;children:ReactNode;wide?:boolean}){
  const el=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const d=el.current!;
    d.showModal();
    return ()=>d.close();
  },[]);
  return <dialog ref={el} className={"dr-sheet"+(wide?" dr-wide":"")} aria-label={title}
    onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===el.current)close();}}>
    <section>
      <div className="dr-between dr-title"><h2>{title}</h2><Icon icon="close" label={t("关闭","Close")} action={close}/></div>
      {children}
    </section>
  </dialog>;
}
const services=[
  {name:"DeepSeek",url:"https://api.deepseek.com",model:"deepseek-flash"},
  {name:"OpenRouter",url:"https://openrouter.ai/api/v1",model:"openrouter/auto"},
  {name:"",url:"",model:""}
];
export function PlannerDialog({s,t,apply,close}:{s:Room;t:Text;apply:(p:RemoteRoute)=>void;close:()=>void}){
  const [service,choose]=useState(0),[request,set]=useState<Config>({...services[0],task:""});
  const [busy,wait]=useState(false),[error,warn]=useState("");
  const secret=useRef<HTMLInputElement>(null),pending=useRef<AbortController|null>(null);
  const url=endpoint(request.url);
  const canTouch=s.items.some(isLight);
  const normal=t("绕开物体，到达 B","Avoid objects on the way to B");
  const push=t("先碰小球或木箱，再到 B","Hit a ball or crate, then go to B");
  useEffect(()=>()=>{pending.current?.abort();pending.current=null;},[]);
  function dismiss(){
    pending.current?.abort();pending.current=null;
    if(secret.current)secret.current.value="";
    close();
  }
  function change(value:Partial<Config>){
    if(value.url!==undefined&&secret.current)secret.current.value="";
    set({...request,...value});warn("");
  }
  async function generate(){
    if(pending.current)return;
    const ctl=pending.current=new AbortController();
    const timeout=setTimeout(()=>ctl.abort(),45000);
    warn("");wait(true);
    try{
      const route=await requestRoute(s,{...request,task:request.task.trim()||normal},secret.current?.value??"",ctl.signal);
      if(pending.current===ctl&&!ctl.signal.aborted){dismiss();apply(route);}
    }catch(error){
      if(pending.current!==ctl)return;
      const code=error instanceof PlanningError?error.code:"network";
      warn(ctl.signal.aborted?t("规划超时，请重试。","Request timed out."):({
        url:t("请填入可信的 HTTPS 地址。","Enter a trusted HTTPS endpoint."),
        config:t("请检查 API Key、模型和指令。","Check your API key, model and task."),
        network:t("无法连接。请检查地址及跨域权限（CORS）。","Check the endpoint and browser access (CORS)."),
        auth:t("密钥或模型权限无效。","Check your key and model access."),
        quota:t("额度不足或请求过于频繁。","Quota or rate limit reached."),
        model:t("请求失败，请检查模型名和接口。","Check the model ID and endpoint."),
        response:t("模型未返回有效的路线格式。","Invalid route format from the model."),
        path:t("路线不可行，请调整指令或房间布局。","Invalid route. Try a different task or layout.")
      })[code]);
    }finally{
      clearTimeout(timeout);
      if(pending.current===ctl){pending.current=null;wait(false);}
    }
  }
  return <Dialog title={t("大模型规划","Model planner")} close={dismiss} t={t}>
    <fieldset className="dr-config" disabled={busy}>
      <label>{t("行走指令","Task")}
        <textarea rows={2} maxLength={500} placeholder={normal} value={request.task} onChange={e=>change({task:e.target.value})}/>
      </label>
      <div className="dr-prompts">
        <button onClick={()=>change({task:normal})}>{t("绕开物体","Avoid objects")}</button>
        {canTouch&&<button onClick={()=>change({task:push})}>{t("主动碰撞","Make contact")}</button>}
      </div>
      <div className="dr-provider">
        <label>{t("服务","Provider")}
          <select value={service} onChange={e=>{const k=+e.target.value;choose(k);change(services[k]);}}>
            {services.map((v,i)=><option key={i} value={i}>{v.name||t("自定义","Custom")}</option>)}
          </select>
        </label>
        <label>{t("模型","Model ID")}<input placeholder="Model ID" autoComplete="off" spellCheck={false} maxLength={160} value={request.model} onChange={e=>change({model:e.target.value})}/></label>
      </div>
      {service===2&&<label>Base URL · Chat Completions
        <input type="url" autoComplete="off" spellCheck={false} maxLength={350} placeholder="https://example.com/v1" value={request.url} onChange={e=>change({url:e.target.value})}/>
      </label>}
      <label>API Key<input ref={secret} type="password" disabled={!url} autoComplete="off" spellCheck={false} maxLength={2048}
        placeholder={t("仅本次使用，建议用限额临时密钥","Use a temporary, capped key")}/></label>
    </fieldset>
    <p className="dr-destination">{t("直连 ","Send to ")}<strong>{url?.host||"—"}</strong>
      {t("，发送指令和布局，可能计费。关闭即清除密钥。",". Sends the task and layout. Charges may apply. Closing clears the key.")}</p>
    {error&&<p className="dr-dialog-error" role="alert">{error}</p>}
    <div className="dr-actions">
      <button onClick={dismiss}>{t("取消","Cancel")}</button>
      <button className="dr-go" onClick={generate} disabled={busy||!url}><Glyph n="spark"/>{busy?t("规划中…","Planning…"):t("生成路线","Plan route")}</button>
    </div>
  </Dialog>;
}
