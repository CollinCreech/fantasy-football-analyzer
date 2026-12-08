import { fireEvent, render, screen } from "@testing-library/react";
import PlayerCard from "./PlayerCard";

test.each([
  [19.1, "19.10"],
  [0, "0.00"],
  [null, "Unavailable"],
])("displays weekly points for %s", (points, expected) => {
  render(
    <PlayerCard
      player={{
        id: 123,
        name: "Test Player",
        position: "RB",
        scoringPeriodId: 4,
        points,
      }}
    />,
  );

  expect(screen.getByText(`Week 4 points: ${expected}`)).toBeInTheDocument();
});

test("loads the public game log on demand and displays zero stats", async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({
      season: 2025,
      columns: [{ key: "rushing_tds", label: "Rush TD" }],
      games: [{
        gameId: "2025_16_BUF_CLE",
        week: 16,
        seasonType: "REG",
        opponent: "CLE",
        stats: { rushing_tds: 0 },
      }],
    }),
  }));

  try {
    render(<PlayerCard player={{ id: 3918298, name: "Josh Allen", position: "QB" }} />);
    expect(global.fetch).not.toHaveBeenCalled();

    const showLog = screen.getByRole("button", { name: /show game log for josh allen/i });
    fireEvent.click(showLog);
    expect(await screen.findByRole("table", { name: /last 1 game/i })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "0" })).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/players/3918298/game-log",
      expect.objectContaining({ signal: expect.anything() }),
    );

    fireEvent.click(screen.getByRole("button", { name: /hide game log/i }));
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  } finally {
    global.fetch = originalFetch;
  }
});

test("labels demo projections as samples and preserves zero points", () => {
  const player = {
    id: 123,
    name: "Test Player",
    position: "RB",
    scoringPeriodId: 4,
    points: 10,
    projections: { recentAverage: 0, weeksScored: 1, espn: 12 },
  };
  const { rerender } = render(<PlayerCard player={player} demoMode />);

  expect(screen.getByText("Sample projection")).toBeInTheDocument();
  expect(screen.getByText(/1 scored week/)).toBeInTheDocument();
  expect(screen.queryByText("ESPN projection")).not.toBeInTheDocument();

  rerender(<PlayerCard player={player} />);
  expect(screen.getByText("Recent-form projection")).toBeInTheDocument();
  expect(screen.getByText("ESPN projection")).toBeInTheDocument();
  expect(screen.getByText("12.00")).toBeInTheDocument();
});

test("shows zero and unavailable fantasy scores separately in scoring history", () => {
  const player = {
    id: 123,
    name: "Test Defense",
    position: "D/ST",
    scoringPeriodId: 4,
    points: 10,
    scoringHistory: [
      { week: 3, points: 0, rollingAverage: 3 },
      { week: 2, points: null, rollingAverage: 6 },
    ],
  };
  render(<PlayerCard player={player} demoMode />);

  const summary = screen.getByText("Scoring history");
  expect(summary.closest("details")).not.toHaveAttribute("open");
  fireEvent.click(summary);
  expect(summary.closest("details")).toHaveAttribute("open");
  expect(screen.getByRole("table", { name: "Sample fantasy points" })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "0.00" })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "Unavailable" })).toBeInTheDocument();
});
