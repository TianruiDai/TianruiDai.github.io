"""Install verified Pollen Robotics Microduck assets locally, never at job time.

The upstream MJCF and policy are Apache-2.0. Upstream STL assets are CC BY-NC-SA
4.0. Read https://github.com/pollen-robotics/microduck_rl/blob/develop/LICENSE-MODELS.md
before use. No model assets are included in the DuckWalk source package.
"""

import hashlib
import io
import os
import re
import tarfile
import tempfile
import time
import urllib.request
from pathlib import Path

ROBOT = "5cb94acc14fdaeca0e0e2b20e076b18761db0aaf"
POLICY = "9a27b7ae49d1d1fadfaeb8e0a4a783514319d8dc"
ROBOT_SHA = "4887d55ffebec912aa5be465c0006ef08cecaf6de8ee364485429963ff560505"
POLICY_SHA = "ce894d30b3343036d499bfac1102bdaa58d59a21c1b58401ecb70fb6a2f63e0a"
ROBOT_URL = f"https://codeload.github.com/pollen-robotics/microduck_rl/tar.gz/{ROBOT}"
POLICY_URL = f"https://huggingface.co/pollen-robotics/microduck-policies/resolve/{POLICY}/velstand.onnx"
XML = "robot_allcollisions.xml"
NETWORK = "velstand.onnx"


def cache_path():
    base = Path(os.environ.get("PHYSIM_DUCK_CACHE", Path.home() / ".cache/physim")).expanduser()
    if not base.is_absolute():
        raise ValueError("PHYSIM_DUCK_CACHE must be an absolute path")
    return base / f"microduck-{ROBOT[:8]}-{POLICY[:8]}"


def verified(path):
    """Check exact MJCF, referenced meshes and ONNX bytes before passing to native libraries."""
    try:
        robot = (path / XML).read_bytes()
        names = sorted(
            [
                "assets/" + name.decode("ascii")
                for name in re.findall(rb'<mesh file="([a-zA-Z0-9_]+\.stl)"', robot)
            ]
            + [XML]
        )
        digest = hashlib.sha256()
        for name in names:
            digest.update(name.encode() + b"\0" + hashlib.sha256((path / name).read_bytes()).digest())
        return (
            len(names) == 40
            and digest.hexdigest() == ROBOT_SHA
            and hashlib.sha256((path / NETWORK).read_bytes()).hexdigest() == POLICY_SHA
        )
    except OSError:
        return False


def download(url, limit):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=90) as response:
                data = response.read(limit + 1)
                if not 0 < len(data) <= limit:
                    raise ValueError("Unexpected asset size")
                return data
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2**attempt)


def install():
    path = cache_path()
    if verified(path):
        return path
    if path.exists():
        raise RuntimeError(f"Cache check failed. Move {path} aside before reinstalling.")
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        staging = Path(tmp) / "assets-and-policy"
        (staging / "assets").mkdir(parents=True)
        data = download(ROBOT_URL, 32_000_000)
        prefix = f"microduck_rl-{ROBOT}/"
        folder = prefix + "src/mjlab_microduck/robot/microduck/"
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
            robot = archive.extractfile(folder + XML).read(100_000)
            (staging / XML).write_bytes(robot)
            # Read strictly named members only. No untrusted archive paths, symlinks or code.
            for item in re.findall(rb'<mesh file="([a-zA-Z0-9_]+\.stl)"', robot):
                name = "assets/" + item.decode("ascii")
                entry = archive.getmember(folder + name)
                if not entry.isfile() or entry.size > 10_000_000:
                    raise ValueError("Bad mesh member")
                (staging / name).write_bytes(archive.extractfile(entry).read())
            for name in ("LICENSE", "LICENSE-MODELS.md"):
                (staging / name).write_bytes(archive.extractfile(prefix + name).read(32_000))
        (staging / NETWORK).write_bytes(download(POLICY_URL, 2_000_000))
        if not verified(staging):
            raise ValueError("Downloaded content does not match pinned Microduck files")
        staging.rename(path)
    return path


if __name__ == "__main__":
    print("Pollen Robotics · MJCF + policy Apache-2.0 · STL CC BY-NC-SA 4.0", flush=True)
    print("Ready:", install())
