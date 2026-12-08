export function summarizeRoster(players, slots) {
  const lineup = Array(slots.length).fill(null);

  function place(player, visited) {
    for (const [index, slot] of slots.entries()) {
      if (visited.has(index) || !player.eligibleSlots.includes(slot.id)) continue;
      visited.add(index);
      if (!lineup[index] || place(lineup[index], visited)) {
        lineup[index] = player;
        return true;
      }
    }
    return false;
  }

  // Fill as many slots as possible, preferring higher scores. Reassigning a
  // player can free a compatible slot without dropping an earlier selection.
  players
    .filter((player) => player.available && player.average != null)
    .sort((left, right) => right.average - left.average)
    .forEach((player) => place(player, new Set()));

  const starters = lineup.filter(Boolean);
  const depth = new Map();
  for (const player of players) {
    depth.set(player.position, (depth.get(player.position) ?? 0) + 1);
  }

  return {
    lineup,
    filled: starters.length,
    points: starters.length ? starters.reduce((sum, player) => sum + player.average, 0) : null,
    depth,
  };
}
