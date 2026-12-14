// data.js — SLUICEKEEPER static data: spots, gates, 24 species, orders,
// gear, and the locked expected-value model constants. The EV numbers on
// the cover chips are computed from these constants by engine.js, so the
// table the player reads is the table the game rolls against.

// ---- Locked clock / cast model -------------------------------------------
// 1 real second = 1 game minute. A phase lasts 90 real seconds, a full
// cast cycle (cast + bite window + median fight) 15, so a fresh phase
// holds exactly 6 casts. Bite chances are per cast, snapshotted from the
// depth at the moment the cast starts; water keeps moving during a cast.
export const PHASE_SECONDS = 90;
export const CAST_CYCLE_SECONDS = 15;
export const GATE_SECONDS = 10; // opening/closing a gate, transfer flows meanwhile
export const TRANSFER_SECONDS = 20; // full depth transfer after a gate flips
export const PHASES = ['Dawn', 'Midday', 'Dusk', 'Night'];
export const DAYS = 7;
export const QUOTA_COINS = 5000; // keeper's quota across the 7-day campaign

// ---- Spots ---------------------------------------------------------------
// Four terraced pools. Depth is live state (gates move it); baseDepth is
// the all-gates-closed depth. x/w are the pool's slice of the 1280 frame,
// bankY the stone bank the keeper stands on, bedY the pool floor.
export const SPOTS = [
  { id: 'reservoir', name: 'Upper Reservoir', short: 'Reservoir', x: 16, w: 284, bankY: 150, bedY: 545, baseDepth: 3.2, temp: 9, baseFlow: 0.2, note: 'deep, cold, still' },
  { id: 'mill', name: 'Mill Race', short: 'Mill Race', x: 336, w: 264, bankY: 212, bedY: 545, baseDepth: 1.4, temp: 13, baseFlow: 0.9, note: 'fast race water' },
  { id: 'reed', name: 'Reed Flats', short: 'Reed Flats', x: 636, w: 288, bankY: 298, bedY: 545, baseDepth: 0.8, temp: 17, baseFlow: 0.3, note: 'shallow, vegetated' },
  { id: 'basin', name: 'Lower Basin', short: 'Lower Basin', x: 960, w: 304, bankY: 388, bedY: 545, baseDepth: 1.8, temp: 15, baseFlow: 0.5, note: 'market basin' },
];
export const spotById = (id) => SPOTS.find((s) => s.id === id);

// ---- Gates ---------------------------------------------------------------
// Three sluice gates. Opening one redistributes depth and flow between
// pools over TRANSFER_SECONDS: every flood has a victim next door.
// Gate B diverts the Mill Race into the Reed Flats; the bypass that feeds
// the Lower Basin starves while B is open, so the basin drops too.
export const GATES = [
  { id: 'A', name: 'Gate A', between: ['reservoir', 'mill'], x: 300, depthDelta: { reservoir: -0.6, mill: +0.5 }, flowDelta: { mill: +0.8, reservoir: +0.3 } },
  { id: 'B', name: 'Gate B', between: ['mill', 'reed'], x: 600, depthDelta: { mill: -0.3, reed: +1.3, basin: -0.6 }, flowDelta: { reed: +0.7, basin: -0.3, mill: -0.2 } },
  { id: 'C', name: 'Gate C', between: ['reed', 'basin'], x: 924, depthDelta: { reed: -0.5, basin: +0.5 }, flowDelta: { basin: +0.6, reed: +0.4 } },
];
export const gateById = (id) => GATES.find((g) => g.id === id);

// ---- Species -------------------------------------------------------------
// 24 species, 6 homed at each pool. price is the base sale price in coins;
// at its preferred phase a species sells for price x1.6 (the Glass Eel at
// Dusk: 375c x 1.6 = 600c). fight is the average fight-success rate the
// EV model assumes. depth/flow are the conditions it bites best in;
// behaviour drives the fight telegraph (runner / diver / thrasher).
// body/tail/pattern parameterise its silhouette so no two outlines match.
const S = (name, home, price, phase, depth, flow, behavior, fight, color, body, tail, pattern) =>
  ({ name, home, price, phase, depth, flow, behavior, fight, color, body, tail, pattern });
export const SPECIES = [
  // Upper Reservoir — deep and cold
  S('Mirror Trout', 'reservoir', 240, 'Dawn', 2.6, 0.3, 'runner', 0.80, '#7fb7c9', 0.32, 'fork', 'spots'),
  S('Coldwater Char', 'reservoir', 310, 'Night', 3.1, 0.2, 'diver', 0.76, '#5d7fa8', 0.36, 'fork', 'bands'),
  S('Stone Loach', 'reservoir', 90, 'Midday', 3.4, 0.1, 'thrasher', 0.90, '#8a7a5c', 0.20, 'round', 'speckle'),
  S('Pearl Minnow', 'reservoir', 60, 'Dawn', 1.2, 0.4, 'runner', 0.94, '#d9e6dd', 0.16, 'fork', 'plain'),
  S('Deep Perch', 'reservoir', 170, 'Dusk', 2.9, 0.2, 'diver', 0.84, '#6d9a6a', 0.34, 'fan', 'stripes'),
  S('Frost Pike', 'reservoir', 420, 'Night', 2.2, 0.3, 'runner', 0.70, '#a8c8d8', 0.22, 'fork', 'speckle'),
  // Mill Race — fast water
  S('Millrace Dace', 'mill', 80, 'Midday', 0.9, 1.4, 'runner', 0.92, '#c9b458', 0.24, 'fork', 'plain'),
  S('Copper Chub', 'mill', 130, 'Dusk', 1.3, 1.0, 'thrasher', 0.87, '#b87333', 0.38, 'round', 'scales'),
  S('Raceway Grayling', 'mill', 210, 'Dawn', 1.1, 1.6, 'runner', 0.82, '#9a8fc7', 0.30, 'fan', 'spots'),
  S('Foam Barb', 'mill', 95, 'Midday', 0.7, 1.8, 'thrasher', 0.91, '#e0d6b8', 0.26, 'fork', 'bands'),
  S('Sluice Catfish', 'mill', 260, 'Night', 1.8, 0.7, 'diver', 0.74, '#5c6650', 0.34, 'round', 'plain'),
  S('Brass Bream', 'mill', 150, 'Dusk', 1.5, 0.8, 'thrasher', 0.86, '#c7a23a', 0.46, 'fan', 'scales'),
  // Reed Flats — shallow and vegetated. Basin Carp and Glass Eel carry the
  // locked cover-state model: carp sells 180c, fight 85%; eel base 375c
  // (600c at Dusk), fight 75%.
  S('Basin Carp', 'reed', 180, 'Dawn', 0.8, 0.3, 'thrasher', 0.85, '#c98a3d', 0.44, 'round', 'scales'),
  S('Glass Eel', 'reed', 375, 'Dusk', 2.1, 0.9, 'diver', 0.75, '#bfe8e2', 0.14, 'eel', 'plain'),
  S('Reed Rudd', 'reed', 70, 'Midday', 0.6, 0.2, 'runner', 0.93, '#c95d4d', 0.28, 'fork', 'plain'),
  S('Marsh Tench', 'reed', 160, 'Night', 1.0, 0.2, 'diver', 0.85, '#5f7a3d', 0.40, 'round', 'speckle'),
  S('Sedge Pikelet', 'reed', 190, 'Dawn', 0.9, 0.5, 'runner', 0.83, '#7a9a4d', 0.20, 'fork', 'stripes'),
  S('Velvet Mudfish', 'reed', 140, 'Dusk', 0.7, 0.1, 'thrasher', 0.88, '#6b4d5c', 0.32, 'round', 'speckle'),
  // Lower Basin — the market pool
  S('Market Mullet', 'basin', 120, 'Midday', 1.4, 0.6, 'runner', 0.89, '#9ab8b0', 0.30, 'fork', 'stripes'),
  S('Ledger Sturgeon', 'basin', 520, 'Night', 2.3, 0.5, 'diver', 0.68, '#7a7f8a', 0.28, 'shark', 'plain'),
  S('Coin Koi', 'basin', 340, 'Dusk', 1.6, 0.4, 'thrasher', 0.78, '#e08a3c', 0.42, 'fan', 'spots'),
  S('Harbor Smelt', 'basin', 65, 'Dawn', 1.0, 0.8, 'runner', 0.94, '#c9d4d8', 0.18, 'fork', 'plain'),
  S('Anchor Perch', 'basin', 200, 'Midday', 2.0, 0.4, 'diver', 0.84, '#4d7a8a', 0.36, 'fan', 'stripes'),
  S('Sunset Salmon', 'basin', 460, 'Dusk', 1.8, 0.9, 'runner', 0.72, '#d8734d', 0.32, 'fork', 'speckle'),
];
export const speciesByName = (name) => SPECIES.find((s) => s.name === name);

// The locked cover-state bite model at the Reed Flats at Dusk, as a
// function of depth: Gate B closed (0.8 m) carp bite 22%/cast, eel 4%;
// Gate B open and transfer complete (2.1 m) carp 6%, eel 18%; the cast
// that starts as the gate finishes opening snapshots the mid-transfer
// depth (1.45 m) at carp 14%, eel 11%. Linear in depth between the ends.
export const REED_DUSK_MODEL = {
  depthClosed: 0.8, depthOpen: 2.1,
  carpBiteClosed: 0.22, carpBiteOpen: 0.06,
  eelBiteClosed: 0.04, eelBiteOpen: 0.18,
  totalBite: 0.55, // any fish at all, per cast, in this state
  carpPrice: 180, eelPriceDusk: 600, orderBonus: 420,
};

// ---- Orders --------------------------------------------------------------
// Three priced orders a day for 7 days. Fulfilling one pays its bonus once,
// on top of the sale price of every fish. Day 1 order 1 is the cover
// order: 2x Basin Carp, 420c bonus.
export const ORDERS_BY_DAY = [
  [ { species: 'Basin Carp', need: 2, bonus: 420 }, { species: 'Millrace Dace', need: 3, bonus: 240 }, { species: 'Mirror Trout', need: 1, bonus: 300 } ],
  [ { species: 'Glass Eel', need: 1, bonus: 500 }, { species: 'Copper Chub', need: 2, bonus: 320 }, { species: 'Market Mullet', need: 3, bonus: 300 } ],
  [ { species: 'Raceway Grayling', need: 2, bonus: 460 }, { species: 'Marsh Tench', need: 2, bonus: 380 }, { species: 'Coin Koi', need: 1, bonus: 520 } ],
  [ { species: 'Frost Pike', need: 1, bonus: 640 }, { species: 'Sedge Pikelet', need: 2, bonus: 420 }, { species: 'Brass Bream', need: 3, bonus: 420 } ],
  [ { species: 'Sluice Catfish', need: 2, bonus: 580 }, { species: 'Deep Perch', need: 2, bonus: 440 }, { species: 'Sunset Salmon', need: 1, bonus: 700 } ],
  [ { species: 'Coldwater Char', need: 2, bonus: 680 }, { species: 'Velvet Mudfish', need: 2, bonus: 400 }, { species: 'Anchor Perch', need: 2, bonus: 480 } ],
  [ { species: 'Ledger Sturgeon', need: 1, bonus: 900 }, { species: 'Glass Eel', need: 2, bonus: 900 }, { species: 'Basin Carp', need: 3, bonus: 600 } ],
];

// ---- Gear ----------------------------------------------------------------
// 3 rods (cast reach: bite chance), 3 baits (depth target: which fish),
// 2 lines (tension tolerance vs bite sensitivity). The starting set is
// neutral, which is what the locked EV table assumes; upgrades move the
// real numbers and the chips recompute from the live table.
export const GEAR = [
  { id: 'rod1', kind: 'rod', name: 'Bank Rod', price: 0, biteMul: 1.0, note: 'standard reach' },
  { id: 'rod2', kind: 'rod', name: 'Long Sluice Rod', price: 450, biteMul: 1.08, note: '+8% bite chance' },
  { id: 'rod3', kind: 'rod', name: 'Keeper’s Carbon Rod', price: 1100, biteMul: 1.16, note: '+16% bite chance' },
  { id: 'bait1', kind: 'bait', name: 'Bread & Worm', price: 0, depthBias: 0, note: 'fishes the whole column' },
  { id: 'bait2', kind: 'bait', name: 'Sinking Pellet', price: 300, depthBias: +0.9, note: 'targets deep fish (+0.9 m)' },
  { id: 'bait3', kind: 'bait', name: 'Surface Fly', price: 300, depthBias: -0.7, note: 'targets shallow fish (−0.7 m)' },
  { id: 'line1', kind: 'line', name: 'Hemp Line', price: 0, tensionTol: 1.0, biteMul: 1.0, note: 'standard tension' },
  { id: 'line2', kind: 'line', name: 'Braided Line', price: 550, tensionTol: 1.35, biteMul: 0.97, note: '+35% tension, −3% bite' },
];
export const gearById = (id) => GEAR.find((g) => g.id === id);
