// audio.js — all sound is synthesized with WebAudio oscillators.
// No audio files: a kick thump, a referee whistle, a goal cheer swell
// and a click, each built from a few oscillators and gain envelopes.

export function createAudio() {
  let ctx = null;
  let muted = false;
  const audio = {
    unlock() {
      if (!ctx) {
        try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
      }
      if (ctx && ctx.state === 'suspended') ctx.resume();
    },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
  };

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  audio.kick = () => { tone(150, 0.09, 'sine', 0.5, 0, 55); tone(900, 0.03, 'square', 0.12); };
  audio.pass = () => { tone(420, 0.06, 'triangle', 0.22, 0, 640); };
  audio.whistle = (blasts = 1) => {
    for (let i = 0; i < blasts; i++) {
      tone(2350, 0.22, 'square', 0.10, i * 0.28);
      tone(2480, 0.22, 'square', 0.07, i * 0.28);
    }
  };
  audio.goalCheer = () => {
    // crowd swell: a rising cluster of detuned saws + a happy arpeggio
    for (let i = 0; i < 5; i++) tone(520 + i * 37, 0.9, 'sawtooth', 0.045, i * 0.07, 700 + i * 40);
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.16, 0.1 + i * 0.09));
  };
  audio.click = () => { tone(700, 0.05, 'triangle', 0.15); };
  audio.fullTime = () => { audio.whistle(3); };
  return audio;
}
