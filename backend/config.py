"""Configuration, data paths, and VALORANT tactical taxonomy."""

from __future__ import annotations

import os
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATA_DIR = PROJECT_ROOT.parent / "stl-hackathon-2026-grid-starter"


def get_data_dir() -> Path:
    """Return the external GRID hackathon data directory (kept out of git)."""
    env_dir = os.environ.get("STL_DATA_DIR")
    return Path(env_dir).resolve() if env_dir else DEFAULT_DATA_DIR


def get_cache_dir() -> Path:
    """Return the gitignored local cache directory for parsed series summaries."""
    cache_dir = PROJECT_ROOT / ".cache" / "parsed_val"
    cache_dir.mkdir(parents=True, exist_ok=True)
    return cache_dir


SNIPER_WEAPONS = {"operator", "outlaw", "marshal"}

# Priority-ordered ability categories aligned with VALORANT coach scouting needs
PLACEABLE_ABILITIES = {
    "trapwire",
    "cyber-cage",
    "spycam",
    "alarmbot",
    "nanoswarm",
    "turret",
    "trademark",
    "rendezvous",
    "sonic-sensor",
    "gravnet",
    "barrier-mesh",
    "arc-rose",
    "razorvine",
    "shear",
    "barrier-orb",
    "steel-garden",
    "lockdown",
}

RECON_ABILITIES = {
    "recon-bolt",
    "owl-drone",
    "hunters-fury",
    "haunt",
    "seize",
    "prowler",
    "nightfall",
    "stealth-drone",
    "guided-salvo",
    "armageddon",
    "guiding-light",
    "trailblazer",
    "regrowth",
    "seekers",
    "zero-point",
    "neural-theft",
    "dizzy",
    "wingman",
    "thrash",
}

SMOKE_ABILITIES = {
    "dark-cover",
    "sky-smoke",
    "cloudburst",
    "nebula",
    "nova-pulse",
    "gravity-well",
    "cosmic-divide",
    "toxic-screen",
    "poison-cloud",
    "high-tide",
    "cascade",
    "cove",
    "reckoning",
    "ruse",
    "meddle",
    "fast-lane",
}

FLASH_ABILITIES = {
    "flashpoint",
    "fault-line",
    "paranoia",
    "curveball",
    "blindside",
    "leer",
    "flash-drive",
    "q-ball",
    "relay-bolt",
}

STALL_ABILITIES = {
    "shock-bolt",
    "paint-shells",
    "boom-bot",
    "hot-hands",
    "blaze",
    "snake-bite",
    "mosh-pit",
    "aftershock",
    "frag-ment",
    "incendiary",
    "slow-orb",
    "annihilation",
}


def classify_ability(ability_id: str | None) -> str:
    """Classify a GRID VALORANT ability ID into tactical scouting categories."""
    if not ability_id:
        return "other"
    norm = ability_id.lower().strip()
    if norm in PLACEABLE_ABILITIES:
        return "placeable"
    if norm in RECON_ABILITIES:
        return "recon"
    if norm in SMOKE_ABILITIES:
        return "smoke"
    if norm in STALL_ABILITIES:
        return "stall"
    if norm in FLASH_ABILITIES:
        return "flash"
    return "other"


CATEGORY_PRIORITY = {
    "placeable": 0,
    "recon": 1,
    "smoke": 2,
    "stall": 3,
    "flash": 4,
    "other": 5,
}


def time_bucket(elapsed_sec: float | None) -> str:
    """Map live round elapsed time (post-freezetime) into coach buckets."""
    if elapsed_sec is None or elapsed_sec < 0:
        return "pre-round"
    if elapsed_sec <= 20.0:
        return "0-20s"
    if elapsed_sec <= 40.0:
        return "20-40s"
    return "40s+"


ABILITY_AGENT_FALLBACK = {
    "trapwire": "cypher",
    "cyber-cage": "cypher",
    "spycam": "cypher",
    "neural-theft": "cypher",
    "alarmbot": "killjoy",
    "nanoswarm": "killjoy",
    "turret": "killjoy",
    "lockdown": "killjoy",
    "razorvine": "vyse",
    "arc-rose": "vyse",
    "shear": "vyse",
    "steel-garden": "vyse",
    "trademark": "chamber",
    "rendezvous": "chamber",
    "sonic-sensor": "deadlock",
    "gravnet": "deadlock",
    "barrier-mesh": "deadlock",
    "recon-bolt": "sova",
    "owl-drone": "sova",
    "haunt": "fade",
    "prowler": "fade",
    "guided-salvo": "tejo",
    "stealth-drone": "tejo",
    "armageddon": "tejo",
}
