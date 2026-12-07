import { useEffect, useState } from "react";

export default function GameLog({ player }) {
  const [log, setLog] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadLog() {
      try {
        const response = await fetch(`/api/players/${player.id}/game-log`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Unable to load game log.");
        const data = await response.json();
        if (!controller.signal.aborted) setLog(data);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }

    loadLog();
    return () => controller.abort();
  }, [player.id]);

  if (error) return <p role="alert">Couldn’t load the game log. Reopen it to retry.</p>;
  if (!log) return <p role="status">Loading game log…</p>;
  if (log.games.length === 0) {
    return <p>No public game logs available for {log.season}.</p>;
  }

  return (
    <div className="game-log">
      <div
        className="game-log-scroll"
        role="region"
        aria-label={`${player.name} game log table`}
        tabIndex={0}
      >
        <table>
          <caption>{log.season} · Last {log.games.length} {log.games.length === 1 ? "game" : "games"}</caption>
          <thead>
            <tr>
              <th scope="col">Week</th>
              <th scope="col">Opp</th>
              {log.columns.map(({ key, label }) => (
                <th key={key} scope="col">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {log.games.map((game) => (
              <tr key={game.gameId}>
                <th scope="row">
                  {game.week}{game.seasonType === "POST" && " (playoffs)"}
                </th>
                <td>{game.opponent || "—"}</td>
                {log.columns.map(({ key }) => (
                  <td key={key}>{game.stats[key] ?? "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>NFL stats from <a href="https://nflverse.com/">nflverse</a></p>
    </div>
  );
}
