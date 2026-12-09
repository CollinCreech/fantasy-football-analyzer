import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";

const originalFetch = global.fetch;

const teams = [
  { id: 1, name: "Team One" },
  { id: 2, name: "Team Two" },
];

const rosters = {
  1: [
    { id: 101, name: "Josh Allen", position: "QB" },
    { id: 102, name: "Chase Brown", position: "RB" },
  ],
  2: [{ id: 201, name: "Patrick Mahomes", position: "QB" }],
};

beforeEach(() => {
  global.fetch = jest.fn(async (url) => {
    if (url === "/api/config") {
      return { ok: true, json: async () => ({ demoMode: false }) };
    }
    if (url === "/api/teams") {
      return { ok: true, json: async () => teams };
    }

    const match = url.match(/^\/api\/teams\/(\d+)\/roster$/);
    const players = match && rosters[match[1]];

    if (players) {
      return {
        ok: true,
        json: async () => ({
          teamId: Number(match[1]),
          players,
        }),
      };
    }

    throw new Error(`Unexpected request: ${url}`);
  });
});

afterEach(() => {
  global.fetch = originalFetch;
});

async function selectTeam(id = "1") {
  const selector = await screen.findByRole("combobox", {
    name: /my team/i,
  });

  await userEvent.selectOptions(selector, id);

  const name = id === "1" ? "Josh Allen" : "Patrick Mahomes";
  await screen.findByRole("heading", { name });

  return selector;
}

test("shows a selection prompt without loading a roster initially", async () => {
  render(<App />);
  await screen.findByRole("combobox", { name: /my team/i });

  expect(
    screen.getByText("Select a team to view its roster."),
  ).toBeInTheDocument();
  expect(screen.queryAllByRole("heading", { level: 2 })).toHaveLength(0);
  expect(global.fetch).toHaveBeenCalledTimes(2);
});

test("loads the selected team's roster", async () => {
  render(<App />);
  await selectTeam();

  expect(global.fetch).toHaveBeenCalledWith(
    "/api/teams/1/roster",
    expect.objectContaining({ signal: expect.anything() }),
  );
  expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(2);
  expect(
    screen.getByRole("heading", { name: "Chase Brown" }),
  ).toBeInTheDocument();
});

test("combines case-insensitive search with position filtering", async () => {
  render(<App />);
  await selectTeam();

  const search = screen.getByRole("searchbox", { name: /search players/i });
  const position = screen.getByRole("combobox", { name: /^position$/i });

  await userEvent.type(search, " JOSH ");
  await userEvent.selectOptions(position, "QB");

  expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
  expect(
    screen.getByRole("heading", { name: "Josh Allen" }),
  ).toBeInTheDocument();

  await userEvent.selectOptions(position, "RB");

  expect(screen.getByText("No players found.")).toBeInTheDocument();
  expect(screen.queryAllByRole("heading", { level: 2 })).toHaveLength(0);

  await userEvent.clear(search);

  expect(
    screen.getByRole("heading", { name: "Chase Brown" }),
  ).toBeInTheDocument();
  expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);

  await userEvent.selectOptions(position, "ALL");

  expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(2);
});

test("switching teams resets filters and replaces the roster", async () => {
  render(<App />);
  await selectTeam();

  const search = screen.getByRole("searchbox", { name: /search players/i });
  const position = screen.getByRole("combobox", { name: /^position$/i });

  await userEvent.type(search, "chase");
  await userEvent.selectOptions(position, "RB");
  await selectTeam("2");

  expect(search).toHaveValue("");
  expect(position).toHaveValue("ALL");
  expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
  expect(
    screen.queryByRole("heading", { name: "Chase Brown" }),
  ).not.toBeInTheDocument();
});

test("clearing the team selection removes the roster", async () => {
  render(<App />);
  const selector = await selectTeam();

  await userEvent.selectOptions(selector, "");

  await waitFor(() => {
    expect(screen.queryAllByRole("heading", { level: 2 })).toHaveLength(0);
  });
  expect(
    screen.getByText("Select a team to view its roster."),
  ).toBeInTheDocument();
});

test("shows an error and removes the old roster when a request fails", async () => {
  render(<App />);
  const selector = await selectTeam();

  global.fetch.mockResolvedValueOnce({ ok: false });
  await userEvent.selectOptions(selector, "2");

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Unable to load roster.",
  );
  expect(screen.queryAllByRole("heading", { level: 2 })).toHaveLength(0);
  expect(screen.queryByText("No players found.")).not.toBeInTheDocument();
});

test("labels demo data and keeps team selection working", async () => {
  const privateFetch = global.fetch;

  global.fetch = jest.fn((url, options) => {
    if (url === "/api/config") {
      return Promise.resolve({
        ok: true,
        json: async () => ({ demoMode: true }),
      });
    }

    return privateFetch(url, options);
  });

  render(<App />);
  await selectTeam();

  expect(
    screen.getByText(/Demo mode — explore fictional teams/),
  ).toBeInTheDocument();

  expect(
    screen.getByRole("heading", { name: "Josh Allen" }),
  ).toBeInTheDocument();
});

test("does not show a demo banner in private mode", async () => {
  render(<App />);
  await screen.findByRole("combobox", { name: /my team/i });

  expect(
    screen.queryByText(/Demo mode — explore fictional teams/),
  ).not.toBeInTheDocument();
});

test("opens the matchup for the selected team and updates when the team changes", async () => {
  const rosterFetch = global.fetch;
  global.fetch = jest.fn(async (url, options) => {
    const match = url.match(/^\/api\/teams\/(\d+)\/matchup$/);
    if (!match) return rosterFetch(url, options);

    const teamId = Number(match[1]);
    const sides = teams.map((team) => ({
      ...team,
      points: team.id === 1 ? 10 : 0,
      players: [{
        ...rosters[team.id][0],
        lineupGroup: team.id === 1 ? "Starters" : "Bench",
        points: team.id === 1 ? 10 : 0,
      }],
    }));
    return {
      ok: true,
      json: async () => ({
        scoringPeriodId: 4,
        matchups: [{
          id: 1,
          team: sides[teamId - 1],
          opponent: sides[2 - teamId],
        }],
      }),
    };
  });

  render(<App />);
  const selector = await selectTeam();

  await userEvent.click(screen.getByRole("button", { name: /weekly matchup/i }));
  expect(await screen.findByRole("heading", { name: "Week 4 matchup" }))
    .toBeInTheDocument();
  expect(screen.getByText("Team One leads by 10.00 points")).toBeInTheDocument();
  expect(screen.getByRole("table", { name: "Starters" })).toHaveTextContent("Josh Allen");
  expect(screen.getByRole("table", { name: "Bench" })).toHaveTextContent("Patrick Mahomes");
  expect(screen.getByText("Matchup total: 0.00")).toBeInTheDocument();

  await userEvent.selectOptions(selector, "2");
  await screen.findByRole("heading", { name: "Week 4 matchup" });
  expect(screen.getAllByRole("heading", { level: 3 })[0]).toHaveTextContent("Team Two");
});

test("filters waiver picks and compares them with a roster player", async () => {
  const rosterFetch = global.fetch;
  global.fetch = jest.fn(async (url, options) => {
    if (url !== "/api/teams/1/waivers") return rosterFetch(url, options);
    return {
      ok: true,
      json: async () => ({
        weeks: [1, 2, 3],
        players: [
          { id: 5, name: "Top Pick", position: "RB", status: "Free agent", average: 12, weeksScored: 3 },
          { id: 6, name: "Receiver", position: "WR", status: "On waivers", average: null, weeksScored: 0 },
        ],
        roster: [{ id: 102, name: "Chase Brown", position: "RB", average: 8, weeksScored: 3 }],
      }),
    };
  });

  render(<App />);
  await selectTeam();
  await userEvent.click(screen.getByRole("button", { name: /waiver wire/i }));
  await screen.findByRole("table", { name: "Waiver wire rankings" });

  await userEvent.selectOptions(screen.getByRole("combobox", { name: "Position" }), "RB");
  expect(screen.getByRole("rowheader", { name: "Top Pick" })).toBeInTheDocument();
  expect(screen.queryByRole("rowheader", { name: "Receiver" })).not.toBeInTheDocument();

  await userEvent.selectOptions(
    screen.getByRole("combobox", { name: "Compare with a roster player" }),
    "102",
  );
  expect(screen.getByRole("cell", { name: "+4.00" })).toBeInTheDocument();
});

test("shows the reason for a start/sit swap", async () => {
  const rosterFetch = global.fetch;
  global.fetch = jest.fn(async (url, options) => {
    if (url !== "/api/teams/1/start-sit") return rosterFetch(url, options);
    return {
      ok: true,
      json: async () => ({
        weeks: [1, 2, 3],
        swaps: [{
          slot: "RB",
          start: { id: 103, name: "Reserve Runner", average: 12, weeksScored: 3 },
          sit: { id: 102, name: "Chase Brown", average: 8, weeksScored: 3 },
          averageGain: 4,
        }],
      }),
    };
  });

  render(<App />);
  await selectTeam();
  await userEvent.click(screen.getByRole("button", { name: "Start/sit" }));
  expect(await screen.findByRole("heading", { name: /RB · \+4.00 average points/ }))
    .toBeInTheDocument();
  expect(screen.getByText("Start Reserve Runner")).toBeInTheDocument();
  expect(screen.getByText("Sit Chase Brown")).toBeInTheDocument();
});

test("compares both lineups after exchanging players", async () => {
  const rosterFetch = global.fetch;
  global.fetch = jest.fn(async (url, options) => {
    if (url !== "/api/trade-comparison") return rosterFetch(url, options);
    return {
      ok: true,
      json: async () => ({
        weeks: [1, 2, 3],
        slots: [{ id: 0, label: "QB" }],
        teams: [
          { ...teams[0], players: [{ ...rosters[1][0], available: true, eligibleSlots: [0], average: 20 }] },
          { ...teams[1], players: [{ ...rosters[2][0], available: true, eligibleSlots: [0], average: 25 }] },
        ],
      }),
    };
  });

  render(<App />);
  await selectTeam();
  await userEvent.click(screen.getByRole("button", { name: "Trade comparison" }));
  await userEvent.selectOptions(await screen.findByRole("combobox", { name: "Trade partner" }), "2");
  await userEvent.click(screen.getByRole("checkbox", { name: /josh allen/i }));
  expect(screen.queryByRole("table", { name: "Starting lineup" })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("checkbox", { name: /patrick mahomes/i }));
  expect(screen.getAllByRole("table", { name: "Starting lineup" })).toHaveLength(2);
  expect(screen.getByText(/20.00 → 25.00 \(\+5.00\)/)).toBeInTheDocument();
  expect(screen.getByText(/25.00 → 20.00 \(-5.00\)/)).toBeInTheDocument();
});

test("shows league standings, highlights my team, and sorts by points", async () => {
  const rosterFetch = global.fetch;
  global.fetch = jest.fn(async (url, options) => {
    if (url !== "/api/standings") return rosterFetch(url, options);
    return {
      ok: true,
      json: async () => ({
        season: 2025,
        teams: [
          { ...teams[0], seed: 2, wins: 1, losses: 2, ties: 0, pointsFor: 304.8 },
          { ...teams[1], seed: 1, wins: 2, losses: 1, ties: 0, pointsFor: 287.45 },
        ],
      }),
    };
  });

  render(<App />);
  await selectTeam();
  await userEvent.click(screen.getByRole("button", { name: "Standings" }));
  await screen.findByRole("table", { name: "2025 season" });
  expect(screen.getAllByRole("rowheader")[0]).toHaveTextContent("Team Two");
  expect(screen.getByRole("rowheader", { name: /team one.*my team/i })).toBeInTheDocument();

  await userEvent.selectOptions(screen.getByRole("combobox", { name: "Sort by" }), "pointsFor");
  expect(screen.getAllByRole("rowheader")[0]).toHaveTextContent("Team One");
  expect(screen.getByRole("cell", { name: "304.80" })).toBeInTheDocument();
});
