"""Single-worker loopback service for DuckWalk. See MICRODUCK.md."""
import argparse
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import queue
import re
import secrets
import signal
import subprocess
import sys
import tempfile
import threading
import time

from duck_room import MAX_FRAMES, MAX_RESULT, validate as validate_duck, plan as duck_path

HERE = Path(__file__).resolve().parent
SITE = "https://tianruidai.github.io"
DEV = "http://127.0.0.1:8998"
MAX_REQUEST = 131072
HISTORY, TTL = 4, 900
JOB_PATH = re.compile(r"/v1/jobs/([a-f0-9]{32})(/result)?")


def run_stage(cmd, name, folder, deadline, stop):
    # No shell, no client-specified paths, no inherited service key or Python path.
    if stop.is_set() or time.monotonic() > deadline:
        raise RuntimeError(f"{name} stopped or timed out")
    env = {k: v for k, v in os.environ.items() if k not in ("PHYSIM_TOKEN", "PYTHONPATH", "PYTHONHOME")}
    env.update(TMPDIR=folder, TEMP=folder, TMP=folder)
    with subprocess.Popen(cmd, cwd=folder, env=env, start_new_session=os.name == "posix", stdin=subprocess.DEVNULL,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) as child:
        try:
            while child.poll() is None:
                if stop.wait(0.2) or time.monotonic() > deadline:
                    raise RuntimeError(f"{name} stopped or timed out")
        finally:
            if child.poll() is None:
                try:
                    if os.name == "posix":
                        os.killpg(child.pid, signal.SIGKILL)
                    else:
                        child.kill()
                except ProcessLookupError:
                    pass
        if child.returncode:
            raise RuntimeError(f"{name} failed (exit {child.returncode}). Check the adapter in its Python environment.")


def compute(config, engine, scene, seconds, stop):
    deadline = time.monotonic() + config.timeout
    with tempfile.TemporaryDirectory(prefix="physim-") as folder:
        root = Path(folder)
        (root / "scene.json").write_text(json.dumps(scene), encoding="utf-8")
        common = ["scene.json", "--seconds", str(seconds)]
        moving = any(b["kind"] == "rigid" and not b["fixed"] for b in scene.get("bodies", []))
        if engine == "duck":
            cmd = [config.duck_python, "-B", HERE / "duck_room.py", "scene.json", "--output", "replay.json"]
            run_stage(cmd, "MicroDuck", folder, deadline, stop)
        elif engine == "arena" or moving:
            output = "replay.json" if engine == "arena" else "motion.json"
            cmd = [config.arena_python, "-B", HERE / "arena.py", *common, "--output", output]
            if engine != "arena":
                cmd.append("--poses-only")
            run_stage(cmd, "Arena", folder, deadline, stop)
        if engine == "nedo":
            cmd = [config.nedo_python, "-B", HERE / "nedo_bridge.py", *common,
                   "--weights", config.weights, "--output", "replay.json"]
            if moving:
                cmd.extend(["--rigid-motion", "motion.json"])
            run_stage(cmd, "NeDO", folder, deadline, stop)
        path = root / "replay.json"
        byte_limit = MAX_RESULT if engine == "duck" else 25_000_000
        frame_limit = MAX_FRAMES if engine == "duck" else 7200
        if path.is_symlink() or not path.is_file() or not 0 < path.stat().st_size <= byte_limit:
            raise RuntimeError("Missing or oversized replay")
        raw = path.read_bytes()
        replay = json.loads(raw)
        expected = "physim/duck/replay/1" if engine == "duck" else "physim/replay/1"
        if (replay.get("schema") != expected or replay.get("scene") != scene
                or not 2 <= len(replay["frames"]) <= frame_limit or not 0.001 <= replay["dt"] <= 1):
            raise RuntimeError("Unexpected replay format")
        return raw


class Service(ThreadingHTTPServer):
    """One worker, up to two waiting jobs, and a short in-memory result cache."""
    daemon_threads = True

    def __init__(self, config, token):
        super().__init__(("127.0.0.1", config.port), Handler)
        self.config = config
        self.auth = ("Bearer " + token).encode()
        self.origins = {SITE} | ({DEV} if config.origin == DEV else set())
        self.engines = [k for k in ("arena", "nedo", "duck") if getattr(config, k + "_python", None)]
        self.jobs = {}
        self.pending = queue.Queue(maxsize=3)
        self.lock = threading.Lock()
        self.slots = threading.BoundedSemaphore(8)
        self.stop = threading.Event()
        self.worker = threading.Thread(target=self.work)
        self.worker.start()

    def process_request(self, sock, addr):
        if not self.slots.acquire(False):
            self.shutdown_request(sock)
            return
        sock.settimeout(10)
        super().process_request(sock, addr)

    def process_request_thread(self, sock, addr):
        try:
            super().process_request_thread(sock, addr)
        finally:
            self.slots.release()

    def submit(self, engine, scene, seconds):
        with self.lock:
            if self.stop.is_set() or sum(entry[2] is None for entry in self.jobs.values()) >= 3:
                return None
            key = secrets.token_hex(16)
            self.jobs[key] = ("queued", None, None)
            self.pending.put_nowait((key, engine, scene, seconds))
            return key

    def prune(self):
        with self.lock:
            finished = [k for k, entry in self.jobs.items() if entry[2] is not None]
            cutoff = time.monotonic() - TTL
            for key in finished:
                if key not in finished[-HISTORY:] or self.jobs[key][2] < cutoff:
                    del self.jobs[key]

    def work(self):
        while not self.stop.is_set():
            self.prune()
            try:
                key, engine, scene, seconds = self.pending.get(timeout=0.5)
            except queue.Empty:
                continue
            with self.lock:
                self.jobs[key] = ("running", None, None)
            label = "MicroDuck" if engine == "duck" else f"{engine} {seconds}s"
            print(f"{label}: running", file=sys.stderr, flush=True)
            try:
                result = compute(self.config, engine, scene, seconds, self.stop)
                status = "done"
            except RuntimeError as error:
                status, result = "error", str(error)
            except Exception:
                status, result = "error", "Failed to start the adapter or read its replay"
            with self.lock:
                self.jobs[key] = (status, result, time.monotonic())
            print(f"{label}: {result if status == 'error' else 'done'}", file=sys.stderr, flush=True)
            self.pending.task_done()

    def server_close(self):
        if hasattr(self, "stop"):
            self.stop.set()
            self.worker.join()
        super().server_close()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass  # Never log request lines, payloads or authentication material.

    def reply(self, code, payload=None):
        raw = payload if isinstance(payload, bytes) else json.dumps(payload).encode() if payload else b""
        self.send_response(code)
        origin = self.headers.get("Origin")
        if origin in self.server.origins:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            if code == 204:
                self.send_header("Access-Control-Allow-Methods", "GET, POST")
                self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
                self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        if raw:
            self.wfile.write(raw)

    def fail(self, code, message):
        self.reply(code, {"message": message})

    def dispatch(self):
        origin = self.headers.get("Origin")
        port = self.server.server_port
        if (self.headers.get("Host") not in {f"127.0.0.1:{port}", f"localhost:{port}"}
                or origin is not None and origin not in self.server.origins):
            return self.fail(403, "Origin or host refused")
        if self.command == "OPTIONS" and origin:
            return self.reply(204)
        auth = self.headers.get("Authorization", "").encode("latin1")
        if not hmac.compare_digest(auth, self.server.auth):
            return self.fail(401, "Invalid service token")
        if self.command == "GET":
            if self.path == "/v1/health":
                return self.reply(200, {"engines": self.server.engines})
            match = JOB_PATH.fullmatch(self.path)
            if match:
                with self.server.lock:
                    job = self.server.jobs.get(match[1])
                if not job:
                    return self.fail(404, "Unknown or expired job")
                status, payload, _ = job
                if match[2]:
                    if status != "done":
                        return self.fail(409, "Result not available")
                    return self.reply(200, payload)
                return self.reply(200, {"status": status, **({"message": payload} if status == "error" else {})})
        if self.command != "POST" or self.path != "/v1/jobs":
            return self.fail(404, "Unknown route")
        if self.headers.get_content_type() != "application/json":
            return self.fail(415, "Expected application/json")
        size = self.headers.get("Content-Length", "")
        if "Transfer-Encoding" in self.headers or not re.fullmatch(r"[0-9]{1,7}", size) or int(size) > MAX_REQUEST:
            return self.fail(413, "Invalid request length")
        try:
            data = json.loads(self.rfile.read(int(size)).decode("utf-8"))
            if not isinstance(data, dict) or data.keys() - {"engine", "seconds", "scene"}:
                raise ValueError
            engine = data["engine"]
            seconds = data.get("seconds", 4)
            if engine not in self.server.engines or type(seconds) is not int or not 1 <= seconds <= 8:
                raise ValueError
            if engine == "duck":
                scene = validate_duck(data["scene"])
            else:
                # The optional solvers and their validator only ship in the source tree.
                from scene import validate
                scene = validate(data["scene"])
        except (KeyError, TypeError, ValueError, OverflowError, RecursionError):
            return self.fail(400, "Invalid scene, engine or duration")
        if engine == "duck" and not duck_path(scene):
            return self.fail(422, "No clear route")
        bodies = scene.get("bodies", [])
        if not bodies and engine != "duck":
            return self.fail(400, "Add at least one body")
        if engine == "nedo":
            if not any(b["kind"] == "soft" for b in bodies):
                return self.fail(400, "NeDO requires a soft body")
            if "arena" not in self.server.engines and any(b["kind"] == "rigid" and not b["fixed"] for b in bodies):
                return self.fail(400, "Moving rigid bodies require Arena")
        key = self.server.submit(engine, scene, seconds)
        if key is None:
            return self.fail(429, "Simulation queue full")
        self.reply(202, {"id": key})

    do_OPTIONS = do_POST = do_GET = dispatch


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--duck-python", type=Path)
    parser.set_defaults(arena_python=None, nedo_python=None, weights=None)
    if (HERE / "scene.py").is_file():
        parser.add_argument("--arena-python", type=Path)
        parser.add_argument("--nedo-python", type=Path)
        parser.add_argument("--weights", type=Path)
    parser.add_argument("--origin", choices=[DEV])
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--timeout", type=int, default=900)
    config = parser.parse_args()
    if os.name != "posix" and (config.arena_python or config.nedo_python):
        parser.error("Arena and NeDO adapters require a POSIX host")
    if not 1 <= config.port <= 65535 or not 1 <= config.timeout <= 3600:
        parser.error("Requires a valid port, and a 1–3600 second timeout")
    if bool(config.nedo_python) != bool(config.weights):
        parser.error("--nedo-python and --weights must be set together")
    for name in ("duck_python", "arena_python", "nedo_python", "weights"):
        path = getattr(config, name)
        if path:
            # Keep virtual-environment interpreter symlinks intact.
            path = path.expanduser().absolute()
            if not path.is_file() or not os.access(path, os.R_OK if name == "weights" else os.X_OK):
                parser.error(f"Invalid {name} path")
            setattr(config, name, path)
    supplied = os.environ.pop("PHYSIM_TOKEN", None)
    token = supplied if supplied is not None else secrets.token_urlsafe(32)
    if not re.fullmatch(r"[!-~]{24,256}", token):
        parser.error("PHYSIM_TOKEN must be 24–256 printable ASCII characters without spaces")
    with Service(config, token) as server:
        signal.signal(signal.SIGTERM, signal.default_int_handler)
        print(f"DuckWalk http://127.0.0.1:{config.port}   engines: {', '.join(server.engines) or 'none'}", flush=True)
        if supplied is None:
            print("Session token:", token, flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
