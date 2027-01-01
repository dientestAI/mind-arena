/**
 * MIND ARENA — Web Audio Synthesizer Module
 * Tạo hiệu ứng âm thanh hiện đại, êm tai bằng Web Audio API (không dùng file MP3 ngoài).
 * Đồng bộ trạng thái tắt tiếng với MindArenaStorage nếu đã nạp.
 *
 * API chính:
 *   MindArenaAudio.playClick()
 *   MindArenaAudio.playMove()
 *   MindArenaAudio.playWin()
 *   MindArenaAudio.playLose()
 *   MindArenaAudio.playMatch(comboStep)
 *   MindArenaAudio.toggleMute()
 */
(function (global) {
  'use strict';

  var AudioCtx = global.AudioContext || global.webkitAudioContext;
  var ctx = null;
  var masterGain = null;
  var compressor = null;
  var localMuted = false;

  function readMuted() {
    if (global.MindArenaStorage && typeof global.MindArenaStorage.isMuted === 'function') {
      return global.MindArenaStorage.isMuted();
    }
    return localMuted;
  }

  function writeMuted(muted) {
    var next = Boolean(muted);
    localMuted = next;
    if (global.MindArenaStorage && typeof global.MindArenaStorage.setMuted === 'function') {
      global.MindArenaStorage.setMuted(next);
    } else {
      try {
        global.dispatchEvent(new CustomEvent('mindarena:mutechange', { detail: { muted: next } }));
      } catch (err) {
        // Ignore
      }
    }
    if (masterGain && ctx) {
      var now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(next ? 0 : 0.6, now, 0.02);
    }
    return next;
  }

  function ensureContext() {
    if (!AudioCtx) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtx();
        compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-16, ctx.currentTime);
        compressor.knee.setValueAtTime(18, ctx.currentTime);
        compressor.ratio.setValueAtTime(4, ctx.currentTime);
        compressor.attack.setValueAtTime(0.005, ctx.currentTime);
        compressor.release.setValueAtTime(0.18, ctx.currentTime);

        masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(readMuted() ? 0 : 0.6, ctx.currentTime);

        masterGain.connect(compressor);
        compressor.connect(ctx.destination);
      } catch (err) {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      var resumePromise = ctx.resume();
      if (resumePromise && typeof resumePromise.catch === 'function') {
        resumePromise.catch(function () {});
      }
    }
    return ctx;
  }

  /** Helper phát một nốt tổng hợp mượt mà với envelope không gây tiếng "bụp". */
  function playTone(audioCtx, opts) {
    var start = opts.startTime;
    var duration = opts.duration;
    var osc = audioCtx.createOscillator();
    var gain = audioCtx.createGain();
    var outputNode = gain;

    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq, start);
    if (opts.endFreq && opts.endFreq !== opts.freq) {
      if (opts.slideType === 'linear') {
        osc.frequency.linearRampToValueAtTime(opts.endFreq, start + duration);
      } else {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), start + duration);
      }
    }

    if (opts.filterFreq) {
      var filter = audioCtx.createBiquadFilter();
      filter.type = opts.filterType || 'lowpass';
      filter.frequency.setValueAtTime(opts.filterFreq, start);
      if (opts.filterEndFreq) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(80, opts.filterEndFreq), start + duration);
      }
      filter.Q.setValueAtTime(opts.filterQ || 0.9, start);
      gain.connect(filter);
      outputNode = filter;
    }

    var peak = opts.gain || 0.16;
    var attack = Math.min(opts.attack || 0.008, duration * 0.4);
    var hold = opts.hold || 0;

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + attack);
    if (hold > 0) {
      gain.gain.setValueAtTime(peak, start + attack + hold);
    }
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    outputNode.connect(masterGain);

    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  function readyToPlay() {
    if (readMuted()) return null;
    var audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return null;
    if (masterGain.gain.value < 0.01) {
      masterGain.gain.setValueAtTime(0.6, audioCtx.currentTime);
    }
    return audioCtx;
  }

  var MindArenaAudio = {
    /** Đánh thức AudioContext sau thao tác đầu tiên của người dùng. */
    unlock: function () {
      return Boolean(ensureContext());
    },

    isMuted: function () {
      return readMuted();
    },

    setMuted: function (muted) {
      return writeMuted(muted);
    },

    toggleMute: function () {
      var next = !readMuted();
      writeMuted(next);
      if (!next) {
        this.playClick();
      }
      return next;
    },

    /** Âm tick nhẹ khi rê chuột qua thẻ (chỉ phát khi AudioContext đã sẵn sàng). */
    playHover: function () {
      if (readMuted() || !ctx || ctx.state !== 'running' || !masterGain) return;
      var now = ctx.currentTime;
      playTone(ctx, {
        type: 'sine',
        freq: 920,
        endFreq: 1080,
        startTime: now,
        duration: 0.035,
        attack: 0.005,
        gain: 0.024
      });
    },

    /** Âm click giao diện gọn, êm, hiện đại. */
    playClick: function () {
      var audioCtx = readyToPlay();
      if (!audioCtx) return;
      var now = audioCtx.currentTime;

      playTone(audioCtx, {
        type: 'sine',
        freq: 640,
        endFreq: 340,
        startTime: now,
        duration: 0.06,
        attack: 0.004,
        gain: 0.14
      });
      playTone(audioCtx, {
        type: 'triangle',
        freq: 1280,
        endFreq: 960,
        startTime: now,
        duration: 0.035,
        attack: 0.003,
        gain: 0.045,
        filterFreq: 2600
      });
    },

    /** Âm đặt quân / di chuyển ô mượt như gỗ/thủy tinh. */
    playMove: function () {
      var audioCtx = readyToPlay();
      if (!audioCtx) return;
      var now = audioCtx.currentTime;

      playTone(audioCtx, {
        type: 'sine',
        freq: 295,
        endFreq: 145,
        startTime: now,
        duration: 0.085,
        attack: 0.004,
        gain: 0.2
      });
      playTone(audioCtx, {
        type: 'triangle',
        freq: 520,
        endFreq: 260,
        startTime: now + 0.004,
        duration: 0.055,
        attack: 0.004,
        gain: 0.065,
        filterFreq: 1800
      });
    },

    /**
     * Âm ghép cặp / ghi điểm trong trẻo (hỗ trợ comboStep từ 0..6 để tăng cao độ).
     */
    playMatch: function (comboStep) {
      var audioCtx = readyToPlay();
      if (!audioCtx) return;
      var now = audioCtx.currentTime;

      // Ngũ cung trưởng sáng: C5, D5, E5, G5, A5, C6, D6
      var scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
      var idx = Math.max(0, Math.min(scale.length - 1, Math.floor(Number(comboStep) || 0)));
      var baseFreq = scale[idx];
      var fifthFreq = baseFreq * 1.498;

      playTone(audioCtx, {
        type: 'sine',
        freq: baseFreq,
        startTime: now,
        duration: 0.34,
        attack: 0.008,
        gain: 0.16
      });
      playTone(audioCtx, {
        type: 'triangle',
        freq: fifthFreq,
        startTime: now + 0.055,
        duration: 0.42,
        attack: 0.01,
        gain: 0.09,
        filterFreq: 3200
      });
      playTone(audioCtx, {
        type: 'sine',
        freq: baseFreq * 2,
        startTime: now + 0.06,
        duration: 0.38,
        attack: 0.012,
        gain: 0.045
      });
    },

    /** Âm chiến thắng hân hoan dạng arpeggio hợp âm trưởng 9 êm tai. */
    playWin: function () {
      var audioCtx = readyToPlay();
      if (!audioCtx) return;
      var now = audioCtx.currentTime;
      var notes = [523.25, 659.25, 783.99, 987.77, 1174.66]; // C5 - E5 - G5 - B5 - D6

      for (var i = 0; i < notes.length; i++) {
        var t = now + i * 0.075;
        var isLast = i === notes.length - 1;
        playTone(audioCtx, {
          type: 'sine',
          freq: notes[i],
          startTime: t,
          duration: isLast ? 0.78 : 0.42,
          attack: 0.012,
          gain: isLast ? 0.15 : 0.12
        });
        playTone(audioCtx, {
          type: 'triangle',
          freq: notes[i] * 0.5,
          startTime: t,
          duration: isLast ? 0.85 : 0.38,
          attack: 0.015,
          gain: isLast ? 0.07 : 0.045,
          filterFreq: 2000
        });
      }
      // Hơi ấm nền hợp âm cuối
      playTone(audioCtx, {
        type: 'sine',
        freq: 783.99,
        startTime: now + 0.30,
        duration: 0.82,
        attack: 0.04,
        gain: 0.065
      });
    },

    /** Âm báo nhẹ khi lật sai / ghép không khớp (ngắn, êm, không gắt). */
    playMismatch: function () {
      var audioCtx = readyToPlay();
      if (!audioCtx) return;
      var now = audioCtx.currentTime;

      playTone(audioCtx, {
        type: 'triangle',
        freq: 240,
        endFreq: 190,
        startTime: now,
        duration: 0.11,
        attack: 0.008,
        gain: 0.11,
        filterFreq: 880
      });
      playTone(audioCtx, {
        type: 'triangle',
        freq: 195,
        endFreq: 150,
        startTime: now + 0.085,
        duration: 0.14,
        attack: 0.008,
        gain: 0.095,
        filterFreq: 720
      });
    },

    /** Âm thua nhẹ nhàng, thư thái (tránh tiếng rè khó chịu). */
    playLose: function () {
      var audioCtx = readyToPlay();
      if (!audioCtx) return;
      var now = audioCtx.currentTime;
      var notes = [392.0, 349.23, 311.13, 261.63]; // G4 - F4 - Eb4 - C4

      for (var i = 0; i < notes.length; i++) {
        var t = now + i * 0.12;
        var isLast = i === notes.length - 1;
        playTone(audioCtx, {
          type: 'triangle',
          freq: notes[i],
          endFreq: isLast ? notes[i] * 0.96 : notes[i],
          startTime: t,
          duration: isLast ? 0.65 : 0.34,
          attack: 0.018,
          gain: isLast ? 0.13 : 0.10,
          filterFreq: 1100,
          filterEndFreq: 480
        });
      }
    }
  };

  // Đồng bộ gain nếu tab khác hoặc storage thay đổi mute
  global.addEventListener('mindarena:mutechange', function (event) {
    var muted = Boolean(event.detail && event.detail.muted);
    localMuted = muted;
    if (masterGain && ctx) {
      var now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.6, now, 0.02);
    }
  });

  // Expose gọn gàng qua namespace MindArenaAudio
  global.MindArenaAudio = MindArenaAudio;
})(window);
