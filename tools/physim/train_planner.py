"""Generate reproducible room pairs, evaluate with MicroDuck, fit a path ranker.

Run from the repository after npm ci and duck_setup.py. No network calls.
"""
import argparse
import json
import math
import random
import subprocess
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from duck_room import CLEARANCE, footprint, hits, plan, pushable, validate
from duck_walk import simulate

ROOT = Path(__file__).resolve().parents[2]
SOURCES = ROOT / "app" / "physim" / "room"
WEIGHTS = SOURCES / "ranking.json"
SEED = 28374


def examples(count):
    """Independent procedurally generated layouts; the four UI presets are excluded."""
    rng = random.Random(SEED)
    base = json.loads(Path(__file__).with_name("living.json").read_text())
    for j in range(count):
        while True:
            x = rng.uniform(0.88, 1.75)
            y = rng.uniform(-0.45, 0.45)
            start, goal = [-x, y], [x, rng.uniform(-0.45, 0.45)]
            room = dict(base, start=start, goal=goal, items=[], speed=rng.uniform(0.14, 0.3),
                        floorFriction=rng.uniform(0.3, 1.25))
            if j % 3:
                # Light object directly on, or slightly off, the nominal path.
                offset = rng.uniform(-0.22, 0.22)
                height = rng.uniform(0.065, 0.215)
                o = dict(base["items"][-1], id="f1", position=[offset, (y+goal[1])/2+rng.uniform(-0.15, 0.15)],
                         size=[height]*3, kind=rng.choice(["ball", "crate"]), mass=rng.uniform(0.02, 0.275),
                         friction=rng.uniform(0.08, 1.3), yaw=rng.uniform(-0.78, 0.78))
                room["items"].append(o)
            if not j % 3 or j % 4 == 0:
                # For some paths the wall and light object both influence the turn.
                xwall = rng.choice([-0.48, 0.48]) if room["items"] else rng.uniform(-0.35, 0.35)
                wall = dict(base["items"][0], id="f2", kind="wall", position=[xwall, rng.uniform(-0.38, 0.38)],
                            size=[rng.uniform(0.07, 0.3), rng.uniform(0.44, 1.8), 0.9],
                            yaw=rng.uniform(-0.72, 0.72))
                room["items"].append(wall)
            if j % 5 == 0:
                side = rng.choice([-1, 1])
                room["items"].append(dict(base["items"][0], id="f3", size=[rng.uniform(0.42,1.5),0.43,0.68],
                                          position=[rng.uniform(-0.5,0.5),side*rng.uniform(0.72,1.3)]))
            try:
                if plan(validate(room)):
                    yield room
                    break
            except ValueError:
                pass


def evaluate(row):
    room_index, room, path, features = row
    # Independently check the browser geometry and endpoint contract before simulation.
    if not 2 <= len(path) <= 130 or path[0] != room["start"] or path[-1] != room["goal"]:
        raise ValueError(f"Bad route endpoints in room {room_index}")
    for point in path:
        if any(abs(v) > side/2-CLEARANCE+1e-7 for v, side in zip(point, room["room"])):
            raise ValueError(f"Path outside room {room_index}")
    obstacles = [footprint(b, CLEARANCE) for b in room["items"] if not pushable(b)]
    if any(hits(a, b, box) for a, b in zip(path, path[1:]) for box in obstacles):
        raise ValueError(f"Obstructed route in room {room_index}")
    replay = simulate(room, path)
    frames = replay["frames"]
    contacts = {key for frame in frames for key in frame["contacts"]}
    elapsed = (len(frames)-1)*replay["dt"]
    failed = replay["status"] != "arrived"
    # One unwanted collision is worth 6 s. Penalize unsuccessful stops by 36 s.
    cost = elapsed + 6*len(contacts) + (36 if failed else 0)
    return dict(room=room_index, path=path, x=features, cost=cost, time=elapsed,
                status=replay["status"], hits=len(contacts))


def candidates(rooms):
    # Compile the exact production feature extractor in memory to avoid drift.
    code = """
        const ts=require('typescript'),fs=require('node:fs');
        require.extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),
            {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,file);
        const {routes}=require('./app/physim/room/planner.ts');
        const rooms=JSON.parse(fs.readFileSync(0,'utf8'));
        console.log(JSON.stringify(rooms.map(s=>routes(s))));
    """
    return json.loads(subprocess.check_output(["node", "-e", code], input=json.dumps(rooms), cwd=ROOT, text=True))


def fit(grouped):
    import numpy as np
    # Non-negative ridge regression on within-room differences, with every
    # scene contributing equal total squared error irrespective of path count.
    matrix, targets = [], []
    for group in grouped:
        scale = 1/math.sqrt(max(1,len(group)*(len(group)-1)/2))
        for i, a in enumerate(group):
            for b in group[:i]:
                matrix.append((np.array(a["x"])-np.array(b["x"]))*scale)
                targets.append((a["cost"]-b["cost"])*scale)
    if not matrix:
        raise ValueError("Training needs multiple paths in at least one room")
    x, y = np.asarray(matrix), np.asarray(targets)
    w = np.zeros(x.shape[1])
    h = x.T @ x + 0.8*np.eye(len(w))
    g = x.T @ y
    for _ in range(2000):
        old = w.copy()
        for j in range(len(w)):
            w[j] = max(0, w[j]+(g[j]-h[j]@w)/h[j,j])
        if np.max(np.abs(w-old)) < 1e-10:
            break
    return [round(float(t), 7) for t in w]


def report(test, weights):
    def score(row):
        return sum(f*w for f, w in zip(row["x"], weights))
    for title, chosen in [("shortest", [g[0] for g in test]), ("ranked", [min(g,key=score) for g in test])]:
        print(title, len(chosen), "rooms,", sum(t["status"]=="arrived" for t in chosen), "arrivals,",
              sum(t["hits"]>0 for t in chosen), "with contact,",
              round(sum(t["time"] for t in chosen)/len(chosen), 3), "mean walk seconds,",
              round(sum(t["cost"] for t in chosen)/len(chosen), 3), "mean cost")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("output", type=Path, help="New local training log (JSONL)")
    p.add_argument("--jobs", type=int, default=3, choices=range(1, 5))
    p.add_argument("--rooms", type=int, default=168)
    p.add_argument("--save", action="store_true", help="Write the fitted weights to ranking.json")
    args = p.parse_args()
    if args.rooms < 4:
        p.error("At least four rooms are needed")
    rooms = list(examples(args.rooms))
    variants = candidates(rooms)
    if any(not group for group in variants):
        raise ValueError("Lost a feasible route")
    jobs = [(i, rooms[i], c["path"], c["x"]) for i, group in enumerate(variants) for c in group]
    groups = [[] for _ in rooms]
    print(len(jobs), "paths", flush=True)
    with args.output.open("x") as log, ProcessPoolExecutor(args.jobs) as pool:
        for i, row in enumerate(pool.map(evaluate, jobs)):
            groups[row["room"]].append(row)
            print(json.dumps(row, separators=(",", ":")), file=log, flush=True)
            if i%60 == 0:
                print(i+1, "paths complete", flush=True)
    split = len(rooms)*3//4
    train, test = groups[:split], groups[split:]
    weights = fit(train)
    print("Training runs", sum(map(len, train)), "weights", weights)
    report(test, weights)
    if args.save:
        WEIGHTS.write_text(json.dumps(weights)+"\n")


if __name__ == "__main__":
    main()
