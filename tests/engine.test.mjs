// Engine tests: the locked EV model, the bite table, gate transfer,
// fights, orders and the campaign clock. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newGame, tick, startCast, toggleGate, moveTo, dilemma, sensitivity,
  biteTable, biteOf, priceOf, buyOrEquip, nextDay, evPlan, dilemmaLabels,
} from '../game/src/engine.js';
import { SPECIES, SPOTS, ORDERS_BY_DAY, speciesByName } from '../game/src/data.js';

const near = (a, b, eps = 0.15) => assert.ok(Math.abs(a - b) <= eps, `${a} !~= ${b}`);

test('24 species, 6 per pool, orders for 7 days x3', () => {
  assert.equal(SPECIES.length, 24);
  for (const s of SPOTS) assert.equal(SPECIES.filter((x) => x.home === s.id).length, 6);
  assert.equal(ORDERS_BY_DAY.length, 7);
  for (const day of ORDERS_BY_DAY) assert.equal(day.length, 3);
});

test('locked cover EV: HOLD 441.3c P31.3% vs OPEN 446.5c P3.5%, diff 1.2%', () => {
  const d = dilemma(newGame(7));
  near(d.hold.ev, 441.3); near(d.open.ev, 446.5);
  near(d.hold.pOrder * 100, 31.3, 0.1); near(d.open.pOrder * 100, 3.5, 0.1);
  near(d.diffPct, 1.16, 0.05);
  assert.equal(d.hold.casts, 6); assert.equal(d.open.casts, 5);
  near(d.hold.expectedCasts, 10.7, 0.05); near(d.open.expectedCasts, 39.2, 0.05);
  // bite sequences: hold constant, open snapshots mid-transfer then settled
  assert.deepEqual(d.hold.sequence[0], { carp: 0.22, eel: 0.04 });
  near(d.open.sequence[0].carp, 0.14, 1e-9); near(d.open.sequence[0].eel, 0.11, 1e-9);
  near(d.open.sequence[1].carp, 0.06, 1e-9); near(d.open.sequence[1].eel, 0.18, 1e-9);
});

test('reversal state order 1/2: HOLD 608.7c beats OPEN 551.5c', () => {
  const s = newGame(7); s.orders[0].got = 1;
  const d = dilemma(s);
  near(d.hold.ev, 608.7); near(d.open.ev, 551.5);
  assert.ok(d.hold.ev > d.open.ev);
});

test('sensitivity: eel fight 65% diff 7.1%, carp fight 75% diff 9.5%', () => {
  const [a, b] = sensitivity(newGame(7));
  near(a.diffPct, 7.1, 0.1); near(b.diffPct, 9.5, 0.1);
});

test('chip labels: hold is staying, flip pays the gate — never swapped', () => {
  assert.deepEqual(dilemmaLabels(false),
    { hold: 'HOLD THE WATER', flip: 'OPEN GATE B', flipNote: 'basin drains' });
  assert.deepEqual(dilemmaLabels(true),
    { hold: 'KEEP GATE B OPEN', flip: 'CLOSE GATE B', flipNote: 'basin refills' });
  // With B open and settled, the no-cost plan keeps the deep-water table.
  const s = newGame(7);
  s.gates.B = true; s.depth.reed = 2.1; s.flow.reed = 1.0;
  const d = dilemma(s);
  assert.equal(d.hold.casts, 6);
  near(d.hold.sequence[0].eel, 0.18, 1e-9);
  assert.equal(d.open.casts, 5);
  near(d.open.sequence.at(-1).carp, 0.22, 1e-9);
});

test('prices: carp 180c, Glass Eel 600c at Dusk (375 x1.6), bonus separate', () => {
  assert.equal(priceOf(speciesByName('Basin Carp'), 'Dusk'), 180);
  assert.equal(priceOf(speciesByName('Glass Eel'), 'Dusk'), 600);
  assert.equal(priceOf(speciesByName('Glass Eel'), 'Midday'), 375);
});

test('bite table sums to 55% at Reed Dusk and moves with depth', () => {
  const gear = { rod: 'rod1', bait: 'bait1', line: 'line1' };
  const shut = biteTable('reed', 'Dusk', 0.8, 0.3, { A: false, B: false, C: false }, gear);
  near(shut.reduce((a, r) => a + r.bite, 0), 0.55, 1e-9);
  near(biteOf(shut, 'Basin Carp'), 0.22, 1e-9); near(biteOf(shut, 'Glass Eel'), 0.04, 1e-9);
  const open = biteTable('reed', 'Dusk', 2.1, 1.0, { A: false, B: true, C: false }, gear);
  near(biteOf(open, 'Basin Carp'), 0.06, 1e-9); near(biteOf(open, 'Glass Eel'), 0.18, 1e-9);
  const mid = biteTable('reed', 'Dusk', 1.45, 0.65, { A: false, B: true, C: false }, gear);
  near(biteOf(mid, 'Basin Carp'), 0.14, 1e-9); near(biteOf(mid, 'Glass Eel'), 0.11, 1e-9);
});

test('gate B transfer: depth 0.8 -> 1.45 at 10s -> 2.1 at 20s, basin drains', () => {
  const s = newGame(7);
  assert.equal(toggleGate(s, 'B'), true);
  for (let t = 0; t < 10; t += 0.1) tick(s, 0.1);
  near(s.depth.reed, 1.45, 0.02);
  for (let t = 0; t < 11; t += 0.1) tick(s, 0.1);
  near(s.depth.reed, 2.1, 0.02);
  near(s.depth.basin, 1.2, 0.05);
  assert.ok(s.flow.reed > 0.9);
});

test('cast snapshots depth; transfer during cast does not move it', () => {
  const s = newGame(7);
  toggleGate(s, 'B');
  for (let t = 0; t < 10; t += 0.1) tick(s, 0.1);
  assert.equal(startCast(s), true);
  near(s.cast.snapshotDepth, 1.45, 0.02);
  for (let t = 0; t < 5; t += 0.1) tick(s, 0.1);
  near(s.cast.snapshotDepth, 1.45, 0.02);
  assert.ok(s.depth.reed > 1.6);
});

test('a full day runs Dawn..Night into audit, then next day orders load', () => {
  const s = newGame(3);
  s.phaseIdx = 0; s.phaseLeft = 90;
  for (let t = 0; t < 365 && !s.overlay; t += 0.5) tick(s, 0.5);
  assert.equal(s.overlay, 'audit');
  assert.equal(s.dayLedger.length, 1);
  nextDay(s);
  assert.equal(s.day, 2);
  assert.equal(s.orders[0].species, 'Glass Eel');
});

test('fight: correct telegraph responses land the fish, wrong ones snap', () => {
  const play = (correct) => {
    const s = newGame(11);
    s.cast = {
      stage: 'fight', t: 5, cycle: 15, species: speciesByName('Basin Carp'),
      snapshotDepth: 0.8, snapshotFlow: 0.3, biteAt: 3, bobX: 0.5,
      fight: { behavior: 'thrasher', stamina: 100, tension: 18, escape: 0, window: 0, windowT: 0, reeling: false },
    };
    for (let t = 0; t < 40 && s.cast; t += 0.1) {
      const wantReel = s.cast.fight.window % 2 === 0; // thrasher: hold, then release
      tick(s, 0.1, correct ? wantReel : !wantReel);
    }
    return s;
  };
  const won = play(true);
  assert.equal(won.cast, null);
  assert.ok(won.log[0].price > 0, 'fish landed and sold');
  assert.equal(won.orders[0].got, 1);
  const lost = play(false);
  assert.equal(lost.cast, null);
  assert.ok(lost.log[0].lost, 'loss names its cause');
});

test('move costs time, shop buys and equips, evPlan DP sanity', () => {
  const s = newGame(5);
  assert.equal(moveTo(s, 'reservoir'), true);
  assert.equal(s.busy.total, 8);
  for (let t = 0; t < 9; t += 0.5) tick(s, 0.5);
  assert.equal(s.spot, 'reservoir');
  s.coins = 1000;
  assert.equal(buyOrEquip(s, 'rod2'), true);
  assert.equal(s.gear.rod, 'rod2');
  assert.equal(s.coins, 550);
  const p = evPlan([{ carp: 1, eel: 0 }], { carpPrice: 180, eelPrice: 600, fightCarp: 1, fightEel: 1, need: 1, bonus: 420 });
  near(p.ev, 600, 1e-9); near(p.pOrder, 1, 1e-9);
});

test('bite-table footer accounts for hidden rows (N>8) and stays plain (N<=8)', async () => {
  const { drawOverlay } = await import('../game/src/panels.js');
  const footerOf = (mutate) => {
    const s = newGame(7); s.overlay = 'table'; mutate(s);
    const texts = [];
    const ctx = { fillRect() {}, fill() {}, set fillStyle(v) {} };
    const H = { panel() {}, rr() {}, drawFish() {}, text: (c, str) => texts.push(str) };
    drawOverlay(ctx, s, [], H);
    return texts.find((t) => t.includes('Any fish:'));
  };
  // Screenshot-3 staging: 17 rows, top-8 50.86% + 9 more 3.10% = 53.95% total.
  const wide = footerOf((s) => {
    s.spot = 'mill'; s.phaseIdx = 1; s.depth.mill = 1.6; s.flow.mill = 1.5;
    s.gates = { A: true, B: true, C: false };
  });
  assert.match(wide, /top 8 of 17 shown = 50\.9% · \+9 more species 3\.1% · Any fish: 54% per cast/);
  // Closed gates at Reed: 6 rows, everything shown, no truncation note.
  const narrow = footerOf(() => {});
  assert.match(narrow, /^Any fish: 55% per cast/);
  assert.doesNotMatch(narrow, /more species|shown =/);
});
