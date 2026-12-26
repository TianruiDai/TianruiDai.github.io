"""Optional CPU integration tests. Install duck_requirements.txt and run duck_setup.py first."""

import importlib.util
import json
import math
import unittest
from pathlib import Path

from duck_room import plan, validate
from duck_setup import cache_path, verified


def ready():
    return all(importlib.util.find_spec(n) for n in ("mujoco", "numpy", "onnxruntime")) and verified(
        cache_path()
    )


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
        self.assertTrue(1 < len(frames) <= 3600)
        self.assertEqual(run["dt"], 0.04)
        self.assertEqual(frames[0]["q"][:2], self.scene["start"])
        for f in frames:
            self.assertEqual(len(f["q"]), 22)
            self.assertAlmostEqual(math.hypot(*f["q"][3:7]), 1, places=5)
            self.assertEqual(len(f["items"]), len(self.scene["items"]))
        if run["status"] == "arrived":
            self.assertLess(math.dist(frames[-1]["q"][:2], self.scene["goal"]), 0.12)
        return run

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
