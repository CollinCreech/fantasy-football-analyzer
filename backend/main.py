import json
import os
from pathlib import Path

import secrets

from dotenv import load_dotenv
from fastapi import Request
from fastapi.responses import JSONResponse
from fastapi.security import HTTPBasic
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
import requests

from demo_data import SEASON as DEMO_SEASON
from demo_data import get_demo_league
from player_stats import game_log


load_dotenv(Path(__file__).with_name(".env"), override=True)

app = FastAPI()

security = HTTPBasic(auto_error=False)

def is_demo_mode():
    return os.environ.get("DEMO_MODE", "false").strip().lower() == "true"

@app.middleware("http")
async def require_login(request: Request, call_next):
    if is_demo_mode():
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        return response
    username = os.environ.get("APP_USERNAME", "")
    password = os.environ.get("APP_PASSWORD", "")

    if not username or not password:
        return JSONResponse(
            status_code=503,
            content={"detail": "App login is not configured."},
        )

    try:
        credentials = await security(request)
    except HTTPException:
        credentials = None

    username_ok = secrets.compare_digest(
        (credentials.username if credentials else "").encode("utf-8"),
        username.encode("utf-8"),
    )
    password_ok = secrets.compare_digest(
        (credentials.password if credentials else "").encode("utf-8"),
        password.encode("utf-8"),
    )

    if not (username_ok and password_ok):
        return JSONResponse(
            status_code=401,
            content={"detail": "Authentication required."},
            headers={"WWW-Authenticate": 'Basic realm="Fantasy Football"'},
        )

    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


def fetch_league(view, *additional_views, fantasy_filter=None):
    if is_demo_mode():
        return get_demo_league()
    cookies = {
        "SWID": os.environ.get("ESPN_SWID", "").strip(),
        "espn_s2": os.environ.get("ESPN_S2", "").strip(),
    }
    if not all(cookies.values()):
        raise HTTPException(
            status_code=503,
            detail="Set ESPN_SWID and ESPN_S2 on the backend to access your private league.",
        )

    league_id = os.environ.get("ESPN_LEAGUE_ID", "").strip()
    season = os.environ.get("ESPN_SEASON", "").strip()

    if not league_id.isdecimal() or not season.isdecimal():
        raise HTTPException(
            status_code=503,
            detail="Set ESPN_LEAGUE_ID and ESPN_SEASON to numeric values.",
        )

    views = "&".join(f"view={name}" for name in (view, *additional_views))
    url = (
        "https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/"
        f"seasons/{season}/segments/0/leagues/{league_id}?{views}"
    )

    try:
        options = {}
        if fantasy_filter is not None:
            options["headers"] = {"x-fantasy-filter": json.dumps(fantasy_filter)}
        response = requests.get(url, cookies=cookies, timeout=10, **options)
        if response.status_code in (401, 403):
            raise HTTPException(
                status_code=502,
                detail="ESPN denied league access. Check your backend cookies and account's league access.",
            )
        response.raise_for_status()
        return response.json()
    except (requests.RequestException, ValueError) as exc:
        raise HTTPException(
            status_code=502,
            detail="Unable to load league data from ESPN.",
        ) from exc

POSITION_LABELS = {
      1: "QB",
      2: "RB",
      3: "WR",
      4: "TE",
      5: "K",
      16: "D/ST",
  }

@app.get("/api/config")
def get_config():
    return {"demoMode": is_demo_mode()}

@app.get("/api/team")
def get_team():
    return fetch_league("mRoster")


def team_summary(team):
    return {
        "id": team["id"],
        "name": team.get("name")
        or " ".join(filter(None, [team.get("location"), team.get("nickname")]))
        or f"Team {team['id']}",
    }


@app.get("/api/teams")
def get_teams():
    data = fetch_league("mTeam")
    return [team_summary(team) for team in data.get("teams", [])]


@app.get("/api/standings")
def get_standings():
    data = fetch_league("mTeam")
    standings = []
    for team in data.get("teams", []):
        record = (team.get("record") or {}).get("overall") or {}
        seed = team.get("playoffSeed")
        standings.append({
            **team_summary(team),
            "seed": seed if isinstance(seed, int) and seed > 0 else None,
            "wins": record.get("wins"),
            "losses": record.get("losses"),
            "ties": record.get("ties"),
            "pointsFor": record.get("pointsFor"),
            "pointsAgainst": record.get("pointsAgainst"),
        })

    return {"season": data.get("seasonId"), "teams": standings}


def actual_scores(player, season_id):
    return {
        stat["scoringPeriodId"]: stat.get("appliedTotal")
        for stat in reversed(player.get("stats", []))
        if stat.get("seasonId") == season_id
        and stat.get("statSourceId") == 0
        and stat.get("statSplitTypeId") == 1
        and isinstance(stat.get("scoringPeriodId"), int)
    }


def roster_player(entry, season_id, scoring_period_id):
    player = entry["playerPoolEntry"]["player"]
    return {
        "id": player["id"],
        "name": player["fullName"],
        "position": POSITION_LABELS.get(
            player.get("defaultPositionId"), "UNKNOWN"),
        "proTeamId": player.get("proTeamId"),
        "points": actual_scores(player, season_id).get(scoring_period_id),
        "scoringPeriodId": scoring_period_id,
    }


def roster_player_with_projections(entry, season, week):
    player = entry["playerPoolEntry"]["player"]
    scores = actual_scores(player, season)
    recent = recent_average(scores, recent_weeks(week))
    espn_points = next(
        (
            stat["appliedTotal"]
            for stat in player.get("stats", [])
            if stat.get("seasonId") == season
            and stat.get("scoringPeriodId") == week
            and stat.get("statSourceId") == 1
            and stat.get("statSplitTypeId") == 1
            and isinstance(stat.get("appliedTotal"), (int, float))
        ),
        None,
    )
    return {
        **roster_player(entry, season, week),
        "scoringHistory": [
            {
                "week": previous_week,
                "points": scores.get(previous_week),
                "rollingAverage": recent_average(
                    scores, recent_weeks(previous_week + 1)
                )["average"],
            }
            for previous_week in range(week - 1, max(0, week - 7), -1)
        ],
        "projections": {
            "recentAverage": recent["average"],
            "weeksScored": recent["weeksScored"],
            "espn": espn_points,
        },
    }


@app.get("/api/teams/{team_id}/roster")
def get_roster(team_id: int):
    data = fetch_league("mRoster")

    selected_team = next(
        (team for team in data.get("teams", []) if team["id"] == team_id),
        None,
    )

    if selected_team is None:
        raise HTTPException(status_code=404, detail="Team not found.")

    season_id = data["seasonId"]
    scoring_period_id = data["scoringPeriodId"]

    roster = [
        roster_player_with_projections(entry, season_id, scoring_period_id)
        for entry in selected_team.get("roster", {}).get("entries", [])
    ]

    return {
        "teamId": team_id,
        "seasonId": data.get("seasonId"),
        "scoringPeriodId": data.get("scoringPeriodId"),
        "players": roster,
    }

def matchup_side(side, teams, season_id, week):
    team_id = side["teamId"]
    players = []
    lineup = side.get("rosterForCurrentScoringPeriod") or {}
    for entry in lineup.get("entries") or []:
        player = roster_player(entry, season_id, week)
        player["lineupGroup"] = {
            20: "Bench",
            21: "Injured reserve",
            None: "Unassigned",
        }.get(entry.get("lineupSlotId"), "Starters")
        players.append(player)

    points = side.get("totalPointsLive")
    return {
        **teams.get(team_id, {"id": team_id, "name": f"Team {team_id}"}),
        "points": side.get("totalPoints") if points is None else points,
        "players": players,
    }


@app.get("/api/teams/{team_id}/matchup")
def get_matchup(team_id: int):
    data = fetch_league(
        "mTeam", "mMatchupScore", "mScoreboard", "mBoxscore", "mLiveScoring"
    )
    teams = {team["id"]: team_summary(team) for team in data.get("teams", [])}
    if team_id not in teams:
        raise HTTPException(status_code=404, detail="Team not found.")

    week = data.get("scoringPeriodId")
    season = data.get("seasonId")
    period = (data.get("status") or {}).get("currentMatchupPeriod", week)
    matchups = []
    for game in data.get("schedule") or []:
        if game.get("matchupPeriodId") != period:
            continue
        home = game.get("home") or {}
        away = game.get("away") or {}
        if team_id == home.get("teamId"):
            selected, opponent = home, away
        elif team_id == away.get("teamId"):
            selected, opponent = away, home
        else:
            continue
        if opponent.get("teamId") in (None, -1, 0):
            continue
        matchups.append({
            "id": game["id"],
            "team": matchup_side(selected, teams, season, week),
            "opponent": matchup_side(opponent, teams, season, week),
        })

    return {"scoringPeriodId": week, "matchups": matchups}


WAIVER_STATUSES = {"FREEAGENT": "Free agent", "WAIVERS": "On waivers"}
WAIVER_POOL_LIMIT = 200


def recent_weeks(week):
    return list(range(max(1, week - 3), week))


def recent_average(scores, weeks):
    points = [
        score for week in weeks
        if isinstance(score := scores.get(week), (int, float))
    ]
    return {
        "average": round(sum(points) / len(points), 2) if points else None,
        "weeksScored": len(points),
    }


def recent_player(player, season, weeks):
    return {
        "id": player["id"],
        "name": player["fullName"],
        "position": POSITION_LABELS.get(player.get("defaultPositionId"), "UNKNOWN"),
        **recent_average(actual_scores(player, season), weeks),
    }


@app.get("/api/teams/{team_id}/waivers")
def get_waivers(team_id: int):
    data = fetch_league(
        "mRoster",
        "kona_player_info",
        fantasy_filter={"players": {
            "filterStatus": {"value": list(WAIVER_STATUSES)},
            "limit": WAIVER_POOL_LIMIT,
            "sortPercOwned": {"sortPriority": 1, "sortAsc": False},
        }},
    )
    teams = data.get("teams", [])
    team = next((team for team in teams if team["id"] == team_id), None)
    if team is None:
        raise HTTPException(status_code=404, detail="Team not found.")

    pool = data.get("players")
    if not isinstance(pool, list):
        raise HTTPException(status_code=502, detail="Unable to load the ESPN player pool.")

    season = data["seasonId"]
    week = data["scoringPeriodId"]
    weeks = recent_weeks(week)
    rostered_ids = {
        entry["playerPoolEntry"]["player"]["id"]
        for league_team in teams
        for entry in (league_team.get("roster") or {}).get("entries", [])
    }
    available = [
        {
            **recent_player(entry["player"], season, weeks),
            "status": WAIVER_STATUSES[entry["status"]],
        }
        for entry in pool
        if entry.get("status") in WAIVER_STATUSES
        and entry.get("player")
        and entry["player"]["id"] not in rostered_ids
    ]
    available.sort(key=lambda player: (
        player["average"] is None,
        -(player["average"] or 0),
        player["name"].casefold(),
    ))
    return {
        "weeks": weeks,
        "players": available,
        "roster": [
            recent_player(entry["playerPoolEntry"]["player"], season, weeks)
            for entry in (team.get("roster") or {}).get("entries", [])
        ],
        "poolLimit": WAIVER_POOL_LIMIT,
        "poolLimitReached": len(pool) >= WAIVER_POOL_LIMIT,
    }


STARTER_SLOTS = {
    0: "QB", 1: "Team QB", 2: "RB", 3: "RB/WR", 4: "WR", 5: "WR/TE",
    6: "TE", 7: "Superflex", 8: "DT", 9: "DE", 10: "LB", 11: "DL",
    12: "CB", 13: "S", 14: "DB", 15: "DP", 16: "D/ST", 17: "K",
    18: "P", 19: "HC", 23: "Flex",
}
UNAVAILABLE_STATUSES = {"OUT", "DOUBTFUL", "IR", "INJURY_RESERVE", "SUSPENSION", "SUSPENDED", "PUP"}


@app.get("/api/teams/{team_id}/start-sit")
def get_start_sit(team_id: int):
    data = fetch_league("mRoster")
    team = next((team for team in data.get("teams", []) if team["id"] == team_id), None)
    if team is None:
        raise HTTPException(status_code=404, detail="Team not found.")
    weeks = recent_weeks(data["scoringPeriodId"])
    starters = []
    bench = []
    for entry in (team.get("roster") or {}).get("entries", []):
        player = entry["playerPoolEntry"]["player"]
        summary = recent_player(player, data["seasonId"], weeks)
        if summary["average"] is None:
            continue
        slot = entry.get("lineupSlotId")
        if slot in STARTER_SLOTS:
            starters.append((slot, summary))
        elif slot == 20 and player.get("injuryStatus") not in UNAVAILABLE_STATUSES:
            bench.append((player.get("eligibleSlots") or [], summary))

    candidates = []
    for slot, starter in starters:
        for eligible_slots, reserve in bench:
            gain = round(reserve["average"] - starter["average"], 2)
            if slot in eligible_slots and gain > 0:
                candidates.append({
                    "slot": STARTER_SLOTS[slot],
                    "start": reserve,
                    "sit": starter,
                    "averageGain": gain,
                })

    # Take the largest improvements first, using each starter and reserve once.
    candidates.sort(key=lambda swap: -swap["averageGain"])
    used_players = set()
    swaps = []
    for swap in candidates:
        player_ids = {swap["start"]["id"], swap["sit"]["id"]}
        if used_players.isdisjoint(player_ids):
            swaps.append(swap)
            used_players.update(player_ids)
    return {"weeks": weeks, "scoredStarters": len(starters), "scoredBench": len(bench), "swaps": swaps}


@app.get("/api/trade-comparison")
def get_trade_comparison():
    data = fetch_league("mRoster", "mSettings")
    weeks = recent_weeks(data["scoringPeriodId"])
    counts = (data.get("settings") or {}).get("rosterSettings", {}).get("lineupSlotCounts", {})
    slots = [
        {"id": slot, "label": label}
        for slot, label in STARTER_SLOTS.items()
        for _ in range(counts.get(str(slot), 0))
    ]

    teams = []
    for team in data.get("teams", []):
        players = []
        for entry in (team.get("roster") or {}).get("entries", []):
            player = entry["playerPoolEntry"]["player"]
            slot = entry.get("lineupSlotId")
            eligible = set(player.get("eligibleSlots") or [])
            if slot in STARTER_SLOTS:
                eligible.add(slot)
            players.append({
                **recent_player(player, data["seasonId"], weeks),
                "eligibleSlots": sorted(eligible),
                "available": slot != 21 and player.get("injuryStatus") not in UNAVAILABLE_STATUSES,
            })
        teams.append({**team_summary(team), "players": players})

    return {"weeks": weeks, "slots": slots, "teams": teams}


@app.get("/api/players/{player_id}/game-log")
def get_game_log(player_id: int):
    season = (
        str(DEMO_SEASON) if is_demo_mode() else os.environ.get("ESPN_SEASON", "").strip()
    )
    if not season.isdecimal() or len(season) != 4:
        raise HTTPException(status_code=503, detail="Set ESPN_SEASON to a four-digit year.")
    try:
        return game_log(player_id, int(season))
    except (requests.RequestException, ValueError, KeyError) as exc:
        raise HTTPException(status_code=502, detail="Unable to load NFL game logs.") from exc


build_directory = Path(__file__).resolve().parent.parent / "build"

if build_directory.is_dir():
    app.mount(
        "/",
        StaticFiles(directory=str(build_directory), html=True),
        name="frontend",
    )
