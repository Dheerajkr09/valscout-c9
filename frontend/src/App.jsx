import React, { useEffect, useState } from "react";
import CompareView from "./components/CompareView";
import TacticalMap, { CATEGORY_COLORS } from "./components/TacticalMap";

const API_BASE =
  window.location.port === "5173" ? "http://127.0.0.1:8000" : "";

function cleanTeamName(name) {
  return (name || "").replace(/\s*\(\d+\)$/, "");
}

export default function App() {
  const [mode, setMode] = useState("single"); // "single" | "compare"
  const [filterOpts, setFilterOpts] = useState(null);
  const [filters, setFilters] = useState({
    team_id: "79",
    opponent_id: "97",
    map_name: "fracture",
    side: "all",
    agent: "all",
    category: "all",
    weapon: "all",
    patch: "all",
    player_id: "all",
    time_window: "all",
  });
  const [report, setReport] = useState(null);
  const [compareData, setCompareData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedHotspot, setSelectedHotspot] = useState(null);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [showAllOpPlayers, setShowAllOpPlayers] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_BASE}/api/filters`, { signal: controller.signal })
      .then((r) => r.json())
      .then((data) => {
        setFilterOpts(data);
        const nonC9 = (data.teams || []).find((t) => !t.is_cloud9);
        if (nonC9) {
          setFilters((prev) => ({ ...prev, opponent_id: nonC9.team_id }));
        }
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          setError(`Failed to load filters: ${err.message}`);
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");

    if (mode === "single") {
      const { opponent_id, ...scoutParams } = filters;
      const params = new URLSearchParams(scoutParams);
      fetch(`${API_BASE}/api/scout?${params.toString()}`, {
        signal: controller.signal,
      })
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((data) => {
          setReport(data);
          setSelectedHotspot(null);
          setShowAllOpPlayers(false);
        })
        .catch((err) => {
          if (err.name !== "AbortError") {
            setError(`Scouting query error: ${err.message}`);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    } else {
      const params = new URLSearchParams({
        team_a_id: filters.team_id === "all" ? "79" : filters.team_id,
        team_b_id: filters.opponent_id,
        map_name: filters.map_name,
        side: filters.side,
        category: filters.category,
        weapon: filters.weapon,
        time_window: filters.time_window,
      });
      fetch(`${API_BASE}/api/compare?${params.toString()}`, {
        signal: controller.signal,
      })
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((data) => setCompareData(data))
        .catch((err) => {
          if (err.name !== "AbortError") {
            setError(`Compare query error: ${err.message}`);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }

    return () => controller.abort();
  }, [filters, mode]);

  const updateFilter = (key, value) => {
    setFilters((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "team_id") {
        next.player_id = "all";
        if (value !== "all" && filterOpts?.teams) {
          const teamObj = filterOpts.teams.find((t) => t.team_id === value);
          if (
            teamObj &&
            teamObj.maps?.length &&
            prev.map_name !== "all" &&
            !teamObj.maps.includes(prev.map_name)
          ) {
            next.map_name = teamObj.maps[0];
          }
        }
      }
      return next;
    });
  };

  const teams = filterOpts?.teams || [];
  const selectedTeamObj = teams.find((t) => t.team_id === filters.team_id);
  const priorityRivals = ["NRG", "G2 Esports", "Sentinels", "100 Thieves", "Evil Geniuses", "LOUD"];
  const quickTeams =
    mode === "compare"
      ? [
          ...priorityRivals
            .map((name) => teams.find((t) => cleanTeamName(t.name) === name))
            .filter(Boolean),
          ...teams.filter((t) => !priorityRivals.includes(cleanTeamName(t.name))),
        ]
          .filter(
            (t) =>
              t.team_id !== filters.team_id &&
              !(selectedTeamObj?.is_cloud9 && t.is_cloud9)
          )
          .slice(0, 6)
      : teams.slice(0, 6);
  const availableMaps =
    mode === "single" && selectedTeamObj?.maps?.length && filters.team_id !== "all"
      ? selectedTeamObj.maps
      : filterOpts?.maps || [];

  const summary =
    mode === "single" ? report?.summary : compareData?.team_a?.summary;
  const op =
    mode === "single"
      ? report?.operator_profile
      : compareData?.team_a?.operator_profile;
  const hotspots = report?.utility?.hotspots || [];
  const breakdown = report?.utility?.ability_breakdown || [];
  const visibleOpPlayers =
    showAllOpPlayers || !op?.players
      ? op?.players || []
      : op.players.slice(0, 8);

  const sniperWrHigher =
    op && op.sniper_rounds > 0
      ? op.win_rate_with_sniper_pct >= op.win_rate_without_sniper_pct
      : false;

  const exportCoachBrief = () => {
    if (!report) return;
    const lines = [
      `# ${summary?.team_name} — ${filters.map_name.toUpperCase()} (${filters.side}) Scouting Brief`,
      `Rounds Analyzed: ${summary?.rounds_analyzed} | Series: ${summary?.series_analyzed} | Sniper Rate: ${op?.sniper_rate_pct}%`,
      "",
      "## Key Tactical Insights",
      ...(report.insights || []).map(
        (i) => `- **${i.title}**\n  - Evidence: ${i.evidence}\n  - ${i.anti_strat}`
      ),
      "",
      "## Top Utility Hotspots",
      ...hotspots.slice(0, 5).map(
        (h, idx) =>
          `${idx + 1}. ${h.dominant_ability} (${h.category}) @ ${h.zone_label} — ${h.rounds_used}/${h.total_rounds} (${h.pct_of_rounds}%) [${h.peak_timing}]`
      ),
    ];
    navigator.clipboard?.writeText(lines.join("\n")).then(() => {
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 2000);
    });
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-wrap">
          <div className="brand-badge">C9</div>
          <div>
            <h1 className="brand-title">
              ValScout C9 — VALORANT Tactical Scouting & Operator Profiler
            </h1>
            <p className="brand-sub">
              Official map blueprints, pro site callouts, Sentinel anchors & self-scout vs opponent comparisons
            </p>
          </div>
        </div>

        <div className="kpi-strip">
          <div className="kpi-pill">
            <span>Series</span>
            <strong>{summary?.series_analyzed ?? "-"}</strong>
          </div>
          <div className="kpi-pill">
            <span>Rounds</span>
            <strong>{summary?.rounds_analyzed ?? "-"}</strong>
          </div>
          <div className="kpi-pill">
            <span>Placeables</span>
            <strong style={{ color: "#fbbf24" }}>
              {summary?.placeable_casts ?? "-"}
            </strong>
          </div>
          <div className="kpi-pill">
            <span>Sniper Rate</span>
            <strong style={{ color: "#f87171" }}>
              {op ? `${op.sniper_rate_pct}%` : "-"}
            </strong>
          </div>
        </div>
      </header>

      <section className="filter-panel">
        <div className="mode-bar">
          <div className="mode-tabs" role="tablist" aria-label="Scouting View Mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "single"}
              className={`mode-tab ${mode === "single" ? "active" : ""}`}
              onClick={() => setMode("single")}
            >
              Single Team Scout
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "compare"}
              className={`mode-tab ${mode === "compare" ? "active" : ""}`}
              onClick={() => {
                if (filters.team_id === "all") updateFilter("team_id", "79");
                setMode("compare");
              }}
            >
              Self-Scout vs Opponent Compare
            </button>
          </div>

          {summary?.sampled && (
            <span className="scale-pill mono">
              Fast Sample: latest {summary.series_analyzed} / {summary.series_total_matching} matching series (pick 1 team for 100%)
            </span>
          )}
        </div>

        <div className="preset-row">
          <span className="preset-label">
            {mode === "compare" ? "Quick Opponents:" : "Quick Teams:"}
          </span>
          {quickTeams.map((t) => {
            const isSelected =
              mode === "compare"
                ? filters.opponent_id === t.team_id
                : filters.team_id === t.team_id;
            return (
              <button
                key={t.team_id}
                type="button"
                className={`preset-btn ${isSelected ? "active" : ""}`}
                onClick={() =>
                  updateFilter(mode === "compare" ? "opponent_id" : "team_id", t.team_id)
                }
              >
                {mode === "single" && t.is_cloud9
                  ? `★ ${cleanTeamName(t.name)} (Self-Scout)`
                  : cleanTeamName(t.name)}
              </button>
            );
          })}
        </div>

        <div className="filter-grid">
          <div className="field">
            <label htmlFor="filter-team">
              {mode === "compare" ? "Team A (Primary)" : "Team"}
            </label>
            <select
              id="filter-team"
              name="team_id"
              value={mode === "compare" && filters.team_id === "all" ? "79" : filters.team_id}
              onChange={(e) => updateFilter("team_id", e.target.value)}
            >
              {mode === "single" && <option value="all">All Teams</option>}
              {teams.map((t) => (
                <option key={t.team_id} value={t.team_id}>
                  {cleanTeamName(t.name)}
                </option>
              ))}
            </select>
          </div>

          {mode === "compare" && (
            <div className="field">
              <label htmlFor="filter-opponent">Team B (Opponent)</label>
              <select
                id="filter-opponent"
                name="opponent_id"
                value={filters.opponent_id}
                onChange={(e) => updateFilter("opponent_id", e.target.value)}
              >
                {teams.map((t) => (
                  <option key={t.team_id} value={t.team_id}>
                    {cleanTeamName(t.name)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="field">
            <label htmlFor="filter-map">Map</label>
            <select
              id="filter-map"
              name="map_name"
              value={filters.map_name}
              onChange={(e) => updateFilter("map_name", e.target.value)}
            >
              <option value="all">All Maps</option>
              {availableMaps.map((m) => (
                <option key={m} value={m}>
                  {m.toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="filter-side">Side</label>
            <select
              id="filter-side"
              name="side"
              value={filters.side}
              onChange={(e) => updateFilter("side", e.target.value)}
            >
              <option value="all">Both Sides</option>
              <option value="defender">Defender</option>
              <option value="attacker">Attacker</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="filter-category">Utility Priority</label>
            <select
              id="filter-category"
              name="category"
              value={filters.category}
              onChange={(e) => updateFilter("category", e.target.value)}
            >
              <option value="all">All Categories</option>
              <option value="placeable">Placeable (Sentinel)</option>
              <option value="recon">Recon / Info</option>
              <option value="smoke">Smokes / Control</option>
              <option value="stall">Stall / Molly</option>
              <option value="flash">Flashes</option>
            </select>
          </div>

          {mode === "single" && (
            <div className="field">
              <label htmlFor="filter-agent">Agent</label>
              <select
                id="filter-agent"
                name="agent"
                value={filters.agent}
                onChange={(e) => updateFilter("agent", e.target.value)}
              >
                <option value="all">All Agents</option>
                {(filterOpts?.agents || []).map((a) => (
                  <option key={a} value={a}>
                    {a.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="field">
            <label htmlFor="filter-weapon">Sniper Weapon</label>
            <select
              id="filter-weapon"
              name="weapon"
              value={filters.weapon}
              onChange={(e) => updateFilter("weapon", e.target.value)}
            >
              <option value="all">All Snipers</option>
              <option value="operator">Operator</option>
              <option value="outlaw">Outlaw</option>
              <option value="marshal">Marshal</option>
            </select>
          </div>

          {mode === "single" && (
            <div className="field">
              <label htmlFor="filter-player">Player</label>
              <select
                id="filter-player"
                name="player_id"
                value={filters.player_id}
                onChange={(e) => updateFilter("player_id", e.target.value)}
              >
                <option value="all">All Players</option>
                {(report?.available_players || []).map((p) => (
                  <option key={p.player_id} value={p.player_id}>
                    {p.player_name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="field">
            <label htmlFor="filter-timing">Timing Window</label>
            <select
              id="filter-timing"
              name="time_window"
              value={filters.time_window}
              onChange={(e) => updateFilter("time_window", e.target.value)}
            >
              <option value="all">All Timings</option>
              <option value="pre-round">Pre-Round (Buy)</option>
              <option value="0-20s">0-20s (Early)</option>
              <option value="20-40s">20-40s (Mid)</option>
              <option value="40s+">40s+ (Late)</option>
            </select>
          </div>
        </div>
      </section>

      {loading && (
        <div className="status-banner">Loading GRID tactical scouting report...</div>
      )}
      {error && <div className="status-banner">{error}</div>}

      {mode === "compare" && compareData && (
        <CompareView
          compareData={compareData}
          mapName={filters.map_name}
          onSelectMap={(m) => updateFilter("map_name", m)}
        />
      )}

      {mode === "single" && report && (
        <main className="main-grid">
          <div>
            <TacticalMap
              points={report.utility.points}
              totalCandidates={
                summary?.total_plotted_candidates ?? report.utility.points.length
              }
              hotspots={hotspots}
              sniperPositions={op.positions}
              mapName={filters.map_name}
              mapOverlay={report.map_overlay}
              selectedHotspot={selectedHotspot}
              onSelectHotspot={setSelectedHotspot}
            />

            <div className="card">
              <div className="card-head">
                <h2>Top Utility Anchors & Official Callouts</h2>
                <span className="muted">Priority: Placeable Sentinel Tech first</span>
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Callout / Map</th>
                    <th>Ability</th>
                    <th>Type</th>
                    <th>Freq (Rounds)</th>
                    <th>Peak Time</th>
                  </tr>
                </thead>
                <tbody>
                  {hotspots.slice(0, 10).map((h, i) => {
                    const sel =
                      selectedHotspot &&
                      selectedHotspot.zone_label === h.zone_label &&
                      selectedHotspot.map === h.map &&
                      selectedHotspot.dominant_ability === h.dominant_ability;
                    return (
                      <tr
                        key={`${h.map}-${h.zone_label}-${h.dominant_ability}-${i}`}
                        className={`clickable ${sel ? "selected" : ""}`}
                        onClick={() => setSelectedHotspot(h)}
                      >
                        <td className="mono">{i + 1}</td>
                        <td>
                          <strong>{h.zone_label}</strong>
                          <div className="muted">{h.map.toUpperCase()}</div>
                        </td>
                        <td>
                          <strong>{h.dominant_ability}</strong>
                          <div className="muted">{h.dominant_agent}</div>
                        </td>
                        <td>
                          <span className={`cat-tag cat-${h.category}`}>
                            {h.category}
                          </span>
                        </td>
                        <td className="mono">
                          {h.rounds_used}/{h.total_rounds} ({h.pct_of_rounds}%)
                        </td>
                        <td className="mono">{h.peak_timing}</td>
                      </tr>
                    );
                  })}
                  {!hotspots.length && (
                    <tr>
                      <td colSpan={6} className="muted">
                        No utility casts match the current filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <div className="card">
              <div className="card-head">
                <h2>Coach Actionable Scouting Briefs</h2>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="muted">{cleanTeamName(summary?.team_name)}</span>
                  <button
                    type="button"
                    className={`preset-btn ${copiedBrief ? "active" : ""}`}
                    onClick={exportCoachBrief}
                  >
                    {copiedBrief ? "Copied Markdown Brief" : "Copy Coach Brief"}
                  </button>
                </div>
              </div>
              <div className="insight-list">
                {(report.insights || []).map((ins, i) => (
                  <div key={i} className={`insight-card ${ins.type}`}>
                    <div className="insight-title">{ins.title}</div>
                    <div className="insight-evidence">{ins.evidence}</div>
                    <div className="insight-counter">{ins.anti_strat}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <div className="card-head">
                <h2>Operator & Sniper Tendency Profiler</h2>
                <span className="muted">
                  {op.sniper_rounds}/{op.total_rounds} rounds
                </span>
              </div>

              <div className="possession-banner">{op.possession_pattern}</div>

              <div className="stat-grid">
                <div className="stat-box">
                  <span>Win Rate WITH Sniper</span>
                  <strong
                    style={{
                      color:
                        op.sniper_rounds === 0
                          ? "#94a3b8"
                          : sniperWrHigher
                          ? "#22c55e"
                          : "#f59e0b",
                    }}
                  >
                    {op.sniper_rounds > 0
                      ? `${op.win_rate_with_sniper_pct}%`
                      : "—"}
                  </strong>
                </div>
                <div className="stat-box">
                  <span>Win Rate WITHOUT Sniper</span>
                  <strong>{op.win_rate_without_sniper_pct}%</strong>
                </div>
                <div className="stat-box">
                  <span>Avg Loadout (Sniper Rounds)</span>
                  <strong className="mono">
                    {op.sniper_rounds > 0
                      ? `${op.avg_loadout_sniper_rounds} cr`
                      : "—"}
                  </strong>
                </div>
                <div className="stat-box">
                  <span>Avg Loadout (Non-Sniper)</span>
                  <strong className="mono">
                    {op.avg_loadout_non_sniper_rounds} cr
                  </strong>
                </div>
              </div>

              <div className="muted" style={{ marginBottom: 6 }}>
                Engagement Timing Post-Freezetime
                {filters.time_window !== "all" ? " (All-Round Distribution)" : ""}
              </div>
              <div className="bars-wrap">
                {op.timing_buckets.map((tb) => (
                  <div key={tb.bucket} className="bar-row">
                    <span className="mono">{tb.bucket}</span>
                    <div className="bar-track">
                      <div
                        className="bar-fill danger"
                        style={{ width: tb.pct > 0 ? `${Math.max(4, tb.pct)}%` : "0%" }}
                      />
                    </div>
                    <span className="mono bar-val">
                      {tb.events} ({tb.pct}%)
                    </span>
                  </div>
                ))}
              </div>

              <table className="data-table">
                <thead>
                  <tr>
                    <th>Player</th>
                    <th>Agents</th>
                    <th>Rounds</th>
                    <th>Share</th>
                    <th>Kills / FK</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleOpPlayers.map((p) => (
                    <tr key={p.player_id}>
                      <td>
                        <strong>{p.player_name}</strong>
                      </td>
                      <td className="muted">{p.agents.join(", ")}</td>
                      <td className="mono">{p.rounds_held}</td>
                      <td className="mono">{p.share_pct}%</td>
                      <td className="mono">
                        {p.kills} / {p.first_kills}
                      </td>
                    </tr>
                  ))}
                  {!op.players.length && (
                    <tr>
                      <td colSpan={5} className="muted">
                        No sniper rounds recorded for current filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              {op.players.length > 8 && (
                <div style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="preset-btn"
                    onClick={() => setShowAllOpPlayers((v) => !v)}
                  >
                    {showAllOpPlayers
                      ? "Show top 8 players"
                      : `Show all (${op.players.length}) players`}
                  </button>
                </div>
              )}
            </div>

            <div className="card">
              <div className="card-head">
                <h2>Ability Usage Breakdown</h2>
                <span className="muted">Top 8 by round %</span>
              </div>
              <div className="bars-wrap">
                {breakdown.slice(0, 8).map((ab) => (
                  <div key={`${ab.ability}-${ab.category}`} className="bar-row">
                    <span className="bar-label" title={`${ab.ability} (${ab.category})`}>
                      <i
                        className="dot"
                        style={{
                          background: CATEGORY_COLORS[ab.category] || CATEGORY_COLORS.other,
                          flexShrink: 0,
                        }}
                      />
                      {ab.ability}
                    </span>
                    <div className="bar-track">
                      <div
                        className={`bar-fill ${ab.category}`}
                        style={{
                          width:
                            ab.pct_of_rounds > 0
                              ? `${Math.min(100, Math.max(4, ab.pct_of_rounds))}%`
                              : "0%",
                        }}
                      />
                    </div>
                    <span className="mono bar-val">
                      {ab.casts} ({ab.pct_of_rounds}%)
                    </span>
                  </div>
                ))}
                {!breakdown.length && (
                  <div className="muted">
                    No ability casts match the current filters.
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
