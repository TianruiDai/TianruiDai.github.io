"""Optional CPU integration tests. Install duck_requirements.txt and run duck_setup.py first."""

import importlib.util
import json
import math
import unittest
from pathlib import Path

from duck_room import MAX_FRAMES, MAX_RESULT, plan, surface, validate
from duck_setup import cache_path, verified


def ready():
    return all(importlib.util.find_spec(n) for n in ("mujoco", "numpy", "onnxruntime")) and verified(
        cache_path()
    )


def stair_scene():
    stair = dict(id="f1", kind="stairs", fixed=True, position=[0, 0], size=[1.4, 1.2, .04],
                 color="#cf9964", yaw=0, mass=200, friction=.9, restitution=0, steps=4, landing=.8)
    return dict(schema="physim/duck/1", room=[4.6, 3.4], start=[-1.5, 0], goal=[.28, 0],
                items=[stair], speed=.30, floorFriction=.9)


def doorway(closed=False):
    return dict(id="f2", kind="door", fixed=True, position=[-1.11, 0], size=[1.1, .12, .78],
                color="#659689", yaw=math.pi/2, mass=200, friction=.9, restitution=0, closed=closed)


class HomeTest(unittest.TestCase):
    def test_dimensions_and_limits(self):
        self.assertEqual((MAX_FRAMES, MAX_RESULT), (6000, 80_000_000))
        items = [dict(doorway(), id=f"f{i+1}", position=[i%12-5.5, 2*(i//12)-5]) for i in range(72)]
        s = dict(stair_scene(), room=[24,24], items=items, start=[-11,0], goal=[11,0])
        self.assertEqual(plan(validate(s)), [s["start"], s["goal"]])
        for fields in (dict(room=[24.1,24]), dict(items=items+[dict(doorway(), id="f73", position=[8,8])])):
            with self.assertRaises(ValueError):
                validate(dict(s, **fields))
        stair = stair_scene()["items"][0]
        for bad in (dict(stair, fixed=False), dict(stair, steps=13), dict(stair, steps=1),
                    dict(stair, landing=1.35), dict(stair, landing=.2), dict(doorway(), closed=1)):
            with self.assertRaises(ValueError):
                validate(dict(s, items=[bad]))

    def test_low_end_and_side_clearance(self):
        s = stair_scene()
        self.assertEqual(plan(validate(s)), [s["start"], s["goal"]])
        s["start"] = [-1.5, .7]
        self.assertEqual(plan(validate(s)), [s["start"], [-1.02,0], s["goal"]])
        s["items"].append(doorway())
        self.assertTrue(plan(validate(s)))
        s["items"][1]["closed"] = True
        self.assertEqual(plan(validate(s)), [])
        s["items"].pop()
        self.assertEqual(plan(validate(dict(s, goal=[.28,.5]))), [])
        s["items"][0]["yaw"] = math.pi/2
        s.update(start=[0,-1.5], goal=[0,.28])
        self.assertEqual(plan(validate(s)), [s["start"], s["goal"]])
        for y, h in ((-.8,0),(-.6,.01),(-.4,.02),(-.2,.03),(.28,.04)):
            self.assertAlmostEqual(surface(s["items"], [0,y]), h)


@unittest.skipUnless(ready(), "requires the local MicroDuck environment and verified policy")
class WalkingTest(unittest.TestCase):
    def setUp(self):
        self.scene = json.loads(Path(__file__).with_name("living.json").read_bytes())

    def solve(self):
        from duck_walk import simulate

        route = plan(validate(self.scene))
        self.assertTrue(route)
        run = simulate(self.scene, route)
        frames = run["frames"]
        self.assertTrue(1 < len(frames) <= MAX_FRAMES)
        self.assertEqual(run["dt"], 0.04)
        self.assertEqual(frames[0]["q"][:2], self.scene["start"])
        for f in frames:
            self.assertEqual(len(f["q"]), 22)
            self.assertAlmostEqual(math.hypot(*f["q"][3:7]), 1, places=5)
            self.assertEqual(len(f["items"]), len(self.scene["items"]))
        if run["status"] == "arrived":
            self.assertLess(math.dist(frames[-1]["q"][:2], self.scene["goal"]), 0.12)
        return run

    def test_landings_and_open_door(self):
        self.scene = stair_scene()
        self.scene["items"].append(doorway())
        for reverse in (False,True):
            if reverse:
                self.scene["start"], self.scene["goal"] = self.scene["goal"], self.scene["start"]
            run = self.solve()
            self.assertEqual(run["status"], "arrived")
            frames = run["frames"]
            self.assertAlmostEqual(frames[0]["q"][2], .16 if reverse else .12)
            self.assertAlmostEqual(frames[-1]["q"][2], .116 if reverse else .156, delta=.01)
            self.assertEqual({key for f in frames for key in f["contacts"]}, {"f1"})

    def test_stairs_can_block_or_trip_the_robot(self):
        self.scene = stair_scene()
        stair = self.scene["items"][0]
        stair["size"][2] = .08
        run = self.solve()
        self.assertEqual(run["status"], "fallen")
        self.assertAlmostEqual((len(run["frames"])-1-run["fallFrame"])*run["dt"], 1.2)
        stair["size"][2] = .4
        self.assertEqual(self.solve()["status"], "blocked")

    def test_walk_kicks_ball(self):
        run = self.solve()
        self.assertEqual(run["status"], "arrived")
        frames = run["frames"]
        i, ball = next((i, b) for i, b in enumerate(self.scene["items"]) if b["kind"] == "ball")
        first = next(n for n, f in enumerate(frames) if ball["id"] in f["contacts"])
        self.assertGreater(first, 10)
        for f in frames[:first]:
            self.assertLess(math.dist(f["items"][i][:3], [*ball["position"], ball["size"][2] / 2]), 0.002)
        self.assertGreater(math.dist(frames[-1]["items"][i][:2], ball["position"]), 0.1)
        self.assertGreater(max(abs(f["q"][10] - frames[0]["q"][10]) for f in frames), 0.05)

    def test_detour_around_wall(self):
        wall = dict(self.scene["items"][0], kind="wall", size=[0.1, 1, 0.6], fixed=True, position=[0, -0.8])
        self.scene["items"] = [wall]
        run = self.solve()
        self.assertGreater(len(run["path"]), 2)
        self.assertEqual(run["status"], "arrived")
        self.assertFalse(any(f["contacts"] for f in run["frames"]))

    def test_extreme_materials_do_not_launch_resting_props(self):
        ball = next(b for b in self.scene["items"] if b["kind"] == "ball")
        ball["position"] = [-0.4, -1.6]
        for floor, friction in ((0.05, 1.5), (1.5, 0), (0.9, 1e-6)):
            with self.subTest(floor=floor, friction=friction):
                self.scene["floorFriction"] = floor
                props = self.scene["items"]
                for b in props:
                    b.update(friction=friction, restitution=1)
                run = self.solve()
                for frame in run["frames"]:
                    for pose, obj in zip(frame["items"], props):
                        self.assertLess(abs(pose[2] - obj["size"][2] / 2), 0.003)
                if floor == 0.05:
                    self.assertIn(run["status"], ("blocked", "fallen", "timeout"))


if __name__ == "__main__":
    unittest.main()
