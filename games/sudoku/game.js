/**
 * MIND ARENA — Sudoku Zen 9x9 Controller
 * - Dùng window.SudokuGenerator để sinh đề duy nhất 1 nghiệm (Dễ / Trung bình / Khó)
 * - Highlight hàng, cột, khối 3x3 và toàn bộ ô cùng con số khi chọn ô
 * - Chế độ Ghi chú (Notes/Pencil), Gợi ý (tối đa 3 lần), Kiểm tra lỗi thời gian thực (tối đa 5 lỗi)
 * - Bàn phím số trực tiếp trên màn hình + phím tắt (1-9, Arrow, Backspace, N, H, Ctrl+Z)
 * - Lưu điểm cao & số trận thắng vào MindArenaStorage + kỷ lục theo từng mức độ
 */
(function () {
  'use strict';

  var GAME_ID = 'sudoku';
  var LOCAL_BEST_KEY = 'mind_arena_sudoku_best_v1';
  var MAX_MISTAKES = 5;
  var MAX_HINTS = 3;

  var SCORE_RULES = {
    easy:   { cell: 50,  group: 100, win: 400,  targetSec: 360, label: 'Dễ' },
    medium: { cell: 80,  group: 150, win: 800,  targetSec: 600, label: 'Trung bình' },
    hard:   { cell: 120, group: 220, win: 1400, targetSec: 900, label: 'Khó' }
  };

  var AudioFX = window.MindArenaAudio;
  var Storage = window.MindArenaStorage;
  var Online = window.MindArenaOnline;
  var Gen = window.SudokuGenerator;
  var EM = window.MindArenaEmotions;
  var elSdkMascot = document.getElementById('sdk-mascot');

  // ---------- Game State ----------
  var state = {
    difficulty: 'medium',
    puzzle: [],        // đề gốc (0 = trống)
    solution: [],      // nghiệm duy nhất
    board: [],         // trạng thái hiện tại
    cellType: [],      // 'given' | 'empty' | 'user' | 'hint' | 'error'
    notes: [],         // bitmask 9-bit cho ghi chú (digit 1..9 -> bit 0..8)
    rewarded: [],      // tránh xóa đi điền lại để cộng điểm nhiều lần
    completedRows: [],
    completedCols: [],
    completedBoxes: [],
    undoStack: [],
    selected: { r: -1, c: -1 },
    notesMode: false,
    hintsLeft: MAX_HINTS,
    mistakes: 0,
    score: 0,
    clues: 0,
    paused: false,
    gameOver: false,
    won: false,
    elapsedMs: 0,
    timerStartMs: 0,
    timerIntervalId: null,
    modalTimerId: null,
    // Online Race (cùng 1 đề Sudoku duy nhất 1 nghiệm)
    isOnline: false,
    roomCode: '',
    roomData: null,
    onlineSeq: -1,
    onlineUnsub: null
  };

  // ---------- DOM Refs ----------
  var elGrid = document.getElementById('sdk-grid');
  var elBoardInner = document.getElementById('sdk-board-inner');
  var elPauseOverlay = document.getElementById('sdk-pause-overlay');
  var elPauseBtn = document.getElementById('sdk-pause-btn');
  var elPauseBtnLabel = document.getElementById('sdk-pause-label');
  var elPauseResumeBtn = document.getElementById('sdk-resume-btn');

  var elTimer = document.getElementById('sdk-timer');
  var elMistakes = document.getElementById('sdk-mistakes');
  var elScore = document.getElementById('sdk-score');

  var elBtnUndo = document.getElementById('btn-undo');
  var elBtnErase = document.getElementById('btn-erase');
  var elBtnNotes = document.getElementById('btn-notes');
  var elNotesBadge = document.getElementById('notes-badge');
  var elBtnHint = document.getElementById('btn-hint');
  var elHintBadge = document.getElementById('hint-badge');
  var elBtnNew = document.getElementById('btn-new-game');

  var elNumpad = document.getElementById('sdk-numpad');
  var elMetaClues = document.getElementById('meta-clues');
  var elMetaHigh = document.getElementById('meta-high-score');
  var elMetaWins = document.getElementById('meta-total-wins');
  var elMetaModeTime = document.getElementById('meta-mode-best-time');

  var elOverlay = document.getElementById('sdk-overlay');
  var elModal = document.getElementById('sdk-modal');
  var elModalBadge = document.getElementById('sdk-modal-badge');
  var elModalTitle = document.getElementById('sdk-modal-title');
  var elModalSub = document.getElementById('sdk-modal-sub');
  var elModalTime = document.getElementById('sdk-modal-time');
  var elModalScore = document.getElementById('sdk-modal-score');
  var elModalMistakes = document.getElementById('sdk-modal-mistakes');
  var elModalWins = document.getElementById('sdk-modal-wins');
  var elModalHigh = document.getElementById('sdk-modal-high');
  var elModalInspect = document.getElementById('sdk-modal-inspect');
  var elModalNew = document.getElementById('sdk-modal-new');

  var elConfetti = document.getElementById('confetti-canvas');
  var elModeSolo = document.getElementById('sdk-mode-solo');
  var elModeOnline = document.getElementById('sdk-mode-online');
  var elRoomStrip = document.getElementById('sdk-room-strip');
  var elRoomCode = document.getElementById('sdk-room-code');
  var elRoomStatus = document.getElementById('sdk-room-status');
  var elStartOnline = document.getElementById('sdk-start-online');
  var elCopyInvite = document.getElementById('sdk-copy-invite');
  var elLeaveRoom = document.getElementById('sdk-leave-room');
  var elRoomPlayers = document.getElementById('sdk-room-players');
  var elBoardShell = document.getElementById('sdk-board-shell');
  var el3dWrap = document.getElementById('sdk-3d-wrap');
  var elView3dBtn = document.getElementById('sdk-view-3d');
  var elView2dBtn = document.getElementById('sdk-view-2d');
  var elCamBtn = document.getElementById('sdk-cam-preset');
  var elCamLabel = document.getElementById('sdk-cam-label');
  var view3dOn = true;

  function sync3DBoard() {
    if (window.Sudoku3D && window.Sudoku3D.isReady()) {
      window.Sudoku3D.syncBoard(state);
    }
  }

  function setSudokuView(use3d) {
    view3dOn = Boolean(use3d);
    if (elView3dBtn) {
      elView3dBtn.classList.toggle('is-active', view3dOn);
      elView3dBtn.setAttribute('aria-pressed', view3dOn ? 'true' : 'false');
    }
    if (elView2dBtn) {
      elView2dBtn.classList.toggle('is-active', !view3dOn);
      elView2dBtn.setAttribute('aria-pressed', !view3dOn ? 'true' : 'false');
    }
    if (elCamBtn) elCamBtn.hidden = !view3dOn;
    if (elBoardShell) elBoardShell.classList.toggle('is-view-3d', view3dOn);
    if (view3dOn && window.Sudoku3D && window.Sudoku3D.isReady()) {
      window.Sudoku3D.resize();
      sync3DBoard();
    }
  }

  function tryMountSudoku3D() {
    if (!window.Sudoku3D || !el3dWrap) return;
    if (window.Sudoku3D.isReady()) { sync3DBoard(); return; }
    var ok = window.Sudoku3D.mount(el3dWrap, {
      onCellSelect: function (r, c) { selectCell(r, c); }
    });
    if (ok && elBoardShell) {
      elBoardShell.classList.add('is-3d-ready');
      setSudokuView(view3dOn);
    } else if (elBoardShell) {
      elBoardShell.classList.remove('is-3d-ready', 'is-view-3d');
      setSudokuView(false);
    }
  }

  var cellButtons = [];
  var numButtons = {};

  // ---------- Helpers ----------
  function boxIndex(r, c) {
    return ((r / 3) | 0) * 3 + ((c / 3) | 0);
  }

  function createMatrix(fillVal) {
    var m = [];
    for (var r = 0; r < 9; r++) {
      var row = [];
      for (var c = 0; c < 9; c++) row.push(fillVal);
      m.push(row);
    }
    return m;
  }

  function formatTime(totalSeconds) {
    var sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    var mins = Math.floor(sec / 60);
    var rem = sec % 60;
    return String(mins).padStart(2, '0') + ':' + String(rem).padStart(2, '0');
  }

  function readLocalBests() {
    try {
      var raw = window.localStorage.getItem(LOCAL_BEST_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (err) {
      return {};
    }
  }

  function saveLocalBestTime(difficulty, seconds) {
    var data = readLocalBests();
    var prev = Number(data[difficulty]) || 0;
    if (seconds > 0 && (prev === 0 || seconds < prev)) {
      data[difficulty] = seconds;
      try {
        window.localStorage.setItem(LOCAL_BEST_KEY, JSON.stringify(data));
      } catch (err) {
        // Ignore
      }
      return { updated: true, best: seconds };
    }
    return { updated: false, best: prev };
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
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = window.innerWidth;
    var h = window.innerHeight;
    elConfetti.width = Math.floor(w * dpr);
    elConfetti.height = Math.floor(h * dpr);
    var ctx = elConfetti.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    stopConfetti();
    var palette = ['#f59e0b', '#fcd34d', '#34d399', '#38bdf8', '#c084fc', '#fffbeb'];
    for (var i = 0; i < 130; i++) {
      var left = i % 2 === 0;
      confettiParticles.push({
        x: left ? w * 0.2 : w * 0.8,
        y: h * 0.65,
        vx: (left ? 1 : -1) * (2.5 + Math.random() * 6.5) + (Math.random() - 0.5) * 2.5,
        vy: -(9.5 + Math.random() * 7.6),
        size: 5 + Math.random() * 6,
        ratio: 0.45 + Math.random() * 0.55,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.26,
        sway: Math.random() * Math.PI * 2,
        color: palette[(Math.random() * palette.length) | 0],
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
  function getElapsedMs() {
    if (state.paused || state.gameOver || state.timerIntervalId === null) {
      return state.elapsedMs;
    }
    return state.elapsedMs + (Date.now() - state.timerStartMs);
  }

  function stopTimer() {
    if (state.timerIntervalId !== null) {
      clearInterval(state.timerIntervalId);
      state.timerIntervalId = null;
    }
  }

  function startTimer() {
    if (state.gameOver || state.paused) return;
    stopTimer();
    state.timerStartMs = Date.now();
    state.timerIntervalId = setInterval(function () {
      elTimer.textContent = formatTime(Math.floor(getElapsedMs() / 1000));
    }, 250);
  }

  function setPaused(paused) {
    if (state.gameOver) return;
    if (paused === state.paused) return;

    if (paused) {
      state.elapsedMs = getElapsedMs();
      stopTimer();
      state.paused = true;
    } else {
      state.paused = false;
      startTimer();
    }

    elBoardInner.classList.toggle('is-paused', state.paused);
    elPauseOverlay.hidden = !state.paused;
    elPauseBtnLabel.textContent = state.paused ? 'Tiếp tục' : 'Tạm dừng';
    elPauseBtn.setAttribute('aria-pressed', state.paused ? 'true' : 'false');
    sync3DBoard();
    updateControlsUI();
  }

  // ---------- DOM Builders ----------
  function buildGridDOM() {
    elGrid.innerHTML = '';
    cellButtons = [];
    var frag = document.createDocumentFragment();

    for (var r = 0; r < 9; r++) {
      var row = [];
      for (var c = 0; c < 9; c++) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sdk-cell';
        if (boxIndex(r, c) % 2 === 1) {
          btn.classList.add('is-box-alt');
        }
        btn.setAttribute('data-row', String(r));
        btn.setAttribute('data-col', String(c));
        btn.setAttribute('role', 'gridcell');
        btn.setAttribute('aria-label', 'Ô hàng ' + (r + 1) + ', cột ' + (c + 1));
        frag.appendChild(btn);
        row.push(btn);
      }
      cellButtons.push(row);
    }

    elGrid.appendChild(frag);
  }

  function buildNumpadDOM() {
    elNumpad.innerHTML = '';
    numButtons = {};
    var frag = document.createDocumentFragment();

    for (var d = 1; d <= 9; d++) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sdk-num-btn';
      btn.setAttribute('data-digit', String(d));
      btn.setAttribute('aria-label', 'Điền số ' + d);
      btn.innerHTML =
        '<span>' + d + '</span>' +
        '<span class="sdk-num-btn__rem" data-rem="' + d + '">9</span>';
      frag.appendChild(btn);
      numButtons[d] = btn;
    }

    elNumpad.appendChild(frag);
  }

  // ---------- Rendering ----------
  function renderCellContent(r, c, matchDigit) {
    var btn = cellButtons[r][c];
    var val = state.board[r][c];
    var type = state.cellType[r][c];

    btn.classList.toggle('is-given', type === 'given');
    btn.classList.toggle('is-user', type === 'user');
    btn.classList.toggle('is-hint', type === 'hint');
    btn.classList.toggle('is-error', type === 'error');

    if (val > 0) {
      btn.innerHTML = '<span class="sdk-cell__val">' + val + '</span>';
      var statusLabel = type === 'given' ? 'đề bài' : (type === 'error' ? 'chưa đúng' : (type === 'hint' ? 'gợi ý' : 'đã điền'));
      btn.setAttribute('aria-label', 'Hàng ' + (r + 1) + ', cột ' + (c + 1) + ', số ' + val + ' (' + statusLabel + ')');
      return;
    }

    var mask = state.notes[r][c];
    if (mask > 0) {
      var html = '<span class="sdk-notes" aria-hidden="true">';
      var noteList = [];
      for (var d = 1; d <= 9; d++) {
        var on = (mask & (1 << (d - 1))) !== 0;
        if (on) noteList.push(d);
        var cls = 'sdk-note' + (on && matchDigit === d ? ' is-match-note' : '');
        html += '<span class="' + cls + '">' + (on ? d : '') + '</span>';
      }
      html += '</span>';
      btn.innerHTML = html;
      btn.setAttribute('aria-label', 'Hàng ' + (r + 1) + ', cột ' + (c + 1) + ', ghi chú: ' + noteList.join(', '));
    } else {
      btn.innerHTML = '';
      btn.setAttribute('aria-label', 'Hàng ' + (r + 1) + ', cột ' + (c + 1) + ', trống');
    }
  }

  function renderHighlightsAndBoard() {
    var sr = state.selected.r;
    var sc = state.selected.c;
    var hasSel = sr >= 0 && sc >= 0;
    var selBox = hasSel ? boxIndex(sr, sc) : -1;
    var matchDigit = hasSel ? state.board[sr][sc] : 0;

    for (var r = 0; r < 9; r++) {
      for (var c = 0; c < 9; c++) {
        var btn = cellButtons[r][c];
        var isSel = hasSel && r === sr && c === sc;
        var isPeer = hasSel && !isSel && (r === sr || c === sc || boxIndex(r, c) === selBox);
        var isSame = hasSel && !isSel && matchDigit > 0 && state.board[r][c] === matchDigit;

        btn.classList.toggle('is-selected', isSel);
        btn.classList.toggle('is-peer', isPeer);
        btn.classList.toggle('is-same-num', isSame);

        renderCellContent(r, c, matchDigit);
      }
    }
    sync3DBoard();
  }

  function updateNumpadRemaining() {
    var counts = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (var r = 0; r < 9; r++) {
      for (var c = 0; c < 9; c++) {
        var v = state.board[r][c];
        if (v >= 1 && v <= 9 && v === state.solution[r][c]) {
          counts[v]++;
        }
      }
    }

    for (var d = 1; d <= 9; d++) {
      var remaining = Math.max(0, 9 - counts[d]);
      var btn = numButtons[d];
      var remEl = btn.querySelector('[data-rem="' + d + '"]');
      if (remEl) remEl.textContent = remaining > 0 ? String(remaining) : '✓';
      // Trong chế độ Ghi chú vẫn cho phép bấm nhẹ, chỉ mờ khi đã đủ 9/9 đúng
      btn.classList.toggle('is-complete', remaining === 0);
    }
  }

  function updateControlsUI() {
    elMistakes.textContent = state.mistakes + ' / ' + MAX_MISTAKES;
    elMistakes.classList.toggle('has-error', state.mistakes > 0 && state.mistakes < MAX_MISTAKES);
    elMistakes.classList.toggle('is-full', state.mistakes >= MAX_MISTAKES);
    elScore.textContent = state.score.toLocaleString('vi-VN');
    elTimer.textContent = formatTime(Math.floor(getElapsedMs() / 1000));

    // Notes button
    elBtnNotes.classList.toggle('is-active', state.notesMode);
    elBtnNotes.setAttribute('aria-pressed', state.notesMode ? 'true' : 'false');
    elNotesBadge.textContent = state.notesMode ? 'BẬT' : 'TẮT';
    elNotesBadge.classList.toggle('is-off', !state.notesMode);

    // Hint button
    elHintBadge.textContent = String(state.hintsLeft);
    elHintBadge.classList.toggle('is-empty', state.hintsLeft <= 0);
    elBtnHint.disabled = state.gameOver || state.paused || state.hintsLeft <= 0;

    // Undo / Erase buttons
    elBtnUndo.disabled = state.gameOver || state.paused || state.undoStack.length === 0;
    var hasEditableSelection = false;
    if (state.selected.r >= 0) {
      var ct = state.cellType[state.selected.r][state.selected.c];
      var nm = state.notes[state.selected.r][state.selected.c];
      hasEditableSelection = (ct === 'user' || ct === 'error' || (ct === 'empty' && nm > 0));
    }
    elBtnErase.disabled = state.gameOver || state.paused || !hasEditableSelection;

    // Difficulty buttons
    document.querySelectorAll('[data-diff]').forEach(function (btn) {
      var active = btn.getAttribute('data-diff') === state.difficulty;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    // Meta stats
    elMetaClues.textContent = state.clues + ' / 81';
    if (Storage) {
      var stats = Storage.getGameStats(GAME_ID);
      elMetaHigh.textContent = stats.highScore > 0 ? stats.highScore.toLocaleString('vi-VN') : '—';
      elMetaWins.textContent = stats.wins.toLocaleString('vi-VN');
    }
    var bests = readLocalBests();
    var modeBestSec = Number(bests[state.difficulty]) || 0;
    elMetaModeTime.textContent = modeBestSec > 0 ? formatTime(modeBestSec) : '—';

    updateNumpadRemaining();
  }

  function pulseCells(cells, className, duration) {
    var kind3d = className === 'just-error' ? 'error' : (className === 'just-placed' ? 'placed' : (className === 'just-group-done' ? 'group' : ''));
    cells.forEach(function (pos) {
      var el = cellButtons[pos.r][pos.c];
      el.classList.remove(className);
      void el.offsetWidth;
      el.classList.add(className);
      if (kind3d && window.Sudoku3D && window.Sudoku3D.isReady()) {
        window.Sudoku3D.pulseCell(pos.r, pos.c, kind3d);
      }
      setTimeout(function () {
        el.classList.remove(className);
      }, duration || 650);
    });
  }

  // ---------- Peer Notes Cleanup & Group Completion ----------
  function clearPeerNotesForDigit(r, c, digit) {
    var bit = 1 << (digit - 1);
    var cleared = [];
    var bRow = ((r / 3) | 0) * 3;
    var bCol = ((c / 3) | 0) * 3;
    var seen = {};

    function check(rr, cc) {
      var key = rr + ',' + cc;
      if (seen[key] || (rr === r && cc === c)) return;
      seen[key] = true;
      if (state.board[rr][cc] === 0 && (state.notes[rr][cc] & bit)) {
        state.notes[rr][cc] &= ~bit;
        cleared.push({ r: rr, c: cc, bit: bit });
      }
    }

    for (var i = 0; i < 9; i++) {
      check(r, i);
      check(i, c);
      check(bRow + ((i / 3) | 0), bCol + (i % 3));
    }
    return cleared;
  }

  function checkCompletedGroups(r, c) {
    var rule = SCORE_RULES[state.difficulty];
    var flashed = [];
    var completedNow = 0;

    // Row
    if (!state.completedRows[r]) {
      var rowOk = true;
      for (var cc = 0; cc < 9; cc++) {
        if (state.board[r][cc] !== state.solution[r][cc]) { rowOk = false; break; }
      }
      if (rowOk) {
        state.completedRows[r] = true;
        completedNow++;
        for (var c2 = 0; c2 < 9; c2++) flashed.push({ r: r, c: c2 });
      }
    }

    // Col
    if (!state.completedCols[c]) {
      var colOk = true;
      for (var rr = 0; rr < 9; rr++) {
        if (state.board[rr][c] !== state.solution[rr][c]) { colOk = false; break; }
      }
      if (colOk) {
        state.completedCols[c] = true;
        completedNow++;
        for (var r2 = 0; r2 < 9; r2++) flashed.push({ r: r2, c: c });
      }
    }

    // Box
    var b = boxIndex(r, c);
    if (!state.completedBoxes[b]) {
      var bRow = ((r / 3) | 0) * 3;
      var bCol = ((c / 3) | 0) * 3;
      var boxOk = true;
      for (var dr = 0; dr < 3; dr++) {
        for (var dc = 0; dc < 3; dc++) {
          if (state.board[bRow + dr][bCol + dc] !== state.solution[bRow + dr][bCol + dc]) {
            boxOk = false;
            break;
          }
        }
        if (!boxOk) break;
      }
      if (boxOk) {
        state.completedBoxes[b] = true;
        completedNow++;
        for (var dr2 = 0; dr2 < 3; dr2++) {
          for (var dc2 = 0; dc2 < 3; dc2++) {
            flashed.push({ r: bRow + dr2, c: bCol + dc2 });
          }
        }
      }
    }

    if (completedNow > 0) {
      state.score += completedNow * rule.group;
      pulseCells(flashed, 'just-group-done', 680);
      if (EM) {
        EM.slam('✨ HOÀN THÀNH KHỐI!', 'emerald');
        EM.setMood(elSdkMascot, 'hype', '🤩', 'Hoàn thành mượt quá!', 2200, 'hype');
      }
      if (AudioFX && typeof AudioFX.playMatch === 'function') {
        AudioFX.playMatch(Math.min(6, completedNow));
      }
    }
  }

  function isBoardSolved() {
    for (var r = 0; r < 9; r++) {
      for (var c = 0; c < 9; c++) {
        if (state.board[r][c] !== state.solution[r][c]) return false;
      }
    }
    return true;
  }

  // ---------- Actions ----------
  function selectCell(r, c) {
    if (state.paused) return;
    if (r < 0 || r > 8 || c < 0 || c > 8) return;
    state.selected.r = r;
    state.selected.c = c;
    renderHighlightsAndBoard();
    updateControlsUI();
    if (AudioFX && typeof AudioFX.playHover === 'function') {
      AudioFX.playHover();
    }
  }

  function inputDigit(digit) {
    if (state.gameOver || state.paused) return;
    var r = state.selected.r;
    var c = state.selected.c;
    if (r < 0 || c < 0) return;

    var type = state.cellType[r][c];
    if (type === 'given' || type === 'hint') return;

    // Chế độ Ghi chú (Pencil mode)
    if (state.notesMode) {
      if (state.board[r][c] !== 0 && type !== 'error') return;
      if (type === 'error') {
        // Khi gõ ghi chú lên ô đang sai thì lưu giá trị cũ rồi xóa số sai trước
        var oldErrorVal = state.board[r][c];
        state.board[r][c] = 0;
        state.cellType[r][c] = 'empty';
      }
      var bit = 1 << (digit - 1);
      var prevNotes = state.notes[r][c];
      state.undoStack.push({
        r: r,
        c: c,
        prevVal: type === 'error' ? oldErrorVal : 0,
        prevType: type,
        prevNotes: prevNotes,
        peerNotes: []
      });
      state.notes[r][c] ^= bit;
      if (AudioFX && typeof AudioFX.playClick === 'function') {
        AudioFX.playClick();
      }
      renderHighlightsAndBoard();
      updateControlsUI();
      return;
    }

    // Chế độ điền số chính thức (tránh trừ lỗi kép khi bấm lặp lại cùng một số đang hiển thị)
    if (state.board[r][c] === digit) return;

    var prevSnapshot = {
      r: r,
      c: c,
      prevVal: state.board[r][c],
      prevType: type,
      prevNotes: state.notes[r][c],
      peerNotes: []
    };

    if (digit === state.solution[r][c]) {
      // Đúng!
      state.board[r][c] = digit;
      state.cellType[r][c] = 'user';
      state.notes[r][c] = 0;
      prevSnapshot.peerNotes = clearPeerNotesForDigit(r, c, digit);
      state.undoStack.push(prevSnapshot);

      if (!state.rewarded[r][c]) {
        state.rewarded[r][c] = true;
        state.score += SCORE_RULES[state.difficulty].cell;
      }

      if (AudioFX && typeof AudioFX.playMove === 'function') {
        AudioFX.playMove();
      }
      renderHighlightsAndBoard();
      pulseCells([{ r: r, c: c }], 'just-placed', 280);
      checkCompletedGroups(r, c);
      updateControlsUI();
      pushSudokuProgress('playing');

      if (isBoardSolved()) {
        finishGame(true);
      }
    } else {
      // Sai -> kiểm tra thời gian thực, tối đa 5 lỗi
      state.board[r][c] = digit;
      state.cellType[r][c] = 'error';
      state.notes[r][c] = 0;
      state.mistakes += 1;
      state.undoStack.push(prevSnapshot);

      if (AudioFX && typeof AudioFX.playMismatch === 'function') {
        AudioFX.playMismatch();
      }
      if (EM) {
        var leftLives = Math.max(0, MAX_MISTAKES - state.mistakes);
        EM.setMood(elSdkMascot, 'shock', '😱', leftLives > 0 ? ('Ối sai! Còn ' + leftLives + ' mạng!') : 'Hết mạng rồi 😭', 2200, 'danger');
        EM.shake(elBoardShell);
      }
      renderHighlightsAndBoard();
      pulseCells([{ r: r, c: c }], 'just-error', 400);
      updateControlsUI();
      pushSudokuProgress('playing');

      if (state.mistakes >= MAX_MISTAKES) {
        finishGame(false);
      }
    }
  }

  function eraseSelected() {
    if (state.gameOver || state.paused) return;
    var r = state.selected.r;
    var c = state.selected.c;
    if (r < 0 || c < 0) return;
    var type = state.cellType[r][c];
    if (type === 'given' || type === 'hint') return;
    if (state.board[r][c] === 0 && state.notes[r][c] === 0) return;

    state.undoStack.push({
      r: r,
      c: c,
      prevVal: state.board[r][c],
      prevType: type,
      prevNotes: state.notes[r][c],
      peerNotes: []
    });

    state.board[r][c] = 0;
    state.cellType[r][c] = 'empty';
    state.notes[r][c] = 0;

    if (AudioFX) AudioFX.playClick();
    renderHighlightsAndBoard();
    updateControlsUI();
  }

  function undoLastMove() {
    if (state.gameOver || state.paused || state.undoStack.length === 0) return;
    var snap = state.undoStack.pop();
    state.board[snap.r][snap.c] = snap.prevVal;
    state.cellType[snap.r][snap.c] = snap.prevType;
    state.notes[snap.r][snap.c] = snap.prevNotes;

    if (snap.peerNotes && snap.peerNotes.length > 0) {
      snap.peerNotes.forEach(function (pn) {
        if (state.board[pn.r][pn.c] === 0) {
          state.notes[pn.r][pn.c] |= pn.bit;
        }
      });
    }

    state.selected.r = snap.r;
    state.selected.c = snap.c;

    if (AudioFX) AudioFX.playClick();
    renderHighlightsAndBoard();
    updateControlsUI();
  }

  function useHint() {
    if (state.gameOver || state.paused || state.hintsLeft <= 0) return;

    // Ưu tiên ô đang chọn nếu trống/sai; nếu không chọn ô ít ứng viên nhất
    var targetR = -1;
    var targetC = -1;

    if (state.selected.r >= 0) {
      var sr = state.selected.r;
      var sc = state.selected.c;
      var st = state.cellType[sr][sc];
      if (st === 'empty' || st === 'error') {
        targetR = sr;
        targetC = sc;
      }
    }

    if (targetR === -1) {
      var minCand = 10;
      for (var r = 0; r < 9; r++) {
        for (var c = 0; c < 9; c++) {
          if (state.board[r][c] === state.solution[r][c]) continue;
          var cands = Gen.getCandidates(state.board, r, c);
          var count = cands.length > 0 ? cands.length : 1;
          if (count < minCand) {
            minCand = count;
            targetR = r;
            targetC = c;
          }
        }
      }
    }

    if (targetR === -1) return;

    var correctVal = state.solution[targetR][targetC];
    state.hintsLeft -= 1;
    state.board[targetR][targetC] = correctVal;
    state.cellType[targetR][targetC] = 'hint';
    state.notes[targetR][targetC] = 0;
    state.rewarded[targetR][targetC] = true;
    // Loại bỏ các thao tác undo cũ trên ô gợi ý để không vô tình ghi đè ô đã khóa
    state.undoStack = state.undoStack.filter(function (item) {
      return !(item.r === targetR && item.c === targetC);
    });
    clearPeerNotesForDigit(targetR, targetC, correctVal);

    state.selected.r = targetR;
    state.selected.c = targetC;

    if (AudioFX && typeof AudioFX.playMatch === 'function') {
      AudioFX.playMatch(2);
    }

    renderHighlightsAndBoard();
    pulseCells([{ r: targetR, c: targetC }], 'just-placed', 340);
    checkCompletedGroups(targetR, targetC);
    updateControlsUI();

    if (isBoardSolved()) {
      finishGame(true);
    }
  }

  function toggleNotesMode() {
    if (state.gameOver || state.paused) return;
    state.notesMode = !state.notesMode;
    if (AudioFX) AudioFX.playClick();
    updateControlsUI();
  }

  function finishGame(won) {
    state.elapsedMs = getElapsedMs();
    stopTimer();
    state.gameOver = true;
    state.won = won;
    state.paused = false;

    var totalSec = Math.max(1, Math.floor(state.elapsedMs / 1000));
    var rule = SCORE_RULES[state.difficulty];
    var isNewHigh = false;
    var totalWins = Storage ? Storage.getWins(GAME_ID) : 0;
    var bestScore = Storage ? Storage.getHighScore(GAME_ID) : 0;

    if (won) {
      var noMistakeBonus = state.mistakes === 0 ? 300 : 0;
      var hintBonus = state.hintsLeft * 100;
      var speedBonus = Math.max(0, Math.round((rule.targetSec - totalSec) * 1.2));
      state.score += rule.win + noMistakeBonus + hintBonus + Math.min(500, speedBonus);

      saveLocalBestTime(state.difficulty, totalSec);

      if (Storage) {
        var res = Storage.recordGameResult(GAME_ID, { won: true, score: state.score });
        if (res) {
          isNewHigh = res.isNewHigh;
          totalWins = res.stats.wins;
          bestScore = res.stats.highScore;
        }
      }
      if (AudioFX) AudioFX.playWin();
      if (window.Sudoku3D && window.Sudoku3D.isReady()) {
        window.Sudoku3D.triggerWinFireworks();
      }
      pushSudokuProgress('finished');
      launchConfetti();
    } else {
      pushSudokuProgress('out');
      if (Storage) {
        var lossRes = Storage.recordGameResult(GAME_ID, { won: false });
        if (lossRes) {
          totalWins = lossRes.stats.wins;
          bestScore = lossRes.stats.highScore;
        }
      }
      if (AudioFX) AudioFX.playLose();
    }

    updateControlsUI();

    // Hiển thị Modal kết quả
    var accent = won ? '#f59e0b' : '#fb7185';
    var accentRgb = won ? '245, 158, 11' : '251, 113, 133';
    elModal.style.setProperty('--res-accent', accent);
    elModal.style.setProperty('--res-accent-rgb', accentRgb);

    if (won) {
      elModalBadge.textContent = isNewHigh ? 'KỶ LỤC MỚI' : 'HOÀN THÀNH';
      elModalTitle.textContent = isNewHigh ? 'Kỷ lục điểm số mới!' : 'Xuất sắc! Hoàn thành!';
      elModalSub.textContent = 'Bạn đã giải trọn vẹn bảng Sudoku mức ' + rule.label + '.';
    } else {
      elModalBadge.textContent = 'HẾT LƯỢT LỖI';
      elModalTitle.textContent = 'Quá ' + MAX_MISTAKES + ' lỗi rồi!';
      elModalSub.textContent = 'Đừng nản chí — hãy thử một đề Sudoku mới ngay nhé.';
    }

    elModalTime.textContent = formatTime(totalSec);
    elModalScore.textContent = state.score.toLocaleString('vi-VN');
    elModalMistakes.textContent = state.mistakes + ' / ' + MAX_MISTAKES;
    elModalHigh.textContent = bestScore > 0 ? bestScore.toLocaleString('vi-VN') : '—';
    elModalWins.textContent = totalWins.toLocaleString('vi-VN');

    if (state.modalTimerId !== null) clearTimeout(state.modalTimerId);
    state.modalTimerId = setTimeout(function () {
      state.modalTimerId = null;
      if (state.gameOver) elOverlay.hidden = false;
    }, won ? 420 : 200);
  }

  function startNewGame(difficulty, playSound, sharedGenerated) {
    if (playSound && AudioFX) AudioFX.playClick();
    if (difficulty && SCORE_RULES[difficulty]) {
      state.difficulty = difficulty;
    }

    stopTimer();
    stopConfetti();
    if (window.Sudoku3D && window.Sudoku3D.isReady() && typeof window.Sudoku3D.clearFireworks === 'function') {
      window.Sudoku3D.clearFireworks();
    }
    if (state.modalTimerId !== null) {
      clearTimeout(state.modalTimerId);
      state.modalTimerId = null;
    }

    elOverlay.hidden = true;
    elPauseOverlay.hidden = true;
    elBoardInner.classList.remove('is-paused');
    elPauseBtnLabel.textContent = 'Tạm dừng';
    elPauseBtn.setAttribute('aria-pressed', 'false');

    // Dùng đề chung từ phòng Online hoặc sinh đề duy nhất 1 nghiệm mới
    var generated = sharedGenerated || Gen.generate(state.difficulty);
    state.puzzle = generated.puzzle;
    state.solution = generated.solution;
    state.clues = generated.clues;
    state.board = createMatrix(0);
    state.cellType = createMatrix('empty');
    state.notes = createMatrix(0);
    state.rewarded = createMatrix(false);
    state.completedRows = new Array(9).fill(false);
    state.completedCols = new Array(9).fill(false);
    state.completedBoxes = new Array(9).fill(false);
    state.undoStack = [];
    state.selected = { r: -1, c: -1 };
    state.notesMode = false;
    state.hintsLeft = MAX_HINTS;
    state.mistakes = 0;
    state.score = 0;
    state.paused = false;
    state.gameOver = false;
    state.won = false;
    state.elapsedMs = 0;

    for (var r = 0; r < 9; r++) {
      for (var c = 0; c < 9; c++) {
        var v = state.puzzle[r][c];
        state.board[r][c] = v;
        state.cellType[r][c] = v > 0 ? 'given' : 'empty';
        state.rewarded[r][c] = v > 0;
        if (state.selected.r === -1 && v === 0) {
          state.selected = { r: r, c: c };
        }
      }
    }

    renderHighlightsAndBoard();
    updateControlsUI();
    startTimer();
  }

  // ---------- Online Race Mode (cùng 1 đề Sudoku duy nhất 1 nghiệm) ----------
  function countCorrectlyFilled() {
    var filled = 0;
    for (var r = 0; r < 9; r++) {
      for (var c = 0; c < 9; c++) {
        if (state.puzzle[r][c] === 0 && state.board[r][c] === state.solution[r][c]) filled++;
      }
    }
    return filled;
  }

  function pushSudokuProgress(status) {
    if (!state.isOnline || !Online || !state.roomCode) return;
    var totalToFill = Math.max(1, 81 - state.clues);
    Online.updatePlayer(state.roomCode, {
      progress: Math.round((countCorrectlyFilled() / totalToFill) * 100),
      score: state.score,
      mistakes: state.mistakes,
      status: status || 'playing'
    }).catch(function () {});
  }

  function disconnectOnline(doLeave) {
    if (state.onlineUnsub) { state.onlineUnsub(); state.onlineUnsub = null; }
    var old = state.roomCode;
    state.isOnline = false;
    state.roomCode = '';
    state.roomData = null;
    state.onlineSeq = -1;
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
    elRoomStatus.textContent = started ? 'Đang đua cùng 1 đề' : ('Chờ (' + uids.length + '/6 người)');
    elStartOnline.hidden = !(isHost && !started);

    uids.sort(function (a, b) {
      var pa = players[a];
      var pb = players[b];
      if ((pb.progress || 0) !== (pa.progress || 0)) return (pb.progress || 0) - (pa.progress || 0);
      return (pb.score || 0) - (pa.score || 0);
    });

    elRoomPlayers.innerHTML = '';
    uids.forEach(function (uid) {
      var p = players[uid];
      var card = document.createElement('div');
      card.className = 'ma-room-player' + (p.status === 'finished' ? ' is-active' : '') + (p.status === 'out' ? ' is-out' : '');
      card.innerHTML =
        '<span class="ma-avatar" style="background:' + Online.escapeHtml(p.avatarColor || '#f59e0b') + ';">' +
          Online.escapeHtml(Online.getInitials(p.name || 'P')) +
          '<span class="ma-avatar__dot' + (p.online !== false ? ' is-online' : '') + '"></span>' +
        '</span>' +
        '<div class="ma-room-player__info">' +
          '<span class="ma-room-player__name">' + Online.escapeHtml(p.name || 'Player') + (uid === myUid ? ' (Bạn)' : '') + '</span>' +
          '<span class="ma-room-player__meta">' + (Number(p.progress) || 0) + '% · Lỗi ' + (Number(p.mistakes) || 0) + '/' + MAX_MISTAKES + '</span>' +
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
        startNewGame(state.difficulty, false);
        return;
      }
      state.roomData = room;
      var rs = room.state || {};
      var seq = Number(rs.seq) || 0;
      if (seq !== state.onlineSeq && Array.isArray(rs.puzzle) && Array.isArray(rs.solution)) {
        state.onlineSeq = seq;
        startNewGame(rs.difficulty || state.difficulty, false, {
          puzzle: rs.puzzle,
          solution: rs.solution,
          clues: Number(rs.clues) || 30,
          difficulty: rs.difficulty || state.difficulty
        });
      }
      renderOnlineStrip();
    });
    renderOnlineStrip();
  }

  function openOnlineLobby() {
    if (!Online) return;
    Online.openRoomLobbyModal({
      gameId: 'sudoku',
      gameTitle: 'Đua Sudoku Zen 9×9',
      maxPlayers: 6,
      getCreateOptions: function () {
        var g = Gen.generate(state.difficulty);
        return {
          meta: { label: SCORE_RULES[state.difficulty].label },
          initialState: { status: 'waiting', difficulty: state.difficulty, puzzle: g.puzzle, solution: g.solution, clues: g.clues, seq: 1 }
        };
      },
      onEnterRoom: function (code) { enterOnlineRoom(code); }
    });
  }

  // ---------- Event Binding ----------
  function bindEvents() {
    if (elView3dBtn) {
      elView3dBtn.addEventListener('click', function () {
        if (AudioFX) AudioFX.playClick();
        if (!window.Sudoku3D || !window.Sudoku3D.isReady()) tryMountSudoku3D();
        setSudokuView(true);
      });
    }
    if (elView2dBtn) {
      elView2dBtn.addEventListener('click', function () {
        if (AudioFX) AudioFX.playClick();
        setSudokuView(false);
      });
    }
    if (elCamBtn) {
      elCamBtn.addEventListener('click', function () {
        if (AudioFX) AudioFX.playClick();
        if (window.Sudoku3D && window.Sudoku3D.isReady()) {
          var res = window.Sudoku3D.cycleCamera();
          if (elCamLabel && res && res.label) elCamLabel.textContent = res.label;
        }
      });
    }
    window.addEventListener('sudoku3d:ready', tryMountSudoku3D);

    elGrid.addEventListener('click', function (event) {
      var cell = event.target.closest('.sdk-cell');
      if (!cell) return;
      var r = parseInt(cell.getAttribute('data-row'), 10);
      var c = parseInt(cell.getAttribute('data-col'), 10);
      selectCell(r, c);
    });

    if (elModeSolo) {
      elModeSolo.addEventListener('click', function () {
        if (!state.isOnline) return;
        disconnectOnline(true);
        startNewGame(state.difficulty, true);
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
        var g = Gen.generate(state.difficulty);
        Online.updateRoomMeta(state.roomCode, { status: 'playing' });
        Online.setRoomState(state.roomCode, { status: 'playing', difficulty: state.difficulty, puzzle: g.puzzle, solution: g.solution, clues: g.clues, seq: state.onlineSeq + 1 });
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
        startNewGame(state.difficulty, true);
      });
    }

    elNumpad.addEventListener('click', function (event) {
      var btn = event.target.closest('.sdk-num-btn');
      if (!btn) return;
      var digit = parseInt(btn.getAttribute('data-digit'), 10);
      if (digit >= 1 && digit <= 9) inputDigit(digit);
    });

    document.querySelectorAll('[data-diff]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var next = btn.getAttribute('data-diff');
        if (!SCORE_RULES[next] || next === state.difficulty) return;
        startNewGame(next, true);
      });
    });

    elBtnUndo.addEventListener('click', undoLastMove);
    elBtnErase.addEventListener('click', eraseSelected);
    elBtnNotes.addEventListener('click', toggleNotesMode);
    elBtnHint.addEventListener('click', useHint);
    elBtnNew.addEventListener('click', function () { startNewGame(state.difficulty, true); });

    elPauseBtn.addEventListener('click', function () {
      if (AudioFX) AudioFX.playClick();
      setPaused(!state.paused);
    });
    elPauseResumeBtn.addEventListener('click', function () {
      if (AudioFX) AudioFX.playClick();
      setPaused(false);
    });

    elModalNew.addEventListener('click', function () { startNewGame(state.difficulty, true); });
    elModalInspect.addEventListener('click', function () {
      if (AudioFX) AudioFX.playClick();
      elOverlay.hidden = true;
    });

    // Keyboard Controls
    document.addEventListener('keydown', function (event) {
      if (state.gameOver) return;
      var key = event.key;

      if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'z') {
        event.preventDefault();
        undoLastMove();
        return;
      }

      if (key >= '1' && key <= '9') {
        event.preventDefault();
        inputDigit(parseInt(key, 10));
        return;
      }
      if (key === 'Backspace' || key === 'Delete' || key === '0') {
        event.preventDefault();
        eraseSelected();
        return;
      }
      if (key.toLowerCase() === 'n') {
        event.preventDefault();
        toggleNotesMode();
        return;
      }
      if (key.toLowerCase() === 'h') {
        event.preventDefault();
        useHint();
        return;
      }

      if (state.selected.r >= 0) {
        var r = state.selected.r;
        var c = state.selected.c;
        if (key === 'ArrowUp')    { event.preventDefault(); selectCell((r + 8) % 9, c); }
        if (key === 'ArrowDown')  { event.preventDefault(); selectCell((r + 1) % 9, c); }
        if (key === 'ArrowLeft')  { event.preventDefault(); selectCell(r, (c + 8) % 9); }
        if (key === 'ArrowRight') { event.preventDefault(); selectCell(r, (c + 1) % 9); }
      }
    });

    // Auto-pause khi rời tab
    document.addEventListener('visibilitychange', function () {
      if (state.gameOver) return;
      if (document.hidden && !state.paused) {
        state.elapsedMs = getElapsedMs();
        stopTimer();
      } else if (!document.hidden && !state.paused && state.timerIntervalId === null) {
        startTimer();
      }
    });

    window.addEventListener('mindarena:statschange', updateControlsUI);

    document.addEventListener('pointerdown', function unlockOnce() {
      if (AudioFX) AudioFX.unlock();
      document.removeEventListener('pointerdown', unlockOnce);
    }, { passive: true });

    if (EM) {
      EM.mountEmoteBar(document.getElementById('sdk-emote-bar'), function (item) {
        EM.setMood(elSdkMascot, 'happy', item.e, item.say, 1800, 'hype');
      });
    }
  }

  // ---------- Init ----------
  function init() {
    buildGridDOM();
    buildNumpadDOM();
    bindEvents();
    startNewGame('medium', false);
    tryMountSudoku3D();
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
