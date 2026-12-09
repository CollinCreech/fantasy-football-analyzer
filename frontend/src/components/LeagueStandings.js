import { useEffect, useState } from "react";

const sortOptions = {
  seed: "Playoff seed",
  pointsFor: "Points for",
  pointsAgainst: "Points against",
};

function formatPoints(points) {
  return points == null ? "—" : points.toFixed(2);
}

export default function LeagueStandings({ selectedTeamId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [sort, setSort] = useState("seed");

  useEffect(() => {
    const controller = new AbortController();

    async function loadStandings() {
      try {
        const response = await fetch("/api/standings", { signal: controller.signal });
        if (!response.ok) throw new Error("Unable to load standings.");
        const standings = await response.json();
        if (!controller.signal.aborted) setData(standings);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }

    loadStandings();
    return () => controller.abort();
  }, []);

  if (error) return <p role="alert">Unable to load standings. Reopen Standings to retry.</p>;
  if (!data) return <p role="status">Loading standings…</p>;

  const teams = [...data.teams].sort((a, b) => {
    const direction = sort === "seed" ? 1 : -1;
    const left = a[sort] == null ? Infinity : a[sort] * direction;
    const right = b[sort] == null ? Infinity : b[sort] * direction;
    return left === right ? a.name.localeCompare(b.name) : left - right;
  });

  return (
    <section className="league-standings" aria-labelledby="standings-heading">
      <h2 id="standings-heading">League standings</h2>
      {teams.length === 0 ? <p role="status">No standings available.</p> : (
        <>
          <label className="standings-sort">
            Sort by
            <select value={sort} onChange={(event) => setSort(event.target.value)}>
              {Object.entries(sortOptions).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </label>
          <div className="standings-table" role="region" aria-label="League standings table" tabIndex={0}>
            <table>
              <caption>{data.season ? `${data.season} season` : "Season standings"}</caption>
              <thead>
                <tr>
                  <th scope="col" aria-sort={sort === "seed" ? "ascending" : undefined}>Seed</th>
                  <th scope="col">Team</th>
                  <th scope="col">Wins</th>
                  <th scope="col">Losses</th>
                  <th scope="col">Ties</th>
                  <th scope="col" aria-sort={sort === "pointsFor" ? "descending" : undefined}>Points for</th>
                  <th scope="col" aria-sort={sort === "pointsAgainst" ? "descending" : undefined}>Points against</th>
                </tr>
              </thead>
              <tbody>
                {teams.map((team) => {
                  const selected = String(team.id) === selectedTeamId;
                  return (
                    <tr key={team.id} className={selected ? "standings-selected" : undefined}>
                      <td>{team.seed ?? "—"}</td>
                      <th scope="row">{team.name}{selected && <small> · My team</small>}</th>
                      <td>{team.wins ?? "—"}</td>
                      <td>{team.losses ?? "—"}</td>
                      <td>{team.ties ?? "—"}</td>
                      <td>{formatPoints(team.pointsFor)}</td>
                      <td>{formatPoints(team.pointsAgainst)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
