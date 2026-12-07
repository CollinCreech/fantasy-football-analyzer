import { useEffect, useState } from "react";
import "./MatchupView.css";

const lineupGroups = ["Starters", "Bench", "Injured reserve", "Unassigned"];

function formatPoints(points) {
  return points == null ? "Unavailable" : points.toFixed(2);
}

function Lineup({ team }) {
  return (
    <section className="matchup-lineup">
      <h3>{team.name}</h3>
      <p className="matchup-total">Matchup total: {formatPoints(team.points)}</p>
      {team.players.length === 0 && <p>Lineup unavailable.</p>}
      {lineupGroups.map((group) => {
        const players = team.players.filter((player) => player.lineupGroup === group);
        if (players.length === 0) return null;

        return (
          <table key={group}>
            <caption>{group}</caption>
            <thead>
              <tr>
                <th scope="col">Player</th>
                <th scope="col">Pos</th>
                <th scope="col">Pts</th>
              </tr>
            </thead>
            <tbody>
              {players.map((player) => (
                <tr key={player.id}>
                  <th scope="row">{player.name}</th>
                  <td>{player.position}</td>
                  <td>{formatPoints(player.points)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        );
      })}
    </section>
  );
}

function ScoreMargin({ team, opponent }) {
  if (team.points == null || opponent.points == null) {
    return <p>Score margin unavailable.</p>;
  }

  const margin = Number((team.points - opponent.points).toFixed(2));
  if (margin === 0) return <p>Tied on points</p>;

  const leader = margin > 0 ? team : opponent;
  return <p>{leader.name} leads by {formatPoints(Math.abs(margin))} points</p>;
}

export default function MatchupView({ teamId }) {
  const [matchupData, setMatchupData] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadMatchup() {
      try {
        const response = await fetch(`/api/teams/${teamId}/matchup`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Unable to load matchup.");
        const data = await response.json();
        if (!controller.signal.aborted) setMatchupData(data);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }

    loadMatchup();
    return () => controller.abort();
  }, [teamId]);

  if (error) return <p role="alert">Unable to load matchup. Try opening it again.</p>;
  if (!matchupData) return <p role="status">Loading matchup…</p>;

  const { scoringPeriodId, matchups } = matchupData;
  return (
    <section className="matchup-view" aria-labelledby="matchup-heading">
      <h2 id="matchup-heading">
        {scoringPeriodId > 0 ? `Week ${scoringPeriodId} matchup` : "Weekly matchup"}
      </h2>
      {matchups.length === 0 && <p>No opponent scheduled for this week.</p>}
      {matchups.map(({ id, team, opponent }) => (
        <div key={id} className="matchup-game">
          <ScoreMargin team={team} opponent={opponent} />
          <div className="matchup-lineups">
            <Lineup team={team} />
            <Lineup team={opponent} />
          </div>
        </div>
      ))}
    </section>
  );
}
