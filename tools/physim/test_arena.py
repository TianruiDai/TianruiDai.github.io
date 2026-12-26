"""CPU tests for material conversion and replay geometry. No Isaac runtime needed."""
import math
import unittest

from arena import boundary, closest_pose, properties

try:
    import numpy as np
    from scipy.spatial.transform import Rotation
except ImportError:
    np = None


class MaterialTest(unittest.TestCase):
    def test_mappings(self):
        body = dict(kind="soft", shape="sphere", size=[2, 2, 2], stiffness=0,
                    mass=4 * math.pi / 3, friction=0.2, restitution=0.8)
        self.assertAlmostEqual(properties(body)["density"], 1.0)
        self.assertEqual(properties(body)["youngs_modulus"], 1000)
        self.assertNotIn("restitution", properties(body))
        body.update(shape="box", mass=8, stiffness=1)
        self.assertEqual(properties(body)["density"], 1.0)
        self.assertEqual(properties(body)["youngs_modulus"], 1e6)
        body.update(kind="rigid")
        self.assertEqual(properties(body), dict(static_friction=0.2, dynamic_friction=0.2, restitution=0.8))


@unittest.skipIf(np is None, "requires NumPy and SciPy from the Arena environment")
class GeometryTest(unittest.TestCase):
    def setUp(self):
        self.nodes = np.array([[0., 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]])

    def test_surface_removes_shared_face(self):
        keys, faces = boundary(self.nodes, np.array([[0, 1, 2, 3], [0, 2, 1, 4]]))
        self.assertEqual(len(faces), 18)
        for i, j, k in np.array(faces).reshape(-1, 3):
            a, b, c = self.nodes[keys[[i, j, k]]]
            self.assertLess(np.dot(np.cross(b - a, c - a), self.nodes.mean(0) - a), 0)

    def test_fit_with_noncentral_mesh(self):
        origin = [0.1, 0.2, 0.3]
        r = Rotation.from_rotvec([0.7, -1.4, 0.8])
        moved = r.apply(self.nodes - origin) + [2, 3, 4]
        pose = closest_pose(self.nodes, moved, origin)
        np.testing.assert_allclose(pose[:3], [2, 3, 4])
        np.testing.assert_allclose(Rotation.from_quat(pose[3:]).as_matrix(), r.as_matrix())


if __name__ == "__main__":
    unittest.main()
