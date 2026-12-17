# ValScout C9 Project Guidelines

## Architecture Overview
ValScout C9 is a tactical scouting dashboard for VALORANT, built for the Cloud9 x JetBrains Hackathon 2026.
- **Backend**: Python 3.11+ using FastAPI. It handles data ingestion from GRID `.jsonl.zst` files, tactical analytics, coordinate transforms to official Riot minimap space, and coach insight generation.
- **Frontend**: React 18 with Vite. It provides an interactive tactical blueprint map, utility hotspots, Operator timing profiles, and a side-by-side comparison mode for teams.
- **Testing**: Automated tests using Pytest cover ingestion, analytics, API endpoints, and repository safety.

## Strict GRID Data License Exclusion Rules
**NEVER track or commit proprietary GRID data or derived artifacts.**
The following patterns are strictly excluded from git tracking:
- `stl-hackathon-2026-grid-starter` (and any folder containing official dataset)
- `.zst` (Zstandard compressed event feeds)
- `.jsonl` (JSON Lines files)
- `.csv` (Comma-separated values)
- `.cache` (Local parsed data cache)
- Other data formats: `.parquet`, `.sqlite`, `.duckdb`

Always verify with `git status` before committing to ensure no data files have leaked.

## Development Commands

### FastAPI Dev Server
Launch the backend API and serve the built frontend:
```bash
uvicorn backend.main:app --reload
```
The API will be available at `http://127.0.0.1:8000/`.

### Vite Build
Build the frontend production assets:
```bash
cd frontend
npm run build
```
The built assets are stored in `frontend/dist` and served by the FastAPI backend.

### Pytest Test Command
Run the focused tactical scouting and safety tests:
```bash
pytest tests/test_scout.py -v
```
Or using the specific virtual environment:
```bash
.venv\Scripts\python.exe -m pytest tests/test_scout.py -v
```
