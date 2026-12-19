# ValScout C9 — VALORANT Tactical Scouting & Operator Profiler

> Submission for **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026** (Category 1: VALORANT Tactical Scouting + Bonus AI Workflow Story).

ValScout C9 turns raw GRID VALORANT `.jsonl.zst` event feeds into a **sleek "Command Center" geo-intelligence platform** featuring coach-friendly interactive heatmaps, Sentinel utility hotspot tables, Operator timing profiles, and data-backed Anti-Strat briefs — all wrapped in a futuristic, glassmorphism-inspired tactical UI.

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
   - Projects GRID `(x, y)` positions and 3D aim vectors `(vx, vy)` onto **official Riot minimap transforms & named spatial callouts** (`B Tower`, `Attacker Bridge`, `B Site`, `A Main`, etc.) across all 13 maps (`Fracture`, `Lotus`, `Haven`, `Ascent`, `Bind`, `Split`, `Breeze`, `Abyss`, `Sunset`, `Pearl`, `Summit`, `Icebox`, `Corrode`), with graceful fallback if offline.
   - Prioritizes **Placeable Sentinel utility** (`trapwire`, `spycam`, `cyber-cage`, `alarmbot`, `nanoswarm`, `turret`, `razorvine`, `arc-rose`, `trademark`, `sonic-sensor`), alongside Recon, Smokes, Stall, and Flashes.
   - Joins `val-ability-supplements/*.jsonl.zst` to extract exact `interpolated` 3D cast coordinates and **aim direction vectors (`vx`, `vy`)** (respecting `quality` flags and `gap_exceeded` frame selection).
2. **Cloud9 Self-Scout vs Opponent Compare Mode (`GET /api/compare`, `CompareView.jsx`)**
   - Compares **Cloud9 vs Rival Pro Teams (`NRG`, `G2 Esports`, `Sentinels`, `100 Thieves`, etc.)** side-by-side with **Dual-Team Blueprint Overlays** (or **Cross-Map Overview** when `All Maps` is selected), **Pro Head-to-Head History**, **Contested Callouts Comparison**, **Matchup Edges & Anti-Strat Plan**, and **1-click `Copy Matchup Brief`** Markdown export.
3. **Operator & Sniper Tendency Profiler**
   - Tracks `operator`, `outlaw`, and `marshal` possession from `round-ended-freezetime` inventories and `player-pickedUp-item` events.
   - Compares **Round Win Rate WITH vs WITHOUT Sniper**, team economy (`avg_loadout` in credits), **Primary vs Rotational possession**, and post-freezetime engagement timing (`0–20s`, `20–40s`, `40s+`).
4. **Judge-Ready Full-Dataset Scale Guard (`backend/ingest.py`)**
   - Uses parallel `ThreadPoolExecutor` batch loading (`load_series_batch`) plus automatic sampling protection (`DEFAULT_UNFILTERED_SERIES_CAP = 30` / `limit_series`) so unfiltered queries across the full 857-series GRID dataset remain fast while keeping per-team filtering at 100% coverage.
5. **Coach Actionable Scouting Briefs + Interactive Map Inspector**
   - Auto-generates **Cloud9 Self-Scout** and **Opponent Anti-Strat** insight cards citing exact evidence (`k/N rounds`, official map callout, timing peak) + counter-play recommendations, paired with click-to-pin `.map-inspector-bar` telemetry and **Copy Coach Brief**.

### Sample Verified Insight (`Cloud9` on `Fracture`, 3 Series / 66 Rounds)
- **Utility Anchors:** `Cloud9` casts `spycam` (`placeable`, `cypher`) at **`B Tower`** `[GRID (9373, -5413)]` in `12/66 rounds (18.2%)` (`0–20s` peak), **`Attacker Bridge`** `trapwire` in `11/66 (16.7%)`, and **`B Site`** `cyber-cage` in `10/66 (15.2%)`.
- **Operator / Sniper:** `OXY` holds `60.0%` of sniper rounds (`5/66` total rounds, avg loadout `5212` credits vs `3433` credits in non-sniper rounds, `+5.9%` round win-rate delta).
- **Head-to-Head (`Cloud9` vs `NRG` on `Fracture`):** `2 maps played — Cloud9 2 : 0 NRG` (`13-5`, `14-12`).

---

## Tech Stack & JetBrains Tooling
- **IDE & AI Agent:** Built in **JetBrains PyCharm Pro 2025.2.5** with **Junie Ultimate** (`.idea/` project config + [`.junie/guidelines.md`](.junie/guidelines.md)). See [AI_SHOWCASE.md](AI_SHOWCASE.md) for the full agentic workflow write-up.
- **Backend:** Python 3.11+, FastAPI, Zstandard streaming (`zstandard`), Pydantic, Pytest (`backend/`, `tests/`).
- **Frontend:** React 18, Vite, interactive SVG 2D tactical map & density gradients (`frontend/`).

---

## Local Setup (Data Kept Outside Repo)

> **Data License Compliance:** Proprietary GRID data (`stl-hackathon-2026-grid-starter`) is strictly kept **outside** this repository and excluded via `.gitignore`.

1. **Clone the official dataset next to this repository:**
   ```bash
   cd ..
   git clone https://github.com/cloud9esports/stl-hackathon-2026-grid-starter.git
   ```
   *(Or sparse-checkout `meta/`, `val/`, and `val-ability-supplements/`.)*

2. **Install Python backend dependencies:**
   ```bash
   cd c9-val-scout
   python -m venv .venv
   # Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
   pip install -r requirements.txt
   ```

3. **Build the React UI (one-time or use Vite dev server):**
   ```bash
   cd frontend
   npm install
   npm run build
   cd ..
   ```

4. **Run the complete app (single command serves UI + API at `http://127.0.0.1:8000/`):**
   ```bash
   uvicorn backend.main:app --reload
   ```
   *(Optional: set `STL_DATA_DIR=/path/to/stl-hackathon-2026-grid-starter` if cloned elsewhere.)*

5. **Run automated tests:**
   ```bash
   pytest tests/test_scout.py -v
   ```

---

## Repository Structure
```
c9-val-scout/
├── LICENSE                 # MIT License
├── README.md               # Architecture & setup guide
├── AI_SHOWCASE.md          # Bonus Prize AI workflow case study + Junie screenshots
├── .junie/
│   └── guidelines.md       # Project rules & verification commands generated by Junie
├── .idea/                  # PyCharm Pro project configuration
├── requirements.txt        # Python dependencies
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
