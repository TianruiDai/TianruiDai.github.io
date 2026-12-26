"""Headless Microduck navigation with MuJoCo and Pollen Robotics' 50 Hz walking policy.

Input: validated DuckWalk room and a collision-free polyline (world XY metres).
The follower sends twist commands only. Physics integrates the free base, the
fifteen joints and every movable prop. Nothing is teleported onto the route.
"""

import itertools
import math
import xml.etree.ElementTree as ET
from collections import deque

import mujoco as mj
import numpy as np
import onnxruntime as ort

from duck_setup import NETWORK, XML, cache_path, verified
from duck_room import MAX_FRAMES, surface

STEP = 0.005
CONTROL = 4
OUTPUT = 8
DT = STEP * OUTPUT
TOLERANCE = 0.085
# Near-zero tangential friction with nonzero torsional friction ill-conditions
# the contact cone. Use MuJoCo's normal-only contact for that limiting case.
FRICTION_EPS = 0.005


def _numbers(*xs):
    return " ".join(map(str, xs))


def _quat(yaw):
    return _numbers(math.cos(yaw / 2), 0, 0, math.sin(yaw / 2))


def _parts(item):
    """Return primitive, half-size, local centre and relative volume."""
    kind = item["kind"]
    w, d, h = item["size"]

    def box(dx, dy, dz, x=0, y=0, z=0):
        return "box", (dx / 2, dy / 2, dz / 2), (x, y, z), dx * dy * dz

    if kind == "door" and not item["closed"]:
        return
    if kind == "stairs":
        n, landing = item["steps"], item["landing"]
        tread = (w-landing)/(n-1)
        for j in range(n):
            span = landing if j == n-1 else tread
            height = h*(j+1)/n
            yield box(span, d, height, x=-w/2+j*tread+span/2, z=(height-h)/2)
    elif kind == "ball":
        yield "sphere", (w / 2,), (0, 0, 0), math.pi * w**3 / 6
    elif kind == "plant":
        r = min(w, d) / 2
        yield "cylinder", (r, h / 2), (0, 0, 0), math.pi * r * r * h
    elif kind in ("coffee", "table", "desk", "chair"):
        seat = (0.56 if kind == "chair" else 1) * h
        top = min(0.065, 0.13 * h)
        leg = min(0.06, 0.12 * w, 0.12 * d)
        yield box(w, d, top, z=seat - (h + top) / 2)
        for sx in (-1, 1):
            for sy in (-1, 1):
                yield box(leg, leg, seat - top, sx * (w / 2 - leg), sy * (d / 2 - leg), (seat - top - h) / 2)
        if kind == "chair":
            yield box(w, leg, h - seat, y=(d - leg) / 2, z=seat / 2)
    elif kind == "sofa":
        yield box(w, d, 0.57 * h, z=-0.215 * h)
        yield box(w, 0.25 * d, 0.43 * h, y=0.375 * d, z=0.285 * h)
        for sx in (-1, 1):
            yield box(0.09 * w, 0.75 * d, 0.19 * h, x=sx * 0.455 * w, y=-0.125 * d, z=0.165 * h)
    else:
        yield box(w, d, h)


def _world(scene, cache):
    # The verified upstream robot has explicit inertias and its own contact exclusions.
    root = ET.parse(cache / XML).getroot()
    root.find("compiler").set("meshdir", str(cache / "assets"))
    world = root.find("worldbody")
    w, d = scene["room"]
    ET.SubElement(
        world,
        "geom",
        type="plane",
        name="floor",
        size="0 0 .05",
        priority="1",
        friction=_numbers(scene["floorFriction"], 0.005, 0.0001),
    )
    for sign in (-1, 1):
        for x, y, a, b in (
            (sign * (w / 2 + 0.05), 0, 0.05, d / 2 + 0.1),
            (0, sign * (d / 2 + 0.05), w / 2, 0.05),
        ):
            ET.SubElement(world, "geom", type="box", pos=_numbers(x, y, 1.5), size=_numbers(a, b, 1.5))

    for i, item in enumerate(scene["items"]):
        body = ET.SubElement(
            world,
            "body",
            name=f"furniture{i}",
            pos=_numbers(*item["position"], item["size"][2] / 2),
            quat=_quat(item["yaw"]),
        )
        if not item["fixed"]:
            ET.SubElement(body, "freejoint")
        parts = list(_parts(item))
        volume = sum(v for _, _, _, v in parts)
        # Positive solref approximates rebound. Limit stiffness for the 5 ms step,
        # even at restitution=1. A near-zero damping ratio injects energy at rest.
        damping = 1 - 0.5 * item["restitution"]
        solref = _numbers(0.020, damping)
        for j, (shape, half, centre, v) in enumerate(parts):
            name = f"part_{i}_{j}"
            ET.SubElement(
                body,
                "geom",
                type=shape,
                name=name,
                size=_numbers(*half),
                pos=_numbers(*centre),
                priority="2",
                mass=str(item["mass"] * v / volume),
                friction=_numbers(item["friction"], 0.005, 0.0001),
                condim="4" if item["friction"] >= FRICTION_EPS else "1",
                solref=solref,
            )
            if not item["fixed"]:
                # Explicit pairs avoid MuJoCo's max-friction rule. For spheres
                # include rolling resistance (a length, scaled by radius).
                mu = math.sqrt(item["friction"] * scene["floorFriction"])
                roll = 0.009 * mu * half[0] if shape == "sphere" else 0.0
                ET.SubElement(
                    root.find("contact"),
                    "pair",
                    geom1="floor",
                    geom2=name,
                    condim="1" if mu < FRICTION_EPS else "6" if roll else "4",
                    solref=solref,
                    friction=_numbers(mu, mu, 0.005, roll, roll),
                )
    m = mj.MjModel.from_xml_string(ET.tostring(root, encoding="unicode"))
    m.opt.timestep = STEP
    return m


class _Gait:
    """Pollen velstand 61→14 obs contract, XML PD servos with 20 ms command lag."""

    def __init__(self, model, cache):
        options = ort.SessionOptions()
        options.intra_op_num_threads = options.inter_op_num_threads = 1
        self.session = ort.InferenceSession(str(cache / NETWORK), options, providers=["CPUExecutionProvider"])
        meta = self.session.get_modelmeta().custom_metadata_map
        names = meta["joint_names"].split(",")
        self.obs_name = self.session.get_inputs()[0].name
        self.home = np.fromstring(meta["default_joint_pos"], sep=",")
        self.joints = np.array([model.joint(name).id for name in names])
        self.act = np.array([model.actuator(name).id for name in names])
        self.addr = model.jnt_qposadr[self.joints]
        self.vel = model.jnt_dofadr[self.joints]
        self.gyro = model.sensor("imu_ang_vel").adr[0]
        self.base = model.body("trunk_base").id
        self.obs = np.zeros((1, 61), dtype=np.float32)
        self.target = self.home.copy()

    def update(self, data, vx, wz):
        obs = self.obs[0]
        obs[:3] = data.sensordata[self.gyro : self.gyro + 3]
        obs[3:6] = -data.xmat[self.base, 6:9]
        obs[6:20] = data.qpos[self.addr] - self.home
        obs[20:34] = data.qvel[self.vel]
        obs[48:51] = vx, 0, wz
        action = self.session.run(None, {self.obs_name: self.obs})[0][0]
        if not np.isfinite(action).all():
            raise RuntimeError("The walking policy produced a non-finite command")
        data.ctrl[self.act] = self.target
        self.target = self.home + action
        obs[34:48] = action


def _bearing(start, end):
    return math.atan2(end[1] - start[1], end[0] - start[0])


def _twist(pos, r, points, index, speed):
    """Steer toward a short lookahead on the active segment, slowing before turns."""
    while index < len(points) - 1 and math.dist(pos, points[index]) < 0.078:
        index += 1
    start, target = points[index - 1], points[index]
    seg = target - start
    t = min(
        1.0,
        max(0.0, float((pos - start) @ seg) / max(1e-10, float(seg @ seg)))
        + 0.19 / max(1e-5, math.hypot(*seg)),
    )
    yaw_error = _bearing(pos, start + t * seg) - math.atan2(r[3], r[0])
    error = math.atan2(math.sin(yaw_error), math.cos(yaw_error))
    # The velocity command is a learned input, not a velocity constraint.
    speed = min(speed, 0.12 + max(0.0, math.dist(pos, target) - 0.10))
    forward = max(0.25, 2.46 * speed - 0.07)
    turn = float(np.clip(6 * error + 0.1, -1.84, 1.84))
    if abs(error) > 0.6:
        forward = 0.0
    return forward, turn, index


def simulate(scene, path):
    """Return a recorded 25 Hz replay with per-output-interval robot contacts."""
    cache = cache_path()
    if not verified(cache):
        raise FileNotFoundError("Run duck_setup.py first, with the same PHYSIM_DUCK_CACHE")
    points = np.asarray(path, dtype=float)
    if (
        points.ndim != 2
        or points.shape[1] != 2
        or not 2 <= len(points) <= 130
        or not np.isfinite(points).all()
        or math.dist(points[0], scene["start"]) > 1e-4
        or math.dist(points[-1], scene["goal"]) > 1e-4
    ):
        raise ValueError("The route must connect the start and goal")
    model = _world(scene, cache)
    data = mj.MjData(model)
    gait = _Gait(model, cache)
    yaw = _bearing(*points[:2])
    stairs = [o for o in scene["items"] if o["kind"] == "stairs"]
    goal_z = surface(stairs, scene["goal"])
    data.qpos[:7] = [*points[0], surface(stairs,points[0])+0.12, math.cos(yaw / 2), 0, 0, math.sin(yaw / 2)]
    data.qpos[gait.addr] = gait.home
    data.ctrl[gait.act] = gait.home
    mj.mj_forward(model, data)
    items = scene["items"]
    item_ids = [model.body(f"furniture{i}").id for i in range(len(items))]
    by_geom = np.full(model.ngeom, -1, dtype=np.int32)
    robot = model.body_rootid[model.geom_bodyid] == gait.base
    for i, bid in enumerate(item_ids):
        by_geom[model.geom_bodyid == bid] = i
    frames = []
    touched = set()

    def record():
        poses = np.concatenate((data.xpos[item_ids], data.xquat[item_ids][:, [1, 2, 3, 0]]), axis=1)
        frames.append(
            {
                "q": data.qpos[:22].round(6).tolist(),
                "items": poses.round(6).tolist(),
                "contacts": sorted(touched),
            }
        )
        touched.clear()

    record()
    speed = scene["speed"]
    length = sum(math.dist(a, b) for a, b in itertools.pairwise(points))
    duration = length / speed * 1.9 + 8 + len(points) * 1.5
    limit = min(MAX_FRAMES - 1, math.ceil(duration / DT))
    status = "timeout"
    index = 1
    trail = deque(maxlen=125)
    stopped = 0
    fall_frame = None
    for frame in range(MAX_FRAMES-1):
        if frame >= limit:
            break
        for sub in range(OUTPUT):
            if fall_frame is None and sub % CONTROL == 0:
                vx, wz, index = _twist(data.qpos[:2], data.xmat[gait.base], points, index, speed)
                if stopped or frame < 5:
                    vx = wz = 0.0
                gait.update(data, vx, wz)
            mj.mj_step(model, data)
            if data.ncon:
                for a, b in data.contact.geom:
                    if robot[a] and by_geom[b] >= 0:
                        touched.add(items[by_geom[b]]["id"])
                    if robot[b] and by_geom[a] >= 0:
                        touched.add(items[by_geom[a]]["id"])
        if not np.isfinite(data.qpos).all() or abs(data.time - (frame + 1) * DT) > 1e-5:
            raise RuntimeError("MuJoCo integration became unstable")
        mj.mj_fwdPosition(model, data)
        record()
        pos = data.qpos[:2]
        if fall_frame is not None:
            continue
        if data.qpos[2] < surface(stairs,pos,.07)+0.06 or data.xmat[gait.base, 8] < 0.4:
            status = "fallen"
            fall_frame = len(frames)-1
            limit = min(MAX_FRAMES-1, fall_frame+round(1.2/DT))
            continue
        remaining = math.hypot(math.dist(pos, points[-1]), surface(stairs,pos)-goal_z)
        if remaining < TOLERANCE or stopped:
            stopped += 1
            if stopped >= 12:
                if remaining < 0.12:
                    status = "arrived"
                    break
                stopped = 0
        trail.append(tuple(pos))
        if len(trail) == trail.maxlen and math.dist(trail[0], pos) < 0.043:
            status = "blocked"
            break
    return {
        "schema": "physim/duck/replay/1",
        "scene": scene,
        "path": path,
        "status": status,
        "dt": DT,
        "frames": frames,
        **({"fallFrame": fall_frame} if fall_frame is not None else {}),
    }
