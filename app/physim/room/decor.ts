import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type {Item} from "./model";

type P = [number,number,number];
type Ink = T.ColorRepresentation;
const V = T.Vector3;
const oak = "#bd8855", walnut = "#815231", linen = "#f4eee2", dark = "#354541";
const tone = (c: Ink, s: number) => new T.Color(c).multiplyScalar(s);

// Bake parts and their local colours together. A furnishing is one draw call
// and has a single transform that can be replaced by the simulator's pose.
export class Model {
  points:number[]=[];
  normals:number[]=[];
  colors:number[]=[];
  indices:number[]=[];

  part(g:T.BufferGeometry, ink:Ink, p:P, r:P=[0,0,0], s:P=[1,1,1]) {
    const col = new T.Color(ink);
    const matrix = new T.Matrix4().compose(new V(...p),new T.Quaternion().setFromEuler(new T.Euler(...r)),new V(...s));
    const normal = new T.Matrix3().getNormalMatrix(matrix);
    const pts=g.getAttribute("position"), ns=g.getAttribute("normal");
    const start=this.points.length/3, v=new V();
    for(let i=0;i<pts.count;i++){
      v.fromBufferAttribute(pts,i).applyMatrix4(matrix);
      this.points.push(v.x,v.y,v.z);
      v.fromBufferAttribute(ns,i).applyNormalMatrix(normal);
      this.normals.push(v.x,v.y,v.z);
      // Warm indirect light falls off beneath horizontal surfaces.
      const shade=1+.21*Math.min(0,v.z);
      this.colors.push(col.r*shade,col.g*shade,col.b*shade);
    }
    const index=g.getIndex();
    for(let i=0;i<(index?.count??pts.count);i++)this.indices.push(start+(index?index.getX(i):i));
    g.dispose();
  }
  box(p:P, size:P, ink:Ink, radius=0, r?:P) {
    this.part(radius ? new RoundedBoxGeometry(...size,radius>.04?2:1,radius) : new T.BoxGeometry(...size),ink,p,r);
  }
  cone(p:P, top:number, bottom:number, h:number, ink:Ink, r:P=[Math.PI/2,0,0], sides=16) {
    this.part(new T.CylinderGeometry(top,bottom,h,sides),ink,p,r);
  }
  rod(a:P, b:P, radius:number, ink:Ink, tip=radius){
    const v=new V(...b).sub(new V(...a));
    const len=v.length();
    const g=new T.CylinderGeometry(tip,radius,len,10);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),v.normalize()));
    this.part(g,ink,[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2]);
  }
  mesh(cast=true){
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(this.points,3));
    g.setAttribute("normal",new T.Float32BufferAttribute(this.normals,3));
    g.setAttribute("color",new T.Float32BufferAttribute(this.colors,3));
    g.setIndex(this.indices);
    const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.83});
    const mesh=new T.Mesh(g,m);
    mesh.castShadow=cast;
    mesh.receiveShadow=true;
    return mesh;
  }
}

function legs(m:Model,x:number,y:number,height:number,d:number,ink:Ink,spread=0) {
  for(const dx of [-1,1])for(const dy of [-1,1]){
    m.rod([dx*x,dy*y,.003],[dx*(x-spread),dy*(y-spread),height],d*.40,ink,d*.55);
  }
}

function sofa(m:Model,c:Ink):P{
  const shadow=tone(c,.66),trim=tone(c,.88);
  legs(m,.705,.264,.135,.066,walnut);
  m.box([0,0,.138],[1.55,.67,.064],walnut,.018);
  m.box([0,0,.218],[1.63,.724,.132],shadow,.04);
  m.box([0,.276,.485],[1.54,.188,.55],trim,.063);
  for (const s of [-1,1]) {
    m.box([s*.75,-.005,.399],[.15,.73,.382],trim,.058);
    m.box([s*.338,-.071,.357],[.672,.593,.158],c,.055);
    m.box([s*.338,.13,.577],[.678,.198,.347],c,.062,[-.134,0,0]);
    m.box([s*.532,-.062,.543],[.261,.15,.254],s>0?"#f6ddaa":"#eb9061",.052,
      [-.29,s*.17,-s*.31]);
  }
  return [1.65,.74,.76];
}

function book(m:Model,x:number,y:number,z:number,c:Ink,r:number){
  m.box([x,y,z],[.25,.175,.035],c,.004,[0,0,r]);
  m.box([x,y-.002,z],[.235,.176,.024],"#efebd9",0,[0,0,r]);
}

function lowTable(m:Model,c:Ink):P{
  legs(m,.443,.198,.35,.046,walnut,.026);
  m.box([0,0,.113],[.925,.423,.036],tone(c,.79),.013);
  book(m,.222,-.066,.148,"#436b6c",.02);
  book(m,.218,-.046,.181,"#eaa55d",.12);
  m.box([0,0,.345],[1.03,.52,.05],c,.022);
  return [1.03,.52,.37];
}

function table(m:Model,c:Ink):P{
  legs(m,.53,.322,.69,.063,oak,.033);
  for(const s of [-1,1]){
    m.box([0,s*.286,.633],[1,.041,.087],tone(c,.79),.01);
    m.box([s*.493,0,.633],[.04,.564,.087],tone(c,.79),.01);
  }
  m.box([0,0,.69],[1.2,.78,.056],c,.026);
  m.box([0,0,.719],[1.135,.248,.002],linen,.001);
  for(const side of [-1,1])for(const stripe of [.09,.115])
    m.box([0,side*stripe,.7201],[1.135,.007,.0004],tone(c,.9));
  return [1.2,.78,.72];
}

function seat(m:Model,c:Ink):P{
  legs(m,.186,.182,.424,.048,oak,.033);
  m.box([0,-.024,.402],[.408,.409,.061],oak,.021);
  m.box([0,-.028,.449],[.46,.424,.08],c,.039);
  for(const x of [-.159,.159])m.rod([x,.147,.392],[x,.214,.762],.019,oak);
  m.box([0,.191,.729],[.455,.069,.176],c,.033,[-.14,0,0]);
  return [.46,.48,.82];
}

function cabinet(m:Model,c:Ink):P{
  legs(m,.57,.144,.175,.047,walnut);
  m.box([0,.012,.384],[1.233,.352,.455],tone(c,.49),.017);
  m.box([0,0,.626],[1.25,.38,.048],c,.012);
  m.box([0,0,.163],[1.233,.376,.036],tone(c,.88),.009);
  for(const s of [-1,1]){
    m.box([s*.418,-.173,.391],[.378,.033,.418],tone(c,.88),.01);
    for(let i=-4;i<=4;i++)m.box([s*.418+i*.039,-.19,.389],[.026,.004,.395],c,.002);
  }
  for(let i=0;i<2;i++){
    m.box([0,-.174,.287+.211*i],[.439,.028,.199],c,.008);
    m.box([0,-.183,.349+.211*i],[.109,.016,.023],dark,.007);
  }
  return [1.25,.38,.65];
}

function bed(m:Model,c:Ink):P{
  // A platform base keeps the full footprint solid at MicroDuck's height.
  m.box([0,0,.04],[1.36,1.82,.08],walnut,.012);
  m.box([0,.003,.176],[1.42,1.874,.224],oak,.023);
  m.box([0,.894,.498],[1.42,.092,.484],oak,.028);
  m.box([0,.846,.544],[1.33,.047,.31],tone(c,.72),.023);
  for(const side of [-1,1]){
    m.box([side*.35,-.935,.168],[.687,.006,.15],tone(oak,.91),.002);
    m.box([side*.35,-.939,.203],[.16,.002,.017],walnut);
  }
  m.box([0,-.036,.358],[1.368,1.76,.182],linen,.064);
  for(const side of [-1,1]){
    m.box([side*.313,.626,.498],[.583,.359,.153],"#fffaf1",.074,[.113,0,-side*.04]);
  }
  // Turned-down duvet, plus a woven runner at the foot of the bed.
  m.box([0,-.248,.452],[1.397,1.358,.132],c,.062);
  m.box([0,.313,.521],[1.38,.221,.05],tone(c,1.26),.024);
  m.box([0,.252,.546],[1.325,.012,.002],linen);
  m.box([0,-.608,.521],[1.387,.322,.025],"#df9b58",.012);
  for(const side of [-1,1])for(const dy of [.102,.126]){
    m.box([0,-.608+side*dy,.534],[1.355,.011,.002],linen);
  }
  return [1.42,1.88,.74];
}

function desk(m:Model,c:Ink,[w,d,h]:P):P{
  // Preserve the same leg and slab widths used by the contact model when resized.
  const leg=Math.min(.06,.12*w,.12*d),slab=Math.min(.065,.13*h);
  const u=leg*1.15/w,v=leg*.58/d,t=slab*.76/h;
  for(const i of [-1,1])for(const j of [-1,1]){
    const x=i*(.575-u),y=j*(.29-v);
    m.box([x,y,(.76-t+.028)/2],[u,v,.76-t-.028],tone(c,.84),Math.min(.008,u/5,v/5));
    m.box([x,y,.014],[u,v,.028],walnut);
  }
  m.box([0,0,.76-t/2-.005],[1.15,.58,t-.01],c,.012);
  // Flush felt mat, an open notebook and a pencil.
  m.box([-.033,0,.753],[.698,.411,.005],"#476e68",.002);
  m.box([-.074,0,.756],[.361,.244,.003],walnut,.001);
  for(const side of [-1,1]){
    const x=-.074+side*.087;
    m.box([x,0,.758],[.168,.233,.003],"#fff8e4",.001);
    for(let j=0;j<5;j++)m.box([x,.061-j*.029,.7597],[.127,.004,.0006],"#bbb3a0");
  }
  m.box([.175,.022,.757],[.012,.206,.006],"#f1b85c",.003,[0,0,-.24]);
  m.cone([.415,.17,.754],.045,.045,.008,tone(c,.53));
  m.cone([.415,.17,.759],.032,.032,.002,dark);
  return [1.15,.58,.76];
}

function counter(m:Model,c:Ink):P{
  const stone="#f6efe1",steel="#9aaead";
  m.box([0,.017,.06],[1.49,.552,.12],tone(c,.48),.009);
  m.box([0,.013,.455],[1.539,.55,.71],tone(c,.53),.008);
  for(const x of [-.57,-.19]){
    m.box([x,-.268,.455],[.372,.045,.685],c,.01);
    m.box([x,-.29,.455],[.29,.002,.60],tone(c,.9));
    m.box([x+Math.sign(-.38-x)*.125,-.292,.698],[.018,.016,.112],walnut,.006);
  }
  for(let i=0;i<3;i++){
    const z=.224+i*.231;
    m.box([.381,-.268,z],[.752,.045,.224],c,.009);
    m.box([.381,-.29,z+.061],[.183,.02,.019],walnut,.007);
  }
  m.box([0,0,.817],[1.553,.594,.028],oak,.009);
  m.box([0,0,.856],[1.56,.6,.059],stone,.012);
  // Both fittings sit flush with the worktop.
  m.box([-.399,.01,.885],[.53,.406,.006],steel,.003);
  m.box([-.399,.01,.888],[.472,.35,.002],"#637777");
  m.cone([-.399,.082,.889],.043,.043,.002,dark);
  for(let i=0;i<4;i++)m.box([-.082+.035*i,0,.886],[.012,.278,.003],steel,.001);
  m.box([.369,.005,.885],[.601,.39,.007],dark,.003);
  for(const side of [-1,1]){
    const r=side<0?.107:.086;
    m.part(new T.RingGeometry(r-.009,r,32),steel,[.369+.139*side,.023,.89]);
  }
  return [1.56,.6,.89];
}

function plant(m:Model,c:Ink):P{
  m.cone([0,0,.128],.144,.11,.256,c,undefined,28);
  m.cone([0,0,.243],.151,.151,.047,tone(c,1.06),undefined,28);
  m.cone([0,0,.266],.132,.132,.006,"#674338");
  const shades=["#316850","#4c9260","#619c61","#719756","#88ad61"];
  for(let i=0;i<17;i++){
    const a=i*2.39996, cos=Math.cos(a), sin=Math.sin(a);
    const len=.21-.145*i/16;
    const end=.416+.354*i/16;
    const start:P=[.33*len*cos,.33*len*sin,.271+(end-.27)*.4];
    m.rod([.017*cos,.017*sin,.25],start,.004,"#547444");
    const shade=shades[(i*3)%shades.length];
    // Each leaf bends out on a rib, with the outside edges tucked down.
    const vertices:number[]=[],idx:number[]=[];
    for(let j=0;j<=6;j++){
      const t=j/6,curve=Math.sin(t*Math.PI),rad=len*(.33+.67*t);
      for(const s of [-1,0,1]){
        const width=curve*.06*s;
        vertices.push(cos*rad-sin*width,sin*rad+cos*width,
          start[2]+t*(end-start[2])+(.025+len*.466-.028*Math.abs(s))*curve);
      }
      if(j>0)for(let q=0;q<2;q++){
        const k=j*3+q;
        idx.push(k-3,k,k+1,k-3,k+1,k-2);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
    g.setIndex(idx);g.computeVertexNormals();
    const back=g.clone();
    back.setIndex(idx.reverse());back.computeVertexNormals();
    m.part(g,shade,[0,0,0]);
    m.part(back,tone(shade,.82),[0,0,0]);
  }
  return [.42,.42,.78];
}

function crate(m:Model,c:Ink):P{
  // The straps stand 1 mm proud, including on the upper and lower faces.
  m.box([0,0,.115],[.228,.228,.228],c,.011);
  const seam=tone(c,1.48);
  m.box([0,0,.115],[.05,.23,.23],seam);
  for (const s of [-1,1]) {
    m.box([s*.07,0,.115],[.09,.05,.23],seam);
    m.box([s*.071,.1152*s,.135],[.036,.0006,.01],tone(c,.34));
  }
  return [.23,.23,.23];
}

function ball(m:Model,c:Ink):P{
  for(const [i,[from,to]] of [[0,.44],[.44,.56],[.56,1]].entries()){
    const g=new T.SphereGeometry(.0775,28,i===1?3:9,0,Math.PI*2,Math.PI*from,Math.PI*(to-from));
    m.part(g,i===1?linen:c,[0,0,0],[Math.PI/3,0,0]);
  }
  return [.155,.155,.155];
}

function divider(m:Model,c:Ink):P{
  m.box([0,0,.676],[1.398,.096,1.229],c,.01);
  m.box([0,0,.04],[1.4,.11,.08],tone(c,.88),.005);
  m.box([0,0,1.303],[1.4,.11,.034],oak,.006);
  return [1.4,.11,1.32];
}

type Detail=Pick<Item,"steps"|"landing"|"closed">;
// The tread tops coincide with the physical boxes. Edge bands and cut
// lines remain visible from above even when a riser is only a few mm high.
function stairs(m:Model,c:Ink,size:P,detail:Detail):P{
  const [length,width,height]=size,n=detail.steps??4,landing=detail.landing??length*.4;
  const rise=height/n,run=(length-landing)/(n-1),cap=Math.min(.027,rise*.47);
  const edge=Math.min(.018,run*.095,width*.045),side=tone(c,.58);
  for(let i=0;i<n;i++){
    const top=rise*(i+1),last=i===n-1,d=last?landing:run;
    const from=-length/2+run*i,x=from+d/2;
    m.box([x,0,(top-cap)/2],[d,width-.5*edge,top-cap],side);
    const count=last?Math.min(20,Math.max(1,Math.round(d/.165))):1;
    for(let j=0;j<count;j++){
      const a=d/count,center=from+a*(j+.5);
      m.box([center,0,top-cap/2],[a,width,cap],tone(c,[1.1,.96,1.02,1.16][(i+j)%4]),Math.min(.004,cap*.32));
      if(j>0)m.box([from+j*a,0,top-cap*.22],[.002,width*.995,cap*.4],side);
    }
    // Walnut nosings with a pair of pale, inset grip marks.
    m.box([from+edge*.5,0,top-cap*.45],[edge,width,cap*.91],tone(c,.39));
    for(const sign of [-1,1]){
      const y=sign*width*.392;
      m.box([from+edge*1.8,y,top-cap*.4],[edge*.42,width*.115,cap*.82],linen);
      m.box([x,sign*(width*.5-edge*.32),top-cap*.475],[d,edge*.64,cap*.97],tone(c,.78));
      if(top-cap>.045)m.box([x,sign*(width*.5-edge*.3),.012],[d,edge*.18,.024],walnut);
    }
  }
  return size;
}

// Two sliding panels and a flush brass guide. When opened, only their
// slim leading edges remain visible against the partition ends.
function slidingDoor(m:Model,c:Ink,size:P,{closed}:Detail):P{
  const [w,d,h]=size,rail=Math.min(.003,h*.02),brass="#d8a65d";
  const trim=Math.min(.032,w*.037,d*.31,h*.08);
  m.box([0,0,rail*.5],[w,d*.94,rail],"#e9d2ae");
  for(const s of [-1,1]){
    m.box([0,d*.23*s,rail*.72],[w,d*.074,rail*.62],walnut);
    m.box([0,d*.29*s,rail*.68],[w,d*.052,rail*.75],brass);
    m.box([s*(w-trim)/2,0,h/2],[trim,d,h],oak,.003);
    const width=closed?w*.5-trim:trim*1.18;
    const x=s*(w/2-trim-width/2),depth=d*.54;
    m.box([x,0,h*.49],[width,depth,h*.968],c,Math.min(trim*.22,.005));
    if(closed){
      for(const dir of [-1,1]){
        // Soft sea-glass panes, divided by thin oak muntins.
        m.box([x,dir*d*.285,h*.617],[width*.86,d*.05,h*.566],"#bed5cd");
        m.box([x,dir*d*.285,h*.173],[width*.86,d*.05,h*.21],tone(c,.82));
        for(const pos of [.344,.62,.892])m.box([x,dir*d*.319,pos*h],[width*.9,d*.032,trim*.5],oak);
        m.box([x,dir*d*.319,h*.617],[trim*.45,d*.034,.56*h],oak);
      }
    }
    const edge=x-s*(width-trim*.55)/2;
    m.box([edge,0,h*.494],[trim*.54,d*.71,h*.98],tone(c,.47),.002);
    m.box([edge,0,h*.435],[trim*.61,d*.83,h*.172],brass,.002);
    m.box([x,0,.974*h],[width,d*.71,.03*h],tone(c,.76));
  }
  return size;
}

const objects:Record<string,[(m:Model,c:Ink,size:P,detail:Detail)=>P,string]>={
  sofa:[sofa,"#85b6a8"],coffee:[lowTable,"#e0b78b"],cabinet:[cabinet,"#b88c65"],
  table:[table,"#d3a97a"],chair:[seat,"#d58952"],plant:[plant,"#e5d8c4"],
  bed:[bed,"#8caeab"],desk:[desk,"#ca9263"],counter:[counter,"#86a69a"],
  wall:[divider,"#e2e1d8"],crate:[crate,"#df9f57"],ball:[ball,"#f17b37"],
  door:[slidingDoor,"#4f867a"],stairs:[stairs,"#ce935b"]
};

/** Furniture faces -Y. Its origin is the rigid body's centre. */
export function makeFurniture(kind:string,size:P,color?:string,detail:Detail={}) {
  const [draw,def]=objects[kind];
  const m=new Model(),[w,d,h]=draw(m,color||def,size,detail);
  const mesh=m.mesh();
  mesh.scale.set(size[0]/w,size[1]/d,size[2]/h);
  if(kind!=="ball")mesh.position.z=-size[2]/2;
  const group=new T.Group();
  group.add(mesh);
  return group;
}

// A small, deterministic parquet map with staggered joints and fine grain.
// The floor mesh owns the texture so replacing a room releases both.
function parquet(w:number,d:number) {
  const mat=new T.MeshStandardMaterial({color:"#ebd2ae",roughness:.94});
  if(typeof document!=="undefined"){
    const canvas=document.createElement("canvas");
    // Repeat a staggered three-row module rather than stretching a texture
    // over a large house. The entire map stays below 1,536 px on each axis.
    const nx=Math.ceil(w/7.68),ny=Math.ceil(d/7.68);
    const row=ny===1?Math.round(d/.18):3*Math.round(d/(ny*.54)),plank=Math.round(w/(nx*1.23));
    const pw=canvas.width=Math.round(w*200/nx),ph=canvas.height=Math.round(d*200/ny);
    const ctx=canvas.getContext("2d");
    if(ctx){
      const h=ph/row,l=pw/plank;
      const wood=["#edd6b8","#e8cfae","#e8d0af","#edd4b0","#e9d0b1","#e6cba9"];
      let seed=407;
      function rnd() { seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296; }
      ctx.fillStyle="#c9b69e";ctx.fillRect(0,0,pw,ph);
      for(let j=0;j<row;j++)for(let i=-1;i<plank;i++){
        const x=l*(i+(j%3)*.333),y=h*j;
        ctx.fillStyle=wood[Math.floor(rnd()*wood.length)];ctx.fillRect(x,y,l-.8,h-1);
        for(let k=0;k<12;k++){
          ctx.strokeStyle=k%2?"#fff9eb28":"#a7754120";ctx.lineWidth=.57;
          const yy=y+h*(.12+rnd()*.76);
          ctx.beginPath();ctx.moveTo(x,yy);
          ctx.bezierCurveTo(x+l*.45,yy-2,x+l*.61,yy+rnd()*5,x+l,yy);ctx.stroke();
        }
      }
      for(const [x,y] of [[58,0],[0,58],[-28,0],[0,-28]]) {
        if((x&&nx>1)||(y&&ny>1))continue;
        const u=x<0?pw:0,v=y<0?ph:0;
        const grad=ctx.createLinearGradient(u,v,u+x,v+y);
        grad.addColorStop(0,"#58433044");grad.addColorStop(.25,"#58433019");grad.addColorStop(1,"#58433000");
        ctx.fillStyle=grad;ctx.fillRect(0,0,pw,ph);
      }
      const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
      tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(nx,ny);
      mat.map=tex;mat.color.set(0xffffff);
      mat.addEventListener("dispose",()=>tex.dispose());
    }
  }
  const floor=new T.Mesh(new T.PlaneGeometry(w,d),mat);
  floor.receiveShadow=true;
  return floor;
}

const H=2.04,D=.092, plaster="#fcfcf7", trim="#e2ded3";

function basicWall(m:Model,w:number,west=false){
  // AO along the skirting and inside corner, baked into the plaster.
  const panel=new T.BoxGeometry(w,D,H,16,1,12);
  m.part(panel,west?tone(plaster,.94):tone(plaster,1.045),[0,D/2,H/2]);
  for(let j=0;j<m.points.length;j+=3){
    const x=m.points[j],z=m.points[j+2];
    const dist=w/2+(west?-x:x);
    const shade=(1-.14*Math.exp(-z*5))*(1-.16*Math.exp(-dist*5));
    for(let k=0;k<3;k++)m.colors[j+k]*=shade;
  }
  m.box([0,D/2,H-.011],[w,D+.005,.028],"#fcfcf4",.005);
  m.box([0,-.012,.048],[w,.024,.096],trim,.005);
  m.box([0,-.023,.091],[w,.009,.015],linen,.003);
}

// Layered original print in an oak frame, looking into the room.
function print(m:Model,x:number,z:number,w:number){
  const h=w*.643;
  m.box([x,-.026,z],[w,.05,h],oak,.015);
  m.box([x,-.053,z],[w-.055,.009,h-.055],"#fffdf8");
  m.box([x,-.059,z],[w*.86,.007,h*.8],"#f8e7cc");
  m.cone([x-.168*w,-.066,z+.135*h],w*.089,w*.089,.008,"#ec8957",[0,0,0],32);
  for(const [i,points] of [
    [[-.43,-.14],[-.12,-.05],[.10,.181],[.17,.22],[.23,.21],[.43,.06]],
    [[-.43,.09],[-.32,.04],[-.22,-.06],[.02,-.16],[.43,-.03]],
    [[-.43,-.29],[-.30,-.23],[-.15,-.24],[.06,-.12],[.27,-.04],[.43,-.07]]
  ].entries()){
    const shape=new T.Shape();
    shape.moveTo(-.43*w,-.4*h);
    for (const [px,pz] of points)shape.lineTo(px*w,pz*h);
    shape.lineTo(.43*w,-.4*h);shape.closePath();
    m.part(new T.ShapeGeometry(shape),["#9bbc9e","#689883","#32685e"][i],[x,-.071-i*.002,z],[Math.PI/2,0,0]);
  }
}

function windowBay(m:Model,x:number,z:number,w:number,h:number){
  const frame="#fffef7";
  m.box([x,-.013,z],[w,.026,h],"#9db6b0");
  const from=m.colors.length;
  m.box([x,-.028,z],[w-.02,.006,h-.015],0xffffff);
  const ceiling=tone("#aadaef",1.32),horizon=tone("#f5fcff",1.4);
  for(let j=from;j<m.colors.length;j+=3){
    const sky=m.points[j+2]<z?horizon:ceiling;
    m.colors[j]=sky.r;m.colors[j+1]=sky.g;m.colors[j+2]=sky.b;
  }
  // A pale tree line lets the mullions read against the sky.
  const hills=new T.Shape();
  hills.moveTo(-.49*w,-.49*h);
  hills.lineTo(-.49*w,-.29*h);
  hills.quadraticCurveTo(-.32*w,-.18*h,-.14*w,-.31*h);
  hills.quadraticCurveTo(0,-.39*h,.18*w,-.21*h);
  hills.quadraticCurveTo(.32*w,-.12*h,.49*w,-.09*h);
  hills.lineTo(.49*w,-.49*h);
  m.part(new T.ShapeGeometry(hills),tone("#c5e7dc",1.17),[x,-.033,z],[Math.PI/2,0,0]);
  for(const s of [-1,1]){
    m.box([x+s*(w-.04)/2,-.047,z],[.056,.087,h+.04],frame,.007);
    m.box([x,-.047,z+s*h/2],[w,.087,.051],frame,.007);
    m.box([x+s*w*.18,-.045,z],[.029,.051,h],frame,.004);
  }
  m.box([x,-.049,z+.13*h],[w,.056,.03],frame,.004);
  m.box([x,-.073,z-h*.5],[w+.12,.158,.054],"#deb785",.009);
  m.box([x,-.075,z+h*.5],[w+.135,.156,.105],"#dfc7a4",.014);
  for(let i=0;i<3;i++)m.box([x,-.107,z+h*.5-.051*i],[w-.013,.047,.05],"#f5e4c8",.006,[.4,0,0]);
}

function clock(m:Model,x:number,z:number,size:number){
  const axis:P=[0,0,0];
  m.cone([x,-.044,z],size,size,.078,oak,axis,40);
  m.cone([x,-.084,z],size*.88,size*.88,.012,linen,axis,40);
  for(let i=0;i<12;i++){
    const t=i*Math.PI/6;
    m.box([x+size*.711*Math.sin(t),-.092,z+size*.711*Math.cos(t)],[.011,.004,.024],walnut,0,[0,t,0]);
  }
  m.rod([x,-.097,z],[x-size*.48,-.097,z+.042],.009,dark);
  m.rod([x,-.097,z],[x+size*.48,-.097,z+size*.4],.008,dark);
  m.cone([x,-.108,z],.017,.017,.01,"#df653f",axis);
}

function shelf(m:Model,x:number,z:number,w:number){
  m.box([x,-.09,z],[w,.18,.049],oak,.008);
  const colors=["#286556","#669486","#f7dcc1","#d4884f","#517485"];
  for(let i=0;i<5;i++){
    const h=[.235,.206,.19,.226,.191][i];
    m.box([x-w*.35+.048*i,-.087,z+.024+h/2],[.047,.132,h],colors[i],.004);
  }
  const xx=x+w*.25;
  m.cone([xx,-.084,z+.096],.054,.061,.137,"#adc9bd");
  m.cone([xx,-.084,z+.174],.025,.055,.041,"#a0bbae");
  m.cone([xx,-.084,z+.218],.027,.026,.05,"#a7c7b9");
  for(const s of [-1,1]){
    m.rod([xx,-.084,z+.19],[xx+.077*s,-.084,z+.354],.004,"#35564b");
    m.part(new T.SphereGeometry(1,9,7),"#648b69",[xx+s*.082,-.084,z+.357],[0,s*.68,0],[.024,.018,.068]);
  }
}

/** Clear room extents in metres, centred on XY, walkable floor at z=0.
 * North and west are separate groups to allow cutaway views during orbit. */
export function makeRoom(width:number,depth:number){
  const room=new T.Group();
  const base=new Model(),floor=parquet(width,depth);
  const W=width+D*2,L=depth+D*2;
  base.box([0,0,-.101],[W,L,.156],"#c5c1b4",.016);
  base.box([0,0,-.023],[W,L,.042],trim,.009);
  base.box([0,-depth/2-D/2,.045],[W,D,.09],plaster,.007);
  base.box([width/2+D/2,0,.045],[D,L,.09],plaster,.007);
  room.add(base.mesh(false),floor);

  const north=new T.Group(),n=new Model();
  north.name="north";north.position.set(0,depth/2,0);
  basicWall(n,W);
  print(n,-width*.234,1.346,Math.min(1.325,width*.372));
  windowBay(n,width*.237,1.327,Math.min(1.66,width*.397),.984);
  north.add(n.mesh(false));
  const west=new T.Group(),w=new Model();
  west.name="west";west.position.set(-width/2,0,0);west.rotation.z=Math.PI/2;
  basicWall(w,depth,true);
  clock(w,depth*.15,1.513,.208);
  shelf(w,-depth*.22,1.208,Math.min(1.14,depth*.369));
  west.add(w.mesh(false));
  room.add(north,west);
  return room;
}
