// Match the rigid contacts in tools/physim/duck_walk.py. All names come
// from indices, never from user input. UI colors are purely visual.
const muMin = .005;
const box = (w, d, h, x=0, y=0, z=0) => ["box", [w/2, d/2, h/2], [x,y,z], w*d*h];

function* parts({kind, size:[w,d,h],steps,landing,closed}) {
  if (kind === "door" && !closed) return; // Keep the static body for replay indexing.
  if (kind === "stairs") {
    if(!Number.isInteger(steps)||steps<2||steps>12||!(landing>0&&landing<w))
      throw Error("Invalid staircase");
    const tread=(w-landing)/(steps-1);
    for(let j=0;j<steps;j++){
      const span=j===steps-1?landing:tread, height=h*(j+1)/steps;
      yield box(span,d,height,-w/2+j*tread+span/2,0,(height-h)/2);
    }
  } else if (kind === "ball") {
    yield ["sphere", [w/2], [0,0,0], Math.PI*w**3/6];
  } else if (kind === "plant") {
    const r = Math.min(w,d)/2;
    yield ["cylinder", [r,h/2], [0,0,0], Math.PI*r*r*h];
  } else if (["coffee","table","chair","desk"].includes(kind)) {
    const seat = (kind === "chair" ? .56 : 1) * h;
    const top = Math.min(.065, .13*h), leg = Math.min(.06, .12*w, .12*d);
    yield box(w,d,top,0,0,seat-(h+top)/2);
    for (const sx of [-1,1]) for (const sy of [-1,1]) {
      yield box(leg,leg,seat-top,sx*(w/2-leg),sy*(d/2-leg),(seat-top-h)/2);
    }
    if (kind === "chair") yield box(w,leg,h-seat,0,(d-leg)/2,seat/2);
  } else if (kind === "sofa") {
    yield box(w,d,.57*h,0,0,-.215*h);
    yield box(w,.25*d,.43*h,0,.375*d,.285*h);
    for (const sx of [-1,1]) yield box(.09*w,.75*d,.19*h,sx*.455*w,-.125*d,.165*h);
  } else {
    yield box(w,d,h);
  }
}

// The robot is placed only once, at spawn. During the rollout this function
// supplies a local datum for fall/arrival checks, never a pose correction.
export function surface(stairs,pos,radius=0) {
  for (const {position,yaw,size:[l,w,h],landing,steps} of stairs) {
    const c=Math.cos(yaw),s=Math.sin(yaw),dx=pos[0]-position[0],dy=pos[1]-position[1];
    const x=c*dx+s*dy+l/2,y=c*dy-s*dx;
    if(x<radius-1e-8||x>l-radius+1e-8||Math.abs(y)>w/2-radius+1e-8)continue;
    const i=1+Math.floor(Math.max(0,x-radius)*(steps-1)/(l-landing)+1e-8);
    return h*Math.min(i,steps)/steps;
  }
  return 0;
}

function numbers(...values) {
  if (!values.every(Number.isFinite)) throw Error("Invalid room geometry");
  return values.join(" ");
}

export function world(xml, scene) {
  if (!xml.includes("</worldbody>") || !xml.includes("</contact>")) throw Error("Missing robot XML");
  const {room:[w,d], items, floorFriction} = scene;
  let geoms = `<geom type="plane" name="floor" size="0 0 .05" priority="1" friction="${numbers(floorFriction,.005,.0001)}"/>`;
  let pairs = "";
  for (const sign of [-1,1]) {
    geoms += `<geom type="box" pos="${numbers(sign*(w/2+.05),0,1.5)}" size="${numbers(.05,d/2+.1,1.5)}"/>`;
    geoms += `<geom type="box" pos="${numbers(0,sign*(d/2+.05),1.5)}" size="${numbers(w/2+.1,.05,1.5)}"/>`;
  }
  for (const [i,item] of items.entries()) {
    const {position, yaw, size, fixed, mass, friction, restitution} = item;
    const q = numbers(Math.cos(yaw/2),0,0,Math.sin(yaw/2));
    geoms += `<body name="furniture${i}" pos="${numbers(...position,size[2]/2)}" quat="${q}">`;
    if (!fixed) geoms += "<freejoint/>";
    const shapes = [...parts(item)], volume = shapes.reduce((v,p)=>v+p[3],0);
    const solref = numbers(.02,1-.5*restitution);
    for (const [j,[type, half, centre, v]] of shapes.entries()) {
      const name = `part_${i}_${j}`;
      geoms += `<geom type="${type}" name="${name}" size="${numbers(...half)}" pos="${numbers(...centre)}"
        priority="2" mass="${numbers(mass*v/volume)}" friction="${numbers(friction,.005,.0001)}"
        condim="${friction>=muMin?4:1}" solref="${solref}"/>`;
      if (!fixed) {
        // Explicit pairs mix the surface coefficients geometrically and
        // make rolling friction proportional to the radius of a ball.
        const mu = Math.sqrt(friction*floorFriction);
        const roll = type === "sphere" ? .009*mu*half[0] : 0;
        pairs += `<pair geom1="floor" geom2="${name}" condim="${mu<muMin?1:roll?6:4}"
          solref="${solref}" friction="${numbers(mu,mu,.005,roll,roll)}"/>`;
      }
    }
    geoms += "</body>";
  }
  return xml.replace("</worldbody>",geoms+"</worldbody>").replace("</contact>",pairs+"</contact>");
}
