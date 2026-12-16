import React, { useMemo, useState } from "react";

export const CATEGORY_COLORS = {
  placeable: "#f59e0b",
  recon: "#22d3ee",
  smoke: "#a855f7",
  stall: "#fb7185",
  flash: "#34d399",
  other: "#94a3b8",
};

function toSvgCoords(nx, ny) {
  return {
    cx: 30 + nx * 440,
    cy: 470 - ny * 440,
  };
}

/**
 * Compute non-overlapping label pill positions for top hotspot anchors.
 */
function placeHotspotLabels(anchors) {
  const placed = [];
  const labelW = 62;
  const labelH = 16;
  const candidateOffsets = [
    [0, -18],
    [0, 22],
    [36, -12],
    [-36, -12],
    [36, 16],
    [-36, 16],
    [0, -34],
    [0, 36],
  ];

  return anchors.map((h, i) => {
    const { cx, cy } = toSvgCoords(h.norm_x, h.norm_y);
    let chosen = { lx: cx, ly: Math.max(36, cy - 18) };

    for (const [dx, dy] of candidateOffsets) {
      const lx = Math.max(40, Math.min(460, cx + dx));
      const ly = Math.max(36, Math.min(468, cy + dy));
      const overlaps = placed.some(
        (p) => Math.abs(p.lx - lx) < labelW && Math.abs(p.ly - ly) < labelH
      );
      if (!overlaps) {
        chosen = { lx, ly };
        break;
      }
    }
    placed.push(chosen);
    return { hotspot: h, idx: i, cx, cy, ...chosen };
  });
}

export default function TacticalMap({
  points,
  totalCandidates,
  hotspots,
  sniperPositions,
  mapName,
  selectedHotspot,
  onSelectHotspot,
}) {
  const [layers, setLayers] = useState({
    heatmap: true,
    casts: true,
    vectors: true,
    hotspots: true,
    sniper: true,
  });
  const [hovered, setHovered] = useState(null);

  const toggleLayer = (key) =>
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));

  const topHotspots = useMemo(
    () => placeHotspotLabels(hotspots.slice(0, 8)),
    [hotspots]
  );

  const hasData = points.length > 0 || sniperPositions.length > 0;
  const countCaption =
    totalCandidates > points.length
      ? `${points.length} / ${totalCandidates} casts shown`
      : `${points.length} casts plotted`;

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>
            2D Tactical Map & Utility Heatmap{" "}
            <span className="muted">
              ({mapName === "all" ? "Multi-Map Overlay" : mapName.toUpperCase()})
            </span>
          </h2>
          {mapName === "all" && hasData && (
            <div className="muted">
              Normalized multi-map view — pick 1 map above for exact site geometry
            </div>
          )}
        </div>
        <span className="muted mono">{countCaption}</span>
      </div>

      <div className="layer-toggles">
        {[
          ["heatmap", "Density Glow"],
          ["hotspots", "Hotspot Anchors"],
          ["casts", "Utility Casts"],
          ["vectors", "3D Aim Vectors"],
          ["sniper", "Operator Shots"],
        ].map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={layers[k]}
            className={`toggle-chip ${layers[k] ? "on" : ""}`}
            onClick={() => toggleLayer(k)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="map-frame">
        <svg viewBox="0 0 500 500" className="map-svg" aria-label="2D Tactical Map Heatmap">
          <defs>
            <radialGradient id="heatPlaceable">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="heatRecon">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="heatSmoke">
              <stop offset="0%" stopColor="#a855f7" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#a855f7" stopOpacity="0" />
            </radialGradient>
          </defs>

          <rect x="0" y="0" width="500" height="500" fill="#060b16" />

          {/* 10x10 Grid */}
          {Array.from({ length: 11 }).map((_, idx) => {
            const p = 30 + idx * 44;
            return (
              <g key={idx}>
                <line
                  x1={p}
                  y1={30}
                  x2={p}
                  y2={470}
                  stroke="rgba(148,163,184,0.12)"
                  strokeWidth="1"
                />
                <line
                  x1={30}
                  y1={p}
                  x2={470}
                  y2={p}
                  stroke="rgba(148,163,184,0.12)"
                  strokeWidth="1"
                />
              </g>
            );
          })}

          <text x="250" y="19" textAnchor="middle" fill="#64748b" fontSize="10">
            NORTH (MAP MAX Y)
          </text>
          <text x="250" y="491" textAnchor="middle" fill="#64748b" fontSize="10">
            SOUTH (MAP MIN Y)
          </text>

          {!hasData && (
            <text x="250" y="250" textAnchor="middle" fill="#64748b" fontSize="13">
              No telemetry casts or sniper shots match active filters
            </text>
          )}

          {/* Density Heatmap Blobs */}
          {layers.heatmap &&
            hotspots.slice(0, 18).map((h, i) => {
              const { cx, cy } = toSvgCoords(h.norm_x, h.norm_y);
              const radius = Math.min(54, Math.max(18, 14 + h.pct_of_rounds * 0.7));
              const fillUrl =
                h.category === "placeable"
                  ? "url(#heatPlaceable)"
                  : h.category === "smoke"
                  ? "url(#heatSmoke)"
                  : "url(#heatRecon)";
              return <circle key={`blob-${i}`} cx={cx} cy={cy} r={radius} fill={fillUrl} />;
            })}

          {/* 3D Aim Direction Vectors from Supplement */}
          {layers.vectors &&
            points.slice(0, 500).map((pt, i) => {
              if (pt.vx == null || pt.vy == null) return null;
              const { cx, cy } = toSvgCoords(pt.nx, pt.ny);
              const len = 14;
              const color = CATEGORY_COLORS[pt.category] || CATEGORY_COLORS.other;
              return (
                <line
                  key={`vec-${i}`}
                  x1={cx}
                  y1={cy}
                  x2={cx + pt.vx * len}
                  y2={cy - pt.vy * len}
                  stroke={color}
                  strokeOpacity="0.45"
                  strokeWidth="1.2"
                />
              );
            })}

          {/* Individual Cast Points */}
          {layers.casts &&
            points.map((pt, i) => {
              const { cx, cy } = toSvgCoords(pt.nx, pt.ny);
              const color = CATEGORY_COLORS[pt.category] || CATEGORY_COLORS.other;
              return (
                <circle
                  key={`pt-${i}`}
                  cx={cx}
                  cy={cy}
                  r={pt.category === "placeable" ? 3.5 : 2.6}
                  fill={color}
                  fillOpacity="0.82"
                  stroke="#050911"
                  strokeWidth="0.6"
                  style={{ cursor: "pointer" }}
                  onMouseEnter={() =>
                    setHovered({
                      label: `${pt.player_name} (${pt.agent || "?"}) — ${pt.ability}`,
                      detail: `${pt.map?.toUpperCase()} | R${pt.round_number} | ${pt.side} | ${pt.time_bucket} | GRID (${pt.x}, ${pt.y})`,
                    })
                  }
                  onMouseLeave={() => setHovered(null)}
                />
              );
            })}

          {/* Operator / Sniper Engagements */}
          {layers.sniper &&
            sniperPositions.map((sp, i) => {
              const { cx, cy } = toSvgCoords(sp.nx, sp.ny);
              return (
                <g
                  key={`op-${i}`}
                  transform={`translate(${cx}, ${cy})`}
                  style={{ cursor: "pointer" }}
                  onMouseEnter={() =>
                    setHovered({
                      label: `${sp.player_name} (${sp.weapon?.toUpperCase()}) — ${
                        sp.first_kill ? "FIRST KILL" : sp.event_kind.toUpperCase()
                      }`,
                      detail: `${sp.map?.toUpperCase()} | R${sp.round_number} | ${sp.side} | ${sp.time_bucket} (${sp.elapsed_s ?? "?"}s) | GRID (${sp.x}, ${sp.y})`,
                    })
                  }
                  onMouseLeave={() => setHovered(null)}
                >
                  <circle
                    r="5.2"
                    fill="none"
                    stroke={sp.first_kill ? "#facc15" : "#ef4444"}
                    strokeWidth="1.6"
                  />
                  <line x1="-6.5" y1="0" x2="6.5" y2="0" stroke="#ef4444" strokeWidth="1" />
                  <line x1="0" y1="-6.5" x2="0" y2="6.5" stroke="#ef4444" strokeWidth="1" />
                </g>
              );
            })}

          {/* Non-Overlapping Hotspot Rings & Pill Labels */}
          {layers.hotspots &&
            topHotspots.map(({ hotspot: h, idx, cx, cy, lx, ly }) => {
              const isSelected =
                selectedHotspot &&
                selectedHotspot.zone_label === h.zone_label &&
                selectedHotspot.map === h.map &&
                selectedHotspot.dominant_ability === h.dominant_ability;
              const catColor = CATEGORY_COLORS[h.category] || CATEGORY_COLORS.other;
              return (
                <g
                  key={`hs-${idx}`}
                  role="button"
                  tabIndex={0}
                  aria-label={`Hotspot #${idx + 1}: ${h.dominant_ability} at ${h.zone_label}, ${h.pct_of_rounds}% of rounds`}
                  style={{ cursor: "pointer" }}
                  onClick={() => onSelectHotspot(h)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectHotspot(h);
                    }
                  }}
                  onFocus={() =>
                    setHovered({
                      label: `#${idx + 1} ${h.dominant_ability} (${h.dominant_agent || h.category}) — ${h.rounds_used}/${h.total_rounds} rounds (${h.pct_of_rounds}%)`,
                      detail: `${h.zone_label} | ${h.map.toUpperCase()} | Peak: ${h.peak_timing}`,
                    })
                  }
                  onBlur={() => setHovered(null)}
                  onMouseEnter={() =>
                    setHovered({
                      label: `#${idx + 1} ${h.dominant_ability} (${h.dominant_agent || h.category}) — ${h.rounds_used}/${h.total_rounds} rounds (${h.pct_of_rounds}%)`,
                      detail: `${h.zone_label} | ${h.map.toUpperCase()} | Peak: ${h.peak_timing}`,
                    })
                  }
                  onMouseLeave={() => setHovered(null)}
                >
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSelected ? 14 : 10}
                    fill="none"
                    stroke={isSelected ? "#ffffff" : catColor}
                    strokeWidth={isSelected ? 2.4 : 1.6}
                    strokeDasharray="3 2"
                  />
                  <line
                    x1={cx}
                    y1={cy}
                    x2={lx}
                    y2={ly}
                    stroke={catColor}
                    strokeOpacity="0.45"
                    strokeWidth="0.9"
                  />
                  <rect
                    x={lx - 29}
                    y={ly - 8}
                    width="58"
                    height="14"
                    rx="4"
                    fill="rgba(7,11,20,0.9)"
                    stroke={isSelected ? "#ffffff" : catColor}
                    strokeWidth="0.9"
                  />
                  <text
                    x={lx}
                    y={ly + 2}
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize="8.8"
                    fontWeight="700"
                  >
                    #{idx + 1} {h.pct_of_rounds}%
                  </text>
                </g>
              );
            })}
        </svg>

        {hovered && (
          <div className="map-tooltip">
            <strong>{hovered.label}</strong>
            <span className="mono muted">{hovered.detail}</span>
          </div>
        )}
      </div>

      <div className="legend-row">
        <span className="legend-item">
          <i className="dot" style={{ background: CATEGORY_COLORS.placeable }} />
          Placeable (Sentinel Priority)
        </span>
        <span className="legend-item">
          <i className="dot" style={{ background: CATEGORY_COLORS.recon }} />
          Recon
        </span>
        <span className="legend-item">
          <i className="dot" style={{ background: CATEGORY_COLORS.smoke }} />
          Smoke
        </span>
        <span className="legend-item">
          <i className="dot" style={{ background: CATEGORY_COLORS.stall }} />
          Stall
        </span>
        <span className="legend-item">
          <i className="dot" style={{ background: "#ef4444" }} />
          Sniper Shot (Gold = First Kill)
        </span>
      </div>
    </div>
  );
}
