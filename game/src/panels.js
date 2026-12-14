// panels.js — full-frame overlays: the EV arithmetic behind the chips,
// the 24-species atlas, the gear shop, help, the day audit and the
// campaign end. Every number shown is recomputed from engine state.
import { SPOTS, SPECIES, GEAR, DAYS, QUOTA_COINS, speciesByName, gearById } from './data.js';
import { phaseName, dilemma, dilemmaLabels, sensitivity, biteTable, priceOf, campaignResult, clamp } from './engine.js';

const INK = '#f3ead2', DIM = '#b9c4b4', AMBER = '#f2b544', TEAL = '#39c2a5', RED = '#e4572e';
const pct = (v, d = 0) => `${(v * 100).toFixed(d)}%`;
const coins = (v) => `${v.toFixed(1)}c`;

function overlayFrame(ctx, H, title, sub) {
  const { panel, text } = H;
  ctx.fillStyle = 'rgba(8,20,22,0.88)'; ctx.fillRect(0, 56, 1280, 494);
  panel(ctx, 36, 70, 1208, 466, 'rgba(14,34,36,0.98)');
  text(ctx, title, 64, 104, 30, AMBER, 'left', '800', 'Georgia, serif');
  if (sub) text(ctx, sub, 64, 132, 16, DIM, 'left', '600');
  text(ctx, '✕ close [Esc]', 1216, 104, 15, DIM, 'right', '700');
}

function evPanel(ctx, state, regions, H) {
  const { panel, text, drawFish } = H;
  const phase = phaseName(state);
  overlayFrame(ctx, H, 'THE GATE-B DILEMMA — FULL ARITHMETIC',
    `Reed Flats · ${phase} · ${Math.ceil(state.phaseLeft)}s of phase left · 1s = 1 game min · cast cycle 15s · bite % per cast, depth snapshotted at cast start`);
  const d = dilemma(state);
  const col = (x, title, plan, accent, note) => {
    panel(ctx, x, 152, 372, 300, 'rgba(18,44,46,0.98)');
    text(ctx, title, x + 18, 178, 20, accent, 'left', '800');
    text(ctx, `${coins(plan.ev)} EV`, x + 354, 182, 30, '#fff', 'right', '800');
    const seq = plan.sequence;
    const seqTxt = !seq.length ? '—'
      : seq.every((c) => c.carp === seq[0].carp && c.eel === seq[0].eel)
        ? `eel ${pct(seq[0].eel)} / carp ${pct(seq[0].carp)} every cast`
        : `cast 1: eel ${pct(seq[0].eel)} / carp ${pct(seq[0].carp)} mid-transfer`;
    text(ctx, `bite per cast: ${seqTxt}`, x + 18, 212, 14.5, INK, 'left', '600');
    if (seq.length > 1 && seq[1].carp !== seq[0].carp) {
      text(ctx, `casts 2–${seq.length}: eel ${pct(seq[1].eel)} / carp ${pct(seq[1].carp)} settled`, x + 18, 232, 14.5, INK, 'left', '600');
    }
    const lines = [
      `casts in window: ${plan.casts}`,
      `E[Glass Eel] = ${plan.eEel.toFixed(3)} × ${d.opts.eelPrice}c = ${coins(plan.eEel * d.opts.eelPrice)}`,
      `E[Basin Carp] = ${plan.eCarp.toFixed(3)} × ${d.opts.carpPrice}c = ${coins(plan.eCarp * d.opts.carpPrice)}`,
      `sale EV = ${coins(plan.evSales)}`,
      `P(order) = ${pct(plan.pOrder, 1)} × bonus ${d.opts.bonus}c = ${coins(plan.evBonus)}`,
      `expected casts to finish order ≈ ${plan.expectedCasts.toFixed(1)}`,
      note,
    ];
    lines.forEach((l, i) => text(ctx, l, x + 18, 258 + i * 26, 15.5, i === lines.length - 1 ? DIM : INK, 'left', '600'));
  };
  const labels = dilemmaLabels(state.gates.B);
  col(64, labels.hold, d.hold, TEAL,
    state.gates.B ? 'Deep reeds: eels stay, carp stay rare.' : 'Shallow reeds: carp stay, eels stay rare.');
  col(452, `${labels.flip} (10s)`, d.open, AMBER,
    state.gates.B ? 'Mid-transfer snapshot first; basin refills.' : 'Mid-transfer snapshot first; basin drains.');
  // verdict + sensitivity + reversal
  panel(ctx, 840, 152, 376, 300, 'rgba(18,44,46,0.98)');
  text(ctx, 'HOW CLOSE IS IT?', 858, 178, 20, AMBER, 'left', '800');
  text(ctx, `difference ${d.diffPct.toFixed(1)}% of the better EV`, 858, 212, 17, '#fff', 'left', '800');
  text(ctx, 'Inside 10% the choice is a real dilemma:', 858, 242, 15, INK);
  text(ctx, state.gates.B ? 'keep open for eels, close for the order.' : 'open for eel money, hold for the order.', 858, 266, 15, INK);
  text(ctx, 'Assumptions on the chips: fight success', 858, 300, 15, DIM);
  text(ctx, 'carp 85% · eel 75% (average keeper).', 858, 324, 15, DIM);
  text(ctx, 'Sensitivity — weaker fights:', 858, 358, 15.5, TEAL, 'left', '800');
  sensitivity(state).forEach((r, i) => {
    text(ctx, `${r.label}: hold ${coins(r.holdEv)} vs open ${coins(r.openEv)} (${r.diffPct.toFixed(1)}%)`,
      858, 386 + i * 26, 14.5, INK, 'left', '600');
  });
  text(ctx, d.need >= 2 ? 'Catch one carp first (order 1/2) and' : 'With the order nearly done, protecting',
    858, 440, 14.5, AMBER, 'left', '700');
  text(ctx, d.need >= 2
    ? (state.gates.B ? 'CLOSE wins outright — the choice flips.' : 'HOLD wins outright — the choice flips.')
    : 'it beats chasing eels.',
    858, 462, 14.5, AMBER, 'left', '700');
  // orders strip under the arithmetic
  text(ctx, `ORDERS TODAY:`, 64, 482, 16, AMBER, 'left', '800');
  state.orders.forEach((o, i) => {
    const x = 210 + i * 340;
    drawFish(ctx, x + 26, 482, 52, speciesByName(o.species), 1, o.done ? 0.45 : 1);
    text(ctx, `${o.need}× ${o.species} ${o.got}/${o.need} · +${o.bonus}c${o.done ? ' ✓' : ''}`, x + 62, 482, 16, o.done ? TEAL : INK, 'left', '700');
  });
  text(ctx, 'Model = gameplay: these bite %, prices and fight rates are the constants the cast rolls against.', 64, 516, 14.5, DIM, 'left', '600');
  regions.push({ id: 'close', x: 36, y: 70, w: 1208, h: 466 });
}

function atlasPanel(ctx, state, regions, H) {
  const { panel, text, drawFish } = H;
  const phase = phaseName(state);
  overlayFrame(ctx, H, 'ATLAS — 24 SPECIES, 4 POOLS',
    `Silhouette, home pool, behaviour, ${phase} price. A species bites best at its depth/flow/phase; open gates let neighbours migrate in.`);
  SPOTS.forEach((spot, si) => {
    const x = 64 + si * 296;
    text(ctx, spot.name.toUpperCase(), x, 162, 17, AMBER, 'left', '800');
    text(ctx, `${state.depth[spot.id].toFixed(1)} m · flow ${state.flow[spot.id].toFixed(1)} m/s`, x, 184, 13.5, DIM);
    SPECIES.filter((s) => s.home === spot.id).forEach((sp, i) => {
      const y = 222 + i * 52;
      const got = state.caughtBySpecies[sp.name] ?? 0;
      panel(ctx, x - 6, y - 23, 282, 46, got ? 'rgba(20,60,52,0.95)' : 'rgba(18,40,42,0.9)');
      drawFish(ctx, x + 44, y, 78, sp, 1, got ? 1 : 0.55);
      text(ctx, sp.name, x + 96, y - 9, 15.5, got ? INK : DIM, 'left', '800');
      text(ctx, `${sp.behavior} · ${sp.phase} · ${priceOf(sp, phase)}c${got ? ` · caught ×${got}` : ''}`, x + 96, y + 11, 13, DIM);
    });
  });
  regions.push({ id: 'close', x: 36, y: 70, w: 1208, h: 466 });
}

function shopPanel(ctx, state, regions, H) {
  const { panel, text } = H;
  const phase = phaseName(state);
  overlayFrame(ctx, H, 'KEEPER’S SHOP — GEAR & TODAY’S PRICES',
    `Coins ${state.coins}c · gear changes the real bite/fight numbers and the EV chips recompute · prices shown are ${phase} prices`);
  const kinds = [['rod', 'RODS — cast reach'], ['bait', 'BAITS — depth target'], ['line', 'LINES — tension vs sensitivity']];
  kinds.forEach(([kind, label], ki) => {
    const x = 64 + ki * 396;
    text(ctx, label, x, 168, 16.5, AMBER, 'left', '800');
    GEAR.filter((g) => g.kind === kind).forEach((g, i) => {
      const y = 196 + i * 84;
      const owned = state.owned.includes(g.id);
      const equipped = state.gear[kind] === g.id;
      panel(ctx, x - 6, y, 372, 74, equipped ? 'rgba(20,70,58,0.97)' : 'rgba(18,40,42,0.95)');
      if (equipped) { ctx.strokeStyle = TEAL; ctx.lineWidth = 2.5; H.rr(ctx, x - 6, y, 372, 74, 10); ctx.stroke(); }
      text(ctx, g.name, x + 10, y + 20, 17, INK, 'left', '800');
      text(ctx, g.note, x + 10, y + 46, 14, DIM);
      text(ctx, equipped ? 'EQUIPPED' : owned ? 'equip' : `${g.price}c — buy`, x + 352, y + 34, 16,
        equipped ? TEAL : state.coins >= g.price || owned ? AMBER : RED, 'right', '800');
      regions.push({ id: `gear:${g.id}`, x: x - 6, y, w: 372, h: 74 });
    });
  });
  // today's price board
  text(ctx, `PRICE BOARD (${phase}) — preferred-phase fish sell ×1.6:`, 64, 462, 16, AMBER, 'left', '800');
  const top = [...SPECIES].sort((a, b) => priceOf(b, phase) - priceOf(a, phase)).slice(0, 6);
  top.forEach((sp, i) => {
    text(ctx, `${sp.name} ${priceOf(sp, phase)}c`, 64 + i * 196, 492, 15, sp.phase === phase ? TEAL : INK, 'left', '700');
  });
  regions.push({ id: 'close-bg', x: 36, y: 70, w: 1208, h: 70 });
}

function helpPanel(ctx, state, regions, H) {
  const { text } = H;
  overlayFrame(ctx, H, 'HOW TO KEEP THE SLUICES', 'Seven days, four pools, three gates. Earn the keeper’s quota before the market basin closes.');
  const lines = [
    ['CAST [Space / click]', '15s cycle: cast, bite window, fight. Bite % is per cast and snapshotted from the depth when the cast starts.'],
    ['FIGHT', 'Read the telegraph: REEL, RELEASE, SLACK, HOLD. Hold Space/mouse to reel. Wrong moves snap the line or shake the hook — the log names the cause.'],
    ['GATES [click wheel / G]', 'Opening a gate takes 10s and moves water for 20s: one pool floods, its neighbour drains, fish migrate with the flow. You may cast mid-transfer.'],
    ['MOVE [click pool / 1–4]', 'Walking between pools costs 4–8s of phase. Spot × depth × flow × phase sets every bite table.'],
    ['PHASES', 'Dawn → Midday → Dusk → Night, 90s each (1s = 1 game minute). Preferred-phase fish sell ×1.6.'],
    ['ORDERS & SHOP', 'Three priced orders a day pay a bonus on top of sale prices. Spend coins on rods, baits and lines.'],
    ['THE DILEMMA', 'The two chips price HOLD vs OPEN GATE B from the live model — order odds, eel money, fight rates. Press E for the full arithmetic.'],
    ['QUOTA', `Earn ${QUOTA_COINS}c across ${DAYS} days. The day audit shows what each day was worth.`],
  ];
  lines.forEach(([k, v], i) => {
    text(ctx, k, 64, 176 + i * 42, 16.5, TEAL, 'left', '800');
    text(ctx, v, 330, 176 + i * 42, 15.5, INK, 'left', '600');
  });
  regions.push({ id: 'close', x: 36, y: 70, w: 1208, h: 466 });
}

function auditPanel(ctx, state, regions, H) {
  const { panel, text, drawFish } = H;
  const last = state.dayLedger.at(-1);
  overlayFrame(ctx, H, `DAY ${last?.day ?? state.day} AUDIT — WHAT THE DAY WAS WORTH`,
    'The ledger the market basin keeps: sales, order bonuses, species counted.');
  // 7-day bars
  const maxE = Math.max(600, ...state.dayLedger.map((d) => d.earned));
  for (let d = 1; d <= DAYS; d++) {
    const row = state.dayLedger.find((r) => r.day === d);
    const x = 110 + (d - 1) * 150;
    const bh = row ? clamp((row.earned / maxE) * 168, 6, 168) : 0;
    ctx.fillStyle = row ? TEAL : 'rgba(90,110,105,0.4)';
    ctx.fillRect(x, 430 - bh, 92, bh);
    text(ctx, `DAY ${d}`, x + 46, 452, 15, DIM, 'center', '800');
    if (row) {
      text(ctx, `${row.earned}c`, x + 46, 430 - bh - 18, 18, '#fff', 'center', '800');
      text(ctx, `${row.caught} fish · ${row.ordersDone}/3 orders`, x + 46, 476, 13.5, DIM, 'center');
    }
  }
  panel(ctx, 64, 152, 1152, 56, 'rgba(18,44,46,0.98)');
  text(ctx, `Earned so far ${state.earnedTotal}c of ${QUOTA_COINS}c quota · coins in hand ${state.coins}c · species counted ${Object.keys(state.caughtBySpecies).length}/24`,
    640, 180, 19, INK, 'center', '800');
  const recent = state.log.filter((l) => l.day === (last?.day ?? state.day)).slice(0, 3);
  recent.forEach((l, i) => {
    const sp = speciesByName(l.species);
    if (sp) drawFish(ctx, 150 + i * 290, 512, 84, sp, 1, l.price > 0 ? 1 : 0.4);
    text(ctx, l.price > 0 ? `${l.species} ${l.price}c` : `${l.species} lost`, 210 + i * 290, 512, 15, l.price > 0 ? INK : '#d88', 'left', '700');
  });
  panel(ctx, 972, 490, 240, 42, 'rgba(14,84,66,0.97)');
  text(ctx, `START DAY ${(last?.day ?? state.day) + 1} →`, 1092, 511, 17, '#fff', 'center', '800');
  regions.push({ id: 'nextDay', x: 972, y: 490, w: 240, h: 42 });
}

function endPanel(ctx, state, regions, H) {
  const { panel, text, drawFish } = H;
  const r = campaignResult(state);
  overlayFrame(ctx, H, r.won ? 'QUOTA MET — THE TERRACES ARE YOURS' : 'SEVEN DAYS DONE — THE BASIN KEEPS ITS LEDGER',
    r.won ? 'You fished the floods you made, and the market paid for every one.' : 'The quota slipped downstream. Open earlier, hold smarter, chase the phase prices.');
  panel(ctx, 340, 170, 600, 190, 'rgba(18,44,46,0.98)');
  const rows = [
    ['Total earned', `${r.earned}c / ${r.quota}c quota`],
    ['Orders completed', `${r.ordersDone} / ${DAYS * 3}`],
    ['Species counted', `${r.speciesCaught} / 24`],
    ['Coins in hand', `${state.coins}c`],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, 380, 212 + i * 40, 18, DIM, 'left', '700');
    text(ctx, v, 900, 212 + i * 40, 20, '#fff', 'right', '800');
  });
  Object.keys(state.caughtBySpecies).slice(0, 8).forEach((name, i) => {
    drawFish(ctx, 150 + i * 140, 430, 96, speciesByName(name), 1, 1);
    text(ctx, name, 150 + i * 140, 468, 12.5, DIM, 'center', '700');
  });
  panel(ctx, 520, 486, 240, 40, 'rgba(14,84,66,0.97)');
  text(ctx, 'KEEP AGAIN [R]', 640, 506, 17, '#fff', 'center', '800');
  regions.push({ id: 'restart', x: 520, y: 486, w: 240, h: 40 });
}

export function drawOverlay(ctx, state, regions, H) {
  // Bite-table strip for the current pool rides along with the EV panel
  // scene (screenshot 3 stages it via overlay 'table').
  if (state.overlay === 'ev') evPanel(ctx, state, regions, H);
  else if (state.overlay === 'atlas') atlasPanel(ctx, state, regions, H);
  else if (state.overlay === 'shop') shopPanel(ctx, state, regions, H);
  else if (state.overlay === 'help') helpPanel(ctx, state, regions, H);
  else if (state.overlay === 'audit') auditPanel(ctx, state, regions, H);
  else if (state.overlay === 'end') endPanel(ctx, state, regions, H);
  else if (state.overlay === 'table') tablePanel(ctx, state, regions, H);
}

// Spot x condition table for the pool the keeper stands at.
function tablePanel(ctx, state, regions, H) {
  const { panel, text, drawFish } = H;
  const phase = phaseName(state);
  const spot = SPOTS.find((s) => s.id === state.spot);
  overlayFrame(ctx, H, `${spot.name.toUpperCase()} — BITE TABLE, LIVE`,
    `${phase} · depth ${state.depth[spot.id].toFixed(1)} m · flow ${state.flow[spot.id].toFixed(1)} m/s · ${spot.temp}°C · bite % per cast at this depth/flow/phase`);
  const rows = biteTable(spot.id, phase, state.depth[spot.id], state.flow[spot.id], state.gates, state.gear);
  const total = rows.reduce((a, r) => a + r.bite, 0);
  const shown = rows.slice(0, 8);
  const shownTotal = shown.reduce((a, r) => a + r.bite, 0);
  const restCount = rows.length - shown.length;
  shown.forEach((r, i) => {
    const y = 196 + i * 40;
    drawFish(ctx, 150, y, 92, r.species, 1, 1);
    text(ctx, r.species.name, 220, y, 18, INK, 'left', '800');
    text(ctx, `${r.species.home === spot.id ? 'resident' : 'migrant via open gate'} · ${r.species.behavior} · sells ${priceOf(r.species, phase)}c`,
      470, y, 15, DIM, 'left', '600');
    ctx.fillStyle = '#2c4442'; H.rr(ctx, 820, y - 10, 300, 20, 8); ctx.fill();
    ctx.fillStyle = TEAL; H.rr(ctx, 820, y - 10, 300 * clamp(r.bite / 0.25, 0, 1), 20, 8); ctx.fill();
    text(ctx, pct(r.bite, 1), 1140, y, 18, '#fff', 'left', '800');
  });
  const restNote = restCount > 0
    ? `top ${shown.length} of ${rows.length} shown = ${pct(shownTotal, 1)} · +${restCount} more species ${pct(total - shownTotal, 1)} · `
    : '';
  text(ctx, `${restNote}Any fish: ${pct(total, 0)} per cast · empty water ${pct(1 - total, 0)} · move water, table moves.`,
    64, 530 - 14, 16, AMBER, 'left', '700');
  regions.push({ id: 'close', x: 36, y: 70, w: 1208, h: 466 });
}
export { gearById };
