from copy import deepcopy


SEASON = 2026
WEEK = 4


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
        "lineupSlotId": position_id if slot_id is None else slot_id,
        "playerPoolEntry": {
            "player": {
                "id": player_id,
                "fullName": name,
                "defaultPositionId": position_id,
                "stats": stats,
            }
        }
    }


DEMO_LEAGUE = {
    "seasonId": SEASON,
    "scoringPeriodId": WEEK,
    "teams": [
        {
            "id": 1,
            "name": "Demo Dragons",
            "roster": {
                "entries": [
                    make_player(101, "Alex Rivers", 1, 24.6),
                    make_player(102, "Jordan Brooks", 2, 18.2),
                    make_player(103, "Casey Morgan", 2, 0, slot_id=20),
                    make_player(104, "Taylor Hayes", 3, 21.4),
                    make_player(105, "Cameron Reed", 3, 12.8, slot_id=20),
                    make_player(106, "Drew Parker", 4, 9.5),
                    make_player(107, "Avery Stone", 5, 8, slot_id=17),
                    make_player(108, "Demo City Defense", 16, 6),
                ]
            },
        },
        {
            "id": 2,
            "name": "Sample Sharks",
            "roster": {
                "entries": [
                    make_player(201, "Sam Carter", 1, 19.8),
                    make_player(202, "Riley Bennett", 2, 22.1),
                    make_player(203, "Jamie Ellis", 2, 11.3, slot_id=20),
                    make_player(204, "Quinn Foster", 3, 17.6),
                    make_player(205, "Dakota Lane", 3, None, slot_id=21),
                    make_player(206, "Reese Walker", 4, 14.2),
                    make_player(207, "Skyler Mason", 5, 12, slot_id=17),
                    make_player(208, "Sample Bay Defense", 16, 4),
                ]
            },
        },
    ],
}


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

    league["status"] = {"currentMatchupPeriod": WEEK}
    league["schedule"] = [{
        "id": 1,
        "matchupPeriodId": WEEK,
        "home": sides[0],
        "away": sides[1],
    }]
    return league
