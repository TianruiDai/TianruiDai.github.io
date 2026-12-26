import type { Scene, Body, Vec3, Replay } from "./types";

export const palette = ["#12b69e","#ff9143","#6378ea","#435469","#ce659a","#85bf38","#af83f7","#e1bb32"];
export const capacity = 12;
type Kind = Body["kind"];
type Shape = Body["shape"];

function make(i: number, kind: Kind, shape: Shape, position: Vec3, size: Vec3 | number, props: Partial<Body> = {}): Body {
  return { id: "b" + i, name:"", kind, shape, position,
    size: typeof size === "number" ? [size,size,size] : size,
    velocity:[0,0,0], color:palette[(i-1)%palette.length],
    mass: 1, stiffness:.34, friction:.48, restitution:.36, fixed:false, ...props };
}
const scene = (...bodies: Body[]): Scene => ({schema:"physim/1", gravity:9.81, bodies});
export const presets = [
  {zh:"刚柔碰撞", en:"Mixed impact", scene:scene(
    make(1,"soft","sphere",[-.13,.12,2.14],1.33,{mass:1.5,restitution:.5}),
    make(2,"rigid","sphere",[-1.95,-.44,1.04],.97,{velocity:[.22,0,0],restitution:.74}),
    make(3,"rigid","box",[1.65,.41,.67],1.11,{velocity:[-.3,0,0]}),
    make(4,"rigid","box",[-.07,.02,.19],[1.97,1.91,.38],{fixed:true})
  )},
  {zh:"弹性对照", en:"Elasticity test", scene:scene(
    ...[.1,.48,.88].map((stiffness,i)=>make(i+1,"soft","box",[(i-1)*1.52,0,2],1.14,{stiffness,restitution:.25}))
  )},
  {zh:"刚体堆叠", en:"Rigid stack", scene:scene(
    make(1,"rigid","sphere",[-1.94,-.14,1.8],1.04,{velocity:[4.5,0,.4],mass:3.4}),
    ...[0,1,2,3].map(i=>make(i+2,"rigid","box",[.71,0,.4+.806*i],.8,{restitution:.08}))
  )},
  {zh:"柔性缓冲", en:"Soft landing", scene:scene(
    make(1,"soft","box",[0,0,.37],[2.94,1.8,.74],{stiffness:.13,mass:2.5}),
    make(2,"rigid","sphere",[-.66,0,2.6],1.04,{mass:1.8}),
    make(3,"rigid","box",[.7,0,1.9],.95,{mass:1.5})
  )},
  {zh:"空白场景", en:"Blank scene", scene:scene()},
];

export function displayName(b: Body, zh: boolean) {
  const tag = zh ? (b.kind==="rigid"?"刚性":"柔性")+(b.shape==="sphere"?"球":"块")
    : (b.kind==="rigid"?"Rigid ":"Soft ")+(b.shape==="sphere"?"sphere":"box");
  return b.name || tag+" "+b.id.slice(1).padStart(2,"0");
}
export function addBody(s: Scene, kind: Kind, shape: Shape, source?: Body) {
  let i=1;
  while(s.bodies.some(b=>b.id==="b"+i)) i++;
  const b = make(i,kind,shape,[0,0,1.9],.9,source ? {...source, id:"b"+i, name:"", color:palette[(i-1)%palette.length]} : {});
  const [w,d,h]=b.size;
  const candidates: Vec3[]=[];
  if(source) {
    const [x,y,z]=source.position;
    candidates.push([x+w+.15,y,z],[x-w-.15,y,z],[x,y,z+h+.15]);
  }
  for(const z of [Math.max(h/2,1.8),3.5,5.5,7.5]) {
    for(let r=0;r<=6;r++) {
      for(let x=-r;x<=r;x++)for(let y=-r;y<=r;y++)if(Math.max(Math.abs(x),Math.abs(y))===r)candidates.push([x,y,z]);
    }
  }
  b.position=candidates.find(([x,y,z])=>Math.abs(x)<=6 && Math.abs(y)<=6 && z<=8 && s.bodies.every(o=>
    Math.abs(o.position[0]-x)>(o.size[0]+w)/2+.02 ||
    Math.abs(o.position[1]-y)>(o.size[1]+d)/2+.02 ||
    Math.abs(o.position[2]-z)>(o.size[2]+h)/2+.02)) ?? [0,0,7.5];
  return b;
}

const num = (x: unknown, lo:number, hi:number): x is number =>
  typeof x === "number" && Number.isFinite(x) && x>=lo && x<=hi;
function vector(v: unknown, n:number, lo:number, hi:number) {
  return Array.isArray(v) && v.length===n && v.every(x=>num(x,lo,hi));
}
export function parseScene(input:string): Scene | Replay {
  const file=JSON.parse(input);
  const replay=file?.schema==="physim/replay/1";
  const s = replay ? file.scene : file;
  const reject = (): never => {throw new Error("Invalid PhySim file");};
  if(s?.schema!=="physim/1" || !num(s.gravity,0,20) || !Array.isArray(s.bodies) || s.bodies.length>capacity) reject();
  const ids=new Set<string>();
  const bodies=s.bodies.map((b:Body)=>{
    if(!b || typeof b.id!=="string" || !/^b[1-9][0-9]{0,4}$/.test(b.id) || ids.has(b.id) ||
       typeof b.name!=="string" || b.name.length>36 || typeof b.color!=="string" || !/^#[0-9a-fA-F]{6}$/.test(b.color) ||
       !["rigid","soft"].includes(b.kind) || !["box","sphere"].includes(b.shape) ||
       typeof b.fixed!=="boolean" || (b.fixed && b.kind==="soft") ||
       !num(b.mass,.1,50) || !num(b.stiffness,0,1) || !num(b.friction,0,1) || !num(b.restitution,0,1) ||
       !vector(b.velocity,3,-6,6) || !vector(b.size,3,.25,3) || !vector(b.position,3,-6,8) ||
       Math.abs(b.position[0])>6 || Math.abs(b.position[1])>6 || b.position[2]<b.size[2]/2 ||
       (b.shape==="sphere" && b.size.some(x=>x!==b.size[0]))) reject();
    ids.add(b.id);
    const {id,name,color,kind,shape,size,position,velocity,mass,friction,restitution,stiffness,fixed}=b;
    return {id,name,color,kind,shape,size,position,velocity,mass,friction,restitution,stiffness,fixed};
  });
  const scene:Scene={schema:"physim/1", gravity:s.gravity, bodies};
  if(!replay)return scene;
  const {dt,frames}=file as Replay;
  if(!num(dt,1/1000,1) || !Array.isArray(frames) || frames.length<2 || frames.length>7200 ||
     frames.some(f=>!Array.isArray(f) || f.length!==bodies.length ||
     f.some(p=>!vector(p,7,-1e4,1e4) || Math.abs(Math.hypot(...p.slice(3))-1)>.005))) reject();
  const meshes = file.meshes as Replay["meshes"];
  if(meshes!==undefined) {
    if(!meshes || typeof meshes!=="object" || Array.isArray(meshes)) reject();
    for(const [id,surface] of Object.entries(meshes)) {
      const {vertices,triangles}=surface;
      if(!scene.bodies.some(b=>b.kind==="soft" && b.id===id) ||
         !Array.isArray(vertices) || vertices.length!==frames.length || !Array.isArray(vertices[0])) reject();
      const n=vertices[0].length;
      if(n<9 || n>180000 || n%3 || vertices.some(v=>!vector(v,n,-1e4,1e4)) ||
        !Array.isArray(triangles) || !triangles.length || triangles.length>360000 || triangles.length%3 ||
        triangles.some(x=>!Number.isInteger(x) || x<0 || x>=n/3)) reject();
    }
  }
  return {schema:"physim/replay/1",scene,dt,frames,meshes};
}
