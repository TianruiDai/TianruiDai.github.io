"""Offline PhySim -> NeDO tetrahedra -> surface replay. See NEDO.md."""
import argparse
from dataclasses import dataclass
import json
from pathlib import Path
import sys

import numpy as np
from scipy.spatial.transform import Rotation, Slerp
from scene import read_scene, validate

FPS = 30
STEPS = 10
LIMIT = 25_000_000


def y_up(x):
    """Rotate from PhySim's Z-up frame into NeDO's Y-up frame."""
    return x[..., [0, 2, 1]] * [1, 1, -1]


def z_up(x):
    return x[..., [0, 2, 1]] * [1, -1, 1]


def surface(size, sphere=False, n=4):
    """Closed oriented boundary. Share integer grid keys across all six faces."""
    ids, faces = {}, []
    for axis in range(3):
        for side in (0, n):
            keys = np.zeros((n + 1, n + 1), dtype=int)
            for i, j in np.ndindex(keys.shape):
                key = np.roll([side, i, j], axis)
                keys[i, j] = ids.setdefault(tuple(key), len(ids))
            for i, j in np.ndindex(n, n):
                a, b, c, d = keys[i:i+2, j:j+2].ravel()
                faces.extend(((a, b, d), (a, d, c)) if not side else ((a, d, b), (a, c, d)))
    xyz = np.array(list(ids)) * (2.0 / n) - 1
    if sphere:
        xyz /= np.linalg.norm(xyz, axis=1, keepdims=True)
    return xyz * size * .5, np.asarray(faces, dtype=np.int64)


@dataclass
class Solid:
    body: dict
    xyz: np.ndarray
    faces: np.ndarray
    tets: np.ndarray
    volume: float
    weights: np.ndarray


def solid(body):
    # Split the layer between concentric skins into triangular prisms. Sorting
    # the corner ids imposes the same diagonal on every shared quadrilateral.
    outer, faces = surface(body["size"], body["shape"] == "sphere")
    n = len(outer)
    xyz = np.vstack((outer, .5 * outer, np.zeros(3)))
    cells = []
    for a, b, c in np.sort(faces):
        i, j, k = a+n, b+n, c+n
        cells.extend(((a, b, c, i), (b, c, i, j), (c, i, j, k), (i, j, k, 2*n)))
    tets = np.asarray(cells, dtype=np.int64)
    vol = np.linalg.det(xyz[tets[:, 1:]] - xyz[tets[:, :1]]) / 6
    if not np.all(np.abs(vol) > 1e-12):
        raise ValueError("Degenerate tetrahedron")
    tets[vol < 0] = tets[vol < 0][:, [1, 0, 2, 3]]
    volume = float(np.abs(vol).sum())
    weights = np.bincount(tets.ravel(), weights=np.repeat(np.abs(vol), 4)) / (4 * volume)
    return Solid(body, xyz + body["position"], faces, tets, volume, weights)


def load_motion(path, scene, seconds):
    """Interpolate the recorded rigid poses. Soft tracks are never prescribed."""
    if path is None:
        return {}
    with path.open("rb") as stream:
        raw = stream.read(LIMIT+1)
    if len(raw) > LIMIT:
        raise ValueError("Motion file exceeds 25 MB")
    data = json.loads(raw)
    if not isinstance(data, dict) or data.get("schema") != "physim/replay/1" or validate(data["scene"]) != scene:
        raise ValueError("Rigid motion must come from this exact scene")
    dt, frames = data["dt"], np.asarray(data["frames"], dtype=float)
    if (not .001 <= dt <= 1 or not 2 <= len(frames) <= 7200 or
            frames.shape != (len(frames), len(scene["bodies"]), 7) or
            not np.all(np.abs(frames) <= 1e4) or
            np.any(np.abs(np.linalg.norm(frames[:, :, 3:], axis=2) - 1) > .005)):
        raise ValueError("Invalid motion samples")
    times = np.arange(len(frames)) * dt
    if times[-1] + 1e-6 < seconds:
        raise ValueError("Motion is shorter than the requested rollout")
    ts = np.minimum(np.linspace(0, seconds, seconds * FPS * STEPS + 1), times[-1])
    paths = {}
    for j, b in enumerate(scene["bodies"]):
        if b["kind"] == "rigid" and not b["fixed"]:
            xyz = np.column_stack([np.interp(ts, times, frames[:, j, k]) for k in range(3)])
            rotations = Slerp(times, Rotation.from_quat(frames[:, j, 3:]))(ts)
            paths[b["id"]] = np.column_stack((xyz, rotations.as_quat()))
    return paths


class Boundaries:
    def __init__(self, scene, paths):
        ground, faces = surface([512, 512, 1], n=1)
        self.ground = ground - [0, 0, .5]
        self.parts = []
        self.paths = paths
        offset = len(ground)
        indices = [faces]
        for b in scene["bodies"]:
            if b["kind"] != "rigid":
                continue
            sphere = b["shape"] == "sphere"
            xyz, f = surface(b["size"], sphere, 8 if sphere else 1)
            self.parts.append((b, xyz))
            indices.append(f + offset)
            offset += len(xyz)
        self.faces = np.vstack(indices)

    def pose(self, b, step):
        return (self.paths[b["id"]][step] if b["id"] in self.paths
                else np.array([*b["position"], 0, 0, 0, 1]))

    def vertices(self, step):
        parts = [self.ground]
        for b, xyz in self.parts:
            pose = self.pose(b, step)
            parts.append(Rotation.from_quat(pose[3:]).apply(xyz) + pose[:3])
        return np.vstack(parts)


def simulate(solids, boundaries, gravity, weights_path, frame_count):
    import torch
    from nedo.config import (PhysicsConfig, SolverConfig, TetMaterial, inference_weights,
                             load_checkpoint, resolve_device)
    from nedo.model import TetModelBuilder
    from nedo.nn.network import LearnedOptimizer
    from nedo.solver.solver import Solver
    from nedo.state import State, Control

    device = resolve_device()

    def tensor(arr, dtype=torch.float32):
        return torch.as_tensor(np.ascontiguousarray(arr), dtype=dtype, device=device)

    weights = inference_weights(load_checkpoint(weights_path))
    optimizer = LearnedOptimizer(**weights["config"]["network"]).to(device).eval()
    optimizer.load_state_dict(weights["network"])
    points = tensor(y_up(np.vstack([s.xyz for s in solids])))
    vel = tensor(y_up(np.vstack([np.tile(s.body["velocity"], (len(s.xyz), 1)) for s in solids])))
    offsets = np.cumsum([0] + [len(s.xyz) for s in solids])
    tets = np.vstack([s.tets + offsets[i] for i, s in enumerate(solids)])
    density = np.concatenate([np.full(len(s.tets), s.body["mass"]/s.volume) for s in solids])
    young = np.concatenate([np.full(len(s.tets), 10.0**(3 + 3*s.body["stiffness"])) for s in solids])
    material = TetMaterial(young_modulus=1e5, poisson_ratio=.35,
                           friction=float(np.mean([s.body["friction"] for s in solids])))
    physics = PhysicsConfig(dt=1/(FPS*STEPS), gravity=gravity)
    config = SolverConfig(iterations=15, dat=True, reuse_contacts=True,
                          collision_backend="counting", scale_scope="component")
    model = TetModelBuilder(points, tensor(tets, torch.long), tet_density=tensor(density),
                            tet_stiffness_scale=tensor(young / material.young_modulus)).build(
                                material, physics, filter_rings=config.filter_rings)
    solver = Solver(model, optimizer, tensor(boundaries.faces, torch.long), config=config)
    state = State(points.clone(), vel)
    previous = tensor(y_up(boundaries.vertices(0)))
    yield np.vstack([s.xyz for s in solids])
    with torch.no_grad():
        for frame in range(frame_count):
            controls = []
            for step in range(frame*STEPS+1, (frame+1)*STEPS+1):
                body = tensor(y_up(boundaries.vertices(step))) if boundaries.paths else previous
                controls.append(Control(previous, body))
                previous = body
            solver.step_many(state, controls)
            yield z_up(state.positions.detach().cpu().numpy())


def replay(scene, solids, boundaries, samples):
    """Keep the full mesh in the solver but export only the visible skin."""
    frames, meshes = [], {}
    for s in solids:
        meshes[s.body["id"]] = {"triangles": s.faces.ravel().tolist(), "vertices": []}
    for i, xyz in enumerate(samples):
        if not np.all(np.abs(xyz) <= 1e4):
            raise ValueError(f"Invalid nodal position at output frame {i}")
        offset, poses = 0, {}
        for s in solids:
            points = xyz[offset:offset+len(s.xyz)]
            offset += len(s.xyz)
            skin = points[:(len(s.xyz)-1)//2]
            key = s.body["id"]
            meshes[key]["vertices"].append(skin.round(6).ravel().tolist())
            # World-space vertices already encode rotation and deformation.
            poses[key] = [*(s.weights @ points).round(6).tolist(), 0, 0, 0, 1]
        for b, _ in boundaries.parts:
            poses[b["id"]] = boundaries.pose(b, i*STEPS).round(7).tolist()
        frames.append([poses[b["id"]] for b in scene["bodies"]])
    return {"schema": "physim/replay/1", "scene": scene, "dt": 1/FPS, "frames": frames, "meshes": meshes}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scene", type=Path)
    parser.add_argument("--rigid-motion", type=Path)
    parser.add_argument("--weights", type=Path)
    parser.add_argument("--seconds", type=int, choices=range(1, 9), default=4)
    parser.add_argument("--output", type=Path, default=Path("nedo-replay.json"))
    parser.add_argument("--check", action="store_true", help="Validate mesh and optional motion on CPU only")
    args = parser.parse_args()
    scene = read_scene(args.scene)
    solids = [solid(b) for b in scene["bodies"] if b["kind"] == "soft"]
    if not solids:
        parser.error("NeDO requires at least one soft body")
    motion = load_motion(args.rigid_motion, scene, args.seconds)
    borders = Boundaries(scene, motion)
    for s in solids:
        print(f"{s.body['id']}: {len(s.xyz)} vertices, {len(s.tets)} tets, {s.volume:.6g} m^3")
    if any(not b["fixed"] for b, _ in borders.parts) and not motion:
        if not args.check:
            parser.error("Dynamic rigid boundaries require --rigid-motion from the same scene")
        print("A run requires --rigid-motion for dynamic rigid boundaries.")
    if args.check:
        print("Mesh check only. No solver was run.")
        return
    if not args.weights or not args.weights.is_file():
        parser.error("Provide a trusted NeDO checkpoint via --weights")
    if args.output.exists():
        parser.error("Output exists. Please specify a new path.")
    print("One-way rigid boundaries. Shared friction, no independent restitution.", file=sys.stderr)
    samples = simulate(solids, borders, scene["gravity"], args.weights, args.seconds * FPS)
    result = replay(scene, solids, borders, samples)
    raw = json.dumps(result, separators=(",", ":"), allow_nan=False).encode()
    if len(raw) > LIMIT:
        parser.error("Replay exceeds 25 MB. Shorten --seconds.")
    with args.output.open("xb") as stream:
        stream.write(raw)


if __name__ == "__main__":
    try:
        main()
    except (ImportError, ValueError, KeyError, TypeError, OSError, RuntimeError) as error:
        sys.exit(f"NeDO bridge: {error}")
