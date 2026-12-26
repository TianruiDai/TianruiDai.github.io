import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Model } from "./decor";

type XYZ = [number, number, number];
const white = "#fbfcf7", silver = "#b3c2c6", alloy = "#637685", ink = "#23303c";
const black = "#0c1823", gold = "#ffbc19", orange = "#f68712", mint = "#42ffda";
const pitch: XYZ = [0, 0, 0], roll: XYZ = [0, 0, Math.PI / 2];
const cant = Math.PI / 36;

// Each link is a single mesh with baked colours. Model-space measurements
// are millimetres, including the offsets from each hinge to the next one.
function link(parent: T.Group, name: string, at: XYZ, build: (m: Model) => void) {
  const g = new T.Group(), m = new Model();
  g.name = name;
  g.position.set(...at);
  parent.add(g);
  build(m);
  const mesh = m.mesh();
  mesh.material.roughness = .5;
  mesh.material.metalness = .12;
  g.add(mesh);
  return g;
}

function hub(m: Model, x: number, y: number, z: number, side: number, r: number) {
  m.cone([x, y, z], r, r, 3, ink, pitch);
  m.cone([x, y + side * 1.8, z], r * .76, r * .76, 1.4, silver, pitch);
  m.cone([x, y + side * 2.6, z], r * .35, r * .35, .7, black, pitch, 6);
}

function trunk(m: Model) {
  m.box([-7, 0, 11], [71, 55, 36], ink, 10);
  m.box([-7, 0, 24], [76, 63, 36], white, 13);
  m.box([-8, 0, 5.5], [67, 57, 4], silver, 2);
  m.box([-45, 0, 24], [2, 37, 17], ink, 1);
  for (let i = -2; i <= 2; i++) m.box([-46, 6 * i, 24], [1, 2.4, 10], alloy);
  m.box([-42, 0, 9], [3, 13, 3], mint, 1);
  for (const s of [-1, 1]) {
    m.box([-13, s * 31.45, 24], [25, 1, 7], silver, .5);
    m.box([-14, s * 32, 24], [18, 1, 3], ink, .5);
    m.box([-20, s * 32.5, 24], [5, 1, 3], gold, .5);
    m.cone([7, s * 17.5, -5], 11, 11, 6, alloy);
  }
}

function leg(body: T.Group, s: number) {
  const side = s === 1 ? "left" : "right";
  const yaw = link(body, side + "_hip_yaw", [7.14386, s * 17.5, -5], m => {
    m.box([0, 0, -16], [28, 22, 33], ink, 5);
    m.cone([14, 0, -12.5], 9, 9, 6, alloy, roll);
    m.box([-14, 0, -16], [2, 11, 17], black);
  });
  const tilt = link(yaw, side + "_hip_roll", [16.6, 0, -12.5], m => {
    m.box([-10, s * 12, 0], [31, 13, 18], ink, 4);
    m.cone([-18.5, s * 20, 0], 7, 7, 10, silver, pitch);
    m.cone([0, 0, 0], 9, 9, 7, silver, roll);
    m.cone([4, 0, 0], 4, 4, 2, ink, roll, 6);
  });
  const thigh = link(tilt, side + "_hip_pitch", [-18.5, s * 21, 0], m => {
    const r: XYZ = [0, -.551, 0];
    m.box([-17.9, s * 14, -11], [56, 19, 19], ink, 5, r);
    m.box([-17.9, s * 26, -11], [63, 7, 23], white, 3, r);
    m.box([-17.9, s * 30, -11], [12, 1.5, 3], gold, 0, r);
    for (const [x, z] of [[0, 0], [-35.7771, -22]]) {
      m.cone([x, s * 12, z], 11, 11, 23, ink, pitch);
      hub(m, x, s * 29, z, s, 6);
    }
  });
  const shin = link(thigh, side + "_knee", [-35.7771, 0, -22], m => {
    m.box([0, s * 3, -15], [13, 9, 35], silver, 4);
    m.box([0, s * 12, -35], [19, 24, 30], ink, 4);
    m.box([0, s * 24, -32], [11, 1, 6], alloy);
    m.cone([0, s * 13, -42], 9, 9, 27, alloy, pitch);
    hub(m, 0, -s * 2, 0, -s, 8);
    m.rod([0, s * 14, -6], [0, s * 14, -24], 3, black);
  });
  const ankle = link(shin, side + "_ankle", [0, s * 26.5, -42], m => {
    m.box([0, s, -7], [18, 6, 20], orange, 3);
    m.cone([0, s, 0], 9, 9, 6, orange, pitch);
    hub(m, 0, 4 * s, 0, s, 5);
  });
  link(ankle, side + "_foot", [0, -s * 13.9728, -23.8157], m => {
    m.box([7, 0, 3], [53, 40, 6], ink, 2.9);
    m.box([7, 0, 9], [54, 41, 10], gold, 4.7);
    m.box([0, 0, 14], [35, 39, 7], orange, 3);
    for (let i = -1; i <= 1; i++) m.box([24, i * 9, 13], [12, 2, 2.4], orange, 1);
  }).rotation.x = s * cant;
  return {yaw, tilt, thigh, shin, ankle};
}

// A high rounded brow above the camera slopes down into a narrower rear
// shell. This silhouette and the split lower beak are built procedurally.
function hood(m: Model, front: boolean) {
  const geo = new RoundedBoxGeometry(front ? 38 : 112, front ? 82 : 92, front ? 42 : 50, 5, 22);
  const p = geo.getAttribute("position");
  for (let i = 0; i < p.count; ++i) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const taper = front ? 0 : (56 - x) / 112;
    const bottom = (z < 0 ? z / 22 : 0);
    p.setXYZ(i, x, y * (1 - .12 * taper ** 2 + .08 * bottom ** 2), z - (z + 22) * .31 * taper ** 2);
  }
  m.part(geo, front ? black : white, front ? [55.5, 0, 15] : [15.5, 0, 17]);
}

function head(body: T.Group) {
  const neck = link(body, "neck_pitch", [27.1439, 14.5, 32.5], m => {
    m.box([0, -14.5, 25], [20, 23, 51], ink, 5);
    for (const z of [0, 50]) {
      m.cone([0, -14.5, z], 10, 10, 30, ink, pitch);
      hub(m, 0, 0, z, 1, 7);
      hub(m, 0, -29, z, -1, 7);
    }
    m.box([0, -14.5, 25], [21, 25, 7], alloy, 2);
    m.rod([-12, -10, 2], [-12, -10, 46], 2, orange);
  });
  const nod = link(neck, "head_pitch", [.007482, 0, 50.0229], m => {
    m.box([0, -14.6, 9], [17, 25, 15], silver, 4);
    m.cone([0, -14.6, 15], 15, 13, 4, ink);
  });
  const pan = link(nod, "head_yaw", [0, -14.6, 16.7931], m => {
    m.cone([0, 0, 4], 15, 15, 8, alloy);
    m.box([0, 0, 11], [32, 25, 20], ink, 6);
  });
  const tilt = link(pan, "head_roll", [-16, 0, 16.5], m => {
    hood(m, false);
    hood(m, true);
    m.box([-6, 0, -8], [61, 72, 15], gold, 7);
    m.box([45, 0, -4], [68, 83, 5], gold, 2.5);
    for (const s of [-1, 1]) {
      m.cone([16, s * 43, 3.2], 9, 9, 5, gold, pitch);
      hub(m, 16, s * 45, 3.2, s, 5);
      m.box([74, s * 25, 15], [3, 9, 5], alloy, 1.5);
      m.box([75.7, s * 25, 15], [1, 6, 2], mint);
    }
    for (const [x, r, h, color] of [
      [74, 18, 4, ink], [76, 16.5, 5, gold], [78, 12, 3, orange],
      [79, 11, 3, black], [80.5, 8, 1, alloy],
    ] as const) m.cone([x, 0, 15], r, r, h, color, roll, 32);
    m.part(new T.SphereGeometry(1, 24, 14), "#12364b", [80, 0, 15], pitch, [3.5, 7.8, 7.8]);
    m.part(new T.SphereGeometry(2.1, 12, 8), white, [82.6, -2.4, 18]);
    m.part(new T.SphereGeometry(1.1, 8, 6), mint, [82.8, 3.7, 14]);
    // Rear status lamp on a short aerial.
    m.rod([-19, 0, 26], [-26, 0, 44], 2.4, ink, 1.6);
    m.part(new T.SphereGeometry(3.5, 12, 8), gold, [-26, 0, 44]);
  });
  const jaw = link(tilt, "mouth", [16, 40.1, 3.2], m => {
    m.box([28, -40.1, -15], [65, 82, 10], gold, 4);
    m.box([29, -40.1, -10], [63, 78, 2], orange, 1);
    for (const s of [-1, 1]) m.box([4, -40.1 + s * 41, -8], [17, 5, 18], gold, 2);
  });
  return {neck, nod, pan, tilt, jaw};
}

export function makeDuck() {
  const group = new T.Group();
  const body = link(group, "trunk_base", [0, 0, 0], trunk);
  body.scale.setScalar(.001);
  const left = leg(body, 1), right = leg(body, -1), face = head(body);

  // MJCF head_camera site in the zero-pose head_roll frame, in millimetres.
  // The site looks along +X with Z up. Three uses -Z forward and +Y up.
  // Anchoring to this joint also tracks neck pitch, head pitch and yaw.
  const lens = new T.Object3D();
  lens.name = "head_camera";
  lens.position.set(58.4, 0, 15.6);
  lens.quaternion.set(.5, -.5, -.5, .5);
  face.tilt.add(lens);

  // The hinge axes below use the trunk frame at q=0. Joint order, axes and
  // offsets follow pollen-robotics/microduck_rl's robot_allcollisions.xml.
  // The separate body quaternion leaves the route's ground frame reusable.
  function pose(q: number[]) {
    group.position.set(q[0], q[1], q[2]);
    group.rotation.set(0, 0, 0);
    body.position.set(0, 0, 0);
    body.quaternion.set(q[4], q[5], q[6], q[3]).normalize();
    left.yaw.rotation.z = -q[7];
    left.tilt.rotation.x = q[8];
    left.thigh.rotation.y = q[9];
    left.shin.rotation.y = -q[10];
    left.ankle.rotation.y = q[11];
    face.neck.rotation.y = -q[12];
    face.nod.rotation.y = q[13];
    face.pan.rotation.z = q[14];
    face.tilt.rotation.x = -q[15];
    face.jaw.rotation.y = q[16];
    right.yaw.rotation.z = -q[17];
    right.tilt.rotation.x = q[18];
    right.thigh.rotation.y = -q[19];
    right.shin.rotation.y = q[20];
    right.ankle.rotation.y = -q[21];
  }

  // Local preview only. Advance the swing foot on a cycloid while the
  // supporting foot travels backwards at the same speed as the route.
  function step(limb: typeof left, side: number, t: number, hipZ: number, sway: number, moving: boolean) {
    const u = 2 * (t % 1);
    const swing = Math.max(0, u - 1);
    const phase = 2 * Math.PI * swing;
    const lift = 9 * (1 - Math.cos(phase));
    const x = -4 + (moving ? 36 - 72 * u + 144 * (swing - Math.sin(phase) / (2 * Math.PI)) : 0);
    const drop = (hipZ - 33.5272 * Math.sin(cant) - lift) / Math.cos(cant) - 23.8157;
    // Both sagittal links are 42 mm. Solve the rear-facing knee branch.
    const bend = Math.acos(Math.min(1, Math.hypot(x, drop) / 84));
    const angle = Math.atan2(x, drop);
    const hip = Math.atan2(-35.7771, 22) - angle + bend;
    limb.yaw.rotation.z = 0;
    limb.tilt.rotation.x = -side * cant - sway;
    limb.thigh.rotation.y = hip;
    limb.shin.rotation.y = -hip - angle - bend;
    limb.ankle.rotation.y = angle + bend;
  }

  function walk(distance: number, time: number, moving: boolean) {
    const t = moving ? distance / .144 : 0;
    const cycle = 2 * Math.PI * t;
    const height = moving ? 112 - 1.6 * Math.cos(2 * cycle) : 117.18;
    const sway = -.065 * Math.sin(cycle);
    const lateral = 17.5 * Math.sin(sway), vertical = 17.5 * Math.cos(sway);
    // Pivot above the planted foot, compensating for both the roll of the
    // pelvis and the outward cant of the sole as the trunk rises.
    const support = Math.sign(Math.sin(cycle));
    const drift = support * (17.5 - vertical + (height - 110.4 + 17.5 - vertical) * Math.tan(cant));
    body.rotation.set(sway, 0, 0);
    body.position.set(0, (drift - lateral * (1 - Math.tan(cant))) * .001, height * .001);
    step(left, 1, t, height - vertical + lateral, sway, moving);
    step(right, -1, t + .5, height - vertical - lateral, sway, moving);
    const neck = .349 + .025 * Math.sin(time * 2) + .03 * Math.sin(2 * cycle);
    face.neck.rotation.y = -neck;
    face.nod.rotation.y = neck + .03 * Math.sin(time * 1.5);
    face.pan.rotation.z = .12 * Math.sin(time * 1.15);
    face.tilt.rotation.x = -.6 * sway;
    face.jaw.rotation.y = .02 + .025 * (1 - Math.cos(time * 2));
  }

  walk(0, 0, false);
  return {group, lens, walk, pose};
}
