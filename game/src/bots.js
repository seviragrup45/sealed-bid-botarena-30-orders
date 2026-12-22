// Bot interface: a bot is a plain object { id, name, tagline, bid(state) }.
// bid(state) receives the visible state and returns a whole-number bid, or
// null to pass. Visible state: { orderIndex, orderNumber, ordersLeft, size,
// ceiling, cost, capacity, score, leg, seat, random } where random is a
// deterministic value in [0, 1) derived from the duel seed, so seeded bots
// replay exactly. A bid only counts when cost < bid <= ceiling and the bot
// still has at least `size` capacity. To add a bot, write one object like the
// five below and add it to BOTS; every screen picks it up automatically.

export function botInterfaceExample(state) {
  if (state.capacity < state.size) return null;
  if (state.ceiling <= state.cost) return null;
  return state.cost + 2;
}

function clampBid(state, bid) {
  if (state.capacity < state.size) return null;
  if (state.ceiling <= state.cost) return null;
  return Math.max(state.cost + 1, Math.min(state.ceiling, Math.round(bid)));
}

export const sprintBot = {
  id: 'sprint',
  name: 'Sprint',
  tagline: 'Bids low to win volume, skips size 5',
  bid(state) {
    if (state.size >= 5) return null;
    return clampBid(state, state.cost + (state.size <= 2 ? 3 : 2));
  },
};

export const margeBot = {
  id: 'marge',
  name: 'Marge',
  tagline: 'Bids for margin, passes thin orders',
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 7) return null;
    return clampBid(state, state.cost + Math.max(5, Math.round(margin * 0.6)));
  },
};

export const taktikV1Bot = {
  id: 'taktik-v1',
  name: 'Taktik v1',
  tagline: 'Adapts to capacity and orders left',
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 3) return null;
    const capacityPerOrder = state.capacity / state.ordersLeft;
    if (capacityPerOrder < 0.8 && margin < 7) return null;
    if (state.ordersLeft <= 6 && state.capacity >= state.size * 2) {
      return clampBid(state, state.cost + 1);
    }
    return clampBid(state, state.cost + Math.max(3, Math.round(margin * 0.35)));
  },
};

export const taktikV2Bot = {
  id: 'taktik-v2',
  name: 'Taktik v2',
  tagline: 'Margin per capacity unit, reserves late capacity',
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 2) return null;
    const marginPerUnit = margin / state.size;
    const capacityPerOrder = state.capacity / state.ordersLeft;
    const reserveThreshold = capacityPerOrder < 0.7 ? 2.6 : capacityPerOrder < 1.1 ? 1.9 : 1.0;
    if (marginPerUnit < reserveThreshold && state.ordersLeft > 5) return null;
    if (state.ordersLeft <= 5 && state.capacity >= state.size) {
      return clampBid(state, state.cost + 1);
    }
    const share = marginPerUnit >= 3 ? 0.3 : 0.4;
    return clampBid(state, state.cost + Math.max(1, Math.round(margin * share)));
  },
};

export const zufallFixBot = {
  id: 'zufall-fix',
  name: 'Zufall-fix',
  tagline: 'Seeded pseudo-random, replays exactly',
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 1) return null;
    if (state.random < 0.1) return null;
    return clampBid(state, state.cost + 1 + Math.floor(state.random * margin * 0.7));
  },
};

export const BOTS = [sprintBot, margeBot, taktikV1Bot, taktikV2Bot, zufallFixBot];

export function botById(id) {
  return BOTS.find((bot) => bot.id === id) || BOTS[0];
}
