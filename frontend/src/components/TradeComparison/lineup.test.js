import { summarizeRoster } from "./lineup";

test("reassigns a flex-eligible starter so a constrained player can fill a slot", () => {
  const slots = [{ id: 2 }, { id: 23 }];
  const players = [
    { name: "Top player", position: "RB", eligibleSlots: [2, 23], average: 20, available: true },
    { name: "RB only", position: "RB", eligibleSlots: [2], average: 16, available: true },
    { name: "Flex only", position: "WR", eligibleSlots: [23], average: 10, available: true },
    { name: "Unavailable", position: "WR", eligibleSlots: [23], average: 40, available: false },
  ];

  const { lineup, points, depth } = summarizeRoster(players, slots);
  expect(lineup.map((player) => player.name)).toEqual(["RB only", "Top player"]);
  expect(points).toBe(36);
  expect(depth.get("WR")).toBe(2);
});
