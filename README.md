# ValScout C9 — VALORANT Tactical Scouting & Operator Profiler

> Submission for **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026** (Category 1: VALORANT Tactical Scouting + Bonus AI Workflow Story).

ValScout C9 turns official GRID VALORANT `.jsonl.zst` match telemetry into a live **3-column Tactical Command Center** featuring official minimap callout heatmaps, Sentinel utility anchors, Operator timing profiles, head-to-head team comparison, and one-click anti-strat coaching briefs.

---

## Live Demo & Links

| Resource | Link |
| :--- | :--- |
| **Live Interactive App** | **https://dheerajkr-valscout-c9.hf.space/** |
| **Hugging Face Space** | https://huggingface.co/spaces/Dheerajkr/valscout-c9 |
| **Demo Video (< 3 min)** | https://youtu.be/uUT0ytFpktQ |
| **API Health Check** | https://dheerajkr-valscout-c9.hf.space/api/health |
| **Bonus AI Workflow Story** | [AI_SHOWCASE.md](AI_SHOWCASE.md) |

---

## Dashboard Gallery

### 1. Official Riot Map Blueprint, Named Callouts & Pinned Telemetry (`Cloud9` on `FRACTURE`)
![Cloud9 Fracture Callouts & Utility Heatmap](docs/screenshots/01-c9-fracture-callouts.png)

### 2. Multi-Site Map Coverage & Sniper Tendency Profiler (`Cloud9` on `HAVEN`)
![Cloud9 Haven Callouts & Operator Profiler](docs/screenshots/02-c9-haven-callouts.png)

### 3. Self-Scout vs Opponent Compare Mode (`Cloud9` vs `NRG` on `FRACTURE`)
![Cloud9 vs NRG Fracture Compare Overlay](docs/screenshots/03-compare-c9-vs-nrg-fracture.png)

### 4. Cross-Map Head-to-Head Overview & Scorecard (`Cloud9` vs `G2 Esports`)
![Cloud9 vs G2 Cross-Map Overview](docs/screenshots/04-compare-c9-vs-g2-overview.png)

---

## Key Capabilities

1. **Official Map Blueprints & Callout Priority Engine (`backend/analytics.py`, `backend/map_callouts.py`)**
   - Projects GRID `(x, y)` coordinates and 3D aim vectors `(vx, vy)` onto **official Riot minimap transforms & named spatial callouts** (`B Tower`, `Attacker Bridge`, `B Site`, `A Rope`, etc.) across 13 VALORANT maps with graceful offline fallback.
   - Prioritizes **Placeable Sentinel utility** (`trapwire`, `spycam`, `cyber-cage`, `alarmbot`, `nanoswarm`, `turret`, `razorvine`, `arc-rose`, `trademark`, `sonic-sensor`) alongside Recon, Smokes, Stall, and Flashes.
   - Joins `val-ability-supplements/*.jsonl.zst` to extract exact `interpolated` 3D cast positions and **aim vectors (`vx`, `vy`)** while honoring `quality` flags and `gap_exceeded` frame rules.
2. **Self-Scout vs Opponent Compare Mode (`GET /api/compare`, `CompareView.jsx`)**
   - Compares **Cloud9 vs Rival Pro Teams (`NRG`, `G2 Esports`, `Sentinels`, `100 Thieves`, etc.)** side-by-side with **Dual-Team Blueprint Overlays**, **Cross-Map Overview** (`All Maps`), **Pro Head-to-Head History**, **Contested Callout Deltas**, **Matchup Edges**, and **1-click `Export Brief`** Markdown copy.
3. **Operator & Sniper Tendency Profiler**
   - Tracks `operator`, `outlaw`, and `marshal` rounds from `round-ended-freezetime` inventories and `player-pickedUp-item` events.
   - Evaluates **Round Win-Rate Impact**, team economy (`avg_loadout`), **Primary vs Rotational share**, and post-freezetime engagement timing (`0–20s`, `20–40s`, `40s+`).
4. **Actionable Insights, Pinning & Scale Guard (`backend/ingest.py`)**
   - Parallel `ThreadPoolExecutor` ingestion with `select_series_with_guard` (`DEFAULT_UNFILTERED_SERIES_CAP = 30`) keeps unfiltered 857-series queries responsive while preserving 100% per-team coverage.
   - Interactive SVG layer toggles (`Blueprint`, `Callouts`, `Glow`, `Anchors`, `Casts`, `Vectors`, `Snipers`), click-to-pin HUD inspector, and automated self-scout counter-play cards.

### Sample Verified Telemetry (`Cloud9` on `Fracture`, 3 Series / 66 Rounds)
- **Top Utility Anchors:** `spycam` (`cypher`, placeable) at **`B Tower`** `[GRID (9373, -5413)]` in `12/66 rounds (18.2%)` (`0–20s` peak), `trapwire` at **`Attacker Bridge`** in `11/66 (16.7%)`, and `cyber-cage` at **`B Site`** in `10/66 (15.2%)`.
- **Operator Focus:** `OXY` holds `60.0%` of sniper rounds (`5/66` rounds, `5212` avg loadout credits, `+5.9%` win-rate delta).
- **Head-to-Head (`Cloud9` vs `NRG` on `Fracture`):** `Cloud9 2 – 0 NRG` (`13-5`, `14-12`).

---

## Tech Stack, Data Hygiene & Verification

- **IDE & AI Engineering:** Built in **JetBrains PyCharm Pro 2025.2.5** with **Junie Ultimate** (`.idea/`, [`.junie/guidelines.md`](.junie/guidelines.md), and [AI_SHOWCASE.md](AI_SHOWCASE.md)).
- **Backend:** Python 3.11+, FastAPI, Zstandard streaming (`zstandard`), Pydantic, Pytest (`5/5` passing via `pytest tests/test_scout.py -v`).
- **Frontend:** React 18, Vite, interactive SVG tactical maps (`frontend/`).
- **Data License Compliance:** Proprietary GRID `.jsonl.zst` and `.csv` data is strictly excluded from version control via `.gitignore` and verified by `test_no_proprietary_data_tracked_in_git`. Live deployments use `deploy/start.py` (or `Dockerfile`) to load Cloud9's official starter subset cleanly at runtime into `/tmp`.

---

## Repository Structure
```
c9-val-scout/
├── LICENSE                 # MIT License
├── README.md               # Overview, live demo links & architecture
├── AI_SHOWCASE.md          # Bonus Prize AI workflow case study + Junie screenshots
├── Dockerfile              # Multi-stage React build + FastAPI Uvicorn container
├── .dockerignore           # Keeps local caches & proprietary files out of images
├── .junie/
│   └── guidelines.md       # Project rules & verification commands generated by Junie
├── .idea/                  # PyCharm Pro project configuration
├── requirements.txt        # Python dependencies
├── deploy/
│   ├── series_subset.txt   # 28 GRID match IDs for runtime sparse bootstrap
│   └── start.py            # Runtime sparse fetch + cache prewarm + Uvicorn boot
├── backend/
│   ├── config.py           # STL_DATA_DIR, ability taxonomy & agent fallbacks
│   ├── map_callouts.py     # Official VALORANT minimap transforms & callout geometry
│   ├── ingest.py           # zstd streaming, H2H index, parallel loader & scale guard
│   ├── analytics.py        # Callout hotspots, compare engine, Operator profiler & insights
│   └── main.py             # FastAPI endpoints (/api/scout, /api/compare) + static UI
├── docs/
│   └── screenshots/        # High-resolution dashboard screenshots for README & Devpost
├── frontend/               # React + Vite tactical blueprint map & compare dashboard
└── tests/
    └── test_scout.py       # Telemetry, API & git-safety tests
```
