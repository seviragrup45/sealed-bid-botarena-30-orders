// BotArena UI: five screens (Arena, Replay, Leaderboard, Compare, Developer),
// all driven by the real engine in engine.js, bots.js and league.js.
// Screenshot presets: ?shot=arena | replay | leaderboard | compare render a
// fixed real duel state so captures are reproducible from the seed.

import { playDuel, flatEntries, runningTotals, SEAT_PRIORITY } from './engine.js';
import { BOTS, botById } from './bots.js';
import { roundRobinLeaderboard, compareVersions, exportDuelLogJson, importDuelLogJson } from './league.js';

const SCREENS = [
  ['arena', 'Arena'],
  ['replay', 'Replay'],
  ['leaderboard', 'Leaderboard'],
  ['compare', 'Compare'],
  ['developer', 'Developer'],
];

const state = {
  screen: 'arena',
  botAId: 'sprint',
  botBId: 'taktik-v2',
  seed: '4242',
  log: null,
  step: 0,
  playing: false,
  timer: null,
  replayLog: null,
  replayStep: 1,
  leagueSeed: '4242',
  compareX: 'taktik-v1',
  compareY: 'taktik-v2',
  devStatus: '',
  devStatusOk: true,
};

const app = document.getElementById('app');
const tabs = document.getElementById('tabs');

function esc(text) {
  return String(text).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function botOptions(selectedId) {
  return BOTS.map((bot) => '<option value="' + bot.id + '"' + (bot.id === selectedId ? ' selected' : '') + '>' + esc(bot.name) + '</option>').join('');
}

function newDuel() {
  stopPlaying();
  state.log = playDuel(state.seed, botById(state.botAId), botById(state.botBId));
  state.step = 0;
}

function stopPlaying() {
  state.playing = false;
  if (state.timer) { clearInterval(state.timer); state.timer = null; }
}

function seedStrip(log, step, big) {
  const entry = step > 0 ? flatEntries(log)[step - 1] : null;
  const legText = entry ? 'LEG ' + entry.leg + '/2' + (entry.leg === 2 ? ' · SEATS SWAPPED' : '') : 'LEG 1/2';
  return '<div class="seed-strip' + (big ? ' big' : '') + '">'
    + '<span class="seed-hash">SEED <b>' + esc(log.seed) + '</b> · LOG <b>#' + esc(log.hash) + '</b></span>'
    + '<span class="seed-meta">' + legText + '</span>'
    + '<span class="seed-note">' + esc(botById(log.botA).name) + ' vs ' + esc(botById(log.botB).name)
    + ' · same seed + same bots = same log · ' + SEAT_PRIORITY + '</span></div>';
}

function capacityBar(capacity) {
  let cells = '';
  for (let i = 0; i < 24; i++) cells += '<span class="' + (i < capacity ? 'full' : '') + '"></span>';
  return '<div class="capacity-bar">' + cells + '</div>';
}

function botCard(log, entry, side) {
  const botId = side === 'a' ? log.botA : log.botB;
  const bot = botById(botId);
  const totals = runningTotals(log, state.step);
  const score = side === 'a' ? totals.a : totals.b;
  let seat = '—';
  let bidHtml = '<div class="bid-value pass">READY</div>';
  let note = '<div class="bid-note">Press Play or Step forward</div>';
  let capacity = 24;
  let earned = '';
  let winnerClass = '';
  if (entry) {
    const isSeat1 = entry.seat1Bot === botId;
    seat = isSeat1 ? 'SEAT 1 · tie priority' : 'SEAT 2';
    const bid = isSeat1 ? entry.bidSeat1 : entry.bidSeat2;
    const valid = isSeat1 ? entry.validSeat1 : entry.validSeat2;
    const reason = isSeat1 ? entry.reasonSeat1 : entry.reasonSeat2;
    capacity = isSeat1 ? entry.capacitySeat1After : entry.capacitySeat2After;
    if (bid === null) {
      bidHtml = '<div class="bid-value pass">PASS</div>';
      note = '<div class="bid-note bad">passed this order</div>';
    } else {
      bidHtml = '<div class="bid-value">' + bid + '</div>';
      note = '<div class="bid-note ' + (valid ? 'ok' : 'bad') + '">' + (valid ? 'valid bid · earns ' + (bid - entry.cost) + ' if it wins' : esc(reason)) + '</div>';
    }
    if (entry.winnerBot === botId) {
      winnerClass = ' winner';
      earned = '<span class="earned">+' + entry.earned + ' this order</span>';
    }
  }
  return '<section class="bot-card side-' + side + winnerClass + '">'
    + '<div class="bot-name">' + esc(bot.name) + '</div>'
    + '<div class="bot-tag">' + esc(bot.tagline) + '</div>'
    + '<span class="seat-badge">' + seat + '</span>'
    + '<div class="bid-label">HIDDEN BID REVEALED</div>' + bidHtml + note
    + '<div class="capacity-label"><span>CAPACITY LEFT</span><span>' + capacity + ' / 24</span></div>'
    + capacityBar(capacity)
    + '<div class="score-row"><span class="score-label">SCORE</span><span class="score-value">' + score + '</span>' + earned + '</div>'
    + '</section>';
}

function orderCard(log, entry) {
  if (!entry) {
    return '<section class="order-card"><div class="order-title">SEALED-BID DUEL</div>'
      + '<div class="order-number">30 orders × 2 legs</div>'
      + '<p class="why-line">Both bots bid in secret on every delivery order. Lowest valid bid wins, '
      + 'the winner spends capacity and earns bid − cost. Leg 2 replays the same 30 orders with seats swapped.</p></section>';
  }
  let blocks = '';
  for (let i = 0; i < 5; i++) blocks += '<span class="' + (i < entry.size ? '' : 'empty') + '"></span>';
  let banner;
  if (entry.winnerBot === null) banner = '<div class="winner-banner none">NO VALID BID — NOBODY WINS</div>';
  else {
    const side = entry.winnerBot === log.botA ? '' : ' side-b';
    banner = '<div class="winner-banner' + side + '">' + esc(botById(entry.winnerBot).name.toUpperCase())
      + ' WINS +' + entry.earned + '</div>';
  }
  const finalNote = state.step === 60
    ? '<div class="why-line"><strong>Final: ' + esc(botById(log.botA).name) + ' ' + log.totals[log.botA]
      + ' — ' + log.totals[log.botB] + ' ' + esc(botById(log.botB).name) + ' · '
      + (log.result === 'draw' ? 'DRAW' : esc(botById(log.result).name) + ' wins the duel') + '</strong></div>'
    : '';
  return '<section class="order-card">'
    + '<div class="order-title">DELIVERY ORDER · LEG ' + entry.leg + '</div>'
    + '<div class="order-number">Order ' + entry.order + ' / 30</div>'
    + '<div class="size-blocks">' + blocks + '</div>'
    + '<div class="order-facts">'
    + '<span><small>SIZE</small>' + entry.size + ' units</span>'
    + '<span><small>CEILING</small>' + entry.ceiling + ' pts</span>'
    + '<span><small>COST 3/UNIT</small>' + entry.cost + ' pts</span>'
    + '</div>' + banner
    + '<div class="why-line">Why: ' + esc(entry.why) + '.</div>' + finalNote
    + '</section>';
}

function progressTicks(log, step) {
  const entries = flatEntries(log);
  const group = (leg) => {
    let ticks = '';
    for (let i = 0; i < 30; i++) {
      const index = (leg - 1) * 30 + i;
      const entry = entries[index];
      let cls = '';
      if (index < step) cls = entry.winnerBot === log.botA ? 'win-a' : entry.winnerBot === log.botB ? 'win-b' : 'win-none';
      if (index === step - 1) cls += ' current';
      ticks += '<span class="' + cls + '" title="Leg ' + leg + ' order ' + entry.order + '"></span>';
    }
    return '<div class="progress-group"><div class="progress-label">LEG ' + leg + (leg === 2 ? ' · SEATS SWAPPED' : '')
      + ' — teal ' + esc(botById(log.botA).name) + ' · amber ' + esc(botById(log.botB).name) + '</div>'
      + '<div class="ticks">' + ticks + '</div></div>';
  };
  return '<div class="progress">' + group(1) + group(2) + '</div>';
}

function renderArena() {
  if (!state.log) newDuel();
  const log = state.log;
  const entry = state.step > 0 ? flatEntries(log)[state.step - 1] : null;
  app.innerHTML = seedStrip(log, state.step, false)
    + '<div class="controls">'
    + '<label>Bot A <select id="bot-a">' + botOptions(state.botAId) + '</select></label>'
    + '<label>Bot B <select id="bot-b">' + botOptions(state.botBId) + '</select></label>'
    + '<label>Seed <input type="text" id="seed" value="' + esc(state.seed) + '"></label>'
    + '<button class="action" id="new-duel">New duel</button>'
    + '<button class="action primary" id="play-pause">' + (state.playing ? 'Pause' : 'Play') + '</button>'
    + '<button class="action" id="step-back" ' + (state.step === 0 ? 'disabled' : '') + '>◀ Step back</button>'
    + '<button class="action" id="step-fwd" ' + (state.step === 60 ? 'disabled' : '') + '>Step forward ▶</button>'
    + '<span class="step-label">' + (entry ? 'Leg ' + entry.leg + ' · Order ' + entry.order + '/30' : 'Ready') + ' · step ' + state.step + '/60</span>'
    + '</div>'
    + '<div class="duel-grid">' + botCard(log, entry, 'a') + orderCard(log, entry) + botCard(log, entry, 'b') + '</div>'
    + progressTicks(log, state.step);
  document.getElementById('bot-a').addEventListener('change', (e) => { state.botAId = e.target.value; newDuel(); render(); });
  document.getElementById('bot-b').addEventListener('change', (e) => { state.botBId = e.target.value; newDuel(); render(); });
  document.getElementById('new-duel').addEventListener('click', () => {
    state.seed = document.getElementById('seed').value.trim() || '4242';
    newDuel(); render();
  });
  document.getElementById('play-pause').addEventListener('click', () => {
    if (state.playing) { stopPlaying(); render(); return; }
    if (state.step >= 60) state.step = 0;
    state.playing = true;
    state.timer = setInterval(() => {
      state.step++;
      if (state.step >= 60) stopPlaying();
      render();
    }, 850);
    render();
  });
  document.getElementById('step-back').addEventListener('click', () => { stopPlaying(); state.step = Math.max(0, state.step - 1); render(); });
  document.getElementById('step-fwd').addEventListener('click', () => { stopPlaying(); state.step = Math.min(60, state.step + 1); render(); });
}

function renderReplay() {
  if (!state.replayLog) {
    state.replayLog = playDuel(state.seed, botById(state.botAId), botById(state.botBId));
    state.replayStep = 37;
  }
  const log = state.replayLog;
  const entries = flatEntries(log);
  const entry = entries[state.replayStep - 1];
  const totals = runningTotals(log, state.replayStep);
  const seat1 = botById(entry.seat1Bot);
  const seat2 = botById(entry.seat2Bot);
  const bidText = (bid) => (bid === null ? 'PASS' : String(bid));
  const whyItems = [
    'Order ' + entry.order + ' needs ' + entry.size + ' capacity, ceiling ' + entry.ceiling + ', cost ' + entry.cost + ' (3/unit).',
    seat1.name + ' (Seat 1) bid ' + bidText(entry.bidSeat1) + ' — ' + entry.reasonSeat1 + '.',
    seat2.name + ' (Seat 2) bid ' + bidText(entry.bidSeat2) + ' — ' + entry.reasonSeat2 + '.',
    'Result: ' + entry.why + (entry.winnerBot ? ', earns +' + entry.earned + ' and spends ' + entry.size + ' capacity.' : '.'),
    'Capacity after: ' + seat1.name + ' ' + entry.capacitySeat1After + '/24 · ' + seat2.name + ' ' + entry.capacitySeat2After + '/24.',
    'Running total: ' + botById(log.botA).name + ' ' + totals.a + ' — ' + totals.b + ' ' + botById(log.botB).name
      + '. Final ' + log.totals[log.botA] + ' — ' + log.totals[log.botB]
      + ' (' + (log.result === 'draw' ? 'draw' : botById(log.result).name + ' wins') + ').',
  ];
  const rows = entries.map((e, i) => {
    const current = i === state.replayStep - 1;
    return '<tr class="' + (current ? 'current-row' : '') + '" data-step="' + (i + 1) + '">'
      + '<td>L' + e.leg + ' #' + e.order + '</td><td class="num">' + e.size + '</td><td class="num">' + e.ceiling + '</td>'
      + '<td class="num">' + bidText(e.bidSeat1) + '</td><td class="num">' + bidText(e.bidSeat2) + '</td>'
      + '<td>' + (e.winnerBot ? esc(botById(e.winnerBot).name) + ' +' + e.earned : 'nobody') + '</td></tr>';
  }).join('');
  app.innerHTML = seedStrip(log, state.replayStep, true)
    + '<div class="controls">'
    + '<label>Bot A <select id="replay-a">' + botOptions(log.botA) + '</select></label>'
    + '<label>Bot B <select id="replay-b">' + botOptions(log.botB) + '</select></label>'
    + '<label>Seed <input type="text" id="replay-seed" value="' + esc(log.seed) + '"></label>'
    + '<button class="action primary" id="open-replay">Open replay from seed</button>'
    + '<button class="action" id="replay-back">◀ Prev order</button>'
    + '<button class="action" id="replay-fwd">Next order ▶</button>'
    + '<span class="step-label">Leg ' + entry.leg + ' · Order ' + entry.order + '/30 · step ' + state.replayStep + '/60</span>'
    + '</div>'
    + '<div class="split">'
    + '<section class="panel"><h2>Why this order was ' + (entry.winnerBot ? 'won by ' + esc(botById(entry.winnerBot).name) : 'won by nobody') + '</h2>'
    + '<ul class="why-list">' + whyItems.map((item) => '<li>' + esc(item) + '</li>').join('') + '</ul>'
    + '<p>Reopen this exact duel any time from seed <strong class="mono">' + esc(log.seed) + '</strong>; '
    + 'the log hash <strong class="mono">#' + esc(log.hash) + '</strong> proves the replay is identical.</p></section>'
    + '<section class="panel"><h2>Full duel log — 30 orders × 2 legs</h2>'
    + '<div class="scroll-box" id="replay-scroll"><table><thead><tr><th>Order</th><th class="num">Size</th><th class="num">Ceiling</th>'
    + '<th class="num">Seat 1 bid</th><th class="num">Seat 2 bid</th><th>Winner</th></tr></thead><tbody>' + rows + '</tbody></table></div></section>'
    + '</div>';
  const openReplay = () => {
    state.replayLog = playDuel(
      document.getElementById('replay-seed').value.trim() || '4242',
      botById(document.getElementById('replay-a').value),
      botById(document.getElementById('replay-b').value),
    );
    state.replayStep = 1;
    render();
  };
  document.getElementById('open-replay').addEventListener('click', openReplay);
  document.getElementById('replay-back').addEventListener('click', () => { state.replayStep = Math.max(1, state.replayStep - 1); render(); });
  document.getElementById('replay-fwd').addEventListener('click', () => { state.replayStep = Math.min(60, state.replayStep + 1); render(); });
  app.querySelectorAll('tr[data-step]').forEach((row) => {
    row.addEventListener('click', () => { state.replayStep = Number(row.dataset.step); render(); });
  });
  const currentRow = app.querySelector('tr.current-row');
  const scrollBox = document.getElementById('replay-scroll');
  if (currentRow && scrollBox) scrollBox.scrollTop = Math.max(0, currentRow.offsetTop - 210);
}

function renderLeaderboard() {
  const league = roundRobinLeaderboard(state.leagueSeed);
  const rows = league.rows.map((row, i) => '<tr class="' + (i === 0 ? 'rank-1' : '') + '">'
    + '<td>' + (i + 1) + '</td><td class="bot-cell"><strong>' + esc(row.name) + '</strong></td>'
    + '<td class="num">' + row.played + '</td><td class="num">' + row.wins + '</td><td class="num">' + row.draws + '</td>'
    + '<td class="num">' + row.losses + '</td><td class="num"><strong>' + row.leaguePoints + '</strong></td>'
    + '<td class="num">' + row.averageScore.toFixed(1) + '</td><td class="num">' + row.totalScore + '</td></tr>').join('');
  const pairs = league.pairResults.map((pair) => '<tr><td class="mono">' + esc(pair.seed) + '</td>'
    + '<td>' + esc(botById(pair.botA).name) + ' vs ' + esc(botById(pair.botB).name) + '</td>'
    + '<td class="num">' + pair.scoreA + ' — ' + pair.scoreB + '</td>'
    + '<td>' + (pair.result === 'draw' ? 'draw' : esc(botById(pair.result).name)) + '</td>'
    + '<td class="mono">#' + esc(pair.hash) + '</td></tr>').join('');
  app.innerHTML = '<div class="controls">'
    + '<label>League seed <input type="text" id="league-seed" value="' + esc(state.leagueSeed) + '"></label>'
    + '<button class="action primary" id="run-league">Run round-robin</button>'
    + '<span class="step-label">5 bots · every pair, both seat orders · 20 duels · 3 pts win, 1 pt draw</span></div>'
    + '<div class="league-split">'
    + '<section class="panel"><h2>Leaderboard</h2><table><thead><tr><th>#</th><th>Bot</th><th class="num">Played</th>'
    + '<th class="num">W</th><th class="num">D</th><th class="num">L</th><th class="num">League pts</th>'
    + '<th class="num">Avg score</th><th class="num">Total</th></tr></thead><tbody>' + rows + '</tbody></table>'
    + '<p>Average score rewards margin; league points reward winning duels. Sprint wins orders cheaply '
    + 'and still loses duels — volume without margin is a trap.</p></section>'
    + '<section class="panel"><h2>Every duel, replayable by seed</h2>'
    + '<div class="scroll-box"><table><thead><tr><th>Seed</th><th>Pair (seat order)</th><th class="num">Score</th><th>Winner</th><th>Log</th></tr></thead>'
    + '<tbody>' + pairs + '</tbody></table></div></section>'
    + '</div>';
  document.getElementById('run-league').addEventListener('click', () => {
    state.leagueSeed = document.getElementById('league-seed').value.trim() || '4242';
    render();
  });
}

function renderCompare() {
  const opponents = BOTS.map((bot) => bot.id).filter((id) => id !== state.compareX && id !== state.compareY).slice(0, 3);
  const seeds = ['5', '15', '25'];
  const result = compareVersions(state.compareX, state.compareY, opponents, seeds);
  const botX = botById(result.botX);
  const botY = botById(result.botY);
  const maxTotal = Math.max(result.totalX, result.totalY, 1);
  const opponentRows = result.perOpponent.map((row) => {
    const max = Math.max(row.scoreX, row.scoreY, 1);
    return '<div class="bar-row"><span>vs ' + esc(botById(row.opponent).name) + '</span>'
      + '<span class="bar-track"><span class="bar-x" style="width:' + (row.scoreX / max * 50) + '%"></span>'
      + '<span class="bar-y" style="width:' + (row.scoreY / max * 50) + '%"></span></span>'
      + '<span class="num">' + row.scoreX + ' → ' + row.scoreY + ' (' + (row.diff >= 0 ? '+' : '') + row.diff + ')</span></div>';
  }).join('');
  const changed = [...result.changedOrders]
    .sort((a, b) => Math.abs(b.yEarned - b.xEarned) - Math.abs(a.yEarned - a.xEarned))
    .slice(0, 10);
  const bidText = (bid) => (bid === null ? 'PASS' : String(bid));
  const changedRows = changed.map((row) => '<tr><td>vs ' + esc(botById(row.opponent).name) + '</td>'
    + '<td class="mono">' + esc(row.seed) + '</td><td>L' + row.leg + ' #' + row.order + '</td>'
    + '<td class="num">' + row.size + ' / ' + row.ceiling + '</td>'
    + '<td class="num">' + bidText(row.bidX) + ' → ' + bidText(row.bidY) + '</td>'
    + '<td class="num">' + (row.xWon ? '+' + row.xEarned : 'lost') + ' → ' + (row.yWon ? '+' + row.yEarned : 'lost') + '</td></tr>').join('');
  app.innerHTML = '<div class="controls">'
    + '<label>Version X <select id="compare-x">' + botOptions(state.compareX) + '</select></label>'
    + '<label>Version Y <select id="compare-y">' + botOptions(state.compareY) + '</select></label>'
    + '<span class="step-label">Same 3 opponents · same seeds 5 / 15 / 25 · 9 duels each</span></div>'
    + '<div class="split">'
    + '<section class="panel"><h2>' + esc(botX.name) + ' → ' + esc(botY.name) + '</h2>'
    + '<div class="big-diff" style="color:' + (result.diff >= 0 ? '#5eead4' : '#fda4af') + '">'
    + (result.diff >= 0 ? '+' : '') + result.diff + ' pts</div>'
    + '<p>Total score ' + result.totalX + ' → ' + result.totalY + ' over 9 identical duels each. '
    + 'Duel wins ' + result.winsX + ' → ' + result.winsY + ', draws ' + result.drawsX + ' → ' + result.drawsY + '. '
    + result.changedOrders.length + ' of 540 orders changed result.</p>'
    + opponentRows
    + '<p>Teal = ' + esc(botX.name) + ', amber = ' + esc(botY.name) + '. Identical opponents and seeds, '
    + 'so every point of difference is the version change, not luck.</p></section>'
    + '<section class="panel"><h2>Orders where the result changed (biggest first)</h2>'
    + '<table><thead><tr><th>Opponent</th><th>Seed</th><th>Order</th><th class="num">Size/Ceil</th>'
    + '<th class="num">Bid X→Y</th><th class="num">Earned X→Y</th></tr></thead><tbody>' + changedRows + '</tbody></table>'
    + '<p>Showing 10 of ' + result.changedOrders.length + ' changed orders.</p></section>'
    + '</div>';
  document.getElementById('compare-x').addEventListener('change', (e) => { state.compareX = e.target.value; render(); });
  document.getElementById('compare-y').addEventListener('change', (e) => { state.compareY = e.target.value; render(); });
}

function renderDeveloper() {
  if (!state.log) newDuel();
  const log = state.log;
  app.innerHTML = '<div class="split-even">'
    + '<section class="panel"><h2>Bot interface</h2>'
    + '<p>A bot is a JavaScript object with a <code>bid(state)</code> function. It receives only the '
    + 'visible state and returns a whole-number bid, or <code>null</code> to pass.</p>'
    + '<pre class="code">const myBot = {\n'
    + '  id: "my-bot",\n'
    + '  name: "My Bot",\n'
    + '  tagline: "What it does",\n'
    + '  bid(state) {\n'
    + '    // state: { orderIndex, orderNumber, ordersLeft,\n'
    + '    //   size, ceiling, cost, capacity, score,\n'
    + '    //   leg, seat, random }  // random in [0,1), seeded\n'
    + '    if (state.capacity &lt; state.size) return null;\n'
    + '    if (state.ceiling &lt;= state.cost) return null;\n'
    + '    return state.cost + 2; // valid: cost &lt; bid &lt;= ceiling\n'
    + '  },\n'
    + '};</pre>'
    + '<p><strong>Add a bot:</strong> put the object in <code>game/src/bots.js</code> and add it to the '
    + '<code>BOTS</code> array. Arena, Replay, Leaderboard and Compare pick it up with no other change. '
    + 'Keep it deterministic: use <code>state.random</code>, never <code>Math.random()</code>, or replays break.</p></section>'
    + '<section class="panel"><h2>Duel log JSON export / import</h2>'
    + '<p>Current duel: seed <strong class="mono">' + esc(log.seed) + '</strong>, log '
    + '<strong class="mono">#' + esc(log.hash) + '</strong>, ' + esc(botById(log.botA).name) + ' '
    + log.totals[log.botA] + ' — ' + log.totals[log.botB] + ' ' + esc(botById(log.botB).name) + '.</p>'
    + '<textarea class="log-box" id="log-json" aria-label="Duel log JSON"></textarea>'
    + '<div class="controls" style="margin-top:10px">'
    + '<button class="action primary" id="export-log">Export duel log JSON</button>'
    + '<button class="action" id="download-log">Download .json</button>'
    + '<button class="action" id="import-log">Import + verify hash</button></div>'
    + '<div class="status-line ' + (state.devStatusOk ? 'ok' : 'bad') + '">' + esc(state.devStatus) + '</div>'
    + '<p>Import recomputes the log hash and refuses a tampered file, then opens the duel in Replay.</p></section>'
    + '</div>';
  const box = document.getElementById('log-json');
  document.getElementById('export-log').addEventListener('click', () => {
    box.value = exportDuelLogJson(state.log);
    state.devStatus = 'Exported full duel log: seed ' + state.log.seed + ', hash #' + state.log.hash + ', 60 orders.';
    state.devStatusOk = true;
    renderDeveloperStatusOnly();
  });
  document.getElementById('download-log').addEventListener('click', () => {
    const blob = new Blob([exportDuelLogJson(state.log)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'botarena-duel-seed-' + state.log.seed + '-' + state.log.hash + '.json';
    link.click();
    URL.revokeObjectURL(link.href);
  });
  document.getElementById('import-log').addEventListener('click', () => {
    try {
      const imported = importDuelLogJson(box.value);
      state.replayLog = imported;
      state.replayStep = 1;
      state.devStatus = 'Import verified: hash #' + imported.hash + ' matches. Opening in Replay.';
      state.devStatusOk = true;
      state.screen = 'replay';
      render();
    } catch (err) {
      state.devStatus = 'Import refused: ' + err.message;
      state.devStatusOk = false;
      renderDeveloperStatusOnly();
    }
  });
}

function renderDeveloperStatusOnly() {
  const line = app.querySelector('.status-line');
  if (line) {
    line.textContent = state.devStatus;
    line.className = 'status-line ' + (state.devStatusOk ? 'ok' : 'bad');
  }
}

function render() {
  tabs.innerHTML = SCREENS.map(([id, label]) =>
    '<button class="tab' + (state.screen === id ? ' active' : '') + '" data-screen="' + id + '">' + label + '</button>').join('');
  tabs.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => { stopPlaying(); state.screen = tab.dataset.screen; render(); });
  });
  if (state.screen === 'arena') renderArena();
  else if (state.screen === 'replay') renderReplay();
  else if (state.screen === 'leaderboard') renderLeaderboard();
  else if (state.screen === 'compare') renderCompare();
  else renderDeveloper();
}

function applyShotPreset() {
  const shot = new URLSearchParams(window.location.search).get('shot');
  if (!shot) return;
  state.botAId = 'sprint';
  state.botBId = 'taktik-v2';
  state.seed = '4242';
  newDuel();
  if (shot === 'arena') { state.screen = 'arena'; state.step = 37; }
  else if (shot === 'replay') {
    state.screen = 'replay';
    state.replayLog = state.log;
    state.replayStep = 37;
  } else if (shot === 'leaderboard') { state.screen = 'leaderboard'; state.leagueSeed = '4242'; }
  else if (shot === 'compare') { state.screen = 'compare'; state.compareX = 'taktik-v1'; state.compareY = 'taktik-v2'; }
}

applyShotPreset();
render();
