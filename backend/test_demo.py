import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from main import app


class DemoModeTests(unittest.TestCase):
    def setUp(self):
        environment = patch.dict(
            "os.environ",
            {"DEMO_MODE": "true"},
            clear=True,
        )
        environment.start()
        self.addCleanup(environment.stop)

        self.client = TestClient(app)
        self.addCleanup(self.client.close)

        self.espn_request = patch("main.requests.get")
        self.mock_get = self.espn_request.start()
        self.addCleanup(self.espn_request.stop)

    def tearDown(self):
        self.mock_get.assert_not_called()

    def test_demo_works_without_credentials(self):
        config = self.client.get("/api/config")
        self.assertEqual(config.status_code, 200)
        self.assertEqual(config.json(), {"demoMode": True})

        teams = self.client.get("/api/teams")
        self.assertEqual(teams.status_code, 200)
        self.assertEqual(len(teams.json()), 2)

        for team in teams.json():
            response = self.client.get(
                f"/api/teams/{team['id']}/roster"
            )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(len(response.json()["players"]), 8)

    def test_demo_preserves_zero_and_unavailable_scores(self):
        first = self.client.get("/api/teams/1/roster").json()
        second = self.client.get("/api/teams/2/roster").json()

        self.assertTrue(
            any(player["points"] == 0 for player in first["players"])
        )
        self.assertTrue(
            any(player["points"] is None for player in second["players"])
        )

    def test_matchup_keeps_selected_team_first_and_excludes_bench_from_total(self):
        response = self.client.get("/api/teams/2/matchup")

        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["scoringPeriodId"], 4)
        matchup, = data["matchups"]
        self.assertEqual(matchup["team"]["name"], "Sample Sharks")
        self.assertEqual(matchup["opponent"]["name"], "Demo Dragons")
        self.assertEqual(matchup["team"]["points"], 89.7)
        self.assertEqual(matchup["opponent"]["points"], 87.7)
        players = {player["name"]: player for player in matchup["team"]["players"]}
        self.assertEqual(players["Bijan Robinson"]["lineupGroup"], "Bench")
        self.assertEqual(players["Bijan Robinson"]["points"], 11.3)
        self.assertEqual(players["Amon-Ra St. Brown"]["lineupGroup"], "Injured reserve")
        self.assertIsNone(players["Amon-Ra St. Brown"]["points"])

    def test_waiver_wire_ranks_recent_scores_and_preserves_missing_scores(self):
        response = self.client.get("/api/teams/1/waivers")

        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["weeks"], [1, 2, 3])
        self.assertEqual(data["players"][0]["name"], "Miles Wells")
        self.assertEqual(data["players"][-1]["name"], "Kai Turner")
        self.assertIsNone(data["players"][-1]["average"])
        players = {player["name"]: player for player in data["players"]}
        self.assertEqual(players["Cory Hayes"]["average"], 4.1)
        self.assertEqual(players["Cory Hayes"]["weeksScored"], 2)
        self.assertEqual(players["Nico Bennett"]["status"], "On waivers")
        self.assertEqual(data["roster"][0]["name"], "Josh Allen")

    def test_start_sit_suggests_eligible_swaps_and_excludes_injured_reserve(self):
        response = self.client.get("/api/teams/1/start-sit")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["weeks"], [1, 2, 3])
        self.assertEqual(
            {(swap["start"]["name"], swap["sit"]["name"], swap["slot"]) for swap in data["swaps"]},
            {
                ("Jahmyr Gibbs", "Saquon Barkley", "RB"),
                ("CeeDee Lamb", "Ja'Marr Chase", "WR"),
            },
        )
        self.assertTrue(all(swap["averageGain"] == 1 for swap in data["swaps"]))

        sharks = self.client.get("/api/teams/2/start-sit").json()
        self.assertEqual([swap["start"]["name"] for swap in sharks["swaps"]], ["Bijan Robinson"])

    def test_trade_comparison_exposes_slot_eligibility_and_recent_scores(self):
        response = self.client.get("/api/trade-comparison")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["weeks"], [1, 2, 3])
        self.assertEqual({slot["label"] for slot in data["slots"]}, {
            "QB", "RB", "WR", "TE", "K", "D/ST",
        })
        players = {
            player["name"]: player for team in data["teams"] for player in team["players"]
        }
        self.assertIn(23, players["Jahmyr Gibbs"]["eligibleSlots"])
        self.assertEqual(players["Jahmyr Gibbs"]["average"], 9.33)
        self.assertFalse(players["Amon-Ra St. Brown"]["available"])

    def test_standings_returns_demo_records(self):
        response = self.client.get("/api/standings")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["season"], 2025)
        teams = {team["name"]: team for team in data["teams"]}
        self.assertEqual(teams["Sample Sharks"]["seed"], 1)
        self.assertEqual(teams["Demo Dragons"]["ties"], 0)
        self.assertEqual(teams["Demo Dragons"]["pointsAgainst"], 304.8)

    def test_unknown_demo_team_returns_404(self):
        response = self.client.get("/api/teams/999/roster")
        self.assertEqual(response.status_code, 404)

    def test_demo_never_uses_configured_private_credentials(self):
        with patch.dict(
            "os.environ",
            {
                "ESPN_SWID": "private-swid",
                "ESPN_S2": "private-cookie",
                "ESPN_LEAGUE_ID": "999999",
            },
        ):
            response = self.client.get("/api/team")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["teams"][0]["name"], "Demo Dragons")

    def test_disabling_demo_restores_login_requirement(self):
        with patch.dict("os.environ", {"DEMO_MODE": "false"}):
            response = self.client.get("/api/teams")

        self.assertEqual(response.status_code, 503)


if __name__ == "__main__":
    unittest.main()