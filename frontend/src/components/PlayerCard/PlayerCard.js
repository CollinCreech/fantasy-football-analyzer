import { useId, useState } from "react";
import GameLog from "./GameLog";
import "./PlayerCard.css";

function formatPoints(points) {
  return points == null ? "Unavailable" : points.toFixed(2);
}

function ScoringHistory({ history, demoMode }) {
  return (
    <details className="scoring-history">
      <summary>Scoring history</summary>
      {history.length === 0 ? (
        <p>Scores appear after the first completed week.</p>
      ) : (
        <table>
          <caption>{demoMode ? "Sample fantasy points" : "Weekly fantasy points"}</caption>
          <thead>
            <tr>
              <th scope="col">Week</th>
              <th scope="col">Points</th>
              <th scope="col">3-week avg</th>
            </tr>
          </thead>
          <tbody>
            {history.map(({ week, points, rollingAverage }) => (
              <tr key={week}>
                <th scope="row">{week}</th>
                <td>{formatPoints(points)}</td>
                <td>{formatPoints(rollingAverage)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </details>
  );
}

function PlayerCard({ player, demoMode = false }) {
  const [logOpen, setLogOpen] = useState(false);
  const logId = useId();
  const projections = player.projections;
  const recentAverage = projections?.recentAverage;
  const weeksScored = projections?.weeksScored;
  return (
    <div className={logOpen ? "player-card player-card-expanded" : "player-card"}>
      <div className="player-info">
        {player.position && (
          <p className="player-position">
            {player.position}
            {player.team ? ` - ${player.team}` : ""}
          </p>
        )}
        <h3>{player.name}</h3>
        <p className="player-week-score">
          Week {player.scoringPeriodId} points:{" "}
          {formatPoints(player.points)}
        </p>
        {projections && (
          <dl className="player-projections" aria-label="Fantasy projections">
            <div>
              <dt>{demoMode ? "Sample projection" : "Recent-form projection"}</dt>
              <dd>
                {formatPoints(recentAverage)}
                {recentAverage != null && (
                  <small> · {weeksScored} scored {weeksScored === 1 ? "week" : "weeks"}</small>
                )}
              </dd>
            </div>
            {!demoMode && (
              <div>
                <dt>ESPN projection</dt>
                <dd>{formatPoints(projections.espn)}</dd>
              </div>
            )}
          </dl>
        )}
        {player.scoringHistory && (
          <ScoringHistory history={player.scoringHistory} demoMode={demoMode} />
        )}
        {player.position !== "D/ST" && (
          <>
            <button
              type="button"
              className="game-log-toggle"
              aria-label={`${logOpen ? "Hide" : "Show"} game log for ${player.name}`}
              aria-expanded={logOpen}
              aria-controls={logId}
              onClick={() => setLogOpen(!logOpen)}
            >
              {logOpen ? "Hide game log" : "Game log"}
            </button>
            <div id={logId} hidden={!logOpen}>
              {logOpen && <GameLog key={player.id} player={player} />}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default PlayerCard;
