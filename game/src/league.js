// Leaderboard, version comparison, and duel-log JSON export / import.
// Everything here runs the real engine from engine.js; no result is hard-coded.

import { playDuel, flatEntries, duelLogHash } from './engine.js';
import { BOTS, botById } from './bots.js';

export function roundRobinLeaderboard(baseSeed) {
  const table = new Map(BOTS.map((bot) => [bot.id, {
    id: bot.id, name: bot.name, played: 0, wins: 0, draws: 0, losses: 0,
    leaguePoints: 0, totalScore: 0, averageScore: 0,
  }]));
  const pairResults = [];
  let pairIndex = 0;
  for (let i = 0; i < BOTS.length; i++) {
    for (let j = i + 1; j < BOTS.length; j++) {
      pairIndex++;
      // Each pair plays both seat orders: A-vs-B and B-vs-A, on paired seeds.
      for (const [botA, botB, seedSuffix] of [
        [BOTS[i], BOTS[j], 'a'],
        [BOTS[j], BOTS[i], 'b'],
      ]) {
        const seed = String(baseSeed) + '-rr' + pairIndex + seedSuffix;
        const log = playDuel(seed, botA, botB);
        const rowA = table.get(botA.id);
        const rowB = table.get(botB.id);
        rowA.played++; rowB.played++;
        rowA.totalScore += log.totals[botA.id];
        rowB.totalScore += log.totals[botB.id];
        if (log.result === 'draw') {
          rowA.draws++; rowB.draws++;
          rowA.leaguePoints += 1; rowB.leaguePoints += 1;
        } else if (log.result === botA.id) {
          rowA.wins++; rowB.losses++; rowA.leaguePoints += 3;
        } else {
          rowB.wins++; rowA.losses++; rowB.leaguePoints += 3;
        }
        pairResults.push({
          seed, botA: botA.id, botB: botB.id,
          scoreA: log.totals[botA.id], scoreB: log.totals[botB.id],
          result: log.result, hash: log.hash,
        });
      }
    }
  }
  const rows = [...table.values()];
  for (const row of rows) row.averageScore = row.played ? row.totalScore / row.played : 0;
  rows.sort((x, y) => y.leaguePoints - x.leaguePoints || y.averageScore - x.averageScore || x.name.localeCompare(y.name));
  return { baseSeed: String(baseSeed), rows, pairResults };
}

export function compareVersions(botXId, botYId, opponentIds, seeds) {
  const botX = botById(botXId);
  const botY = botById(botYId);
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0;
  let totalY = 0;
  let winsX = 0;
  let winsY = 0;
  let drawsX = 0;
  let drawsY = 0;
  for (const opponentId of opponentIds) {
    const opponent = botById(opponentId);
    let scoreX = 0;
    let scoreY = 0;
    for (const seed of seeds) {
      const logX = playDuel(seed, botX, opponent);
      const logY = playDuel(seed, botY, opponent);
      scoreX += logX.totals[botX.id];
      scoreY += logY.totals[botY.id];
      if (logX.result === botX.id) winsX++; else if (logX.result === 'draw') drawsX++;
      if (logY.result === botY.id) winsY++; else if (logY.result === 'draw') drawsY++;
      const entriesX = flatEntries(logX);
      const entriesY = flatEntries(logY);
      for (let k = 0; k < entriesX.length; k++) {
        const ex = entriesX[k];
        const ey = entriesY[k];
        const xWon = ex.winnerBot === botX.id;
        const yWon = ey.winnerBot === botY.id;
        const xEarned = xWon ? ex.earned : 0;
        const yEarned = yWon ? ey.earned : 0;
        if (xWon !== yWon || xEarned !== yEarned) {
          changedOrders.push({
            opponent: opponent.id, seed: String(seed), leg: ex.leg, order: ex.order,
            size: ex.size, ceiling: ex.ceiling,
            bidX: ex.seat1Bot === botX.id ? ex.bidSeat1 : ex.bidSeat2,
            bidY: ey.seat1Bot === botY.id ? ey.bidSeat1 : ey.bidSeat2,
            xWon, yWon, xEarned, yEarned,
          });
        }
      }
    }
    totalX += scoreX;
    totalY += scoreY;
    perOpponent.push({ opponent: opponent.id, scoreX, scoreY, diff: scoreY - scoreX });
  }
  return {
    botX: botX.id, botY: botY.id, opponents: opponentIds, seeds: seeds.map(String),
    perOpponent, totalX, totalY, diff: totalY - totalX,
    winsX, winsY, drawsX, drawsY, changedOrders,
  };
}

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (!log || log.game !== 'BotArena' || !Array.isArray(log.legs) || log.legs.length !== 2) {
    throw new Error('Not a BotArena duel log: expected game, seed, botA, botB and two legs.');
  }
  for (const leg of log.legs) {
    if (!Array.isArray(leg.entries) || leg.entries.length !== 30) {
      throw new Error('Duel log leg ' + leg.leg + ' does not hold exactly 30 orders.');
    }
  }
  const recomputed = duelLogHash(log);
  if (log.hash !== recomputed) {
    throw new Error('Duel log hash mismatch: file says ' + log.hash + ', recomputed ' + recomputed + '.');
  }
  return log;
}
