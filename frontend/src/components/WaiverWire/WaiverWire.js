import { useEffect, useState } from "react";
import "./WaiverWire.css";

function points(value) {
  return value == null ? "Unavailable" : value.toFixed(2);
}

export default function WaiverWire({ teamId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [position, setPosition] = useState("");
  const [comparisonId, setComparisonId] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadWaivers() {
      try {
        const response = await fetch(`/api/teams/${teamId}/waivers`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Unable to load waiver wire.");
        const result = await response.json();
        if (!controller.signal.aborted) setData(result);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }

    loadWaivers();
    return () => controller.abort();
  }, [teamId]);

  if (error) return <p role="alert">Unable to load the waiver wire. Reopen it to retry.</p>;
  if (!data) return <p role="status">Loading waiver wire…</p>;

  const players = data.players.filter((player) => !position || player.position === position);
  const comparison = data.roster.find((player) => String(player.id) === comparisonId);
  const weeks = data.weeks;

  return (
    <section className="waiver-wire" aria-labelledby="waiver-heading">
      <h2 id="waiver-heading">Waiver wire</h2>
      <p>
        {weeks.length === 0
          ? "Recent averages appear after the first scoring week."
          : `Average fantasy points across available scores from ${weeks.length === 1
            ? `Week ${weeks[0]}`
            : `Weeks ${weeks[0]}–${weeks[weeks.length - 1]}`}.`}
      </p>
      {data.poolLimitReached && (
        <p>Showing picks from ESPN’s first {data.poolLimit} available players by roster percentage.</p>
      )}
      <div className="waiver-filters">
        <label>
          Position
          <select value={position} onChange={(event) => setPosition(event.target.value)}>
            <option value="">All positions</option>
            {["QB", "RB", "WR", "TE", "K", "D/ST"].map((slot) => (
              <option value={slot} key={slot}>{slot}</option>
            ))}
          </select>
        </label>
        <label>
          Compare with a roster player
          <select value={comparisonId} onChange={(event) => setComparisonId(event.target.value)}>
            <option value="">Select a player</option>
            {data.roster.map((player) => (
              <option value={player.id} key={player.id}>
                {player.name} · {player.position}
              </option>
            ))}
          </select>
        </label>
      </div>
      {comparison && (
        <p>
          {comparison.average == null
            ? `Recent scores are unavailable for ${comparison.name}.`
            : `${comparison.name} averages ${points(comparison.average)} points across ${comparison.weeksScored} scored weeks.`}
        </p>
      )}
      {players.length === 0 ? (
        <p role="status">No available players for this filter.</p>
      ) : (
        <div
          className="waiver-table"
          role="region"
          aria-label="Available players"
          tabIndex={0}
        >
          <table aria-label="Waiver wire rankings">
            <thead>
              <tr>
                <th scope="col">Player</th>
                <th scope="col">Pos</th>
                <th scope="col">Status</th>
                <th scope="col">Avg pts</th>
                <th scope="col">Weeks scored</th>
                {comparison && <th scope="col">Avg pts difference</th>}
              </tr>
            </thead>
            <tbody>
              {players.map((player) => {
                const difference = comparison?.average != null && player.average != null
                  ? player.average - comparison.average
                  : null;
                return (
                  <tr key={player.id}>
                    <th scope="row">{player.name}</th>
                    <td>{player.position}</td>
                    <td>{player.status}</td>
                    <td>{points(player.average)}</td>
                    <td>{player.weeksScored}</td>
                    {comparison && (
                      <td>{difference > 0 ? "+" : ""}{points(difference)}</td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
