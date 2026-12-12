// Short weapon signatures, separate from generic hit/attack SFX.
// [waveform, start Hz, end Hz, offset seconds, duration seconds, peak]
export const COMBAT_CUES = Object.freeze({
  gear_multishot: [
    ['triangle', 420, 930, 0, 0.09, 0.17],
    ['triangle', 730, 1410, 0.055, 0.1, 0.15],
    ['triangle', 1050, 1620, 0.11, 0.11, 0.14],
  ],
  gear_pierce: [
    ['triangle', 1570, 510, 0, 0.23, 0.31],
    ['sine', 390, 145, 0, 0.15, 0.2],
  ],
  gear_frostorb: [
    ['sine', 1080, 1420, 0, 0.26, 0.24],
    ['triangle', 1840, 1170, 0.065, 0.24, 0.13],
  ],
  gear_meteorstorm: [
    ['sawtooth', 390, 59, 0, 0.26, 0.17],
    ['sine', 127, 43, 0.06, 0.27, 0.38],
  ],
  gear_boomerang: [
    ['triangle', 260, 840, 0, 0.14, 0.24],
    ['triangle', 890, 280, 0.115, 0.23, 0.25],
  ],
  gear_quake: [
    ['triangle', 128, 43, 0, 0.31, 0.46],
    ['sawtooth', 220, 67, 0.04, 0.16, 0.13],
  ],
  gear_rosebarrage: [
    ['square', 370, 92, 0, 0.085, 0.15],
    ['triangle', 220, 59, 0, 0.16, 0.39],
    ['sine', 2210, 1380, 0.09, 0.18, 0.15],
  ],
  gear_pawstorm: [
    ['triangle', 840, 440, 0, 0.09, 0.19],
    ['triangle', 1020, 550, 0.06, 0.1, 0.2],
    ['sine', 1320, 610, 0.12, 0.15, 0.21],
  ],
  gear_tigerdash: [
    ['sawtooth', 680, 167, 0, 0.15, 0.18],
    ['triangle', 276, 70, 0.095, 0.24, 0.3],
  ],
  awakening_twin_shield: [
    ['sine', 523, 660, 0, 0.25, 0.25],
    ['sine', 784, 988, 0.06, 0.32, 0.21],
    ['triangle', 1047, 1319, 0.12, 0.23, 0.13],
  ],
  awakening_frost_collapse: [
    ['sine', 1880, 840, 0, 0.26, 0.31],
    ['triangle', 1380, 425, 0.035, 0.27, 0.23],
    ['sine', 2910, 1300, 0.08, 0.14, 0.13],
  ],
  awakening_cat_impact: [
    ['triangle', 370, 90, 0, 0.25, 0.32],
    ['sawtooth', 293, 68, 0.03, 0.16, 0.12],
    ['sine', 1050, 470, 0.1, 0.17, 0.19],
  ],
  artillery_call: [
    ['triangle', 720, 910, 0, 0.105, 0.24],
    ['triangle', 995, 1230, 0.15, 0.13, 0.24],
    ['sine', 1250, 430, 0.28, 0.23, 0.19],
  ],
  artillery_impact: [
    ['triangle', 141, 38, 0, 0.37, 0.58],
    ['sawtooth', 330, 63, 0, 0.14, 0.21],
    ['sine', 480, 112, 0.065, 0.25, 0.18],
  ],
});

export function playCombatCue(context, bus, kind, volume, onEnd) {
  const spec = Object.hasOwn(COMBAT_CUES, kind) && COMBAT_CUES[kind];
  if (!spec) return;
  const start = context.currentTime,
    out = context.createGain(),
    parts = [];
  out.gain.value = volume;
  out.connect(bus);
  let left = spec.length,
    closed = false;
  const close = () => {
    if (!closed) {
      closed = true;
      out.disconnect();
      onEnd();
    }
  };
  for (const [wave, low, high, offset, duration, peak] of spec) {
    const t = start + offset,
      end = t + duration,
      osc = context.createOscillator(),
      gain = context.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(low, t);
    osc.frequency.exponentialRampToValueAtTime(high, end);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain);
    gain.connect(out);
    const part = {
      osc,
      finish() {
        if (part.ended) return;
        part.ended = true;
        osc.disconnect();
        gain.disconnect();
        if (!--left) close();
      },
    };
    parts.push(part);
    osc.onended = part.finish;
    osc.start(t);
    osc.stop(end + 0.01);
  }
  return () => {
    for (const part of parts)
      if (!part.ended) {
        part.osc.stop();
        part.finish();
      }
  };
}
