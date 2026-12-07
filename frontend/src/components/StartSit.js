import { useEffect, useState } from "react";

export default function StartSit({ teamId }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadSuggestions() {
      try {
        const response = await fetch(`/api/teams/${teamId}/start-sit`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Unable to load suggestions.");
        const data = await response.json();
        if (!controller.signal.aborted) setResult(data);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }

    loadSuggestions();
    return () => controller.abort();
  }, [teamId]);

  if (error) return <p role="alert">Unable to load suggestions. Reopen Start/sit to retry.</p>;
  if (!result) return <p role="status">Loading start/sit suggestions…</p>;

  const { weeks, scoredStarters, scoredBench, swaps } = result;
  return (
    <section className="start-sit" aria-labelledby="start-sit-heading">
      <h2 id="start-sit-heading">Start/sit suggestions</h2>
      {weeks.length > 0 && (
        <p>
          Based on average fantasy points in{" "}
          {weeks.length === 1 ? `Week ${weeks[0]}` : `Weeks ${weeks[0]}–${weeks[weeks.length - 1]}`}.
          Check bye weeks and lineup locks in ESPN before making a swap.
        </p>
      )}
      {swaps.length > 0 ? (
        <ul className="start-sit-swaps">
          {swaps.map(({ slot, start, sit, averageGain }) => (
            <li key={start.id}>
              <h3>{slot} · +{averageGain.toFixed(2)} average points</h3>
              <p><strong>Start {start.name}</strong> · {start.average.toFixed(2)} pts/game ({start.weeksScored} scored)</p>
              <p><strong>Sit {sit.name}</strong> · {sit.average.toFixed(2)} pts/game ({sit.weeksScored} scored)</p>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status">
          {scoredStarters > 0 && scoredBench > 0
            ? "No eligible bench player with a higher recent average."
            : "Recent scores are needed for both starters and bench players."}
        </p>
      )}
    </section>
  );
}
