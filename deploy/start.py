"""Container entrypoint: ensures official GRID starter subset and warms cache before serving."""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

GRID_REPO_URL = "https://github.com/cloud9esports/stl-hackathon-2026-grid-starter.git"
SUBSET_FILE = Path(__file__).resolve().parent / "series_subset.txt"


def _sparse_paths() -> list[str]:
    """Return sparse-checkout paths covering metadata and the 28-series demo subset."""
    paths = [
        "/README.md",
        "/LICENSE.md",
        "/meta/",
        "/val/series.csv",
        "/val-ability-supplements/README.md",
    ]
    for raw in SUBSET_FILE.read_text(encoding="utf-8").splitlines():
        sid = raw.strip()
        if sid:
            paths.append(f"/val/events_{sid}_grid.jsonl.zst")
            paths.append(f"/val-ability-supplements/{sid}.jsonl.zst")
    return paths


def ensure_dataset() -> Path:
    """Ensure STL_DATA_DIR holds metadata and local series feeds via shallow sparse clone."""
    from backend.config import get_data_dir

    data_dir = get_data_dir()
    if (data_dir / "meta" / "teams.csv").exists() and any((data_dir / "val").glob("events_*_grid.jsonl.zst")):
        print(f"[boot] Using existing dataset directory: {data_dir}")
        return data_dir

    target = Path(os.environ.get("STL_DATA_DIR") or "/tmp/stl-hackathon-2026-grid-starter")
    os.environ["STL_DATA_DIR"] = str(target)

    if (target / "meta" / "teams.csv").exists() and any((target / "val").glob("events_*_grid.jsonl.zst")):
        print(f"[boot] Using cached container dataset: {target}")
        return target

    if target.exists():
        shutil.rmtree(target, ignore_errors=True)

    print(f"[boot] Fetching official GRID subset into {target}...")
    subprocess.run(
        [
            "git",
            "clone",
            "--depth",
            "1",
            "--filter=blob:none",
            "--no-checkout",
            GRID_REPO_URL,
            str(target),
        ],
        check=True,
    )
    subprocess.run(
        ["git", "-C", str(target), "sparse-checkout", "set", "--no-cone", "--stdin"],
        input="\n".join(_sparse_paths()) + "\n",
        text=True,
        check=True,
    )
    subprocess.run(["git", "-C", str(target), "checkout"], check=True)
    print(f"[boot] Official GRID subset ready at {target}")
    return target


def prewarm_cache() -> None:
    """Pre-parse available series in parallel so dashboard API calls respond instantly."""
    from backend.ingest import MetadataIndex, load_series_batch

    idx = MetadataIndex()
    sids = sorted(idx.local_series_ids)
    if not sids:
        print("[boot] Warning: no local series found after dataset setup.")
        return
    print(f"[boot] Prewarming {len(sids)} series into .cache...")
    load_series_batch(sids, idx, max_workers=4)
    print(f"[boot] Cache warm for {len(sids)} series.")


def main() -> None:
    """Bootstrap dataset + cache (best-effort) and run FastAPI via Uvicorn."""
    try:
        ensure_dataset()
        prewarm_cache()
    except Exception as exc:
        print(f"[boot] Dataset bootstrap warning: {exc}", file=sys.stderr)

    import uvicorn

    port = int(os.environ.get("PORT", "7860"))
    uvicorn.run("backend.main:app", host="0.0.0.0", port=port)


if __name__ == "__main__":
    main()
