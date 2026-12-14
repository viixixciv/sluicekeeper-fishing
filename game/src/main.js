// main.js — input, the frame loop, and deterministic screenshot scenes
// (?shot=cover|ev|table|audit). Shot scenes stage real engine state —
// same constants, same bite table, same EV model — and freeze the clock.
import { newGame, tick, startCast, toggleGate, moveTo, buyOrEquip, nextDay, phaseName } from './engine.js';
import { draw, W, H } from './render.js';
import { speciesByName } from './data.js';
import { blip } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = W; canvas.height = H;
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 7) || 7;
let state = newGame(seed);
let regions = [];
let reeling = false;
let frozen = false;

function stageShot(name) {
  frozen = true;
  if (name === 'cover') {
    // The locked dilemma state, mid-fight: Reed Flats, Dusk, 90 s left,
    // Gate B shut, order 0/2 Basin Carp, a Glass Eel on the line, three
    // catches counted in the log, shop prices on the board.
    state.day = 1; state.phaseIdx = 2; state.phaseLeft = 90;
    state.spot = 'reed'; state.coins = 612; state.earnedToday = 372; state.earnedTotal = 372;
    state.log = [
      { species: 'Velvet Mudfish', price: 224, phase: 'Dusk', day: 1, spot: 'reed' },
      { species: 'Reed Rudd', price: 70, phase: 'Midday', day: 1, spot: 'reed' },
      { species: 'Millrace Dace', price: 78, phase: 'Midday', day: 1, spot: 'mill' },
    ];
    state.caughtBySpecies = { 'Velvet Mudfish': 1, 'Reed Rudd': 1, 'Millrace Dace': 1 };
    state.cast = {
      stage: 'fight', t: 6, cycle: 15, species: speciesByName('Glass Eel'),
      snapshotDepth: 0.8, snapshotFlow: 0.3, biteAt: 4, bobX: 0.5,
      fight: { behavior: 'diver', stamina: 58, tension: 42, escape: 12, window: 0, windowT: 0.4, reeling: false },
    };
    state.message = 'Glass Eel on the line at Dusk — but the carp order clock is ticking. Hold, or open Gate B?';
  } else if (name === 'ev') {
    state.day = 1; state.phaseIdx = 2; state.phaseLeft = 90; state.spot = 'reed';
    state.coins = 612; state.earnedToday = 372; state.earnedTotal = 372;
    state.log = [
      { species: 'Velvet Mudfish', price: 224, phase: 'Dusk', day: 1, spot: 'reed' },
      { species: 'Reed Rudd', price: 70, phase: 'Midday', day: 1, spot: 'reed' },
      { species: 'Millrace Dace', price: 78, phase: 'Midday', day: 1, spot: 'mill' },
    ];
    state.overlay = 'ev';
    state.message = 'The full arithmetic behind the two chips.';
  } else if (name === 'table') {
    // Mill Race at Midday with Gates A+B open: flow, migration, live table.
    state.day = 2; state.phaseIdx = 1; state.phaseLeft = 64; state.spot = 'mill';
    state.gates = { A: true, B: true, C: false };
    state.depth = { reservoir: 2.6, mill: 1.6, reed: 2.1, basin: 1.2 };
    state.flow = { reservoir: 0.5, mill: 1.5, reed: 1.0, basin: 0.2 };
    state.coins = 980; state.earnedToday = 958; state.earnedTotal = 1828;
    state.orders = [
      { species: 'Glass Eel', need: 1, bonus: 500, got: 0, done: false },
      { species: 'Copper Chub', need: 2, bonus: 320, got: 1, done: false },
      { species: 'Market Mullet', need: 3, bonus: 300, got: 3, done: true },
    ];
    state.log = [
      { species: 'Copper Chub', price: 130, phase: 'Midday', day: 2, spot: 'mill' },
      { species: 'Market Mullet', price: 192, phase: 'Midday', day: 2, spot: 'basin' },
      { species: 'Raceway Grayling', price: 336, phase: 'Dawn', day: 2, spot: 'mill' },
    ];
    state.caughtBySpecies = { 'Copper Chub': 1, 'Market Mullet': 3, 'Raceway Grayling': 1, 'Basin Carp': 2 };
    state.migrations = [{ species: speciesByName('Basin Carp'), from: 'reed', to: 'mill', t: 2.4 }];
    state.overlay = 'table';
    state.message = 'Gates A+B open: the race runs fast, carp migrate up, the basin starves.';
  } else if (name === 'audit') {
    state.day = 3; state.phaseIdx = 2; state.phaseLeft = 90; state.spot = 'reed';
    state.coins = 1740; state.earnedTotal = 4441; state.earnedToday = 3081;
    state.dayLedger = [
      { day: 1, earned: 640, ordersDone: 2, caught: 6 },
      { day: 2, earned: 720, ordersDone: 2, caught: 7 },
      { day: 3, earned: 3081, ordersDone: 3, caught: 8 },
    ];
    state.caughtBySpecies = { 'Basin Carp': 3, 'Glass Eel': 1, 'Coin Koi': 1, 'Mirror Trout': 2, 'Copper Chub': 2, 'Market Mullet': 3, 'Raceway Grayling': 2, 'Marsh Tench': 2 };
    // 8 fish, sales 1721c + order bonuses 460+380+520=1360c = 3081c today.
    state.log = [
      { species: 'Coin Koi', price: 544, phase: 'Dusk', day: 3, spot: 'basin' },
      { species: 'Raceway Grayling', price: 336, phase: 'Dawn', day: 3, spot: 'mill' },
      { species: 'Marsh Tench', price: 256, phase: 'Night', day: 3, spot: 'reed' },
      { species: 'Raceway Grayling', price: 210, phase: 'Midday', day: 3, spot: 'mill' },
      { species: 'Marsh Tench', price: 160, phase: 'Midday', day: 3, spot: 'reed' },
      { species: 'Reed Rudd', price: 70, phase: 'Midday', day: 3, spot: 'reed' },
      { species: 'Millrace Dace', price: 80, phase: 'Midday', day: 3, spot: 'mill' },
      { species: 'Harbor Smelt', price: 65, phase: 'Midday', day: 3, spot: 'basin' },
    ];
    state.orders = [
      { species: 'Raceway Grayling', need: 2, bonus: 460, got: 2, done: true },
      { species: 'Marsh Tench', need: 2, bonus: 380, got: 2, done: true },
      { species: 'Coin Koi', need: 1, bonus: 520, got: 1, done: true },
    ];
    state.overlay = 'audit';
    state.message = 'Day 3 audit: what the terraces were worth.';
  }
  state.time = 12.3; // a lively but fixed frame
}

const shot = params.get('shot') ?? window.__SHOT ?? null;
if (shot) { document.body.classList.add('shot'); stageShot(shot); }

function act(id) {
  if (frozen) return;
  if (id === 'cast') {
    if (!state.cast) { if (startCast(state)) blip('cast'); }
  } else if (id.startsWith('gate:')) {
    if (toggleGate(state, id.slice(5))) blip('gate');
  } else if (id.startsWith('spot:')) {
    if (!state.overlay) moveTo(state, id.slice(5));
  } else if (id.startsWith('overlay:')) {
    const name = id.slice(8);
    state.overlay = state.overlay === name ? null : name;
  } else if (id === 'close' || id === 'close-bg') {
    if (state.overlay !== 'audit' && state.overlay !== 'end') state.overlay = null;
  } else if (id.startsWith('gear:')) {
    if (buyOrEquip(state, id.slice(5))) blip('coin');
  } else if (id === 'nextDay') nextDay(state);
  else if (id === 'restart') { state = newGame(seed + 1); }
}

function canvasPos(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * (W / r.width), y: (ev.clientY - r.top) * (H / r.height) };
}
canvas.addEventListener('pointerdown', (ev) => {
  const { x, y } = canvasPos(ev);
  // Topmost region wins: overlays and buttons are pushed last.
  for (let i = regions.length - 1; i >= 0; i--) {
    const r = regions[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      if (r.id === 'cast' && state.cast?.stage === 'fight') { reeling = true; return; }
      act(r.id);
      return;
    }
  }
  if (state.cast?.stage === 'fight') reeling = true;
});
addEventListener('pointerup', () => { reeling = false; });

addEventListener('keydown', (ev) => {
  if (ev.repeat) return;
  const k = ev.key.toLowerCase();
  if (k === ' ') {
    ev.preventDefault();
    if (state.cast?.stage === 'fight') reeling = true;
    else act('cast');
  } else if (k === 'g') act('gate:B');
  else if (k >= '1' && k <= '4') act(`spot:${['reservoir', 'mill', 'reed', 'basin'][Number(k) - 1]}`);
  else if (k === 'e') act('overlay:ev');
  else if (k === 'a') act('overlay:atlas');
  else if (k === 's') act('overlay:shop');
  else if (k === 'h') act('overlay:help');
  else if (k === 't') act('overlay:table');
  else if (k === 'escape') act('close');
  else if (k === 'r' && state.overlay === 'end') act('restart');
  else if (k === 'enter' && state.overlay === 'audit') act('nextDay');
});
addEventListener('keyup', (ev) => { if (ev.key === ' ') reeling = false; });

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!frozen) tick(state, dt, reeling);
  regions = draw(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for local play-testing in devtools; not used by the game.
window.__sluice = { get state() { return state; }, phaseName };
