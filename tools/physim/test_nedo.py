"""CPU-only mesh, prescribed boundary and replay tests. No checkpoint required."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

try:
    import numpy as np
    from scipy.spatial.transform import Rotation
except ImportError:
    np = None
else:
    from nedo_bridge import Boundaries, load_motion, replay, solid, y_up, z_up


@unittest.skipIf(np is None, "requires NumPy and SciPy")
class BridgeTest(unittest.TestCase):
    def setUp(self):
        self.soft = dict(id="b1", kind="soft", shape="box", size=[1, 2, .5], mass=1,
                         position=[1, -1, 2], velocity=[0, 0, 0], name="", color="#24ae84",
                         friction=.3, restitution=.1, stiffness=.4, fixed=False)
        self.rigid = dict(self.soft, id="b2", kind="rigid", position=[-2, 1, 1])
        self.scene = dict(schema="physim/1", gravity=9.81, bodies=[self.soft, self.rigid])

    def test_mesh_is_closed_and_oriented(self):
        for body in (self.soft, dict(self.soft, shape="sphere", size=[1, 1, 1])):
            s = solid(body)
            corners = s.xyz[s.tets]
            self.assertTrue(np.all(np.linalg.det(corners[:, 1:] - corners[:, :1]) > 0))
            self.assertTrue(np.all(np.linalg.det((s.xyz - body["position"])[s.faces]) > 0))
            faces = np.vstack([np.delete(s.tets, i, axis=1) for i in range(4)])
            keys, counts = np.unique(np.sort(faces), axis=0, return_counts=True)
            self.assertEqual(counts.max(), 2)
            self.assertEqual(set(map(tuple, keys[counts == 1])), set(map(tuple, np.sort(s.faces))))
            np.testing.assert_allclose(s.weights @ s.xyz, body["position"])
            np.testing.assert_allclose(z_up(y_up(s.xyz)), s.xyz)
        self.assertAlmostEqual(solid(self.soft).volume, 1)

    def test_one_way_replay(self):
        a = [*self.soft["position"], 0, 0, 0, 1]
        b = [*self.rigid["position"], 0, 0, 0, 1]
        c = [-1, 1, 1, 0, 0, 1, 0]
        track = dict(schema="physim/replay/1", scene=self.scene, dt=1., frames=[[a, b], [a, c]])
        with TemporaryDirectory() as temp:
            path = Path(temp) / "source.json"
            path.write_text(json.dumps(track))
            paths = load_motion(path, self.scene, 1)
            with self.assertRaises(ValueError):
                load_motion(path, self.scene, 2)
            with self.assertRaises(ValueError):
                load_motion(path, dict(self.scene, gravity=10), 1)
        self.assertEqual(list(paths), ["b2"])
        self.assertAlmostEqual(paths["b2"][150, 0], -1.5)
        self.assertAlmostEqual(Rotation.from_quat(paths["b2"][150, 3:]).magnitude(), np.pi/2)
        boundary = Boundaries(self.scene, paths)
        s = solid(self.soft)
        output = replay(self.scene, [s], boundary, (s.xyz for _ in range(31)))
        self.assertEqual(output["frames"][-1][1], c)
        self.assertEqual(len(output["meshes"]["b1"]["vertices"][-1]), 98 * 3)


if __name__ == "__main__":
    unittest.main()
