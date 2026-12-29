import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TradeComparison from "./TradeComparison";

function scorePlayer(id, name, position, slot, average) {
  return { id, name, position, eligibleSlots: [slot], average, available: true };
}

test("finds and ranks deals across teams before choosing a partner", async () => {
  const originalFetch = global.fetch;
  const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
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
        { id: 4, name: "Second Partner", players: [
          scorePlayer(41, "Second Partner Runner", "RB", 2, 10),
          scorePlayer(42, "Other Starting Receiver", "WR", 4, 19),
          scorePlayer(43, "Other Reserve Receiver", "WR", 4, 16),
        ] },
      ],
    }),
  });

  try {
    render(<TradeComparison teamId="1" />);
    const partner = await screen.findByRole("combobox", { name: "Trade partner" });
    expect(partner).toHaveValue("");
    await userEvent.click(screen.getByRole("button", { name: "Find trades" }));

    const previews = screen.getAllByRole("button", { name: /preview trade/i });
    expect(previews[0]).toHaveAccessibleName("Preview trade sending Reserve Runner for Starting Receiver with Trade Partner");
    expect(screen.getByRole("button", {
      name: "Preview trade sending Reserve Runner for Other Starting Receiver with Second Partner",
    })).toBeInTheDocument();
    expect(screen.getByText(/searched 2 of 3 other teams/i)).toBeInTheDocument();
    await userEvent.click(previews[0]);
    expect(partner).toHaveValue("2");

    expect(screen.getByRole("checkbox", { name: /reserve runner/i })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /starting receiver/i })).toBeChecked();
    expect(screen.getByText("28.00 → 41.00 (+13.00)")).toBeInTheDocument();
    expect(screen.getByText("30.00 → 32.00 (+2.00)")).toBeInTheDocument();
    const [myLineup, partnerLineup] = screen.getAllByRole("table", { name: "Starting lineup" });
    expect(within(myLineup).getByRole("cell", { name: "+13.00" })).toBeInTheDocument();
    expect(within(partnerLineup).getByRole("cell", { name: "-4.00" })).toBeInTheDocument();
    expect(within(partnerLineup).getByRole("cell", { name: /Starting Receiver 21.00 pts/ })).toBeInTheDocument();
    const changedSlots = screen.getByRole("checkbox", { name: "Show only changed slots" });
    await userEvent.click(changedSlots);
    expect(within(myLineup).queryByRole("rowheader", { name: "RB" })).not.toBeInTheDocument();
    expect(within(myLineup).getByRole("rowheader", { name: "WR" })).toBeInTheDocument();
    expect(within(partnerLineup).getByRole("rowheader", { name: "RB" })).toBeInTheDocument();
    await userEvent.click(changedSlots);
    expect(within(myLineup).getByRole("rowheader", { name: "RB" })).toBeInTheDocument();

    const ranking = screen.getByRole("combobox", { name: "Rank by" });
    await userEvent.selectOptions(ranking, "both");
    await userEvent.click(screen.getByRole("button", { name: "Find trades" }));
    expect(screen.getAllByRole("button", { name: /preview trade/i })[0]).toHaveAccessibleName(
      "Preview trade sending Starting Runner for Starting Receiver with Trade Partner",
    );
    await userEvent.selectOptions(ranking, "mine");

    const offersPerTeam = screen.getByRole("combobox", { name: "Offers per team" });
    await userEvent.selectOptions(offersPerTeam, "one");
    await userEvent.click(screen.getByRole("button", { name: "Find trades" }));
    const distinctOffers = screen.getAllByRole("button", { name: /preview trade/i });
    expect(distinctOffers).toHaveLength(2);
    expect(distinctOffers[0]).toHaveAccessibleName(
      "Preview trade sending Reserve Runner for Starting Receiver with Trade Partner",
    );
    expect(distinctOffers[1]).toHaveAccessibleName(
      "Preview trade sending Reserve Runner for Other Starting Receiver with Second Partner",
    );
    await userEvent.selectOptions(offersPerTeam, "multiple");

    const searchTeams = screen.getByRole("combobox", { name: "Search teams" });
    const receiveFilter = screen.getByRole("combobox", { name: "Receive player" });
    await userEvent.selectOptions(receiveFilter, "22");
    await userEvent.selectOptions(searchTeams, "4");
    expect(receiveFilter).toHaveValue("");
    await userEvent.click(screen.getByRole("button", { name: "Find trades" }));
    const scopedOffers = screen.getAllByRole("button", { name: /preview trade/i });
    scopedOffers.forEach((offer) => expect(offer).toHaveAccessibleName(/with Second Partner$/));
    expect(screen.getByText("Searched Second Partner using complete scored lineups.")).toBeInTheDocument();
    await userEvent.selectOptions(searchTeams, "");

    const keep = screen.getByRole("combobox", { name: "Keep player" });
    await userEvent.selectOptions(keep, "12");
    const sendFilter = screen.getByRole("combobox", { name: "Send player" });
    expect(within(sendFilter).getByRole("option", { name: /Reserve Runner/ })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Find trades" }));
    expect(screen.queryByRole("button", { name: /preview trade sending Reserve Runner/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", {
      name: "Preview trade sending Starting Runner for Starting Receiver with Trade Partner",
    })).toBeInTheDocument();
    await userEvent.selectOptions(keep, "");

    const format = screen.getByRole("combobox", { name: "Trade format" });
    await userEvent.selectOptions(format, "2:1");
    expect(screen.queryByRole("button", { name: /preview trade/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Find trades" }));
    await userEvent.click(screen.getByRole("button", {
      name: "Preview trade sending Reserve Runner + Low-scoring Receiver for Starting Receiver with Trade Partner",
    }));
    expect(screen.getByRole("checkbox", { name: /low-scoring receiver/i })).toBeChecked();
    expect(screen.getByText(/trade partner gains 1 roster player/i)).toBeInTheDocument();

    await userEvent.selectOptions(format, "1:2");
    await userEvent.click(screen.getByRole("button", { name: "Find trades" }));
    await userEvent.click(screen.getByRole("button", {
      name: "Preview trade sending Reserve Runner for Low-scoring Runner + Starting Receiver with Trade Partner",
    }));
    expect(screen.getByRole("checkbox", { name: /low-scoring runner/i })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /starting receiver/i })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /low-scoring receiver/i })).not.toBeChecked();
    expect(screen.getByText(/my team gains 1 roster player/i)).toBeInTheDocument();

    const offer = [
      "Would you be interested in this trade?",
      "",
      "My Team receives: Low-scoring Runner, Starting Receiver",
      "Trade Partner receives: Reserve Runner",
    ].join("\n");
    const copy = screen.getByRole("button", { name: "Copy trade offer" });
    await userEvent.click(copy);
    expect(writeText).toHaveBeenCalledWith(offer);
    expect(await screen.findByText("Trade offer copied.")).toBeInTheDocument();
    writeText.mockRejectedValueOnce(new Error("Clipboard unavailable"));
    await userEvent.click(copy);
    expect(await screen.findByRole("textbox", { name: "Trade offer text" })).toHaveValue(offer);

    await userEvent.selectOptions(partner, "3");
    expect(screen.queryByRole("textbox", { name: "Trade offer text" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", {
      name: "Preview trade sending Reserve Runner for Low-scoring Runner + Starting Receiver with Trade Partner",
    })).toBeInTheDocument();

    await userEvent.selectOptions(format, "2:1");
    const send = screen.getByRole("combobox", { name: "Send player" });
    const receive = screen.getByRole("combobox", { name: "Receive player" });
    await userEvent.selectOptions(send, "12");
    await userEvent.selectOptions(receive, "43");
    await userEvent.click(screen.getByRole("button", { name: "Find trades" }));
    const matches = screen.getAllByRole("button", { name: /preview trade/i });
    expect(matches).toHaveLength(1);
    expect(matches[0]).toHaveAccessibleName(
      "Preview trade sending Reserve Runner + Low-scoring Receiver for Other Reserve Receiver with Second Partner",
    );

    await userEvent.selectOptions(receive, "31");
    expect(screen.queryByRole("button", { name: /preview trade/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Find trades" }));
    expect(screen.getByText(/no recommendations match this search/i)).toBeInTheDocument();

    await userEvent.selectOptions(format, "1:2");
    await userEvent.selectOptions(receive, "22");
    const position = screen.getByRole("combobox", { name: "Include position in return" });
    await userEvent.selectOptions(position, "RB");
    await userEvent.click(screen.getByRole("button", { name: "Find trades" }));
    expect(screen.getByRole("button", {
      name: "Preview trade sending Reserve Runner for Low-scoring Runner + Starting Receiver with Trade Partner",
    })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /for Starting Receiver \+ Reserve Receiver/i })).not.toBeInTheDocument();

    await userEvent.selectOptions(format, "1:1");
    await userEvent.selectOptions(receive, "");
    await userEvent.selectOptions(position, "WR");
    const minimum = screen.getByRole("combobox", { name: "Minimum gain per team" });
    await userEvent.selectOptions(minimum, "5");
    await userEvent.click(screen.getByRole("button", { name: "Find trades" }));
    expect(screen.queryByRole("button", {
      name: "Preview trade sending Reserve Runner for Starting Receiver with Trade Partner",
    })).not.toBeInTheDocument();
    expect(screen.getByRole("button", {
      name: "Preview trade sending Reserve Runner for Other Reserve Receiver with Second Partner",
    })).toBeInTheDocument();
  } finally {
    global.fetch = originalFetch;
    if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
    else delete navigator.clipboard;
  }
});
