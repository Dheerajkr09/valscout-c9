# ValScout C9 — VALORANT Tactical Scouting & Operator Profiler

> Submission for **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026** (Category 1: VALORANT Tactical Scouting + Bonus AI Workflow Story).

ValScout C9 turns raw GRID VALORANT `.jsonl.zst` event feeds and 3D ability supplements into **coach-friendly interactive heatmaps, Sentinel utility hotspot tables, Operator timing profiles, and data-backed Anti-Strat / Self-Scouting briefs** — with zero chatbot clutter.

---

## Key Capabilities

1. **Utility Placement & Priority Engine (`backend/analytics.py`)**
   - Prioritizes **Placeable Sentinel utility** (`trapwire`, `spycam`, `cyber-cage`, `alarmbot`, `nanoswarm`, `turret`, `razorvine`, `arc-rose`, `trademark`, `sonic-sensor`), alongside Recon, Smokes, Stall, and Flashes.
   - Joins `val-ability-supplements/*.jsonl.zst` to extract exact `interpolated` 3D cast coordinates and **aim direction vectors (`vx`, `vy`)** (respecting `quality` flags and `gap_exceeded` frame selection).
   - Clusters placements into 10×10 map-normalized zones with sample sizes (`rounds_used / total_rounds`, `%`).
2. **Operator & Sniper Tendency Profiler**
   - Tracks `operator`, `outlaw`, and `marshal` possession from `round-ended-freezetime` inventories and `player-pickedUp-item` events.
   - Compares **Round Win Rate WITH vs WITHOUT Sniper**, team economy (`avg_loadout` in credits), **Primary vs Rotational possession**, and post-freezetime engagement timing (`0–20s`, `20–40s`, `40s+`).
3. **Coach Actionable Scouting Briefs + 1-Click Markdown Export**
   - Auto-generates **Cloud9 Self-Scout** and **Opponent Anti-Strat** insight cards citing exact evidence (`k/N rounds`, map zone, GRID coordinates, timing peak) + counter-play recommendations.
   - Includes **Copy Coach Brief** to copy formatted prep notes directly to Discord/Notion.

### Sample Verified Insight (`Cloud9` on `Fracture`, 3 Series / 66 Rounds)
- **Utility Anchor:** `Cloud9` casts `spycam` (`placeable`) at South-Center Grid (3,1) `[GRID (6916, -5178)]` in `29/66 rounds (43.9%)` (`0–20s` peak).
- **Operator / Sniper:** `OXY` holds `60.0%` of sniper rounds (`5/66` total rounds, avg loadout `5212` credits vs `3433` credits in non-sniper rounds, `+5.9%` round win-rate delta).

---

## Tech Stack & JetBrains Tooling
- **IDE & Tooling:** Built in **JetBrains PyCharm 2025.2** (`.idea` project configuration supported).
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
├── AI_SHOWCASE.md          # Bonus Prize AI workflow case study
├── requirements.txt        # Python dependencies
├── backend/
│   ├── config.py           # STL_DATA_DIR & ability taxonomy
│   ├── ingest.py           # zstd streaming + 3D supplement join + !rollback handling
│   ├── analytics.py        # Utility clusters, Operator profiler & insights engine
│   └── main.py             # FastAPI API + static UI serving
├── frontend/               # React + Vite tactical map & dashboard
└── tests/
    └── test_scout.py       # Telemetry, API & git-safety tests
```
