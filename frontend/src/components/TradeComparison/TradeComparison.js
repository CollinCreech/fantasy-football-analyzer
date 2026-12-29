import { useEffect, useRef, useState } from "react";
import { findLeagueTrades, starterGain, summarizeRoster } from "./lineup";
import "./TradeComparison.css";

function PlayerSelection({ team, selected, onChange }) {
  return (
    <fieldset className="trade-panel">
      <legend>{team.name} sends</legend>
      <div className="trade-players">
        {team.players.map((player) => (
          <label key={player.id}>
            <input
              type="checkbox"
              checked={selected.includes(player.id)}
              onChange={(event) => {
                onChange(event.target.checked
                  ? [...selected, player.id]
                  : selected.filter((id) => id !== player.id));
              }}
            />
            {player.name} · {player.position}
          </label>
        ))}
        {team.players.length === 0 && <p>No roster players available.</p>}
      </div>
    </fieldset>
  );
}

function formatPoints(points) {
  return points == null ? "Unavailable" : points.toFixed(2);
}

function formatPointChange(points) {
  return `${points > 0 ? "+" : ""}${formatPoints(points)}`;
}

function TradeFinder({ team, partners, slots, onPreview }) {
  const [result, setResult] = useState(null);
  const [searchTeamId, setSearchTeamId] = useState("");
  const [format, setFormat] = useState("1:1");
  const [sendId, setSendId] = useState("");
  const [keepId, setKeepId] = useState("");
  const [receiveId, setReceiveId] = useState("");
  const [receivePosition, setReceivePosition] = useState("");
  const [minimumGain, setMinimumGain] = useState("");
  const [rankBy, setRankBy] = useState("mine");
  const [onePerPartner, setOnePerPartner] = useState(false);
  const searchTeam = partners.find((partner) => String(partner.id) === searchTeamId);
  const searchTeams = searchTeam ? [searchTeam] : partners;
  const [outgoingSize, incomingSize] = format.split(":").map(Number);
  const receivePositions = [...new Set(partners.flatMap(({ players }) =>
    players.map(({ position }) => position).filter(Boolean)
  ))].sort();

  return (
    <section className="trade-finder" aria-labelledby="trade-finder-heading">
      <div className="trade-finder-header">
        <h3 id="trade-finder-heading">Trade finder</h3>
        <p>Search the league for up to five trades that improve both teams’ recent starter averages.</p>
        <div className="trade-controls">
          <label className="trade-partner">
            Search teams
            <select value={searchTeamId} onChange={(event) => {
              const nextId = event.target.value;
              const nextTeam = partners.find((partner) => String(partner.id) === nextId);
              if (nextTeam && !nextTeam.players.some((player) => String(player.id) === receiveId)) {
                setReceiveId("");
              }
              setSearchTeamId(nextId);
              setResult(null);
            }}>
              <option value="">All other teams</option>
              {partners.map((partner) => (
                <option key={partner.id} value={partner.id}>{partner.name}</option>
              ))}
            </select>
          </label>
          <label className="trade-partner">
            Trade format
            <select value={format} onChange={(event) => {
              setFormat(event.target.value);
              setResult(null);
            }}>
              <option value="1:1">Send 1, receive 1</option>
              <option value="2:1">Send 2, receive 1</option>
              <option value="1:2">Send 1, receive 2</option>
            </select>
          </label>
          <label className="trade-partner">
            Send player
            <select value={sendId} onChange={(event) => {
              setSendId(event.target.value);
              setResult(null);
            }}>
              <option value="">Anyone on my roster</option>
              {team.players.map((player) => (
                <option key={player.id} value={player.id} disabled={String(player.id) === keepId}>
                  {player.name} · {player.position}
                </option>
              ))}
            </select>
          </label>
          <label className="trade-partner">
            Keep player
            <select value={keepId} onChange={(event) => {
              setKeepId(event.target.value);
              setResult(null);
            }}>
              <option value="">No protected player</option>
              {team.players.map((player) => (
                <option key={player.id} value={player.id} disabled={String(player.id) === sendId}>
                  {player.name} · {player.position}
                </option>
              ))}
            </select>
          </label>
          <label className="trade-partner">
            Receive player
            <select value={receiveId} onChange={(event) => {
              setReceiveId(event.target.value);
              setResult(null);
            }}>
              <option value="">{searchTeam ? "Anyone on this team" : "Anyone in the league"}</option>
              {searchTeams.map((partner) => (
                <optgroup key={partner.id} label={partner.name}>
                  {partner.players.map((player) => (
                    <option key={player.id} value={player.id}>{player.name} · {player.position}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="trade-partner">
            Include position in return
            <select value={receivePosition} onChange={(event) => {
              setReceivePosition(event.target.value);
              setResult(null);
            }}>
              <option value="">Any position</option>
              {receivePositions.map((position) => (
                <option key={position} value={position}>{position}</option>
              ))}
            </select>
          </label>
          <label className="trade-partner">
            Minimum gain per team
            <select value={minimumGain} onChange={(event) => {
              setMinimumGain(event.target.value);
              setResult(null);
            }}>
              <option value="">Any improvement</option>
              {[1, 2, 3, 5].map((points) => (
                <option key={points} value={points}>+{points} {points === 1 ? "point" : "points"}</option>
              ))}
            </select>
          </label>
          <label className="trade-partner">
            Rank by
            <select value={rankBy} onChange={(event) => {
              setRankBy(event.target.value);
              setResult(null);
            }}>
              <option value="mine">Biggest gain for my team</option>
              <option value="both">Strongest gain for both teams</option>
            </select>
          </label>
          <label className="trade-partner">
            Offers per team
            <select value={onePerPartner ? "one" : "multiple"} onChange={(event) => {
              setOnePerPartner(event.target.value === "one");
              setResult(null);
            }}>
              <option value="multiple">Allow multiple offers</option>
              <option value="one">One offer per team</option>
            </select>
          </label>
          <button type="button" onClick={() => {
            setResult(findLeagueTrades(team, partners, slots, outgoingSize, incomingSize, {
              partnerId: searchTeam?.id,
              sendId: sendId || null,
              keepId: keepId || null,
              receiveId: receiveId || null,
              receivePosition,
              minimumGain: minimumGain ? Number(minimumGain) : undefined,
              rankBy,
              onePerPartner,
            }));
          }}>
            Find trades
          </button>
        </div>
        {rankBy === "both" && <p className="trade-ranking-help">Offers rank higher when the team gaining fewer points still gets a bigger upgrade.</p>}
      </div>
      <div className="trade-results" aria-live="polite">
        {result?.eligiblePartners === 0 && (
          <p>{searchTeam
            ? `Your team and ${searchTeam.name} both need complete scored starting lineups.`
            : "A search needs complete scored starting lineups for your team and at least one other team."}</p>
        )}
        {result?.eligiblePartners > 0 && result.swaps.length === 0 && (
          <p>No recommendations match this search. Offers must improve both lineups and pass any applicable position checks.</p>
        )}
        {result?.eligiblePartners > 0 && (
          <p>{searchTeam
            ? `Searched ${searchTeam.name} using complete scored lineups.`
            : `Searched ${result.eligiblePartners} of ${partners.length} other teams using complete scored lineups.`}</p>
        )}
        {result?.swaps.length > 0 && (
          <ul>
            {result.swaps.map(({ outgoing, incoming, teamGain, partnerGain, partner }) => {
              const outgoingNames = outgoing.map((player) => player.name).join(" + ");
              const incomingNames = incoming.map((player) => player.name).join(" + ");
              const outgoingIds = outgoing.map((player) => player.id);
              const incomingIds = incoming.map((player) => player.id);
              return (
                <li key={`${partner.id}:${outgoingIds.join(",")}:${incomingIds.join(",")}`}>
                  <h4>{partner.name}</h4>
                  <dl className="trade-offer-players">
                    <div><dt>Send</dt><dd>{outgoingNames}</dd></div>
                    <div><dt>Receive</dt><dd>{incomingNames}</dd></div>
                  </dl>
                  <div className="trade-offer-footer">
                    <dl className="trade-offer-gains">
                      <div><dt>{team.name}</dt><dd>+{formatPoints(teamGain)} pts</dd></div>
                      <div><dt>{partner.name}</dt><dd>+{formatPoints(partnerGain)} pts</dd></div>
                    </dl>
                    <button
                      type="button"
                      aria-label={`Preview trade sending ${outgoingNames} for ${incomingNames} with ${partner.name}`}
                      onClick={() => onPreview(partner.id, outgoingIds, incomingIds)}
                    >
                      Preview trade
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

function TradeImpact({ team, afterPlayers, slots, onlyChangedSlots }) {
  const before = summarizeRoster(team.players, slots);
  const after = summarizeRoster(afterPlayers, slots);
  const difference = starterGain(before, after, slots);
  const positions = [...new Set([...before.depth.keys(), ...after.depth.keys()])].sort();
  const visibleSlots = [...slots.entries()].filter(([index]) =>
    !onlyChangedSlots || before.lineup[index]?.id !== after.lineup[index]?.id
  );

  return (
    <section className="trade-panel">
      <h3>{team.name}</h3>
      {slots.length > 0 ? (
        <>
          <p>
            <strong>Starter points</strong>{" "}
            {formatPoints(before.points)} → {formatPoints(after.points)}
            {difference != null && ` (${formatPointChange(difference)})`}
          </p>
          <p>Scored slots filled {before.filled}/{slots.length} → {after.filled}/{slots.length}</p>
          {visibleSlots.length > 0 ? <table>
            <caption>Starting lineup</caption>
            <thead>
              <tr>
                <th scope="col">Slot</th>
                <th scope="col">Before</th>
                <th scope="col">After</th>
                <th scope="col" className="trade-slot-change">Point change</th>
              </tr>
            </thead>
            <tbody>
              {visibleSlots.map(([index, slot]) => {
                const previous = before.lineup[index];
                const next = after.lineup[index];
                const change = previous && next
                  ? Math.round((next.average - previous.average) * 100) / 100
                  : null;
                return (
                  <tr key={index}>
                    <th scope="row">{slot.label}</th>
                    <td>
                      {previous?.name ?? "—"}
                      {previous && <small className="trade-slot-average">{formatPoints(previous.average)} pts</small>}
                    </td>
                    <td>
                      {next?.name ?? "—"}
                      {next && <small className="trade-slot-average">{formatPoints(next.average)} pts</small>}
                    </td>
                    <td className="trade-slot-change" data-gain={change > 0}>
                      {change == null ? "—" : formatPointChange(change)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table> : <p>No starting slots change.</p>}
        </>
      ) : <p>Starting slot settings unavailable.</p>}
      <table>
        <caption>Roster depth</caption>
        <thead>
          <tr><th scope="col">Position</th><th scope="col">Before</th><th scope="col">After</th></tr>
        </thead>
        <tbody>
          {positions.map((position) => (
            <tr key={position}>
              <th scope="row">{position}</th>
              <td>{before.depth.get(position) ?? 0}</td>
              <td>{after.depth.get(position) ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function CopyTradeOffer({ offer }) {
  const [status, setStatus] = useState("");

  async function copyOffer() {
    setStatus("copying");
    try {
      await navigator.clipboard.writeText(offer);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }

  return (
    <div className="trade-share">
      <div className="trade-share-action">
        <button type="button" onClick={copyOffer} disabled={status === "copying"}>
          Copy trade offer
        </button>
        <span role="status">
          {status === "copied" && "Trade offer copied."}
          {status === "manual" && "Copy the offer from the text box below."}
        </span>
      </div>
      {status === "manual" && (
        <textarea aria-label="Trade offer text" readOnly rows={5} value={offer}
          onFocus={(event) => event.target.select()} />
      )}
    </div>
  );
}

export default function TradeComparison({ teamId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [partnerId, setPartnerId] = useState("");
  const [outgoing, setOutgoing] = useState([]);
  const [incoming, setIncoming] = useState([]);
  const [onlyChangedSlots, setOnlyChangedSlots] = useState(false);
  const comparisonHeading = useRef(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadTradeData() {
      try {
        const response = await fetch("/api/trade-comparison", { signal: controller.signal });
        if (!response.ok) throw new Error("Unable to load trade rosters.");
        const result = await response.json();
        if (!controller.signal.aborted) setData(result);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }

    loadTradeData();
    return () => controller.abort();
  }, []);

  if (error) return <p role="alert">Unable to load trade rosters. Reopen the view to retry.</p>;
  if (!data) return <p role="status">Loading trade rosters…</p>;

  const team = data.teams.find((candidate) => String(candidate.id) === teamId);
  const partners = data.teams.filter((candidate) => String(candidate.id) !== teamId);
  const partner = partners.find((candidate) => String(candidate.id) === partnerId);
  if (!team || !partners.length) return <p role="status">Two league teams are needed to compare a trade.</p>;

  const canCompare = partner && outgoing.length > 0 && incoming.length > 0;
  const weeks = data.weeks;
  const sentPlayers = team.players.filter((player) => outgoing.includes(player.id));
  const receivedPlayers = partner?.players.filter((player) => incoming.includes(player.id)) ?? [];
  const offer = canCompare ? [
    "Would you be interested in this trade?",
    "",
    `${team.name} receives: ${receivedPlayers.map((player) => player.name).join(", ")}`,
    `${partner.name} receives: ${sentPlayers.map((player) => player.name).join(", ")}`,
  ].join("\n") : "";

  return (
    <section className="trade-comparison" aria-labelledby="trade-heading">
      <h2 id="trade-heading">Trade comparison</h2>
      <TradeFinder
        team={team}
        partners={partners}
        slots={data.slots}
        onPreview={(id, outgoingIds, incomingIds) => {
          setPartnerId(String(id));
          setOutgoing(outgoingIds);
          setIncoming(incomingIds);
          comparisonHeading.current.focus();
        }}
      />
      <section className="trade-workspace" aria-labelledby="trade-workspace-heading">
        <h3 id="trade-workspace-heading" ref={comparisonHeading} tabIndex={-1}>Compare a trade</h3>
        <label className="trade-partner">
          Trade partner
          <select
            value={partnerId}
            onChange={(event) => {
              setPartnerId(event.target.value);
              setIncoming([]);
            }}
          >
            <option value="">Select a team</option>
            {partners.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>{candidate.name}</option>
            ))}
          </select>
        </label>
        {partner && (
          <div className="trade-columns">
            <PlayerSelection team={team} selected={outgoing} onChange={setOutgoing} />
            <PlayerSelection team={partner} selected={incoming} onChange={setIncoming} />
          </div>
        )}
        {partner && !canCompare && <p>Select at least one player from each team.</p>}
        {canCompare && (
          <>
            <CopyTradeOffer key={offer} offer={offer} />
            {weeks.length > 0 ? (
              <p>
                Starter points use eligible players’ averages from{" "}
                {weeks.length === 1 ? `Week ${weeks[0]}` : `Weeks ${weeks[0]}–${weeks[weeks.length - 1]}`}.
                A dash marks a missing starter score or a change that can’t be calculated.
              </p>
            ) : <p>Starter points are unavailable before the first completed week.</p>}
            {outgoing.length !== incoming.length && (
              <p>
                {incoming.length > outgoing.length ? team.name : partner.name} gains{" "}
                {Math.abs(incoming.length - outgoing.length)} roster{" "}
                {Math.abs(incoming.length - outgoing.length) === 1 ? "player" : "players"} and may need to free up space.
              </p>
            )}
            {data.slots.length > 0 && (
              <label className="trade-lineup-filter">
                <input type="checkbox" checked={onlyChangedSlots}
                  onChange={(event) => setOnlyChangedSlots(event.target.checked)} />
                Show only changed slots
              </label>
            )}
            <div className="trade-columns">
              <TradeImpact
                team={team}
                afterPlayers={[
                  ...team.players.filter((player) => !outgoing.includes(player.id)),
                  ...receivedPlayers,
                ]}
                slots={data.slots}
                onlyChangedSlots={onlyChangedSlots}
              />
              <TradeImpact
                team={partner}
                afterPlayers={[
                  ...partner.players.filter((player) => !incoming.includes(player.id)),
                  ...sentPlayers,
                ]}
                slots={data.slots}
                onlyChangedSlots={onlyChangedSlots}
              />
            </div>
          </>
        )}
      </section>
    </section>
  );
}
