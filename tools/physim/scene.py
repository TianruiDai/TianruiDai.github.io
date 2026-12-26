"""Shared, bounded input format for PhySim adapters. Units are m, s and kg, Z up."""
import json
import math
from pathlib import Path
import re


def _require(ok, field):
    if not ok:
        raise ValueError(f"Invalid PhySim field {field}")


def _number(value, low, high):
    return type(value) in (int, float) and low <= value <= high and math.isfinite(value)


def _vector(value, low, high):
    return isinstance(value, list) and len(value) == 3 and all(_number(x, low, high) for x in value)


def validate(scene):
    """Accept only initial scene data. Backend choices and paths belong to the operator."""
    _require(isinstance(scene, dict) and scene.get("schema") == "physim/1", "schema")
    _require(_number(scene.get("gravity"), 0, 20), "gravity")
    bodies = scene.get("bodies")
    _require(isinstance(bodies, list) and len(bodies) <= 12, "bodies")
    ids = set()
    fields = set("id kind shape size color position velocity mass friction stiffness restitution name fixed".split())
    result = []
    for i, b in enumerate(bodies):
        path = f"bodies[{i}]"
        _require(isinstance(b, dict) and fields <= b.keys(), path)
        _require(isinstance(b["id"], str) and re.fullmatch(r"b[1-9][0-9]{0,4}", b["id"]) and b["id"] not in ids, path + ".id")
        ids.add(b["id"])
        _require(isinstance(b["name"], str) and len(b["name"]) <= 36, path + ".name")
        _require(isinstance(b["color"], str) and re.fullmatch(r"#[0-9a-fA-F]{6}", b["color"]), path + ".color")
        _require(b["kind"] in ("rigid", "soft") and b["shape"] in ("box", "sphere"), path + ".kind/shape")
        _require(type(b["fixed"]) is bool and not (b["fixed"] and b["kind"] == "soft"), path + ".fixed")
        _require(_vector(b["size"], .25, 3) and (b["shape"] != "sphere" or len(set(b["size"])) == 1), path + ".size")
        _require(_vector(b["position"], -6, 8) and max(map(abs, b["position"][:2])) <= 6 and b["position"][2] >= b["size"][2] / 2, path + ".position")
        _require(_vector(b["velocity"], -6, 6), path + ".velocity")
        _require(_number(b["mass"], .1, 50), path + ".mass")
        for key in ("friction", "restitution", "stiffness"):
            _require(_number(b[key], 0, 1), path + "." + key)
        result.append({k: v for k, v in b.items() if k in fields})
    return {"schema": "physim/1", "gravity": scene["gravity"], "bodies": result}


def read_scene(path):
    with Path(path).open("rb") as f:
        raw = f.read(131073)
    _require(len(raw) <= 131072, "file size")
    return validate(json.loads(raw))
