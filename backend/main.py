"""FastAPI application for ValScout C9 Tactical Scouting Dashboard."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response

from .analytics import build_compare_report, build_scouting_report, get_filter_options
from .ingest import MetadataIndex, load_or_parse_series

FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"

app = FastAPI(
    title="ValScout C9 API",
    version="0.1.0",
    description="VALORANT Tactical Scouting, Utility Placement & Operator Profiler for Cloud9 x JetBrains Hackathon",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

_index: MetadataIndex | None = None


def get_index() -> MetadataIndex:
    """Lazy-load and reuse metadata index across requests."""
    global _index
    if _index is None:
        _index = MetadataIndex()
    return _index


@app.get("/api/health")
def health() -> dict[str, object]:
    """Return service health and dataset availability."""
    idx = get_index()
    return {
        "status": "ok",
        "data_dir_exists": idx.data_dir.exists(),
        "local_series_count": len(idx.local_series_ids),
    }


@app.get("/api/filters")
def filters() -> dict[str, object]:
    """Return dynamically populated teams, maps, patches, agents, and weapons."""
    return get_filter_options(get_index())


@app.get("/api/scout")
def scout(
    team_id: str = Query("79", description="GRID team ID (default 79 = Cloud9) or 'all'"),
    map_name: str = Query("all", description="VALORANT map name or 'all'"),
    side: str = Query("all", description="'defender', 'attacker', or 'all'"),
    agent: str = Query("all", description="Agent name or 'all'"),
    category: str = Query("all", description="Ability category or 'all'"),
    weapon: str = Query("all", description="'operator', 'outlaw', 'marshal', or 'all'"),
    patch: str = Query("all", description="Patch string or 'all'"),
    player_id: str = Query("all", description="Player ID or 'all'"),
    time_window: str = Query("all", description="'pre-round', '0-20s', '20-40s', '40s+', or 'all'"),
    limit_series: int | None = Query(None, ge=1, le=200, description="Optional cap on series analyzed"),
) -> dict[str, object]:
    """Generate coach-friendly utility placement, operator profile & anti-strat report."""
    return build_scouting_report(
        index=get_index(),
        team_id=team_id,
        map_name=map_name,
        side=side,
        agent=agent,
        category=category,
        weapon=weapon,
        patch=patch,
        player_id=player_id,
        time_window=time_window,
        limit_series=limit_series,
    )


@app.get("/api/compare")
def compare(
    team_a_id: str = Query("79", description="Primary team ID (default 79 = Cloud9)"),
    team_b_id: str = Query("97", description="Opponent team ID (default 97 = NRG)"),
    map_name: str = Query("all", description="VALORANT map name or 'all'"),
    side: str = Query("all", description="'defender', 'attacker', or 'all'"),
    category: str = Query("all", description="Ability category or 'all'"),
    weapon: str = Query("all", description="'operator', 'outlaw', 'marshal', or 'all'"),
    time_window: str = Query("all", description="'pre-round', '0-20s', '20-40s', '40s+', or 'all'"),
) -> dict[str, object]:
    """Compare Cloud9 Self-Scout vs Opponent tactical tendencies and head-to-head record."""
    return build_compare_report(
        index=get_index(),
        team_a_id=team_a_id,
        team_b_id=team_b_id,
        map_name=map_name,
        side=side,
        category=category,
        weapon=weapon,
        time_window=time_window,
    )


@app.post("/api/prewarm")
def prewarm_local_cache() -> dict[str, int]:
    """Parse all locally present series into gitignored .cache for instant switching."""
    idx = get_index()
    sids = sorted(idx.local_series_ids)
    for sid in sids:
        load_or_parse_series(sid, idx)
    return {"cached_series": len(sids)}


@app.get("/assets/{file_path:path}")
def serve_assets(file_path: str) -> FileResponse:
    """Serve Vite-built static assets dynamically without requiring server restart."""
    assets_dir = (FRONTEND_DIST / "assets").resolve()
    target = (assets_dir / file_path).resolve()
    if not target.is_relative_to(assets_dir) or not target.is_file():
        raise HTTPException(status_code=404, detail="Asset not found")
    return FileResponse(target)


@app.get("/favicon.ico")
def favicon() -> Response:
    """Serve clean inline SVG icon so browser requests do not log a 404."""
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
        '<rect width="32" height="32" rx="7" fill="#00aeef"/>'
        '<text x="16" y="21" font-family="Arial,sans-serif" font-size="14" '
        'font-weight="bold" fill="#ffffff" text-anchor="middle">C9</text></svg>'
    )
    return Response(content=svg, media_type="image/svg+xml")


@app.get("/")
def root() -> object:
    """Serve built tactical dashboard if present, else direct user to API docs."""
    index_file = FRONTEND_DIST / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return {
        "app": "ValScout C9 API",
        "docs": "/docs",
        "health": "/api/health",
        "message": "Backend running. Build frontend (npm run build) to view UI at /.",
    }
