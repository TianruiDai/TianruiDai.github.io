import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { createWorld } from "./physics";
import type { Body, Scene, Replay, Vec3 } from "./types";
import { drawFallback } from "./wire";

const V = T.Vector3;
type View = "orbit" | "front" | "top";
type Visual = {
  solid: T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  mesh?: T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
  shadow: T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
  deform: boolean;
};

function makeShadow() {
  const img=document.createElement("canvas");
  img.width=img.height=128;
  const ctx=img.getContext("2d")!;
  const color=ctx.createRadialGradient(64,64,0,64,64,64);
  color.addColorStop(0,"#071620c4");color.addColorStop(.48,"#14283088");color.addColorStop(1,"#14283000");
  ctx.fillStyle=color; ctx.fillRect(0,0,128,128);
  return new T.CanvasTexture(img);
}

function makeGrid() {
  const geom=new T.PlaneGeometry(160,160);
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{ink:{value:new T.Color()},fade:{value:new T.Vector2()},radius:{value:9}},
    vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader:`uniform vec3 ink;
      uniform vec2 fade;uniform float radius;varying vec2 p;
      float line(vec2 x){
        vec2 g=abs(fract(x-0.5)-0.5)/max(fwidth(x),vec2(0.001));
        return 1.0-min(min(g.x,g.y),1.0);
      }
      void main(){
        float a=(.15*line(p*2.0)+.17*line(p)+.22*line(p/5.0));
        gl_FragColor=vec4(ink,a*(1.0-smoothstep(.12,1.0,length(p-fade)/radius)));
        #include <colorspace_fragment>
      }`
  });
  const grid=new T.Mesh(geom,mat);grid.renderOrder=-10;return grid;
}

function makeCorners() {
  const points:number[]=[];
  for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){
    const p=[x*.5,y*.5,z*.5];
    for(let k=0;k<3;k++)points.push(...p,...p.map((v,i)=>v*(k===i?.78:1)));
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(points,3));
  const line=new T.LineSegments(g,new T.LineBasicMaterial({transparent:true,opacity:.92,depthTest:false}));
  line.renderOrder=10;
  return line;
}

function dispose(obj:T.Object3D) {
  obj.traverse(c=>{
    if(c instanceof T.Mesh || c instanceof T.LineSegments) {
      c.geometry.dispose();
      for(const m of Array.isArray(c.material)?c.material:[c.material]) m.dispose();
    }
  });
}

export class Viewport {
  private root=new T.Scene();
  private camera=new T.PerspectiveCamera(30,1,.03,300);
  private grid=makeGrid();
  private corners=makeCorners();
  private canvas=document.createElement("canvas");
  private renderer?:T.WebGLRenderer;
  private fallback?:CanvasRenderingContext2D;
  private data:Scene={schema:"physim/1",bodies:[],gravity:9.81};
  private world=createWorld(this.data);
  private replay?:Replay;
  private visuals:Visual[]=[];
  private shadowTex=makeShadow();
  private target=new V(0,0,1);
  private azimuth=.49;
  private elevation=.44;
  private distance=10;
  private selected="";
  private dark=false;
  private width=1;
  private height=1;
  private dragging?:{x:number;y:number; a:number;e:number;id:string;start?:T.Vector3};
  private pointers=new Map<number,[number,number]>();
  private observer:ResizeObserver;
  private theme:MutationObserver;
  private abort=new AbortController();
  private axes:HTMLCanvasElement=document.createElement("canvas");
  private pick=new T.Raycaster();
  private t=0;
  private frame=0;
  private dirty=false;

  constructor(private host:HTMLElement, onSelect:(id:string)=>void, onMove:(id:string,p:Vec3)=>void, onOrbit:()=>void){
    this.camera.up.set(0,0,1);
    this.canvas.className="ps-surface"; this.axes.className="ps-axes";
    this.axes.width=this.axes.height=160;
    const gl=this.canvas.getContext("webgl2",{alpha:true,antialias:true,preserveDrawingBuffer:true});
    if(gl){
      this.renderer=new T.WebGLRenderer({canvas:this.canvas,context:gl,alpha:true,antialias:true});
      this.renderer.shadowMap.enabled=true;
      this.renderer.shadowMap.type=T.PCFSoftShadowMap;
    } else {this.fallback=this.canvas.getContext("2d")!;}
    host.append(this.canvas,this.axes);
    const sun=new T.DirectionalLight(0xfffbef,2.15);
    sun.position.set(-5,-4,9);sun.castShadow=true;
    Object.assign(sun.shadow.camera,{left:-8,right:8,bottom:-8,top:8,near:.01,far:32});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.mapSize.set(1024,1024); sun.shadow.normalBias=.014;sun.shadow.bias=-.0003;
    const rim=new T.DirectionalLight(0xe6f8ff,1.4);rim.position.set(2,4,3);
    const bounce=new T.HemisphereLight(0xf7ffff,0xc6d6ef,1.42);
    const floor=new T.Mesh(new T.PlaneGeometry(80,80),new T.ShadowMaterial({opacity:.105,color:0x182f38,depthWrite:false}));
    floor.receiveShadow=true;floor.position.z=-.002;floor.renderOrder=-8;
    this.root.add(this.grid,sun,rim,bounce,floor,this.corners);
    const repaint=()=>{
      this.dark=document.documentElement.dataset.theme==="night";
      this.grid.material.uniforms.ink.value.set(this.dark?0x8eb2ae:0x6b8881);
      this.corners.material.color.set(this.dark?0xd1ff76:0x116651);
      this.invalidate();
    };
    this.theme=new MutationObserver(repaint); this.theme.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});repaint();
    this.observer=new ResizeObserver(()=>this.resize()); this.observer.observe(host);
    this.resize();
    const canvas=this.canvas,options={signal:this.abort.signal};
    const pinch=()=>{const [[a,b],[c,d]]=Array.from(this.pointers.values());return Math.max(1,Math.hypot(a-c,b-d))};
    canvas.addEventListener("pointerdown",ev=>{
      if(ev.button!==0)return;
      canvas.setPointerCapture(ev.pointerId);
      this.pointers.set(ev.pointerId,[ev.clientX,ev.clientY]);
      if(this.pointers.size!==1){this.dragging=undefined;return;}
      this.ray(ev);
      const hit=this.pick.intersectObjects(this.visuals.map(v=>v.solid),false)[0]?.object;
      const id=hit?.userData.id??"";
      const b=this.data.bodies.find(b=>b.id===id);
      this.dragging={x:ev.clientX,y:ev.clientY,a:this.azimuth,e:this.elevation,id,
        start:b&&!this.t&&!this.replay&&this.elevation>.08?this.plane(b.position[2]):undefined};
      if(b)onSelect(id);
    },options);
    canvas.addEventListener("pointermove",ev=>{
      const p=this.pointers;
      if(p.size===2 && p.has(ev.pointerId)){
        const d=pinch();p.set(ev.pointerId,[ev.clientX,ev.clientY]);this.zoom(d/pinch());return;
      }
      const drag=this.dragging;
      if(!drag){if(!p.size){this.ray(ev);canvas.style.cursor=this.pick.intersectObjects(this.visuals.map(v=>v.solid),false).length?"pointer":"grab";}return;}
      const x=ev.clientX-drag.x, y=ev.clientY-drag.y;
      if(Math.hypot(x,y)<3)return;
      canvas.style.cursor="grabbing";
      if(drag.start&&!this.t){
        this.ray(ev);
        const d=this.plane(drag.start.z)?.sub(drag.start);
        const index=this.data.bodies.findIndex(b=>b.id===drag.id);
        if(d && index>=0) {
          const b=this.data.bodies[index];
          const pos=this.world.bodies[index].position;
          const coord=(v:number)=>Math.round(T.MathUtils.clamp(v,-6,6)*100)/100;
          const dx=coord(b.position[0]+d.x)-pos[0],dy=coord(b.position[1]+d.y)-pos[1];
          pos[0]+=dx;pos[1]+=dy;
          const v=this.world.bodies[index].vertices;
          if(v)for(let i=0;i<v.length;i+=3){v[i]+=dx;v[i+1]+=dy;}
          this.sync();this.invalidate();
        }
      } else {
        this.azimuth=drag.a-.007*x; this.elevation=T.MathUtils.clamp(drag.e+.006*y,.03,1.565);
        this.cameraUpdate();onOrbit();
      }
    },options);
    const up=(ev:PointerEvent)=>{
      const d=this.dragging;
      this.pointers.delete(ev.pointerId);this.dragging=undefined;canvas.style.cursor="grab";
      if(d?.start&&!this.t && Math.hypot(ev.clientX-d.x,ev.clientY-d.y)>=3){
        const b=this.world.bodies.find(b=>b.id===d.id);
        if(b)onMove(d.id,[...b.position] as Vec3);
      }
    };
    canvas.addEventListener("pointerup",up,options);canvas.addEventListener("pointercancel",up,options);
    canvas.addEventListener("wheel",e=>{e.preventDefault();this.zoom(Math.exp(T.MathUtils.clamp(e.deltaY,-150,150)*.0016));},{...options,passive:false});
  }
  private ray(e:PointerEvent){
    const r=this.canvas.getBoundingClientRect();
    this.pick.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/this.width-1,1-2*(e.clientY-r.top)/this.height),this.camera);
  }
  private plane(z:number){return this.pick.ray.intersectPlane(new T.Plane(new V(0,0,1),-z),new V())??undefined;}
  private resize(){
    const changed=this.width>1&&this.visuals.length>0;
    this.width=Math.max(this.host.clientWidth,1);this.height=Math.max(this.host.clientHeight,1);
    const pixel=Math.min(devicePixelRatio,2);
    if(this.renderer){this.renderer.setPixelRatio(pixel);this.renderer.setSize(this.width,this.height,false);}
    else {this.canvas.width=this.width*pixel;this.canvas.height=this.height*pixel;}
    this.camera.aspect=this.width/this.height;this.camera.updateProjectionMatrix();
    if(changed){this.fit(this.elevation>1.56?"top":this.elevation<.04?"front":"orbit");return;}
    this.cameraUpdate();
  }
  private cameraUpdate(){
    const c=Math.cos(this.elevation);
    this.camera.position.set(c*Math.sin(this.azimuth),-c*Math.cos(this.azimuth),Math.sin(this.elevation))
      .multiplyScalar(this.distance).add(this.target);
    this.camera.lookAt(this.target);this.camera.updateMatrixWorld();
    this.grid.material.uniforms.fade.value.set(this.target.x,this.target.y);
    this.grid.material.uniforms.radius.value=this.distance*.75;
    const ctx=this.axes.getContext("2d")!;
    ctx.clearRect(0,0,160,160);
    (["X","Y","Z"] as const).forEach((letter,i)=>{
      const a=new V().setComponent(i,1).transformDirection(this.camera.matrixWorldInverse);
      ctx.fillStyle=ctx.strokeStyle=["#df624a","#289974","#5a83d7"][i];
      ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(78,88);ctx.lineTo(78+a.x*42,88-a.y*42);ctx.stroke();
      ctx.font="bold 21px monospace";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(letter,78+a.x*59,88-a.y*59);
    });
    this.invalidate();
  }
  zoom(factor:number){this.distance=T.MathUtils.clamp(this.distance*factor,1.25,66);this.cameraUpdate();}
  fit(view:View="orbit"){
    this.azimuth=view==="orbit"?.49:0;
    this.elevation=view==="top"?1.5707:view==="front"?.03:.43;
    const box=new T.Box3();
    for(const v of this.visuals)box.expandByObject(v.solid);
    if(box.isEmpty())box.set(new V(-2,-2,0),new V(2,2,2.5));
    box.min.z=Math.min(0,box.min.z);
    box.getCenter(this.target);
    this.target.z*=.87;
    this.distance=12;this.cameraUpdate();
    let d=4;
    const right=new V().setFromMatrixColumn(this.camera.matrix,0);
    const up=new V().setFromMatrixColumn(this.camera.matrix,1);
    const out=new V().setFromMatrixColumn(this.camera.matrix,2);
    for(const v of this.visuals){
      const b=new T.Box3().setFromObject(v.solid);
      for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){
        const r=new V(x,y,z).sub(this.target);
        d=Math.max(d,r.dot(out)+Math.max(Math.abs(r.dot(right))/this.camera.aspect*1.26,Math.abs(r.dot(up))*1.38)/Math.tan(Math.PI/12));
      }
    }
    this.distance=this.visuals.length?d:10;
    this.cameraUpdate();
  }
  gridOn(visible:boolean){this.grid.visible=visible;this.invalidate();}
  select(id:string){this.selected=id;this.sync();this.invalidate();}
  setScene(s:Scene,replay?:Replay){
    this.data=s;this.replay=replay;this.world=createWorld(s);this.t=0;
    for(const v of this.visuals){this.root.remove(v.solid,v.shadow);dispose(v.solid);dispose(v.shadow);}
    this.visuals=s.bodies.map((b:Body,i)=>{
      const state=this.world.bodies[i],surface=replay?.meshes?.[b.id];
      const triangles=surface?.triangles??(!replay?state.triangles:undefined);
      const vertices=surface?.vertices[0]??(!replay?state.vertices:undefined);
      let geometry:T.BufferGeometry;
      if(vertices&&triangles){
        geometry=new T.BufferGeometry();
        geometry.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
        geometry.setIndex(Array.isArray(triangles)?triangles:new T.BufferAttribute(triangles,1));
      }else geometry=b.shape==="sphere"?new T.SphereGeometry(b.size[0]/2,40,28):this.fallback?new T.BoxGeometry(...b.size):
        new RoundedBoxGeometry(...b.size,4,Math.min(.055,Math.min(...b.size)*.081));
      const solid=new T.Mesh(geometry,new T.MeshStandardMaterial({color:b.color,metalness:.09,roughness:.39,side:T.DoubleSide,
        flatShading:Boolean(vertices)&&b.shape==="box"}));
      solid.castShadow=true;solid.receiveShadow=b.fixed;solid.userData.id=b.id;
      const mesh=b.kind==="soft"?new T.Mesh(geometry,new T.MeshBasicMaterial({
        wireframe:true,color:0x102c38,transparent:true,opacity:.29,depthWrite:false
      })):undefined;
      if(mesh)solid.add(mesh);
      const shadow=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:this.shadowTex,depthWrite:false,transparent:true}));
      shadow.renderOrder=-5;this.root.add(solid,shadow);
      return {solid,mesh,shadow,deform:Boolean(vertices)};
    });
    this.sync();this.invalidate();
  }
  private sync(){
    const sel=this.data.bodies.findIndex(b=>b.id===this.selected);
    this.corners.visible=sel>=0;
    const ix=this.replay?Math.min(this.replay.frames.length-1,Math.round(this.t/this.replay.dt)):0;
    this.visuals.forEach(({solid,shadow,deform},i)=>{
      const b=this.data.bodies[i],state=this.world.bodies[i],pose=this.replay?.frames[ix][i];
      if(deform){
        const v=this.replay?.meshes?.[b.id]?.vertices[ix]??state.vertices!;
        const p=solid.geometry.getAttribute("position");p.array.set(v);
        p.needsUpdate=true; solid.geometry.computeVertexNormals();solid.geometry.computeBoundingBox();solid.geometry.computeBoundingSphere();
      }else{
        solid.position.fromArray(pose??state.position);
        solid.quaternion.fromArray(pose??state.quaternion,pose?3:0).normalize();
      }
      const bound=new T.Box3().setFromObject(solid);
      const c=bound.getCenter(new V()),s=bound.getSize(new V());
      shadow.position.set(c.x,c.y,.003);
      shadow.scale.set(s.x*1.7+c.z*.47,s.y*1.7+c.z*.47,1);
      shadow.material.opacity=.38/(1+Math.max(0,bound.min.z)*1.6);
      if(sel===i) {this.corners.position.copy(c);this.corners.scale.copy(s).addScalar(.12);}
    });
  }
  get time(){return this.t;}
  get ended(){return !!this.replay&&this.t>=this.replay.dt*(this.replay.frames.length-1);}
  step(dt:number){
    if(this.replay){
      this.t=Math.min(this.t+dt,(this.replay.frames.length-1)*this.replay.dt);
    }else {
      for(let i=0;i<Math.round(dt*120);i++)this.world.step(1/120);
      this.t=this.world.time;
    }
    this.sync();this.render();
  }
  reset(){this.world=createWorld(this.data);this.t=0;this.sync();this.invalidate();}
  private invalidate(){
    if(!this.dirty){this.dirty=true;this.frame=requestAnimationFrame(()=>{this.dirty=false;this.render();});}
  }
  private render(){
    if(this.renderer)this.renderer.render(this.root,this.camera);
    else drawFallback(this.fallback!,this.camera,this.visuals,this.grid.visible,this.corners,this.dark);
  }
  destroy(){
    cancelAnimationFrame(this.frame);this.abort.abort();this.theme.disconnect();this.observer.disconnect();
    dispose(this.root);this.shadowTex.dispose();
    this.root.traverse(c=>{if(c instanceof T.DirectionalLight)c.dispose()});
    this.renderer?.dispose();this.canvas.remove();this.axes.remove();
  }
}
