import * as T from "three";
import {makeDuck} from "./duck";
import {makeRoom,makeFurniture,Model} from "./decor";
import {paint} from "./flat";
import {clamp,distance,ground,localXY,openDoor,sample,span,type Replay,type Room,type Point,type Vector} from "./model";

export type Camera="orbit"|"top"|"follow";
type Callback={pick:(id:string)=>void; drag:(id:string,p:Point)=>void; orbit:()=>void};
type Touch={start:Point;id:string;offset:Point;screen?:Point;az:number;el:number};
const V=T.Vector3;

function interpolate(a:number[],b:number[],u:number){
  if(u===0)return a;
  const result=a.map((v,i)=>T.MathUtils.lerp(v,b[i],u));
  // Both encodings store a contiguous quaternion at index 3. Spherical
  // interpolation is unchanged by the WXYZ / XYZW permutation.
  T.Quaternion.slerpFlat(result,3,a,3,b,3,u);
  return result;
}

function heading(path:Point[],travel:number,radius:number){
  const a=sample(path,travel-radius).p,b=sample(path,travel+radius).p;
  return Math.atan2(b[1]-a[1],b[0]-a[0]);
}

// The overview is a cutaway. Complete the two open walls and ceiling on
// the onboard camera's layer only, without changing the lighting or physics.
function interior(w:number,d:number){
  const m=new Model(),x=w/2,y=-d/2,trim="#e2ded3";
  m.box([0,0,2.07],[w+.1,d+.1,.06],"#fffdf5");
  m.box([x+.03,0,1.02],[.06,d,2.04],"#f3f1ea");
  m.box([0,y-.03,1.02],[w+.12,.06,2.04],"#faf9f3");
  m.box([x-.012,0,.048],[.024,d,.096],trim);
  m.box([0,y+.012,.048],[w,.024,.096],trim);
  m.box([x-.023,0,.091],[.009,d,.015],"#f4eee2");
  m.box([0,y+.023,.091],[w,.009,.015],"#f4eee2");
  const cy=-.17*d;
  m.box([x-.022,cy,.955],[.044,.95,1.91],"#d5b28c",.007);
  m.box([x-.044,cy,.932],[.012,.84,1.864],"#59716a");
  m.box([x-.051,cy,.935],[.012,.823,1.84],"#91b5a8");
  for(const z of [.445,1.405]){
    m.box([x-.058,cy,z],[.008,.655,.71],"#72968b",.004);
    m.box([x-.06,cy,z],[.009,.63,.68],"#9bbcb0",.004);
  }
  m.rod([x-.058,cy+.33,.923],[x-.105,cy+.33,.923],.024,"#956438");
  m.rod([x-.101,cy+.33,.923],[x-.101,cy+.2,.923],.016,"#d5a567");
  const shell=m.mesh(false);
  shell.layers.set(3);
  return shell;
}

function dispose(obj:T.Object3D){
  obj.removeFromParent();
  obj.traverse(o=>{
    if(o instanceof T.Mesh||o instanceof T.Line||o instanceof T.Sprite){
      if(!(o instanceof T.Sprite))o.geometry.dispose();
      for(const m of Array.isArray(o.material)?o.material:[o.material]){if(m instanceof T.SpriteMaterial)m.map?.dispose();m.dispose();}
    }
  });
}
function pointer(label:string,hex:string){
  const c=document.createElement("canvas");c.width=128;c.height=158;
  const g=c.getContext("2d")!;
  g.fillStyle=hex;g.lineWidth=7;g.strokeStyle="white";
  g.beginPath();g.moveTo(64,149);g.lineTo(21,95);g.arc(64,60,55,2.48,Math.PI*2+.66);g.closePath();g.stroke();g.fill();
  g.textAlign="center";g.textBaseline="middle";g.fillStyle="white";g.font="bold 68px Arial, sans-serif";g.fillText(label,64,63);
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
  const tag=new T.Sprite(new T.SpriteMaterial({map:texture,depthTest:false,transparent:true,depthWrite:false}));
  tag.renderOrder=11;tag.center.set(.5,0);
  return tag;
}
function ring(inner:number,outer:number,hex:string,z:number){
  const m=new T.Mesh(new T.RingGeometry(inner,outer,56),new T.MeshBasicMaterial({color:hex,side:T.DoubleSide}));
  m.position.z=z;return m;
}
// Split dashes exactly at the risers, including rotated staircases. A single
// batched mesh keeps the number of draw calls independent of house size.
function pathLine(room:Room,p:Point[]){
  const group=new T.Group();
  const steps=room.items.filter(o=>o.kind==="stairs");
  const vertices:number[]=[],colors:number[]=[],indices:number[]=[];
  const bone=new T.Color("#fffdf4"),green=new T.Color("#16755a");
  const k=clamp(Math.max(...room.room)/10,1,2.1);
  for(let i=1;i<p.length;i++){
    const a=p[i-1],b=p[i],d=distance(a,b),dx=b[0]-a[0],dy=b[1]-a[1];
    if(d<1e-7)continue;
    const breaks=[0,1];
    for(const stair of steps){
      const [x,y]=localXY(stair,a),[u,v]=localXY(stair,b);
      const [l,w]=stair.size,count=stair.steps!,run=(l-stair.landing!)/(count-1);
      function cut(t:number,other:number,half:number){
        if(t>0&&t<1&&Math.abs(other)<=half+1e-7)breaks.push(t);
      }
      if(x!==u)for(let j=0;j<=count;j++){
        const t=((j===count?l:j*run)-l/2-x)/(u-x);
        cut(t,y+(v-y)*t,w/2);
      }
      if(y!==v)for(const sign of [-1,1]){
        const t=(sign*w/2-y)/(v-y);
        cut(t,x+(u-x)*t,l/2);
      }
    }
    breaks.sort((x,y)=>x-y);
    const n=Math.max(1,Math.round(d/(.164*k)));
    for(let j=1;j<breaks.length;j++){
      const lo=breaks[j-1],hi=breaks[j],mid=(lo+hi)/2;
      const h=steps.length?ground(room,[a[0]+dx*mid,a[1]+dy*mid]):0;
      for(let m=Math.floor(n*lo);m<n*hi;m++){
        const t=Math.max(lo,(m+.14)/n),u=Math.min(hi,(m+.79)/n);
        if(u<=t)continue;
        for(const c of [bone,green]){
          const width=(c===bone?.023:.0135)*k/d,ox=-dy*width,oy=dx*width;
          const z=h+(c===bone?.004:.006),id=vertices.length/3;
          for(const [at,sign] of [[t,-1],[u,-1],[u,1],[t,1]]){
            vertices.push(a[0]+dx*at+ox*sign,a[1]+dy*at+oy*sign,z);
            colors.push(c.r,c.g,c.b);
          }
          indices.push(id,id+1,id+2,id,id+2,id+3);
        }
      }
    }
  }
  if(vertices.length){
    const geom=new T.BufferGeometry();
    geom.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
    geom.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    geom.setIndex(indices);
    group.add(new T.Mesh(geom,new T.MeshBasicMaterial({vertexColors:true})));
  }
  return group;
}
function ambientTexture(){
  const c=document.createElement("canvas");c.width=c.height=128;const g=c.getContext("2d")!;
  const grad=g.createRadialGradient(64,64,12,64,64,64);
  grad.addColorStop(0,"#2a1810a3");grad.addColorStop(.5,"#32180882");grad.addColorStop(1,"#2f201000");
  g.fillStyle=grad;g.fillRect(0,0,128,128);return new T.CanvasTexture(c);
}
function marker(txt:string,color:string){
  const group=new T.Group();
  group.add(ring(.124,.16,"#ffffff",.009),ring(.131,.153,color,.012));
  group.add(ring(.0,.046,color,.012));
  const flag=pointer(txt,color);flag.position.z=txt==="A"?.322:.085;
  flag.name="badge";group.add(flag);return group;
}

// A second camera sees the live links on a separate layer. This keeps the
// two poses identical without duplicating the rig or opening a WebGL context.
function portrait(canvas:HTMLCanvasElement,world:T.Scene,duck:T.Group,texture:T.Texture){
  const ctx=canvas.getContext("2d");
  if(!ctx)return;
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,4);
  camera.up.set(0,0,1);camera.layers.set(1);
  duck.traverse(o=>o.layers.enable(1));
  const key=new T.DirectionalLight(0xfff5e4,2.18);
  const rim=new T.DirectionalLight(0xdcefff,1.04);
  const fill=new T.HemisphereLight(0xffffff,0xc4ced5,1.62);
  const shadow=new T.Mesh(new T.PlaneGeometry(.27,.25),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,map:texture,opacity:.49
  }));
  for(const o of [key,rim,fill,shadow]){o.layers.set(1);world.add(o);}
  const center=new V(),viewport=new T.Vector4();
  const trunk=duck.getObjectByName("trunk_base")!;
  let dirty=true;
  return {
    refresh(){dirty=true;},
    draw(r:T.WebGLRenderer,[x,y,yaw]:Vector,z:number){
      if(!dirty)return;
      dirty=false;
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      const source=r.domElement,dpr=r.getPixelRatio();
      const density=Math.min(dpr,source.width/w,source.height/h);
      const pw=Math.floor(w*density),ph=Math.floor(h*density);
      if(!pw||!ph)return;
      if(canvas.width!==pw)canvas.width=pw;
      if(canvas.height!==ph)canvas.height=ph;
      // Leave space for the head and feet when the trunk tips sideways.
      const q=trunk.quaternion;
      const tilt=T.MathUtils.smoothstep(q.x*q.x+q.y*q.y,.06,.3);
      const scale=Math.min(ph/.34,pw/(.195+.18*tilt));
      camera.right=pw/(2*scale);camera.left=-camera.right;
      camera.top=ph/(2*scale);camera.bottom=-camera.top;
      center.set(x+.008*Math.cos(yaw),y+.008*Math.sin(yaw),z+.136-.05*tilt);
      camera.position.set(.72,.7,.215).applyAxisAngle(camera.up,yaw).add(center);
      camera.lookAt(center);camera.updateProjectionMatrix();
      key.position.set(2.5,-1,4).applyAxisAngle(camera.up,yaw);
      rim.position.set(-2.3,2,1.2).applyAxisAngle(camera.up,yaw);
      shadow.position.set(x,y,z);
      shadow.scale.setScalar(Math.min(1,pw/(scale*.28)));

      // Copy only the inset before the full room overwrites the back buffer.
      r.getViewport(viewport);
      r.setViewport(0,0,pw/dpr,ph/dpr);
      r.setScissor(0,0,pw/dpr,ph/dpr);r.setScissorTest(true);
      try{
        r.render(world,camera);
        ctx.globalCompositeOperation="copy";
        ctx.drawImage(source,0,source.height-ph,pw,ph,0,0,pw,ph);
      }finally{
        r.setScissorTest(false);r.setViewport(viewport);
      }
    },
    clear(){ctx.clearRect(0,0,canvas.width,canvas.height);}
  };
}

export class Stage{
  private canvas=document.createElement("canvas");
  private ray=new T.Raycaster();
  private gl?:T.WebGLRenderer;
  private inset?:ReturnType<typeof portrait>;
  private camera=new T.OrthographicCamera(-3,3,3,-3,.01,90);
  private onboard=new T.PerspectiveCamera(62,1,.002,48);
  private sun?:T.DirectionalLight;
  private world=new T.Scene();
  private duck=makeDuck();
  private stance=this.duck.group.getObjectsByProperty("isGroup",true)
    .filter(g=>g!==this.duck.group)
    .map(g=>({g,position:g.position.clone(),rotation:g.quaternion.clone()}));
  private feet=this.stance.filter(({g})=>g.name.endsWith("_foot"));
  private floor?:T.Group;
  private furniture:T.Group[]=[];
  private shadows:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>[]=[];
  private texture=ambientTexture();
  private route=new T.Group();
  private trail=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:"#157257"}));
  private outline=new T.Box3Helper(new T.Box3(),new T.Color("#13845f"));
  private labels=[marker("A","#158464"),marker("B","#e66129")];
  private room!:Room;
  private path:Point[]=[];
  private mode:Camera="orbit";
  private az=.48;
  private el=.704;
  private magnify=1;
  private zoom2d=1;
  private width=1;
  private height=1;
  private drag?:Touch;
  private pointing="";
  private selected="";
  private listener=new AbortController();
  private watcher:ResizeObserver;
  private points=new Map<number,Point>();
  private robot:Vector=[0,0,0];
  private surface=0;
  private poses:number[][]=[];
  private interactive=true;
  private lastMovie?:Replay;
  private request=0;
  get flat(){return !this.gl;}

  constructor(private host:HTMLElement,private callback:Callback,preview?:HTMLCanvasElement|null){
    const c=this.canvas;
    this.camera.up.set(0,0,1);
    const gl=c.getContext("webgl2",{alpha:true,antialias:true});
    if(gl){
      const r=this.gl=new T.WebGLRenderer({canvas:c,context:gl,alpha:true,antialias:true});
      r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;
      const sun=this.sun=new T.DirectionalLight(0xffefd8,1.85);sun.castShadow=true;
      sun.shadow.mapSize.set(1536,1536);sun.shadow.normalBias=.008;sun.shadow.bias=-.00022;
      const fill=new T.DirectionalLight(0xe7f2ff,.68);fill.position.set(-3,6,4);
      // Layer 1 is the portrait. Only exterior views and the picker need
      // layer 2 (robot meshes), only the onboard camera needs layer 3.
      this.duck.group.traverse(o=>o.layers.set(2));
      this.camera.layers.enable(2);this.ray.layers.enable(2);this.onboard.layers.enable(3);
      this.world.add(sun,fill,new T.HemisphereLight(0xfffefd,0xdedce4,1.82),this.duck.group,this.outline,...this.labels,this.trail);
      this.trail.frustumCulled=false;
      if(preview)this.inset=portrait(preview,this.world,this.duck.group,this.texture);
    }
    this.outline.visible=false;c.className="dr-canvas";host.append(c);
    this.watcher=new ResizeObserver(entries=>{
      this.inset?.refresh();
      if(entries.some(e=>e.target===host))this.resize();else this.render();
    });
    this.watcher.observe(host);
    if(preview&&this.inset)this.watcher.observe(preview);
    const options={signal:this.listener.signal};
    const pinch=()=>{const p=Array.from(this.points.values());return distance(p[0],p[1]);};
    c.addEventListener("wheel",e=>{e.preventDefault();this.zoom(Math.exp(-clamp(e.deltaY,-135,135)*.0018));},{...options,passive:false});
    c.addEventListener("pointerdown",e=>{
      if(!this.room||e.button!==0)return;
      this.points.set(e.pointerId,[e.clientX,e.clientY]);c.setPointerCapture(e.pointerId);
      if(this.points.size!==1||this.mode==="follow"){this.drag=undefined;return;}
      const xy=this.floorPoint(e);if(!xy)return;
      const id=this.pointing||(this.interactive?this.hit(xy):"");
      const center=id==="start"?this.room.start:id==="goal"?this.room.goal:this.room.items.find(i=>i.id===id)?.position;
      this.drag={start:[e.clientX,e.clientY],id,az:this.az,el:this.el,offset:center&&!this.pointing?[center[0]-xy[0],center[1]-xy[1]]:[0,0]};
      if(center&&!this.pointing&&this.gl&&(id==="start"||id==="goal")){
        // Keep the grab point on the raised pin when crossing a riser.
        const base=new V(...center,ground(this.room,center)).project(this.camera);
        const rect=c.getBoundingClientRect();
        this.drag.screen=[e.clientX-rect.left-(1+base.x)*this.width/2,e.clientY-rect.top-(1-base.y)*this.height/2];
        this.drag.offset=[0,0];
      }
      if(id&&!this.pointing)this.callback.pick(id);
    },options);
    c.addEventListener("pointermove",e=>{
      if(!this.room)return;
      if(this.points.size===2&&this.points.has(e.pointerId)){
        const before=pinch();this.points.set(e.pointerId,[e.clientX,e.clientY]);
        if(before>1)this.zoom(pinch()/before);
        return;
      }
      if(this.mode==="follow")return;
      const d=this.drag;
      if(!d){
        const p=this.floorPoint(e);
        c.style.cursor=this.pointing?"crosshair":p&&this.interactive&&this.hit(p)?"pointer":this.gl?"grab":"default";return;
      }
      if(distance(d.start,[e.clientX,e.clientY])<3)return;
      if(d.id){
        const p=this.floorPoint(e);if(p)this.callback.drag(d.id,[p[0]+d.offset[0],p[1]+d.offset[1]]);
        c.style.cursor="grabbing";
      }else if(this.gl){
        if(this.mode!=="orbit"){this.mode="orbit";this.callback.orbit();}
        this.az=d.az-(e.clientX-d.start[0])*.008;
        this.el=clamp(d.el+(e.clientY-d.start[1])*.007,.24,1.56);
        this.render();
      }
    },options);
    c.addEventListener("pointerup",e=>{
      const drag=this.drag;this.drag=undefined;this.points.delete(e.pointerId);
      if(drag?.id&&this.pointing){
        const p=this.floorPoint(e);if(p)this.callback.drag(drag.id,p);
        this.callback.pick(drag.id);
      }
      c.style.cursor=this.mode==="follow"?"default":this.pointing?"crosshair":"grab";
    },options);
    c.addEventListener("pointercancel",e=>{this.points.delete(e.pointerId);this.drag=undefined;},options);
    this.resize();
  }
  private scale2d(){
    const [w,d]=this.room.room;
    return Math.min((this.width-45)/w,(this.height-82)/d)*this.zoom2d;
  }
  private floorPoint(e:PointerEvent):Point|undefined{
    const rect=this.canvas.getBoundingClientRect();
    const [ox,oy]=this.drag?.screen??[0,0];
    const x=e.clientX-rect.left-this.width/2-ox,y=this.height/2-(e.clientY-rect.top)+oy;
    if(!this.gl)return [x/this.scale2d(),y/this.scale2d()];
    this.ray.setFromCamera(new T.Vector2(x*2/this.width,y*2/this.height),this.camera);
    // Clicking a landing should place A or B on the visible surface, not
    // on a distant point where the same screen ray reaches the ground.
    if(this.pointing||this.drag?.id==="start"||this.drag?.id==="goal"){
      const stairs=this.furniture.filter((_,i)=>this.room.items[i]?.kind==="stairs");
      const hit=this.ray.intersectObjects(stairs,true)[0];
      if(hit)return [hit.point.x,hit.point.y];
    }
    const p=this.ray.ray.intersectPlane(new T.Plane(new V(0,0,1),0),new V());
    return p?[p.x,p.y]:undefined;
  }
  private hit(p:Point){
    const r=this.room;
    if(this.gl){
      const hit=this.ray.intersectObjects([...this.labels,this.duck.group,...this.furniture],true)
        .find(({object:o})=>o.visible&&(!(o instanceof T.Mesh)||o.material.opacity>.5))?.object;
      let obj:T.Object3D|undefined=hit;
      while(obj){
        if(obj===this.duck.group||obj===this.labels[0])return "start";
        if(obj===this.labels[1])return "goal";
        const i=this.furniture.indexOf(obj as T.Group);
        if(i>=0)return r.items[i].id;
        obj=obj.parent??undefined;
      }
    }else{
      if(distance(p,r.start)<.2)return "start";
      if(distance(p,r.goal)<.18)return "goal";
      for(const b of r.items){
        const [x,y]=[p[0]-b.position[0],p[1]-b.position[1]],c=Math.cos(b.yaw),s=Math.sin(b.yaw);
        if(Math.abs(x*c+y*s)<=b.size[0]/2&&Math.abs(y*c-x*s)<=b.size[1]/2)return b.id;
      }
    }
    for(const door of r.items){
      if(!openDoor(door))continue;
      const [x,y]=localXY(door,p);
      if(Math.abs(x)<door.size[0]/2&&Math.abs(y)<door.size[1]/2+.055)return door.id;
    }
    return distance(p,r.start)<.2?"start":distance(p,r.goal)<.18?"goal":"";
  }
  private resize(){
    const w=this.width=Math.max(1,this.host.clientWidth),h=this.height=Math.max(1,this.host.clientHeight);
    const density=Math.min(devicePixelRatio,2);
    if(this.gl){this.gl.setPixelRatio(density);this.gl.setSize(w,h,false);}
    else{this.canvas.width=w*density;this.canvas.height=h*density;}
    this.render();
  }
  private shadow(){
    const g=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:this.texture,transparent:true,depthWrite:false,opacity:.41}));
    this.shadows.push(g);this.world.add(g);return g;
  }
  load(s:Room,path:Point[]){
    const old=this.room;this.room=s;this.path=path;
    if(!old||old.room[0]!==s.room[0]||old.room[1]!==s.room[1]){
      if(this.floor)dispose(this.floor);
      if(this.gl){
        this.floor=makeRoom(...s.room);this.floor.add(interior(...s.room));this.world.add(this.floor);
        const sun=this.sun!,radius=Math.max(5,Math.hypot(...s.room)*.5+1);
        sun.position.set(3,-5.6,8).multiplyScalar(radius/5);
        Object.assign(sun.shadow.camera,{left:-radius,right:radius,bottom:-radius,top:radius,near:.01,far:4*radius});
        sun.shadow.camera.updateProjectionMatrix();
      }
    }
    if(this.gl){
      while(this.furniture.length>s.items.length)dispose(this.furniture.pop()!);
      while(this.shadows.length>s.items.length+1)dispose(this.shadows.pop()!);
      while(this.shadows.length<s.items.length+1)this.shadow();
      s.items.forEach((b,i)=>{
        const key=[b.kind,b.color,...b.size,b.closed,b.steps,b.landing].join(";");
        if(this.furniture[i]?.userData.key!==key){
          if(this.furniture[i])dispose(this.furniture[i]);
          const obj=makeFurniture(b.kind,b.size,b.color,b);
          obj.userData.key=key;this.world.add(obj);this.furniture[i]=obj;
        }
      });
      dispose(this.route);this.route=pathLine(s,path);this.world.add(this.route);
      this.labels[0].position.set(...s.start,ground(s,s.start));
      this.labels[1].position.set(...s.goal,ground(s,s.goal));
    }
    this.lastMovie=undefined;this.trail.visible=false;
    this.playhead(0,undefined);
  }
  select(item:string,setting:string){this.selected=item;this.pointing=setting;this.canvas.style.cursor=this.mode==="follow"?"default":setting?"crosshair":"grab";this.render();}
  setView(mode:Camera){
    this.mode=mode;this.drag=undefined;
    this.canvas.style.cursor=mode==="follow"?"default":this.pointing?"crosshair":"grab";
    this.reset();
  }
  zoom(n:number){this.magnify=clamp(this.magnify*n,.68,this.mode==="follow"?2.8:4.5);this.zoom2d=clamp(this.zoom2d*n,.62,1.25);this.render();}
  reset(){this.magnify=this.zoom2d=1;this.az=.47;this.el=.7;this.render();}
  playhead(t:number,replay?:Replay){
    if(!this.room)return;
    const s=this.room;
    const index=replay?clamp(t/replay.dt,0,replay.frames.length-1):0;
    const i=Math.floor(index);
    const frame=replay?.frames[i];
    this.interactive=t===0;
    if(frame&&replay){
      const next=replay.frames[i+1]??frame;
      const q=interpolate(frame.q,next.q,index-i);
      this.duck.pose(q);
      const [x,y,,w,a,b,c]=q;
      this.robot=[x,y,Math.atan2(2*(w*c+a*b),1-2*(b*b+c*c))];
      this.poses=frame.items.map((p,k)=>interpolate(p,next.items[k],index-i));
      if(this.lastMovie!==replay){
        this.trail.geometry.dispose();
        this.trail.geometry=new T.BufferGeometry().setFromPoints(replay.frames.map(({q:[x,y]})=>new V(x,y,.014+ground(s,[x,y]))));
        this.lastMovie=replay;
      }
      this.trail.geometry.setDrawRange(0,i+1);
    }else{
      const path=this.path.length?this.path:[s.start];
      const length=span(path),travel=clamp(t*s.speed,0,length);
      const {p}=sample(path,travel);
      const yaw=heading(path,travel,.07);
      this.duck.group.position.set(...p,0);this.duck.group.rotation.set(0,0,yaw);
      // Ease into and out of the preview gait, landing both feet even
      // when the route length isn't an integer number of strides.
      const gait=T.MathUtils.smoothstep(Math.min(travel,length-travel),0,.055);
      this.duck.walk(travel,t,gait>0);
      if(gait<1){
        for(const {g,position,rotation} of this.stance){
          g.position.lerp(position,1-gait);g.quaternion.slerp(rotation,1-gait);
        }
        // Blending joint angles changes leg reach slightly.
        const foot=Math.min(...this.feet.map(({g})=>g.getWorldPosition(new V()).z));
        if(Number.isFinite(foot))this.duck.group.position.z-=foot;
      }
      this.duck.group.position.z+=ground(s,p);
      this.robot=[...p,yaw];
      this.poses=s.items.map(b=>[...b.position,b.size[2]/2,0,0,Math.sin(b.yaw/2),Math.cos(b.yaw/2)]);
    }
    this.surface=ground(s,[this.robot[0],this.robot[1]]);
    this.trail.visible=!!frame&&t>0;
    this.furniture.forEach((obj,i)=>{
      const p=this.poses[i],size=s.items[i].size;
      obj.position.fromArray(p);obj.quaternion.fromArray(p,3).normalize();
      const st=this.shadows[i],item=s.items[i];
      const height=item.fixed?0:ground(s,[p[0],p[1]]);
      st.visible=!openDoor(item);
      st.position.set(p[0],p[1],.002+height);
      st.rotation.z=obj.rotation.z;st.scale.set(size[0]*1.5+.06,size[1]*1.5+.06,1);
      st.material.opacity=.44/(1+Math.max(0,p[2]-height-size[2]/2)*3);
    });
    const shadow=this.shadows[s.items.length];
    if(shadow){shadow.position.set(this.robot[0],this.robot[1],this.surface+.011);shadow.scale.set(.245,.215,1);}
    this.inset?.refresh();
    this.render();
  }
  private render(){
    if(!this.room||this.request)return;
    this.request=requestAnimationFrame(()=>{this.request=0;this.draw();});
  }
  private draw(){
    if(!this.gl){
      paint(this.canvas,this.room,this.path,this.poses,this.robot,this.selected,this.scale2d()*(this.canvas.width/this.width));return;
    }
    this.inset?.draw(this.gl,this.robot,this.surface);
    const follow=this.mode==="follow";
    if(follow){
      const cam=this.onboard;
      // Extract the rigid pose without inheriting the model's mm-to-m scale.
      this.duck.lens.getWorldPosition(cam.position);
      this.duck.lens.getWorldQuaternion(cam.quaternion);
      cam.aspect=this.width/this.height;
      cam.zoom=this.magnify;
      cam.updateProjectionMatrix();cam.updateMatrixWorld();
      this.floor!.getObjectByName("north")!.visible=true;
      this.floor!.getObjectByName("west")!.visible=true;
      this.outline.visible=false;
      this.labels[0].visible=false;
      const goal=this.labels[1],badge=goal.getObjectByName("badge") as T.Sprite;
      const depth=-goal.position.clone().applyMatrix4(cam.matrixWorldInverse).z;
      // A small marker only when the goal itself is in sight.
      const size=clamp(this.width*.038,22,32)*2*depth/(this.height*cam.projectionMatrix.elements[5]);
      badge.visible=depth>.32;badge.material.depthTest=true;
      badge.position.set(0,0,.11);badge.scale.set(size,size*1.23,1);
      this.gl.render(this.world,cam);
      return;
    }
    const [w,d]=this.room.room,cam=this.camera;
    const top=this.mode==="top";
    const az=top?0:this.az;
    const el=top?Math.PI/2-.0001:this.el;
    const sin=Math.sin(az),cos=Math.cos(az),sl=Math.sin(el),cl=Math.cos(el);
    const look=new V(0,0,top?0:.76);
    const horiz=(w+.19)*Math.abs(cos)+(d+.19)*Math.abs(sin);
    const depth=(w+.19)*Math.abs(sin)+(d+.19)*Math.abs(cos);
    const factor=Math.min((this.width-40)/horiz,(this.height-74)/(depth*sl+2.27*cl));
    const px=Math.max(8,factor*this.magnify);
    cam.right=this.width/px*.5;cam.left=-cam.right;cam.top=this.height/px*.5;cam.bottom=-cam.top;
    const view=new V(cl*sin,-cl*cos,sl);
    cam.position.copy(view).multiplyScalar(22).add(look);
    cam.lookAt(look);cam.updateProjectionMatrix();cam.updateMatrixWorld();
    this.floor!.getObjectByName("north")!.visible=top||cos>-.04;
    this.floor!.getObjectByName("west")!.visible=top||sin>-.04;
    for(const g of this.labels){
      g.visible=true;
      const size=clamp(this.width*.038,23,34)/px;
      const badge=g.getObjectByName("badge") as T.Sprite;
      badge.scale.set(size,size*1.23,1);badge.visible=true;badge.material.depthTest=false;
      if(top)badge.position.set(0,size*.58,.04);else badge.position.set(0,0,g===this.labels[0]?.302:.09);
    }
    const index=this.room.items.findIndex(i=>i.id===this.selected);
    this.outline.visible=index>=0;
    if(index>=0)this.outline.box.setFromObject(this.furniture[index]).expandByScalar(.018);
    this.gl.render(this.world,cam);
  }
  destroy(){
    cancelAnimationFrame(this.request);
    this.listener.abort();this.watcher.disconnect();
    this.inset?.clear();
    this.world.traverse(o=>{if(o instanceof T.DirectionalLight)o.dispose();});
    dispose(this.world);this.texture.dispose();this.gl?.dispose();this.canvas.remove();
  }
}
