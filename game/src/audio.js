// WebAudio でその場に合成する小さな音: エンジンの唸り、リング通過のチャイム、
// 着陸の衝撃音、失速警告のビープ。音声ファイルは持たない。
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;

  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 240;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    return true;
  }

  function beep(freq, seconds, type = 'sine', volume = 0.16, when = 0) {
    if (!ensure()) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, ctx.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + seconds);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') void ctx.resume();
    },
    engine(throttle, speed) {
      if (!ctx || !engineOsc) return;
      const load = 0.25 + throttle * 0.75;
      engineOsc.frequency.value = 42 + load * 68 + speed * 0.22;
      engineFilter.frequency.value = 180 + load * 420;
      engineGain.gain.value = 0.015 + throttle * 0.05;
    },
    ringChime() {
      beep(880, 0.16, 'sine', 0.18);
      beep(1318, 0.28, 'sine', 0.16, 0.09);
    },
    touchdown() {
      beep(72, 0.22, 'triangle', 0.3);
    },
    crash() {
      beep(48, 0.6, 'sawtooth', 0.3);
      beep(36, 0.8, 'square', 0.2, 0.05);
    },
    stallWarn() {
      beep(1175, 0.09, 'square', 0.07);
    },
    click() {
      beep(660, 0.05, 'sine', 0.08);
    },
  };
}
