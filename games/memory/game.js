/**
 * MIND ARENA — Lật Thẻ Trí Nhớ 3D Controller
 * - 12 biểu tượng SVG phát sáng sắc nét (kim cương, sấm sét, tên lửa, não bộ, vương miện...)
 * - 3 mức độ: Dễ (4x3 = 6 cặp), Trung bình (4x4 = 8 cặp), Khó (6x4 = 12 cặp)
 * - Đếm lượt lật (Moves), đồng hồ đếm giờ bắt đầu ở lần lật đầu tiên
 * - Rung nhẹ khi lật sai, lóe sáng + shimmer + combo khi ghép đúng
 * - Lưu kỷ lục thời gian nhanh nhất vào MindArenaStorage (mode: 'min')
 *   và lưu riêng kỷ lục theo từng mức độ.
 */
(function () {
  'use strict';

  var GAME_ID = 'memory';
  var MODE_BEST_KEY = 'mind_arena_memory_best_v1';

  var MODES = {
    easy:   { id: 'easy',   label: 'Dễ',         gridLabel: '4×3', pairs: 6,  gridClass: 'mem-grid--easy' },
    medium: { id: 'medium', label: 'Trung bình', gridLabel: '4×4', pairs: 8,  gridClass: 'mem-grid--medium' },
    hard:   { id: 'hard',   label: 'Khó',        gridLabel: '6×4', pairs: 12, gridClass: 'mem-grid--hard' }
  };

  // 12 icon SVG phát sáng độc đáo, nét gọn rõ ở mọi kích thước thẻ
  var ICON_DECK = [
    {
      id: 'diamond',
      name: 'Kim cương',
      color: '#22d3ee',
      rgb: '34, 211, 238',
      svg: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
           '<polygon points="12 10 36 10 43 20 24 41 5 20" fill="currentColor" fill-opacity="0.18"/>' +
           '<line x1="5" y1="20" x2="43" y2="20"/>' +
           '<polyline points="16 10 24 20 32 10"/>' +
           '<polyline points="15 20 24 41 33 20"/></svg>'
    },
    {
      id: 'bolt',
      name: 'Sấm sét',
      color: '#facc15',
      rgb: '250, 204, 21',
      svg: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
           '<polygon points="27 5 10 26 23 26 20 43 38 21 25 21 27 5" fill="currentColor" fill-opacity="0.22"/></svg>'
    },
    {
      id: 'rocket',
      name: 'Tên lửa',
      color: '#fb923c',
      rgb: '251, 146, 60',
      svg: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">' +
           '<path d="M24 6C31 11 35 19 35 29L29 35H19L13 29C13 19 17 11 24 6Z" fill="currentColor" fill-opacity="0.18"/>' +
           '<circle cx="24" cy="21" r="4.2" fill="currentColor" fill-opacity="0.32"/>' +
           '<path d="M13 24L7 31L13 33"/>' +
           '<path d="M35 24L41 31L35 33"/>' +
           '<path d="M20 39L24 44L28 39"/></svg>'
    },
    {
      id: 'brain',
      name: 'Não bộ',
      color: '#f472b6',
      rgb: '244, 114, 182',
      svg: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">' +
           '<path d="M24 11V39" />' +
           '<path d="M24 13C24 9.5 20.8 7 17.5 8C14.8 8.8 13.5 11.4 13.8 14C10.5 14.8 8.5 17.8 9.2 21.1C9.5 22.8 10.6 24.1 12 24.9C10 26.5 9.2 29.5 10.5 32.1C11.7 34.4 14.1 35.6 16.5 35.3C17.2 38.2 20.8 40 24 38" fill="currentColor" fill-opacity="0.16"/>' +
           '<path d="M24 13C24 9.5 27.2 7 30.5 8C33.2 8.8 34.5 11.4 34.2 14C37.5 14.8 39.5 17.8 38.8 21.1C38.5 22.8 37.4 24.1 36 24.9C38 26.5 38.8 29.5 37.5 32.1C36.3 34.4 33.9 35.6 31.5 35.3C30.8 38.2 27.2 40 24 38" fill="currentColor" fill-opacity="0.16"/>' +
           '<path d="M18 19C16 20 15.5 22 16.5 23.5"/>' +
           '<path d="M30 19C32 20 32.5 22 31.5 23.5"/>' +
           '<path d="M19 29C17 29.2 16 30.6 16.2 32"/>' +
           '<path d="M29 29C31 29.2 32 30.6 31.8 32"/></svg>'
    },
    {
      id: 'crown',
      name: 'Vương miện',
      color: '#fbbf24',
      rgb: '251, 191, 36',
      svg: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
           '<path d="M8 34L6 15L16.5 24L24 11L31.5 24L42 15L40 34H8Z" fill="currentColor" fill-opacity="0.22"/>' +
           '<line x1="9" y1="39" x2="39" y2="39"/>' +
           '<circle cx="24" cy="28" r="2.2" fill="currentColor"/></svg>'
    },
    {
      id: 'star',
      name: 'Tinh tú',
      color: '#34d399',
      rgb: '52, 211, 153',
      svg: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">' +
           '<path d="M24 5L29.5 18.5L43 24L29.5 29.5L24 43L18.5 29.5L5 24L18.5 18.5L24 5Z" fill="currentColor" fill-opacity="0.2"/>' +
           '<circle cx="24" cy="24" r="3.4" fill="currentColor"/></svg>'
    },
    {
      id: 'heart',
      name: 'Trái tim',
      color: '#fb7185',
      rgb: '251, 113, 133',
      svg: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
           '<path d="M24 40C24 40 7 29.5 7 17.8C7 12.6 11 9 15.8 9C19 9 21.9 10.6 24 13.4C26.1 10.6 29 9 32.2 9C37 9 41 12.6 41 17.8C41 29.5 24 40 24 40Z" fill="currentColor" fill-opacity="0.2"/></svg>'
    },
    {
      id: 'moon',
      name: 'Mặt trăng',
      color: '#a5b4fc',
      rgb: '165, 180, 252',
      svg: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
           '<path d="M35.5 29.5A14.5 14.5 0 1 1 19 9.5A11.5 11.5 0 0 0 35.5 29.5Z" fill="currentColor" fill-opacity="0.2"/>' +
           '<path d="M34 11V17M31 14H37" stroke-width="2.2"/></svg>'
    },
    {
      id: 'flame',
      name: 'Ngọn lửa',
      color: '#f87171',
      rgb: '248, 113, 113',
      svg: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
           '<path d="M25 6C26 14 37 19 37 29.5C37 36.8 31.2 42 24 42C16.8 42 11 36.8 11 29.5C11 24.5 13.8 20.5 17 18C17.2 21.5 19 23.5 20.5 23.5C20 16.5 21 10.5 25 6Z" fill="currentColor" fill-opacity="0.2"/>' +
           '<path d="M24 37C27 37 29.5 34.8 29.5 31.8C29.5 28.5 26 26.8 24.8 24C22.2 26.5 19.5 28.5 19.5 31.8C19.5 34.8 21.3 37 24 37Z" fill="currentColor" fill-opacity="0.3"/></svg>'
    },
    {
      id: 'compass',
      name: 'La bàn',
      color: '#38bdf8',
      rgb: '56, 189, 248',
      svg: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
           '<circle cx="24" cy="24" r="16.5" fill="currentColor" fill-opacity="0.14"/>' +
           '<polygon points="31 17 26.8 26.8 17 31 21.2 21.2 31 17" fill="currentColor" fill-opacity="0.35"/>' +
           '<circle cx="24" cy="24" r="1.8" fill="currentColor"/></svg>'
    },
    {
      id: 'key',
      name: 'Chìa khóa',
      color: '#a3e635',
      rgb: '163, 230, 53',
      svg: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
           '<circle cx="17" cy="24" r="8" fill="currentColor" fill-opacity="0.18"/>' +
           '<circle cx="17" cy="24" r="2.2" fill="currentColor"/>' +
           '<line x1="25" y1="24" x2="41" y2="24"/>' +
           '<line x1="35" y1="24" x2="35" y2="31"/>' +
           '<line x1="40" y1="24" x2="40" y2="29"/></svg>'
    },
    {
      id: 'atom',
      name: 'Nguyên tử',
      color: '#c084fc',
      rgb: '192, 132, 252',
      svg: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
           '<ellipse cx="24" cy="24" rx="18" ry="7.2" transform="rotate(30 24 24)"/>' +
           '<ellipse cx="24" cy="24" rx="18" ry="7.2" transform="rotate(-30 24 24)"/>' +
           '<ellipse cx="24" cy="24" rx="7.2" ry="18"/>' +
           '<circle cx="24" cy="24" r="3.2" fill="currentColor"/></svg>'
    }
  ];

  var SVG_BACK_MARK =
    '<svg class="mem-card__back-mark" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">' +
      '<polygon points="20 4 36 20 20 36 4 20"/>' +
      '<polygon points="20 11 29 20 20 29 11 20"/>' +
      '<circle cx="20" cy="20" r="2.3" fill="currentColor"/>' +
    '</svg>';

  var SVG_CHECK =
    '<svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<polyline points="3 8.5 6.5 12 13 4.5"/>' +
    '</svg>';

  // ---------- Dependencies ----------
  var AudioFX = window.MindArenaAudio;
  var Storage = window.MindArenaStorage;
  var Online = window.MindArenaOnline;
  var EM = window.MindArenaEmotions;
  var elMemMascot = document.getElementById('mem-mascot');

  // ---------- State ----------
  var state = {
    mode: 'medium',        // 'easy' | 'medium' | 'hard'
    cards: [],             // [{ index, pairId, icon, el, matched, flipped }]
    flipped: [],           // tối đa 2 thẻ đang mở
    moves: 0,
    matchedPairs: 0,
    totalPairs: 8,
    combo: 0,
    started: false,
    finished: false,
    busy: false,
    elapsedSec: 0,
    timerStartMs: 0,
    timerAccumulatedMs: 0,
    timerIntervalId: null,
    pendingTimers: [],
    // Online Race state
    isOnline: false,
    roomCode: '',
    roomData: null,
    onlineSeq: -1,
    onlineUnsub: null,
    deckSeed: 0
  };

  // ---------- DOM Refs ----------
  var elGrid = document.getElementById('mem-grid');
  var elMoves = document.getElementById('mem-moves');
  var elTimer = document.getElementById('mem-timer');
  var elPairs = document.getElementById('mem-pairs');
  var elBest = document.getElementById('mem-best');
  var elProgress = document.getElementById('mem-progress-fill');
  var elCombo = document.getElementById('mem-combo-toast');
  var elRestart = document.getElementById('mem-restart');

  var elRecordEasy = document.getElementById('record-easy');
  var elRecordMedium = document.getElementById('record-medium');
  var elRecordHard = document.getElementById('record-hard');

  var elOverlay = document.getElementById('mem-overlay');
  var elModalBadge = document.getElementById('mem-modal-badge');
  var elModalTitle = document.getElementById('mem-modal-title');
  var elModalSub = document.getElementById('mem-modal-sub');
  var elModalTime = document.getElementById('mem-modal-time');
  var elModalMoves = document.getElementById('mem-modal-moves');
  var elModalAccuracy = document.getElementById('mem-modal-accuracy');
  var elModalBest = document.getElementById('mem-modal-best');
  var elModalWins = document.getElementById('mem-modal-wins');
  var elModalInspect = document.getElementById('mem-modal-inspect');
  var elModalReplay = document.getElementById('mem-modal-replay');

  var elConfetti = document.getElementById('confetti-canvas');
  var elModeSolo = document.getElementById('mem-mode-solo');
  var elModeOnline = document.getElementById('mem-mode-online');
  var elRoomStrip = document.getElementById('mem-room-strip');
  var elRoomCode = document.getElementById('mem-room-code');
  var elRoomStatus = document.getElementById('mem-room-status');
  var elStartOnline = document.getElementById('mem-start-online');
  var elCopyInvite = document.getElementById('mem-copy-invite');
  var elLeaveRoom = document.getElementById('mem-leave-room');
  var elRoomPlayers = document.getElementById('mem-room-players');

  // ---------- Per-Mode Best Time Storage ----------
  function readModeBests() {
    try {
      var raw = window.localStorage.getItem(MODE_BEST_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return {
        easy: Number(parsed.easy) > 0 ? Number(parsed.easy) : 0,
        medium: Number(parsed.medium) > 0 ? Number(parsed.medium) : 0,
        hard: Number(parsed.hard) > 0 ? Number(parsed.hard) : 0
      };
    } catch (err) {
      return { easy: 0, medium: 0, hard: 0 };
    }
  }

  function saveModeBest(mode, seconds) {
    var bests = readModeBests();
    var prev = bests[mode] || 0;
    var updated = false;
    if (seconds > 0 && (prev === 0 || seconds < prev)) {
      bests[mode] = seconds;
      updated = true;
      try {
        window.localStorage.setItem(MODE_BEST_KEY, JSON.stringify(bests));
      } catch (err) {
        // Ignore storage error
      }
    }
    return { updated: updated, best: bests[mode] || 0 };
  }

  // ---------- Helpers ----------
  function formatTime(totalSeconds) {
    var sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    var mins = Math.floor(sec / 60);
    var rem = sec % 60;
    return String(mins).padStart(2, '0') + ':' + String(rem).padStart(2, '0');
  }

  function seededShuffle(array, seed) {
    var a = seed >>> 0;
    function rand() {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    var arr = array.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function shuffle(array) {
    var arr = array.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function schedule(fn, ms) {
    var id = setTimeout(function () {
      var idx = state.pendingTimers.indexOf(id);
      if (idx !== -1) state.pendingTimers.splice(idx, 1);
      fn();
    }, ms);
    state.pendingTimers.push(id);
    return id;
  }

  function clearPendingTimers() {
    while (state.pendingTimers.length > 0) {
      clearTimeout(state.pendingTimers.pop());
    }
  }

  // ---------- Confetti Engine ----------
  var confettiParticles = [];
  var confettiRafId = null;

  function stopConfetti() {
    if (confettiRafId !== null) {
      cancelAnimationFrame(confettiRafId);
      confettiRafId = null;
    }
    confettiParticles = [];
    if (elConfetti) {
      var ctx = elConfetti.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  function launchConfetti() {
    if (!elConfetti) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = window.innerWidth;
    var h = window.innerHeight;
    elConfetti.width = Math.floor(w * dpr);
    elConfetti.height = Math.floor(h * dpr);
    var ctx = elConfetti.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    stopConfetti();
    var colors = ['#34d399', '#22d3ee', '#a5b4fc', '#f472b6', '#fbbf24', '#ffffff'];
    for (var i = 0; i < 125; i++) {
      var side = i % 2 === 0;
      confettiParticles.push({
        x: side ? w * 0.2 : w * 0.8,
        y: h * 0.65,
        vx: (side ? 1 : -1) * (2.6 + Math.random() * 6.8) + (Math.random() - 0.5) * 2.5,
        vy: -(9.5 + Math.random() * 7.8),
        size: 5 + Math.random() * 6,
        ratio: 0.45 + Math.random() * 0.55,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.26,
        sway: Math.random() * Math.PI * 2,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 1,
        decay: 0.0044 + Math.random() * 0.0036
      });
    }

    var last = performance.now();
    function tick(now) {
      var dt = Math.min(2.2, (now - last) / 16.67);
      last = now;
      ctx.clearRect(0, 0, w, h);

      var alive = 0;
      for (var i = 0; i < confettiParticles.length; i++) {
        var p = confettiParticles[i];
        if (p.life <= 0 || p.y > h + 30) continue;
        alive++;
        p.vy += 0.21 * dt;
        p.vx *= Math.pow(0.988, dt);
        p.x += (p.vx + Math.sin(now * 0.005 + p.sway) * 0.8) * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
        p.life -= p.decay * dt;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.25));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -(p.size * p.ratio) / 2, p.size, p.size * p.ratio);
        ctx.restore();
      }
      if (alive > 0) confettiRafId = requestAnimationFrame(tick);
      else stopConfetti();
    }
    confettiRafId = requestAnimationFrame(tick);
  }

  // ---------- Timer ----------
  function stopTimer() {
    if (state.timerIntervalId !== null) {
      clearInterval(state.timerIntervalId);
      state.timerIntervalId = null;
    }
  }

  function getElapsedMs() {
    if (!state.started) return 0;
    if (state.finished || state.timerIntervalId === null) {
      return state.timerAccumulatedMs;
    }
    return state.timerAccumulatedMs + (Date.now() - state.timerStartMs);
  }

  function startTimer() {
    if (state.started && state.timerIntervalId !== null) return;
    if (!state.started) {
      state.started = true;
      state.timerAccumulatedMs = 0;
    }
    state.timerStartMs = Date.now();
    stopTimer();
    state.timerIntervalId = setInterval(function () {
      state.elapsedSec = Math.floor(getElapsedMs() / 1000);
      elTimer.textContent = formatTime(state.elapsedSec);
    }, 200);
  }

  function pauseTimer() {
    if (!state.started || state.finished || state.timerIntervalId === null) return;
    state.timerAccumulatedMs += Date.now() - state.timerStartMs;
    stopTimer();
  }

  // ---------- UI Sync ----------
  function renderRecords() {
    var modeBests = readModeBests();
    elRecordEasy.textContent = modeBests.easy > 0 ? formatTime(modeBests.easy) : '—';
    elRecordMedium.textContent = modeBests.medium > 0 ? formatTime(modeBests.medium) : '—';
    elRecordHard.textContent = modeBests.hard > 0 ? formatTime(modeBests.hard) : '—';

    var currentBest = modeBests[state.mode];
    elBest.textContent = currentBest > 0 ? formatTime(currentBest) : '—';

    document.querySelectorAll('[data-record-chip]').forEach(function (chip) {
      chip.classList.toggle('is-current', chip.getAttribute('data-record-chip') === state.mode);
    });
  }

  function updateHUD() {
    elMoves.textContent = String(state.moves);
    elTimer.textContent = formatTime(state.elapsedSec);
    elPairs.textContent = state.matchedPairs + ' / ' + state.totalPairs;

    var ratio = state.totalPairs > 0 ? state.matchedPairs / state.totalPairs : 0;
    elProgress.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';

    document.querySelectorAll('[data-diff]').forEach(function (btn) {
      var active = btn.getAttribute('data-diff') === state.mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    renderRecords();
  }

  function spawnCardMatchSparks(cardEl, color) {
    if (!cardEl || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    var rect = cardEl.getBoundingClientRect();
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height / 2;
    for (var i = 0; i < 14; i++) {
      var dot = document.createElement('span');
      var ang = Math.random() * Math.PI * 2;
      var dist = 34 + Math.random() * 58;
      var sz = 5 + Math.random() * 4;
      dot.style.cssText =
        'position:fixed;left:' + cx + 'px;top:' + cy + 'px;width:' + sz + 'px;height:' + sz + 'px;' +
        'border-radius:50%;background:' + (i % 3 === 0 ? '#ffffff' : color) + ';' +
        'box-shadow:0 0 12px ' + color + ';pointer-events:none;z-index:65;' +
        'transition:transform 0.56s cubic-bezier(0.16,1,0.3,1),opacity 0.56s ease;';
      document.body.appendChild(dot);
      (function (el, dx, dy) {
        requestAnimationFrame(function () {
          el.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) scale(0.1)';
          el.style.opacity = '0';
        });
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 600);
      })(dot, Math.cos(ang) * dist, Math.sin(ang) * dist);
    }
  }

  function showComboToast(combo) {
    if (combo < 2) return;
    elCombo.textContent = 'Combo ×' + combo + '!';
    elCombo.classList.remove('is-visible');
    void elCombo.offsetWidth;
    elCombo.classList.add('is-visible');
  }

  // ---------- Board Builder ----------
  function buildDeck(pairsCount) {
    var shufFn = state.deckSeed > 0
      ? function (arr) { return seededShuffle(arr, state.deckSeed); }
      : shuffle;
    var chosen = shufFn(ICON_DECK).slice(0, pairsCount);
    var doubled = [];
    chosen.forEach(function (icon, idx) {
      doubled.push({ pairId: idx, icon: icon });
      doubled.push({ pairId: idx, icon: icon });
    });
    return shufFn(doubled);
  }

  function renderBoard() {
    var cfg = MODES[state.mode];
    state.totalPairs = cfg.pairs;
    elGrid.className = 'mem-grid ' + cfg.gridClass;
    elGrid.innerHTML = '';

    var deck = buildDeck(cfg.pairs);
    state.cards = [];
    var frag = document.createDocumentFragment();

    deck.forEach(function (item, index) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mem-card';
      btn.setAttribute('data-index', String(index));
      btn.setAttribute('aria-label', 'Thẻ bài số ' + (index + 1) + ', đang úp');
      btn.style.setProperty('--icon-color', item.icon.color);
      btn.style.setProperty('--icon-rgb', item.icon.rgb);
      btn.style.animationDelay = Math.min(index * 26, 480) + 'ms';

      btn.innerHTML =
        '<div class="mem-card__motion">' +
          '<div class="mem-card__inner">' +
            '<div class="mem-card__face mem-card__back">' +
              SVG_BACK_MARK +
            '</div>' +
            '<div class="mem-card__face mem-card__front">' +
              '<span class="mem-card__check" aria-hidden="true">' + SVG_CHECK + '</span>' +
              '<span class="mem-card__icon" aria-hidden="true">' + item.icon.svg + '</span>' +
              '<span class="mem-card__name">' + item.icon.name + '</span>' +
            '</div>' +
          '</div>' +
        '</div>';

      frag.appendChild(btn);
      state.cards.push({
        index: index,
        pairId: item.pairId,
        icon: item.icon,
        el: btn,
        flipped: false,
        matched: false
      });
    });

    elGrid.appendChild(frag);
  }

  // ---------- Card Interaction ----------
  function flipCardUp(card) {
    card.flipped = true;
    card.el.classList.add('is-flipped');
    card.el.setAttribute('aria-label', 'Thẻ ' + card.icon.name + ', đang mở');
  }

  function flipCardDown(card) {
    card.flipped = false;
    card.el.classList.remove('is-flipped', 'is-mismatch');
    card.el.setAttribute('aria-label', 'Thẻ bài số ' + (card.index + 1) + ', đang úp');
  }

  function handleCardClick(index) {
    if (state.busy || state.finished) return;
    var card = state.cards[index];
    if (!card || card.flipped || card.matched) return;

    // Bắt đầu tính giờ ở lần lật đầu tiên
    if (!state.started) {
      startTimer();
    }

    if (AudioFX && typeof AudioFX.playMove === 'function') {
      AudioFX.playMove();
    }

    flipCardUp(card);
    state.flipped.push(card);

    if (state.flipped.length < 2) return;

    state.moves += 1;
    state.busy = true;
    var first = state.flipped[0];
    var second = state.flipped[1];
    state.flipped = [];
    updateHUD();

    if (first.pairId === second.pairId) {
      // Ghép đúng cặp!
      state.combo += 1;
      state.matchedPairs += 1;

      schedule(function () {
        first.matched = true;
        second.matched = true;
        first.el.classList.add('is-matched', 'is-just-matched');
        second.el.classList.add('is-matched', 'is-just-matched');
        first.el.setAttribute('aria-label', 'Đã ghép đúng: ' + first.icon.name);
        second.el.setAttribute('aria-label', 'Đã ghép đúng: ' + second.icon.name);

        if (AudioFX && typeof AudioFX.playMatch === 'function') {
          AudioFX.playMatch(state.combo - 1);
        }
        spawnCardMatchSparks(first.el, first.icon.color);
        spawnCardMatchSparks(second.el, second.icon.color);
        showComboToast(state.combo);
        if (EM) {
          if (state.combo >= 3) {
            EM.slam('🔥 COMBO ×' + state.combo + '!', 'emerald');
            EM.setMood(elMemMascot, 'hype', '🤩', 'Siêu trí nhớ luôn!', 2000, 'hype');
            EM.floatEmote('🔥', window.innerWidth / 2, window.innerHeight * 0.45, 3);
          } else if (state.combo === 2) {
            EM.setMood(elMemMascot, 'happy', '🥳', 'Combo ×2 quá mượt!', 1600, 'hype');
          } else {
            EM.setMood(elMemMascot, 'happy', '😄', 'Chuẩn luôn!', 1400);
          }
        }
        updateHUD();
        if (state.isOnline && Online && state.roomCode) {
          Online.updatePlayer(state.roomCode, {
            progress: state.matchedPairs,
            score: state.moves,
            status: 'playing'
          }).catch(function () {});
        }

        schedule(function () {
          first.el.classList.remove('is-just-matched');
          second.el.classList.remove('is-just-matched');
        }, 700);

        if (state.matchedPairs >= state.totalPairs) {
          finishGame();
        } else {
          state.busy = false;
        }
      }, 220);
    } else {
      // Lật sai -> rung nhẹ rồi úp lại
      state.combo = 0;

      schedule(function () {
        first.el.classList.add('is-mismatch');
        second.el.classList.add('is-mismatch');
        if (EM) EM.setMood(elMemMascot, 'sad', '😅', ['Ủa hình như lộn rồi!', 'Cố nhớ nào!', 'Suýt trúng!'][(Math.random() * 3) | 0], 1400);
        if (AudioFX && typeof AudioFX.playMismatch === 'function') {
          AudioFX.playMismatch();
        }

        schedule(function () {
          flipCardDown(first);
          flipCardDown(second);
          state.busy = false;
        }, 480);
      }, 280);
    }
  }

  function finishGame() {
    state.finished = true;
    state.busy = false;
    pauseTimer();

    // Làm tròn tối thiểu 1s để tránh lưu 0 bị xem là "chưa có kỷ lục"
    var finalSeconds = Math.max(1, Math.round(getElapsedMs() / 1000));
    state.elapsedSec = finalSeconds;
    elTimer.textContent = formatTime(finalSeconds);

    var modeResult = saveModeBest(state.mode, finalSeconds);
    var storageResult = null;
    if (Storage && typeof Storage.recordGameResult === 'function') {
      storageResult = Storage.recordGameResult(GAME_ID, {
        won: true,
        score: finalSeconds,
        mode: 'min'
      });
    }

    var isNewOverall = Boolean(storageResult && storageResult.isNewHigh);
    var isNewMode = modeResult.updated;
    var isNewRecord = isNewOverall || isNewMode;
    var totalWins = storageResult ? storageResult.stats.wins : (Storage ? Storage.getWins(GAME_ID) : 0);
    var accuracy = state.moves > 0 ? Math.min(100, Math.round((state.totalPairs / state.moves) * 100)) : 100;

    if (AudioFX && typeof AudioFX.playWin === 'function') {
      AudioFX.playWin();
    }
    if (state.isOnline && Online && state.roomCode) {
      Online.updatePlayer(state.roomCode, {
        progress: state.totalPairs,
        score: finalSeconds,
        moves: state.moves,
        status: 'finished'
      }).catch(function () {});
    }
    launchConfetti();
    updateHUD();

    elModalBadge.textContent = isNewRecord ? 'KỶ LỤC MỚI' : 'HOÀN THÀNH';
    elModalBadge.classList.toggle('is-record', isNewRecord);
    elModalTitle.textContent = isNewRecord ? 'Phá kỷ lục tốc độ!' : 'Trí nhớ tuyệt vời!';
    elModalSub.textContent =
      'Hoàn thành chế độ ' + MODES[state.mode].label + ' (' + MODES[state.mode].gridLabel + ')' +
      (isNewOverall ? ' — nhanh nhất toàn cổng game!' : '.');

    elModalTime.textContent = formatTime(finalSeconds);
    elModalMoves.textContent = String(state.moves);
    elModalAccuracy.textContent = accuracy + '%';
    elModalBest.textContent = modeResult.best > 0 ? formatTime(modeResult.best) : formatTime(finalSeconds);
    elModalWins.textContent = totalWins.toLocaleString('vi-VN');

    schedule(function () {
      if (state.finished) {
        elOverlay.hidden = false;
      }
    }, 620);
  }

  function resetGame(playSound) {
    if (playSound && AudioFX && typeof AudioFX.playClick === 'function') {
      AudioFX.playClick();
    }
    clearPendingTimers();
    stopTimer();
    stopConfetti();

    elOverlay.hidden = true;
    elCombo.classList.remove('is-visible');

    state.flipped = [];
    state.moves = 0;
    state.matchedPairs = 0;
    state.combo = 0;
    state.started = false;
    state.finished = false;
    state.busy = false;
    state.elapsedSec = 0;
    state.timerAccumulatedMs = 0;
    state.timerStartMs = 0;

    renderBoard();
    updateHUD();
  }

  // ---------- Online Race Mode (cùng 1 bộ thẻ seed) ----------
  function disconnectOnline(doLeave) {
    if (state.onlineUnsub) { state.onlineUnsub(); state.onlineUnsub = null; }
    var old = state.roomCode;
    state.isOnline = false;
    state.roomCode = '';
    state.roomData = null;
    state.onlineSeq = -1;
    state.deckSeed = 0;
    if (elModeSolo && elModeOnline) {
      elModeSolo.classList.add('ma-btn--primary');
      elModeOnline.classList.remove('ma-btn--primary');
    }
    if (elRoomStrip) elRoomStrip.hidden = true;
    if (doLeave && old && Online) Online.leaveRoom(old);
  }

  function renderOnlineStrip() {
    if (!elRoomStrip || !state.roomData || !Online) return;
    var players = state.roomData.players || {};
    var uids = Object.keys(players);
    var myUid = Online.getUid();
    var isHost = state.roomData.hostUid === myUid;
    var rs = state.roomData.state || {};
    var started = rs.status === 'playing';

    elRoomStrip.hidden = false;
    elModeSolo.classList.remove('ma-btn--primary');
    elModeOnline.classList.add('ma-btn--primary');
    elRoomCode.textContent = 'PHÒNG: ' + state.roomCode;
    elRoomStatus.textContent = started
      ? ('Đua cùng đề ' + MODES[state.mode].gridLabel)
      : ('Đang chờ (' + uids.length + '/6 người)');
    elStartOnline.hidden = !(isHost && !started);

    uids.sort(function (a, b) {
      var pa = players[a];
      var pb = players[b];
      if ((pb.progress || 0) !== (pa.progress || 0)) return (pb.progress || 0) - (pa.progress || 0);
      return (pa.score || 9999) - (pb.score || 9999);
    });

    elRoomPlayers.innerHTML = '';
    uids.forEach(function (uid) {
      var p = players[uid];
      var done = p.status === 'finished';
      var card = document.createElement('div');
      card.className = 'ma-room-player' + (done ? ' is-active' : '');
      card.innerHTML =
        '<span class="ma-avatar" style="background:' + Online.escapeHtml(p.avatarColor || '#34d399') + ';">' +
          Online.escapeHtml(Online.getInitials(p.name || 'P')) +
          '<span class="ma-avatar__dot' + (p.online !== false ? ' is-online' : '') + '"></span>' +
        '</span>' +
        '<div class="ma-room-player__info">' +
          '<span class="ma-room-player__name">' + Online.escapeHtml(p.name || 'Player') + (uid === myUid ? ' (Bạn)' : '') + '</span>' +
          '<span class="ma-room-player__meta">' + (Number(p.progress) || 0) + '/' + state.totalPairs + ' cặp' + (done ? (' · ' + formatTime(p.score)) : '') + '</span>' +
        '</div>';
      elRoomPlayers.appendChild(card);
    });
  }

  function enterOnlineRoom(code) {
    disconnectOnline(false);
    state.isOnline = true;
    state.roomCode = code;
    state.onlineSeq = -1;
    state.onlineUnsub = Online.subscribeRoom(code, function (room) {
      if (!room) {
        disconnectOnline(false);
        resetGame(false);
        return;
      }
      state.roomData = room;
      var rs = room.state || {};
      var seq = Number(rs.seq) || 0;
      if (seq !== state.onlineSeq && rs.seed) {
        state.onlineSeq = seq;
        state.mode = MODES[rs.mode] ? rs.mode : state.mode;
        state.deckSeed = Number(rs.seed) || 0;
        resetGame(false);
        if (rs.status === 'playing') startTimer();
      }
      renderOnlineStrip();
    });
    renderOnlineStrip();
  }

  function openOnlineLobby() {
    if (!Online) return;
    Online.openRoomLobbyModal({
      gameId: 'memory',
      gameTitle: 'Đua Lật Thẻ 3D',
      maxPlayers: 6,
      getCreateOptions: function () {
        var seed = (Math.floor(Math.random() * 900000) + 100000);
        return {
          meta: { label: MODES[state.mode].gridLabel },
          initialState: { status: 'waiting', mode: state.mode, seed: seed, seq: 1 }
        };
      },
      onEnterRoom: function (code) { enterOnlineRoom(code); }
    });
  }

  // ---------- Event Binding ----------
  function bindEvents() {
    elGrid.addEventListener('click', function (event) {
      var cardEl = event.target.closest('.mem-card');
      if (!cardEl) return;
      var index = parseInt(cardEl.getAttribute('data-index'), 10);
      if (Number.isInteger(index)) handleCardClick(index);
    });

    if (elModeSolo) {
      elModeSolo.addEventListener('click', function () {
        if (!state.isOnline) return;
        disconnectOnline(true);
        resetGame(true);
      });
    }
    if (elModeOnline) {
      elModeOnline.addEventListener('click', function () {
        if (AudioFX) AudioFX.playClick();
        openOnlineLobby();
      });
    }
    if (elStartOnline) {
      elStartOnline.addEventListener('click', function () {
        if (!Online || !state.roomCode) return;
        var seed = Math.floor(Math.random() * 900000) + 100000;
        Online.updateRoomMeta(state.roomCode, { status: 'playing' });
        Online.setRoomState(state.roomCode, { status: 'playing', mode: state.mode, seed: seed, seq: state.onlineSeq + 1 });
      });
    }
    if (elCopyInvite) {
      elCopyInvite.addEventListener('click', function () {
        if (!Online || !state.roomCode) return;
        Online.copyText(Online.buildInviteUrl(state.roomCode)).then(function () {
          elCopyInvite.textContent = 'Đã copy ✓';
          setTimeout(function () { elCopyInvite.textContent = 'Copy link mời'; }, 1600);
        });
      });
    }
    if (elLeaveRoom) {
      elLeaveRoom.addEventListener('click', function () {
        disconnectOnline(true);
        resetGame(true);
      });
    }

    document.querySelectorAll('[data-diff]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextMode = btn.getAttribute('data-diff');
        if (!MODES[nextMode] || nextMode === state.mode) return;
        state.mode = nextMode;
        resetGame(true);
      });
    });

    elRestart.addEventListener('click', function () { resetGame(true); });
    elModalReplay.addEventListener('click', function () { resetGame(true); });
    elModalInspect.addEventListener('click', function () {
      if (AudioFX) AudioFX.playClick();
      elOverlay.hidden = true;
    });

    // Tạm dừng đồng hồ khi ẩn tab
    document.addEventListener('visibilitychange', function () {
      if (state.finished || !state.started) return;
      if (document.hidden) {
        pauseTimer();
      } else {
        startTimer();
      }
    });

    document.addEventListener('pointerdown', function unlockOnce() {
      if (AudioFX) AudioFX.unlock();
      document.removeEventListener('pointerdown', unlockOnce);
    }, { passive: true });

    if (EM) {
      EM.mountEmoteBar(document.getElementById('mem-emote-bar'), function (item) {
        EM.setMood(elMemMascot, 'happy', item.e, item.say, 1800, 'hype');
      });
    }
  }

  // ---------- Init ----------
  function init() {
    bindEvents();
    resetGame(false);
    if (Online) {
      var urlRoom = Online.getRoomFromUrl();
      if (urlRoom) {
        Online.joinRoom(urlRoom).then(function (res) { enterOnlineRoom(res.code); }).catch(openOnlineLobby);
      } else if (window.location.search.indexOf('online=1') !== -1) {
        openOnlineLobby();
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
