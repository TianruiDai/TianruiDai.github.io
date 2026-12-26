// Canvas projection of the same meshes on machines without WebGL2.
import * as T from "three";
export function drawFallback(c:CanvasRenderingContext2D,camera:T.Camera, objects:{
  solid:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;deform:boolean;
}[],grid:boolean,selection:T.LineSegments,dark:boolean){
  const {width:w,height:h}=c.canvas;
  function project(v:T.Vector3){
    const q=v.clone().project(camera);
    return [(1+q.x)*w/2,(1-q.y)*h/2,q.z];
  }
  function line(a:number[],b:number[]){
    c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.stroke();
  }
  c.clearRect(0,0,w,h);
  if(grid){
    c.strokeStyle=dark?"#63848238":"#527d7326";
    for(let i=-20;i<=20;i++)for(let j=-20;j<20;j++){
      const a=project(new T.Vector3(.5*i,.5*j,0));
      if(a[2]>1)continue;
      for(const d of [[.5,0],[0,.5]]){
        const b=project(new T.Vector3(.5*i+d[0],.5*j+d[1],0));
        if(b[2]<1)line(a,b);
      }
    }
  }
  const list=objects.map(o=>{
    o.solid.updateMatrixWorld();
    const b=new T.Box3().setFromObject(o.solid),center=b.getCenter(new T.Vector3());
    const point=project(center.clone().setZ(0));
    const s=b.getSize(new T.Vector3()),r=Math.abs(project(center.clone().setZ(0).addScaledVector(new T.Vector3().setFromMatrixColumn(camera.matrix,0),s.x*.86))[0]-point[0]);
    if(r>0 && point[2]<1){
      c.save();c.translate(point[0],point[1]);c.scale(1,.44);
      const grad=c.createRadialGradient(0,0,0,0,0,r);grad.addColorStop(0,"#0f21264e");grad.addColorStop(1,"#0f212600");
      c.fillStyle=grad;c.fillRect(-r,-r,2*r,2*r);c.restore();
    }
    return {...o,z:project(center)[2]};
  });
  for(const {solid,deform} of list.sort((a,b)=>b.z-a.z)){
    const geom=solid.geometry,attr=geom.getAttribute("position"),index=geom.index?.array;
    if(!index || attr.count>60000)continue;
    const p=Array.from({length:attr.count},(_,i)=>new T.Vector3().fromBufferAttribute(attr,i).applyMatrix4(solid.matrixWorld));
    const q=p.map(project);
    const light=new T.Vector3(-.4,-.45,.8).normalize();
    for(let i=0;i<index.length;i+=3){
      const [u,v,t]=[index[i],index[i+1],index[i+2]],a=q[u],b=q[v],d=q[t];
      if(a[2]>1||(b[0]-a[0])*(d[1]-a[1])>=(b[1]-a[1])*(d[0]-a[0])) continue;
      const n=p[v].clone().sub(p[u]).cross(p[t].clone().sub(p[u])).normalize();
      const bright=.52+.8*Math.max(0,n.dot(light));
      c.fillStyle=solid.material.color.clone().multiplyScalar(bright).getStyle();
      c.strokeStyle=deform?"#203b4366":c.fillStyle;
      c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.lineTo(d[0],d[1]);c.closePath();c.fill();c.stroke();
    }
  }
  if(selection.visible){
    selection.updateMatrixWorld();c.strokeStyle=dark?"#bbec58":"#1c6849";
    const a=selection.geometry.getAttribute("position");
    const pt=(i:number)=>project(new T.Vector3().fromBufferAttribute(a,i).applyMatrix4(selection.matrixWorld));
    for(let i=0;i<a.count;i+=2)line(pt(i),pt(i+1));
  }
}
