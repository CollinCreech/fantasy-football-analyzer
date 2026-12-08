import { useId, useState } from "react";
import GameLog from "./GameLog";
import "./PlayerCard.css";

function formatPoints(points) {
  return points == null ? "Unavailable" : points.toFixed(2);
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
        <h2>{player.name}</h2>
        {player.position && (
          <p>
            {player.position}
            {player.team ? ` - ${player.team}` : ""}
          </p>
        )}
        <p>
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
