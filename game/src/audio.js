// audio.js — tiny synthesized cues (no assets, offline). Created lazily
// on the first user gesture so browsers never block it.
let ac = null;
export function blip(kind) {
  try {
    ac = ac ?? new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.connect(gain); gain.connect(ac.destination);
    const notes = { cast: [520, 240], gate: [140, 90], coin: [880, 1320] }[kind] ?? [440, 440];
    osc.frequency.setValueAtTime(notes[0], t);
    osc.frequency.exponentialRampToValueAtTime(notes[1], t + 0.16);
    osc.type = kind === 'gate' ? 'triangle' : 'sine';
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.start(t); osc.stop(t + 0.22);
  } catch { /* sound is optional */ }
}
