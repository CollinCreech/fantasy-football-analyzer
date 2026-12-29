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

export function starterGain(before, after, slots) {
  if (!slots.length || before.filled !== slots.length || after.filled !== slots.length) return null;
  return Math.round((after.points - before.points) * 100) / 100;
}

function tradePackages(players, size, { requiredId, requiredPosition, protectedId } = {}) {
  const groups = size === 2
    ? players.flatMap((first, index) => players.slice(index + 1).map((second) => [first, second]))
    : players.map((player) => [player]);

  return groups
    .filter((group) => requiredId == null || group.some((player) => String(player.id) === String(requiredId)))
    .filter((group) => !requiredPosition || group.some((player) => player.position === requiredPosition))
    .filter((group) => protectedId == null || group.every((player) => String(player.id) !== String(protectedId)))
    .map((group) => ({
      group,
      remaining: players.filter((player) => !group.includes(player)),
    }));
}

function findMutualSwaps(team, partner, slots, outgoingSize, incomingSize, passesPositionCheck, options) {
  const teamBefore = summarizeRoster(team.players, slots);
  const partnerBefore = summarizeRoster(partner.players, slots);
  if (!slots.length || teamBefore.filled !== slots.length || partnerBefore.filled !== slots.length) {
    return { swaps: [], hasCompleteLineups: false };
  }

  const swaps = [];
  const partnerPackages = tradePackages(partner.players, incomingSize, {
    requiredId: options.receiveId,
    requiredPosition: options.receivePosition,
  });
  const teamPackages = tradePackages(team.players, outgoingSize, {
    requiredId: options.sendId,
    protectedId: options.keepId,
  });
  const minimumGain = options.minimumGain ?? 0.01;
  for (const { group: outgoing, remaining: teamRemaining } of teamPackages) {
    for (const { group: incoming, remaining: partnerRemaining } of partnerPackages) {
      if (!passesPositionCheck(outgoing, incoming)) continue;

      const teamAfter = summarizeRoster([...teamRemaining, ...incoming], slots);
      const teamGain = starterGain(teamBefore, teamAfter, slots);
      if (teamGain == null || teamGain < minimumGain) continue;

      const partnerAfter = summarizeRoster([...partnerRemaining, ...outgoing], slots);
      const partnerGain = starterGain(partnerBefore, partnerAfter, slots);
      if (partnerGain == null || partnerGain < minimumGain) continue;

      swaps.push({ outgoing, incoming, teamGain, partnerGain });
    }
  }

  return { swaps, hasCompleteLineups: true };
}

function oneQbTradeCheck(teams, slots, outgoingSize, incomingSize) {
  const canStartQb = new Set([0, 7]); // ESPN QB and superflex slots.
  if (outgoingSize !== 1 || incomingSize !== 1 ||
      slots.filter(({ id }) => canStartQb.has(id)).length !== 1) {
    return () => true;
  }

  const players = teams.flatMap((team) => team.players)
    .filter((player) => player.available && player.average != null);
  const rankedScores = (position) => players
    .filter((player) => player.position === position)
    .map((player) => player.average)
    .sort((left, right) => right - left);
  const qbScores = rankedScores("QB");
  const rbScores = rankedScores("RB");
  if (qbScores.length < teams.length || rbScores.length < teams.length) return () => true;

  const topHalfQbScore = qbScores[Math.ceil(teams.length / 2) - 1];
  const topRbScore = rbScores[teams.length - 1];
  return ([outgoing], [incoming]) => {
    const [qb, rb] = outgoing.position === "QB" ? [outgoing, incoming] : [incoming, outgoing];
    return qb.position !== "QB" || rb.position !== "RB" || !rb.available ||
      rb.average == null || rb.average < topRbScore ||
      (qb.available && qb.average != null && qb.average >= topHalfQbScore);
  };
}

export function findLeagueTrades(team, partners, slots, outgoingSize, incomingSize, options = {}) {
  const swaps = [];
  const passesPositionCheck = oneQbTradeCheck([team, ...partners], slots, outgoingSize, incomingSize);
  let eligiblePartners = 0;
  for (const partner of partners) {
    if (options.partnerId != null && String(partner.id) !== String(options.partnerId)) continue;
    const result = findMutualSwaps(team, partner, slots, outgoingSize, incomingSize, passesPositionCheck, options);
    if (!result.hasCompleteLineups) continue;
    eligiblePartners++;
    swaps.push(...result.swaps.map((swap) => ({ ...swap, partner })));
  }

  swaps.sort((left, right) => {
    const smallerGainDifference = options.rankBy === "both"
      ? Math.min(right.teamGain, right.partnerGain) - Math.min(left.teamGain, left.partnerGain)
      : 0;
    return smallerGainDifference || right.teamGain - left.teamGain || right.partnerGain - left.partnerGain;
  });

  const recommendations = [];
  const includedPartners = new Set();
  for (const swap of swaps) {
    if (options.onePerPartner && includedPartners.has(swap.partner.id)) continue;
    recommendations.push(swap);
    includedPartners.add(swap.partner.id);
    if (recommendations.length === 5) break;
  }
  return { swaps: recommendations, eligiblePartners };
}
