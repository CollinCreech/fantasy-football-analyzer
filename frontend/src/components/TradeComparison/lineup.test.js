import { findLeagueTrades, summarizeRoster } from "./lineup";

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

test("screens lower-ranked quarterbacks for top backs in either trade direction in one-QB leagues", () => {
  const slots = [{ id: 0 }, { id: 2 }];
  const player = (id, position, average) => ({
    id, position, average, available: true, eligibleSlots: [position === "QB" ? 0 : 2],
  });
  const qbDepth = { id: 1, players: [
    player(11, "QB", 26), player(12, "QB", 24), player(13, "QB", 18), player(14, "RB", 8),
  ] };
  const rbDepth = { id: 2, players: [
    player(21, "QB", 10), player(22, "RB", 24), player(23, "RB", 16),
  ] };
  const otherTeams = [
    { id: 3, players: [player(31, "QB", 22), player(32, "RB", 21)] },
    { id: 4, players: [player(41, "QB", 16), player(42, "RB", 20)] },
  ];

  const dealsFromQbTeam = findLeagueTrades(qbDepth, [rbDepth, ...otherTeams], slots, 1, 1)
    .swaps.map(({ outgoing, incoming }) => [outgoing[0].id, incoming[0].id]);
  expect(dealsFromQbTeam).not.toContainEqual([13, 22]);
  expect(dealsFromQbTeam).toContainEqual([12, 22]);

  const dealsFromRbTeam = findLeagueTrades(rbDepth, [qbDepth, ...otherTeams], slots, 1, 1)
    .swaps.map(({ outgoing, incoming }) => [outgoing[0].id, incoming[0].id]);
  expect(dealsFromRbTeam).not.toContainEqual([22, 13]);
  expect(dealsFromRbTeam).toContainEqual([22, 12]);
});
