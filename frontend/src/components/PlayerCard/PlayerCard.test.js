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
