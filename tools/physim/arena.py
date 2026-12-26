"""Offline PhySim → Isaac Lab Arena 0.4.0 / Isaac Lab 28.0.0 → PhySim replay.

Run in the Arena environment with OVPhysX, CUDA and tetrahedralization installed.
The --check path uses just the Python standard library and does not start a simulator.
"""
import argparse
import json
import math
from pathlib import Path
import sys

from scene import read_scene

HZ = 120
FPS = 30


def properties(body):
    """Map preview inputs to SI material parameters for the chosen spawner."""
    result = dict(static_friction=body["friction"], dynamic_friction=body["friction"])
    if body["kind"] == "soft":
        volume = math.prod(body["size"])
        if body["shape"] == "sphere":
            volume *= math.pi / 6
        result.update(density=body["mass"] / volume, poissons_ratio=0.35,
                      youngs_modulus=10 ** (3 + 3 * body["stiffness"]))
    else:
        result["restitution"] = body["restitution"]
    return result


def build_scene(scene):
    """Construct Arena objects first, then combine their configs with one Lab environment."""
    import isaaclab.sim as sim
    from isaaclab.scene import InteractiveSceneCfg
    from isaaclab_arena.assets.deformable_object import DeformableObject
    from isaaclab_arena.assets.object import Object
    from isaaclab_arena.assets.object_type import ObjectType
    from isaaclab_arena.scene.scene import Scene
    from isaaclab_arena.utils.configclass import combine_configclass_instances
    from isaaclab_arena.utils.pose import Pose
    from isaaclab_physx.sim.schemas import PhysxCollisionCfg, PhysxDeformableBodyPropertiesCfg
    from isaaclab_physx.sim.spawners.materials import PhysxDeformableBodyMaterialCfg, PhysxRigidBodyMaterialCfg

    # A local static collision slab avoids resolving a remote ground asset.
    floor = sim.CuboidCfg(size=(512.0, 512.0, 1.0), collision_props=sim.UsdPhysicsCollisionCfg())
    assets = [Object(name="floor", object_type=ObjectType.BASE, spawner_cfg=floor,
                     initial_pose=Pose(position_xyz=(0.0, 0.0, -0.5)))]
    for body in scene["bodies"]:
        sphere = body["shape"] == "sphere"
        shape = dict(radius=body["size"][0] / 2) if sphere else dict(size=tuple(body["size"]))
        rgb = tuple(channel / 255 for channel in bytes.fromhex(body["color"][1:]))
        shape["visual_material"] = sim.PreviewSurfaceCfg(diffuse_color=rgb)
        info = dict(name=body["id"], initial_pose=Pose(position_xyz=tuple(body["position"])))
        material = properties(body)
        if body["kind"] == "soft":
            spawn = sim.MeshSphereCfg if sphere else sim.MeshCuboidCfg
            cfg = spawn(**shape, deformable_props=PhysxDeformableBodyPropertiesCfg(),
                        collision_props=[PhysxCollisionCfg(rest_offset=0.0, contact_offset=0.002)],
                        physics_material=PhysxDeformableBodyMaterialCfg(**material))
            assets.append(DeformableObject(**info, spawner_cfg=cfg))
        else:
            spawn = sim.SphereCfg if sphere else sim.CuboidCfg
            if not body["fixed"]:
                shape.update(rigid_props=sim.UsdPhysicsRigidBodyCfg(), mass_props=sim.MassCfg(mass=body["mass"]))
            cfg = spawn(**shape, collision_props=sim.UsdPhysicsCollisionCfg(),
                        physics_material=PhysxRigidBodyMaterialCfg(**material))
            kind = ObjectType.BASE if body["fixed"] else ObjectType.RIGID
            assets.append(Object(**info, object_type=kind, spawner_cfg=cfg))
    base = InteractiveSceneCfg(num_envs=1, env_spacing=20.0, replicate_physics=False, filter_collisions=False)
    return combine_configclass_instances("SceneCfg", base, Scene(assets=assets).get_scene_cfg())


def boundary(nodes, tetrahedra):
    """Keep exterior triangles only, wound outward, and compact the node indices."""
    import numpy as np

    faces = {}
    for tet in tetrahedra.tolist():
        if len(set(tet)) != 4 or min(tet) < 0 or max(tet) >= len(nodes):
            raise ValueError("Invalid tetrahedral connectivity in OVPhysX")
        for index, opposite in enumerate(tet):
            face = tuple(sorted(tet[:index] + tet[index + 1:]))
            if face in faces:
                del faces[face]
            else:
                faces[face] = opposite
    if not faces:
        raise ValueError("No exterior triangles found")
    ids = np.asarray(list(faces))
    a, b, c = nodes[ids].transpose(1, 0, 2)
    to_interior = nodes[list(faces.values())] - a
    flip = np.sum(np.cross(b - a, c - a) * to_interior, axis=1) > 0
    ids[flip] = ids[flip, ::-1]
    keys, indices = np.unique(ids, return_inverse=True)
    return keys, indices.reshape(-1).tolist()


def closest_pose(rest, points, origin):
    """Least-squares rigid motion of the initial body frame, separate from the deformed surface."""
    import numpy as np
    from scipy.spatial.transform import Rotation

    x, y = rest.mean(axis=0), points.mean(axis=0)
    u, _, vt = np.linalg.svd((points - y).T @ (rest - x))
    if np.linalg.det(u @ vt) < 0:
        u[:, -1] *= -1
    r = u @ vt
    return [*(y + r @ (origin - x)).tolist(), *Rotation.from_matrix(r).as_quat().tolist()]


def initialize(scene, world, poses_only):
    import torch
    from isaaclab_ov import tensor_types as tt

    surfaces, meshes = {}, {}
    for b in scene["bodies"]:
        if b["fixed"]:
            continue
        key = b["id"]
        obj = world[key]
        if b["kind"] == "rigid":
            velocity = obj.data.default_root_vel.torch.clone()
            velocity[:, :3] = velocity.new_tensor(b["velocity"])
            obj.write_root_velocity_to_sim_index(root_velocity=velocity)
        else:
            state = obj.data.default_nodal_state_w.torch.clone()
            state[..., 3:] = state.new_tensor(b["velocity"])
            obj.write_nodal_state_to_sim_index(state)
            rest = state[0, :, :3].cpu().numpy().copy()
            if poses_only:
                surfaces[key] = (rest, ())
                continue
            connectivity = obj.root_view.get_attribute(tt.DEFORMABLE_SIM_ELEMENT_INDICES)
            tets = torch.from_dlpack(connectivity)[0].cpu().numpy().reshape(-1, 4)
            keys, triangles = boundary(rest, tets)
            if len(keys) > 60000 or len(triangles) > 360000:
                raise ValueError(f"Surface of {key} exceeds the replay limit. Use --poses-only.")
            surfaces[key] = (rest, keys)
            meshes[key] = {"triangles": triangles, "vertices": []}
    return surfaces, meshes


def sample(b, world, surfaces, meshes):
    key = b["id"]
    if b["fixed"]:
        return [*b["position"], 0, 0, 0, 1]
    data = world[key].data
    if b["kind"] == "rigid":
        return data.root_link_pose_w.torch[0].tolist()
    rest, keys = surfaces[key]
    points = data.nodal_pos_w.torch[0].cpu().numpy()
    if key in meshes:
        vertices = points[keys].astype(float)
        if not (abs(vertices) <= 10000).all():
            raise ValueError(f"Surface of {key} left the supported replay range")
        meshes[key]["vertices"].append(vertices.round(5).reshape(-1).tolist())
    return closest_pose(rest, points, b["position"])


def simulate(scene, seconds, poses_only=False):
    import torch
    if not torch.cuda.is_available():
        raise RuntimeError("OVPhysX requires an available CUDA GPU. Use --check for input validation only.")
    from isaaclab.app import launch_simulation
    from isaaclab.physics import PhysicsCfg
    import isaaclab.sim as sim
    from isaaclab.utils import instantiate

    options = {"physics": "ovphysx", "visualizer": None, "headless": True, "device": "cuda:0"}
    with launch_simulation(PhysicsCfg(), options) as physics:
        cfg = sim.SimulationCfg(dt=1 / HZ, gravity=(0.0, 0.0, -scene["gravity"]),
                                physics=physics, device=options["device"])
        context = sim.SimulationContext(cfg)
        world = instantiate(build_scene(scene))
        context.reset()
        surfaces, meshes = initialize(scene, world, poses_only)
        # Retain the actual contact timestep even if a large replay needs fewer display frames.
        coords = sum(3 * len(indices) for _, indices in surfaces.values())
        fps = FPS
        if coords:
            fps = next((f for f in (FPS, 24, 20, 15, 12, 10, 8, 6, 5, 4, 3, 2, 1)
                        if coords * (seconds * f + 1) <= 1_600_000), 0)
            if not fps:
                meshes.clear()
                fps = FPS
                print("Surface frames exceed the PhySim upload budget. Exporting poses only.", file=sys.stderr)
        frames = []
        for step in range(seconds * HZ + 1):
            if step:
                world.write_data_to_sim()
                context.step(render=False)
                world.update(1 / HZ)
            if step % (HZ // fps) == 0:
                frame = [sample(b, world, surfaces, meshes) for b in scene["bodies"]]
                if any(not all(abs(v) <= 10000 for v in pose) or abs(math.hypot(*pose[3:]) - 1) > 0.005
                       for pose in frame):
                    raise ValueError(f"Frame {len(frames)} left the supported replay range")
                frames.append(frame)
        replay = {"schema": "physim/replay/1", "scene": scene, "dt": 1 / fps, "frames": frames}
        if meshes:
            replay["meshes"] = meshes
        return replay


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scene", type=Path)
    parser.add_argument("--check", action="store_true", help="Validate input and print materials without starting Isaac")
    parser.add_argument("--output", type=Path, default=Path("replay.json"))
    parser.add_argument("--seconds", type=int, default=8, help="Whole seconds from 1 through 30")
    parser.add_argument("--poses-only", action="store_true", help="Omit deformed surface coordinates")
    args = parser.parse_args()
    if not 1 <= args.seconds <= 30:
        parser.error("--seconds must be between 1 and 30")
    try:
        scene = read_scene(args.scene)
        if not scene["bodies"]:
            parser.error("Add at least one object before running a simulation")
        if args.check:
            print(json.dumps({b["id"]: properties(b) for b in scene["bodies"]}, indent=2))
            return
        if args.output.resolve() == args.scene.resolve():
            parser.error("Output must be separate from the input scene")
        replay = simulate(scene, args.seconds, args.poses_only)
        data = json.dumps(replay, allow_nan=False, separators=(",", ":")).encode()
        if len(data) > 25_000_000:
            parser.error("Replay exceeds 25 MB. Use fewer seconds or --poses-only.")
        args.output.write_bytes(data)
        print(f"{args.output}: {len(replay['frames'])} frames at {1/replay['dt']:.0f} fps")
    except ImportError as exc:
        parser.error(f"Run in the Isaac Lab Arena 0.4.0 / Lab 28 environment with OVPhysX and pytetwild. {exc}")
    except (ValueError, OSError, RuntimeError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
