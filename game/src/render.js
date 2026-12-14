// render.js — paints SLUICEKEEPER on a 1280x720 canvas: terraced pools,
// sluice gates with visible flow, migrating fish, the keeper and line,
// and the HUD (orders, catch log, shop prices, EV dilemma chips).
// Returns clickable regions for main.js; overlays live in panels.js.
import { SPOTS, GATES, SPECIES, PHASES, PHASE_SECONDS, CAST_CYCLE_SECONDS, QUOTA_COINS, spotById, speciesByName } from './data.js';
import { phaseName, castsLeft, dilemma, dilemmaLabels, biteTable, priceOf, clamp, fightCue } from './engine.js';
import { drawOverlay } from './panels.js';

export const W = 1280, H = 720;
const INK = '#f3ead2', DIM = '#b9c4b4', PANEL = 'rgba(16,38,40,0.92)', EDGE = '#3d6b62';
const AMBER = '#f2b544', TEAL = '#39c2a5', RED = '#e4572e';

const SKY = {
  Dawn: ['#2e4a6b', '#e8a56b', '#f7d9a0'],
  Midday: ['#3d7ca8', '#8fc7dd', '#e6f2e4'],
  Dusk: ['#3a3560', '#c65d3d', '#f2b544'],
  Night: ['#101a33', '#24365e', '#3d5a80'],
};
const WATER = { reservoir: '#2e6b8a', mill: '#2f8a7d', reed: '#3d9a6b', basin: '#2e7a8a' };

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
export function panel(ctx, x, y, w, h, fill = PANEL) {
  rr(ctx, x, y, w, h, 10); ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = EDGE; ctx.lineWidth = 1.5; ctx.stroke();
}
export function text(ctx, str, x, y, size, color = INK, align = 'left', weight = '600', font = 'system-ui, sans-serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}

// One fish silhouette, parameterised by species so all 24 outlines differ:
// body depth, tail shape (fork/fan/round/eel/shark), fin, pattern, colour.
export function drawFish(ctx, x, y, len, sp, dir = 1, alpha = 1) {
  const hgt = len * sp.body;
  ctx.save();
  ctx.translate(x, y); ctx.scale(dir, 1); ctx.globalAlpha = alpha;
  ctx.fillStyle = sp.color;
  // tail
  ctx.beginPath();
  const tx = -len / 2;
  if (sp.tail === 'fork') { ctx.moveTo(tx, 0); ctx.lineTo(tx - len * 0.24, -hgt * 0.75); ctx.lineTo(tx - len * 0.13, 0); ctx.lineTo(tx - len * 0.24, hgt * 0.75); }
  else if (sp.tail === 'fan') { ctx.moveTo(tx, 0); ctx.quadraticCurveTo(tx - len * 0.3, -hgt * 0.8, tx - len * 0.26, 0); ctx.quadraticCurveTo(tx - len * 0.3, hgt * 0.8, tx, 0); }
  else if (sp.tail === 'shark') { ctx.moveTo(tx, 0); ctx.lineTo(tx - len * 0.26, -hgt * 0.95); ctx.lineTo(tx - len * 0.1, hgt * 0.25); ctx.lineTo(tx - len * 0.2, hgt * 0.6); }
  else if (sp.tail === 'eel') { ctx.moveTo(tx + len * 0.1, -hgt * 0.32); ctx.quadraticCurveTo(tx - len * 0.34, 0, tx + len * 0.1, hgt * 0.32); }
  else { ctx.moveTo(tx, 0); ctx.quadraticCurveTo(tx - len * 0.26, -hgt * 0.62, tx - len * 0.22, 0); ctx.quadraticCurveTo(tx - len * 0.26, hgt * 0.62, tx, 0); }
  ctx.closePath(); ctx.fill();
  // body
  ctx.beginPath();
  ctx.moveTo(-len / 2, 0);
  ctx.quadraticCurveTo(-len * 0.12, -hgt * 0.62, len * 0.3, -hgt * 0.34);
  ctx.quadraticCurveTo(len * 0.52, -hgt * 0.1, len / 2, 0);
  ctx.quadraticCurveTo(len * 0.52, hgt * 0.1, len * 0.3, hgt * 0.34);
  ctx.quadraticCurveTo(-len * 0.12, hgt * 0.62, -len / 2, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(18,34,36,0.35)'; ctx.lineWidth = Math.max(1, len * 0.012); ctx.stroke();
  // dorsal fin
  ctx.beginPath();
  ctx.moveTo(-len * 0.12, -hgt * 0.42);
  ctx.quadraticCurveTo(len * 0.05, -hgt * 0.95, len * 0.2, -hgt * 0.38);
  ctx.quadraticCurveTo(len * 0.02, -hgt * 0.3, -len * 0.12, -hgt * 0.42);
  ctx.globalAlpha = alpha * 0.75; ctx.fill(); ctx.globalAlpha = alpha;
  // pattern
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(20,30,30,0.35)'; ctx.fillStyle = 'rgba(20,30,30,0.30)'; ctx.lineWidth = Math.max(1, len * 0.02);
  if (sp.pattern === 'stripes' || sp.pattern === 'bands') {
    for (let i = 0; i < 4; i++) { const px = -len * 0.3 + i * len * 0.18; ctx.beginPath(); ctx.moveTo(px, -hgt * 0.55); ctx.lineTo(px - len * 0.05, hgt * 0.55); ctx.stroke(); }
  } else if (sp.pattern === 'spots' || sp.pattern === 'speckle') {
    const n = sp.pattern === 'spots' ? 7 : 14;
    for (let i = 0; i < n; i++) {
      const px = -len * 0.38 + ((i * 37) % 70) / 100 * len;
      const py = (((i * 53) % 60) / 100 - 0.3) * hgt;
      ctx.beginPath(); ctx.arc(px, py, len * (sp.pattern === 'spots' ? 0.045 : 0.022), 0, 7); ctx.fill();
    }
  } else if (sp.pattern === 'scales') {
    for (let rI = 0; rI < 3; rI++) for (let cI = 0; cI < 5; cI++) {
      ctx.beginPath(); ctx.arc(-len * 0.32 + cI * len * 0.16, -hgt * 0.25 + rI * hgt * 0.25, len * 0.075, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    }
  }
  ctx.restore();
  // gill + eye
  ctx.strokeStyle = 'rgba(20,30,30,0.45)'; ctx.lineWidth = Math.max(1, len * 0.018);
  ctx.beginPath(); ctx.arc(len * 0.3, 0, hgt * 0.34, -1.1, 1.1); ctx.stroke();
  ctx.fillStyle = '#14201e';
  ctx.beginPath(); ctx.arc(len * 0.4, -hgt * 0.12, Math.max(1.4, len * 0.028), 0, 7); ctx.fill();
  ctx.restore();
}

function drawSky(ctx, state) {
  const phase = phaseName(state);
  const [top, mid, low] = SKY[phase];
  const g = ctx.createLinearGradient(0, 0, 0, 560);
  g.addColorStop(0, top); g.addColorStop(0.55, mid); g.addColorStop(1, low);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, 556);
  // sun / moon travelling with the phase
  const p = 1 - state.phaseLeft / PHASE_SECONDS;
  const sx = 140 + p * 1000, sy = phase === 'Night' ? 110 : 300 - Math.sin(p * Math.PI) * 190;
  ctx.fillStyle = phase === 'Night' ? '#e8ecf2' : phase === 'Midday' ? '#fff3c4' : '#ffb347';
  ctx.beginPath(); ctx.arc(sx, sy, phase === 'Night' ? 26 : 38, 0, 7); ctx.fill();
  if (phase === 'Night') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 70; i++) ctx.fillRect((i * 173) % W, 60 + ((i * 97) % 200), 2, 2);
  }
  // distant hills
  ctx.fillStyle = 'rgba(24,48,44,0.55)';
  ctx.beginPath(); ctx.moveTo(0, 330);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x, 300 - Math.sin(x * 0.008 + 2) * 46 - (x / W) * 30);
  ctx.lineTo(W, 556); ctx.lineTo(0, 556); ctx.closePath(); ctx.fill();
  // birds
  ctx.strokeStyle = 'rgba(20,30,40,0.7)'; ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const bx = ((state.time * 14 + i * 260) % (W + 120)) - 60, by = 110 + i * 22 + Math.sin(state.time + i) * 4;
    ctx.beginPath(); ctx.moveTo(bx - 9, by); ctx.quadraticCurveTo(bx - 3, by - 6, bx, by);
    ctx.quadraticCurveTo(bx + 3, by - 6, bx + 9, by); ctx.stroke();
  }
}

function surfaceY(state, spot) {
  // Deeper water sits higher on its terrace.
  return spot.bankY + 46 - clamp(state.depth[spot.id], 0.3, 4.2) * 13;
}

function drawPool(ctx, state, spot, regions) {
  const sy = surfaceY(state, spot);
  const x = spot.x, w = spot.w;
  // stone terrace
  ctx.fillStyle = '#4a4238';
  ctx.fillRect(x - 6, spot.bankY, w + 12, spot.bedY - spot.bankY + 8);
  ctx.fillStyle = '#5d5346';
  ctx.fillRect(x - 6, spot.bankY, w + 12, 12);
  ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 1;
  for (let yy = spot.bankY + 26; yy < spot.bedY; yy += 22) { ctx.beginPath(); ctx.moveTo(x - 6, yy); ctx.lineTo(x + w + 6, yy); ctx.stroke(); }
  for (let xx = x + 18; xx < x + w; xx += 44) { ctx.beginPath(); ctx.moveTo(xx, spot.bankY + 12); ctx.lineTo(xx, spot.bedY); ctx.stroke(); }
  // water
  const g = ctx.createLinearGradient(0, sy, 0, spot.bedY);
  g.addColorStop(0, WATER[spot.id]); g.addColorStop(1, '#12333d');
  ctx.fillStyle = g;
  ctx.fillRect(x, sy, w, spot.bedY - sy);
  // surface shimmer + flow streaks
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, sy); ctx.lineTo(x + w, sy); ctx.stroke();
  const flow = state.flow[spot.id];
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const fx = x + ((i * 61 + state.time * (18 + flow * 55)) % w);
    const fy = sy + 12 + (i * 29) % Math.max(20, spot.bedY - sy - 24);
    ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + 16 + flow * 22, fy); ctx.stroke();
  }
  // resident fish shadows, sized by species, drifting with the flow
  const residents = SPECIES.filter((s) => s.home === spot.id);
  residents.forEach((sp, i) => {
    const dir = i % 2 ? -1 : 1;
    const fx = x + w / 2 + Math.sin(state.time * 0.24 * dir + i * 2.1) * (w / 2 - 52);
    const fy = sy + 34 + ((i * 47) % Math.max(30, spot.bedY - sy - 70));
    drawFish(ctx, fx, fy, 54 + sp.price / 9, sp, dir, 0.5);
  });
  // reeds on the Reed Flats, mill wheel on the Mill Race
  if (spot.id === 'reed') {
    ctx.strokeStyle = '#3d6b35'; ctx.lineWidth = 3;
    for (let i = 0; i < 26; i++) {
      const rx = x + 8 + i * (w - 16) / 25;
      const sway = Math.sin(state.time * 1.3 + i) * 4;
      ctx.beginPath(); ctx.moveTo(rx, sy + 16);
      ctx.quadraticCurveTo(rx + sway, sy - 34, rx + sway * 2, sy - 58 - (i % 4) * 9); ctx.stroke();
      if (i % 3 === 0) { ctx.fillStyle = '#6b4a2a'; ctx.fillRect(rx + sway * 2 - 2.5, sy - 66 - (i % 4) * 9, 5, 16); }
    }
  }
  if (spot.id === 'mill') {
    const cx = x + 48, cy = spot.bankY + 6, r = 38;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(state.time * (0.25 + flow * 0.8));
    ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); ctx.stroke();
      ctx.fillStyle = '#8a6238';
      ctx.fillRect(Math.cos(a) * r - 7, Math.sin(a) * r - 5, 14, 10);
    }
    ctx.restore();
  }
  regions.push({ id: `spot:${spot.id}`, x, y: spot.bankY - 44, w, h: spot.bedY - spot.bankY + 44 });
}

function drawSpotLabel(ctx, state, spot) {
  const x = spot.x, w = spot.w;
  const active = state.spot === spot.id;
  panel(ctx, x + 4, spot.bankY - 44, w - 8, 40, active ? 'rgba(20,60,52,0.95)' : 'rgba(16,38,40,0.82)');
  if (active) { ctx.strokeStyle = AMBER; ctx.lineWidth = 2.5; rr(ctx, x + 4, spot.bankY - 44, w - 8, 40, 10); ctx.stroke(); }
  text(ctx, spot.name.toUpperCase(), x + w / 2, spot.bankY - 32, 17, active ? AMBER : INK, 'center', '800');
  text(ctx, `${state.depth[spot.id].toFixed(1)} m deep · flow ${state.flow[spot.id].toFixed(1)} m/s · ${spot.temp}°C`, x + w / 2, spot.bankY - 13, 14, DIM, 'center');
}

function drawGate(ctx, state, gate, regions) {
  const open = state.gates[gate.id];
  const left = spotById(gate.between[0]), right = spotById(gate.between[1]);
  const topY = Math.min(left.bankY, right.bankY) - 6;
  const x = gate.x;
  // channel + falling water when open
  ctx.fillStyle = '#3c352c'; ctx.fillRect(x, topY, 36, 545 - topY);
  if (open) {
    const g = ctx.createLinearGradient(0, topY + 60, 0, 545);
    g.addColorStop(0, 'rgba(160,225,235,0.95)'); g.addColorStop(1, 'rgba(60,160,190,0.75)');
    ctx.fillStyle = g; ctx.fillRect(x + 5, topY + 62, 26, 545 - topY - 62);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) {
      const fx = x + 9 + i * 7;
      const off = (state.time * 130 + i * 40) % 60;
      ctx.beginPath(); ctx.moveTo(fx, topY + 70 + off); ctx.lineTo(fx, topY + 96 + off); ctx.stroke();
    }
    // migration arrow
    text(ctx, 'fish migrate →', x + 18, topY + 52, 12.5, '#bfe8e2', 'center', '700');
  } else {
    ctx.fillStyle = '#6b5636'; ctx.fillRect(x + 4, topY + 58, 28, 120);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    for (let yy = topY + 74; yy < topY + 178; yy += 18) { ctx.beginPath(); ctx.moveTo(x + 4, yy); ctx.lineTo(x + 32, yy); ctx.stroke(); }
  }
  // gate wheel
  const cx = x + 18, cy = topY + 30, r = 24;
  const turning = state.busy?.kind === 'gate' && state.busy.gate === gate.id;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(turning ? state.time * 2.4 : open ? 0.7 : 0);
  ctx.strokeStyle = open ? TEAL : AMBER; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(-Math.cos(a) * r, -Math.sin(a) * r); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#2c2620'; ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 7); ctx.fill();
  regions.push({ id: `gate:${gate.id}`, x: x - 26, y: topY - 10, w: 88, h: 110 });
}

function drawGateLabel(ctx, state, gate) {
  const open = state.gates[gate.id];
  const left = spotById(gate.between[0]), right = spotById(gate.between[1]);
  const topY = Math.min(left.bankY, right.bankY) - 6;
  panel(ctx, gate.x - 26, topY + 58, 88, 26, open ? 'rgba(14,70,60,0.95)' : 'rgba(60,44,16,0.95)');
  text(ctx, `${gate.name} ${open ? 'OPEN' : 'SHUT'}`, gate.x + 18, topY + 71, 14, open ? '#8ff0d8' : AMBER, 'center', '800');
}

function drawKeeper(ctx, state) {
  const spot = spotById(state.spot);
  const moving = state.busy?.kind === 'move';
  const from = spot, to = moving ? spotById(state.busy.to) : spot;
  const p = moving ? state.busy.t / state.busy.total : 0;
  const kx = (from.x + 36) * (1 - p) + (to.x + 36) * p;
  const ky = (from.bankY) * (1 - p) + (to.bankY) * p;
  const sy = surfaceY(state, spot);
  // body: coat, hat, legs — a keeper silhouette against the sky
  ctx.fillStyle = '#24343a';
  ctx.beginPath(); ctx.arc(kx, ky - 74, 13, 0, 7); ctx.fill(); // head
  ctx.fillRect(kx - 20, ky - 88, 40, 6); // hat brim
  ctx.fillRect(kx - 11, ky - 102, 22, 15); // hat crown
  ctx.beginPath(); // coat
  ctx.moveTo(kx - 13, ky - 62); ctx.lineTo(kx + 13, ky - 62); ctx.lineTo(kx + 17, ky - 8); ctx.lineTo(kx - 17, ky - 8); ctx.closePath(); ctx.fill();
  ctx.fillRect(kx - 14, ky - 10, 10, 12); ctx.fillRect(kx + 5, ky - 10, 10, 12); // boots
  ctx.fillStyle = AMBER; ctx.fillRect(kx - 13, ky - 40, 26, 5); // belt
  // rod + line
  const cast = state.cast;
  const handX = kx + 16, handY = ky - 48;
  const fighting = cast?.stage === 'fight';
  const rodTipX = kx + (fighting ? 96 : 118), rodTipY = ky - (fighting ? 96 : 122) + Math.sin(state.time * 2) * (fighting ? 5 : 1.5);
  ctx.strokeStyle = '#3a2c1c'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(handX - 14, handY + 16); ctx.quadraticCurveTo(kx + 60, ky - 96, rodTipX, rodTipY); ctx.stroke();
  ctx.strokeStyle = '#24343a'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(kx + 8, ky - 54); ctx.lineTo(handX, handY); ctx.stroke(); // arm
  if (cast) {
    const bobX = spot.x + spot.w * cast.bobX;
    const bobY = sy + 4 + Math.sin(state.time * 3) * 2.5;
    ctx.strokeStyle = 'rgba(245,245,235,0.95)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(rodTipX, rodTipY);
    if (fighting) {
      const fx = bobX, fy = sy + 26 + Math.sin(state.time * 7) * 7;
      ctx.quadraticCurveTo((rodTipX + fx) / 2, Math.min(rodTipY, fy) + 26, fx, fy);
      ctx.stroke();
      // the hooked fish, big at the surface — fish on the end of the line
      const sp = cast.species;
      drawFish(ctx, fx, fy + 16, 215, sp, -1, 1);
      text(ctx, sp.name.toUpperCase(), fx, fy + 16 + 215 * sp.body * 0.62 + 16, 19, '#ffffff', 'center', '800');
      // splash
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3;
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.08 + i * 0.105);
        const r1 = 34 + Math.sin(state.time * 9 + i * 2) * 9;
        ctx.beginPath();
        ctx.moveTo(fx + Math.cos(a) * r1 * 1.7, sy + 6);
        ctx.lineTo(fx + Math.cos(a) * r1 * 1.95, sy + 6 - Math.sin(a) * 30);
        ctx.stroke();
      }
      // tension + stamina + telegraph
      const f = cast.fight;
      const fpX = spot.x + 118, fpY = Math.max(64, sy - 168);
      panel(ctx, fpX, fpY, 268, 74);
      const cue = fightCue(f);
      text(ctx, cue.cue, fpX + 134, fpY + 18, 19, cue.want === 'reel' ? TEAL : AMBER, 'center', '800');
      text(ctx, f.reeling ? 'REELING (hold Space / mouse)' : 'LINE SLACK', fpX + 134, fpY + 38, 13, DIM, 'center', '700');
      ctx.fillStyle = '#333'; rr(ctx, fpX + 14, fpY + 50, 240, 11, 5); ctx.fill();
      ctx.fillStyle = f.tension > 72 ? RED : f.tension > 48 ? AMBER : TEAL;
      rr(ctx, fpX + 14, fpY + 50, 240 * clamp(f.tension / 100, 0, 1), 11, 5); ctx.fill();
      text(ctx, 'TENSION', fpX + 14, fpY + 66, 11, DIM, 'left', '700');
      ctx.fillStyle = '#333'; rr(ctx, fpX + 140, fpY + 50, 114, 11, 5); ctx.fill();
      ctx.fillStyle = '#8fd0ff'; rr(ctx, fpX + 140, fpY + 50, 114 * clamp(f.stamina / 100, 0, 1), 11, 5); ctx.fill();
      text(ctx, 'FISH', fpX + 254, fpY + 66, 11, DIM, 'right', '700');
    } else {
      ctx.quadraticCurveTo((rodTipX + bobX) / 2, Math.min(rodTipY, bobY) + 42, bobX, bobY);
      ctx.stroke();
      ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(bobX, bobY, 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bobX, bobY - 3, 3.4, 0, 7); ctx.fill();
      // ripples hint the shadow below
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const r = 14 + ((state.time * 22 + i * 17) % 46);
        ctx.beginPath(); ctx.ellipse(bobX, bobY + 5, r, r * 0.3, 0, 0, 7); ctx.stroke();
      }
      if (cast.species) {
        const sp = cast.species;
        drawFish(ctx, bobX - 30, sy + 52, 120, sp, 1, 0.75);
        text(ctx, `shadow: ${sp.behavior} · ${sp.name}?`, bobX, sy + 96, 14, '#dff2ea', 'center', '700');
      }
    }
  } else if (state.lastCatch && state.lastCatch.t < 4) {
    const sp = speciesByName(state.lastCatch.species);
    drawFish(ctx, kx + 92, ky - 66 + Math.sin(state.time * 4) * 4, 150, sp, -1, 1);
    text(ctx, `+${state.lastCatch.price}c`, kx + 92, ky - 122, 24, AMBER, 'center', '800');
  }
}

function drawTopBar(ctx, state, regions) {
  ctx.fillStyle = 'rgba(12,28,30,0.94)'; ctx.fillRect(0, 0, W, 56);
  text(ctx, 'SLUICEKEEPER', 18, 22, 27, AMBER, 'left', '800', 'Georgia, serif');
  text(ctx, 'fish the flood you make', 19, 44, 13.5, DIM, 'left', '600', 'Georgia, serif');
  const phase = phaseName(state);
  text(ctx, `DAY ${state.day}/7 · ${phase.toUpperCase()}`, 470, 20, 21, INK, 'center', '800');
  // phase timer: 90 s = 90 game minutes, 6 casts
  ctx.fillStyle = '#2c4442'; rr(ctx, 330, 34, 280, 12, 6); ctx.fill();
  ctx.fillStyle = phase === 'Dusk' ? AMBER : TEAL;
  rr(ctx, 330, 34, 280 * clamp(state.phaseLeft / PHASE_SECONDS, 0, 1), 12, 6); ctx.fill();
  text(ctx, `${Math.ceil(state.phaseLeft)}s left · ${castsLeft(state)} casts · 1s = 1 game min`, 470, 40, 12.5, '#10222a', 'center', '800');
  text(ctx, `${state.coins}c`, 700, 20, 24, AMBER, 'center', '800');
  text(ctx, `quota ${state.earnedTotal}/${QUOTA_COINS}c`, 700, 42, 13, DIM, 'center', '700');
  const btns = [['ev', 'EV MATH [E]'], ['atlas', 'ATLAS 24 [A]'], ['shop', 'SHOP [S]'], ['help', 'HOW [H]']];
  btns.forEach(([id, label], i) => {
    const x = 800 + i * 118;
    panel(ctx, x, 10, 110, 36, state.overlay === id ? 'rgba(20,70,60,0.95)' : 'rgba(24,48,50,0.95)');
    text(ctx, label, x + 55, 28, 14.5, INK, 'center', '800');
    regions.push({ id: `overlay:${id}`, x, y: 10, w: 110, h: 36 });
  });
}

function drawBottom(ctx, state, regions) {
  // message + action strip
  ctx.fillStyle = 'rgba(12,28,30,0.94)'; ctx.fillRect(0, 550, W, 42);
  text(ctx, state.message, 16, 571, 16.5, INK, 'left', '600');
  const castLabel = state.cast?.stage === 'fight' ? 'HOLD TO REEL' : state.cast ? 'LINE OUT…' : 'CAST [Space]';
  panel(ctx, 1010, 556, 128, 30, state.cast ? 'rgba(60,44,16,0.95)' : 'rgba(14,84,66,0.97)');
  text(ctx, castLabel, 1074, 571, 15, '#ffffff', 'center', '800');
  regions.push({ id: 'cast', x: 1010, y: 556, w: 128, h: 30 });
  panel(ctx, 1146, 556, 122, 30, 'rgba(24,48,50,0.97)');
  text(ctx, `${state.gates.B ? 'CLOSE' : 'OPEN'} GATE B [G]`, 1207, 571, 14, AMBER, 'center', '800');
  regions.push({ id: 'gate:B', x: 1146, y: 556, w: 122, h: 30 });

  const y = 598, h = 114;
  // catch log + today's shop prices (what the day was worth)
  panel(ctx, 12, y, 308, h);
  const caught = state.log.filter((l) => l.price > 0).length;
  text(ctx, `CATCH LOG — ${caught} counted · today ${state.earnedToday}c`, 24, y + 16, 15, AMBER, 'left', '800');
  const rows = state.log.slice(0, 3);
  if (!rows.length) text(ctx, 'No fish yet. Cast, keeper.', 24, y + 42, 14.5, DIM);
  rows.forEach((l, i) => {
    text(ctx, l.price > 0 ? `${l.species} — ${l.price}c (${l.phase})` : `${l.species} — lost`, 24, y + 40 + i * 19, 14.5, l.price > 0 ? INK : '#d88');
  });
  const phase = phaseName(state);
  const eel = speciesByName('Glass Eel'), carp = speciesByName('Basin Carp');
  text(ctx, `SHOP: Carp ${priceOf(carp, phase)}c · Glass Eel ${priceOf(eel, phase)}c (${phase})`, 24, y + h - 14, 13.5, TEAL, 'left', '700');

  // orders
  panel(ctx, 328, y, 272, h);
  text(ctx, `ORDERS — DAY ${state.day}`, 340, y + 16, 15, AMBER, 'left', '800');
  state.orders.forEach((o, i) => {
    const sp = speciesByName(o.species);
    drawFish(ctx, 364, y + 44 + i * 24, 44, sp, 1, o.done ? 0.45 : 1);
    // Shrink long species names so the progress count never runs under
    // the bonus column (Raceway Grayling at 13.5px collided with +460c).
    const label = `${o.need}× ${o.species} ${o.got}/${o.need}`;
    let size = 13.5;
    ctx.font = `${o.done ? '800' : '600'} ${size}px system-ui, sans-serif`;
    while (ctx.measureText(label).width > 140 && size > 10.5) {
      size -= 0.5;
      ctx.font = `${o.done ? '800' : '600'} ${size}px system-ui, sans-serif`;
    }
    text(ctx, label, 394, y + 44 + i * 24, size, o.done ? TEAL : INK, 'left', o.done ? '800' : '600');
    text(ctx, `+${o.bonus}c`, 588, y + 44 + i * 24, 14, AMBER, 'right', '800');
  });

  // the dilemma chips: two big numbers, fight assumptions beside them
  const d = dilemma(state);
  const chip = (x, title, plan, sub, accent) => {
    panel(ctx, x, y, 328, h, 'rgba(18,42,44,0.96)');
    ctx.strokeStyle = accent; ctx.lineWidth = 2.5; rr(ctx, x, y, 328, h, 10); ctx.stroke();
    text(ctx, title, x + 16, y + 18, 17, accent, 'left', '800');
    text(ctx, `${Math.round(plan.ev)}c EV`, x + 312, y + 24, 34, '#ffffff', 'right', '800');
    text(ctx, sub, x + 16, y + 48, 15, INK, 'left', '700');
    text(ctx, `P(order) ${(plan.pOrder * 100).toFixed(1)}% · ${plan.casts} casts`, x + 16, y + 72, 15, DIM, 'left', '700');
    text(ctx, 'fight success: carp 85% · eel 75%', x + 16, y + h - 15, 13, '#9fd8c9', 'left', '600');
  };
  const needTxt = d.need > 0 ? `needs ${d.need} carp` : 'carp order done';
  const labels = dilemmaLabels(state.gates.B);
  chip(608, labels.hold, d.hold,
    `carp ${Math.round((d.hold.sequence[0]?.carp ?? 0) * 100)}% · eel ${Math.round((d.hold.sequence[0]?.eel ?? 0) * 100)}% · ${needTxt}`, TEAL);
  chip(944, labels.flip, d.open,
    `eel ${Math.round((d.open.sequence.at(-1)?.eel ?? 0) * 100)}% · carp ${Math.round((d.open.sequence.at(-1)?.carp ?? 0) * 100)}% · ${labels.flipNote}`, AMBER);
}

export function draw(ctx, state) {
  const regions = [];
  drawSky(ctx, state);
  for (const spot of SPOTS) drawPool(ctx, state, spot, regions);
  for (const gate of GATES) drawGate(ctx, state, gate, regions);
  // migrating fish ride the open channels
  for (const m of state.migrations) {
    const from = spotById(m.from), to = spotById(m.to);
    const p = clamp(m.t / 6, 0, 1);
    const fx = (from.x + from.w / 2) * (1 - p) + (to.x + to.w / 2) * p;
    const fy = surfaceY(state, from) + 60 + Math.sin(p * Math.PI) * -26;
    drawFish(ctx, fx, fy, 62, m.species, to.x > from.x ? 1 : -1, 0.9);
  }
  drawKeeper(ctx, state);
  // Labels last: the keeper never covers a depth or gate state.
  for (const spot of SPOTS) drawSpotLabel(ctx, state, spot);
  for (const gate of GATES) drawGateLabel(ctx, state, gate);
  drawTopBar(ctx, state, regions);
  drawBottom(ctx, state, regions);
  if (state.overlay) drawOverlay(ctx, state, regions, { panel, text, rr, drawFish });
  return regions;
}
export { biteTable, priceOf };
