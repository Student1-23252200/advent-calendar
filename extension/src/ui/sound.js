/** Synthesised sounds (WebAudio) — no audio files needed. */
let ctx = null;
let enabled = false;

export function setSound(on) {
  enabled = Boolean(on);
}

function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  return ctx;
}

function bell(freq, when, dur = 1.2, gain = 0.18) {
  const a = ac();
  const t = a.currentTime + when;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(a.destination);
  for (const [mult, amp] of [[1, 1], [2.76, 0.4], [5.4, 0.2]]) {
    const o = a.createOscillator();
    const og = a.createGain();
    o.type = 'sine';
    o.frequency.value = freq * mult;
    og.gain.value = amp;
    o.connect(og).connect(g);
    o.start(t);
    o.stop(t + dur);
  }
}

export function playChime() {
  if (!enabled) return;
  try {
    bell(1318.5, 0);
    bell(1568, 0.12);
    bell(2093, 0.24, 1.6);
  } catch {
    /* audio not available */
  }
}

export function playTick() {
  if (!enabled) return;
  try {
    bell(1760, 0, 0.25, 0.08);
  } catch {
    /* ignore */
  }
}

export function playDoor() {
  if (!enabled) return;
  try {
    bell(880, 0, 0.5, 0.1);
    bell(1320, 0.08, 0.7, 0.08);
  } catch {
    /* ignore */
  }
}
