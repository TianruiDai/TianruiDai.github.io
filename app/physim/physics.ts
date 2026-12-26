/**
 * SI, Z-up. Interactive preview only. A soft body has three elastic stretch
 * coordinates in its rotating material frame, in addition to the rigid pose.
 * Contact impulses act on those coordinates, so deformation changes the
 * support surface and the momentum exchange at the next step.
 */
import type { Body, Scene, Vec3 } from "./types";

type Quat = [number, number, number, number];
type Basis = [Vec3, Vec3, Vec3];
export type BodyState = {
  id: string;
  position: Vec3;
  velocity: Vec3;
  quaternion: Quat;
  /** World-space positions and outward CCW indices, only on soft bodies. */
  vertices?: Float32Array;
  triangles?: Uint16Array;
};
export type World = {
  readonly time: number;
  readonly bodies: BodyState[];
  step(seconds?: number): void;
};

const zero = (): Vec3 => [0, 0, 0];
const up: Vec3 = [0, 0, 1];
const dot = (a: Vec3, b: Vec3) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0]*k, a[1]*k, a[2]*k];
function add(a: Vec3, b: Vec3, k: number) {
  a[0] += k*b[0]; a[1] += k*b[1]; a[2] += k*b[2];
  return a;
}
function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
}
const norm = (a: Vec3) => Math.sqrt(dot(a, a));
const unit = (a: Vec3) => scale(a, 1/(norm(a) || 1));
const clamp = (x: number, m: number) => Math.max(-m, Math.min(m, x));
const sign = (x: number) => x < 0 ? -1 : 1;
function frame([x,y,z,w]: Quat): Basis {
  return [
    [1-2*(y*y+z*z), 2*(x*y+w*z), 2*(x*z-w*y)],
    [2*(x*y-w*z), 1-2*(x*x+z*z), 2*(y*z+w*x)],
    [2*(x*z+w*y), 2*(y*z-w*x), 1-2*(x*x+y*y)],
  ];
}

type State = BodyState & {
  sphere: boolean;
  rest: Vec3;
  half: Vec3;
  axes: Basis;
  invMass: number;
  invInertia: Vec3;
  omega: Vec3;
  friction: number;
  restitution: number;
  soft?: {
    samples: Float32Array;
    rate: Vec3;
    volumeAxis: Vec3;
    frequency: number;
    damping: number;
    compliance: number;
    bulk: number;
  };
};

// Sample a closed cube surface. Shared vertices keep the sphere smooth;
// box faces have separate normal groups for sharp edges.
function mesh(sphere: boolean) {
  const n = sphere ? 8 : 6;
  const points: number[] = [], indices: number[] = [];
  const corners = new Map<number, number>();
  for (let a=0; a<3; a++) for (const side of [-1, 1]) {
    const face: number[] = [];
    for (let j=0; j<=n; j++) for (let i=0; i<=n; i++) {
      const p = zero();
      p[a] = side*n; p[(a+1)%3] = 2*i-n; p[(a+2)%3] = 2*j-n;
      const key = (p[0]*32+p[1])*32+p[2];
      let index = sphere ? corners.get(key) : undefined;
      if (index === undefined) {
        index = points.length/3;
        points.push(...(sphere ? unit(p) : scale(p, 1/n)));
        corners.set(key, index);
      }
      face.push(index);
      if (i && j) {
        const k = face.length-1;
        const u = face[k-n-2], v = face[k-n-1], w = face[k-1];
        if (side > 0) indices.push(u,v,index, u,index,w);
        else indices.push(u,index,v, u,w,index);
      }
    }
  }
  return { samples: new Float32Array(points), triangles: new Uint16Array(indices) };
}

function writeSurface(b: State) {
  if (!b.soft || !b.vertices) return;
  const p = b.soft.samples;
  for (let i=0; i<p.length; i+=3) {
    const x = p[i]*b.half[0], y = p[i+1]*b.half[1], z = p[i+2]*b.half[2];
    for (let a=0; a<3; a++) b.vertices[i+a] = b.position[a]
      + x*b.axes[0][a] + y*b.axes[1][a] + z*b.axes[2][a];
  }
}

function makeBody(input: Body): State {
  const rest = scale(input.size, .5);
  const sphere = input.shape === "sphere";
  const b: State = {
    id: input.id, position: [...input.position], velocity: input.fixed ? zero() : [...input.velocity],
    quaternion: [0,0,0,1], axes: frame([0,0,0,1]), sphere, rest, half: [...rest],
    invMass: input.fixed ? 0 : 1/input.mass, invInertia: zero(), omega: zero(),
    friction: input.friction, restitution: input.restitution,
  };
  if (input.kind === "soft") {
    const { samples, triangles } = mesh(sphere);
    const log = -Math.log(Math.max(.01, input.restitution));
    b.soft = {
      samples, rate: zero(), volumeAxis: unit([1/rest[0],1/rest[1],1/rest[2]]),
      frequency: 18 * 10 ** (1.42 * input.stiffness) * input.mass ** (-.2),
      damping: .04 + log/Math.hypot(Math.PI, log), compliance: 0, bulk: 0,
    };
    b.vertices = new Float32Array(samples.length);
    b.triangles = triangles;
    writeSurface(b);
  }
  return b;
}

function prepare(b: State, h: number, gravity: number) {
  if (!b.invMass) return;
  b.velocity[2] -= gravity*h;
  const d = b.soft;
  if (d) {
    // Backward Euler on shear and volumetric modes. A larger volumetric
    // stiffness lets the transverse axes expand under compression.
    const t = d.frequency*h, delta = sub(b.half,b.rest);
    const v = d.volumeAxis, q = dot(delta,v), u = dot(d.rate,v);
    const shear = 1/(1+2*d.damping*t+t*t);
    const bulk = 1/(1+2*d.damping*t*Math.sqrt(8)+8*t*t);
    const amount = bulk*(u-8*t*d.frequency*q) - shear*(u-t*d.frequency*q);
    const inv = (b.sphere ? 5 : 3)*b.invMass;
    d.compliance = inv*shear;
    d.bulk = inv*(bulk-shear);
    for (let i=0; i<3; i++) {
      d.rate[i] = shear*(d.rate[i]-t*d.frequency*delta[i]) + amount*v[i];
    }
  }
  for (let i=0; i<3; i++) {
    const s = b.half[(i+1)%3], t = b.half[(i+2)%3];
    b.invInertia[i] = (b.sphere ? 5 : 3)*b.invMass/(s*s+t*t);
  }
}

function advance(b: State, h: number) {
  if (!b.invMass) return;
  const d = b.soft;
  if (d) {
    for (let i=0; i<3; i++) {
      const stretch = b.half[i]-b.rest[i]+h*d.rate[i];
      const capped = clamp(stretch, .46*b.rest[i]);
      if (stretch !== capped) d.rate[i] = 0;
      b.half[i] = b.rest[i]+capped;
    }
  }
  add(b.position, b.velocity, h);
  const [x,y,z,w] = b.quaternion, [u,v,r] = b.omega;
  const a=x+.5*h*(u*w+v*z-r*y), c=y+.5*h*(v*w+r*x-u*z);
  const e=z+.5*h*(r*w+u*y-v*x), f=w-.5*h*(u*x+v*y+r*z);
  const m = 1/Math.hypot(a,c,e,f);
  b.quaternion = [a*m,c*m,e*m,f*m];
  b.axes = frame(b.quaternion);
  b.position[2] = Math.max(b.position[2],radius(b,up));
}

// Contact Jacobians. Rotation and stretch terms are evaluated once per
// contact and reused in the projected Gauss-Seidel sweeps.
function response(b: State, p: Vec3, dir: Vec3, normal: boolean) {
  const arm = sub(p,b.position);
  const torque = cross(arm,dir), angular = zero();
  for (let i=0; i<3; i++)
    add(angular,b.axes[i],dot(torque,b.axes[i])*b.invInertia[i]);
  let weight = b.invMass+dot(angular,torque);
  const d = b.soft;
  let mode, change;
  if (d && normal) {
    mode = zero();
    for (let i=0; i<3; i++) {
      const axis = b.axes[i];
      mode[i] = dot(dir,axis)*clamp(dot(arm,axis)/b.half[i],1);
    }
    change = add(scale(mode,d.compliance),d.volumeAxis,d.bulk*dot(mode,d.volumeAxis));
    weight += dot(mode,change);
  }
  return { b, dir, torque, angular, weight, mode, change };
}
type Response = ReturnType<typeof response>;
function speed(r: Response) {
  return dot(r.b.velocity,r.dir) + dot(r.b.omega,r.torque)
    + (r.mode ? dot(r.b.soft!.rate,r.mode) : 0);
}
function apply(r: Response, impulse: number) {
  add(r.b.velocity,r.dir,impulse*r.b.invMass);
  add(r.b.omega,r.angular,impulse);
  if (r.change) add(r.b.soft!.rate,r.change,impulse);
}
function row(a: State, b: State | null, p: Vec3, dir: Vec3, normal: boolean) {
  const left = response(a,p,dir,normal);
  const right = b && b.invMass ? response(b,p,dir,normal) : null;
  return { left, right, mass: 1/(left.weight+(right?.weight ?? 0)), impulse: 0 };
}
type Row = ReturnType<typeof row>;
const relative = (r: Row) => speed(r.left) - (r.right ? speed(r.right) : 0);
function setImpulse(r: Row, next: number) {
  const change = next-r.impulse;
  apply(r.left,change);
  if (r.right) apply(r.right,-change);
  r.impulse = next;
}
type Contact = { normal: Row; u: Row; v: Row; target: number; mu: number };
function solve(c: Contact) {
  const { normal, u, v } = c;
  setImpulse(normal, Math.max(0,normal.impulse+(c.target-relative(normal))*normal.mass));
  const x = u.impulse-relative(u)*u.mass, y = v.impulse-relative(v)*v.mass;
  const cap = c.mu*normal.impulse;
  const t = x*x+y*y > cap*cap ? cap/Math.sqrt(x*x+y*y) : 1;
  setImpulse(u,x*t);
  setImpulse(v,y*t);
}

const slop = .002;
function surface(rows: Contact[], a: State, b: State | null, n: Vec3, depth: number, points: Vec3[]) {
  if (depth < -slop) return;
  const u = unit(cross(n,Math.abs(n[2]) < .85 ? up : [1,0,0]));
  const v = cross(n,u);
  const mu = b ? Math.sqrt(a.friction*b.friction) : a.friction;
  const bounce = b ? Math.min(a.restitution,b.restitution) : a.restitution;
  for (const point of points) {
    const normal = row(a,b,point,n,true);
    const approach = -relative(normal);
    const target = approach > .35 ? approach*bounce : 0;
    rows.push({ normal, target, mu, u: row(a,b,point,u,false), v: row(a,b,point,v,false) });
  }
  // Split position correction does not add kinetic energy to overlapping
  // shapes. The floor pass always runs after the finite pairs.
  if (depth > 0) {
    const m = a.invMass + (b?.invMass ?? 0);
    add(a.position,n,depth*a.invMass/m);
    if (b) add(b.position,n,-depth*b.invMass/m);
  }
}

function radius(b: State, n: Vec3) {
  const x = b.half[0]*dot(n,b.axes[0]), y = b.half[1]*dot(n,b.axes[1]), z = b.half[2]*dot(n,b.axes[2]);
  return b.sphere ? Math.sqrt(x*x+y*y+z*z) : Math.abs(x)+Math.abs(y)+Math.abs(z);
}
function support(b: State, n: Vec3, edge = -1) {
  const p: Vec3 = [...b.position];
  const r = b.sphere ? radius(b,n) : 1;
  for (let i=0; i<3; i++) if (i !== edge) {
    const d = dot(b.axes[i],n);
    add(p,b.axes[i],b.half[i]*(b.sphere ? d*b.half[i]/r : sign(d)));
  }
  return p;
}

function floorContact(rows: Contact[], a: State) {
  const depth = radius(a,up)-a.position[2];
  if (depth < -slop) return;
  if (a.sphere) return surface(rows,a,null,up,depth,[support(a,[0,0,-1])]);
  const points: Vec3[] = [];
  for (let i=0; i<8; i++) {
    const p: Vec3 = [...a.position];
    for (let k=0; k<3; k++) add(p,a.axes[k],(i & (1<<k) ? 1 : -1)*a.half[k]);
    if (p[2] <= slop) points.push(p);
  }
  surface(rows,a,null,up,depth,points);
}

function ballContact(rows: Contact[], a: State, b: State) {
  let n = sub(a.position,b.position);
  if (b.sphere) {
    const dist = norm(n);
    n = dist ? scale(n,1/dist) : up;
    // Use centre-line support for deformed ellipsoids.
    const depth = radius(a,n)+radius(b,n)-dist;
    if (depth < -slop) return;
    return surface(rows,a,b,n,depth,[add(support(a,scale(n,-1)),n,.5*depth)]);
  }
  const closest: Vec3 = [...b.position];
  let gap = -Infinity, axis = 0;
  for (let i=0; i<3; i++) {
    const d = dot(n,b.axes[i]), sep = Math.abs(d)-b.half[i];
    if (sep > gap) { gap=sep; axis=i; }
    add(closest,b.axes[i],clamp(d,b.half[i]));
  }
  if (gap <= 0) n = scale(b.axes[axis],sign(dot(n,b.axes[axis])));
  else {
    n = sub(a.position,closest);
    gap = norm(n);
    if (gap < 1e-9) return;
    n = scale(n,1/gap);
  }
  const depth = radius(a,n)-gap;
  if (depth >= -slop) surface(rows,a,b,n,depth,[support(a,scale(n,-1))]);
}

// Clip the incident face against the four side planes of the reference face.
function faceContacts(a: State, b: State, axis: number, n: Vec3) {
  let best = 0;
  for (let i=1; i<3; i++) if (Math.abs(dot(n,b.axes[i])) > Math.abs(dot(n,b.axes[best]))) best=i;
  const mid = add([...b.position],b.axes[best],-sign(dot(n,b.axes[best]))*b.half[best]);
  const u = (best+1)%3, v = (best+2)%3;
  let points = [0,1,3,2].map(k => {
    const p = add([...mid],b.axes[u],(k & 1 ? 1 : -1)*b.half[u]);
    return add(p,b.axes[v],(k & 2 ? 1 : -1)*b.half[v]);
  });
  for (let i=0; i<3; i++) if (i !== axis) for (const side of [-1,1]) {
    const clipped: Vec3[] = [];
    const dir = scale(a.axes[i],side);
    const distance = (p: Vec3) => dot(sub(p,a.position),dir)-a.half[i];
    for (let j=0; j<points.length; j++) {
      const p=points[j], q=points[(j+1)%points.length];
      const s=distance(p), t=distance(q);
      if (s <= 0) clipped.push(p);
      if ((s>0) !== (t>0)) clipped.push(add([...p],sub(q,p),s/(s-t)));
    }
    points = clipped;
  }
  return points.filter(p => dot(sub(p,a.position),n) <= a.half[axis]+slop);
}

function edgeContact(a: State, b: State, n: Vec3, i: number, j: number) {
  const p=support(a,scale(n,-1),i), q=support(b,n,j);
  const u=a.axes[i], v=b.axes[j], d=sub(q,p);
  const uv=dot(u,v), du=dot(d,u), dv=dot(d,v);
  let s=clamp((du-uv*dv)/(1-uv*uv),a.half[i]);
  const t=clamp(uv*s-dv,b.half[j]);
  s=clamp(du+uv*t,a.half[i]);
  add(p,u,s); add(q,v,t);
  return add(p,sub(q,p),.5);
}

function boxContact(rows: Contact[], a: State, b: State) {
  const d = sub(a.position,b.position);
  let depth=Infinity, best=0, n=up;
  for (let k=0; k<15; k++) {
    let dir;
    if (k<6) dir = k<3 ? a.axes[k] : b.axes[k-3];
    else {
      dir = cross(a.axes[Math.floor((k-6)/3)],b.axes[k%3]);
      const length=norm(dir);
      if (length<1e-5) continue;
      dir=scale(dir,1/length);
    }
    const dist=dot(dir,d), overlap=radius(a,dir)+radius(b,dir)-Math.abs(dist);
    if (overlap < -slop) return;
    if (overlap+(k<6 ? 0 : slop) < depth) {
      depth=overlap; best=k; n=scale(dir,sign(dist));
    }
  }
  const contacts = best<3 ? faceContacts(a,b,best,scale(n,-1))
    : best<6 ? faceContacts(b,a,best-3,n)
    : [edgeContact(a,b,n,Math.floor((best-6)/3),best%3)];
  surface(rows,a,b,n,depth,contacts);
}

export function createWorld(scene: Scene): World {
  const bodies = scene.bodies.map(makeBody);
  const contacts: Contact[] = [];
  function substep(h: number) {
    contacts.length=0;
    for (const a of bodies) prepare(a,h,scene.gravity);
    for (let i=0; i<bodies.length; i++) for (let j=i+1; j<bodies.length; j++) {
      const a=bodies[i], b=bodies[j];
      if (!a.invMass && !b.invMass) continue;
      const d=sub(a.position,b.position);
      if (norm(d)>norm(a.half)+norm(b.half)+slop) continue;
      if (a.sphere) ballContact(contacts,a,b);
      else if (b.sphere) ballContact(contacts,b,a);
      else boxContact(contacts,a,b);
    }
    for (const a of bodies) if (a.invMass) floorContact(contacts,a);
    for (let sweep=0; sweep<Math.min(36,10+contacts.length); sweep++) for (const row of contacts) solve(row);
    for (const a of bodies) advance(a,h);
  }
  let time = 0;
  return {
    bodies,
    get time() { return time; },
    step(seconds = 1/120) {
      if (!(seconds > 0) || !Number.isFinite(seconds)) return;
      const duration = Math.min(seconds,.25);
      const steps = Math.ceil(duration*240);
      for (let i=0; i<steps; i++) substep(duration/steps);
      for (const a of bodies) writeSurface(a);
      time += duration;
    },
  };
}
