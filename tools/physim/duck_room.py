"""Bounded scene input, configuration-space route planning and the MicroDuck job CLI."""
from __future__ import annotations

import argparse
import heapq
import json
from math import cos, sin, hypot, pi, isfinite
from pathlib import Path
import re

CLEARANCE = .19
KINDS = {"sofa", "coffee", "table", "chair", "cabinet", "plant", "desk", "bed", "counter", "wall", "crate", "ball"}


def require(flag, msg):
    if not flag:
        raise ValueError(msg)


def number(v, a, b):
    return type(v) in (int, float) and a <= v <= b and isfinite(v)


def vec(v, n, a, b):
    return isinstance(v, list) and len(v) == n and all(number(x, a, b) for x in v)


def pushable(obj):
    return (not obj["fixed"] and obj["kind"] in {"ball", "crate"}
            and obj["mass"] <= .35 and max(obj["size"]) <= .4)


def footprint(b, padding=0.0):
    x, y = b["position"]
    w, d, _ = b["size"]
    angle = 0 if b["kind"] in {"ball", "plant"} else b["yaw"]
    return x, y, w / 2 + padding, d / 2 + padding, cos(angle), sin(angle)


def corners(rect, gap=0):
    x, y, a, b, c, s = rect
    for dx in (a + gap, -a - gap):
        for dy in (b + gap, -b - gap):
            yield x + c*dx - s*dy, y + s*dx + c*dy


def overlap(r1, r2):
    v, w = list(corners(r1)), list(corners(r2))
    for r in (r1, r2):
        c, s = r[-2:]
        for a, b in ((c, s), (-s, c)):
            u1, u2 = ([x*a + y*b for x, y in pts] for pts in (v, w))
            if max(u1) <= min(u2)+1e-7 or max(u2) <= min(u1)+1e-7:
                return False
    return True


def validate(scene):
    keys = {"schema", "room", "start", "goal", "speed", "floorFriction", "items"}
    require(isinstance(scene, dict) and set(scene) == keys and scene.get("schema") == "physim/duck/1", "Invalid room schema")
    require(vec(scene["room"], 2, 2.4, 12), "Invalid room dimensions")
    w, d = scene["room"]
    require(number(scene["speed"], .12, .30) and number(scene["floorFriction"], .05, 1.5), "Invalid speed or floor friction")
    require(isinstance(scene["items"], list) and len(scene["items"]) <= 48, "Too many objects")
    for point in [scene["start"], scene["goal"]]:
        require(vec(point, 2, -6, 6) and abs(point[0]) <= w/2-CLEARANCE+1e-7
                and abs(point[1]) <= d/2-CLEARANCE+1e-7, "Endpoint too close to wall")
    require(hypot(*(a-b for a,b in zip(scene["start"],scene["goal"]))) >= .25, "Endpoints too close")
    ids, boxes = set(), []
    fields = set("id kind size position yaw mass fixed friction restitution color".split())
    for b in scene["items"]:
        require(isinstance(b, dict) and set(b) == fields, "Invalid item")
        key, kind = b["id"], b["kind"]
        require(isinstance(key, str) and re.fullmatch(r"f[1-9][0-9]{0,5}", key) and key not in ids, "Invalid object ID")
        ids.add(key)
        require(isinstance(kind, str) and kind in KINDS and isinstance(b["color"], str) and re.fullmatch(r"#[0-9a-fA-F]{6}",b["color"]), "Invalid furniture or color")
        require(type(b["fixed"]) is bool and (kind != "wall" or b["fixed"]), "Invalid fixed state")
        require(vec(b["position"],2,-6,6) and vec(b["size"],3,.05,12.0 if kind == "wall" else 5.0) and b["size"][2] <= 2.4 and
                number(b["yaw"], -2*pi-1e-6, 2*pi+1e-6), "Invalid transform")
        require(kind != "ball" or len(set(b["size"])) == 1, "Ball needs a single diameter")
        require(kind != "plant" or b["size"][0] == b["size"][1], "Plant pot must have a circular base")
        require(number(b["mass"],.01,250) and number(b["friction"],0,1.5)
                and number(b["restitution"],0,1), "Invalid material")
        r = footprint(b)
        require(all(abs(x)<=w/2+1e-6 and abs(y)<=d/2+1e-6 for x,y in corners(r)), "Furniture outside room")
        require(not any(overlap(q,r) for q in boxes), "Overlapping furniture")
        boxes.append(r)
    return scene


def hits(p, q, rect):
    """Clip a straight segment to an oriented, expanded obstacle."""
    x, y, a, b, c, s = rect
    u, v = p[0]-x, p[1]-y
    i, j = q[0]-p[0], q[1]-p[1]
    enter, leave = 0., 1.
    for origin, delta, limit in ((u*c+v*s, i*c+j*s, a), (v*c-u*s, j*c-i*s, b)):
        if abs(delta)<1e-10:
            if abs(origin)>limit:
                return False
        else:
            lo, hi = (-limit-origin)/delta, (limit-origin)/delta
            enter, leave = max(enter, min(lo,hi)), min(leave, max(lo,hi))
            if enter > leave:
                return False
    return True


def plan(scene):
    """Shortest path along a visibility graph of safe furniture corners."""
    w, d = scene["room"]
    start, goal = scene["start"], scene["goal"]
    boxes = [footprint(o, CLEARANCE) for o in scene["items"] if not pushable(o)]
    for b in scene["items"]:
        if pushable(b) and hits(start, start, footprint(b, .12)):
            return []
    def free(a, b):
        return not any(hits(a, b, r) for r in boxes)
    if not free(start,start) or not free(goal,goal):
        return []
    if free(start,goal):
        return [start,goal]
    pts = [start,goal] + [[x,y] for r in boxes for x,y in corners(r,.012)
                          if abs(x)<=w/2-CLEARANCE and abs(y)<=d/2-CLEARANCE and free((x,y),(x,y))]
    dist, parent, heap = [0]+[float("inf")]*(len(pts)-1), [-1]*len(pts), [(0,0)]
    while heap:
        score, i = heapq.heappop(heap)
        if score != dist[i]:
            continue
        if i == 1:
            path = []
            while i != -1:
                path.append(pts[i])
                i = parent[i]
            return path[::-1]
        a = pts[i]
        for j, b in enumerate(pts):
            cost = score + hypot(b[0]-a[0], b[1]-a[1])
            if cost<dist[j] and free(a,b):
                dist[j], parent[j] = cost, i
                heapq.heappush(heap,(cost,j))
    return []


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("scene", type=Path)
    p.add_argument("--output",type=Path,default=Path("duck-replay.json"))
    p.add_argument("--check",action="store_true")
    args=p.parse_args()
    if args.scene.stat().st_size > 131072:
        p.error("Scene too large")
    data=validate(json.loads(args.scene.read_bytes()))
    route=plan(data)
    if not route:
        p.error("No clear route. Move endpoints or furniture.")
    if args.check:
        print(json.dumps(route))
    else:
        from duck_walk import simulate
        result=simulate(data,route)
        blob=json.dumps(result,separators=(",",":"),allow_nan=False).encode()
        require(len(blob)<=25_000_000,"Replay too large")
        with args.output.open("xb") as out:
            out.write(blob)
        print(result["status"],len(result["frames"]),"frames")
