from copy import deepcopy


SEASON = 2025
WEEK = 4
ELIGIBLE_SLOTS = {
    1: [0, 7], 2: [2, 3, 7, 23], 3: [4, 3, 5, 7, 23],
    4: [6, 5, 7, 23], 5: [17], 16: [16],
}


def make_player(player_id, name, position_id, points, slot_id=None):
    stats = []
    if points is not None:
        stats.append({
            "seasonId": SEASON,
            "scoringPeriodId": WEEK,
            "statSourceId": 0,
            "statSplitTypeId": 1,
            "appliedTotal": points,
        })

    return {
        "lineupSlotId": ELIGIBLE_SLOTS[position_id][0] if slot_id is None else slot_id,
        "playerPoolEntry": {
            "player": {
                "id": player_id,
                "fullName": name,
                "defaultPositionId": position_id,
                "eligibleSlots": ELIGIBLE_SLOTS[position_id].copy(),
                "stats": stats,
            }
        }
    }


DEMO_LEAGUE = {
    "seasonId": SEASON,
    "scoringPeriodId": WEEK,
    "settings": {
        "rosterSettings": {
            "lineupSlotCounts": {"0": 1, "2": 1, "4": 1, "6": 1, "16": 1, "17": 1, "20": 2},
        },
    },
    "teams": [
        {
            "id": 1,
            "name": "Demo Dragons",
            "playoffSeed": 2,
            "record": {"overall": {
                "wins": 1, "losses": 2, "ties": 0,
                "pointsFor": 287.45, "pointsAgainst": 304.8,
            }},
            "roster": {
                "entries": [
                    make_player(3918298, "Josh Allen", 1, 24.6),
                    make_player(3929630, "Saquon Barkley", 2, 18.2),
                    make_player(4429795, "Jahmyr Gibbs", 2, 0, slot_id=20),
                    make_player(4362628, "Ja'Marr Chase", 3, 21.4),
                    make_player(4241389, "CeeDee Lamb", 3, 12.8, slot_id=20),
                    make_player(15847, "Travis Kelce", 4, 9.5),
                    make_player(3953687, "Brandon Aubrey", 5, 8, slot_id=17),
                    make_player(16002, "Buffalo Bills D/ST", 16, 6),
                ]
            },
        },
        {
            "id": 2,
            "name": "Sample Sharks",
            "playoffSeed": 1,
            "record": {"overall": {
                "wins": 2, "losses": 1, "ties": 0,
                "pointsFor": 304.8, "pointsAgainst": 287.45,
            }},
            "roster": {
                "entries": [
                    make_player(3916387, "Lamar Jackson", 1, 19.8),
                    make_player(3043078, "Derrick Henry", 2, 22.1),
                    make_player(4430807, "Bijan Robinson", 2, 11.3, slot_id=20),
                    make_player(4262921, "Justin Jefferson", 3, 17.6),
                    make_player(4374302, "Amon-Ra St. Brown", 3, None, slot_id=21),
                    make_player(4432665, "Brock Bowers", 4, 14.2),
                    make_player(4362081, "Cameron Dicker", 5, 12, slot_id=17),
                    make_player(16033, "Baltimore Ravens D/ST", 16, 4),
                ]
            },
        },
    ],
}


def sample_history(player, weekly_points):
    player["stats"].extend(
        {
            "seasonId": SEASON,
            "scoringPeriodId": week,
            "statSourceId": 0,
            "statSplitTypeId": 1,
            "appliedTotal": points,
        }
        for week, points in enumerate(weekly_points, start=1)
        if points is not None
    )


DEMO_WAIVERS = (
    (901001, "Ellis Grant", 2, "FREEAGENT", (8.5, 12, 19.2)),
    (901002, "Nico Bennett", 3, "WAIVERS", (5, 15.6, 18.8)),
    (901003, "Cory Hayes", 3, "FREEAGENT", (0, None, 8.2)),
    (901004, "Owen Hart", 4, "WAIVERS", (7, 10.4, 4.8)),
    (901005, "Miles Wells", 1, "FREEAGENT", (18.6, 15.3, 21.7)),
    (901006, "Kai Turner", 2, "WAIVERS", (None, None, None)),
)


def get_demo_league():
    league = deepcopy(DEMO_LEAGUE)
    sides = []
    for team in league["teams"]:
        total = sum(
            stat["appliedTotal"]
            for entry in team["roster"]["entries"]
            if entry["lineupSlotId"] not in (20, 21)
            for stat in entry["playerPoolEntry"]["player"]["stats"]
        )
        sides.append({
            "teamId": team["id"],
            "totalPoints": round(total, 2),
            "rosterForCurrentScoringPeriod": team["roster"],
        })

    for team in league["teams"]:
        for index, entry in enumerate(team["roster"]["entries"]):
            sample_history(entry["playerPoolEntry"]["player"], (
                6 + index, 7 + index, 9 + index,
            ))

    league["players"] = []
    for player_id, name, position, status, points in DEMO_WAIVERS:
        player = make_player(player_id, name, position, None)["playerPoolEntry"]["player"]
        sample_history(player, points)
        league["players"].append({"player": player, "status": status})

    league["status"] = {"currentMatchupPeriod": WEEK}
    league["schedule"] = [{
        "id": 1,
        "matchupPeriodId": WEEK,
        "home": sides[0],
        "away": sides[1],
    }]
    return league
