"""Give static mirrors the same output that the Pages job will publish."""
import hashlib
import json
import os
from pathlib import Path
import zipfile
import subprocess


def package(root):
    dest = root / "site-sync"
    if dest.exists() or dest.is_symlink():
        raise FileExistsError(f"Reserved release directory: {dest}")
    if not (root / "index.html").is_file():
        raise FileNotFoundError("Missing Next.js export")
    # Distribute only the public adapter source, tests, docs and initial scenes.
    source = Path(__file__).resolve().parents[2] / "tools" / "physim"
    names = ("README.md", "SERVER.md", "ARENA.md", "NEDO.md",
             "MICRODUCK.md", "duck_room.py", "duck_walk.py", "duck_setup.py",
             "duck_requirements.txt", "living.json", "test_duck_walk.py",
             "start-duck.sh", "start-duck.cmd",
             "scene.py", "arena.py", "nedo_bridge.py", "server.py",
             "test_server.py", "test_arena.py", "test_nedo.py", "mixed.json", "soft.json")
    with zipfile.ZipFile(root / "physim-backend.zip", "w", compression=zipfile.ZIP_DEFLATED) as tools:
        for name in names:
            tools.write(source / name, "physim-backend/" + name)
    # A Pages-only release must never advertise an update to static mirrors.
    if os.environ.get("PHYSIM_PAGES_ONLY") == "1" or "[pages-only]" in subprocess.check_output(
            ["git", "log", "-1", "--format=%B", os.environ["GITHUB_SHA"]], text=True):
        print("Pages only. No mirror manifest or mirror bundle for this release.")
        return
    files = []
    for path in sorted(root.rglob("*")):
        rel = path.relative_to(root)
        if any(part.startswith(".") for part in rel.parts):
            continue
        if path.is_symlink():
            raise ValueError(f"Expected static files only: {rel}")
        if path.is_file():
            files.append(rel)

    dest.mkdir()
    tmp = dest / "bundle.zip"
    with zipfile.ZipFile(tmp, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for rel in files:
            archive.write(root / rel, rel.as_posix())
    with tmp.open("rb") as stream:
        hasher = hashlib.sha256()
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            hasher.update(block)
        digest = hasher.hexdigest()
    bundle = dest / f"{digest}.zip"
    tmp.rename(bundle)
    manifest = {
        "schema": 1,
        "repository": os.environ["GITHUB_REPOSITORY"],
        "commit": os.environ["GITHUB_SHA"],
        "run": int(os.environ["GITHUB_RUN_NUMBER"]),
        "attempt": int(os.environ["GITHUB_RUN_ATTEMPT"]),
        "sha256": digest,
        "bytes": bundle.stat().st_size,
        "files": len(files),
    }
    (dest / "latest.json").write_text(json.dumps(manifest) + "\n", encoding="utf-8")
    print(f"Packaged {len(files)} public files as {bundle.name}")


if __name__ == "__main__":
    package(Path("out"))
