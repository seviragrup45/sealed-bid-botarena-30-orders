# BotArena — 30 Orders, Seats Swapped, Every Duel Replayable

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/seviragrup45/sealed-bid-botarena-30-orders/rank.svg)](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/seviragrup45/sealed-bid-botarena-30-orders/reward.svg)](https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Bounty: https://make.fun/c/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b

BotArena is a static browser app where autonomous bot strategies duel over
sealed-bid delivery orders. Watch a duel order by order, replay a loss from
its seed, run a round-robin leaderboard, and compare two versions of a bot on
identical opponents and seeds. No network, no build step, no sign-in.

## The discipline: sealed-bid delivery orders

- A duel has exactly 30 delivery orders. Each order needs 1 to 5 capacity
  units and pays at most 8 to 28 points (its price ceiling).
- Each bot starts each leg with 24 capacity units.
- On every order both bots see the order size, the price ceiling and their
  own remaining capacity. Each submits one hidden whole-number bid, or passes.
- A bid is valid only above the bot's cost (3 points per capacity unit), at
  or below the ceiling, with enough capacity left.
- The lowest valid bid wins. Equal bids go to the fixed seat priority:
  **Seat 1 wins ties** (shown on screen and in every duel log).
- The winner spends the capacity and earns its bid minus its cost. An order
  with no valid bid goes to nobody.
- The same 30 orders are played twice with the seats swapped. Higher total
  wins the duel; equal totals are a draw.

## How to open the app

Serve the `game/` folder with any static HTTP server and open it in desktop
Chrome (ES modules do not load from a double-clicked file):

```sh
node serve.ts            # serves game/ on http://localhost:8080
# or: python3 -m http.server -d game 8080
```

Screens: **Arena** (choose bot A, bot B and a seed; play, pause, step forward
and back through both legs), **Replay** (reopen any finished duel from its
seed, step every order, see why it was won or lost, with the seed and the
duel-log hash in large type), **Leaderboard** (round-robin of all built-in
bots, each pair in both seat orders, wins/draws/losses, league points
3 per win and 1 per draw, average score), **Compare** (version X vs version Y
against the same three opponents on the same seeds, with the difference and
the orders where the result changed), **Developer** (bot interface, JSON
export and import of a full duel log).

Determinism: the same seed and the same two bots always produce exactly the
same duel log. The seed and a short hash of the log are shown on the Arena
and Replay screens; importing a log recomputes its hash and refuses a
tampered file.

## Built-in bots

Five deterministic reference bots ship in `game/src/bots.js`:

- **Sprint** — bids low to win volume, skips size-5 orders.
- **Marge** — bids for margin, passes thin orders.
- **Taktik v1** — adapts to remaining capacity and orders left.
- **Taktik v2** — margin per capacity unit, reserves late capacity.
- **Zufall-fix** — seeded pseudo-random, replays exactly.

## Bot interface

A bot is a JavaScript object with a `bid(state)` function. It receives only
the visible state and returns a whole-number bid, or `null` to pass:

```js
const myBot = {
  id: "my-bot",
  name: "My Bot",
  tagline: "What it does",
  bid(state) {
    // state: { orderIndex, orderNumber, ordersLeft,
    //   size, ceiling, cost, capacity, score,
    //   leg, seat, random }  // random in [0, 1), seeded
    if (state.capacity < state.size) return null;
    if (state.ceiling <= state.cost) return null;
    return state.cost + 2; // valid: cost < bid <= ceiling
  },
};
```

## How to add a bot

Put the object in `game/src/bots.js` and add it to the `BOTS` array. Arena,
Replay, Leaderboard and Compare pick it up with no other change. Keep it
deterministic: use `state.random`, never `Math.random()`, or replays break.

## Layout

- `game/index.html` — the app page (root of `game/`).
- `game/style.css` — all styling, system fonts only.
- `game/src/engine.js` — duel rules, seeded orders, bid validation, seat
  priority, duel log and its hash.
- `game/src/bots.js` — the bot interface and the five reference bots.
- `game/src/league.js` — round-robin leaderboard, version comparison, and
  duel-log JSON export/import with hash verification.
- `game/src/main.js` — the five screens, all driven by the engine above.
- `main.ts` — Node 22 program that writes `game/`, `screenshots/` and
  `dossier.json` to `/output` using the vendored make.fun game library.
- `screenshots/` — real captures of the running app (live duel, replay,
  leaderboard, version comparison).
- `serve.ts` — tiny static server for local play.

Licensed under MIT; see the LICENSE file beside this one.
