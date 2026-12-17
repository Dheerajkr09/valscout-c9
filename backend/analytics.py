"""Tactical scouting aggregations: Official Map Callouts, Operator Profiler & Compare Engine."""

from __future__ import annotations

import re
from collections import Counter, defaultdict
from typing import Any

from .config import ABILITY_AGENT_FALLBACK, CATEGORY_PRIORITY, SNIPER_WEAPONS, time_bucket
from .ingest import MetadataIndex, load_series_batch
from .map_callouts import (
    get_map_landmarks,
    resolve_callout,
    world_to_minimap,
    world_vector_to_minimap,
)

BUCKET_READABLE = {
    "pre-round": "buy-phase (pre-round)",
    "0-20s": "early-round (0-20s)",
    "20-40s": "mid-round (20-40s)",
    "40s+": "late-round (40s+)",
}

DEFAULT_UNFILTERED_SERIES_CAP = 30


def _clean_team(name: str) -> str:
    return re.sub(r"\s*\(\d+\)$", "", name or "").strip()


def get_filter_options(index: MetadataIndex) -> dict[str, Any]:
    """Return available filter values based on locally downloaded VALORANT series."""
    local_games = [g for g in index.games if g["series_id"] in index.local_series_ids]
    team_map_counts: Counter[str] = Counter()
    team_maps: dict[str, Counter[str]] = defaultdict(Counter)
    maps: set[str] = set()
    patches: set[str] = set()

    for g in local_games:
        gmap = (g.get("map") or "").lower()
        if gmap:
            maps.add(gmap)
        if g.get("patch"):
            patches.add(g["patch"])
        for tkey in ("team1_id", "team2_id"):
            tid = g.get(tkey)
            if tid:
                team_map_counts[tid] += 1
                if gmap:
                    team_maps[tid][gmap] += 1

    teams = [
        {
            "team_id": tid,
            "name": _clean_team(index.teams.get(tid, {}).get("name", tid)),
            "raw_name": index.teams.get(tid, {}).get("name", tid),
            "is_cloud9": "cloud9" in index.teams.get(tid, {}).get("name", "").lower(),
            "local_maps": count,
            "maps": [m for m, _ in team_maps[tid].most_common()],
        }
        for tid, count in team_map_counts.items()
    ]
    teams.sort(key=lambda t: (not t["is_cloud9"], -t["local_maps"], t["name"].lower()))

    return {
        "local_series_count": len(index.local_series_ids),
        "total_series_in_dataset": len(index.series_meta),
        "teams": teams,
        "maps": sorted(maps),
        "patches": sorted(patches),
        "agents": index.agents,
        "categories": ["all", "placeable", "recon", "smoke", "stall", "flash", "other"],
        "weapons": ["all", "operator", "outlaw", "marshal"],
        "sides": ["all", "defender", "attacker"],
        "time_windows": ["all", "pre-round", "0-20s", "20-40s", "40s+"],
    }


def _round_matches_filters(
    game: dict[str, Any],
    rnd: dict[str, Any],
    team_id: str | None,
    map_name: str | None,
    side: str | None,
    patch: str | None,
) -> bool:
    if map_name and map_name != "all" and game.get("map", "").lower() != map_name.lower():
        return False
    if patch and patch != "all" and game.get("patch", "") != patch:
        return False
    if team_id and team_id != "all":
        tinfo = (rnd.get("teams") or {}).get(team_id)
        if not tinfo:
            return False
        if side and side != "all" and tinfo.get("side", "").lower() != side.lower():
            return False
    elif side and side != "all":
        return True
    return True


def _fallback_zone_label(nx: float, ny: float) -> str:
    col = min(9, max(0, int(nx * 10)))
    row = min(9, max(0, int(ny * 10)))
    v_label = "North" if ny >= 0.66 else ("South" if ny <= 0.33 else "Mid")
    h_label = "East" if nx >= 0.66 else ("West" if nx <= 0.33 else "Center")
    return f"{v_label}-{h_label} Grid ({col},{row})"


def build_scouting_report(
    index: MetadataIndex,
    team_id: str | None = None,
    map_name: str | None = None,
    side: str = "all",
    agent: str = "all",
    category: str = "all",
    weapon: str = "all",
    patch: str = "all",
    player_id: str = "all",
    time_window: str = "all",
    limit_series: int | None = None,
) -> dict[str, Any]:
    """Compute Utility Placement, Official Map Callouts, Operator Tendencies & Insights."""
    is_unfiltered_team = not team_id or team_id == "all"
    effective_cap = (
        limit_series
        if limit_series is not None
        else (DEFAULT_UNFILTERED_SERIES_CAP if is_unfiltered_team else None)
    )
    series_ids, total_matching_series, is_sampled = index.select_series_with_guard(
        team_id=None if is_unfiltered_team else team_id,
        map_name=None if (not map_name or map_name == "all") else map_name,
        max_series=effective_cap,
    )

    series_batch = load_series_batch(series_ids, index)

    total_rounds = 0
    map_round_totals: Counter[str] = Counter()
    maps_seen: set[str] = set()
    players_seen: dict[str, dict[str, str]] = {}

    util_points: list[dict[str, Any]] = []
    total_plotted_candidates = 0
    ability_counts: Counter[tuple[str, str]] = Counter()
    ability_rounds: dict[tuple[str, str], set[str]] = defaultdict(set)
    ability_agents: dict[tuple[str, str], Counter[str]] = defaultdict(Counter)
    callout_buckets: dict[tuple[str, str, str], list[dict[str, Any]]] = defaultdict(list)

    sniper_rounds_set: set[str] = set()
    sniper_round_wins = 0
    non_sniper_round_wins = 0
    non_sniper_rounds = 0
    sniper_loadouts: list[float] = []
    non_sniper_loadouts: list[float] = []
    player_op_rounds: dict[str, dict[str, Any]] = {}
    timing_counts: Counter[str] = Counter({"0-20s": 0, "20-40s": 0, "40s+": 0})
    sniper_positions: list[dict[str, Any]] = []

    target_weapons = SNIPER_WEAPONS if weapon == "all" else {weapon.lower()}

    for sdata in series_batch:
        for game in sdata.get("games") or []:
            gid = game["game_id"]
            gmap = (game.get("map") or "").lower()
            for rnum_str, rnd in (game.get("rounds") or {}).items():
                if not _round_matches_filters(game, rnd, team_id, map_name, side, patch):
                    continue

                if agent != "all":
                    agent_present = any(
                        p.get("agent") == agent.lower()
                        and (is_unfiltered_team or p.get("team_id") == team_id)
                        and (side == "all" or p.get("side") == side.lower())
                        for p in (rnd.get("players") or {}).values()
                    )
                    if not agent_present:
                        continue

                round_uid = f"{gid}:{rnum_str}"
                total_rounds += 1
                if gmap:
                    maps_seen.add(gmap)
                    map_round_totals[gmap] += 1

                for pid, p in (rnd.get("players") or {}).items():
                    if (is_unfiltered_team or p.get("team_id") == team_id) and (
                        side == "all" or p.get("side") == side.lower()
                    ):
                        players_seen[pid] = {
                            "player_id": pid,
                            "player_name": p.get("player_name", pid),
                            "team_name": _clean_team(p.get("team_name", "")),
                        }

                round_player_agents = {
                    pid: p.get("agent", "")
                    for pid, p in (rnd.get("players") or {}).items()
                    if p.get("agent")
                }

                for u in rnd.get("utility_events") or []:
                    if not is_unfiltered_team and u.get("team_id") != team_id:
                        continue
                    if side != "all" and u.get("side") != side.lower():
                        continue
                    resolved_agent = (
                        u.get("agent")
                        or round_player_agents.get(u.get("player_id") or "", "")
                        or ABILITY_AGENT_FALLBACK.get(u.get("ability") or "", "")
                    )
                    if agent != "all" and resolved_agent != agent.lower():
                        continue
                    if player_id != "all" and u.get("player_id") != player_id:
                        continue
                    if category != "all" and u.get("category") != category.lower():
                        continue
                    tb_val = time_bucket(u.get("elapsed_s"))
                    if time_window != "all" and tb_val != time_window:
                        continue

                    ab_key = (u.get("ability") or "unknown", u.get("category") or "other")
                    ability_counts[ab_key] += 1
                    ability_rounds[ab_key].add(round_uid)
                    if resolved_agent:
                        ability_agents[ab_key][resolved_agent] += 1

                    mx, my = world_to_minimap(gmap, u.get("x"), u.get("y"))
                    if mx is None and u.get("nx") is not None and u.get("ny") is not None:
                        mx, my = u["nx"], round(1.0 - u["ny"], 4)
                    mvx, mvy = world_vector_to_minimap(gmap, u.get("vx"), u.get("vy"))
                    resolved = resolve_callout(gmap, u.get("x"), u.get("y"))

                    if mx is not None and my is not None:
                        if resolved:
                            callout_name, super_region = resolved
                        else:
                            callout_name = _fallback_zone_label(
                                u.get("nx") or mx, u.get("ny") or (1.0 - my)
                            )
                            super_region = "Map"

                        rec = {
                            **u,
                            "agent": resolved_agent,
                            "map": gmap,
                            "mx": mx,
                            "my": my,
                            "mvx": mvx,
                            "mvy": mvy,
                            "callout": callout_name,
                            "super_region": super_region,
                            "round_uid": round_uid,
                            "round_number": int(rnum_str),
                            "time_bucket": tb_val,
                        }
                        callout_buckets[(gmap, callout_name, super_region)].append(rec)
                        total_plotted_candidates += 1
                        if len(util_points) < 1500:
                            util_points.append(rec)

                round_has_sniper = False
                holders = [
                    h
                    for h in (rnd.get("sniper_holders") or [])
                    if h.get("weapon") in target_weapons
                    and (is_unfiltered_team or h.get("team_id") == team_id)
                    and (side == "all" or h.get("side") == side.lower())
                    and (agent == "all" or h.get("agent") == agent.lower())
                    and (player_id == "all" or h.get("player_id") == player_id)
                ]
                seen_holder_round: set[str] = set()
                for h in holders:
                    round_has_sniper = True
                    sniper_rounds_set.add(round_uid)
                    pid = h["player_id"]
                    if pid not in player_op_rounds:
                        player_op_rounds[pid] = {
                            "player_id": pid,
                            "player_name": h.get("player_name", pid),
                            "team_name": _clean_team(h.get("team_name", "")),
                            "agents": Counter(),
                            "weapons": Counter(),
                            "rounds_held": 0,
                            "mid_round_pickups": 0,
                            "kills": 0,
                            "first_kills": 0,
                            "damage_events": 0,
                        }
                    if pid not in seen_holder_round:
                        seen_holder_round.add(pid)
                        player_op_rounds[pid]["rounds_held"] += 1
                    if h.get("agent"):
                        player_op_rounds[pid]["agents"][h["agent"]] += 1
                    if h.get("weapon"):
                        player_op_rounds[pid]["weapons"][h["weapon"]] += 1
                    if h.get("source") == "mid_round_pickup":
                        player_op_rounds[pid]["mid_round_pickups"] += 1

                winner = rnd.get("winner_team_id")
                focus_team_ids = (
                    [team_id]
                    if not is_unfiltered_team
                    else [
                        tid
                        for tid, tinfo in (rnd.get("teams") or {}).items()
                        if side == "all" or tinfo.get("side") == side.lower()
                    ]
                )
                for tid in focus_team_ids:
                    tinfo = (rnd.get("teams") or {}).get(tid)
                    if not tinfo:
                        continue
                    avg_lo = tinfo.get("avg_loadout", 0.0)
                    won = winner == tid
                    if round_has_sniper:
                        sniper_loadouts.append(avg_lo)
                        if won:
                            sniper_round_wins += 1
                    else:
                        non_sniper_loadouts.append(avg_lo)
                        non_sniper_rounds += 1
                        if won:
                            non_sniper_round_wins += 1

                for se in rnd.get("sniper_events") or []:
                    if se.get("weapon") not in target_weapons:
                        continue
                    if not is_unfiltered_team and se.get("team_id") != team_id:
                        continue
                    if side != "all" and se.get("side") != side.lower():
                        continue
                    if agent != "all" and se.get("agent") != agent.lower():
                        continue
                    if player_id != "all" and se.get("player_id") != player_id:
                        continue

                    tb = time_bucket(se.get("elapsed_s"))
                    if tb in timing_counts:
                        timing_counts[tb] += 1

                    if time_window != "all" and tb != time_window:
                        continue

                    pid = se["player_id"]
                    if pid in player_op_rounds:
                        if se["event_kind"] == "kill":
                            player_op_rounds[pid]["kills"] += 1
                            if se.get("first_kill"):
                                player_op_rounds[pid]["first_kills"] += 1
                        else:
                            player_op_rounds[pid]["damage_events"] += 1

                    mx, my = world_to_minimap(gmap, se.get("x"), se.get("y"))
                    if mx is None and se.get("nx") is not None and se.get("ny") is not None:
                        mx, my = se["nx"], round(1.0 - se["ny"], 4)
                    resolved = resolve_callout(gmap, se.get("x"), se.get("y"))
                    if mx is not None and my is not None:
                        sniper_positions.append(
                            {
                                **se,
                                "map": gmap,
                                "mx": mx,
                                "my": my,
                                "callout": resolved[0] if resolved else "",
                                "super_region": resolved[1] if resolved else "",
                                "round_number": int(rnum_str),
                                "time_bucket": tb,
                            }
                        )

    hotspots: list[dict[str, Any]] = []
    for (gmap, callout_name, super_region), items in callout_buckets.items():
        map_total_rnds = max(1, map_round_totals.get(gmap, total_rounds))
        ab_counter = Counter((i["ability"], i["category"]) for i in items)
        dom_ab, dom_cat = ab_counter.most_common(1)[0][0]
        matching_items = [i for i in items if i["ability"] == dom_ab]
        distinct_rounds = len({i["round_uid"] for i in matching_items})
        dom_agent = Counter(i["agent"] for i in matching_items if i.get("agent")).most_common(1)
        dom_side = Counter(i["side"] for i in matching_items if i.get("side")).most_common(1)
        dom_tb = Counter(i["time_bucket"] for i in matching_items).most_common(1)
        avg_mx = sum(i["mx"] for i in matching_items) / len(matching_items)
        avg_my = sum(i["my"] for i in matching_items) / len(matching_items)
        raw_xs = [i["x"] for i in matching_items if i.get("x") is not None]
        raw_ys = [i["y"] for i in matching_items if i.get("y") is not None]
        avg_x = sum(raw_xs) / max(1, len(raw_xs))
        avg_y = sum(raw_ys) / max(1, len(raw_ys))
        pct = round(100.0 * distinct_rounds / map_total_rnds, 1)
        dominant_agent = (
            dom_agent[0][0]
            if dom_agent
            else ABILITY_AGENT_FALLBACK.get(dom_ab, "")
        )
        hotspots.append(
            {
                "map": gmap,
                "zone_label": callout_name,
                "super_region": super_region,
                "norm_x": round(avg_mx, 4),
                "norm_y": round(avg_my, 4),
                "raw_x": round(avg_x, 0),
                "raw_y": round(avg_y, 0),
                "casts": len(matching_items),
                "total_zone_casts": len(items),
                "rounds_used": distinct_rounds,
                "total_rounds": map_total_rnds,
                "pct_of_rounds": pct,
                "dominant_ability": dom_ab,
                "category": dom_cat,
                "dominant_agent": dominant_agent,
                "dominant_side": dom_side[0][0] if dom_side else "",
                "peak_timing": dom_tb[0][0] if dom_tb else "",
            }
        )

    hotspots.sort(
        key=lambda h: (
            CATEGORY_PRIORITY.get(h["category"], 9),
            -h["pct_of_rounds"],
            -h["rounds_used"],
        )
    )

    ability_breakdown = [
        {
            "ability": ab,
            "category": cat,
            "agent": ability_agents[(ab, cat)].most_common(1)[0][0]
            if ability_agents[(ab, cat)]
            else ABILITY_AGENT_FALLBACK.get(ab, ""),
            "casts": cnt,
            "rounds_used": len(ability_rounds[(ab, cat)]),
            "pct_of_rounds": round(
                100.0 * len(ability_rounds[(ab, cat)]) / max(1, total_rounds), 1
            ),
        }
        for (ab, cat), cnt in ability_counts.items()
    ]
    ability_breakdown.sort(key=lambda x: (-x["pct_of_rounds"], -x["casts"]))

    sniper_rounds_count = len(sniper_rounds_set)
    total_holder_rounds = sum(p["rounds_held"] for p in player_op_rounds.values())
    op_players = [
        {
            "player_id": p["player_id"],
            "player_name": p["player_name"],
            "team_name": p["team_name"],
            "agents": [a for a, _ in p["agents"].most_common()],
            "weapons": dict(p["weapons"]),
            "rounds_held": p["rounds_held"],
            "share_pct": round(
                100.0 * p["rounds_held"] / max(1, total_holder_rounds), 1
            ),
            "mid_round_pickups": p["mid_round_pickups"],
            "kills": p["kills"],
            "first_kills": p["first_kills"],
            "damage_events": p["damage_events"],
        }
        for p in player_op_rounds.values()
    ]
    op_players.sort(key=lambda p: (-p["rounds_held"], -p["kills"]))

    possession_pattern = "No sniper data in current filter"
    if op_players:
        top_share = op_players[0]["share_pct"]
        if top_share >= 75.0:
            possession_pattern = (
                f"Dedicated Primary Sniper: {op_players[0]['player_name']} holds {top_share}% of sniper rounds"
            )
        else:
            possession_pattern = (
                f"Rotational / Split Sniper Possession across {len(op_players)} players "
                f"(lead: {op_players[0]['player_name']} at {top_share}%)"
            )

    total_timed_evs = sum(timing_counts.values())
    timing_breakdown = [
        {
            "bucket": b,
            "events": timing_counts[b],
            "pct": round(100.0 * timing_counts[b] / max(1, total_timed_evs), 1),
        }
        for b in ("0-20s", "20-40s", "40s+")
    ]

    op_profile = {
        "sniper_rounds": sniper_rounds_count,
        "total_rounds": total_rounds,
        "sniper_rate_pct": round(100.0 * sniper_rounds_count / max(1, total_rounds), 1),
        "win_rate_with_sniper_pct": round(
            100.0 * sniper_round_wins / max(1, len(sniper_loadouts)), 1
        )
        if sniper_loadouts
        else 0.0,
        "win_rate_without_sniper_pct": round(
            100.0 * non_sniper_round_wins / max(1, non_sniper_rounds), 1
        )
        if non_sniper_rounds
        else 0.0,
        "avg_loadout_sniper_rounds": round(
            sum(sniper_loadouts) / max(1, len(sniper_loadouts)), 0
        )
        if sniper_loadouts
        else 0.0,
        "avg_loadout_non_sniper_rounds": round(
            sum(non_sniper_loadouts) / max(1, len(non_sniper_loadouts)), 0
        )
        if non_sniper_loadouts
        else 0.0,
        "possession_pattern": possession_pattern,
        "players": op_players,
        "timing_buckets": timing_breakdown,
        "total_timed_engagements": total_timed_evs,
        "positions": sniper_positions[:500],
    }

    insights = _generate_coach_insights(
        index=index,
        team_id=team_id,
        total_rounds=total_rounds,
        series_count=len(series_ids),
        hotspots=hotspots,
        op_profile=op_profile,
    )

    map_overlay = (
        get_map_landmarks(map_name)
        if (map_name and map_name != "all")
        else None
    )

    return {
        "summary": {
            "team_id": team_id or "all",
            "team_name": _clean_team(index.teams.get(team_id, {}).get("name", "All Teams"))
            if not is_unfiltered_team
            else "All Loaded Teams",
            "map_name": map_name or "all",
            "side": side,
            "time_window": time_window,
            "series_analyzed": len(series_ids),
            "series_total_matching": total_matching_series,
            "sampled": is_sampled,
            "maps_analyzed": sorted(maps_seen),
            "rounds_analyzed": total_rounds,
            "total_utility_casts": sum(ability_counts.values()),
            "total_plotted_candidates": total_plotted_candidates,
            "placeable_casts": sum(
                cnt for (_, cat), cnt in ability_counts.items() if cat == "placeable"
            ),
        },
        "map_overlay": map_overlay,
        "available_players": sorted(
            players_seen.values(), key=lambda p: p["player_name"].lower()
        ),
        "utility": {
            "hotspots": hotspots[:30],
            "ability_breakdown": ability_breakdown,
            "points": util_points,
        },
        "operator_profile": op_profile,
        "insights": insights,
    }


def _plural(n: int, word: str) -> str:
    return f"{n} {word}" if n == 1 else f"{n} {word}s"


def _generate_coach_insights(
    index: MetadataIndex,
    team_id: str | None,
    total_rounds: int,
    series_count: int,
    hotspots: list[dict[str, Any]],
    op_profile: dict[str, Any],
) -> list[dict[str, str]]:
    """Synthesize concrete, evidence-backed tactical scouting and anti-strat insights."""
    if total_rounds == 0:
        return [
            {
                "type": "info",
                "title": "No Matching Rounds Found",
                "evidence": "0 rounds matched the active filter combination.",
                "anti_strat": "Broaden side, map, timing, or agent filters to inspect match samples.",
            }
        ]

    tname = (
        _clean_team(index.teams.get(team_id, {}).get("name", "Selected Team"))
        if (team_id and team_id != "all")
        else "All Selected Teams"
    )
    is_c9 = "cloud9" in tname.lower()
    mode_tag = "Cloud9 Self-Scout" if is_c9 else "Opponent Anti-Strat"
    insights: list[dict[str, str]] = []
    used_spot_keys: set[tuple[str, str, str]] = set()

    placeable_spots = [h for h in hotspots if h["category"] == "placeable"]
    top_spot = placeable_spots[0] if placeable_spots else (hotspots[0] if hotspots else None)
    if top_spot:
        used_spot_keys.add(
            (top_spot["map"], top_spot["zone_label"], top_spot["dominant_ability"])
        )
        t_phrase = BUCKET_READABLE.get(top_spot["peak_timing"], top_spot["peak_timing"])
        agent_lbl = (
            f" ({top_spot['dominant_agent'].title()})"
            if top_spot["dominant_agent"]
            else ""
        )
        insights.append(
            {
                "type": "utility",
                "title": f"[{mode_tag}] High-Frequency {top_spot['dominant_ability'].title()}{agent_lbl} at {top_spot['map'].title()} • {top_spot['zone_label']}",
                "evidence": (
                    f"{tname} deploys {top_spot['dominant_ability']} ({top_spot['category']}) at "
                    f"{top_spot['zone_label']} [GRID ({int(top_spot['raw_x'])}, {int(top_spot['raw_y'])})] "
                    f"in {top_spot['rounds_used']}/{top_spot['total_rounds']} {top_spot['map'].title()} rounds ({top_spot['pct_of_rounds']}%) "
                    f"across {series_count} series (peak: {t_phrase})."
                ),
                "anti_strat": (
                    f"Counter-Play: Clear {top_spot['zone_label']} with shock/recon utility before executing "
                    f"or default away during {t_phrase}."
                    if not is_c9
                    else f"Self-Check: Vary {top_spot['dominant_ability']} placement off {top_spot['zone_label']} so opponents cannot farm predictable pre-utility clears."
                ),
            }
        )

    if op_profile["sniper_rounds"] > 0 and op_profile["players"]:
        lead = op_profile["players"][0]
        wr_diff = round(
            op_profile["win_rate_with_sniper_pct"]
            - op_profile["win_rate_without_sniper_pct"],
            1,
        )
        k_str = _plural(lead["kills"], "kill")
        fk_str = _plural(lead["first_kills"], "first kill")
        total_timed = op_profile.get("total_timed_engagements", 0)

        if total_timed > 0:
            lead_t = max(op_profile["timing_buckets"], key=lambda x: x["events"])
            t_phrase = BUCKET_READABLE.get(lead_t["bucket"], lead_t["bucket"])
            timing_sentence = f"{lead_t['pct']}% of logged sniper engagements occur during {t_phrase}."
            counter_sniper = (
                f"Counter-Play: Expect {lead['player_name']}'s sniper pressure during {t_phrase} — double-swing with flash/smoke utility and avoid dry-peeking primary lines."
                if not is_c9
                else f"Self-Check: Maintain buy discipline around {int(op_profile['avg_loadout_sniper_rounds'])} cr and vary {t_phrase} positioning to avoid anti-Op utility."
            )
        else:
            timing_sentence = "no live sniper damage/kills logged in these rounds (held primarily for lane control/deterrence)."
            counter_sniper = (
                f"Counter-Play: {lead['player_name']} holds long angles passively without dry-peeking — use info utility to confirm lane before fast execs."
                if not is_c9
                else f"Self-Check: Track {int(op_profile['avg_loadout_sniper_rounds'])} cr buy rounds where passive sniper holds lock down site pressure."
            )

        insights.append(
            {
                "type": "operator",
                "title": f"[{mode_tag}] Sniper Focus: {lead['player_name']} ({', '.join(a.title() for a in lead['agents']) or 'Flex'})",
                "evidence": (
                    f"{tname} fields heavy snipers in {op_profile['sniper_rounds']}/{op_profile['total_rounds']} rounds "
                    f"({op_profile['sniper_rate_pct']}%, avg loadout {int(op_profile['avg_loadout_sniper_rounds'])} cr). "
                    f"{lead['player_name']} holds {lead['share_pct']}% of sniper rounds ({k_str}, {fk_str}); "
                    f"{timing_sentence} Round win-rate delta with sniper: {wr_diff:+.1f}%."
                ),
                "anti_strat": counter_sniper,
            }
        )

    secondary_candidates = [
        h
        for h in hotspots
        if (h["map"], h["zone_label"], h["dominant_ability"]) not in used_spot_keys
        and h["category"] in ("recon", "placeable", "smoke")
    ]
    if secondary_candidates:
        recon_pref = [h for h in secondary_candidates if h["category"] == "recon"]
        r0 = recon_pref[0] if recon_pref else secondary_candidates[0]
        t_phrase = BUCKET_READABLE.get(r0["peak_timing"], r0["peak_timing"])
        agent_name = r0["dominant_agent"].title() or "Team"
        insights.append(
            {
                "type": "recon" if r0["category"] == "recon" else "utility",
                "title": f"[{mode_tag}] {r0['category'].title()} Tendency: {r0['dominant_ability'].title()} at {r0['map'].title()} • {r0['zone_label']}",
                "evidence": (
                    f"{agent_name} uses {r0['dominant_ability']} at {r0['zone_label']} in "
                    f"{r0['rounds_used']}/{r0['total_rounds']} {r0['map'].title()} rounds ({r0['pct_of_rounds']}%) "
                    f"primarily during {t_phrase}."
                ),
                "anti_strat": (
                    f"Counter-Play: Deny {r0['dominant_ability']} on contact during {t_phrase} "
                    "or bait utility on one site while scaling opposite."
                    if not is_c9
                    else f"Self-Check: Stagger {r0['dominant_ability']} timing during {t_phrase} so opponents cannot predict your info cycle."
                ),
            }
        )

    if not insights:
        insights.append(
            {
                "type": "info",
                "title": "No Matching Utility or Sniper Events",
                "evidence": f"Current filter spans {total_rounds} rounds, but 0 utility casts or sniper plays matched this specific player/agent/weapon slice.",
                "anti_strat": "Reset Player or Weapon filters to All to view full tactical patterns for these rounds.",
            }
        )

    return insights


def build_compare_report(
    index: MetadataIndex,
    team_a_id: str = "79",
    team_b_id: str = "97",
    map_name: str = "all",
    side: str = "all",
    category: str = "all",
    weapon: str = "all",
    time_window: str = "all",
) -> dict[str, Any]:
    """Compare Cloud9 Self-Scout vs an Opponent team side-by-side on identical filters."""
    rep_a = build_scouting_report(
        index=index,
        team_id=team_a_id,
        map_name=map_name,
        side=side,
        category=category,
        weapon=weapon,
        time_window=time_window,
    )
    rep_b = build_scouting_report(
        index=index,
        team_id=team_b_id,
        map_name=map_name,
        side=side,
        category=category,
        weapon=weapon,
        time_window=time_window,
    )
    h2h = index.get_head_to_head(team_a_id, team_b_id, map_name)

    name_a = rep_a["summary"]["team_name"]
    name_b = rep_b["summary"]["team_name"]

    # Build aligned callout contention table across shared (map, callout) locations
    hs_a = {(h["map"], h["zone_label"]): h for h in rep_a["utility"]["hotspots"]}
    hs_b = {(h["map"], h["zone_label"]): h for h in rep_b["utility"]["hotspots"]}
    all_keys = set(hs_a.keys()) | set(hs_b.keys())

    callout_deltas: list[dict[str, Any]] = []
    for k in all_keys:
        ha = hs_a.get(k)
        hb = hs_b.get(k)
        pct_a = ha["pct_of_rounds"] if ha else 0.0
        pct_b = hb["pct_of_rounds"] if hb else 0.0
        callout_deltas.append(
            {
                "map": k[0],
                "callout": k[1],
                "super_region": (ha or hb)["super_region"],
                "team_a_pct": pct_a,
                "team_a_ability": ha["dominant_ability"] if ha else "—",
                "team_a_agent": ha["dominant_agent"] if ha else "",
                "team_a_cat": ha["category"] if ha else "other",
                "team_b_pct": pct_b,
                "team_b_ability": hb["dominant_ability"] if hb else "—",
                "team_b_agent": hb["dominant_agent"] if hb else "",
                "team_b_cat": hb["category"] if hb else "other",
                "diff_pct": round(pct_a - pct_b, 1),
                "combined_pct": round(pct_a + pct_b, 1),
            }
        )
    callout_deltas.sort(key=lambda r: -r["combined_pct"])

    # Generate concise matchup edges
    sum_a, sum_b = rep_a["summary"], rep_b["summary"]
    op_a, op_b = rep_a["operator_profile"], rep_b["operator_profile"]

    place_per_rnd_a = round(sum_a["placeable_casts"] / max(1, sum_a["rounds_analyzed"]), 2)
    place_per_rnd_b = round(sum_b["placeable_casts"] / max(1, sum_b["rounds_analyzed"]), 2)

    matchup_edges: list[dict[str, str]] = []
    if sum_a["rounds_analyzed"] > 0 and sum_b["rounds_analyzed"] > 0:
        anchor_a = rep_a["utility"]["hotspots"][0] if rep_a["utility"]["hotspots"] else None
        anchor_b = rep_b["utility"]["hotspots"][0] if rep_b["utility"]["hotspots"] else None
        if anchor_a and anchor_b:
            matchup_edges.append(
                {
                    "type": "utility",
                    "title": f"Sentinel / Utility Priority Edge: {name_a} vs {name_b}",
                    "evidence": (
                        f"{name_a} averages {place_per_rnd_a} placeables/round (top zone: {anchor_a['map'].title()} {anchor_a['zone_label']} "
                        f"@ {anchor_a['pct_of_rounds']}% via {anchor_a['dominant_ability']}). "
                        f"{name_b} averages {place_per_rnd_b} placeables/round (top zone: {anchor_b['map'].title()} {anchor_b['zone_label']} "
                        f"@ {anchor_b['pct_of_rounds']}% via {anchor_b['dominant_ability']})."
                    ),
                    "anti_strat": (
                        f"Gameplan: Respect {name_b}'s setup at {anchor_b['zone_label']} ({anchor_b['dominant_ability']}) while varying {name_a}'s own {anchor_a['zone_label']} anchor to avoid counter-strats."
                    ),
                }
            )

        lead_a = op_a["players"][0]["player_name"] if op_a["players"] else "None"
        lead_b = op_b["players"][0]["player_name"] if op_b["players"] else "None"
        matchup_edges.append(
            {
                "type": "operator",
                "title": f"Sniper Matchup: {lead_a} ({op_a['sniper_rate_pct']}%) vs {lead_b} ({op_b['sniper_rate_pct']}%)",
                "evidence": (
                    f"{name_a} runs snipers in {op_a['sniper_rate_pct']}% of rounds (Win Rate: {op_a['win_rate_with_sniper_pct']}%, avg {int(op_a['avg_loadout_sniper_rounds'])} cr) "
                    f"vs {name_b} at {op_b['sniper_rate_pct']}% (Win Rate: {op_b['win_rate_with_sniper_pct']}%, avg {int(op_b['avg_loadout_sniper_rounds'])} cr)."
                ),
                "anti_strat": (
                    f"Gameplan: When facing {name_b} near {int(op_b['avg_loadout_sniper_rounds'])} cr buy rounds, track {lead_b}'s early sightlines and save flash/recon utility."
                ),
            }
        )

    return {
        "team_a": {
            "summary": sum_a,
            "operator_profile": op_a,
            "top_hotspots": rep_a["utility"]["hotspots"][:6],
            "placeables_per_round": place_per_rnd_a,
            "points": rep_a["utility"]["points"][:600],
        },
        "team_b": {
            "summary": sum_b,
            "operator_profile": op_b,
            "top_hotspots": rep_b["utility"]["hotspots"][:6],
            "placeables_per_round": place_per_rnd_b,
            "points": rep_b["utility"]["points"][:600],
        },
        "head_to_head": h2h,
        "callout_deltas": callout_deltas[:15],
        "matchup_edges": matchup_edges,
        "map_overlay": get_map_landmarks(map_name)
        if (map_name and map_name != "all")
        else None,
    }
