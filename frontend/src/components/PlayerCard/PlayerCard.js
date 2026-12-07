import { useId, useState } from "react";
import GameLog from "./GameLog";
import "./PlayerCard.css";

function PlayerCard({ player }) {
  const [logOpen, setLogOpen] = useState(false);
  const logId = useId();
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
          {player.points == null ? "Unavailable" : player.points.toFixed(2)}
        </p>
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
