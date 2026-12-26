import type { Point, Room } from "./model";

type Paint = string | CanvasGradient;
const tau=Math.PI*2, green="#087958", orange="#d95626";

// A floor plan for machines without WebGL2. Use the live simulation poses,
// and keep all coordinates in the same XY plane as the editor's picker.
export function paint(canvas:HTMLCanvasElement,s:Room,route:Point[],poses:number[][],
  duck:[number,number,number],selected:string,scale:number):void {
  const ctx=canvas.getContext("2d");
  if(!ctx || !(scale>0))return;
  const c=ctx;
  const {width,height}=canvas;
  const [w,d]=s.room;
  const pixel=width/(canvas.clientWidth||width),px=pixel/scale;
  const top="#ffffff68",shade="#37210630";
  c.save();
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,width,height);
  c.setTransform(scale,0,0,-scale,width/2,height/2);
  c.lineCap="round";c.lineJoin="round";
  function outline(x:number,y:number,a:number,b:number,r:number){
    c.beginPath();
    if(typeof c.roundRect==="function")c.roundRect(x-a/2,y-b/2,a,b,r);
    else c.rect(x-a/2,y-b/2,a,b);
  }
  function panel(x:number,y:number,a:number,b:number,r:number,color:Paint){
    outline(x,y,a,b,r);c.fillStyle=color;c.fill();
  }
  function oval(x:number,y:number,a:number,b:number,color:Paint,angle=0) {
    c.beginPath();c.ellipse(x,y,a,b,angle,0,tau);c.fillStyle=color;c.fill();
  }
  function edge(color:string,width:number){
    c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  function cast(on=true){
    c.shadowBlur=on?scale*.069:0;c.shadowColor=on?"#48362554":"transparent";
    c.shadowOffsetX=on?scale*.029:0;c.shadowOffsetY=on?scale*.051:0;
  }
  function surface(a:number,b:number,r:number,color:string){
    panel(0,0,a,b,r,color);
    const t=c.createLinearGradient(-a*.35,b*.49,a*.2,-b/2);
    t.addColorStop(0,"#ffffff47");t.addColorStop(.4,"#ffffff08");t.addColorStop(1,"#30180621");
    panel(0,0,a,b,r,t);edge(shade,px*.84);
  }
  // Continuous board pattern, cropped at the actual room edges.
  cast();panel(0,0,w+.16,d+.16,.045,"#fffcf5");cast(false);edge("#80674655",px);
  c.save();
  panel(0,0,w,d,0,"#ead3b3");c.clip();
  const n=Math.round(d/.185),h=d/n;
  for(let j=0;j<n;j++)for(let i=-1;i<w/1.15;i++){
    const x=-w/2+(i+(j%3)/3+.5)*1.15,y=-d/2+(j+.5)*h;
    const u=Math.abs(i+7*j);
    panel(x,y,1.15,h,0,["#edd5b5","#f1dec6","#edd8ba","#f2dfc3","#efd9bd"][u%5]);
    edge("#92755438",.67*px);
    if(h>px*6)for(let k=0;k<2;k++)panel(x+.1*k,y+(k-.5)*h*.44,.68,.006,.003,top);
  }
  c.restore();c.strokeStyle="#61452c36";c.lineWidth=1.1*px;c.strokeRect(-w/2,-d/2,w,d);
  const windowWidth=Math.min(1.66,w*.397);
  panel(w*.237,d/2+.04,windowWidth,.046,0,"#9fc7d0");
  for(const side of [-1,1])panel(w*.237+side*windowWidth*.18,d/2+.04,.021,.051,0,"#fffdf8");
  panel(-w/2+.065,-d*.22,.132,Math.min(1.14,d*.369),.01,"#c9a375");

  // Treads and open tracks are walkable. Draw their top faces first so
  // that the dashed route stays visible all the way onto the landing.
  s.items.forEach(item=>{
    if(item.kind!=="stairs"&&item.kind!=="door")return;
    const [u,v]=item.size;
    c.save();c.translate(...item.position);c.rotate(item.yaw);
    if(item.kind==="stairs"){
      const n=item.steps!,last=item.landing!,pitch=(u-last)/(n-1);
      cast();panel(0,0,u,v,.01,"#926345");cast(false);
      for(let j=0;j<n;j++){
        const len=j===n-1?last:pitch,x=-u/2+pitch*j;
        panel(x+len/2,0,len,v,0,item.color);
        panel(x+len/2,0,len,v,0,j===n-1?"#fff5d637":j%2?"#45230b0d":"#fff5d61a");
        panel(x+.009,0,.018,v,0,"#74472d");
        for(const k of [-1,1])panel(x+.03,v*.39*k,.013,v*.111,.001,"#fff4db");
      }
      outline(0,0,u,v,.008);edge(shade,px);
    }else{
      panel(0,0,u,v*.94,.004,"#e5cb9f");
      for(const k of [-1,1]){
        panel(0,k*v*.26,u,v*.076,0,"#936642");
        panel(k*(u*.5-.026),0,.052,v,.006,item.color);
        panel(k*(u*.5-.048),0,.014,v*.78,.002,"#906526");
      }
      if(item.closed){
        panel(0,0,u,v*.71,.004,item.color);
        panel(0,0,.042,v*.82,.003,"#855625");
      }
    }
    c.restore();
  });
  if(route.length>1){
    c.beginPath();c.moveTo(...route[0]);
    for(const p of route.slice(1))c.lineTo(...p);
    edge("#fffdf1cc",px*4.8);
    c.setLineDash([.068+px,.045+px]);edge(green,2.4*px);c.setLineDash([]);
  }
  s.items.forEach((item,i)=>{
    const pose=poses[i];
    const [x,y]=pose??item.position;
    const a=pose?.length===7?Math.atan2(2*(pose[6]*pose[5]+pose[3]*pose[4]),1-2*(pose[4]**2+pose[5]**2)):item.yaw;
    const [u,v]=item.size,color=item.color;
    c.save();c.translate(x,y);c.rotate(a);
    const r=Math.min(u,v);
    if(item.kind!=="stairs"&&item.kind!=="door"){
      cast();
      if(item.kind==="ball"||item.kind==="plant")oval(0,0,u*.427,v*.427,color);
      else panel(0,0,u,v,r*.079,color);
      cast(false);
    }
    switch(item.kind) {
      case "sofa":
        panel(0,0,u,v,.07*r,shade);
        for(const side of [-1,1]){
          c.save();c.translate(side*u*.206,-v*.101);
          surface(u*.402,v*.73,r*.07,color);
          c.translate(0,v*.433);surface(u*.401,v*.301,r*.081,color);
          c.restore();
          c.save();c.translate(side*u*.45,0);surface(u*.1,v,r*.06,color);c.restore();
          c.save();c.translate(side*u*.30,.065*v);c.rotate(-side*.32);
          surface(u*.16,v*.18,.044*r,side===1?"#ffda93":"#e58657");c.restore();
        }
        break;
      case "cabinet":
        surface(u,v,r*.042,color);
        panel(0,-v*.43,u*.96,v*.09,.006,"#6b43283d");
        for(const side of [-1,1])panel(side*u*.172,-v*.43,.007,v*.091,0,"#6b43287a");
        panel(0,-v*.446,u*.14,v*.043,.008,"#554c35");
        break;
      case "bed":
        surface(u,v,r*.023,"#bd8855");
        panel(0,-v*.019,u*.964,v*.936,r*.045,"#f4eee2");
        for(const side of [-1,1]){
          c.save();c.translate(side*u*.221,v*.333);c.rotate(-side*.04);
          surface(u*.41,v*.191,r*.052,"#fffaf1");c.restore();
        }
        c.save();c.translate(0,-v*.132);surface(u*.984,v*.722,r*.042,color);c.restore();
        panel(0,v*.167,u*.972,v*.118,r*.018,color);
        panel(0,v*.167,u*.972,v*.118,r*.018,"#ffffff2c");
        panel(0,v*.134,u*.932,v*.006,0,"#f4eee2");
        panel(0,-v*.323,u*.977,v*.171,r*.01,"#df9b58");
        for(const sign of [-1,1])for(const dy of [.054,.067])
          panel(0,v*(-.323+sign*dy),u*.954,v*.006,0,"#f4eee2");
        break;
      case "desk":
        surface(u,v,r*.031,color);
        panel(-.029*u,0,.607*u,.71*v,.018*r,"#476e68");
        panel(-.064*u,0,.314*u,.42*v,.01*r,"#815231");
        for(const side of [-1,1]){
          const x=(-.064+.076*side)*u;
          panel(x,0,.146*u,.40*v,.008*r,"#fff8e4");
          for(let i=0;i<5;i++)panel(x,(.105-i*.05)*v,.11*u,.007*v,0,"#bbb3a0");
        }
        c.save();c.translate(.152*u,.038*v);c.rotate(-.24);
        panel(0,0,.011*u,.355*v,.005*r,"#f1b85c");c.restore();
        oval(.361*u,.293*v,.035*u,.071*v,"#354541");
        break;
      case "counter":
        surface(u,v,.02*r,color);
        panel(0,.024*v,.99*u,.918*v,.019*r,"#f6efe1");
        panel(-.256*u,.017*v,.34*u,.676*v,.055*r,"#9aaead");
        panel(-.256*u,.017*v,.303*u,.583*v,.036*r,"#637777");
        oval(-.256*u,.137*v,.028*u,.072*v,"#354541");
        for(let i=0;i<4;i++)panel((-.053+.023*i)*u,0,.008*u,.463*v,.003*r,"#9aaead");
        panel(.237*u,.008*v,.385*u,.65*v,.031*r,"#354541");
        for(const side of [-1,1]){
          const k=side<0?.178:.143;
          oval((.237+side*.089)*u,.038*v,k*u/2.6,k*v,"#354541");edge("#9aaead",r*.016);
        }
        break;
      case "table":
      case "coffee":
        surface(u,v,r*.085,color);
        if(item.kind==="table"){
          panel(0,0,.97*u,.309*v,.01,"#fff6df");
          for(const side of [-1,1])panel(0,side*v*.123,.97*u,.012*v,0,"#cf9559");
        }
        break;
      case "chair":
        surface(u,v,r*.11,color);
        panel(0,.279*v,u*.92,v*.16,.04*r,shade);
        panel(0,.405*v,u*.99,v*.19,.07*r,color);edge(shade,.8*px);
        panel(0,.455*v,u*.91,v*.043,.018*r,top);
        break;
      case "wall":
        surface(u,v,r*.02,color);
        panel(0,0,u,.75*v,.01*r,"#c39767");
        break;
      case "crate":
        surface(u,v,r*.04,color);
        panel(0,0,u*.22,v,.015*r,top);
        panel(0,0,u,v*.22,.015*r,top);
        panel(-u*.271,-v*.27,u*.24,v*.071,0,"#765035");
        break;
      case "ball": {
        const grad=c.createRadialGradient(-u*.16,v*.2,0,0,0,u/2);
        grad.addColorStop(0,"#ffffff88");grad.addColorStop(.65,"#FFFFFF00");grad.addColorStop(1,shade);
        oval(0,0,u/2,v/2,color);c.clip();panel(0,0,u,.19*v,0,"#fff6e5");
        oval(0,0,u/2,v/2,grad);
        break;
      }
      case "plant":
        oval(0,0,r*.361,r*.361,color);oval(0,0,r*.306,r*.306,"#775743");
        for(let k=0;k<15;k++){
          const t=k*2.4,f=1-k/22;
          oval(Math.cos(t)*r*f*.25,Math.sin(t)*r*f*.25,r*.231*f,r*.098*f,
            ["#2b7250","#598950","#427f56","#669850","#72a468"][k%5],t);
          edge("#193c2838",.66*px);
        }
        break;
    }
    c.restore();
    if(selected===item.id){
      c.save();c.translate(x,y);c.rotate(a);
      outline(0,0,u+6*px,v+6*px,3*px);
      edge("#ffffffca",3.4*px);edge(green,1.8*px);
      c.restore();
    }
  });

  function marker([x,y]:Point,id:string,name:string,color:string){
    const r=Math.max(.115,11*px);
    c.save();c.translate(x,y);
    oval(0,0,r,r,color+"24");edge("#ffffffde",4*px);edge(color,selected===id?3.5*px:2*px);
    const dy=(y>d/2-r*3?-1:1)*(r+12*px);
    oval(0,dy,10*px,10*px,color);edge("#ffffff",px*1.6);
    c.translate(0,dy);c.scale(px,-px);
    c.fillStyle="#ffffff";c.font="bold 12px Arial";c.textAlign="center";c.textBaseline="middle";c.fillText(name,0,.7);
    c.restore();
  }
  marker(s.start,"start","A",green);marker(s.goal,"goal","B",orange);
  // The articulated links project to a compact heading glyph in plan view.
  c.translate(duck[0],duck[1]);c.rotate(duck[2]);
  const k=Math.max(px,.0087);
  c.scale(k,k);
  const body="#15242e",gold="#ffb524";
  oval(0,-1,11,10,"#2d2c285c");
  for(const sign of [-1,1]){
    panel(-1,6.6*sign,12,5.4,2.2,body);
    panel(.6,6.6*sign,8.5,3.6,1.25,gold);
  }
  panel(-4,0,12,11,3.4,"#fefdfa");edge(body,1.5);
  panel(4,0,12,12.5,3.8,"#fcfffb");edge(body,1.4);
  panel(6,0,8,10.4,3.2,body);
  for(const sign of [-1,1])oval(6,2.83*sign,1.53,1.53,"#78fceb");
  panel(11.1,0,6,5,1.51,gold);edge("#754f1a",.67);
  c.restore();
}
