// BotArena duel engine: sealed-bid delivery orders, exactly as the brief states.
// 30 orders (size 1-5, ceiling 8-28), each bot starts each leg with 24 capacity,
// cost is 3 points per unit, a valid bid is an integer above cost and at or below
// the ceiling with enough capacity, the lowest valid bid wins, equal bids go to
// the fixed seat priority (Seat 1), the winner spends capacity and earns
// bid minus cost, and the same 30 orders are played twice with seats swapped.

export const ORDERS_PER_LEG = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = 'Seat 1 wins ties';

export function seedToUint32(seed) {
  const text = String(seed);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(state) {
  let a = state >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function ordersForSeed(seed) {
  const random = mulberry32(seedToUint32('botarena-orders:' + String(seed)));
  const orders = [];
  for (let i = 0; i < ORDERS_PER_LEG; i++) {
    const size = 1 + Math.floor(random() * 5);
    const ceiling = 8 + Math.floor(random() * 21);
    orders.push({ order: i + 1, size, ceiling, cost: COST_PER_UNIT * size });
  }
  return orders;
}

export function validateBid(bid, order, capacity) {
  if (bid === null || bid === undefined) return { valid: false, pass: true, reason: 'passed' };
  if (!Number.isInteger(bid)) return { valid: false, pass: false, reason: 'bid is not a whole number' };
  if (capacity < order.size) return { valid: false, pass: false, reason: 'not enough capacity (' + capacity + ' left, needs ' + order.size + ')' };
  if (bid <= order.cost) return { valid: false, pass: false, reason: 'bid ' + bid + ' is not above cost ' + order.cost };
  if (bid > order.ceiling) return { valid: false, pass: false, reason: 'bid ' + bid + ' is above ceiling ' + order.ceiling };
  return { valid: true, pass: false, reason: 'valid bid' };
}

export function resolveOrder(order, bidSeat1, bidSeat2, capacitySeat1, capacitySeat2) {
  const check1 = validateBid(bidSeat1, order, capacitySeat1);
  const check2 = validateBid(bidSeat2, order, capacitySeat2);
  let winnerSeat = 0;
  let why = '';
  if (check1.valid && check2.valid) {
    if (bidSeat1 < bidSeat2) { winnerSeat = 1; why = 'lowest valid bid wins: ' + bidSeat1 + ' beats ' + bidSeat2; }
    else if (bidSeat2 < bidSeat1) { winnerSeat = 2; why = 'lowest valid bid wins: ' + bidSeat2 + ' beats ' + bidSeat1; }
    else { winnerSeat = 1; why = 'equal bids ' + bidSeat1 + ' = ' + bidSeat2 + ', fixed seat priority: ' + SEAT_PRIORITY; }
  } else if (check1.valid) {
    winnerSeat = 1; why = 'only valid bid: Seat 2 ' + check2.reason;
  } else if (check2.valid) {
    winnerSeat = 2; why = 'only valid bid: Seat 1 ' + check1.reason;
  } else {
    why = 'no valid bid, order goes to nobody (Seat 1 ' + check1.reason + '; Seat 2 ' + check2.reason + ')';
  }
  const winningBid = winnerSeat === 1 ? bidSeat1 : winnerSeat === 2 ? bidSeat2 : null;
  return {
    winnerSeat,
    winningBid,
    earned: winnerSeat === 0 ? 0 : winningBid - order.cost,
    checkSeat1: check1,
    checkSeat2: check2,
    why,
  };
}

function visibleState(seed, leg, seat, order, capacity, score) {
  // The bot interface state: only what the brief lets a bot see, plus the order
  // position and a deterministic random value in [0, 1) for seeded bots.
  const random = mulberry32(seedToUint32('botarena-bot:' + seed + ':' + leg + ':' + order.order + ':' + seat))();
  return {
    orderIndex: order.order - 1,
    orderNumber: order.order,
    ordersLeft: ORDERS_PER_LEG - order.order + 1,
    size: order.size,
    ceiling: order.ceiling,
    cost: order.cost,
    capacity,
    score,
    leg,
    seat,
    random,
  };
}

export function playLeg(seed, leg, botSeat1, botSeat2, orders) {
  let capacity1 = START_CAPACITY;
  let capacity2 = START_CAPACITY;
  let score1 = 0;
  let score2 = 0;
  const entries = [];
  for (const order of orders) {
    const bidSeat1 = botSeat1.bid(visibleState(seed, leg, 1, order, capacity1, score1));
    const bidSeat2 = botSeat2.bid(visibleState(seed, leg, 2, order, capacity2, score2));
    const result = resolveOrder(order, bidSeat1, bidSeat2, capacity1, capacity2);
    if (result.winnerSeat === 1) { capacity1 -= order.size; score1 += result.earned; }
    if (result.winnerSeat === 2) { capacity2 -= order.size; score2 += result.earned; }
    entries.push({
      leg,
      order: order.order,
      size: order.size,
      ceiling: order.ceiling,
      cost: order.cost,
      seat1Bot: botSeat1.id,
      seat2Bot: botSeat2.id,
      bidSeat1: bidSeat1 === undefined ? null : bidSeat1,
      bidSeat2: bidSeat2 === undefined ? null : bidSeat2,
      validSeat1: result.checkSeat1.valid,
      validSeat2: result.checkSeat2.valid,
      reasonSeat1: result.checkSeat1.reason,
      reasonSeat2: result.checkSeat2.reason,
      winnerSeat: result.winnerSeat,
      winnerBot: result.winnerSeat === 1 ? botSeat1.id : result.winnerSeat === 2 ? botSeat2.id : null,
      earned: result.earned,
      why: result.why,
      capacitySeat1After: capacity1,
      capacitySeat2After: capacity2,
      scoreSeat1After: score1,
      scoreSeat2After: score2,
    });
  }
  return { leg, seat1Bot: botSeat1.id, seat2Bot: botSeat2.id, entries, scoreSeat1: score1, scoreSeat2: score2 };
}

export function duelLogHash(log) {
  const core = JSON.stringify({
    seed: log.seed, botA: log.botA, botB: log.botB, seatPriority: log.seatPriority,
    orders: log.orders, legs: log.legs, totals: log.totals, result: log.result,
  });
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < core.length; i++) {
    const ch = core.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')).slice(0, 8);
}

export function playDuel(seed, botA, botB) {
  const orders = ordersForSeed(seed);
  const leg1 = playLeg(seed, 1, botA, botB, orders);
  const leg2 = playLeg(seed, 2, botB, botA, orders);
  const totalA = leg1.scoreSeat1 + leg2.scoreSeat2;
  const totalB = leg1.scoreSeat2 + leg2.scoreSeat1;
  const log = {
    game: 'BotArena',
    version: 1,
    seed: String(seed),
    botA: botA.id,
    botB: botB.id,
    seatPriority: SEAT_PRIORITY,
    rules: '30 orders, size 1-5, ceiling 8-28, 24 capacity each leg, cost 3/unit, lowest valid bid wins, seats swap in leg 2',
    orders,
    legs: [leg1, leg2],
    totals: { [botA.id]: totalA, [botB.id]: totalB },
    result: totalA > totalB ? botA.id : totalB > totalA ? botB.id : 'draw',
  };
  log.hash = duelLogHash(log);
  return log;
}

export function flatEntries(log) {
  return log.legs.flatMap((leg) => leg.entries);
}

export function runningTotals(log, uptoStep) {
  // Totals for botA and botB after the first uptoStep entries (0..60).
  let a = 0;
  let b = 0;
  const entries = flatEntries(log);
  for (let i = 0; i < Math.min(uptoStep, entries.length); i++) {
    if (entries[i].winnerBot === log.botA) a += entries[i].earned;
    if (entries[i].winnerBot === log.botB) b += entries[i].earned;
  }
  return { a, b };
}
