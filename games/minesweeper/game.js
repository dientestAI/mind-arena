/**
 * MIND ARENA — Dò Mìn Cyber Engine
 * Đảm bảo an toàn 3x3 ở click đầu tiên, mở lan (flood-fill), chording, cắm cờ cho PC/Mobile.
 */
(function () {
  'use strict';

  var GAME_ID = 'minesweeper';
  var AudioFX = window.MindArenaAudio;
  var Storage = window.MindArenaStorage;
  var FX = window.MindArenaEmotions;

  var MODES = {
    easy:   { size: 9,  mines: 10 },
    medium: { size: 12, mines: 24 },
    hard:   { size: 16, mines: 42 }
  };

  var state = {
    diff: 'easy',
    size: 9,
    mines: 10,
    grid: [],     // { mine, open, flag, adj }
    generated: false,
    flagMode: false,
    gameOver: false,
    flags: 0,
    opened: 0,
    elapsed: 0,
    timerId: null
  };

  var elGrid = document.getElementById('ms-grid');
  var elShell = document.getElementById('ms-board-shell');
  var elMinesLeft = document.getElementById('ms-mines-left');
  var elTimer = document.getElementById('ms-timer');
  var elFlagBtn = document.getElementById('ms-flag-mode');
  var elFace = document.getElementById('ms-face-btn');
  var elOverlay = document.getElementById('ms-overlay');
  var elConfetti = document.getElementById('confetti-canvas');

  function formatTime(sec) {
    var s = Math.max(0, Math.floor(sec));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function stopTimer() { if (state.timerId !== null) { clearInterval(state.timerId); state.timerId = null; } }
  function startTimer() {
    stopTimer();
    var startMs = Date.now();
    state.timerId = setInterval(function () {
      state.elapsed = Math.floor((Date.now() - startMs) / 1000);
      elTimer.textContent = formatTime(state.elapsed);
    }, 300);
  }

  function inBounds(r, c) { return r >= 0 && r < state.size && c >= 0 && c < state.size; }
  function neighbors(r, c) {
    var list = [];
    for (var dr = -1; dr <= 1; dr++) {
      for (var dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        if (inBounds(r + dr, c + dc)) list.push([r + dr, c + dc]);
      }
    }
    return list;
  }

  function generateMines(safeR, safeC) {
    var total = state.size * state.size;
    var pool = [];
    for (var i = 0; i < total; i++) {
      var r = (i / state.size) | 0, c = i % state.size;
      if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
      pool.push([r, c]);
    }
    for (var m = 0; m < state.mines && pool.length > 0; m++) {
      var idx = (Math.random() * pool.length) | 0;
      var pick = pool.splice(idx, 1)[0];
      state.grid[pick[0]][pick[1]].mine = true;
    }
    for (var rr = 0; rr < state.size; rr++) {
      for (var cc = 0; cc < state.size; cc++) {
        if (state.grid[rr][cc].mine) continue;
        var count = 0;
        neighbors(rr, cc).forEach(function (nb) { if (state.grid[nb[0]][nb[1]].mine) count++; });
        state.grid[rr][cc].adj = count;
      }
    }
    state.generated = true;
    startTimer();
  }

  function cellEl(r, c) {
    return elGrid.children[r * state.size + c];
  }

  function renderCell(r, c) {
    var data = state.grid[r][c];
    var el = cellEl(r, c);
    if (!el) return;
    el.className = 'ms-cell';
    el.textContent = '';

    if (data.open) {
      el.classList.add('is-open');
      if (data.mine) {
        el.classList.add('is-mine');
        if (data.boom) el.classList.add('is-boom');
        el.textContent = '💣';
      } else if (data.adj > 0) {
        el.classList.add('ms-n' + data.adj);
        el.textContent = String(data.adj);
      }
    } else if (data.flag) {
      el.classList.add('is-flagged');
      el.textContent = '🚩';
    }
  }

  function updateCounters() {
    elMinesLeft.textContent = String(state.mines - state.flags);
    elTimer.textContent = formatTime(state.elapsed);
  }

  function toggleFlag(r, c) {
    if (state.gameOver) return;
    var data = state.grid[r][c];
    if (data.open) return;
    data.flag = !data.flag;
    state.flags += data.flag ? 1 : -1;
    if (AudioFX) AudioFX.playClick();
    renderCell(r, c);
    updateCounters();
  }

  function reveal(r, c) {
    if (state.gameOver) return;
    var data = state.grid[r][c];
    if (data.flag || data.open) return;

    if (!state.generated) generateMines(r, c);

    if (data.mine) {
      data.open = true;
      data.boom = true;
      state.gameOver = true;
      stopTimer();
      for (var rr = 0; rr < state.size; rr++) {
        for (var cc = 0; cc < state.size; cc++) {
          if (state.grid[rr][cc].mine) { state.grid[rr][cc].open = true; }
          renderCell(rr, cc);
        }
      }
      elShell.classList.remove('is-boom'); void elShell.offsetWidth; elShell.classList.add('is-boom');
      if (elFace) elFace.textContent = '🤯';
      if (FX) {
        var bRect = cellEl(r, c).getBoundingClientRect();
        FX.burstSparks(bRect.left + bRect.width / 2, bRect.top + bRect.height / 2, ['#fb7185', '#fde047', '#fb923c', '#ffffff'], 30);
        FX.slam('💥 BÙM!!', 'danger');
        FX.floatEmote('💀', bRect.left + bRect.width / 2, bRect.top, 3);
      }
      if (AudioFX) AudioFX.playLose();
      if (Storage) Storage.recordGameResult(GAME_ID, { won: false });
      document.getElementById('ms-modal-badge').textContent = 'TRÚNG MÌN';
      document.getElementById('ms-modal-title').textContent = 'Bùm! Thử lại nhé!';
      document.getElementById('ms-modal-time').textContent = formatTime(state.elapsed);
      setTimeout(function () { elOverlay.hidden = false; }, 380);
      return;
    }

    // BFS flood fill
    var openedNow = 0;
    var queue = [[r, c]];
    while (queue.length > 0) {
      var cur = queue.shift();
      var cell = state.grid[cur[0]][cur[1]];
      if (cell.open || cell.flag || cell.mine) continue;
      cell.open = true;
      state.opened++;
      openedNow++;
      renderCell(cur[0], cur[1]);
      if (cell.adj === 0) {
        neighbors(cur[0], cur[1]).forEach(function (nb) {
          if (!state.grid[nb[0]][nb[1]].open && !state.grid[nb[0]][nb[1]].flag) queue.push(nb);
        });
      }
    }

    if (elFace && openedNow >= 8) {
      elFace.textContent = '🥳';
      if (FX) FX.slam('✨ MỞ TOANG ' + openedNow + ' Ô!', 'ice');
      setTimeout(function () { if (!state.gameOver && elFace) elFace.textContent = '😎'; }, 950);
    }
    if (AudioFX) AudioFX.playMove();
    checkWin();
  }

  function chord(r, c) {
    var data = state.grid[r][c];
    if (!data.open || data.adj === 0) return;
    var nbs = neighbors(r, c);
    var flagCount = 0;
    nbs.forEach(function (nb) { if (state.grid[nb[0]][nb[1]].flag) flagCount++; });
    if (flagCount === data.adj) {
      nbs.forEach(function (nb) { if (!state.grid[nb[0]][nb[1]].open && !state.grid[nb[0]][nb[1]].flag) reveal(nb[0], nb[1]); });
    }
  }

  function launchConfetti() {
    if (!elConfetti) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = window.innerWidth, h = window.innerHeight;
    elConfetti.width = w * dpr; elConfetti.height = h * dpr;
    var ctx = elConfetti.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var pal = ['#f43f5e', '#38bdf8', '#34d399', '#fde047', '#ffffff'];
    var parts = [];
    for (var i = 0; i < 120; i++) {
      parts.push({ x: w * (i % 2 ? 0.2 : 0.8), y: h * 0.65, vx: (i % 2 ? 1 : -1) * (2.5 + Math.random() * 6), vy: -(9 + Math.random() * 7), sz: 5 + Math.random() * 6, a: Math.random() * 6, sp: (Math.random() - 0.5) * 0.25, col: pal[i % pal.length], life: 1 });
    }
    function tick() {
      ctx.clearRect(0, 0, w, h);
      var alive = 0;
      parts.forEach(function (p) {
        if (p.life <= 0) return;
        alive++; p.vy += 0.22; p.x += p.vx; p.y += p.vy; p.a += p.sp; p.life -= 0.008;
        ctx.save(); ctx.globalAlpha = Math.max(0, p.life); ctx.translate(p.x, p.y); ctx.rotate(p.a);
        ctx.fillStyle = p.col; ctx.fillRect(-p.sz / 2, -p.sz / 3, p.sz, p.sz * 0.66); ctx.restore();
      });
      if (alive > 0) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, w, h);
    }
    requestAnimationFrame(tick);
  }

  function checkWin() {
    var safeTotal = state.size * state.size - state.mines;
    if (state.opened < safeTotal) return;
    state.gameOver = true;
    stopTimer();
    for (var rr = 0; rr < state.size; rr++) {
      for (var cc = 0; cc < state.size; cc++) {
        if (state.grid[rr][cc].mine && !state.grid[rr][cc].flag) {
          state.grid[rr][cc].flag = true;
          renderCell(rr, cc);
        }
      }
    }
    state.flags = state.mines;
    updateCounters();
    if (Storage) Storage.recordGameResult(GAME_ID, { won: true, score: Math.max(1, state.elapsed), mode: 'min' });
    if (elFace) elFace.textContent = '🤩';
    if (FX) { FX.slam('🏆 GỠ SẠCH MÌN!', 'emerald'); FX.floatEmote('🥳', window.innerWidth / 2, window.innerHeight * 0.45, 5); }
    if (AudioFX) AudioFX.playWin();
    launchConfetti();
    document.getElementById('ms-modal-badge').textContent = 'CHIẾN THẮNG';
    document.getElementById('ms-modal-title').textContent = 'Gỡ sạch bãi mìn!';
    document.getElementById('ms-modal-time').textContent = formatTime(state.elapsed);
    elOverlay.hidden = false;
  }

  function resetGame(diff, playSound) {
    if (playSound && AudioFX) AudioFX.playClick();
    if (diff && MODES[diff]) state.diff = diff;
    stopTimer();
    state.size = MODES[state.diff].size;
    state.mines = MODES[state.diff].mines;
    state.generated = false;
    state.gameOver = false;
    state.flags = 0;
    state.opened = 0;
    state.elapsed = 0;
    state.grid = [];
    elOverlay.hidden = true;
    elShell.classList.remove('is-boom');
    if (elFace) elFace.textContent = '😎';

    elGrid.style.gridTemplateColumns = 'repeat(' + state.size + ', minmax(0, 1fr))';
    elGrid.style.gridTemplateRows = 'repeat(' + state.size + ', minmax(0, 1fr))';
    elGrid.innerHTML = '';

    var frag = document.createDocumentFragment();
    for (var r = 0; r < state.size; r++) {
      var row = [];
      for (var c = 0; c < state.size; c++) {
        row.push({ mine: false, open: false, flag: false, adj: 0, boom: false });
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ms-cell';
        btn.setAttribute('data-r', String(r));
        btn.setAttribute('data-c', String(c));
        frag.appendChild(btn);
      }
      state.grid.push(row);
    }
    elGrid.appendChild(frag);
    updateCounters();
  }

  elGrid.addEventListener('click', function (e) {
    var cell = e.target.closest('.ms-cell');
    if (!cell || state.gameOver) return;
    var r = parseInt(cell.getAttribute('data-r'), 10);
    var c = parseInt(cell.getAttribute('data-c'), 10);
    if (state.grid[r][c].open) chord(r, c);
    else if (state.flagMode) toggleFlag(r, c);
    else reveal(r, c);
  });

  elGrid.addEventListener('contextmenu', function (e) {
    var cell = e.target.closest('.ms-cell');
    if (!cell) return;
    e.preventDefault();
    toggleFlag(parseInt(cell.getAttribute('data-r'), 10), parseInt(cell.getAttribute('data-c'), 10));
  });

  elFlagBtn.addEventListener('click', function () {
    state.flagMode = !state.flagMode;
    elFlagBtn.classList.toggle('is-flag-on', state.flagMode);
    elFlagBtn.setAttribute('aria-pressed', state.flagMode ? 'true' : 'false');
    elFlagBtn.innerHTML = state.flagMode ? '🚩 <span>Cắm cờ</span>' : '⛏️ <span>Mở ô</span>';
    if (AudioFX) AudioFX.playClick();
  });

  document.querySelectorAll('[data-diff]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var d = btn.getAttribute('data-diff');
      document.querySelectorAll('[data-diff]').forEach(function (x) { x.classList.toggle('is-active', x === btn); });
      resetGame(d, true);
    });
  });

  elGrid.addEventListener('pointerdown', function () {
    if (!state.gameOver && elFace) elFace.textContent = '😮';
  });
  document.addEventListener('pointerup', function () {
    if (!state.gameOver && elFace && elFace.textContent === '😮') elFace.textContent = '😎';
  });
  if (elFace) elFace.addEventListener('click', function () { resetGame(state.diff, true); });
  if (FX) FX.mountEmoteBar(document.getElementById('ms-emote-bar'));

  document.getElementById('ms-reset').addEventListener('click', function () { resetGame(state.diff, true); });
  document.getElementById('ms-modal-close').addEventListener('click', function () { elOverlay.hidden = true; });
  document.getElementById('ms-modal-new').addEventListener('click', function () { resetGame(state.diff, true); });

  resetGame('easy', false);
})();
