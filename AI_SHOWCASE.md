# AI_SHOWCASE.md — Building ValScout C9 with JetBrains PyCharm & Agentic AI Workflows

Submission addendum for **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026** (Bonus Prize: *Best AI-Powered Workflow Story*).

## 1. Problem & Goal
Pro VALORANT coaches do not want a generic chatbot during pre-match prep — they need **instant, visual, data-backed scouting reports** answering concrete tactical questions:
- Where does an opponent reliably place Sentinel utility (`trapwire`, `spycam`, `alarmbot`, `razorvine`), and in how many rounds?
- Who holds the **Operator / Outlaw / Marshal**, how does economy (`loadoutValue`) correlate with sniper buys, and do engagements peak early (`0–20s`) or late (`40s+`)?

## 2. Development Workflow (PyCharm Pro 2025.2 + Structured AI Engineering)
Developing inside **JetBrains PyCharm Pro 2025.2** alongside an AI coding workflow let us compress raw esports telemetry exploration, backend parser engineering, frontend SVG visualization, and regression testing into rapid verified iterations:

### Challenge 1: Handling Proprietary 160 GB Uncompressed Corpus Safely
- **Constraint:** Raw VALORANT feeds expand 50–150× when decompressed and are under a strict non-redistribution license.
- **AI-Assisted Solution:** Used `git clone --filter=blob:none --sparse` to isolate the dataset outside the repository (`../stl-hackathon-2026-grid-starter` via `STL_DATA_DIR`) and built a zstd streaming parser (`backend/ingest.py`) with automated `git status` test guards (`tests/test_scout.py::test_no_proprietary_data_tracked_in_git`) so raw `.zst`/`.jsonl` files can never leak into git.

### Challenge 2: Real-World Telemetry Caveats in Live Series (`2748746` NRG vs Cloud9)
- While inspecting live `round-ended-freezetime` and `player-killed-player` payloads:
  1. **Coordinates location:** Player positions inside combat events reside under `actor.state.game.position` rather than top-level `actor.state.position`.
  2. **Map-transition phantom rounds:** When Series Game 1 ended (Round 26) and Game 2 (`Lotus`) began before round 1 freezetime fired, an intermediate event risked carrying over `current_round_num = 26`. Catching that edge case during live cache inspection led to explicit round/state resets on `active_game_id` transitions and round completeness filtering (`26/26` and `23/23` clean rounds).
  3. **3D Ability Supplement Quality Flags:** Implemented exact handling per `val-ability-supplements/README.md`: preferring `interpolated` 3D `(x, y, z)` + `view` vectors for `ok`/`missing_after`/`missing_before` records, and selecting the closer `frame_before`/`frame_after` sample on `gap_exceeded`.
  4. **3× Speedup via Token Pre-Filtering:** Scanning JSON lines with a lightweight `TARGET_TOKENS` check before `json.loads()` cut single-series stream parsing down to `~4.5s`, combined with gitignored `.cache/` storage for `<50ms` interactive filtering.

### Challenge 3: Translating Raw GRID Coordinates into Official VALORANT Map Callouts & Compare Mode
- **Geometry Alignment:** Raw GRID coordinates `(x, y)` and 3D aim vectors `(vx, vy)` did not map naively onto a generic `0..1` grid box. We added `backend/map_callouts.py` using official VALORANT map transforms (`xMultiplier`, `yMultiplier`, `xScalarToAdd`, `yScalarToAdd`, `displayIcon`, and polygon/radius callout anchors across 13 maps) so coaches see real **`B Tower`**, **`Attacker Bridge`**, and **`B Site`** clusters layered directly onto official blueprints.
- **Scale Protection for Full 857-Series Judging:** Added parallel `ThreadPoolExecutor` batch loading (`load_series_batch`) + automatic sampling cap (`DEFAULT_UNFILTERED_SERIES_CAP = 30`) so `All Teams` never stalls on an 857-series disk corpus.

### Challenge 4: Coach-First Visualization & One-Command Judging UX
- Built an interactive React + SVG tactical blueprint map (`frontend/src/components/TacticalMap.jsx`) displaying non-overlapping callout pills, halo-outlined site labels, 3D aim vectors, sniper crosshairs, a click-to-pin `.map-inspector-bar`, and **1-click `Copy Coach Brief`**.
- Added **`Self-Scout vs Opponent Compare`** (`frontend/src/components/CompareView.jsx`) with Team-A-oriented Pro Head-to-Head chips, Side-by-Side Scorecards, Contested Callout Deltas, and **1-click `Copy Matchup Brief`**.
- Integrated `frontend/dist` directly into FastAPI (`backend/main.py`) so judges can launch the complete API + UI cleanly with a single `uvicorn` command.

## 3. Verified Results
- Automated `pytest` verification (`tests/test_scout.py`, `4/4 passed`) validates ability classification, official minimap coordinate projections (`world_to_minimap`, `resolve_callout`), round boundary integrity on real Cloud9 matches, `/api/scout` & `/api/compare` H2H score orientation, and strict `.gitignore` compliance.
