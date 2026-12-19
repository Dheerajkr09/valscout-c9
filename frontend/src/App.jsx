import React, { useEffect, useState } from "react";
import CompareView from "./components/CompareView";
import TacticalMap, { CATEGORY_COLORS } from "./components/TacticalMap";

const API_BASE =
  window.location.port === "5173" ? "http://127.0.0.1:8000" : "";

function cleanTeamName(name) {
  return (name || "").replace(/\s*\(\d+\)$/, "");
}

function getAvailableMaps(targetMode, teamId, opponentId, opts) {
  const teamList = opts?.teams || [];
  const allMaps = opts?.maps || [];
  if (targetMode === "single") {
    if (teamId === "all") return [...allMaps].sort();
    const t = teamList.find((x) => x.team_id === teamId);
    return t?.maps?.length ? [...t.maps].sort() : [...allMaps].sort();
  }
  const aId = teamId === "all" ? "79" : teamId;
  const tA = teamList.find((x) => x.team_id === aId);
  const tB = teamList.find((x) => x.team_id === opponentId);
  const union = Array.from(new Set([...(tA?.maps || []), ...(tB?.maps || [])]));
  return (union.length ? union : allMaps).slice().sort();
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
  const [showAllAnchors, setShowAllAnchors] = useState(false);

  useEffect(() => {
    const scrollables = document.querySelectorAll(".scrollable-content");
    scrollables.forEach((el) => {
      el.scrollTop = 0;
    });
  }, [filters.map_name, mode]);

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
      }
      if (key === "team_id" || key === "opponent_id") {
        const nextMaps = getAvailableMaps(
          mode,
          next.team_id,
          next.opponent_id,
          filterOpts
        );
        if (
          next.map_name !== "all" &&
          nextMaps.length &&
          !nextMaps.includes(next.map_name)
        ) {
          next.map_name = nextMaps[0];
        }
      }
      return next;
    });
  };

  const switchMode = (targetMode) => {
    setFilters((prev) => {
      const nextTeamId =
        targetMode === "compare" && prev.team_id === "all" ? "79" : prev.team_id;
      const nextMaps = getAvailableMaps(
        targetMode,
        nextTeamId,
        prev.opponent_id,
        filterOpts
      );
      const nextMap =
        prev.map_name !== "all" &&
        nextMaps.length &&
        !nextMaps.includes(prev.map_name)
          ? nextMaps[0]
          : prev.map_name;
      if (nextTeamId === prev.team_id && nextMap === prev.map_name) {
        return prev;
      }
      return { ...prev, team_id: nextTeamId, map_name: nextMap };
    });
    setMode(targetMode);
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
  const availableMaps = getAvailableMaps(
    mode,
    filters.team_id,
    filters.opponent_id,
    filterOpts
  );

  const summary =
    mode === "single" ? report?.summary : compareData?.team_a?.summary;
  const op =
    mode === "single"
      ? report?.operator_profile
      : compareData?.team_a?.operator_profile;
  const hotspots = [...(report?.utility?.hotspots || [])].sort((a, b) => b.pct_of_rounds - a.pct_of_rounds);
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
  
  const exportCompareBrief = () => {
    if (!compareData) return;
    const { team_a, team_b, head_to_head, matchup_edges, callout_deltas } = compareData;
    const matchLabel = head_to_head.maps_played === 1 ? "Match" : "Matches";
    const lines = [
      `# ${team_a.summary.team_name} vs ${team_b.summary.team_name} — ${filters.map_name.toUpperCase()} Matchup Brief`,
      `Head-to-Head: ${head_to_head.maps_played} ${matchLabel} (${team_a.summary.team_name} ${head_to_head.team_a_wins} - ${head_to_head.team_b_wins} ${team_b.summary.team_name})`,
      "",
      "## Tactical Matchup Edges",
      ...matchup_edges.map(e => `- **${e.title}**\n  - Evidence: ${e.evidence}\n  - ${e.anti_strat}`),
      "",
      "## Top Contested Callouts",
      ...callout_deltas.slice(0, 5).map(r => `- ${r.callout}: ${team_a.summary.team_name} ${r.team_a_pct}% vs ${team_b.summary.team_name} ${r.team_b_pct}%`)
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
            <h1 className="brand-title">ValScout C9</h1>
            <p className="brand-sub">AI-ML Geo-Intelligence Command Center</p>
          </div>
        </div>

        <div className="kpi-strip">
          <div className="kpi-item">
            <span>{mode === "compare" ? "Head-to-Head" : "Series"}</span>
            <strong className="mono">
              {mode === "compare" 
                ? `${compareData?.head_to_head.team_a_wins}-${compareData?.head_to_head.team_b_wins}`
                : (summary?.series_analyzed ?? "-")
              }
            </strong>
          </div>
          <div className="kpi-item">
            <span>Rounds</span>
            <strong className="mono">
              {mode === "compare"
                ? `${compareData?.team_a.summary.rounds_analyzed} vs ${compareData?.team_b.summary.rounds_analyzed}`
                : (summary?.rounds_analyzed ?? "-")
              }
            </strong>
          </div>
          <div className="kpi-item">
            <span>
              {mode === "compare" 
                ? "Utility Delta" 
                : (filters.category === "all" || filters.category === "placeable" 
                    ? "Sentinel Utility" 
                    : `${filters.category.charAt(0).toUpperCase() + filters.category.slice(1)} Utility`)
              }
            </span>
            <strong className="mono" style={{ color: "var(--accent-amber)" }}>
              {mode === "compare"
                ? `${(compareData?.team_a.summary.placeable_casts - compareData?.team_b.summary.placeable_casts) > 0 ? "+" : ""}${compareData?.team_a.summary.placeable_casts - compareData?.team_b.summary.placeable_casts}`
                : (filters.category === "all" || filters.category === "placeable" 
                    ? (summary?.placeable_casts ?? "-") 
                    : (summary?.total_utility_casts ?? "-"))
              }
            </strong>
          </div>
          <div className="kpi-item">
            <span>Sniper Rate</span>
            <strong className="mono" style={{ color: "var(--sniper)" }}>
              {mode === "compare"
                ? `${compareData?.team_a.operator_profile.sniper_rate_pct}% / ${compareData?.team_b.operator_profile.sniper_rate_pct}%`
                : (op ? `${op.sniper_rate_pct}%` : "-")
              }
            </strong>
          </div>
        </div>
      </header>

      <div className="command-center">
        <div className="hero-map-container">
          {mode === "single" && report ? (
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
              onSelectMap={(m) => updateFilter("map_name", m)}
              availableMaps={availableMaps}
              isHero={true}
            />
          ) : mode === "compare" && compareData ? (
            <CompareView
              compareData={compareData}
              mapName={filters.map_name}
              onSelectMap={(m) => updateFilter("map_name", m)}
              isHero={true}
            />
          ) : (
            <div className="status-banner" style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)" }}>
              {loading ? "Initializing Tactical Intelligence..." : "Select a team to begin scouting"}
            </div>
          )}
          <div className="scanning-overlay" />
        </div>

        {/* Left Sidebar: Filters & Anchors */}
        <aside className="sidebar-overlay sidebar-left">
          <div className="floating-card glass-panel">
            <div className="card-head">
              <h2>Mission Parameters</h2>
              <div className="mode-tabs" style={{ background: "rgba(0,0,0,0.2)" }}>
                <button
                  type="button"
                  className={`mode-tab ${mode === "single" ? "active" : ""}`}
                  onClick={() => switchMode("single")}
                >
                  Scout
                </button>
                <button
                  type="button"
                  className={`mode-tab ${mode === "compare" ? "active" : ""}`}
                  onClick={() => switchMode("compare")}
                >
                  Compare
                </button>
              </div>
            </div>
            <div className="scrollable-content filter-panel-compact">
              <div className="filter-grid-compact">
                <div className="field">
                  <label htmlFor="team-a-select">{mode === "compare" ? "Team A" : "Primary Team"}</label>
                  <select
                    id="team-a-select"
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
                    <label htmlFor="team-b-select">Team B</label>
                    <select
                      id="team-b-select"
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
                  <label htmlFor="map-select">Tactical Map</label>
                  <select
                    id="map-select"
                    name="map_name"
                    value={filters.map_name}
                    onChange={(e) => updateFilter("map_name", e.target.value)}
                  >
                    <option value="all">All Maps</option>
                    {availableMaps.map((m) => (
                      <option key={m} value={m}>{m.toUpperCase()}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="side-select">Side</label>
                  <select 
                    id="side-select"
                    name="side"
                    value={filters.side} 
                    onChange={(e) => updateFilter("side", e.target.value)}
                  >
                    <option value="all">Both</option>
                    <option value="defender">Defender</option>
                    <option value="attacker">Attacker</option>
                  </select>
                </div>
              </div>

              <div className="field">
                <label htmlFor="category-select">Utility Priority</label>
                <select 
                  id="category-select"
                  name="category"
                  value={filters.category} 
                  onChange={(e) => updateFilter("category", e.target.value)}
                >
                  <option value="all">All Categories</option>
                  <option value="placeable">Placeable (Sentinel)</option>
                  <option value="recon">Recon / Info</option>
                  <option value="smoke">Smokes</option>
                  <option value="stall">Stall</option>
                  <option value="flash">Flashes</option>
                </select>
              </div>

              {mode === "single" && hotspots.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <div className="ai-metric-label" style={{ marginBottom: 8 }}>
                    <span>TOP UTILITY ANCHORS</span>
                    <button 
                      className="mono" 
                      style={{ background: "none", border: "none", color: "var(--c9-blue)", cursor: "pointer", fontSize: 10, padding: 0 }}
                      onClick={() => setShowAllAnchors(!showAllAnchors)}
                    >
                      {showAllAnchors ? "Show less" : `${hotspots.length} detected`}
                    </button>
                  </div>
                  <div className="scrollable-content" style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: showAllAnchors ? "300px" : "auto", overflowY: showAllAnchors ? "auto" : "visible" }}>
                    {(showAllAnchors ? hotspots : hotspots.slice(0, 5)).map((h, i) => (
                      <div 
                        key={i} 
                        className={`clickable insight-card-modern ${selectedHotspot === h ? "active" : ""}`}
                        style={{ padding: "8px 12px", cursor: "pointer", borderLeft: `3px solid ${CATEGORY_COLORS[h.category] || "#94a3b8"}` }}
                        onClick={() => setSelectedHotspot(h)}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <strong style={{ fontSize: 12 }}>{h.zone_label}</strong>
                          <span className="mono" style={{ fontSize: 11, color: "var(--c9-blue)" }}>{h.pct_of_rounds}%</span>
                        </div>
                        <div className="muted" style={{ fontSize: 10 }}>{h.dominant_ability} • {h.dominant_agent}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {mode === "compare" && compareData?.callout_deltas && (
                <div style={{ marginTop: 12 }}>
                  <div className="ai-metric-label" style={{ marginBottom: 8 }}>
                    <span>CONTESTED CALLOUTS</span>
                    <span className="mono">{compareData.callout_deltas.length} zones</span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {compareData.callout_deltas.slice(0, 6).map((row, idx) => (
                      <div key={idx} className="insight-card-modern" style={{ padding: "8px 12px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                          <strong style={{ fontSize: 11 }}>{row.callout}</strong>
                          <span className="mono" style={{ fontSize: 10, color: row.diff_pct > 0 ? "var(--c9-blue)" : "var(--opp-orange)" }}>
                            {row.diff_pct > 0 ? `+${row.diff_pct}%` : `${row.diff_pct}%`}
                          </span>
                        </div>
                        <div style={{ display: "flex", gap: 8, fontSize: 9 }} className="muted">
                          <span style={{ color: "var(--c9-blue)" }}>{row.team_a_pct}%</span>
                          <span>vs</span>
                          <span style={{ color: "var(--opp-orange)" }}>{row.team_b_pct}%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Right Sidebar: AI Insights & Profiler */}
        <aside className="sidebar-overlay sidebar-right">
          <div className="floating-card glass-panel">
            <div className="card-head">
              <h2>AI Tactical Intelligence</h2>
              <button
                className="preset-btn"
                style={{ fontSize: 10, padding: "2px 8px" }}
                onClick={mode === "compare" ? exportCompareBrief : exportCoachBrief}
              >
                {copiedBrief ? "Copied" : "Export Brief"}
              </button>
            </div>
            <div className="scrollable-content">
              {/* Single Mode Insights */}
              {mode === "single" && report?.insights && (
                <div style={{ marginBottom: 20 }}>
                  {report.insights.map((ins, i) => (
                    <div key={i} className="insight-card-modern">
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                        <div className="insight-title" style={{ color: "var(--c9-blue)", fontSize: 13 }}>{ins.title}</div>
                        <span className="confidence-badge">{ins.type?.toUpperCase() || "AI"} CONF</span>
                      </div>
                      <div className="insight-evidence" style={{ fontSize: 12, color: "#cbd5e1" }}>{ins.evidence}</div>
                      <div className="insight-counter" style={{ marginTop: 8, padding: "6px 10px", background: "rgba(0,174,239,0.05)", borderRadius: 6, borderLeft: "2px solid var(--c9-blue)" }}>
                        <span style={{ fontSize: 10, textTransform: "uppercase", display: "block", color: "var(--muted)", marginBottom: 2 }}>Recommended Counter</span>
                        {ins.anti_strat}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Compare Mode Insights */}
              {mode === "compare" && compareData && (
                <div style={{ marginBottom: 20 }}>
                  <div className="possession-banner" style={{ background: "rgba(0,174,239,0.05)", border: "1px solid var(--border)", marginBottom: 16 }}>
                    <div className="ai-metric-label">
                      <span>HEAD-TO-HEAD HISTORY</span>
                    </div>
                    <div className="mono" style={{ fontSize: 12, marginTop: 4 }}>
                      {compareData.head_to_head.maps_played} {compareData.head_to_head.maps_played === 1 ? "Match" : "Matches"}: {compareData.team_a.summary.team_name} {compareData.head_to_head.team_a_wins} - {compareData.head_to_head.team_b_wins} {compareData.team_b.summary.team_name}
                    </div>
                  </div>
                  
                  {(!compareData.matchup_edges || compareData.matchup_edges.length === 0 || compareData.team_b.summary.rounds_analyzed === 0) ? (
                    <div className="insight-card-modern" style={{ textAlign: "center", padding: "30px 20px" }}>
                      <div className="muted mono" style={{ fontSize: 11, marginBottom: 10 }}>INSUFFICIENT MATCHUP DATA</div>
                      <p style={{ fontSize: 12, color: "#94a3b8" }}>
                        {compareData.team_b.summary.rounds_analyzed === 0 
                          ? `No recorded rounds for ${compareData.team_b.summary.team_name} on ${filters.map_name.toUpperCase()}.`
                          : "Not enough shared tactical patterns to generate head-to-head matchup edges."}
                      </p>
                      <button 
                        className="preset-btn" 
                        style={{ marginTop: 15 }}
                        onClick={() => updateFilter("map_name", "all")}
                      >
                        View All Maps
                      </button>
                    </div>
                  ) : (
                    compareData.matchup_edges.map((ins, i) => (
                      <div key={i} className="insight-card-modern">
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                          <div className="insight-title" style={{ color: "var(--accent-cyan)", fontSize: 13 }}>{ins.title}</div>
                          <span className="confidence-badge" style={{ background: "rgba(6,182,212,0.1)", color: "var(--accent-cyan)", borderColor: "rgba(6,182,212,0.2)" }}>MATCHUP EDGE</span>
                        </div>
                        <div className="insight-evidence" style={{ fontSize: 12, color: "#cbd5e1" }}>{ins.evidence}</div>
                        <div className="insight-counter" style={{ marginTop: 8, padding: "6px 10px", background: "rgba(6,182,212,0.05)", borderRadius: 6, borderLeft: "2px solid var(--accent-cyan)" }}>
                          <span style={{ fontSize: 10, textTransform: "uppercase", display: "block", color: "var(--muted)", marginBottom: 2 }}>Anti-Strat Gameplan</span>
                          {ins.anti_strat}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* Common Operator Section (if data available) */}
              {op && mode === "single" && (
                <div className="card" style={{ background: "transparent", border: "none", padding: 0 }}>
                  <div className="ai-metric-label" style={{ marginBottom: 12 }}>
                    <span>OPERATOR TENDENCY</span>
                    <span className="mono">{op.sniper_rounds}/{op.total_rounds} RNDS</span>
                  </div>
                  
                  <div className="ai-metric-row">
                    <div className="ai-metric-label">
                      <span>Win Rate Impact</span>
                      <span className="mono">
                        {(op.win_rate_with_sniper_pct - op.win_rate_without_sniper_pct) > 0 ? "+" : ""}
                        {(op.win_rate_with_sniper_pct - op.win_rate_without_sniper_pct).toFixed(1)}%
                      </span>
                    </div>
                    <div className="ai-progress-bg">
                      <div className="ai-progress-fill" style={{ width: `${op.win_rate_with_sniper_pct}%`, background: op.win_rate_with_sniper_pct > op.win_rate_without_sniper_pct ? "var(--accent-emerald)" : "var(--accent-amber)" }} />
                    </div>
                  </div>

                  <div className="stat-grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 16 }}>
                    <div className="stat-box" style={{ padding: "8px 12px" }}>
                      <span>Loadout Avg</span>
                      <strong className="mono" style={{ fontSize: 14 }}>{op.avg_loadout_sniper_rounds}</strong>
                    </div>
                    <div className="stat-box" style={{ padding: "8px 12px" }}>
                      <span>Sniper Share</span>
                      <strong className="mono" style={{ fontSize: 14 }}>{op.sniper_rate_pct}%</strong>
                    </div>
                  </div>

                  <div className="ai-metric-label" style={{ marginBottom: 8 }}>
                    <span>TIMING PROFILE</span>
                  </div>
                  <div className="bars-wrap" style={{ gap: 6 }}>
                    {op.timing_buckets.map((tb) => (
                      <div key={tb.bucket} className="bar-row" style={{ gridTemplateColumns: "60px 1fr 60px" }}>
                        <span className="mono" style={{ fontSize: 10 }}>{tb.bucket}</span>
                        <div className="bar-track" style={{ height: 6 }}>
                          <div
                            className="bar-fill danger"
                            style={{ width: `${tb.pct}%` }}
                          />
                        </div>
                        <span className="mono" style={{ fontSize: 10, textAlign: "right" }}>{tb.pct}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {breakdown.length > 0 && mode === "single" && (
                <div style={{ marginTop: 20 }}>
                  <div className="ai-metric-label" style={{ marginBottom: 12 }}>
                    <span>ABILITY USAGE BREAKDOWN</span>
                  </div>
                  <div className="bars-wrap" style={{ gap: 8 }}>
                    {breakdown.slice(0, 6).map((ab) => (
                      <div key={`${ab.ability}-${ab.category}`} className="bar-row" style={{ gridTemplateColumns: "100px 1fr 45px" }}>
                        <span className="bar-label" style={{ fontSize: 10 }}>
                          <i className="dot" style={{ background: CATEGORY_COLORS[ab.category] || "#94a3b8", width: 6, height: 6 }} />
                          {ab.ability}
                        </span>
                        <div className="bar-track" style={{ height: 5 }}>
                          <div
                            className={`bar-fill ${ab.category}`}
                            style={{ width: `${ab.pct_of_rounds}%` }}
                          />
                        </div>
                        <span className="mono" style={{ fontSize: 10, textAlign: "right" }}>{ab.pct_of_rounds}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      {(loading || error) && (
        <div className="status-banner glass-panel" style={{ position: "fixed", bottom: 20, left: "50%", transform: "translateX(-50%)", zIndex: 1000, border: "1px solid var(--c9-blue)" }}>
          {error || "Updating tactical feed..."}
        </div>
      )}
    </div>
  );
}
