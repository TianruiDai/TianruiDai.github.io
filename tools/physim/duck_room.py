"""Bounded scene input, configuration-space route planning and the MicroDuck job CLI."""
from __future__ import annotations

import argparse
import heapq
import json
from math import cos, sin, hypot, pi, isfinite, dist, floor
from pathlib import Path
import re

CLEARANCE = .19
EXTENT, CAP = 24, 72
MAX_FRAMES, MAX_RESULT = 6000, 80_000_000
KINDS = {"sofa", "coffee", "table", "chair", "cabinet", "plant", "desk", "bed", "counter", "wall", "crate", "ball", "door", "stairs"}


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
    require(vec(scene["room"], 2, 2.4, EXTENT), "Invalid room dimensions")
    w, d = scene["room"]
    require(number(scene["speed"], .12, .30) and number(scene["floorFriction"], .05, 1.5), "Invalid speed or floor friction")
    require(isinstance(scene["items"], list) and len(scene["items"]) <= CAP, "Too many objects")
    for point in [scene["start"], scene["goal"]]:
        require(vec(point, 2, -EXTENT/2, EXTENT/2) and abs(point[0]) <= w/2-CLEARANCE+1e-7
                and abs(point[1]) <= d/2-CLEARANCE+1e-7, "Endpoint too close to wall")
    require(hypot(*(a-b for a,b in zip(scene["start"],scene["goal"]))) >= .25, "Endpoints too close")
    ids, boxes = set(), []
    fields = set("id kind size position yaw mass fixed friction restitution color".split())
    for b in scene["items"]:
        require(isinstance(b, dict) and fields <= b.keys(), "Invalid item")
        key, kind = b["id"], b["kind"]
        require(isinstance(key, str) and re.fullmatch(r"f[1-9][0-9]{0,5}", key) and key not in ids, "Invalid object ID")
        ids.add(key)
        require(isinstance(kind, str) and kind in KINDS and isinstance(b["color"], str) and re.fullmatch(r"#[0-9a-fA-F]{6}",b["color"]), "Invalid furniture or color")
        extra = {"door": {"closed"}, "stairs": {"steps", "landing"}}.get(kind, set())
        require(b.keys() == fields | extra, "Invalid item fields")
        require(type(b["fixed"]) is bool and (kind not in {"wall","door","stairs"} or b["fixed"]), "Invalid fixed state")
        maximum = EXTENT if kind in {"wall", "door"} else 8 if kind == "stairs" else 5
        require(vec(b["position"],2,-EXTENT/2,EXTENT/2) and vec(b["size"],3,.004 if kind == "stairs" else .05,maximum) and b["size"][2] <= 2.4 and
                number(b["yaw"], -2*pi-1e-6, 2*pi+1e-6), "Invalid transform")
        if kind == "door":
            require(type(b["closed"]) is bool and .55-1e-7 <= b["size"][0] <= 2.4+1e-7, "Invalid sliding door")
        if kind == "stairs":
            length, width, height = b["size"]
            n = b["steps"]
            require(type(n) is int and 2 <= n <= 12 and .6 <= length <= 8 and .55 <= width <= 5 and
                    .004 <= height <= 1.8 and number(b["landing"], .36, length-.08*(n-1)+1e-7), "Invalid staircase")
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


def local_xy(b, point):
    x, y = b["position"]
    dx, dy = point[0]-x, point[1]-y
    c, s = cos(b["yaw"]), sin(b["yaw"])
    return c*dx+s*dy, c*dy-s*dx


def stair_at(stairs, point, radius=0):
    for b in stairs:
        x, y = local_xy(b, point)
        if abs(x) <= b["size"][0]/2-radius+1e-8 and abs(y) <= b["size"][1]/2-radius+1e-8:
            return b
    return None


def surface(stairs, point, radius=0):
    """Height of the lowest tread under a footprint of the specified radius."""
    b = stair_at(stairs, point, radius)
    if b is None:
        return 0.
    length, _, height = b["size"]
    n = b["steps"]
    x = local_xy(b, point)[0]+length/2
    k = 1+floor(max(0, x-radius)*(n-1)/(length-b["landing"])+1e-8)
    return height*min(n,k)/n


def plan(scene):
    """Enter stairs along their run. Treat side and back faces as obstacles."""
    w, d = scene["room"]
    a, b = scene["start"], scene["goal"]
    items = [o for o in scene["items"] if o["kind"] != "door" or o["closed"]]
    stairs = [o for o in items if o["kind"] == "stairs"]
    first, last = stair_at(stairs,a), stair_at(stairs,b)
    if first is None and last is None:
        return _shortest(w,d,items,a,b)

    def entry(o, point):
        if o is None:
            return point
        length, width, _ = o["size"]
        x, y = local_xy(o,point)
        if abs(y) > width/2-.125 or x > length/2-.125:
            return None
        c, s = cos(o["yaw"]), sin(o["yaw"])
        u, v = o["position"]
        t = -length/2-.32
        return [u+c*t-s*y, v+s*t+c*y]

    def free(p, q, stair):
        return (abs(p[0]) <= w/2-CLEARANCE+1e-7 and abs(p[1]) <= d/2-CLEARANCE+1e-7
                and not any(hits(p,q,footprint(o,CLEARANCE)) for o in items if o is not stair and not pushable(o)))

    start, goal = entry(first,a), entry(last,b)
    if start is None or goal is None:
        return []
    if first is last:
        return [a,b]
    if not free(start,a,first) or not free(goal,b,last):
        return []
    route = [start] if dist(start,goal)<1e-5 else _shortest(w,d,items,start,goal)
    if not route:
        return []
    if first is not None:
        route.insert(0,a)
    if last is not None:
        route.append(b)
    i=1
    while i<len(route)-1:
        p,q,r=route[i-1:i+2]
        if dist(p,q)+dist(q,r)-dist(p,r)<1e-8:
            route.pop(i)
        else:
            i+=1
    return route


def _shortest(w,d,items,start,goal):
    """Shortest path along a visibility graph of safe furniture corners."""
    boxes = [footprint(o, CLEARANCE) for o in items if not pushable(o)]
    for b in items:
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
        require(len(blob)<=MAX_RESULT,"Replay too large")
        with args.output.open("xb") as out:
            out.write(blob)
        print(result["status"],len(result["frames"]),"frames")
