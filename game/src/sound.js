// Tiny sound effects with WebAudio, created lazily on the first user gesture and guarded so a
// missing or blocked AudioContext never breaks the game. No sound files: every effect is a short
// oscillator or noise burst built in code.
let context = null;

function audio() {
  if (context) return context;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    context = new AC();
  } catch {
    return null;
  }
  return context;
}

function tone(freq, dur, type, gain) {
  const ac = audio();
  if (!ac) return;
  try {
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain || 0.12, ac.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    osc.connect(amp);
    amp.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur);
  } catch {
    // Sound is garnish: never let it break play.
  }
}

export function playKick() {
  tone(140, 0.09, 'triangle', 0.16);
}

export function playPass() {
  tone(440, 0.06, 'sine', 0.1);
}

export function playGoal() {
  tone(523, 0.16, 'sine', 0.14);
  setTimeout(() => tone(784, 0.28, 'sine', 0.14), 140);
}

export function playClick() {
  tone(660, 0.06, 'sine', 0.08);
}
