import unittest
from unittest.mock import patch

from main import get_roster, get_waivers


class RosterScoringTests(unittest.TestCase):
    def get_player(self, stats, week=4):
        league = {
            "seasonId": 2026,
            "scoringPeriodId": week,
            "teams": [{
                "id": 1,
                "roster": {
                    "entries": [{
                        "playerPoolEntry": {
                            "player": {
                                "id": 123,
                                "fullName": "Test Player",
                                "defaultPositionId": 2,
                                "proTeamId": 4,
                                "stats": stats,
                            }
                        }
                    }]
                },
            }],
        }

        with patch("main.fetch_league", return_value=league):
            return get_roster(1)["players"][0]

    def stat(self, points, **overrides):
        return {
            "seasonId": 2026,
            "scoringPeriodId": 4,
            "statSourceId": 0,
            "statSplitTypeId": 1,
            "appliedTotal": points,
            **overrides,
        }

    def test_selects_current_week_actual_points(self):
        player = self.get_player([
            self.stat(16.2, statSourceId=1),
            self.stat(58, scoringPeriodId=0, statSplitTypeId=0),
            self.stat(8.9, scoringPeriodId=3),
            self.stat(22, seasonId=2025),
            self.stat(99, statSplitTypeId=2),
            self.stat(19.1),
        ])

        self.assertEqual(player["points"], 19.1)
        self.assertEqual(player["scoringPeriodId"], 4)

    def test_preserves_zero_points(self):
        player = self.get_player([self.stat(0)])

        self.assertEqual(player["points"], 0)

    def test_missing_actual_points_are_unavailable(self):
        player = self.get_player([
            self.stat(16.2, statSourceId=1),
        ])

        self.assertIsNone(player["points"])


    def test_projections_keep_recent_actuals_and_current_espn_estimate_separate(self):
        player = self.get_player([
            self.stat(0, scoringPeriodId=1),
            self.stat(16, scoringPeriodId=3),
            self.stat(99, scoringPeriodId=3, statSourceId=1),
            self.stat(99, scoringPeriodId=2, seasonId=2025),
            self.stat(99, scoringPeriodId=0, statSourceId=1),
            self.stat(18, statSourceId=1),
            self.stat(100),
        ])

        self.assertEqual(player["points"], 100)
        self.assertEqual(player["projections"], {
            "recentAverage": 8,
            "weeksScored": 2,
            "espn": 18,
        })

    def test_projections_preserve_zero_and_missing_history(self):
        player = self.get_player([self.stat(0, statSourceId=1)])

        self.assertEqual(player["projections"], {
            "recentAverage": None,
            "weeksScored": 0,
            "espn": 0,
        })


    def test_scoring_history_shows_six_completed_weeks_with_rolling_averages(self):
        player = self.get_player([
            self.stat(30, scoringPeriodId=1),
            self.stat(-4, scoringPeriodId=5),
            self.stat(12, scoringPeriodId=6),
            self.stat(0, scoringPeriodId=8),
            self.stat(99, scoringPeriodId=7, statSourceId=1),
            self.stat(100, scoringPeriodId=9),
        ], week=9)

        history = player["scoringHistory"]
        self.assertEqual([entry["week"] for entry in history], [8, 7, 6, 5, 4, 3])
        self.assertEqual(history[:3], [
            {"week": 8, "points": 0, "rollingAverage": 6},
            {"week": 7, "points": None, "rollingAverage": 4},
            {"week": 6, "points": 12, "rollingAverage": 4},
        ])
        self.assertEqual(history[0]["rollingAverage"], player["projections"]["recentAverage"])
        self.assertEqual(self.get_player([], week=1)["scoringHistory"], [])


class WaiverScoringTests(unittest.TestCase):
    def test_excludes_rostered_players_and_unfinished_week_scores(self):
        def player(player_id, name):
            return {
                "id": player_id,
                "fullName": name,
                "defaultPositionId": 2,
                "stats": [
                    {"seasonId": 2026, "scoringPeriodId": week, "statSourceId": source,
                     "statSplitTypeId": 1, "appliedTotal": points}
                    for week, source, points in [(3, 0, -1), (3, 1, 50), (4, 0, 100)]
                ],
            }

        rostered = player(1, "Rostered Player")
        league = {
            "seasonId": 2026,
            "scoringPeriodId": 4,
            "teams": [
                {"id": 1, "roster": {"entries": []}},
                {"id": 2, "roster": {"entries": [{"playerPoolEntry": {"player": rostered}}]}},
            ],
            "players": [
                {"status": "FREEAGENT", "player": rostered},
                {"status": "WAIVERS", "player": player(2, "Available Player")},
                {"status": "ONTEAM", "player": player(3, "Unavailable Player")},
            ],
        }
        with patch("main.fetch_league", return_value=league):
            result = get_waivers(1)

        self.assertEqual([player["id"] for player in result["players"]], [2])
        self.assertEqual(result["players"][0]["average"], -1)
        self.assertEqual(result["players"][0]["weeksScored"], 1)


if __name__ == "__main__":
    unittest.main()
