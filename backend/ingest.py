"""Streaming GRID VALORANT telemetry + 3D ability supplement ingestion."""

from __future__ import annotations

import csv
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from typing import Any

import zstandard

from .config import SNIPER_WEAPONS, classify_ability, get_cache_dir, get_data_dir

TARGET_TOKENS = (
    "series-started-game",
    "series-!started-game",
    "game-started-round",
    "round-started-freezetime",
    "round-ended-freezetime",
    "player-used-ability",
    "player-pickedUp-item",
    "player-damaged-player",
    "player-killed-player",
    "team-won-round",
)


def parse_iso_ts(ts: str | None) -> float | None:
    """Convert ISO-8601 UTC timestamp string to epoch seconds."""
    if not ts:
        return None
    return datetime.fromisoformat(ts.replace("Z", "+00:00")).timestamp()


def normalize_coord(
    x: float | None, y: float | None, bounds: dict[str, Any] | None
) -> tuple[float | None, float | None]:
    """Normalize raw GRID (x, y) units into [0, 1] space using map bounds."""
    if x is None or y is None or not bounds:
        return None, None
    bmin = bounds.get("min") or {}
    bmax = bounds.get("max") or {}
    x0, y0 = bmin.get("x"), bmin.get("y")
    x1, y1 = bmax.get("x"), bmax.get("y")
    if x0 is None or y0 is None or x1 is None or y1 is None:
        return None, None
    dx = x1 - x0
    dy = y1 - y0
    if dx <= 0 or dy <= 0:
        return None, None
    nx = max(0.0, min(1.0, (x - x0) / dx))
    ny = max(0.0, min(1.0, (y - y0) / dy))
    return round(nx, 4), round(ny, 4)


def _extract_supplement_pose(rec: dict[str, Any]) -> dict[str, Any] | None:
    """Extract best available 3D position and view vector per supplement quality rules."""
    quality = rec.get("quality")
    if quality == "missing_both":
        return None

    frame = None
    if quality == "gap_exceeded":
        fb = rec.get("frame_before")
        fa = rec.get("frame_after")
        candidates = [f for f in (fb, fa) if f and f.get("position")]
        if candidates:
            frame = min(candidates, key=lambda f: abs(f.get("offset_ms", 999999)))
    else:
        interp = rec.get("interpolated")
        if interp and interp.get("position"):
            frame = interp
        else:
            for alt in (rec.get("frame_before"), rec.get("frame_after")):
                if alt and alt.get("position"):
                    frame = alt
                    break

    if not frame or not frame.get("position"):
        return None

    pos = frame["position"]
    view = frame.get("view") or {}
    return {
        "x": pos.get("x"),
        "y": pos.get("y"),
        "z": pos.get("z"),
        "vx": view.get("x"),
        "vy": view.get("y"),
        "quality": quality,
        "slot": rec.get("slot"),
        "ability": rec.get("ability"),
    }


def load_supplements(sup_path: Path) -> dict[str, dict[str, Any]]:
    """Stream ability supplement zst into a lookup keyed by GRID event ID."""
    out: dict[str, dict[str, Any]] = {}
    if not sup_path.exists():
        return out
    with zstandard.open(sup_path, "rt", encoding="utf-8") as fh:
        for line in fh:
            rec = json.loads(line)
            if not rec.get("in_grid"):
                continue
            eid = rec.get("grid_event_id")
            if not eid:
                continue
            pose = _extract_supplement_pose(rec)
            if pose:
                out[eid] = pose
    return out


class MetadataIndex:
    """Lightweight index over meta/*.csv and val/series.csv for locally present series."""

    def __init__(self, data_dir: Path | None = None) -> None:
        self.data_dir = data_dir or get_data_dir()
        self.meta_dir = self.data_dir / "meta"
        self.val_dir = self.data_dir / "val"
        self.sup_dir = self.data_dir / "val-ability-supplements"
        self.games: list[dict[str, str]] = []
        self.series_meta: dict[str, dict[str, str]] = {}
        self.teams: dict[str, dict[str, str]] = {}
        self.players: dict[str, dict[str, str]] = {}
        self.agents: list[str] = []
        self.local_series_ids: set[str] = set()
        self._load()

    def _load(self) -> None:
        if not self.meta_dir.exists():
            return

        series_csv = self.val_dir / "series.csv"
        if series_csv.exists():
            with series_csv.open(encoding="utf-8", newline="") as fh:
                for row in csv.DictReader(fh):
                    sid = row["series_id"]
                    self.series_meta[sid] = row
                    if (self.val_dir / f"events_{sid}_grid.jsonl.zst").exists():
                        self.local_series_ids.add(sid)

        with (self.meta_dir / "teams.csv").open(encoding="utf-8", newline="") as fh:
            for row in csv.DictReader(fh):
                if row["title"] == "val":
                    self.teams[row["team_id"]] = row

        with (self.meta_dir / "players.csv").open(encoding="utf-8", newline="") as fh:
            for row in csv.DictReader(fh):
                if row["title"] == "val":
                    self.players[row["player_id"]] = row

        with (self.meta_dir / "characters.csv").open(encoding="utf-8", newline="") as fh:
            self.agents = sorted(
                row["name"]
                for row in csv.DictReader(fh)
                if row["title"] == "val" and row.get("name")
            )

        with (self.meta_dir / "games.csv").open(encoding="utf-8", newline="") as fh:
            for row in csv.DictReader(fh):
                if row["title"] == "val" and row.get("session_valid") == "True":
                    self.games.append(row)

    def get_local_series_for_filters(
        self,
        team_id: str | None = None,
        map_name: str | None = None,
        series_ids: list[str] | None = None,
    ) -> list[str]:
        """Return locally available series IDs matching metadata filters, newest first."""
        allowed = set(series_ids) if series_ids else set(self.local_series_ids)
        allowed &= self.local_series_ids
        if not team_id and not map_name:
            matched = list(allowed)
        else:
            matched_set: set[str] = set()
            for g in self.games:
                sid = g["series_id"]
                if sid not in allowed:
                    continue
                if team_id and team_id not in (g["team1_id"], g["team2_id"]):
                    continue
                if map_name and g["map"].lower() != map_name.lower():
                    continue
                matched_set.add(sid)
            matched = list(matched_set)

        matched.sort(
            key=lambda s: self.series_meta.get(s, {}).get("scheduled_start", ""),
            reverse=True,
        )
        return matched

    def select_series_with_guard(
        self,
        team_id: str | None = None,
        map_name: str | None = None,
        max_series: int | None = None,
    ) -> tuple[list[str], int, bool]:
        """Select matching series IDs, capping huge unfiltered scans on full 857-series corpora."""
        matched = self.get_local_series_for_filters(team_id=team_id, map_name=map_name)
        total = len(matched)
        if not max_series or total <= max_series:
            return matched, total, False

        cache_dir = get_cache_dir()
        cached = [s for s in matched if (cache_dir / f"{s}.json").exists()]
        uncached = [s for s in matched if not (cache_dir / f"{s}.json").exists()]
        selected = (cached + uncached)[:max_series]
        return selected, total, True

    def get_head_to_head(
        self,
        team_a_id: str,
        team_b_id: str,
        map_name: str | None = None,
    ) -> dict[str, Any]:
        """Compute instant head-to-head series/map record from meta/games.csv."""
        matches: list[dict[str, Any]] = []
        a_wins = 0
        b_wins = 0
        shared_maps: set[str] = set()

        for g in self.games:
            tids = {g.get("team1_id"), g.get("team2_id")}
            if team_a_id in tids and team_b_id in tids:
                gmap = (g.get("map") or "").lower()
                if gmap:
                    shared_maps.add(gmap)
                if map_name and map_name != "all" and gmap != map_name.lower():
                    continue
                winner = g.get("winner_team_id")
                t1_id = g.get("team1_id")
                t1_score = g.get("team1_score", "")
                t2_score = g.get("team2_score", "")
                a_score, b_score = (
                    (t1_score, t2_score) if t1_id == team_a_id else (t2_score, t1_score)
                )
                if winner == team_a_id:
                    a_wins += 1
                    win_side = "a"
                elif winner == team_b_id:
                    b_wins += 1
                    win_side = "b"
                else:
                    win_side = ""
                matches.append(
                    {
                        "series_id": g["series_id"],
                        "map": gmap,
                        "date": (g.get("started_at") or "")[:10],
                        "winner_team_id": winner,
                        "winner": win_side,
                        "team_a_score": a_score,
                        "team_b_score": b_score,
                        "team1_name": g.get("team1_name", ""),
                        "team1_score": t1_score,
                        "team2_name": g.get("team2_name", ""),
                        "team2_score": t2_score,
                        "in_local_cache": g["series_id"] in self.local_series_ids,
                    }
                )

        matches.sort(key=lambda m: m["date"], reverse=True)
        return {
            "maps_played": len(matches),
            "team_a_wins": a_wins,
            "team_b_wins": b_wins,
            "shared_maps": sorted(shared_maps),
            "recent_matches": matches[:8],
        }


def _find_active_game(games_list: list[dict[str, Any]]) -> dict[str, Any] | None:
    """Select the active game object from a seriesState games array."""
    for g in games_list:
        if g.get("started") and not g.get("finished"):
            return g
    return games_list[-1] if games_list else None


def _extract_snipers(inv: dict[str, Any] | None) -> list[str]:
    """Return sniper weapon IDs present in a player's inventory dict."""
    if not inv:
        return []
    found: list[str] = []
    for item in inv.get("items") or []:
        iid = (item.get("id") or "").lower()
        if iid in SNIPER_WEAPONS:
            found.append(iid)
    return found


def parse_series(series_id: str, index: MetadataIndex) -> dict[str, Any]:
    """Stream one VALORANT series feed + supplement into structured scouting records."""
    feed_path = index.val_dir / f"events_{series_id}_grid.jsonl.zst"
    sup_path = index.sup_dir / f"{series_id}.jsonl.zst"
    supplements = load_supplements(sup_path)

    valid_game_meta = {
        g["game_id"]: g
        for g in index.games
        if g["series_id"] == series_id
    }
    s_info = index.series_meta.get(series_id, {})

    games_out: dict[str, dict[str, Any]] = {}
    active_game_id: str | None = None
    active_bounds: dict[str, Any] | None = None
    active_map: str = ""
    current_round_num: int = 0
    freeze_end_epoch: float | None = None
    player_ctx: dict[str, dict[str, Any]] = {}
    team_names: dict[str, str] = {}

    def _ensure_round(gid: str, rnum: int) -> dict[str, Any]:
        g_rec = games_out.setdefault(
            gid,
            {
                "game_id": gid,
                "series_id": series_id,
                "event": s_info.get("event", ""),
                "stage": s_info.get("stage", ""),
                "scheduled_start": s_info.get("scheduled_start", ""),
                "map": active_map or valid_game_meta.get(gid, {}).get("map", ""),
                "patch": valid_game_meta.get(gid, {}).get("patch", ""),
                "bounds": active_bounds,
                "rounds": {},
            },
        )
        if active_bounds and not g_rec.get("bounds"):
            g_rec["bounds"] = active_bounds
        if active_map and not g_rec.get("map"):
            g_rec["map"] = active_map
        return g_rec["rounds"].setdefault(
            str(rnum),
            {
                "round_number": rnum,
                "teams": {},
                "players": {},
                "sniper_holders": [],
                "utility_events": [],
                "sniper_events": [],
                "winner_team_id": None,
                "win_type": "",
            },
        )

    with zstandard.open(feed_path, "rt", encoding="utf-8") as fh:
        for line in fh:
            if not any(tok in line for tok in TARGET_TOKENS):
                continue
            env = json.loads(line)
            ev_ts = parse_iso_ts(env.get("occurredAt"))
            for ev in env.get("events") or []:
                etype = ev.get("type", "")
                ss = ev.get("seriesState") or {}
                games_list = ss.get("games") or []

                if etype == "series-!started-game":
                    gid = (ev.get("target") or {}).get("id")
                    if gid and gid in games_out:
                        games_out.pop(gid, None)
                    if gid == active_game_id:
                        active_game_id = None
                        current_round_num = 0
                        freeze_end_epoch = None
                        player_ctx = {}
                    continue

                if games_list:
                    ag = _find_active_game(games_list)
                    if ag and ag.get("id"):
                        new_gid = ag["id"]
                        if new_gid != active_game_id:
                            active_game_id = new_gid
                            current_round_num = 0
                            freeze_end_epoch = None
                            player_ctx = {}
                            active_map = ""
                            active_bounds = None
                        m = ag.get("map") or {}
                        if m.get("name"):
                            active_map = m["name"].lower()
                        if m.get("bounds"):
                            active_bounds = m["bounds"]

                if etype == "round-started-freezetime":
                    freeze_end_epoch = None
                    if active_game_id and games_list:
                        ag = _find_active_game(games_list) or {}
                        segs = ag.get("segments") or []
                        if segs:
                            current_round_num = int(segs[-1].get("sequenceNumber") or 0)
                    continue

                if etype == "round-ended-freezetime":
                    freeze_end_epoch = ev_ts
                    if not active_game_id or not games_list:
                        continue
                    ag = _find_active_game(games_list) or {}
                    segs = ag.get("segments") or []
                    if segs:
                        current_round_num = int(segs[-1].get("sequenceNumber") or current_round_num)
                    if current_round_num <= 0:
                        continue
                    r_rec = _ensure_round(active_game_id, current_round_num)
                    player_ctx = {}

                    for t in ag.get("teams") or []:
                        tid = str(t.get("id", ""))
                        tname = t.get("name", tid)
                        side = (t.get("side") or "").lower()
                        team_names[tid] = tname
                        loadouts = [
                            int(p.get("loadoutValue") or 0)
                            for p in (t.get("players") or [])
                        ]
                        r_rec["teams"][tid] = {
                            "team_id": tid,
                            "team_name": tname,
                            "side": side,
                            "avg_loadout": round(sum(loadouts) / max(1, len(loadouts)), 1),
                            "total_loadout": sum(loadouts),
                        }
                        for p in t.get("players") or []:
                            pid = str(p.get("id", ""))
                            pname = p.get("name", pid)
                            agent = ((p.get("character") or {}).get("name") or "").lower()
                            snipers = _extract_snipers(p.get("inventory"))
                            pinfo = {
                                "player_id": pid,
                                "player_name": pname,
                                "team_id": tid,
                                "team_name": tname,
                                "side": side,
                                "agent": agent,
                                "loadout_value": int(p.get("loadoutValue") or 0),
                                "net_worth": int(p.get("netWorth") or 0),
                                "start_snipers": snipers,
                            }
                            player_ctx[pid] = pinfo
                            r_rec["players"][pid] = pinfo
                            for w in snipers:
                                r_rec["sniper_holders"].append(
                                    {
                                        "player_id": pid,
                                        "player_name": pname,
                                        "team_id": tid,
                                        "team_name": tname,
                                        "side": side,
                                        "agent": agent,
                                        "weapon": w,
                                        "source": "round_start",
                                    }
                                )
                    continue

                if not active_game_id or current_round_num <= 0:
                    continue

                r_rec = _ensure_round(active_game_id, current_round_num)
                elapsed = (
                    round(ev_ts - freeze_end_epoch, 2)
                    if (ev_ts is not None and freeze_end_epoch is not None)
                    else None
                )

                if etype == "player-pickedUp-item":
                    tgt_id = ((ev.get("target") or {}).get("id") or "").lower()
                    if tgt_id in SNIPER_WEAPONS:
                        actor = ev.get("actor") or {}
                        pid = str(actor.get("id", ""))
                        pinfo = player_ctx.get(pid, {})
                        st = actor.get("state") or {}
                        r_rec["sniper_holders"].append(
                            {
                                "player_id": pid,
                                "player_name": st.get("name") or pinfo.get("player_name", pid),
                                "team_id": str(st.get("teamId") or pinfo.get("team_id", "")),
                                "team_name": pinfo.get("team_name", ""),
                                "side": (st.get("side") or pinfo.get("side", "")).lower(),
                                "agent": pinfo.get("agent", ""),
                                "weapon": tgt_id,
                                "source": "mid_round_pickup",
                            }
                        )
                    continue

                if etype == "player-used-ability":
                    actor = ev.get("actor") or {}
                    pid = str(actor.get("id", ""))
                    st = actor.get("state") or {}
                    pinfo = player_ctx.get(pid, {})
                    ability_id = ((ev.get("target") or {}).get("id") or "").lower()
                    sup = supplements.get(ev.get("id", ""))

                    if sup:
                        x, y, z = sup["x"], sup["y"], sup.get("z")
                        vx, vy = sup.get("vx"), sup.get("vy")
                        if not ability_id and sup.get("ability"):
                            ability_id = sup["ability"].lower()
                    else:
                        gpos = (st.get("game") or {}).get("position") or {}
                        x, y, z = gpos.get("x"), gpos.get("y"), None
                        vx, vy = None, None

                    nx, ny = normalize_coord(x, y, active_bounds)
                    r_rec["utility_events"].append(
                        {
                            "player_id": pid,
                            "player_name": st.get("name") or pinfo.get("player_name", pid),
                            "team_id": str(st.get("teamId") or pinfo.get("team_id", "")),
                            "side": (st.get("side") or pinfo.get("side", "")).lower(),
                            "agent": pinfo.get("agent", ""),
                            "ability": ability_id,
                            "category": classify_ability(ability_id),
                            "elapsed_s": elapsed,
                            "x": round(x, 1) if x is not None else None,
                            "y": round(y, 1) if y is not None else None,
                            "nx": nx,
                            "ny": ny,
                            "vx": round(vx, 3) if vx is not None else None,
                            "vy": round(vy, 3) if vy is not None else None,
                            "has_supplement": sup is not None,
                        }
                    )
                    continue

                if etype in ("player-killed-player", "player-damaged-player"):
                    actor = ev.get("actor") or {}
                    delta_round = (actor.get("stateDelta") or {}).get("round") or {}
                    used_weapon: str | None = None
                    is_kill = etype == "player-killed-player"
                    if is_kill:
                        wk = delta_round.get("weaponKills") or {}
                        for w in SNIPER_WEAPONS:
                            if wk.get(w):
                                used_weapon = w
                                break
                    else:
                        for src in delta_round.get("damageDealtSources") or []:
                            wname = ((src.get("source") or {}).get("name") or "").lower()
                            if wname in SNIPER_WEAPONS:
                                used_weapon = wname
                                break

                    if used_weapon:
                        pid = str(actor.get("id", ""))
                        st = actor.get("state") or {}
                        pinfo = player_ctx.get(pid, {})
                        gpos = (st.get("game") or {}).get("position") or {}
                        x, y = gpos.get("x"), gpos.get("y")
                        nx, ny = normalize_coord(x, y, active_bounds)
                        r_rec["sniper_events"].append(
                            {
                                "event_kind": "kill" if is_kill else "damage",
                                "weapon": used_weapon,
                                "first_kill": bool(delta_round.get("firstKill")),
                                "player_id": pid,
                                "player_name": st.get("name") or pinfo.get("player_name", pid),
                                "team_id": str(st.get("teamId") or pinfo.get("team_id", "")),
                                "side": (st.get("side") or pinfo.get("side", "")).lower(),
                                "agent": pinfo.get("agent", ""),
                                "elapsed_s": elapsed,
                                "x": round(x, 1) if x is not None else None,
                                "y": round(y, 1) if y is not None else None,
                                "nx": nx,
                                "ny": ny,
                            }
                        )
                    continue

                if etype == "team-won-round":
                    actor = ev.get("actor") or {}
                    r_rec["winner_team_id"] = str(actor.get("id", ""))
                    r_rec["win_type"] = (
                        ((actor.get("state") or {}).get("round") or {}).get("winType")
                        or ""
                    )

    # Filter only valid sessions confirmed in meta/games.csv and drop empty phantom rounds
    valid_games = []
    for gid, g_data in games_out.items():
        if valid_game_meta and gid not in valid_game_meta:
            continue
        clean_rounds = {
            k: r
            for k, r in g_data["rounds"].items()
            if r.get("teams") and (r.get("winner_team_id") or r.get("utility_events"))
        }
        if clean_rounds:
            g_data["rounds"] = clean_rounds
            valid_games.append(g_data)
    return {
        "series_id": series_id,
        "event": s_info.get("event", ""),
        "stage": s_info.get("stage", ""),
        "teams": s_info.get("teams", ""),
        "games": valid_games,
    }


def load_or_parse_series(series_id: str, index: MetadataIndex) -> dict[str, Any]:
    """Load parsed series JSON from gitignored .cache or parse fresh from .zst."""
    cache_file = get_cache_dir() / f"{series_id}.json"
    if cache_file.exists():
        return json.loads(cache_file.read_text(encoding="utf-8"))
    parsed = parse_series(series_id, index)
    cache_file.write_text(json.dumps(parsed), encoding="utf-8")
    return parsed


def load_series_batch(
    series_ids: list[str], index: MetadataIndex, max_workers: int = 4
) -> list[dict[str, Any]]:
    """Load cached series immediately and parse multiple uncached .zst feeds concurrently."""
    if not series_ids:
        return []
    cache_dir = get_cache_dir()
    uncached = [s for s in series_ids if not (cache_dir / f"{s}.json").exists()]
    if len(uncached) > 1:
        with ThreadPoolExecutor(max_workers=min(max_workers, len(uncached))) as pool:
            list(pool.map(lambda sid: load_or_parse_series(sid, index), uncached))
    return [load_or_parse_series(sid, index) for sid in series_ids]
