import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TradeComparison from "./TradeComparison";

function scorePlayer(id, name, position, slot, average) {
  return { id, name, position, eligibleSlots: [slot], average, available: true };
}

test("finds a mutual upgrade and loads it into the lineup comparison", async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      weeks: [1, 2, 3],
      slots: [{ id: 2, label: "RB" }, { id: 4, label: "WR" }],
      teams: [
        { id: 1, name: "My Team", players: [
          scorePlayer(11, "Starting Runner", "RB", 2, 20),
          scorePlayer(12, "Reserve Runner", "RB", 2, 15),
          scorePlayer(13, "Low-scoring Receiver", "WR", 4, 8),
        ] },
        { id: 2, name: "Trade Partner", players: [
          scorePlayer(21, "Low-scoring Runner", "RB", 2, 9),
          scorePlayer(22, "Starting Receiver", "WR", 4, 21),
          scorePlayer(23, "Reserve Receiver", "WR", 4, 17),
        ] },
        { id: 3, name: "Incomplete Team", players: [
          scorePlayer(31, "Lone Runner", "RB", 2, 7),
        ] },
      ],
    }),
  });

  try {
    render(<TradeComparison teamId="1" />);
    const partner = await screen.findByRole("combobox", { name: "Trade partner" });
    await userEvent.selectOptions(partner, "2");
    await userEvent.click(screen.getByRole("button", { name: "Find trades" }));

    const previews = screen.getAllByRole("button", { name: /preview trade/i });
    expect(previews[0]).toHaveAccessibleName("Preview trade sending Reserve Runner for Starting Receiver");
    await userEvent.click(previews[0]);

    expect(screen.getByRole("checkbox", { name: /reserve runner/i })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /starting receiver/i })).toBeChecked();
    expect(screen.getByText("28.00 → 41.00 (+13.00)")).toBeInTheDocument();
    expect(screen.getByText("30.00 → 32.00 (+2.00)")).toBeInTheDocument();

    const format = screen.getByRole("combobox", { name: "Trade format" });
    await userEvent.selectOptions(format, "2:1");
    expect(screen.queryByRole("button", { name: /preview trade/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Find trades" }));
    await userEvent.click(screen.getByRole("button", {
      name: "Preview trade sending Reserve Runner + Low-scoring Receiver for Starting Receiver",
    }));
    expect(screen.getByRole("checkbox", { name: /low-scoring receiver/i })).toBeChecked();
    expect(screen.getByText(/trade partner gains 1 roster player/i)).toBeInTheDocument();

    await userEvent.selectOptions(format, "1:2");
    await userEvent.click(screen.getByRole("button", { name: "Find trades" }));
    await userEvent.click(screen.getByRole("button", {
      name: "Preview trade sending Reserve Runner for Low-scoring Runner + Starting Receiver",
    }));
    expect(screen.getByRole("checkbox", { name: /low-scoring runner/i })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /starting receiver/i })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /low-scoring receiver/i })).not.toBeChecked();
    expect(screen.getByText(/my team gains 1 roster player/i)).toBeInTheDocument();

    await userEvent.selectOptions(partner, "3");
    expect(screen.queryByRole("button", { name: /preview trade/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Find trades" }));
    expect(screen.getByText(/both teams need a complete starting lineup/i)).toBeInTheDocument();
  } finally {
    global.fetch = originalFetch;
  }
});
