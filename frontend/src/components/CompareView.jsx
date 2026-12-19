import React, { useEffect, useState } from "react";

export default function CompareView({ compareData, mapName, onSelectMap, isHero = false }) {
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

  const compareMaps = head_to_head?.shared_maps?.length
    ? head_to_head.shared_maps
    : Array.from(new Set(callout_deltas.map((d) => d.map).filter(Boolean))).sort();

  const copyMatchupBrief = () => {
    const matchLabel = head_to_head.maps_played === 1 ? "Match" : "Matches";
    const lines = [
      `# ${sumA.team_name} vs ${sumB.team_name} — ${mapName.toUpperCase()} Matchup Compare`,
      `Head-to-Head: ${head_to_head.maps_played} ${matchLabel} (${sumA.team_name} ${head_to_head.team_a_wins} - ${head_to_head.team_b_wins} ${sumB.team_name})`,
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

  const mapContent = (
    <div className={isHero ? "map-frame-full" : "map-frame"}>
      <div className={isHero ? "map-stage-canvas" : ""}>
        {mapName === "all" ? (
          <div className="compare-all-maps-box" style={{ background: "transparent" }}>
            <div className="compare-all-title mono" style={{ fontSize: 13, letterSpacing: 1 }}>
              CROSS-MAP TACTICAL OVERLAY
            </div>
            <p className="muted mono" style={{ maxWidth: 400, margin: "12px auto 20px", fontSize: 11, lineHeight: 1.5 }}>
              Sector data normalized. Select blueprint for official spatial callouts:
            </p>
            <div className="compare-map-picker">
              {compareMaps.map((m) => (
                <button
                  key={m}
                  type="button"
                  className="preset-btn"
                  onClick={() => onSelectMap && onSelectMap(m)}
                >
                  {m.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <svg viewBox="0 0 500 500" className="map-svg" aria-label="Dual Team Comparison Map">
          <rect x="0" y="0" width="500" height="500" fill="#020617" />
          
          {/* Technical Grid Overlay */}
          {Array.from({ length: 11 }).map((_, idx) => (
            <g key={idx}>
              <line x1={idx * 50} y1="0" x2={idx * 50} y2="500" stroke="rgba(0,174,239,0.05)" strokeWidth="0.5" />
              <line x1="0" y1={idx * 50} x2="500" y2={idx * 50} stroke="rgba(0,174,239,0.05)" strokeWidth="0.5" />
            </g>
          ))}

          {map_overlay?.display_icon && !iconFailed && (
            <image
              key={map_overlay.display_icon}
              href={map_overlay.display_icon}
              x="0" y="0" width="500" height="500"
              opacity="0.3"
              preserveAspectRatio="xMidYMid meet"
              onError={() => setIconFailed(true)}
            />
          )}

          {map_overlay?.landmarks
            ?.filter((lm) => lm.is_primary)
            .map((lm, i) => (
              <text
                key={`clm-${i}`}
                x={lm.mx * 500} y={lm.my * 500 + 3}
                textAnchor="middle"
                fill="#475569"
                stroke="rgba(2,6,23,0.9)"
                strokeWidth="2.5"
                paintOrder="stroke"
                fontSize={lm.region === "Site" ? "9" : "7"}
                fontWeight="800"
                className="mono"
              >
                {lm.label}
              </text>
            ))}

          {team_a.points.map((pt, i) => (
            <circle
              key={`pa-${i}`}
              cx={(pt.mx ?? pt.nx) * 500} cy={(pt.my ?? pt.ny) * 500}
              r="2.8"
              fill="#00aeef"
              fillOpacity="0.75"
            />
          ))}

          {team_b.points.map((pt, i) => (
            <circle
              key={`pb-${i}`}
              cx={(pt.mx ?? pt.nx) * 500} cy={(pt.my ?? pt.ny) * 500}
              r="2.8"
              fill="#f97316"
              fillOpacity="0.75"
            />
          ))}
        </svg>
        )}
      </div>

      {mapName !== "all" && (
        <div className="map-hud-stack">
          <div className="map-legend-strip glass-panel" aria-label="Team Comparison Legend">
            <span className="legend-item">
              <i className="dot" style={{ background: "#00aeef", boxShadow: "0 0 8px #00aeef" }} />
              <span className="mono" style={{ color: "#fff" }}>{sumA.team_name}</span>
            </span>
            <span className="legend-item">
              <i className="dot" style={{ background: "#f97316", boxShadow: "0 0 8px #f97316" }} />
              <span className="mono" style={{ color: "#fff" }}>{sumB.team_name}</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );

  if (isHero) return mapContent;

  return (
    <main className="main-grid">
      <div>
        <div className="card">
          <div className="card-head">
            <h2>Head-to-Head Comparison Overlay</h2>
          </div>
          {mapContent}
        </div>
      </div>
    </main>
  );
}
