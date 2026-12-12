// Short deterministic accents. No samples, timers or game/random state are consumed.
export const SKILL_VOICES = Object.freeze({
  legend_pierce: ['triangle', 1240, 360, 0.15, 0.16],
  legend_meteorstorm: ['sine', 620, 1240, 0.24, 0.18],
  legend_quake: ['sawtooth', 130, 32, 0.18, 0.17],
  legend_rosebarrage: ['triangle', 750, 170, 0.12, 0.17],
  legend_tigerdash: ['triangle', 310, 60, 0.16, 0.21],
  wind: ['sine', 880, 320, 0.14, 0.16],
  hawk: ['triangle', 1400, 180, 0.2, 0.25],
  flame: ['sawtooth', 150, 45, 0.26, 0.13],
  frost: ['sine', 1800, 700, 0.24, 0.17],
  paladin: ['sine', 520, 1040, 0.32, 0.23],
  berserk: ['sawtooth', 240, 65, 0.16, 0.16],
  duel: ['triangle', 420, 80, 0.1, 0.2],
  thorn: ['sawtooth', 180, 38, 0.25, 0.2],
  tiger: ['triangle', 210, 55, 0.13, 0.27],
});
export function skillVoice(context, destination, kind, onEnd = () => {}) {
  const spec = SKILL_VOICES[kind];
  if (!spec) return null;
  const [type, from, to, duration, volume] = spec,
    t = context.currentTime,
    o = context.createOscillator(),
    g = context.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + duration);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(volume, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  o.connect(g);
  g.connect(destination);
  let ended = false;
  const clean = () => {
    if (ended) return;
    ended = true;
    o.disconnect();
    g.disconnect();
    onEnd();
  };
  o.onended = clean;
  o.start(t);
  o.stop(t + duration + 0.015);
  return () => {
    if (!ended) {
      try {
        o.stop();
      } finally {
        clean();
      }
    }
  };
}
