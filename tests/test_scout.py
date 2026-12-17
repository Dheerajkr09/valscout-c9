"""Automated tests for GRID ingestion, tactical analytics, FastAPI endpoints, and repo safety."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.analytics import get_filter_options
from backend.config import classify_ability, time_bucket
from backend.ingest import MetadataIndex, load_or_parse_series
from backend.main import app
from backend.map_callouts import resolve_callout, world_to_minimap, world_vector_to_minimap


def test_taxonomy_and_buckets() -> None:
    assert classify_ability("trapwire") == "placeable"
    assert classify_ability("alarmbot") == "placeable"
    assert classify_ability("razorvine") == "placeable"
    assert classify_ability("recon-bolt") == "recon"
    assert classify_ability("dark-cover") == "smoke"
    assert time_bucket(-5.0) == "pre-round"
    assert time_bucket(12.4) == "0-20s"
    assert time_bucket(27.0) == "20-40s"
    assert time_bucket(45.2) == "40s+"
    # Official Riot callout & minimap coordinate verification
    callout = resolve_callout("fracture", 6916, -5178)
    assert callout == ("B Main", "B")
    mx, my = world_to_minimap("fracture", 8125.8, 3373.8)
    assert mx is not None and my is not None
    assert mx > 0.75 and 0.4 < my < 0.65  # A Site on right side of Fracture minimap


def test_map_callouts_haven_lotus() -> None:
    # Haven: A Site verification
    haven_callout = resolve_callout("haven", 6309.3, -9225.7)
    assert haven_callout == ("A Site", "A")
    # Lotus: C Site verification
    lotus_callout = resolve_callout("lotus", 6676.7, -4265.9)
    assert lotus_callout == ("C Site", "C")

    # Vector verification for Haven (A Long aim direction towards site)
    # Using a simple vector for testing
    mvx, mvy = world_vector_to_minimap("haven", 1.0, 0.0)
    assert mvx == 0.0
    assert mvy == -1.0  # Haven yMultiplier is negative, but sy is determined by yMultiplier sign

    # Vector verification for Lotus
    mvx_l, mvy_l = world_vector_to_minimap("lotus", 0.0, 1.0)
    assert mvx_l == 1.0
    assert mvy_l == 0.0


def test_real_series_2748746_parse_and_clean_rounds() -> None:
    idx = MetadataIndex()
    assert "2748746" in idx.local_series_ids

    # Force fresh parse verification
    cache_path = Path(__file__).resolve().parent.parent / ".cache" / "parsed_val" / "2748746.json"
    if cache_path.exists():
        cache_path.unlink()

    parsed = load_or_parse_series("2748746", idx)
    assert len(parsed["games"]) == 2
    for game in parsed["games"]:
        rounds = game["rounds"]
        assert len(rounds) >= 20
        for r in rounds.values():
            assert r["teams"], "Phantom empty round leaked through filter"
            assert r["winner_team_id"] is not None


def test_api_endpoints_and_cloud9_insights() -> None:
    client = TestClient(app)
    root = client.get("/")
    assert root.status_code == 200
    assert "ValScout C9" in root.text

    fav = client.get("/favicon.ico")
    assert fav.status_code == 200

    h = client.get("/api/health")
    assert h.status_code == 200
    assert h.json()["local_series_count"] >= 1

    f = client.get("/api/filters")
    assert f.status_code == 200
    f_json = f.json()
    c9_entry = next(t for t in f_json["teams"] if t["name"] == "Cloud9")
    assert c9_entry["maps"], "Expected Cloud9 played maps list"

    scout_resp = client.get("/api/scout?team_id=79&map_name=fracture&side=all")
    assert scout_resp.status_code == 200
    report = scout_resp.json()
    assert report["summary"]["rounds_analyzed"] >= 20
    assert report["summary"]["total_utility_casts"] > 100
    assert report["utility"]["hotspots"], "Expected utility hotspots"
    assert report["insights"], "Expected data-backed coach insights"

    # Regression check: NRG on Haven must not attribute Sova recon-bolt to Omen
    nrg = next((t for t in f_json["teams"] if t["name"] == "NRG"), None)
    if nrg and "haven" in nrg["maps"]:
        nrg_haven = client.get(f"/api/scout?team_id={nrg['team_id']}&map_name=haven").json()
        for hs in nrg_haven["utility"]["hotspots"]:
            if hs["dominant_ability"] == "recon-bolt":
                assert hs["dominant_agent"] == "sova"
        for ins in nrg_haven["insights"]:
            assert "Omen triggers recon-bolt" not in ins["evidence"]

    # Regression check: G2 Lotus (0 placeables) must not duplicate Brief #1 in Brief #3
    g2 = next((t for t in f_json["teams"] if t["name"] == "G2 Esports"), None)
    if g2 and "lotus" in g2["maps"]:
        g2_lotus = client.get(f"/api/scout?team_id={g2['team_id']}&map_name=lotus").json()
        titles = [ins["title"] for ins in g2_lotus["insights"]]
        assert len(titles) == len(set(titles))

    early_resp = client.get("/api/scout?team_id=79&map_name=fracture&side=defender&time_window=0-20s")
    assert early_resp.status_code == 200
    early = early_resp.json()
    assert early["summary"]["time_window"] == "0-20s"
    assert early["summary"]["total_utility_casts"] < report["summary"]["total_utility_casts"]

    # Regression check: empty player/agent slice still produces an informative Brief card
    empty_slice = client.get("/api/scout?team_id=79&map_name=lotus&agent=vyse&weapon=operator&player_id=10636").json()
    assert empty_slice["insights"], "Expected fallback empty-state Coach Brief card"

    # Regression check: Cloud9 Fracture cast points must resolve agent (no empty '(?)')
    assert all(pt.get("agent") for pt in report["utility"]["points"]), "Expected resolved agent on every utility cast point"

    # Regression check: Cloud9 vs Opponent Compare endpoint & H2H score orientation
    if nrg:
        cmp_resp = client.get(f"/api/compare?team_a_id=79&team_b_id={nrg['team_id']}&map_name=fracture")
        assert cmp_resp.status_code == 200
        cmp_json = cmp_resp.json()
        assert cmp_json["team_a"]["summary"]["team_name"] == "Cloud9"
        assert cmp_json["team_b"]["summary"]["team_name"] == "NRG"
        assert cmp_json["callout_deltas"], "Expected side-by-side callout comparison rows"
        assert cmp_json["matchup_edges"], "Expected Cloud9 vs Opponent matchup edge insights"
        for m in cmp_json["head_to_head"]["recent_matches"]:
            if m["winner"] == "a":
                assert int(m["team_a_score"]) > int(m["team_b_score"])
            elif m["winner"] == "b":
                assert int(m["team_b_score"]) > int(m["team_a_score"])

    # Regression check: limit_series / unfiltered cap guard
    capped = client.get("/api/scout?team_id=all&map_name=all&limit_series=5").json()
    assert capped["summary"]["series_analyzed"] <= 5


def test_no_proprietary_data_tracked_in_git() -> None:
    repo_root = Path(__file__).resolve().parent.parent
    res = subprocess.run(
        ["git", "-C", str(repo_root), "status", "--porcelain"],
        capture_output=True,
        text=True,
        check=True,
    )
    forbidden = (".zst", ".jsonl", ".parquet", ".sqlite", ".duckdb", ".csv", ".cache", "stl-hackathon")
    for line in res.stdout.splitlines():
        for ext in forbidden:
            assert ext not in line.lower(), f"Forbidden data file visible to git: {line}"
