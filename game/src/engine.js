// engine.js — SLUICEKEEPER rules: live depth/flow from the gates, the
// spot x condition bite table, the expected-value dilemma model, casting,
// telegraphed fights, orders, the shop and the 7-day campaign. Pure state
// transitions with an injected RNG so tests and screenshot scenes are
// deterministic; render.js only reads state.
import {
  PHASE_SECONDS, CAST_CYCLE_SECONDS, GATE_SECONDS, TRANSFER_SECONDS,
  PHASES, DAYS, QUOTA_COINS, SPOTS, GATES, SPECIES, REED_DUSK_MODEL,
  ORDERS_BY_DAY, GEAR, spotById, gateById, speciesByName, gearById,
} from './data.js';

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;

// Deterministic RNG (mulberry32) so a seed always plays the same day.
export function makeRng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function priceOf(species, phase) {
  return Math.round(species.price * (species.phase === phase ? 1.6 : 1.0));
}

// Depth/flow targets for a gate configuration: base plus every open
// gate's delta. Live depth chases the target over TRANSFER_SECONDS.
export function targetsFor(gates) {
  const depth = {}, flow = {};
  for (const s of SPOTS) { depth[s.id] = s.baseDepth; flow[s.id] = s.baseFlow; }
  for (const g of GATES) {
    if (!gates[g.id]) continue;
    for (const [k, v] of Object.entries(g.depthDelta)) depth[k] += v;
    for (const [k, v] of Object.entries(g.flowDelta)) flow[k] += v;
  }
  for (const s of SPOTS) { depth[s.id] = clamp(depth[s.id], 0.3, 4.2); flow[s.id] = clamp(flow[s.id], 0, 2.6); }
  return { depth, flow };
}

// ---- The bite table: spot x (depth, flow, phase, bait) -------------------
// Returns [{species, bite}] with bite = probability per cast, plus the
// no-bite remainder. At the Reed Flats at Dusk the Basin Carp / Glass Eel
// rows are the locked model exactly (linear in depth between the closed
// and open ends); the other residents share what is left of the 55% total.
// Everywhere else each species' weight is its affinity for the live
// depth/flow/phase, migrants included when a neighbouring gate is open.
export function biteTable(spotId, phase, depth, flow, gates, gear) {
  const bait = gearById(gear?.bait ?? 'bait1');
  const rod = gearById(gear?.rod ?? 'rod1');
  const line = gearById(gear?.line ?? 'line1');
  const biteMul = rod.biteMul * line.biteMul;
  const rows = [];
  const neighbours = new Set([spotId]);
  for (const g of GATES) {
    if (gates?.[g.id] && g.between.includes(spotId)) g.between.forEach((id) => neighbours.add(id));
  }
  const weight = (sp) => {
    const home = sp.home === spotId ? 1 : 0.35; // migrants through an open gate
    const dFit = Math.exp(-Math.pow(depth + bait.depthBias - sp.depth, 2) / 1.1);
    const fFit = Math.exp(-Math.pow(flow - sp.flow, 2) / 0.9);
    const pFit = sp.phase === phase ? 1.7 : 0.75;
    return home * dFit * fFit * pFit;
  };
  const pool = SPECIES.filter((sp) => neighbours.has(sp.home));
  if (spotId === 'reed' && phase === 'Dusk') {
    const m = REED_DUSK_MODEL;
    const t = clamp((depth - m.depthClosed) / (m.depthOpen - m.depthClosed), 0, 1);
    const carp = lerp(m.carpBiteClosed, m.carpBiteOpen, t) * biteMul;
    const eel = lerp(m.eelBiteClosed, m.eelBiteOpen, t) * biteMul;
    const rest = pool.filter((sp) => sp.name !== 'Basin Carp' && sp.name !== 'Glass Eel');
    const wSum = rest.reduce((a, sp) => a + weight(sp), 0) || 1;
    const restTotal = Math.max(0, m.totalBite * biteMul - carp - eel);
    rows.push({ species: speciesByName('Basin Carp'), bite: carp });
    rows.push({ species: speciesByName('Glass Eel'), bite: eel });
    for (const sp of rest) rows.push({ species: sp, bite: (restTotal * weight(sp)) / wSum });
  } else {
    const totalBite = clamp(0.42 + flow * 0.08 + (phase === 'Dawn' || phase === 'Dusk' ? 0.1 : 0), 0.35, 0.68) * biteMul;
    const wSum = pool.reduce((a, sp) => a + weight(sp), 0) || 1;
    for (const sp of pool) rows.push({ species: sp, bite: (totalBite * weight(sp)) / wSum });
  }
  return rows.filter((r) => r.bite > 0.0005).sort((a, b) => b.bite - a.bite);
}

export function biteOf(rows, name) {
  return rows.find((r) => r.species.name === name)?.bite ?? 0;
}

// ---- The EV dilemma model -------------------------------------------------
// One plan = a sequence of casts, each with mutually exclusive carp/eel
// bite chances. DP over carp caught (capped at the order need) gives
// P(order complete); eel and sale expectations are linear. The bonus is
// paid once, only if the order completes inside the window.
export function evPlan(casts, opts) {
  const { carpPrice, eelPrice, fightCarp, fightEel, need, bonus } = opts;
  let dist = [1]; // dist[k] = P(k carp caught so far), k capped at need
  let eCarp = 0, eEel = 0;
  for (const c of casts) {
    const pCarp = c.carp * fightCarp;
    const pEel = c.eel * fightEel;
    eCarp += pCarp; eEel += pEel;
    const next = new Array(Math.min(need, dist.length) + 1).fill(0);
    for (let k = 0; k < dist.length; k++) {
      next[k] += dist[k] * (1 - pCarp);
      next[Math.min(need, k + 1)] += dist[k] * pCarp;
    }
    dist = next;
  }
  const pOrder = need <= 0 ? 0 : (dist[need] ?? 0);
  const evSales = eCarp * carpPrice + eEel * eelPrice;
  const evBonus = pOrder * bonus;
  return {
    casts: casts.length, eCarp, eEel, pOrder,
    evSales, evBonus, ev: evSales + evBonus,
    expectedCasts: need > 0 ? need / Math.max(1e-9, (casts.at(-1)?.carp ?? 0) * fightCarp) : 0,
  };
}

// The two cover chips, computed from live state: HOLD the water (cast the
// phase out at the current depth) vs OPEN/CLOSE Gate B (10 s at the gate,
// first cast snapshots the mid-transfer depth, the rest the settled one).
export function dilemma(state) {
  const phase = PHASES[state.phaseIdx];
  const carp = speciesByName('Basin Carp');
  const eel = speciesByName('Glass Eel');
  const order = state.orders.find((o) => o.species === 'Basin Carp' && !o.done);
  const need = order ? order.need - order.got : 0;
  const opts = {
    carpPrice: priceOf(carp, phase), eelPrice: priceOf(eel, phase),
    fightCarp: carp.fight, fightEel: eel.fight,
    need, bonus: order ? order.bonus : 0,
  };
  const pairAt = (depth, gates) => {
    const rows = biteTable('reed', phase, depth, state.flow.reed, gates, state.gear);
    return { carp: biteOf(rows, 'Basin Carp'), eel: biteOf(rows, 'Glass Eel') };
  };
  const holdCasts = Math.floor(state.phaseLeft / CAST_CYCLE_SECONDS);
  const hold = evPlan(Array.from({ length: holdCasts }, () => pairAt(state.depth.reed, state.gates)), opts);
  hold.sequence = Array.from({ length: holdCasts }, () => pairAt(state.depth.reed, state.gates));

  const flipped = { ...state.gates, B: !state.gates.B };
  const target = targetsFor(flipped).depth.reed;
  const mid = lerp(state.depth.reed, target, GATE_SECONDS / TRANSFER_SECONDS);
  const openCasts = Math.floor((state.phaseLeft - GATE_SECONDS) / CAST_CYCLE_SECONDS);
  const seq = [];
  for (let i = 0; i < openCasts; i++) seq.push(pairAt(i === 0 ? mid : target, flipped));
  const open = evPlan(seq, opts);
  open.sequence = seq;
  open.midDepth = mid; open.targetDepth = target;
  const hi = Math.max(hold.ev, open.ev);
  return { hold, open, opts, need, diffPct: hi > 0 ? (Math.abs(open.ev - hold.ev) / hi) * 100 : 0, gateOpen: state.gates.B };
}

// Chip labels: `hold` is staying exactly as the water is (no gate cost),
// `open` in dilemma() is flipping Gate B (10 s at the gate). When B is
// already open, staying means KEEP GATE B OPEN and flipping means CLOSE.
export function dilemmaLabels(gateOpen) {
  return gateOpen
    ? { hold: 'KEEP GATE B OPEN', flip: 'CLOSE GATE B', flipNote: 'basin refills' }
    : { hold: 'HOLD THE WATER', flip: 'OPEN GATE B', flipNote: 'basin drains' };
}

// Sensitivity rows for the arithmetic panel: same plans, weaker fights.
export function sensitivity(state) {
  const d = dilemma(state);
  const rows = [];
  for (const [label, patch] of [
    ['eel fight 65% (was 75%)', { fightEel: 0.65 }],
    ['carp fight 75% (was 85%)', { fightCarp: 0.75 }],
  ]) {
    const o = { ...d.opts, ...patch };
    const hold = evPlan(d.hold.sequence, o);
    const open = evPlan(d.open.sequence, o);
    const hi = Math.max(hold.ev, open.ev);
    rows.push({ label, holdEv: hold.ev, openEv: open.ev, diffPct: hi ? (Math.abs(open.ev - hold.ev) / hi) * 100 : 0 });
  }
  return rows;
}

// ---- Game state ------------------------------------------------------------
export function newGame(seed = 7) {
  const gates = { A: false, B: false, C: false };
  const t = targetsFor(gates);
  return {
    seed, rng: makeRng(seed), time: 0,
    day: 1, phaseIdx: 2, phaseLeft: PHASE_SECONDS, // start at Dusk: the dilemma state
    spot: 'reed', gates, depth: { ...t.depth }, flow: { ...t.flow },
    coins: 240, earnedToday: 0, earnedTotal: 0,
    orders: ORDERS_BY_DAY[0].map((o) => ({ ...o, got: 0, done: false })),
    log: [], caughtBySpecies: {}, dayLedger: [],
    gear: { rod: 'rod1', bait: 'bait1', line: 'line1' },
    owned: ['rod1', 'bait1', 'line1'],
    cast: null, // {stage, t, species, snapshotDepth, ...}
    busy: null, // {kind:'gate'|'move', t, total, gate?, to?}
    message: 'Dusk on the Reed Flats. Hold the water, or open Gate B?',
    overlay: null, // 'ev' | 'atlas' | 'shop' | 'help' | 'audit' | 'end'
    lastCatch: null, migrations: [], ripples: [],
  };
}

export function phaseName(state) { return PHASES[state.phaseIdx]; }
export function castsLeft(state) { return Math.floor(state.phaseLeft / CAST_CYCLE_SECONDS); }

function say(state, msg) { state.message = msg; }

export function moveTo(state, spotId) {
  if (state.cast || state.busy || spotId === state.spot) return false;
  const from = SPOTS.findIndex((s) => s.id === state.spot);
  const to = SPOTS.findIndex((s) => s.id === spotId);
  const secs = 4 + Math.abs(to - from) * 2; // 4–8 s walk, shown before leaving
  state.busy = { kind: 'move', t: 0, total: secs, to: spotId };
  say(state, `Walking to ${spotById(spotId).name} (${secs}s)…`);
  return true;
}

export function toggleGate(state, gateId) {
  if (state.busy) return false;
  const gate = gateById(gateId);
  state.gates[gateId] = !state.gates[gateId];
  state.busy = { kind: 'gate', t: 0, total: GATE_SECONDS, gate: gateId };
  const opening = state.gates[gateId];
  say(state, `${opening ? 'Opening' : 'Closing'} ${gate.name} (${GATE_SECONDS}s) — water is already moving. Cast through it if you dare.`);
  // Fish visibly migrate with the new current.
  for (const id of gate.between) {
    const pool = SPECIES.filter((s) => s.home === id);
    const sp = pool[Math.floor(state.rng() * pool.length)];
    state.migrations.push({ species: sp, from: id, to: gate.between.find((x) => x !== id), t: 0 });
  }
  return true;
}

export function startCast(state) {
  if (state.cast || (state.busy && state.busy.kind === 'move')) return false;
  const phase = phaseName(state);
  const depth = state.depth[state.spot]; // snapshot: later transfer does not move this cast
  const rows = biteTable(state.spot, phase, depth, state.flow[state.spot], state.gates, state.gear);
  const roll = state.rng();
  let acc = 0, hooked = null;
  for (const r of rows) { acc += r.bite; if (roll < acc) { hooked = r.species; break; } }
  state.cast = {
    stage: 'casting', t: 0, cycle: CAST_CYCLE_SECONDS,
    species: hooked, snapshotDepth: depth, snapshotFlow: state.flow[state.spot],
    biteAt: hooked ? 2.5 + state.rng() * 4.5 : null,
    bobX: 0.25 + state.rng() * 0.55,
    fight: null,
  };
  say(state, `Cast into ${spotById(state.spot).name} — depth snapshot ${depth.toFixed(1)} m, ${phase}.`);
  return true;
}

// Fight telegraphs by behaviour. Each fight cycles windows; the banner
// names the one correct response. Wrong response builds tension toward a
// snapped line; correct reeling drains stamina; slack at the wrong time
// lets a diver reach the reeds.
const FIGHT_WINDOWS = {
  runner: [ { cue: 'REST — REEL!', want: 'reel', secs: 1.6 }, { cue: 'SURGE — RELEASE!', want: 'release', secs: 1.4 } ],
  diver: [ { cue: 'DIVE — SLACK LINE!', want: 'release', secs: 1.6 }, { cue: 'SURFACING — REEL!', want: 'reel', secs: 1.6 } ],
  thrasher: [ { cue: 'THRASH — HOLD STEADY!', want: 'reel', secs: 1.5 }, { cue: 'LUNGE — RELEASE!', want: 'release', secs: 1.2 } ],
};
export function fightCue(fight) { return FIGHT_WINDOWS[fight.behavior][fight.window % 2]; }

function beginFight(state) {
  const sp = state.cast.species;
  state.cast.stage = 'fight';
  state.cast.fight = {
    behavior: sp.behavior, stamina: 100, tension: 18, escape: 0,
    window: 0, windowT: 0, reeling: false,
  };
  say(state, `${sp.name} on the line! ${sp.behavior === 'diver' ? 'It dives for the reeds — slack when it dives.' : sp.behavior === 'runner' ? 'It runs — release on the surge.' : 'It thrashes — hold, then release the lunge.'}`);
}

function landFish(state) {
  const sp = state.cast.species;
  const phase = phaseName(state);
  const price = priceOf(sp, phase);
  state.coins += price; state.earnedToday += price; state.earnedTotal += price;
  state.caughtBySpecies[sp.name] = (state.caughtBySpecies[sp.name] ?? 0) + 1;
  const entry = { species: sp.name, price, phase, day: state.day, spot: state.spot };
  state.log.unshift(entry);
  state.lastCatch = { ...entry, t: 0 };
  let bonusNote = '';
  for (const o of state.orders) {
    if (!o.done && o.species === sp.name) {
      o.got += 1;
      if (o.got >= o.need) {
        o.done = true;
        state.coins += o.bonus; state.earnedToday += o.bonus; state.earnedTotal += o.bonus;
        bonusNote = ` Order complete: +${o.bonus}c bonus!`;
      }
    }
  }
  say(state, `Landed ${sp.name} — sold ${price}c${sp.phase === phase ? ` (${phase} price ×1.6)` : ''}.${bonusNote}`);
  state.cast = null;
}

function loseFish(state, why) {
  const sp = state.cast.species;
  say(state, `${sp.name} lost — ${why}.`);
  state.log.unshift({ species: sp.name, price: 0, phase: phaseName(state), day: state.day, spot: state.spot, lost: why });
  state.cast = null;
}

function endPhase(state) {
  state.phaseIdx += 1;
  state.phaseLeft = PHASE_SECONDS;
  if (state.phaseIdx >= PHASES.length) {
    // Day audit: ledger row, then next day or campaign end.
    const done = state.orders.filter((o) => o.done).length;
    state.dayLedger.push({ day: state.day, earned: state.earnedToday, ordersDone: done, caught: state.log.filter((l) => l.day === state.day && l.price > 0).length });
    state.overlay = state.day >= DAYS ? 'end' : 'audit';
    state.cast = null; state.busy = null;
    return;
  }
  say(state, `${phaseName(state)} falls over the terraces. Prices and bite tables shift with the light.`);
}

export function nextDay(state) {
  state.day += 1;
  state.phaseIdx = 0; state.phaseLeft = PHASE_SECONDS;
  state.earnedToday = 0;
  state.orders = ORDERS_BY_DAY[state.day - 1].map((o) => ({ ...o, got: 0, done: false }));
  state.overlay = null;
  say(state, `Day ${state.day}. Three new orders on the board.`);
}

// Advance the simulation dt seconds. reeling = player holds reel input.
export function tick(state, dt, reeling = false) {
  if (state.overlay === 'audit' || state.overlay === 'end') return;
  state.time += dt;
  state.phaseLeft -= dt;
  if (state.phaseLeft <= 0) { endPhase(state); if (state.overlay) return; }

  // Water chases its gate-configuration target.
  const target = targetsFor(state.gates);
  const step = dt / TRANSFER_SECONDS;
  for (const s of SPOTS) {
    const d0 = s.baseDepth;
    state.depth[s.id] += clamp(target.depth[s.id] - state.depth[s.id], -step * 1.3, step * 1.3);
    state.flow[s.id] += clamp(target.flow[s.id] - state.flow[s.id], -step * 0.8, step * 0.8);
    void d0;
  }
  // Reed depth must move exactly linearly 0.8 -> 2.1 over TRANSFER_SECONDS
  // so a cast starting as Gate B finishes opening snapshots 1.45 m.
  // (1.3 m / 20 s = 0.065 m/s; the clamp above already gives that rate.)

  if (state.busy) {
    state.busy.t += dt;
    if (state.busy.t >= state.busy.total) {
      if (state.busy.kind === 'move') {
        state.spot = state.busy.to;
        say(state, `${spotById(state.spot).name}: ${state.depth[state.spot].toFixed(1)} m deep, flow ${state.flow[state.spot].toFixed(1)} m/s.`);
      } else {
        say(state, `${gateById(state.busy.gate).name} ${state.gates[state.busy.gate] ? 'open' : 'closed'}. Depths still settling.`);
      }
      state.busy = null;
    }
  }
  state.migrations = state.migrations.filter((m) => (m.t += dt) < 6);
  if (state.lastCatch) state.lastCatch.t += dt;

  const cast = state.cast;
  if (!cast) return;
  cast.t += dt;
  if (cast.stage === 'casting' && cast.t >= 1.2) {
    cast.stage = 'waiting';
    say(state, 'Bobber down. Watch the ripples — shadow, ring, line angle tell the fish.');
  } else if (cast.stage === 'waiting') {
    if (cast.species && cast.t >= cast.biteAt) beginFight(state);
    else if (!cast.species && cast.t >= 9) {
      say(state, `No bite. The table said ${(100 - biteTable(state.spot, phaseName(state), cast.snapshotDepth, cast.snapshotFlow, state.gates, state.gear).reduce((a, r) => a + r.bite, 0) * 100).toFixed(0)}% empty water here — move, or move the water.`);
      state.cast = null;
    }
  } else if (cast.stage === 'fight') {
    const f = cast.fight;
    f.reeling = reeling;
    f.windowT += dt;
    const cue = fightCue(f);
    if (f.windowT >= cue.secs) { f.window += 1; f.windowT = 0; }
    const tol = gearById(state.gear.line).tensionTol;
    const correct = (cue.want === 'reel') === reeling;
    if (correct && reeling) { f.stamina -= dt * 16; f.tension = Math.max(8, f.tension - dt * 10); f.escape = Math.max(0, f.escape - dt * 8); }
    else if (correct && !reeling) { f.tension = Math.max(5, f.tension - dt * 22); f.stamina -= dt * 2; }
    else if (!correct && reeling) { f.tension += (dt * 34) / tol; }
    else { f.escape += dt * 13; f.tension = Math.max(5, f.tension - dt * 14); }
    if (f.tension >= 100) loseFish(state, `line snapped — tension red through the ${cue.cue.split(' —')[0].toLowerCase()}`);
    else if (f.escape >= 100) loseFish(state, cast.species.behavior === 'diver' ? 'it reached the reeds while the line was slack' : 'it shook the hook on slack line');
    else if (f.stamina <= 0) landFish(state);
    else if (cast.t > CAST_CYCLE_SECONDS + 14) loseFish(state, 'the long fight wore the hook loose');
  }
}

export function buyOrEquip(state, gearId) {
  const g = gearById(gearId);
  if (!g) return false;
  if (!state.owned.includes(gearId)) {
    if (state.coins < g.price) { say(state, `Not enough coins for ${g.name} (${g.price}c).`); return false; }
    state.coins -= g.price;
    state.owned.push(gearId);
    say(state, `Bought ${g.name} for ${g.price}c and equipped it.`);
  } else {
    say(state, `Equipped ${g.name}.`);
  }
  state.gear[g.kind] = gearId;
  return true;
}

export function campaignResult(state) {
  return {
    earned: state.earnedTotal, quota: QUOTA_COINS,
    won: state.earnedTotal >= QUOTA_COINS,
    speciesCaught: Object.keys(state.caughtBySpecies).length,
    ordersDone: state.dayLedger.reduce((a, d) => a + d.ordersDone, 0),
  };
}
export { GEAR, SPOTS, GATES, SPECIES, PHASES };
