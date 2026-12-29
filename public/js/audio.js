/**
 * public/js/audio.js
 * Hiệu ứng âm thanh procedural bằng Web Audio API (không cần file mp3, chạy 100% offline).
 */
(function (root) {
  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (muted) return null;
    if (!ctx && (window.AudioContext || window.webkitAudioContext)) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, dur, type = 'sine', vol = 0.08, delay = 0, slideTo = null) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  root.AVT_AUDIO = {
    isMuted: () => muted,
    toggleMute: () => {
      muted = !muted;
      return muted;
    },
    plant: () => tone(320, 0.11, 'triangle', 0.08, 0, 480),
    water: () => {
      tone(520, 0.08, 'sine', 0.05, 0, 310);
      tone(640, 0.09, 'sine', 0.05, 0.05, 380);
    },
    harvest: () => {
      tone(523, 0.09, 'triangle', 0.08, 0);
      tone(659, 0.09, 'triangle', 0.08, 0.07);
      tone(784, 0.14, 'triangle', 0.09, 0.14);
    },
    coin: () => {
      tone(988, 0.08, 'sine', 0.07, 0);
      tone(1319, 0.16, 'sine', 0.07, 0.06);
    },
    trade: () => {
      tone(440, 0.07, 'sine', 0.06, 0);
      tone(660, 0.11, 'sine', 0.07, 0.05);
    },
    cook: () => {
      tone(290, 0.09, 'sawtooth', 0.03, 0, 380);
      tone(587, 0.14, 'triangle', 0.07, 0.12);
    },
    burn: () => {
      tone(220, 0.14, 'sawtooth', 0.04, 0, 120);
      tone(880, 0.16, 'sine', 0.06, 0.08);
    },
    tick: () => tone(740, 0.03, 'square', 0.025),
    win: () => {
      tone(523, 0.1, 'triangle', 0.08, 0);
      tone(659, 0.1, 'triangle', 0.08, 0.08);
      tone(784, 0.1, 'triangle', 0.08, 0.16);
      tone(1047, 0.24, 'triangle', 0.09, 0.24);
    },
    splash: () => tone(420, 0.16, 'sine', 0.06, 0, 140),
    error: () => tone(190, 0.16, 'sawtooth', 0.05, 0, 145)
  };
})(window);
