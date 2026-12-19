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
function placeHotspotLabels(anchors, landmarks = []) {
  const placed = [];
  const labelH = 16;
  const candidateOffsets = [
    [0, -28], [0, 28], [68, -16], [-68, -16], [68, 20], [-68, 20],
    [0, -48], [0, 50], [82, 0], [-82, 0], [58, -42], [-58, -42]
  ];

  return anchors.map((h, i) => {
    const { cx, cy } = toSvgCoords(h.norm_x, h.norm_y);
    const badgeText = `#${i + 1} ${h.zone_label} ${h.pct_of_rounds}%`;
    const pillW = Math.min(130, Math.max(70, badgeText.length * 5.0 + 12));
    const minLx = pillW / 2 + 15;
    const maxLx = 500 - pillW / 2 - 15;

    let chosen = {
      lx: Math.max(minLx, Math.min(maxLx, cx)),
      ly: Math.max(25, Math.min(475, cy - 28)),
      pillW,
    };

    for (const [dx, dy] of candidateOffsets) {
      const lx = Math.max(minLx, Math.min(maxLx, cx + dx));
      const ly = Math.max(25, Math.min(475, cy + dy));
      
      const overlapsPill = placed.some(p => 
        Math.abs(p.lx - lx) < (p.pillW + pillW) / 2 + 6 &&
        Math.abs(p.ly - ly) < labelH + 2
      );
      
      const overlapsLandmark = landmarks.some(lm => {
        if (!lm.is_primary) return false;
        const lmx = lm.mx * 500;
        const lmy = lm.my * 500;
        return Math.abs(lmx - lx) < (pillW / 2 + 25) && Math.abs(lmy - ly) < 15;
      });

      if (!overlapsPill && !overlapsLandmark) {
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
  onSelectMap,
  availableMaps = [],
  isHero = false,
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
    () => placeHotspotLabels(hotspots.slice(0, 8), mapOverlay?.landmarks),
    [hotspots, mapOverlay]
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

  const layerItems = [
    ...(mapOverlay ? [["blueprint", "Blueprint"], ["landmarks", "Callouts"]] : []),
    ["heatmap", "Glow"],
    ["hotspots", "Anchors"],
    ["casts", "Casts"],
    ["vectors", "Vectors"],
    ["sniper", "Snipers"],
  ];

  const pickerMaps = availableMaps.length
    ? availableMaps
    : ["abyss", "ascent", "bind", "corrode", "fracture", "haven", "icebox", "lotus", "pearl", "split"];

  const mapContent = (
    <div className={isHero ? "map-frame-full" : "map-frame"}>
      <div className={isHero ? "map-stage-canvas" : ""}>
        {mapName === "all" ? (
          <div className="compare-all-maps-box" style={{ background: "transparent" }}>
            <div className="compare-all-title mono" style={{ fontSize: 13, letterSpacing: 1 }}>
              CROSS-MAP TACTICAL SUMMARY
            </div>
            <p className="muted mono" style={{ maxWidth: 400, margin: "12px auto 20px", fontSize: 11, lineHeight: 1.5 }}>
              Telemetry aggregated. Select a specific blueprint to inspect spatial anchors and official callouts:
            </p>
            <div className="compare-map-picker">
              {pickerMaps.map((m) => (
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
          <svg viewBox="0 0 500 500" className="map-svg" aria-label="Official VALORANT Map Tactical Heatmap">
        <defs>
          <filter id="glow">
            <feGaussianBlur stdDeviation="1.5" result="coloredBlur"/>
            <feMerge>
              <feMergeNode in="coloredBlur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
          <radialGradient id="heatPlaceable">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="heatRecon">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="heatSmoke">
            <stop offset="0%" stopColor="#a855f7" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#a855f7" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect x="0" y="0" width="500" height="500" fill="#020617" />

        {/* Technical Grid Overlay */}
        {Array.from({ length: 21 }).map((_, idx) => {
          const p = idx * 25;
          return (
            <g key={idx}>
              <line
                x1={p} y1={0} x2={p} y2={500}
                stroke="rgba(0,174,239,0.04)"
                strokeWidth={idx % 4 === 0 ? "1" : "0.5"}
              />
              <line
                x1={0} y1={p} x2={500} y2={p}
                stroke="rgba(0,174,239,0.04)"
                strokeWidth={idx % 4 === 0 ? "1" : "0.5"}
              />
            </g>
          );
        })}

        {mapOverlay && layers.blueprint && displayIconUrl && !iconFailed && (
          <image
            key={displayIconUrl}
            href={displayIconUrl}
            x="0" y="0" width="500" height="500"
            opacity="0.35"
            preserveAspectRatio="xMidYMid meet"
            onError={() => setIconFailed(true)}
          />
        )}

        {!hasData && (
          <text x="250" y="250" textAnchor="middle" fill="#475569" fontSize="12" fontWeight="600" className="mono">
            NO TELEMETRY DETECTED IN SECTOR
          </text>
        )}

        {/* Heatmap Blobs */}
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

        {/* Vectors */}
        {layers.vectors &&
          points.slice(0, 400).map((pt, i) => {
            const vx = pt.mvx ?? pt.vx;
            const vy = pt.mvy ?? (pt.vy != null ? -pt.vy : null);
            if (vx == null || vy == null) return null;
            const { cx, cy } = toSvgCoords(pt.mx ?? pt.nx, pt.my ?? pt.ny);
            const len = 12;
            const color = CATEGORY_COLORS[pt.category] || CATEGORY_COLORS.other;
            return (
              <line
                key={`vec-${i}`}
                x1={cx} y1={cy} x2={cx + vx * len} y2={cy + vy * len}
                stroke={color}
                strokeOpacity="0.5"
                strokeWidth="1.2"
              />
            );
          })}

        {/* Utility Casts with Filter Glow */}
        {layers.casts &&
          points.map((pt, i) => {
            const { cx, cy } = toSvgCoords(pt.mx ?? pt.nx, pt.my ?? pt.ny);
            const color = CATEGORY_COLORS[pt.category] || CATEGORY_COLORS.other;
            const isPlaceable = pt.category === "placeable";
            return (
              <circle
                key={`pt-${i}`}
                cx={cx} cy={cy}
                r={isPlaceable ? 3.2 : 2.2}
                fill={color}
                filter={isPlaceable ? "url(#glow)" : undefined}
                fillOpacity="0.9"
                stroke="#020617"
                strokeWidth="0.5"
                style={{ cursor: "pointer" }}
                onMouseEnter={() =>
                  setHovered({
                    label: `${pt.player_name} (${pt.agent || "?"}) — ${pt.ability}`,
                    detail: `${pt.map?.toUpperCase()} • ${pt.callout || ""} | R${pt.round_number} | ${pt.time_bucket}`,
                  })
                }
                onMouseLeave={() => setHovered(null)}
              />
            );
          })}

        {/* Sniper Engagements */}
        {layers.sniper &&
          sniperPositions.map((sp, i) => {
            const { cx, cy } = toSvgCoords(sp.mx ?? sp.nx, sp.my ?? sp.ny);
            const color = sp.first_kill ? "#facc15" : "#ef4444";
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
                    detail: `${sp.map?.toUpperCase()} • ${sp.callout || ""} | R${sp.round_number} | ${sp.elapsed_s ?? "?"}s`,
                  })
                }
                onMouseLeave={() => setHovered(null)}
              >
                <circle r="5" fill="none" stroke={color} strokeWidth="1.5" filter="url(#glow)" />
                <line x1="-6" y1="0" x2="6" y2="0" stroke={color} strokeWidth="1" />
                <line x1="0" y1="-6" x2="0" y2="6" stroke={color} strokeWidth="1" />
              </g>
            );
          })}

        {/* Landmarks */}
        {mapOverlay && layers.landmarks &&
          mapOverlay.landmarks
            .filter((lm) => lm.is_primary)
            .map((lm, i) => {
              const { cx, cy } = toSvgCoords(lm.mx, lm.my);
              const isSite = lm.region === "Site";
              return (
                <g key={`lm-${i}`} style={{ pointerEvents: "none" }}>
                  <text
                    x={cx} y={cy + 3}
                    textAnchor="middle"
                    fill={isSite ? "#f1f5f9" : "#64748b"}
                    stroke="rgba(2,6,23,0.9)"
                    strokeWidth="3"
                    paintOrder="stroke"
                    fontSize={isSite ? "10" : "8"}
                    fontWeight="800"
                    className="mono"
                  >
                    {lm.label}
                  </text>
                </g>
              );
            })}

        {/* Hotspots */}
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
                  cx={cx} cy={cy}
                  r={isSelected ? 14 : 10}
                  fill="none"
                  stroke={isSelected ? "#ffffff" : catColor}
                  strokeWidth={isSelected ? 2 : 1.5}
                  strokeDasharray="4 2"
                  className={isSelected ? "animate-pulse" : ""}
                  style={{ pointerEvents: "none" }}
                />
                <line
                  x1={cx} y1={cy} x2={lx} y2={ly}
                  stroke={catColor}
                  strokeOpacity="0.4"
                  strokeWidth="1"
                  style={{ pointerEvents: "none" }}
                />
                <g
                  style={{ cursor: "pointer" }}
                  onClick={() => onSelectHotspot(h)}
                  onMouseEnter={() =>
                    setHovered({
                      label: `#${idx + 1} ${h.dominant_ability} — ${h.rounds_used}/${h.total_rounds} rounds`,
                      detail: `${h.zone_label} | ${h.map.toUpperCase()} | Peak: ${h.peak_timing}`,
                    })
                  }
                  onMouseLeave={() => setHovered(null)}
                >
                  <rect
                    x={lx - pillW / 2} y={ly - 8}
                    width={pillW} height="16"
                    rx="4"
                    fill="rgba(3,7,18,0.9)"
                    stroke={isSelected ? "#ffffff" : catColor}
                    strokeWidth="1"
                  />
                  <text
                    x={lx} y={ly + 3}
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize="8"
                    fontWeight="700"
                    className="mono"
                  >
                    {badgeText}
                  </text>
                </g>
              </g>
            );
          })}
      </svg>
        )}
      </div>

      {isHero && mapName !== "all" && (
        <div className="map-hud-stack">
          <div className={`map-inspector-bar map-inspector-hero ${activeInspector ? "active" : ""}`}>
            {activeInspector ? (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                <strong style={{ color: "var(--c9-blue)", fontSize: 12 }}>{activeInspector.label}</strong>
                <div className="mono muted" style={{ display: "inline-flex", alignItems: "center", gap: 12, marginTop: 2, fontSize: 10 }}>
                  {activeInspector.detail}
                  {!hovered && pinnedInspector && (
                    <button
                      type="button"
                      className="preset-btn"
                      style={{ padding: "1px 6px", fontSize: 9, marginLeft: 8 }}
                      onClick={() => onSelectHotspot(null)}
                    >
                      Unpin
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <span className="muted mono" style={{ fontSize: 10, letterSpacing: "0.05em" }}>
                SECTOR SCANNING ACTIVE // HOVER DATA POINTS
              </span>
            )}
          </div>

          <div className="map-controls-bar" role="toolbar" aria-label="Map layers">
            {layerItems.map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={layers[k]}
                className={`toggle-chip ${layers[k] ? "on" : ""}`}
                style={{ fontSize: 10, padding: "3px 8px" }}
                onClick={() => toggleLayer(k)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="map-legend-strip glass-panel" aria-label="Tactical Legend">
            <span className="legend-title mono">Legend</span>
            {Object.entries(CATEGORY_COLORS).filter(([k]) => k !== "other").map(([cat, color]) => (
              <span key={cat} className="legend-item">
                <i className="dot" style={{ background: color, width: 7, height: 7 }} />
                <span className="mono">{cat.toUpperCase()}</span>
              </span>
            ))}
            <span className="legend-item">
              <i className="dot" style={{ background: "#ef4444", width: 7, height: 7, borderRadius: 0, transform: "rotate(45deg)" }} />
              <span className="mono">SNIPER</span>
            </span>
            <span className="legend-item">
              <i className="dot" style={{ background: "#facc15", width: 7, height: 7, borderRadius: 0, transform: "rotate(45deg)" }} />
              <span className="mono">1ST KILL</span>
            </span>
          </div>
        </div>
      )}

      {!isHero && (
        <div className={`map-inspector-bar ${activeInspector ? "active" : ""}`}>
          {activeInspector ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <strong style={{ color: "var(--c9-blue)", fontSize: 12 }}>{activeInspector.label}</strong>
              <div className="mono muted" style={{ display: "inline-flex", alignItems: "center", gap: 12, marginTop: 4, fontSize: 10 }}>
                {activeInspector.detail}
                {!hovered && pinnedInspector && (
                  <button
                    type="button"
                    className="preset-btn"
                    style={{ padding: "1px 6px", fontSize: 9, marginLeft: 8 }}
                    onClick={() => onSelectHotspot(null)}
                  >
                    Unpin
                  </button>
                )}
              </div>
            </div>
          ) : (
            <span className="muted mono" style={{ fontSize: 10, letterSpacing: "0.05em" }}>
              Hover cast dots or hotspots to inspect telemetry
            </span>
          )}
        </div>
      )}
    </div>
  );

  if (isHero) return mapContent;

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>Map Intelligence <span className="muted">({mapName.toUpperCase()})</span></h2>
        </div>
        <span className="muted mono" style={{ fontSize: 10 }}>{countCaption}</span>
      </div>
      {mapContent}
      <div className="legend-row" style={{ marginTop: 12, flexWrap: "wrap", gap: "8px 16px" }}>
        <span className="legend-item"><i className="dot" style={{ background: CATEGORY_COLORS.placeable }} /> Sentinel</span>
        <span className="legend-item"><i className="dot" style={{ background: CATEGORY_COLORS.recon }} /> Recon</span>
        <span className="legend-item"><i className="dot" style={{ background: CATEGORY_COLORS.smoke }} /> Smoke</span>
        <span className="legend-item"><i className="dot" style={{ background: CATEGORY_COLORS.stall }} /> Stall</span>
        <span className="legend-item"><i className="dot" style={{ background: CATEGORY_COLORS.flash }} /> Flash</span>
        <span className="legend-item"><i className="dot" style={{ background: "#ef4444" }} /> Sniper (Primary)</span>
        <span className="legend-item"><i className="dot" style={{ background: "#facc15" }} /> Sniper (First Kill)</span>
      </div>
    </div>
  );
}
