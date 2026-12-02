/* =========================================================
   XO Studio — Web Audio Synthesized Tactile Sound Engine
   Zero external audio files required.
   ========================================================= */
window.XOStudio = window.XOStudio || {};

(function (ns) {
  let ctx = null;
  let enabled = true;

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, duration, type, volume, delay) {
    if (!enabled) return;
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime + (delay || 0);
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume || 0.12, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  ns.Sound = {
    setEnabled(val) {
      enabled = Boolean(val);
    },
    isEnabled() {
      return enabled;
    },
    placeX() {
      playTone(520, 0.1, 'triangle', 0.13, 0);
      playTone(680, 0.08, 'sine', 0.08, 0.03);
    },
    placeO() {
      playTone(410, 0.11, 'sine', 0.13, 0);
      playTone(550, 0.09, 'triangle', 0.08, 0.03);
    },
    win() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        playTone(f, 0.22, 'triangle', 0.13, i * 0.085);
      });
    },
    draw() {
      playTone(392, 0.16, 'sine', 0.1, 0);
      playTone(349.23, 0.22, 'sine', 0.1, 0.14);
    },
    hint() {
      playTone(880, 0.1, 'sine', 0.09, 0);
      playTone(1174.66, 0.14, 'sine', 0.09, 0.07);
    },
    click() {
      playTone(620, 0.05, 'sine', 0.06, 0);
    }
  };
})(window.XOStudio);
