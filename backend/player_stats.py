import csv
from functools import lru_cache
from io import StringIO
from time import monotonic

import requests


DATA_URL = "https://github.com/nflverse/nflverse-data/releases/download"
CACHE_SECONDS = 3600

PASSING = (
    ("passing_yards", "Pass yds"),
    ("passing_tds", "Pass TD"),
    ("passing_interceptions", "INT"),
)
RUSHING = (
    ("carries", "Carries"),
    ("rushing_yards", "Rush yds"),
    ("rushing_tds", "Rush TD"),
)
RECEIVING = (
    ("targets", "Targets"),
    ("receptions", "Rec"),
    ("receiving_yards", "Rec yds"),
    ("receiving_tds", "Rec TD"),
)
POSITION_STATS = {
    "QB": PASSING + RUSHING[1:],
    "RB": RUSHING + RECEIVING[1:3],
    "WR": RECEIVING,
    "TE": RECEIVING,
    "K": (
        ("fg_made", "FG made"),
        ("fg_att", "FG att"),
        ("fg_long", "Long FG"),
        ("pat_made", "XP made"),
    ),
}
STAT_KEYS = {key for columns in POSITION_STATS.values() for key, _ in columns}


def download_csv(path, required_fields, *, allow_missing=False):
    response = requests.get(f"{DATA_URL}/{path}.csv", timeout=(3, 10))
    if allow_missing and response.status_code == 404:
        return []
    response.raise_for_status()
    rows = csv.DictReader(StringIO(response.text))
    if not required_fields.issubset(rows.fieldnames or []):
        raise ValueError("Unexpected nflverse CSV headers.")
    return rows


@lru_cache(maxsize=2)
def player_ids(cache_period):
    rows = download_csv("players/players", {"espn_id", "gsis_id"})
    return {
        row["espn_id"]: row["gsis_id"]
        for row in rows
        if row["espn_id"] and row["gsis_id"]
    }


@lru_cache(maxsize=4)
def season_games(season, cache_period):
    rows = download_csv(
        f"stats_player/stats_player_week_{season}",
        {"player_id", "week", "position", "season_type", "game_id", "opponent_team"},
        allow_missing=True,
    )
    games = {}
    for row in rows:
        if not row["player_id"] or not row["game_id"]:
            continue
        games.setdefault(row["player_id"], []).append({
            "gameId": row["game_id"],
            "week": int(row["week"]),
            "seasonType": row["season_type"],
            "opponent": row["opponent_team"],
            "position": row["position"],
            "stats": {
                field: int(row[field]) if row.get(field) not in (None, "", "NA") else None
                for field in STAT_KEYS
            },
        })
    return games


def game_log(espn_id, season):
    cache_period = int(monotonic() // CACHE_SECONDS)
    player_id = player_ids(cache_period).get(str(espn_id))
    games = season_games(season, cache_period).get(player_id, []) if player_id else []
    latest = sorted(games, key=lambda game: game["week"], reverse=True)[:5]
    columns = POSITION_STATS.get(latest[0]["position"], ()) if latest else ()
    if not columns:
        latest = []
    return {
        "season": season,
        "columns": [{"key": key, "label": label} for key, label in columns],
        "games": [
            {
                "gameId": game["gameId"],
                "week": game["week"],
                "seasonType": game["seasonType"],
                "opponent": game["opponent"],
                "stats": {key: game["stats"][key] for key, _ in columns},
            }
            for game in latest
        ],
    }
