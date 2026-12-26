"""Bake MicroDuck's compiled collision hulls into a self-contained browser MJCF.

Run with mujoco-core 4.2.0 and NumPy, using duck_setup.py's verified cache.
The visual meshes are unnecessary because DuckWalk renders its own model.
"""
from pathlib import Path
import xml.etree.ElementTree as ET

import mujoco as mj
import numpy as np

from duck_setup import ROBOT, XML


def hull(model, idx):
    # MuJoCo graph layout starts with nv, nf, nv adjacency offsets, then
    # nv local vertex IDs. The upstream MJCF already limits each to 64.
    offset = model.mesh_graphadr[idx]
    if offset < 0:
        raise ValueError("Missing collision hull")
    graph = model.mesh_graph[offset:]
    n = graph[0]
    ids = graph[2 + n:2 + 2 * n]
    if not 4 <= n <= 64 or min(ids) < 0 or max(ids) >= model.mesh_vertnum[idx]:
        raise ValueError("Unexpected collision graph")
    vertices = model.mesh_vert[model.mesh_vertadr[idx] + ids]
    # Compiled vertices live in the mesh's principal axis frame.
    rotation = np.empty(9)
    mj.mju_quat2Mat(rotation, model.mesh_quat[idx])
    local = vertices @ rotation.reshape(3, 3).T + model.mesh_pos[idx]
    return local


def build(cache: Path, out: Path):
    if mj.__version__ != "4.2.0":
        raise RuntimeError("Use mujoco-core==4.2.0 to bake the pinned collision hulls")
    source = cache / XML
    model = mj.MjModel.from_xml_path(str(source))
    root = ET.parse(source).getroot()
    root.find("compiler").attrib.pop("meshdir")
    ET.SubElement(root, "option", timestep="0.005")
    meshes = set()
    for body in root.find("worldbody").iter("body"):
        if body.find("inertial") is None:
            raise ValueError("Body must have explicit inertial data")
        for g in body.findall("geom"):
            if g.get("class") == "visual":
                body.remove(g)
            else:
                meshes.add(g.get("mesh"))
                g.attrib.pop("material", None)
    assets = root.find("asset")
    assets.clear()
    for idx in range(model.nmesh):
        name = model.mesh(idx).name
        if name in meshes:
            points = " ".join(f"{x:.9g}" for x in hull(model, idx).flat)
            ET.SubElement(assets, "mesh", name=name, vertex=points)
    text = ET.tostring(root, encoding="unicode")
    check = mj.MjModel.from_xml_string(text)
    for key in ("body_mass", "body_inertia", "body_ipos", "body_iquat", "jnt_axis",
                "jnt_range", "dof_damping", "dof_armature", "actuator_gainprm"):
        np.testing.assert_array_equal(getattr(model, key), getattr(check, key))
    # Convex hulls may be reindexed. Check both vertex sets after recompiling
    # so a change to the mesh graph layout cannot silently alter contacts.
    for idx in range(check.nmesh):
        before = hull(model, model.mesh(check.mesh(idx).name).id)
        after = hull(check, idx)
        delta = np.linalg.norm(before[:, None, :] - after[None, :, :], axis=-1)
        if max(delta.min(axis=0).max(), delta.min(axis=1).max()) > 1e-7:
            raise ValueError("Collision hull changed during conversion")
    notice = f"""<!-- MicroDuck by Pollen Robotics
https://github.com/pollen-robotics/microduck_rl/tree/{ROBOT}
MJCF (Apache-2.0) modified for DuckWalk: visual assets removed, 5 ms timestep.
Collision geometry derived from the original STL files, converted to convex
hulls by MuJoCo. Adapted geometry copyright Pollen Robotics, licensed under
CC BY-NC-SA 4.0 https://creativecommons.org/licenses/by-nc-sa/4.0/
-->
"""
    ET.indent(root, "  ")
    out.mkdir(exist_ok=True, parents=True)
    (out / "robot.xml").write_text(notice + ET.tostring(root, encoding="unicode") + "\n", encoding="utf-8")


if __name__ == "__main__":
    import argparse
    from duck_setup import cache_path
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    parser.add_argument("--cache", type=Path, default=cache_path())
    args = parser.parse_args()
    build(args.cache, args.out)
