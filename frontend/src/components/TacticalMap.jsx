import React, { useEffect, useMemo, useState } from "react";

export const CATEGORY_COLORS = {
  placeable: "#f59e0b",
  recon: "#22d3ee",
  smoke: "#a855f7",
  stall: "#fb7185",
  flash: "#34d399",
  other: "#94a3b8",
};

function toSvgCoords(mx, my) {
  return {
    cx: mx * 500,
    cy: my * 500,
  };
}

/**
 * Compute non-overlapping label pill positions for top hotspot anchors.
 */
function placeHotspotLabels(anchors) {
  const placed = [];
  const labelH = 19;
  const candidateOffsets = [
    [0, -20],
    [0, 22],
    [58, -14],
    [-58, -14],
    [58, 18],
    [-58, 18],
    [0, -40],
    [0, 42],
    [72, 0],
    [-72, 0],
    [48, -36],
    [-48, -36],
    [48, 36],
    [-48, 36],
    [0, -58],
    [0, 58],
  ];

  return anchors.map((h, i) => {
    const { cx, cy } = toSvgCoords(h.norm_x, h.norm_y);
    const badgeText = `#${i + 1} ${h.zone_label} ${h.pct_of_rounds}%`;
    const pillW = Math.min(144, Math.max(76, badgeText.length * 5.3 + 14));
    const minLx = pillW / 2 + 6;
    const maxLx = 500 - pillW / 2 - 6;

    let chosen = {
      lx: Math.max(minLx, Math.min(maxLx, cx)),
      ly: Math.max(18, Math.min(484, cy - 20)),
      pillW,
    };

    for (const [dx, dy] of candidateOffsets) {
      const lx = Math.max(minLx, Math.min(maxLx, cx + dx));
      const ly = Math.max(18, Math.min(484, cy + dy));
      const overlaps = placed.some(
        (p) =>
          Math.abs(p.lx - lx) < (p.pillW + pillW) / 2 + 5 &&
          Math.abs(p.ly - ly) < labelH
      );
      if (!overlaps) {
        chosen = { lx, ly, pillW };
        break;
      }
    }
    placed.push(chosen);
    return { hotspot: h, idx: i, cx, cy, badgeText, ...chosen };
  });
}

export default function TacticalMap({
  points,
  totalCandidates,
  hotspots,
  sniperPositions,
  mapName,
  mapOverlay,
  selectedHotspot,
  onSelectHotspot,
}) {
  const [layers, setLayers] = useState({
    blueprint: true,
    landmarks: true,
    heatmap: true,
    casts: true,
    vectors: true,
    hotspots: true,
    sniper: true,
  });
  const [hovered, setHovered] = useState(null);
  const [iconFailed, setIconFailed] = useState(false);

  const toggleLayer = (key) =>
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));

  const topHotspots = useMemo(
    () => placeHotspotLabels(hotspots.slice(0, 8)),
    [hotspots]
  );

  const pinnedInspector = useMemo(() => {
    if (!selectedHotspot) return null;
    const h = selectedHotspot;
    const idx = hotspots.findIndex(
      (x) =>
        x.zone_label === h.zone_label &&
        x.map === h.map &&
        x.dominant_ability === h.dominant_ability
    );
    const rankStr = idx >= 0 ? `#${idx + 1} ` : "";
    return {
      label: `Pinned ${rankStr}${h.dominant_ability} (${h.dominant_agent || h.category}) — ${h.rounds_used}/${h.total_rounds} rounds (${h.pct_of_rounds}%)`,
      detail: `${h.zone_label} | ${h.map.toUpperCase()} | Peak: ${h.peak_timing}`,
    };
  }, [selectedHotspot, hotspots]);

  const activeInspector = hovered || pinnedInspector;

  const hasData = points.length > 0 || sniperPositions.length > 0;
  const countCaption =
    totalCandidates > points.length
      ? `${points.length} / ${totalCandidates} casts shown`
      : `${points.length} casts plotted`;

  const displayIconUrl = mapOverlay?.display_icon || "";

  useEffect(() => {
    setIconFailed(false);
  }, [displayIconUrl]);

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>
            Official Map Blueprint & Utility Heatmap{" "}
            <span className="muted">
              ({mapName === "all" ? "Multi-Map Overlay" : mapName.toUpperCase()})
            </span>
          </h2>
          {mapName === "all" && hasData && (
            <div className="muted">
              Normalized multi-map view — pick a single Map above for official blueprint & site callouts
            </div>
          )}
        </div>
        <span className="muted mono">{countCaption}</span>
      </div>

      <div className="layer-toggles">
        {[
          ...(mapOverlay ? [["blueprint", "Map Blueprint"], ["landmarks", "Site Callouts"]] : []),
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
        <svg viewBox="0 0 500 500" className="map-svg" aria-label="Official VALORANT Map Tactical Heatmap">
          <defs>
            <radialGradient id="heatPlaceable">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.62" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="heatRecon">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="heatSmoke">
              <stop offset="0%" stopColor="#a855f7" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#a855f7" stopOpacity="0" />
            </radialGradient>
          </defs>

          <rect x="0" y="0" width="500" height="500" fill="#060b16" />

          {/* Subtle Grid */}
          {Array.from({ length: 11 }).map((_, idx) => {
            const p = idx * 50;
            return (
              <g key={idx}>
                <line
                  x1={p}
                  y1={0}
                  x2={p}
                  y2={500}
                  stroke="rgba(148,163,184,0.08)"
                  strokeWidth="1"
                />
                <line
                  x1={0}
                  y1={p}
                  x2={500}
                  y2={p}
                  stroke="rgba(148,163,184,0.08)"
                  strokeWidth="1"
                />
              </g>
            );
          })}

          {/* Official Riot Minimap Blueprint (with clean fallback if offline) */}
          {mapOverlay && layers.blueprint && displayIconUrl && !iconFailed && (
            <image
              key={displayIconUrl}
              href={displayIconUrl}
              x="0"
              y="0"
              width="500"
              height="500"
              opacity="0.42"
              preserveAspectRatio="xMidYMid meet"
              onError={() => setIconFailed(true)}
            />
          )}

          {!hasData && (
            <text x="250" y="250" textAnchor="middle" fill="#64748b" fontSize="13">
              No telemetry casts or sniper shots match active filters
            </text>
          )}

          {/* Density Heatmap Blobs */}
          {layers.heatmap &&
            hotspots.slice(0, 18).map((h, i) => {
              const { cx, cy } = toSvgCoords(h.norm_x, h.norm_y);
              const radius = Math.min(54, Math.max(20, 16 + h.pct_of_rounds * 0.75));
              const fillUrl =
                h.category === "placeable"
                  ? "url(#heatPlaceable)"
                  : h.category === "smoke"
                  ? "url(#heatSmoke)"
                  : "url(#heatRecon)";
              return <circle key={`blob-${i}`} cx={cx} cy={cy} r={radius} fill={fillUrl} />;
            })}

          {/* 3D Aim Direction Vectors aligned to minimap projection */}
          {layers.vectors &&
            points.slice(0, 500).map((pt, i) => {
              const vx = pt.mvx ?? pt.vx;
              const vy = pt.mvy ?? (pt.vy != null ? -pt.vy : null);
              if (vx == null || vy == null) return null;
              const { cx, cy } = toSvgCoords(pt.mx ?? pt.nx, pt.my ?? pt.ny);
              const len = 14;
              const color = CATEGORY_COLORS[pt.category] || CATEGORY_COLORS.other;
              return (
                <line
                  key={`vec-${i}`}
                  x1={cx}
                  y1={cy}
                  x2={cx + vx * len}
                  y2={cy + vy * len}
                  stroke={color}
                  strokeOpacity="0.48"
                  strokeWidth="1.2"
                />
              );
            })}

          {/* Individual Cast Points */}
          {layers.casts &&
            points.map((pt, i) => {
              const { cx, cy } = toSvgCoords(pt.mx ?? pt.nx, pt.my ?? pt.ny);
              const color = CATEGORY_COLORS[pt.category] || CATEGORY_COLORS.other;
              return (
                <circle
                  key={`pt-${i}`}
                  cx={cx}
                  cy={cy}
                  r={pt.category === "placeable" ? 3.5 : 2.6}
                  fill={color}
                  fillOpacity="0.85"
                  stroke="#050911"
                  strokeWidth="0.6"
                  style={{ cursor: "pointer" }}
                  onMouseEnter={() =>
                    setHovered({
                      label: `${pt.player_name} (${pt.agent || "?"}) — ${pt.ability}`,
                      detail: `${pt.map?.toUpperCase()} • ${pt.callout || ""} | R${pt.round_number} | ${pt.side} | ${pt.time_bucket}`,
                    })
                  }
                  onMouseLeave={() => setHovered(null)}
                />
              );
            })}

          {/* Operator / Sniper Engagements */}
          {layers.sniper &&
            sniperPositions.map((sp, i) => {
              const { cx, cy } = toSvgCoords(sp.mx ?? sp.nx, sp.my ?? sp.ny);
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
                      detail: `${sp.map?.toUpperCase()} • ${sp.callout || ""} | R${sp.round_number} | ${sp.side} | ${sp.time_bucket} (${sp.elapsed_s ?? "?"}s)`,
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

          {/* Site & Landmark Badges rendered above utility dots with dark stroke halo */}
          {mapOverlay &&
            layers.landmarks &&
            mapOverlay.landmarks
              .filter((lm) => lm.is_primary)
              .map((lm, i) => {
                const { cx, cy } = toSvgCoords(lm.mx, lm.my);
                const isSite = lm.region === "Site";
                return (
                  <g key={`lm-${i}`} style={{ pointerEvents: "none" }}>
                    {isSite && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r="18"
                        fill="rgba(56,189,248,0.06)"
                        stroke="rgba(148,163,184,0.5)"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                      />
                    )}
                    <text
                      x={cx}
                      y={cy + 3}
                      textAnchor="middle"
                      fill={isSite ? "#f1f5f9" : "#94a3b8"}
                      stroke="rgba(5,9,17,0.92)"
                      strokeWidth="3.2"
                      paintOrder="stroke"
                      fontSize={isSite ? "10.5" : "8.5"}
                      fontWeight={isSite ? "800" : "700"}
                      opacity="0.96"
                    >
                      {lm.label}
                    </text>
                  </g>
                );
              })}

          {/* Non-Overlapping Callout Hotspot Rings & Interactive Pill Buttons */}
          {layers.hotspots &&
            topHotspots.map(({ hotspot: h, idx, cx, cy, lx, ly, badgeText, pillW }) => {
              const isSelected =
                selectedHotspot &&
                selectedHotspot.zone_label === h.zone_label &&
                selectedHotspot.map === h.map &&
                selectedHotspot.dominant_ability === h.dominant_ability;
              const catColor = CATEGORY_COLORS[h.category] || CATEGORY_COLORS.other;
              return (
                <g key={`hs-${idx}`}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSelected ? 14 : 10}
                    fill="none"
                    stroke={isSelected ? "#ffffff" : catColor}
                    strokeWidth={isSelected ? 2.4 : 1.6}
                    strokeDasharray="3 2"
                    style={{ pointerEvents: "none" }}
                  />
                  <line
                    x1={cx}
                    y1={cy}
                    x2={lx}
                    y2={ly}
                    stroke={catColor}
                    strokeOpacity="0.45"
                    strokeWidth="0.9"
                    style={{ pointerEvents: "none" }}
                  />
                  <g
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
                    <rect
                      x={lx - pillW / 2}
                      y={ly - 8}
                      width={pillW}
                      height="15"
                      rx="4"
                      fill="rgba(7,11,20,0.95)"
                      stroke={isSelected ? "#ffffff" : catColor}
                      strokeWidth={isSelected ? "1.3" : "0.9"}
                    />
                    <text
                      x={lx}
                      y={ly + 2.5}
                      textAnchor="middle"
                      fill="#f8fafc"
                      fontSize="8.4"
                      fontWeight="700"
                    >
                      {badgeText}
                    </text>
                  </g>
                </g>
              );
            })}
        </svg>
      </div>

      {/* Dedicated non-overlapping tooltip / inspector strip below map */}
      <div className={`map-inspector-bar ${activeInspector ? "active" : ""}`}>
        {activeInspector ? (
          <>
            <strong>{activeInspector.label}</strong>
            <span className="mono muted" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              {activeInspector.detail}
              {!hovered && pinnedInspector && (
                <button
                  type="button"
                  className="layer-chip"
                  style={{ padding: "1px 7px", fontSize: 10.5 }}
                  onClick={() => onSelectHotspot(null)}
                >
                  Unpin
                </button>
              )}
            </span>
          </>
        ) : (
          <span className="muted">
            Hover any cast dot, sniper crosshair, or click a Callout Hotspot to inspect exact round telemetry
          </span>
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
