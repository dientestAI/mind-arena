/**
 * MIND ARENA — Nối Từ Tiếng Việt (đấu với AI)
 * ES Module import trực tiếp `DICTIONARY` từ ./dictionary.js
 * Hỗ trợ nâng cấp lên 30.000+ từ nhờ chỉ mục Map<tiếng đầu, string[]> O(1).
 */
import { DICTIONARY } from './dictionary.js';

window.__NOITU_MODULE_LOADED__ = true;

(function () {
  'use strict';

  var GAME_ID = 'noitu';
  var TURN_MS = 15000;
  var MAX_HINTS = 3;

  var AudioFX = window.MindArenaAudio;
  var Storage = window.MindArenaStorage;
  var Online = window.MindArenaOnline;

  // ---------- Chuẩn hóa chuỗi tiếng Việt (NFC + bỏ khoảng trắng thừa + lowercase) ----------
  function normalizePhrase(raw) {
    return String(raw || '')
      .normalize('NFC')
      .trim()
      .replace(/\s+/g, ' ')
      .toLowerCase();
  }

  function splitSyllables(phrase) {
    var norm = normalizePhrase(phrase);
    return norm ? norm.split(' ') : [];
  }

  function capitalizeFirst(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  // ---------- Lập chỉ mục từ điển O(1) ----------
  var dictSet = new Set();
  var byFirstSyllable = new Map();
  var starterCandidates = [];

  (function indexDictionary() {
    for (var i = 0; i < DICTIONARY.length; i++) {
      var norm = normalizePhrase(DICTIONARY[i]);
      var parts = norm.split(' ');
      if (parts.length !== 2) continue;
      if (dictSet.has(norm)) continue;
      dictSet.add(norm);

      var first = parts[0];
      if (!byFirstSyllable.has(first)) {
        byFirstSyllable.set(first, []);
      }
      byFirstSyllable.get(first).push(norm);
    }

    // Lọc các từ khởi đầu có ít nhất 2 hướng nối tiếp để mở màn luôn hấp dẫn
    dictSet.forEach(function (word) {
      var parts = word.split(' ');
      var nextList = byFirstSyllable.get(parts[1]) || [];
      var usable = 0;
      for (var j = 0; j < nextList.length; j++) {
        if (nextList[j] !== word) usable++;
        if (usable >= 2) break;
      }
      if (usable >= 2) starterCandidates.push(word);
    });
  })();

  // ---------- Trạng thái ván đấu ----------
  var state = {
    currentWord: '',
    requiredSyllable: '',
    chain: [],              // [{ word, owner: 'start'|'player'|'ai' }]
    usedWords: new Set(),
    streak: 0,              // số từ hợp lệ người chơi nối liên tiếp
    brokeBestThisGame: false,
    hintsLeft: MAX_HINTS,
    fastestMs: Infinity,
    aiThinking: false,
    gameOver: false,
    turnStartMs: 0,
    turnDeadlineMs: 0,
    remainingMs: TURN_MS,
    timerRafId: null,
    lastTickSec: 0,
    pausedForTab: false,
    aiTimeoutId: null,
    modalTimeoutId: null,
    // Online Party Room (2-6 người)
    mode: 'ai',             // 'ai' | 'online'
    roomCode: '',
    roomData: null,
    onlineSeq: -1,
    onlineUnsub: null,
    onlineTurnUid: '',
    onlineEliminated: {},
    onlineTurnOrder: [],
    onlineStarted: false
  };

  // ---------- DOM Refs ----------
  var elStreak = document.getElementById('nt-streak');
  var elBest = document.getElementById('nt-best');
  var elTotalUsed = document.getElementById('nt-total-used');
  var elDictSize = document.getElementById('nt-dict-size');

  var elChainScroll = document.getElementById('nt-chain-scroll');
  var elSpotlight = document.getElementById('nt-spotlight');
  var elComboBadge = document.getElementById('nt-combo-badge');
  var elTurnText = document.getElementById('nt-turn-text');
  var elAiDots = document.getElementById('nt-ai-dots');
  var elCurrentWord = document.getElementById('nt-current-word');
  var elWordFirst = document.getElementById('nt-word-first');
  var elWordLast = document.getElementById('nt-word-last');
  var elPromptHint = document.getElementById('nt-prompt-hint');

  var elDock = document.getElementById('nt-dock');
  var elTimerFill = document.getElementById('nt-timer-fill');
  var elTimerBadge = document.getElementById('nt-timer-badge');
  var elTimerText = document.getElementById('nt-timer-text');
  var elFeedback = document.getElementById('nt-feedback');

  var elForm = document.getElementById('nt-form');
  var elInput = document.getElementById('nt-input');
  var elSubmit = document.getElementById('nt-submit');
  var elBtnHint = document.getElementById('btn-hint');
  var elHintCount = document.getElementById('hint-count');
  var elBtnSwap = document.getElementById('btn-swap');
  var elBtnSurrender = document.getElementById('btn-surrender');
  var elBtnRestart = document.getElementById('btn-restart');

  var elOverlay = document.getElementById('nt-overlay');
  var elModal = document.getElementById('nt-modal');
  var elModalBadge = document.getElementById('nt-modal-badge');
  var elModalTitle = document.getElementById('nt-modal-title');
  var elModalSub = document.getElementById('nt-modal-sub');
  var elModalStreak = document.getElementById('nt-modal-streak');
  var elModalBest = document.getElementById('nt-modal-best');
  var elModalTotal = document.getElementById('nt-modal-total');
  var elModalFastest = document.getElementById('nt-modal-fastest');
  var elModalWins = document.getElementById('nt-modal-wins');
  var elModalInspect = document.getElementById('nt-modal-inspect');
  var elModalReplay = document.getElementById('nt-modal-replay');

  var elParticleCanvas = document.getElementById('particle-canvas');
  var elModeAiBtn = document.getElementById('nt-mode-ai');
  var elModeOnlineBtn = document.getElementById('nt-mode-online');
  var elRoomStrip = document.getElementById('nt-room-strip');
  var elRoomCode = document.getElementById('nt-room-code');
  var elRoomStatus = document.getElementById('nt-room-status');
  var elStartOnline = document.getElementById('nt-start-online');
  var elCopyInvite = document.getElementById('nt-copy-invite');
  var elLeaveRoom = document.getElementById('nt-leave-room');
  var elRoomPlayers = document.getElementById('nt-room-players');

  // ---------- Particle Engine (cho Combo & Chiến thắng) ----------
  var particles = [];
  var particleRafId = null;

  function resizeParticleCanvas() {
    if (!elParticleCanvas) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    elParticleCanvas.width = Math.floor(window.innerWidth * dpr);
    elParticleCanvas.height = Math.floor(window.innerHeight * dpr);
    var ctx = elParticleCanvas.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function stopParticles() {
    if (particleRafId !== null) {
      cancelAnimationFrame(particleRafId);
      particleRafId = null;
    }
    particles = [];
    if (elParticleCanvas) {
      var ctx = elParticleCanvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  function spawnParticles(options) {
    if (!elParticleCanvas) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    resizeParticleCanvas();
    var opts = options || {};
    var count = opts.count || 38;
    var cx = opts.x !== undefined ? opts.x : window.innerWidth * 0.5;
    var cy = opts.y !== undefined ? opts.y : window.innerHeight * 0.45;
    var palette = opts.palette || ['#22d3ee', '#fbbf24', '#c084fc', '#f472b6', '#ffffff'];
    var spread = opts.spread || 8;
    var gravity = opts.gravity !== undefined ? opts.gravity : 0.16;

    for (var i = 0; i < count; i++) {
      var angle = Math.random() * Math.PI * 2;
      var speed = 2.4 + Math.random() * spread;
      particles.push({
        x: cx + (Math.random() - 0.5) * 32,
        y: cy + (Math.random() - 0.5) * 16,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (opts.lift || 2.8),
        size: 3.5 + Math.random() * 5,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.28,
        color: palette[(Math.random() * palette.length) | 0],
        gravity: gravity,
        shape: Math.random() < 0.45 ? 'circle' : 'rect',
        life: 1,
        decay: 0.012 + Math.random() * 0.012
      });
    }

    if (particleRafId !== null) return;
    var ctx = elParticleCanvas.getContext('2d');
    var last = performance.now();

    function frame(now) {
      var dt = Math.min(2.2, (now - last) / 16.67);
      last = now;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      var alive = 0;
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        if (p.life <= 0) continue;
        alive++;
        p.vy += p.gravity * dt;
        p.vx *= Math.pow(0.97, dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
        p.life -= p.decay * dt;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        }
        ctx.restore();
      }

      if (alive > 0) {
        particleRafId = requestAnimationFrame(frame);
      } else {
        particleRafId = null;
        particles = [];
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    }

    particleRafId = requestAnimationFrame(frame);
  }

  function triggerComboEffect(label) {
    elComboBadge.textContent = label;
    elComboBadge.classList.remove('is-show');
    void elComboBadge.offsetWidth;
    elComboBadge.classList.add('is-show');

    var rect = elSpotlight.getBoundingClientRect();
    spawnParticles({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      count: 42,
      spread: 7.5,
      lift: 3.2,
      palette: ['#fde68a', '#f59e0b', '#22d3ee', '#c084fc', '#f472b6']
    });
  }

  function launchVictoryBurst() {
    var w = window.innerWidth;
    var h = window.innerHeight;
    spawnParticles({ x: w * 0.22, y: h * 0.62, count: 55, spread: 9, lift: 7, gravity: 0.21 });
    spawnParticles({ x: w * 0.78, y: h * 0.62, count: 55, spread: 9, lift: 7, gravity: 0.21 });
    setTimeout(function () {
      spawnParticles({ x: w * 0.5, y: h * 0.3, count: 48, spread: 8, lift: 4, gravity: 0.19 });
    }, 220);
  }

  // ---------- Truy vấn ứng viên từ điển ----------
  function getUnusedNextWords(syllable) {
    var list = byFirstSyllable.get(syllable) || [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      if (!state.usedWords.has(list[i])) {
        out.push(list[i]);
      }
    }
    return out;
  }

  function pickStarterWord(excludeWord) {
    var pool = starterCandidates.filter(function (w) {
      return w !== excludeWord && !state.usedWords.has(w);
    });
    if (pool.length === 0) pool = Array.from(dictSet);
    if (pool.length === 0) return 'học sinh';
    return pool[(Math.random() * pool.length) | 0];
  }

  // ---------- UI Rendering ----------
  function setFeedback(message, kind) {
    elFeedback.textContent = message;
    elFeedback.className = 'nt-feedback' + (kind ? ' is-' + kind : '');
  }

  function flashInputError(message) {
    setFeedback(message, 'error');
    elDock.classList.remove('is-input-error');
    void elDock.offsetWidth;
    elDock.classList.add('is-input-error');
    setTimeout(function () {
      elDock.classList.remove('is-input-error');
    }, 390);
    if (window.MindArenaEmotions) {
      window.MindArenaEmotions.setMood(document.getElementById('nt-mascot-player'), 'shock', '😵', 'Ủa nhầm rồi!', 1400, 'danger');
    }
    if (AudioFX && typeof AudioFX.playMismatch === 'function') {
      AudioFX.playMismatch();
    } else if (AudioFX && typeof AudioFX.playLose === 'function') {
      AudioFX.playClick();
    }
  }

  function renderChain() {
    elChainScroll.innerHTML = '';
    var frag = document.createDocumentFragment();
    var lastIdx = state.chain.length - 1;

    state.chain.forEach(function (entry, idx) {
      if (idx > 0) {
        var arrow = document.createElement('span');
        arrow.className = 'nt-arrow';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '→';
        frag.appendChild(arrow);
      }

      var chip = document.createElement('div');
      var myUid = Online ? Online.getUid() : '';
      var isStart = entry.owner === 'start';
      var isMe = entry.owner === 'player' || (state.mode === 'online' && entry.owner === myUid);
      var ownerCls = isStart ? 'nt-chip--start' : (isMe ? 'nt-chip--player' : 'nt-chip--ai');
      chip.className = 'nt-chip ' + ownerCls + (idx === lastIdx ? ' is-latest' : '');
      if (state.mode === 'online' && !isStart && entry.color) {
        chip.style.borderColor = entry.color;
      }

      var tagText = isStart ? 'Bắt đầu' : (state.mode === 'online' ? (isMe ? 'Bạn' : (entry.name || 'Khách')) : (isMe ? 'Bạn' : 'AI'));
      var parts = entry.word.split(' ');

      var tagEl = document.createElement('span');
      tagEl.className = 'nt-chip__tag';
      tagEl.textContent = tagText;

      var wordEl = document.createElement('span');
      if (idx === lastIdx) {
        wordEl.innerHTML =
          escapeHtml(capitalizeFirst(parts[0])) + ' ' +
          '<span class="nt-chip__link-syl">' + escapeHtml(parts[1]) + '</span>';
      } else {
        wordEl.textContent = capitalizeFirst(entry.word);
      }

      chip.appendChild(tagEl);
      chip.appendChild(wordEl);
      frag.appendChild(chip);
    });

    elChainScroll.appendChild(frag);
    elChainScroll.scrollTop = elChainScroll.scrollHeight;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderSpotlight() {
    var parts = state.currentWord.split(' ');
    var first = parts[0] || '';
    var last = parts[1] || '';

    var isOnline = state.mode === 'online';
    var myUid = Online ? Online.getUid() : '';
    var isMyOnlineTurn = isOnline && state.onlineStarted && !state.gameOver && state.onlineTurnUid === myUid;

    elSpotlight.classList.toggle('is-ai-turn', isOnline ? (state.onlineStarted && !isMyOnlineTurn) : state.aiThinking);
    if (isOnline && !state.onlineStarted) {
      elTurnText.textContent = 'Đang chờ bắt đầu';
    } else if (state.gameOver) {
      elTurnText.textContent = 'Kết thúc ván đấu';
    } else if (isOnline) {
      var curP = state.roomData && state.roomData.players ? state.roomData.players[state.onlineTurnUid] : null;
      elTurnText.textContent = isMyOnlineTurn ? 'Lượt của bạn' : ('Lượt của ' + (curP ? curP.name : 'đối thủ'));
    } else {
      elTurnText.textContent = state.aiThinking ? 'AI đang suy nghĩ' : 'Lượt của bạn';
    }
    elAiDots.hidden = isOnline ? (!state.onlineStarted || isMyOnlineTurn || state.gameOver) : !state.aiThinking;

    elWordFirst.textContent = capitalizeFirst(first);
    elWordLast.textContent = last;

    elCurrentWord.classList.remove('is-updating');
    void elCurrentWord.offsetWidth;
    elCurrentWord.classList.add('is-updating');

    if (isOnline && !state.onlineStarted) {
      elPromptHint.textContent = 'Chờ chủ phòng nhấn "Bắt đầu ván" (tối thiểu 2 người).';
    } else if (state.gameOver) {
      elPromptHint.textContent = 'Nhấn "Chơi lại" để bắt đầu một chuỗi nối từ mới.';
    } else if (isOnline && !isMyOnlineTurn) {
      elPromptHint.innerHTML = 'Đang chờ người chơi nối từ bắt đầu bằng <strong>"' + escapeHtml(last) + '"</strong>...';
    } else if (state.aiThinking) {
      elPromptHint.innerHTML = 'AI đang tìm từ bắt đầu bằng tiếng <strong>"' + escapeHtml(last) + '"</strong>...';
    } else {
      elPromptHint.innerHTML = 'Từ tiếp theo phải bắt đầu bằng tiếng <strong>"' + escapeHtml(last) + '"</strong>';
      elInput.placeholder = 'Nhập từ bắt đầu bằng "' + last + '"...';
    }
  }

  function updateMetricsUI() {
    elStreak.textContent = String(state.streak);
    var best = Storage ? Storage.getHighScore(GAME_ID) : state.streak;
    elBest.textContent = String(Math.max(best, state.streak));
    elTotalUsed.textContent = String(state.usedWords.size);
    elDictSize.textContent = dictSet.size.toLocaleString('vi-VN') + ' từ';
    elHintCount.textContent = state.hintsLeft + '/' + MAX_HINTS;

    var isOnline = state.mode === 'online';
    var myUid = Online ? Online.getUid() : '';
    var lockInput = state.gameOver || state.aiThinking || (isOnline && (!state.onlineStarted || state.onlineTurnUid !== myUid));
    elInput.disabled = lockInput;
    elSubmit.disabled = lockInput;
    elBtnHint.disabled = lockInput || state.hintsLeft <= 0;
    elBtnSwap.disabled = isOnline || lockInput;
    elBtnSurrender.disabled = state.gameOver || (isOnline && (!state.onlineStarted || Boolean(state.onlineEliminated[myUid])));

    if (elModeAiBtn && elModeOnlineBtn) {
      elModeAiBtn.classList.toggle('ma-btn--primary', !isOnline);
      elModeOnlineBtn.classList.toggle('ma-btn--primary', isOnline);
    }
    if (elRoomStrip) elRoomStrip.hidden = !isOnline;
  }

  // ---------- 15s Smooth Countdown Timer ----------
  function stopTimer() {
    if (state.timerRafId !== null) {
      cancelAnimationFrame(state.timerRafId);
      state.timerRafId = null;
    }
    elDock.classList.remove('is-danger');
  }

  function paintTimer(ms) {
    var clamped = Math.max(0, Math.min(TURN_MS, ms));
    var ratio = clamped / TURN_MS;
    var sec = Math.ceil(clamped / 1000);

    elTimerFill.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
    elTimerText.textContent = sec + 's';

    var isWarn = !state.gameOver && !state.aiThinking && clamped > 5000 && clamped <= 8000;
    var isDanger = !state.gameOver && !state.aiThinking && clamped > 0 && clamped <= 5000;

    elTimerFill.classList.toggle('is-warning', isWarn);
    elTimerFill.classList.toggle('is-danger', isDanger);
    elTimerBadge.classList.toggle('is-warning', isWarn);
    elTimerBadge.classList.toggle('is-danger', isDanger);
    elDock.classList.toggle('is-danger', isDanger);

    return sec;
  }

  function startTurnTimer(durationMs) {
    stopTimer();
    state.remainingMs = durationMs !== undefined ? durationMs : TURN_MS;
    state.turnStartMs = Date.now();
    state.turnDeadlineMs = state.turnStartMs + state.remainingMs;
    state.lastTickSec = 0;
    state.pausedForTab = false;
    paintTimer(state.remainingMs);

    function step() {
      if (state.gameOver || state.aiThinking || state.pausedForTab) {
        state.timerRafId = null;
        return;
      }

      var left = state.turnDeadlineMs - Date.now();
      state.remainingMs = Math.max(0, left);
      var sec = paintTimer(state.remainingMs);

      if (sec <= 4 && sec >= 1 && sec !== state.lastTickSec) {
        state.lastTickSec = sec;
        if (AudioFX && typeof AudioFX.playHover === 'function') {
          AudioFX.playHover();
        }
      }

      if (state.remainingMs <= 0) {
        stopTimer();
        if (state.mode === 'online') {
          eliminateCurrentOnlinePlayer('timeout');
        } else {
          finishGame(false, 'timeout', 'Hết 15 giây! AI giành chiến thắng lượt này.');
        }
        return;
      }

      state.timerRafId = requestAnimationFrame(step);
    }

    state.timerRafId = requestAnimationFrame(step);
  }

  // ---------- Kiểm tra & gửi từ của Người chơi ----------
  function handlePlayerSubmit(event) {
    if (event) event.preventDefault();
    if (state.gameOver || state.aiThinking) return;

    var raw = elInput.value;
    var norm = normalizePhrase(raw);
    if (!norm) {
      flashInputError('Hãy nhập một từ ghép 2 tiếng trước khi gửi.');
      elInput.focus();
      return;
    }

    var parts = norm.split(' ');
    if (parts.length !== 2) {
      flashInputError('Từ phải có đúng 2 tiếng (ví dụ: học sinh).');
      elInput.focus();
      return;
    }

    if (parts[0] !== state.requiredSyllable) {
      flashInputError('Sai tiếng bắt đầu — phải bắt đầu bằng "' + state.requiredSyllable + '".');
      elInput.focus();
      return;
    }

    if (state.usedWords.has(norm)) {
      flashInputError('Từ đã được dùng trong ván này.');
      elInput.focus();
      return;
    }

    if (!dictSet.has(norm)) {
      flashInputError('Không có trong từ điển.');
      elInput.focus();
      return;
    }

    // Hợp lệ! Ghi nhận nước đi
    var elapsedMs = Math.max(100, Date.now() - state.turnStartMs);
    var isFast = elapsedMs < 3000;
    if (elapsedMs < state.fastestMs) {
      state.fastestMs = elapsedMs;
    }

    stopTimer();
    elInput.value = '';
    state.streak += 1;

    // Lưu trực tiếp kỷ lục chuỗi dài nhất nếu phá kỷ lục ngay trong ván
    if (Storage && typeof Storage.setHighScore === 'function') {
      var hsRes = Storage.setHighScore(GAME_ID, state.streak);
      if (hsRes && hsRes.updated) state.brokeBestThisGame = true;
    }

    // Kiểm tra hiệu ứng Combo (x5, x10... hoặc phản xạ nhanh dưới 3 giây)
    var em = window.MindArenaEmotions;
    var mPl = document.getElementById('nt-mascot-player');
    var mAi = document.getElementById('nt-mascot-ai');
    var isMilestoneCombo = state.streak >= 5 && state.streak % 5 === 0;
    if (isMilestoneCombo) {
      triggerComboEffect('COMBO ×' + state.streak + '!');
      if (em) {
        em.slam('🔥 COMBO ×' + state.streak + '!', '');
        em.setMood(mPl, 'hype', '🤩', 'Chuỗi ' + state.streak + ' từ!!', 2200, 'hype');
        em.setMood(mAi, 'shock', '😱', 'Trời ơi nhanh quá!', 2000, 'danger');
      }
    } else if (isFast) {
      triggerComboEffect('COMBO TỐC ĐỘ! ' + (elapsedMs / 1000).toFixed(1) + 's');
      if (em) {
        em.slam('⚡ SIÊU TỐC ' + (elapsedMs / 1000).toFixed(1) + 's!', 'ice');
        em.setMood(mPl, 'happy', '⚡', 'Phản xạ thần sầu!', 1800, 'hype');
      }
    } else if (em) {
      em.setMood(mPl, 'happy', '😄', 'Nối mượt nè!', 1400);
    }

    if (AudioFX && typeof AudioFX.playMatch === 'function') {
      AudioFX.playMatch(Math.min(6, Math.floor(state.streak / 2)));
    }

    if (state.mode === 'online') {
      submitOnlineWord(norm, parts[1]);
      return;
    }

    state.usedWords.add(norm);
    state.chain.push({ word: norm, owner: 'player' });
    state.currentWord = norm;
    state.requiredSyllable = parts[1];

    setFeedback('Chính xác! "' + capitalizeFirst(norm) + '" (+1 chuỗi)', 'ok');
    renderChain();
    updateMetricsUI();

    // Chuyển sang lượt AI (trễ tự nhiên 0.8s - 1.5s)
    scheduleAITurn();
  }

  // ---------- AI thông minh ----------
  function chooseAIWord(requiredSyl) {
    var candidates = getUnusedNextWords(requiredSyl);
    if (candidates.length === 0) return null;

    // Đánh giá số lối thoát tiếp theo của từng ứng viên
    var evaluated = candidates.map(function (word) {
      var nextSyl = word.split(' ')[1];
      var nextList = byFirstSyllable.get(nextSyl) || [];
      var replyCount = 0;
      for (var i = 0; i < nextList.length; i++) {
        if (nextList[i] !== word && !state.usedWords.has(nextList[i])) {
          replyCount++;
        }
      }
      return { word: word, replyCount: replyCount };
    });

    var safeMoves = evaluated.filter(function (item) { return item.replyCount > 0; });
    var trapMoves = evaluated.filter(function (item) { return item.replyCount === 0; });

    // Sau chuỗi dài >= 5, AI có ~22% cơ hội chọn từ "hiểm" ít đường nối để tăng kịch tính
    if (state.streak >= 5 && trapMoves.length > 0 && Math.random() < 0.22) {
      return trapMoves[(Math.random() * trapMoves.length) | 0].word;
    }

    // Ưu tiên giữ nhịp chơi vui nhộn bằng các từ còn đường nối cho người chơi
    if (safeMoves.length > 0) {
      safeMoves.sort(function (a, b) { return b.replyCount - a.replyCount; });
      var poolSize = Math.min(8, safeMoves.length);
      return safeMoves[(Math.random() * poolSize) | 0].word;
    }

    return candidates[(Math.random() * candidates.length) | 0];
  }

  function scheduleAITurn() {
    state.aiThinking = true;
    renderSpotlight();
    updateMetricsUI();
    paintTimer(TURN_MS);

    var thinkDelay = 800 + Math.floor(Math.random() * 700); // 0.8s -> 1.5s
    if (state.aiTimeoutId !== null) clearTimeout(state.aiTimeoutId);

    state.aiTimeoutId = setTimeout(function () {
      state.aiTimeoutId = null;
      if (state.gameOver) return;

      var aiWord = chooseAIWord(state.requiredSyllable);
      state.aiThinking = false;

      if (!aiWord) {
        // AI rơi vào từ "chết" -> Người chơi thắng ngay lập tức!
        if (window.MindArenaEmotions) {
          window.MindArenaEmotions.slam('👑 AI CỨNG HỌNG!!', 'emerald');
          window.MindArenaEmotions.setMood(document.getElementById('nt-mascot-ai'), 'sad', '😭', 'Huhu hết từ rồi...', 3000, 'danger');
          window.MindArenaEmotions.setMood(document.getElementById('nt-mascot-player'), 'hype', '🏆', 'Đỉnh quá bạn ơi!', 3000, 'hype');
        }
        renderSpotlight();
        updateMetricsUI();
        finishGame(
          true,
          'ai-stuck',
          'AI không tìm được từ bắt đầu bằng "' + state.requiredSyllable + '". Bạn đã thắng!'
        );
        return;
      }

      var parts = aiWord.split(' ');
      state.usedWords.add(aiWord);
      state.chain.push({ word: aiWord, owner: 'ai' });
      state.currentWord = aiWord;
      state.requiredSyllable = parts[1];

      if (AudioFX && typeof AudioFX.playMove === 'function') {
        AudioFX.playMove();
      }
      if (window.MindArenaEmotions) {
        window.MindArenaEmotions.setMood(document.getElementById('nt-mascot-ai'), 'happy', '😏', ['Nối tiếp đi bạn!', 'Từ này căng nha!', 'Đố bắt được!'][(Math.random() * 3) | 0], 1700);
      }

      renderChain();
      renderSpotlight();
      updateMetricsUI();

      // Kiểm tra người chơi còn từ hợp lệ nào để nối tiếp không
      var playerOptions = getUnusedNextWords(state.requiredSyllable);
      if (playerOptions.length === 0) {
        finishGame(
          false,
          'player-trapped',
          'AI vừa đưa ra từ "' + capitalizeFirst(aiWord) + '" — không còn từ nối khả dụng!'
        );
        return;
      }

      setFeedback('Đến lượt bạn! Nhập từ bắt đầu bằng "' + state.requiredSyllable + '".', '');
      startTurnTimer(TURN_MS);
      elInput.focus();
    }, thinkDelay);
  }

  // ---------- Tính năng bổ trợ: Gợi ý / Đổi từ / Đầu hàng ----------
  function useHint() {
    if (state.gameOver || state.aiThinking || state.hintsLeft <= 0) return;
    var candidates = getUnusedNextWords(state.requiredSyllable);
    if (candidates.length === 0) {
      flashInputError('Không còn từ hợp lệ nào trong từ điển để gợi ý.');
      return;
    }

    // Ưu tiên gợi ý từ có thể nối tiếp được để ván đấu kéo dài thú vị
    var preferred = candidates.filter(function (w) {
      var nextList = byFirstSyllable.get(w.split(' ')[1]) || [];
      return nextList.some(function (n) { return n !== w && !state.usedWords.has(n); });
    });
    var pickPool = preferred.length > 0 ? preferred : candidates;
    var chosen = pickPool[(Math.random() * pickPool.length) | 0];

    state.hintsLeft -= 1;
    elInput.value = capitalizeFirst(chosen);
    elInput.focus();
    elInput.setSelectionRange(elInput.value.length, elInput.value.length);

    if (AudioFX && typeof AudioFX.playClick === 'function') {
      AudioFX.playClick();
    }
    setFeedback('Gợi ý: "' + capitalizeFirst(chosen) + '" — nhấn Enter hoặc Gửi!', 'info');
    updateMetricsUI();
  }

  function swapWord() {
    if (state.gameOver || state.aiThinking) return;
    var nextStarter = pickStarterWord(state.currentWord);
    var parts = nextStarter.split(' ');

    state.usedWords.add(nextStarter);
    state.currentWord = nextStarter;
    state.requiredSyllable = parts[1];
    state.chain.push({ word: nextStarter, owner: 'start' });
    elInput.value = '';

    if (AudioFX && typeof AudioFX.playClick === 'function') {
      AudioFX.playClick();
    }

    renderChain();
    renderSpotlight();
    updateMetricsUI();
    setFeedback('Đã đổi sang từ mới: "' + capitalizeFirst(nextStarter) + '".', 'info');
    startTurnTimer(TURN_MS);
    elInput.focus();
  }

  function surrenderGame() {
    if (state.gameOver) return;
    if (state.mode === 'online') {
      eliminateCurrentOnlinePlayer('surrender', Online ? Online.getUid() : '');
      return;
    }
    if (state.aiTimeoutId !== null) {
      clearTimeout(state.aiTimeoutId);
      state.aiTimeoutId = null;
    }
    state.aiThinking = false;
    finishGame(false, 'surrender', 'Bạn đã chủ động dừng ván đấu.');
  }

  // ---------- Kết thúc ván ----------
  function finishGame(won, reason, subtitle) {
    stopTimer();
    if (state.aiTimeoutId !== null) {
      clearTimeout(state.aiTimeoutId);
      state.aiTimeoutId = null;
    }
    state.aiThinking = false;
    state.gameOver = true;

    var isNewBest = false;
    var bestStreak = state.streak;
    var totalWins = 0;

    if (Storage && typeof Storage.recordGameResult === 'function') {
      var res = Storage.recordGameResult(GAME_ID, {
        won: Boolean(won),
        score: state.streak
      });
      if (res) {
        isNewBest = state.brokeBestThisGame || res.isNewHigh;
        bestStreak = res.stats.highScore;
        totalWins = res.stats.wins;
      }
    }

    setFeedback(subtitle, won ? 'ok' : 'error');

    if (won) {
      if (AudioFX) AudioFX.playWin();
      launchVictoryBurst();
      if (window.MindArenaEmotions) {
        window.MindArenaEmotions.setMood(document.getElementById('nt-mascot-player'), 'hype', '🏆', 'Đỉnh của chóp!', 3200, 'hype');
        window.MindArenaEmotions.setMood(document.getElementById('nt-mascot-ai'), 'sad', '😭', 'Thua tâm phục!', 3200, 'danger');
      }
    } else {
      if (AudioFX) AudioFX.playLose();
      if (window.MindArenaEmotions) {
        window.MindArenaEmotions.slam(reason === 'timeout' ? '⏰ HẾT GIỜ!' : '😅 HỤT MẤT RỒI!', 'danger');
        window.MindArenaEmotions.setMood(document.getElementById('nt-mascot-player'), 'sad', '😥', 'Tiếc quáaa!', 3000, 'danger');
        window.MindArenaEmotions.setMood(document.getElementById('nt-mascot-ai'), 'happy', '😎', 'Ván này AI ăn nhé!', 3000, 'hype');
      }
    }

    renderSpotlight();
    updateMetricsUI();

    var accent = won ? '#22d3ee' : '#fb7185';
    var accentRgb = won ? '34, 211, 238' : '251, 113, 133';
    elModal.style.setProperty('--res-accent', accent);
    elModal.style.setProperty('--res-accent-rgb', accentRgb);

    var badgeText = won ? (isNewBest ? 'KỶ LỤC & CHIẾN THẮNG' : 'CHIẾN THẮNG')
      : (reason === 'timeout' ? 'HẾT GIỜ' : (reason === 'surrender' ? 'ĐẦU HÀNG' : 'BỊ KHÓA TỪ'));
    var titleText = won ? 'AI đã bí từ! Bạn thắng!'
      : (reason === 'timeout' ? 'Đã hết 15 giây!' : (reason === 'surrender' ? 'Kết thúc ván đấu' : 'Không còn từ nối!'));

    elModalBadge.textContent = badgeText;
    elModalTitle.textContent = titleText;
    elModalSub.textContent = subtitle;
    elModalStreak.textContent = String(state.streak);
    elModalBest.textContent = String(bestStreak);
    elModalTotal.textContent = String(state.usedWords.size);
    elModalFastest.textContent = Number.isFinite(state.fastestMs)
      ? (state.fastestMs / 1000).toFixed(1) + 's'
      : '—';
    elModalWins.textContent = totalWins.toLocaleString('vi-VN');

    if (state.modalTimeoutId !== null) clearTimeout(state.modalTimeoutId);
    state.modalTimeoutId = setTimeout(function () {
      state.modalTimeoutId = null;
      if (state.gameOver) elOverlay.hidden = false;
    }, won ? 420 : 180);
  }

  function startNewGame(playSound) {
    if (state.mode === 'online') {
      if (state.roomData && Online && state.roomData.hostUid === Online.getUid()) {
        startOnlineRound(state.roomData);
      } else {
        setFeedback('Chờ chủ phòng bắt đầu ván mới.', 'info');
      }
      return;
    }
    if (playSound && AudioFX) AudioFX.playClick();

    stopTimer();
    stopParticles();
    if (state.aiTimeoutId !== null) {
      clearTimeout(state.aiTimeoutId);
      state.aiTimeoutId = null;
    }
    if (state.modalTimeoutId !== null) {
      clearTimeout(state.modalTimeoutId);
      state.modalTimeoutId = null;
    }

    elOverlay.hidden = true;
    elComboBadge.classList.remove('is-show');
    if (window.MindArenaEmotions) {
      window.MindArenaEmotions.setMood(document.getElementById('nt-mascot-player'), 'idle', '😎', 'Sẵn sàng!', 1600);
      window.MindArenaEmotions.setMood(document.getElementById('nt-mascot-ai'), 'idle', '🤖', 'Vào kèo nào!', 1600);
    }

    state.usedWords = new Set();
    state.chain = [];
    state.streak = 0;
    state.brokeBestThisGame = false;
    state.hintsLeft = MAX_HINTS;
    state.fastestMs = Infinity;
    state.aiThinking = false;
    state.gameOver = false;

    var starter = pickStarterWord('');
    state.usedWords.add(starter);
    state.currentWord = starter;
    state.requiredSyllable = starter.split(' ')[1];
    state.chain.push({ word: starter, owner: 'start' });

    elInput.value = '';
    renderChain();
    renderSpotlight();
    updateMetricsUI();
    setFeedback('Hãy nhập từ ghép 2 tiếng bắt đầu bằng "' + state.requiredSyllable + '".', '');
    startTurnTimer(TURN_MS);

    if (window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
      setTimeout(function () { elInput.focus(); }, 60);
    }
  }

  // ---------- Online Party Room (2-6 người) ----------
  function disconnectOnline(doLeave) {
    if (state.onlineUnsub) {
      state.onlineUnsub();
      state.onlineUnsub = null;
    }
    var old = state.roomCode;
    state.roomCode = '';
    state.roomData = null;
    state.onlineSeq = -1;
    state.onlineTurnUid = '';
    state.onlineEliminated = {};
    state.onlineTurnOrder = [];
    state.onlineStarted = false;
    if (doLeave && old && Online) Online.leaveRoom(old);
  }

  function findNextAliveUid(order, startIdx, elim) {
    if (!order || order.length === 0) return '';
    for (var step = 1; step <= order.length; step++) {
      var idx = (startIdx + step) % order.length;
      if (!elim[order[idx]]) return order[idx];
    }
    return '';
  }

  function countAlive(order, elim) {
    var alive = [];
    for (var i = 0; i < order.length; i++) {
      if (!elim[order[i]]) alive.push(order[i]);
    }
    return alive;
  }

  function submitOnlineWord(normWord, nextSyl) {
    if (!Online || !state.roomCode) return;
    var p = Online.getProfile();
    var myUid = Online.getUid();
    var nextChain = state.chain.concat([{ word: normWord, owner: myUid, name: p.displayName, color: p.avatarColor }]);
    var nextUsed = Array.from(state.usedWords).concat([normWord]);
    var curIdx = state.onlineTurnOrder.indexOf(myUid);
    var nextUid = findNextAliveUid(state.onlineTurnOrder, curIdx < 0 ? 0 : curIdx, state.onlineEliminated);

    Online.updateRoomState(state.roomCode, {
      chain: nextChain,
      usedWords: nextUsed,
      currentWord: normWord,
      requiredSyllable: nextSyl,
      turnUid: nextUid,
      turnDeadline: Online.serverNow() + TURN_MS,
      seq: state.onlineSeq + 1
    });
    Online.updatePlayer(state.roomCode, { score: state.streak }).catch(function () {});
  }

  function eliminateCurrentOnlinePlayer(reason, targetUid) {
    if (!Online || !state.roomCode || !state.onlineStarted || state.gameOver) return;
    var uid = targetUid || state.onlineTurnUid;
    if (!uid) return;
    var nextElim = Object.assign({}, state.onlineEliminated);
    nextElim[uid] = true;
    var alive = countAlive(state.onlineTurnOrder, nextElim);
    var curIdx = state.onlineTurnOrder.indexOf(uid);
    var nextUid = findNextAliveUid(state.onlineTurnOrder, curIdx < 0 ? 0 : curIdx, nextElim);

    var winnerUid = alive.length <= 1 ? (alive[0] || '') : '';
    var nextStatus = winnerUid ? 'finished' : 'playing';

    Online.updateRoomState(state.roomCode, {
      eliminated: nextElim,
      turnUid: winnerUid ? '' : nextUid,
      winnerUid: winnerUid,
      reason: reason || 'timeout',
      status: nextStatus,
      turnDeadline: winnerUid ? 0 : (Online.serverNow() + TURN_MS),
      seq: state.onlineSeq + 1
    });
    if (winnerUid) {
      Online.updateRoomMeta(state.roomCode, { status: 'finished' }).catch(function () {});
    }
  }

  function startOnlineRound(room) {
    if (!Online || !room) return;
    var players = room.players || {};
    var order = Object.keys(players);
    if (order.length < 2) return;
    var starter = pickStarterWord('');
    Online.updateRoomMeta(state.roomCode, { status: 'playing' });
    Online.setRoomState(state.roomCode, {
      status: 'playing',
      chain: [{ word: starter, owner: 'start', name: 'Bắt đầu' }],
      usedWords: [starter],
      currentWord: starter,
      requiredSyllable: starter.split(' ')[1],
      turnOrder: order,
      turnUid: order[0],
      eliminated: {},
      winnerUid: '',
      reason: '',
      turnDeadline: Online.serverNow() + TURN_MS,
      seq: state.onlineSeq + 1
    });
  }

  function renderOnlineRoomStrip() {
    if (!elRoomStrip || !state.roomData || !Online) return;
    var players = state.roomData.players || {};
    var uids = Object.keys(players);
    var myUid = Online.getUid();
    var isHost = state.roomData.hostUid === myUid;

    elRoomCode.textContent = 'PHÒNG: ' + state.roomCode;
    elRoomStatus.textContent = !state.onlineStarted
      ? ('Đang chờ (' + uids.length + '/6) — cần ≥ 2 người')
      : (state.gameOver ? 'Đã kết thúc' : 'Đang thi đấu');

    elStartOnline.hidden = !(isHost && !state.onlineStarted);
    elStartOnline.disabled = uids.length < 2;

    elRoomPlayers.innerHTML = '';
    uids.forEach(function (uid) {
      var p = players[uid];
      var elim = Boolean(state.onlineEliminated[uid]);
      var isTurn = state.onlineStarted && !state.gameOver && state.onlineTurnUid === uid && !elim;
      var card = document.createElement('div');
      card.className = 'ma-room-player' + (isTurn ? ' is-active' : '') + (elim ? ' is-out' : '');
      card.innerHTML =
        '<span class="ma-avatar" style="background:' + escapeHtml(p.avatarColor || '#22d3ee') + ';">' +
          escapeHtml(Online.getInitials(p.name || 'P')) +
          '<span class="ma-avatar__dot' + (p.online !== false ? ' is-online' : '') + '"></span>' +
        '</span>' +
        '<div class="ma-room-player__info">' +
          '<span class="ma-room-player__name">' + escapeHtml(p.name || 'Người chơi') + (uid === myUid ? ' (Bạn)' : '') + '</span>' +
          '<span class="ma-room-player__meta">' + (elim ? 'Đã loại' : ('Chuỗi: ' + (Number(p.score) || 0))) + '</span>' +
        '</div>';
      elRoomPlayers.appendChild(card);
    });
  }

  function enterOnlineRoom(code) {
    disconnectOnline(false);
    stopTimer();
    stopParticles();
    if (state.aiTimeoutId !== null) { clearTimeout(state.aiTimeoutId); state.aiTimeoutId = null; }
    elOverlay.hidden = true;

    state.mode = 'online';
    state.roomCode = code;
    state.onlineSeq = -1;
    state.streak = 0;
    state.brokeBestThisGame = false;
    state.hintsLeft = MAX_HINTS;
    state.gameOver = false;
    state.onlineStarted = false;

    state.onlineUnsub = Online.subscribeRoom(code, function (room) {
      if (!room) {
        disconnectOnline(false);
        state.mode = 'ai';
        startNewGame(false);
        return;
      }
      state.roomData = room;
      var rs = room.state || {};
      var seq = Number(rs.seq) || 0;
      if (seq !== state.onlineSeq) {
        var prevChainLen = state.chain.length;
        state.onlineSeq = seq;
        state.onlineStarted = rs.status === 'playing' || rs.status === 'finished';
        state.onlineTurnOrder = Array.isArray(rs.turnOrder) ? rs.turnOrder : Object.keys(room.players || {});
        state.onlineEliminated = rs.eliminated || {};
        state.onlineTurnUid = rs.turnUid || '';
        state.chain = Array.isArray(rs.chain) ? rs.chain : [];
        state.usedWords = new Set(Array.isArray(rs.usedWords) ? rs.usedWords : []);
        state.currentWord = rs.currentWord || (state.chain[state.chain.length - 1] ? state.chain[state.chain.length - 1].word : '');
        state.requiredSyllable = rs.requiredSyllable || (state.currentWord ? state.currentWord.split(' ')[1] : '');

        if (state.chain.length < prevChainLen) {
          state.streak = 0;
          state.brokeBestThisGame = false;
          state.hintsLeft = MAX_HINTS;
          state.gameOver = false;
          elOverlay.hidden = true;
          stopParticles();
        } else if (state.chain.length > prevChainLen && state.chain.length > 1) {
          var latest = state.chain[state.chain.length - 1];
          if (latest.owner !== Online.getUid() && AudioFX) AudioFX.playMove();
        }

        renderChain();

        var myUid = Online.getUid();
        if (rs.winnerUid && !state.gameOver) {
          var won = rs.winnerUid === myUid;
          var winPlayer = (room.players && room.players[rs.winnerUid]) ? room.players[rs.winnerUid].name : 'Người chơi';
          finishGame(won, won ? 'ai-stuck' : 'surrender', won ? 'Bạn là người trụ lại cuối cùng!' : (winPlayer + ' đã giành chiến thắng phòng này!'));
        } else if (state.onlineStarted && !rs.winnerUid) {
          state.gameOver = false;
          if (state.onlineTurnUid === myUid && !state.onlineEliminated[myUid]) {
            var opts = getUnusedNextWords(state.requiredSyllable);
            if (opts.length === 0) {
              eliminateCurrentOnlinePlayer('no-word', myUid);
            } else {
              var leftMs = Math.max(1000, Math.min(TURN_MS, (Number(rs.turnDeadline) || (Online.serverNow() + TURN_MS)) - Online.serverNow()));
              startTurnTimer(leftMs);
              setFeedback('Đến lượt bạn! Bắt đầu bằng "' + state.requiredSyllable + '".', '');
              elInput.focus();
            }
          } else {
            stopTimer();
            paintTimer(TURN_MS);
          }
        }
      }
      renderOnlineRoomStrip();
      renderSpotlight();
      updateMetricsUI();
    });

    renderOnlineRoomStrip();
    renderSpotlight();
    updateMetricsUI();
  }

  function openOnlineLobby() {
    if (!Online) return;
    Online.openRoomLobbyModal({
      gameId: 'noitu',
      gameTitle: 'Nối Từ Tiếng Việt (2–6 người)',
      maxPlayers: 6,
      getCreateOptions: function () {
        var starter = pickStarterWord('');
        return {
          meta: { label: 'Phòng Nối Từ' },
          initialState: {
            status: 'waiting',
            chain: [{ word: starter, owner: 'start', name: 'Bắt đầu' }],
            usedWords: [starter],
            currentWord: starter,
            requiredSyllable: starter.split(' ')[1],
            turnOrder: [],
            turnUid: '',
            eliminated: {},
            winnerUid: '',
            seq: 0
          }
        };
      },
      onEnterRoom: function (code) {
        enterOnlineRoom(code);
      }
    });
  }

  // ---------- Gắn sự kiện ----------
  function bindEvents() {
    elForm.addEventListener('submit', handlePlayerSubmit);
    elBtnHint.addEventListener('click', useHint);
    elBtnSwap.addEventListener('click', swapWord);
    elBtnSurrender.addEventListener('click', surrenderGame);
    elBtnRestart.addEventListener('click', function () { startNewGame(true); });
    elModalReplay.addEventListener('click', function () { startNewGame(true); });
    elModalInspect.addEventListener('click', function () {
      if (AudioFX) AudioFX.playClick();
      elOverlay.hidden = true;
    });

    if (elModeAiBtn) {
      elModeAiBtn.addEventListener('click', function () {
        if (state.mode === 'ai') return;
        disconnectOnline(true);
        state.mode = 'ai';
        startNewGame(true);
      });
    }
    if (elModeOnlineBtn) {
      elModeOnlineBtn.addEventListener('click', function () {
        if (AudioFX) AudioFX.playClick();
        openOnlineLobby();
      });
    }
    if (elStartOnline) {
      elStartOnline.addEventListener('click', function () {
        if (state.roomData) startOnlineRound(state.roomData);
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
        if (AudioFX) AudioFX.playClick();
        disconnectOnline(true);
        state.mode = 'ai';
        startNewGame(false);
      });
    }

    document.addEventListener('visibilitychange', function () {
      if (state.gameOver || state.aiThinking) return;
      if (document.hidden) {
        state.pausedForTab = true;
        state.remainingMs = Math.max(0, state.turnDeadlineMs - Date.now());
      } else if (state.pausedForTab) {
        startTurnTimer(state.remainingMs);
      }
    });

    window.addEventListener('mindarena:statschange', updateMetricsUI);
    window.addEventListener('resize', function () {
      if (particles.length > 0) resizeParticleCanvas();
    });

    if (window.MindArenaEmotions && typeof window.MindArenaEmotions.mountEmoteBar === 'function') {
      var aiReplies = [
        { mood: 'happy', emoji: '😏', say: 'Thách nối được!' },
        { mood: 'hype',  emoji: '🔥', say: 'Cháy luôn bạn!' },
        { mood: 'happy', emoji: '😂', say: 'Cà khịa nhẹ nè!' },
        { mood: 'shock', emoji: '🤖', say: 'Căng dữ ta!' }
      ];
      window.MindArenaEmotions.mountEmoteBar(document.getElementById('nt-emote-bar'), function (item) {
        window.MindArenaEmotions.setMood(document.getElementById('nt-mascot-player'), 'hype', item.e, item.say, 1800, 'hype');
        setTimeout(function () {
          var r = aiReplies[(Math.random() * aiReplies.length) | 0];
          window.MindArenaEmotions.setMood(document.getElementById('nt-mascot-ai'), r.mood, r.emoji, r.say, 1800);
        }, 420);
      });
    }

    document.addEventListener('pointerdown', function unlockOnce() {
      if (AudioFX) AudioFX.unlock();
      document.removeEventListener('pointerdown', unlockOnce);
    }, { passive: true });
  }

  function init() {
    if (dictSet.size === 0) {
      setFeedback('Từ điển trống — vui lòng kiểm tra lại dictionary.js.', 'error');
      return;
    }
    bindEvents();
    startNewGame(false);

    if (Online) {
      var urlRoom = Online.getRoomFromUrl();
      if (urlRoom) {
        Online.joinRoom(urlRoom).then(function (res) {
          enterOnlineRoom(res.code);
        }).catch(function () {
          openOnlineLobby();
        });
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
