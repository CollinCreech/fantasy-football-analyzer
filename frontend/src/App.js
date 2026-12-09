import "./App.css";
import MatchupView from "./components/MatchupView/MatchupView";
import TradeComparison from "./components/TradeComparison/TradeComparison";
import LeagueStandings from "./components/LeagueStandings";
import StartSit from "./components/StartSit";
import WaiverWire from "./components/WaiverWire/WaiverWire";
import PlayerCard from "./components/PlayerCard/PlayerCard";
import { useEffect, useState } from "react";

function App() {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedPosition, setSelectedPosition] = useState("ALL");
  const [teams, setTeams] = useState([]);
  const [selectedTeamId, setSelectedTeamId] = useState("");
  const [teamsLoading, setTeamsLoading] = useState(true);
  const [teamsError, setTeamsError] = useState("");
  const [rosterPlayers, setRosterPlayers] = useState([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterError, setRosterError] = useState("");
  const [demoMode, setDemoMode] = useState(false);
  const [view, setView] = useState("roster");

  useEffect(() => {
    const controller = new AbortController();

    async function loadTeams() {
      try {
        const [configResponse, teamsResponse] = await Promise.all([
          fetch("/api/config", { signal: controller.signal }),
          fetch("/api/teams", { signal: controller.signal }),
        ]);

        if (!configResponse.ok || !teamsResponse.ok) {
          throw new Error("Unable to load league teams.");
        }

        const [config, data] = await Promise.all([
          configResponse.json(),
          teamsResponse.json(),
        ]);

        if (!controller.signal.aborted) {
          setDemoMode(config.demoMode === true);
          setTeams(data);
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          setTeamsError(
            "Unable to load league teams. Try refreshing the page.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setTeamsLoading(false);
        }
      }
    }

    loadTeams();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!selectedTeamId) {
      setRosterPlayers([]);
      setRosterLoading(false);
      setRosterError("");
      return;
    }

    if (view !== "roster") return;

    const controller = new AbortController();

    async function loadRoster() {
      setRosterLoading(true);
      setRosterError("");
      setRosterPlayers([]);

      try {
        const response = await fetch(`/api/teams/${selectedTeamId}/roster`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("Unable to load roster.");
        }

        const data = await response.json();

        if (!controller.signal.aborted) {
          setRosterPlayers(data.players);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setRosterError(
            "Unable to load roster. Please select your team again.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setRosterLoading(false);
        }
      }
    }

    loadRoster();
    return () => controller.abort();
  }, [selectedTeamId, view]);

  const filteredPlayers = rosterPlayers.filter((player) => {
    const matchesSearch = player.name
      .toLowerCase()
      .includes(searchTerm.trim().toLowerCase());

    const matchesPosition =
      selectedPosition === "ALL" || player.position === selectedPosition;

    return matchesSearch && matchesPosition;
  });

  return (
    <div className="App">
      <header className="app-masthead">
        <div className="app-masthead-inner">
          <div className="app-intro">
            <h1>Fantasy Football <span>Analyzer</span></h1>
            {demoMode ? (
              <p className="demo-banner">
                Demo mode — explore fictional teams, sample fantasy scores, and real NFL game logs.
              </p>
            ) : (
              <p>Manage your roster, scout the waiver wire, and find your next trade.</p>
            )}
          </div>
          <div className="team-picker">
            {teamsLoading && <p role="status">Loading league teams…</p>}
            {teamsError && <p role="alert">{teamsError}</p>}

            {!teamsLoading && !teamsError && (
              <>
                <label htmlFor="team-selector">My team</label>
                <select
                  id="team-selector"
                  value={selectedTeamId}
                  onChange={(event) => {
                    setSelectedTeamId(event.target.value);
                    if (!event.target.value) setView("roster");
                    setSearchTerm("");
                    setSelectedPosition("ALL");
                  }}
                >
                  <option value="">Select your team</option>
                  {teams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </select>

                {teams.length === 0 && <p>No league teams found.</p>}
              </>
            )}
          </div>
        </div>
      </header>
      <main className="app-main">
        {selectedTeamId && (
          <nav className="team-views" aria-label="Team view">
            {[
              ["roster", "Roster"],
              ["matchup", "Weekly matchup"],
              ["waivers", "Waiver wire"],
              ["start-sit", "Start/sit"],
              ["trade", "Trade comparison"],
              ["standings", "Standings"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={view === key}
                onClick={() => setView(key)}
              >
                {label}
              </button>
            ))}
          </nav>
        )}
        {view === "matchup" && selectedTeamId && (
          <MatchupView key={selectedTeamId} teamId={selectedTeamId} />
        )}
        {view === "waivers" && selectedTeamId && (
          <WaiverWire key={selectedTeamId} teamId={selectedTeamId} />
        )}
        {view === "start-sit" && selectedTeamId && (
          <StartSit key={selectedTeamId} teamId={selectedTeamId} />
        )}
        {view === "trade" && selectedTeamId && (
          <TradeComparison key={selectedTeamId} teamId={selectedTeamId} />
        )}
        {view === "standings" && <LeagueStandings selectedTeamId={selectedTeamId} />}
        {view === "roster" && (
          <section className="roster-view" aria-labelledby="roster-heading">
            <h2 id="roster-heading">Roster</h2>
            <div className="player-search">
              <label htmlFor="player-search">
                Search players
                <input
                  id="player-search"
                  type="search"
                  placeholder="Enter a player name"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                />
              </label>
              <label htmlFor="position-filter">
                Position
                <select
                  id="position-filter"
                  value={selectedPosition}
                  onChange={(event) => setSelectedPosition(event.target.value)}
                >
                  <option value="ALL">All positions</option>
                  <option value="QB">Quarterback</option>
                  <option value="RB">Running back</option>
                  <option value="WR">Wide receiver</option>
                  <option value="TE">Tight end</option>
                  <option value="K">Kicker</option>
                  <option value="D/ST">Defense / Special teams</option>
                </select>
              </label>
            </div>
            {!selectedTeamId && (
              <p role="status">Select a team to view its roster.</p>
            )}
            {rosterLoading && <p role="status">Loading roster…</p>}
            {rosterError && <p role="alert">{rosterError}</p>}
            {selectedTeamId &&
              !rosterLoading &&
              !rosterError &&
              filteredPlayers.length === 0 && <p role="status">No players found.</p>}
            {filteredPlayers.length > 0 && (
              <p className="roster-projection-note">
                Projections average available fantasy scores from the previous three weeks.
                {!demoMode && " ESPN projections use ESPN’s current-week estimate."}
              </p>
            )}
            <div className="player-list">
              {filteredPlayers.map((player) => (
                <PlayerCard key={player.id} player={player} demoMode={demoMode} />
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
