import React, { useEffect, useState } from "react";

export default function CompareView({ compareData, mapName, onSelectMap }) {
  const [iconFailed, setIconFailed] = useState(false);
  const [copiedMatchup, setCopiedMatchup] = useState(false);
  const displayIconUrl = compareData?.map_overlay?.display_icon || "";

  useEffect(() => {
    setIconFailed(false);
  }, [displayIconUrl]);

  if (!compareData) return null;

  const { team_a, team_b, head_to_head, callout_deltas, matchup_edges, map_overlay } =
    compareData;
  const sumA = team_a.summary;
  const sumB = team_b.summary;
  const opA = team_a.operator_profile;
  const opB = team_b.operator_profile;

  const compareMaps = head_to_head?.shared_maps?.length
    ? head_to_head.shared_maps
    : Array.from(new Set(callout_deltas.map((d) => d.map).filter(Boolean))).sort();

  const copyMatchupBrief = () => {
    const lines = [
      `# ${sumA.team_name} vs ${sumB.team_name} — ${mapName.toUpperCase()} Matchup Compare`,
      `Head-to-Head Maps: ${head_to_head.maps_played} (${sumA.team_name} ${head_to_head.team_a_wins} - ${head_to_head.team_b_wins} ${sumB.team_name})`,
      "",
      "## Tactical Matchup Edges",
      ...matchup_edges.map(
        (e) => `- **${e.title}**\n  - Evidence: ${e.evidence}\n  - ${e.anti_strat}`
      ),
      "",
      "## Contested Callout Comparison",
      ...callout_deltas.slice(0, 6).map(
        (r) =>
          `- ${r.map.toUpperCase()} • ${r.callout}: ${sumA.team_name} ${r.team_a_pct}% (${r.team_a_ability}) vs ${sumB.team_name} ${r.team_b_pct}% (${r.team_b_ability})`
      ),
    ];
    navigator.clipboard?.writeText(lines.join("\n")).then(() => {
      setCopiedMatchup(true);
      setTimeout(() => setCopiedMatchup(false), 2000);
    });
  };

  return (
    <main className="main-grid">
      <div>
        <div className="card">
          <div className="card-head">
            <div>
              <h2>
                Head-to-Head Map Overlay:{" "}
                <span style={{ color: "#38bdf8" }}>{sumA.team_name}</span> vs{" "}
                <span style={{ color: "#fb923c" }}>{sumB.team_name}</span>
              </h2>
              <div className="muted">
                Blue = {sumA.team_name} utility | Orange = {sumB.team_name} utility (
                {mapName === "all" ? "Select 1 Map for official blueprint" : mapName.toUpperCase()})
              </div>
            </div>
          </div>

          <div className="map-frame">
            {mapName === "all" ? (
              <div className="compare-all-maps-box">
                <div className="compare-all-title">
                  Cross-Map Overview ({sumA.rounds_analyzed} vs {sumB.rounds_analyzed} rounds)
                </div>
                <p className="muted" style={{ maxWidth: 380, margin: "8px auto 14px", fontSize: 12.5 }}>
                  Utility coordinates differ per map geometry. Pick 1 map below to project{" "}
                  <strong style={{ color: "#38bdf8" }}>{sumA.team_name}</strong> vs{" "}
                  <strong style={{ color: "#fb923c" }}>{sumB.team_name}</strong> directly onto the official Riot blueprint:
                </p>
                <div className="compare-map-picker">
                  {compareMaps.map((m) => (
                    <button
                      key={m}
                      type="button"
                      className="preset-btn"
                      onClick={() => onSelectMap && onSelectMap(m)}
                    >
                      {m.toUpperCase()} Blueprint
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <svg viewBox="0 0 500 500" className="map-svg" aria-label="Dual Team Comparison Map">
                <rect x="0" y="0" width="500" height="500" fill="#060b16" />

                {map_overlay?.display_icon && !iconFailed && (
                  <image
                    key={map_overlay.display_icon}
                    href={map_overlay.display_icon}
                    x="0"
                    y="0"
                    width="500"
                    height="500"
                    opacity="0.4"
                    preserveAspectRatio="xMidYMid meet"
                    onError={() => setIconFailed(true)}
                  />
                )}

                {map_overlay?.landmarks
                  ?.filter((lm) => lm.is_primary)
                  .map((lm, i) => (
                    <text
                      key={`clm-${i}`}
                      x={lm.mx * 500}
                      y={lm.my * 500 + 3}
                      textAnchor="middle"
                      fill="#cbd5e1"
                      stroke="rgba(5,9,17,0.92)"
                      strokeWidth="3"
                      paintOrder="stroke"
                      fontSize={lm.region === "Site" ? "10" : "8"}
                      fontWeight="700"
                      opacity="0.92"
                    >
                      {lm.label}
                    </text>
                  ))}

                {team_a.points.map((pt, i) => (
                  <circle
                    key={`pa-${i}`}
                    cx={(pt.mx ?? pt.nx) * 500}
                    cy={(pt.my ?? pt.ny) * 500}
                    r="3.2"
                    fill="#00aeef"
                    fillOpacity="0.65"
                  />
                ))}

                {team_b.points.map((pt, i) => (
                  <circle
                    key={`pb-${i}`}
                    cx={(pt.mx ?? pt.nx) * 500}
                    cy={(pt.my ?? pt.ny) * 500}
                    r="3.2"
                    fill="#f97316"
                    fillOpacity="0.65"
                  />
                ))}
              </svg>
            )}
          </div>

          <div className="legend-row">
            <span className="legend-item">
              <i className="dot" style={{ background: "#00aeef" }} />
              {sumA.team_name} ({mapName === "all" ? `${sumA.placeable_casts} placeables` : `${team_a.points.length} plotted`})
            </span>
            <span className="legend-item">
              <i className="dot" style={{ background: "#f97316" }} />
              {sumB.team_name} ({mapName === "all" ? `${sumB.placeable_casts} placeables` : `${team_b.points.length} plotted`})
            </span>
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <h2>Contested Callouts Comparison</h2>
            <span className="muted">Round % & dominant ability per site zone</span>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>Callout (Map)</th>
                <th style={{ color: "#38bdf8" }}>{sumA.team_name}</th>
                <th style={{ color: "#fb923c" }}>{sumB.team_name}</th>
                <th>Delta</th>
              </tr>
            </thead>
            <tbody>
              {callout_deltas.slice(0, 10).map((row, idx) => (
                <tr key={`${row.map}-${row.callout}-${idx}`}>
                  <td>
                    <strong>{row.callout}</strong>
                    <div className="muted">{row.map.toUpperCase()}</div>
                  </td>
                  <td>
                    <span className="mono">{row.team_a_pct}%</span>
                    <div className="muted">
                      {row.team_a_ability}
                      {row.team_a_agent ? ` (${row.team_a_agent})` : ""}
                    </div>
                  </td>
                  <td>
                    <span className="mono">{row.team_b_pct}%</span>
                    <div className="muted">
                      {row.team_b_ability}
                      {row.team_b_agent ? ` (${row.team_b_agent})` : ""}
                    </div>
                  </td>
                  <td
                    className="mono"
                    style={{
                      color:
                        row.diff_pct > 0
                          ? "#38bdf8"
                          : row.diff_pct < 0
                          ? "#fb923c"
                          : "#94a3b8",
                    }}
                  >
                    {row.diff_pct > 0 ? `+${row.diff_pct}%` : `${row.diff_pct}%`}
                  </td>
                </tr>
              ))}
              {!callout_deltas.length && (
                <tr>
                  <td colSpan={4} className="muted">
                    No callout data found for active filter selection.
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
            <h2>Side-by-Side Tactical Scorecard</h2>
            <button
              type="button"
              className={`preset-btn ${copiedMatchup ? "active" : ""}`}
              onClick={copyMatchupBrief}
            >
              {copiedMatchup ? "Copied Matchup Brief" : "Copy Matchup Brief"}
            </button>
          </div>

          <div className="compare-header-grid">
            <div className="team-box team-a">
              <div className="muted">Self-Scout / Primary</div>
              <strong style={{ fontSize: 16 }}>{sumA.team_name}</strong>
              <div className="muted mono" style={{ marginTop: 4 }}>
                {sumA.rounds_analyzed} rounds | {team_a.placeables_per_round} placeables/rnd
              </div>
              <div className="muted mono">
                Sniper: {opA.sniper_rate_pct}% (WR: {opA.sniper_rounds > 0 ? `${opA.win_rate_with_sniper_pct}%` : "—"})
              </div>
            </div>

            <div className="vs-pill">VS</div>

            <div className="team-box team-b">
              <div className="muted">Target Opponent</div>
              <strong style={{ fontSize: 16 }}>{sumB.team_name}</strong>
              <div className="muted mono" style={{ marginTop: 4 }}>
                {sumB.rounds_analyzed} rounds | {team_b.placeables_per_round} placeables/rnd
              </div>
              <div className="muted mono">
                Sniper: {opB.sniper_rate_pct}% (WR: {opB.sniper_rounds > 0 ? `${opB.win_rate_with_sniper_pct}%` : "—"})
              </div>
            </div>
          </div>

          <div className="possession-banner" style={{ borderColor: "rgba(0,174,239,0.4)", background: "rgba(0,174,239,0.1)" }}>
            <strong>Pro Head-to-Head History ({mapName === "all" ? "All Maps" : mapName.toUpperCase()}):</strong>{" "}
            {head_to_head.maps_played > 0 ? (
              <span>
                {head_to_head.maps_played} maps played —{" "}
                <strong>
                  {sumA.team_name} {head_to_head.team_a_wins} : {head_to_head.team_b_wins}{" "}
                  {sumB.team_name}
                </strong>
              </span>
            ) : (
              <span>No direct pro series on this specific map yet (using broader GRID dataset form).</span>
            )}
            {head_to_head.recent_matches?.length > 0 && (
              <div className="h2h-pills">
                {head_to_head.maps_played > 6 && (
                  <span className="muted" style={{ fontSize: 11, alignSelf: "center" }}>
                    Latest 6 of {head_to_head.maps_played}:
                  </span>
                )}
                {head_to_head.recent_matches.slice(0, 6).map((m, i) => {
                  const scoreA = m.team_a_score ?? m.team1_score;
                  const scoreB = m.team_b_score ?? m.team2_score;
                  const winClass =
                    m.winner === "a" ? "win-a" : m.winner === "b" ? "win-b" : "";
                  return (
                    <span
                      key={i}
                      className={`h2h-chip mono ${winClass}`}
                      title={`${sumA.team_name} ${scoreA} - ${scoreB} ${sumB.team_name}`}
                    >
                      {m.map.toUpperCase()} {scoreA}-{scoreB} ({m.date})
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <h2>Matchup Edges & Anti-Strat Plan</h2>
            <span className="muted">Evidence-backed gameplan</span>
          </div>
          <div className="insight-list">
            {matchup_edges.map((ins, i) => (
              <div key={i} className={`insight-card ${ins.type}`}>
                <div className="insight-title">{ins.title}</div>
                <div className="insight-evidence">{ins.evidence}</div>
                <div className="insight-counter">{ins.anti_strat}</div>
              </div>
            ))}
            {!matchup_edges.length && (
              <div className="muted">
                Both teams need at least 1 matching round to compute matchup edges.
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
