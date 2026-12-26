"""Loopback integration tests using disposable stand-ins for both adapters, no GPU."""
from http.client import HTTPConnection
import json
import os
from pathlib import Path
import secrets
import sys
import tempfile
import threading
import time
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import server

ADAPTER = """
import argparse, json, os, time
from pathlib import Path
p = argparse.ArgumentParser()
p.add_argument("scene")
p.add_argument("--output")
p.add_argument("--seconds", type=int)
p.add_argument("--poses-only", action="store_true")
p.add_argument("--weights")
p.add_argument("--rigid-motion")
a = p.parse_args()
assert "PHYSIM_TOKEN" not in os.environ and Path(os.environ["TMPDIR"]) == Path.cwd()
scene = json.loads(Path(a.scene).read_bytes())
bodies = scene["bodies"]
if bodies[0]["name"] == "timeout":
    time.sleep(5)
if bodies[0]["name"] == "fail":
    raise RuntimeError("internal details")
if Path(__file__).name == "nedo_bridge.py":
    assert Path(a.weights).is_file()
    if any(b["kind"] == "rigid" and not b["fixed"] for b in bodies):
        assert json.loads(Path(a.rigid_motion).read_bytes())["scene"] == scene
else:
    assert a.poses_only == (a.output == "motion.json")
pose = [[*b["position"], 0, 0, 0, 1] for b in bodies]
Path(a.output).write_text(json.dumps(dict(schema="physim/replay/1", dt=1, frames=[pose]*(a.seconds+1), scene=scene)))
"""


def request_data(engine="arena", label=""):
    soft = dict(id="b1", name=label, kind="soft", shape="sphere", size=[1, 1, 1], color="#44bbcc",
                position=[0, 0, 1], velocity=[0, 0, 0], mass=1, friction=.3, stiffness=.5,
                restitution=.5, fixed=False)
    rigid = dict(soft, id="b2", kind="rigid", position=[2, 0, 1])
    return dict(engine=engine, seconds=4, scene=dict(schema="physim/1", gravity=9.81, bodies=[soft, rigid]))


class ServerTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        scripts = Path(folder.name)
        for filename in ("arena.py", "nedo_bridge.py"):
            (scripts / filename).write_text(ADAPTER)
        self.enterContext(patch.object(server, "HERE", scripts))
        self.token = secrets.token_urlsafe(32)
        self.enterContext(patch.dict(os.environ, PHYSIM_TOKEN=self.token))
        config = SimpleNamespace(port=0, origin=None, arena_python=sys.executable,
                                 nedo_python=sys.executable, weights=Path(__file__), timeout=3)
        self.service = server.Service(config, self.token)
        self.addCleanup(self.service.server_close)
        self.http = threading.Thread(target=self.service.serve_forever, args=(0.03,))
        self.http.start()
        self.addCleanup(self.http.join)
        self.addCleanup(self.service.shutdown)

    def call(self, path="/v1/health", method="GET", payload=None, origin=server.SITE, auth=True):
        headers = {"Content-Type": "application/json"}
        if auth:
            headers["Authorization"] = "Bearer " + self.token
        if origin:
            headers["Origin"] = origin
        client = HTTPConnection("127.0.0.1", self.service.server_port, timeout=4)
        try:
            client.request(method, path, json.dumps(payload) if payload is not None else None, headers)
            response = client.getresponse()
            raw = response.read()
            self.assertNotIn(self.token.encode(), raw)
            self.assertIn(response.getheader("Access-Control-Allow-Origin"), (None, server.SITE))
            return response.status, json.loads(raw) if raw else {}
        finally:
            client.close()

    def post(self, payload):
        code, value = self.call("/v1/jobs", "POST", payload)
        self.assertEqual(code, 202)
        return "/v1/jobs/" + value["id"]

    def finished(self, path):
        for _ in range(100):
            code, result = self.call(path)
            self.assertEqual(code, 200)
            if result["status"] not in ("queued", "running"):
                return result
            time.sleep(.04)
        self.fail("Test task did not finish")

    def test_access_and_bad_inputs(self):
        self.assertEqual(self.call(auth=False)[0], 401)
        self.assertEqual(self.call(method="OPTIONS", auth=False)[0], 204)
        for origin in ("http://tianruidai.github.io", "null", server.DEV, server.SITE + ".example.com"):
            self.assertEqual(self.call(origin=origin)[0], 403)
        self.assertEqual(self.call(origin=None), (200, {"engines": ["arena", "nedo"]}))
        bad = request_data()
        bad["scene"]["bodies"][0]["mass"] = -1
        for payload in [bad, request_data("unknown"), dict(request_data(), seconds=9),
                        dict(request_data(), executable="override"), {"scene": None}]:
            self.assertEqual(self.call("/v1/jobs", "POST", payload)[0], 400)
        self.assertEqual(self.call("/v1/jobs", "POST", {"a": "x" * server.MAX_REQUEST})[0], 413)
        self.service.engines = ["nedo"]
        self.assertEqual(self.call("/v1/jobs", "POST", request_data("nedo"))[0], 400)

    def test_both_engines_and_one_way_motion(self):
        for engine in ("arena", "nedo"):
            job = request_data(engine)
            path = self.post(job)
            self.assertEqual(self.finished(path), {"status": "done"})
            code, replay = self.call(path + "/result")
            self.assertEqual(code, 200)
            self.assertEqual(replay["scene"], job["scene"])
            self.assertEqual(len(replay["frames"]), 5)
        with patch.object(server, "TTL", 0):
            self.service.prune()
        self.assertEqual(self.call(path)[0], 404)

    def test_queue_timeout_and_failure(self):
        self.service.config.timeout = 1
        first = self.post(request_data(label="timeout"))
        second = self.post(request_data(label="fail"))
        third = self.post(request_data())
        self.assertEqual(self.call(first + "/result")[0], 409)
        self.assertEqual(self.call(third)[1]["status"], "queued")
        self.assertEqual(self.call("/v1/jobs", "POST", request_data())[0], 429)
        self.assertIn("timed out", self.finished(first)["message"])
        failure = self.finished(second)
        self.assertEqual(failure["status"], "error")
        self.assertNotIn("internal details", failure["message"])
        self.assertEqual(self.finished(third)["status"], "done")


if __name__ == "__main__":
    unittest.main()
