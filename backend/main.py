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


def fetch_league(view, *additional_views):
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
        response = requests.get(url, cookies=cookies, timeout=10)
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


def roster_player(entry, season_id, scoring_period_id):
    player = entry["playerPoolEntry"]["player"]
    actual_stats = next(
        (
            stat
            for stat in player.get("stats", [])
            if stat.get("seasonId") == season_id
            and stat.get("scoringPeriodId") == scoring_period_id
            and stat.get("statSourceId") == 0
            and stat.get("statSplitTypeId") == 1
        ),
        None,
    )

    points = (
        actual_stats.get("appliedTotal")
        if actual_stats is not None
        else None
    )

    return {
        "id": player["id"],
        "name": player["fullName"],
        "position": POSITION_LABELS.get(
            player.get("defaultPositionId"), "UNKNOWN"),
        "proTeamId": player.get("proTeamId"),
        "points": points,
        "scoringPeriodId": scoring_period_id,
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
        roster_player(entry, season_id, scoring_period_id)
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
