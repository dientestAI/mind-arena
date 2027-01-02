/**
 * MIND ARENA — 2048 Neon Engine
 * - Di chuyển mượt mà thực sự bằng ID riêng của từng ô (translate3d)
 * - Hỗ trợ phím mũi tên / WASD, vuốt cảm ứng (Touch Swipe), nút điều hướng và Undo (tối đa 5 bước)
 * - Tự động lưu ván đang chơi (localStorage) + lưu kỷ lục/số trận thắng vào MindArenaStorage
 * - Chế độ Vô tận sau khi chạm mốc 2048 (giữ chiến thắng chỉ tính 1 lần mỗi ván)
 */
(function () {
  'use strict';

  var SIZE = 4;
  var GAME_ID = '2048';
  var SAVE_KEY = 'mind_arena_2048_state_v1';
  var MAX_UNDO = 5;

  var AudioFX = window.MindArenaAudio;
  var Storage = window.MindArenaStorage;
  var Online = window.MindArenaOnline;
  var EM = window.MindArenaEmotions;
  var el2048Mascot = document.getElementById('n2048-mascot');

  var state = {
    tiles: [],          // [{ id, r, c, value, isNew, isMerged, el }]
    nextId: 1,
    score: 0,
    maxTile: 2,
    won2048: false,     // đã chạm 2048 trong ván này (đã cộng 1 trận thắng)
    keepPlaying: false, // tiếp tục vô tận sau 2048
    gameOver: false,
    moving: false,
    moveTimeoutId: null,
    undoStack: [],      // [{ tiles: [{r,c,value}], score, maxTile, won2048, keepPlaying }]
    touchStartX: 0,
    touchStartY: 0,
    touchActive: false,
    // Online Score Battle state
    isOnline: false,
    roomCode: '',
    roomData: null,
    onlineSeq: -1,
    onlineUnsub: null
  };

  // ---------- DOM Refs ----------
  var elBoardInner = document.getElementById('n2048-board-inner');
  var elBoardShell = document.getElementById('n2048-board-shell');
  var el3dWrap = document.getElementById('n2048-3d-wrap');
  var elTileLayer = document.getElementById('n2048-tile-layer');
  var view3dOn = true;

  function sync3DTiles() {
    if (view3dOn && window.Neon20483D && window.Neon20483D.isReady()) {
      window.Neon20483D.syncTiles(state.tiles);
    }
  }

  function tryMount20483D() {
    if (!window.Neon20483D || !el3dWrap) return;
    if (window.Neon20483D.isReady()) { sync3DTiles(); return; }
    var ok = window.Neon20483D.mount(el3dWrap);
    if (ok) {
      elBoardShell.classList.add('is-3d-ready');
      elBoardShell.classList.toggle('is-view-3d', view3dOn);
      sync3DTiles();
    } else {
      elBoardShell.classList.remove('is-3d-ready', 'is-view-3d');
      view3dOn = false;
      var v3 = document.getElementById('n2048-view-3d');
      var v2 = document.getElementById('n2048-view-2d');
      var cb = document.getElementById('btn-cam-2048');
      if (v3) { v3.classList.remove('is-active'); v3.setAttribute('aria-pressed', 'false'); }
      if (v2) { v2.classList.add('is-active'); v2.setAttribute('aria-pressed', 'true'); }
      if (cb) cb.hidden = true;
    }
  }
  var elScoreBox = document.getElementById('n2048-score-box');
  var elScore = document.getElementById('n2048-score');
  var elBest = document.getElementById('n2048-best');
  var elMaxTile = document.getElementById('n2048-max');
  var elGoalText = document.getElementById('n2048-goal-text');
  var elBtnUndo = document.getElementById('btn-undo');
  var elBtnNew = document.getElementById('btn-new');

  var elOverlay = document.getElementById('n2048-overlay');
  var elModal = document.getElementById('n2048-modal');
  var elModalBadge = document.getElementById('n2048-modal-badge');
  var elModalTitle = document.getElementById('n2048-modal-title');
  var elModalSub = document.getElementById('n2048-modal-sub');
  var elModalScore = document.getElementById('n2048-modal-score');
  var elModalBest = document.getElementById('n2048-modal-best');
  var elModalMax = document.getElementById('n2048-modal-max');
  var elModalWins = document.getElementById('n2048-modal-wins');
  var elModalSecondary = document.getElementById('n2048-modal-secondary');
  var elModalPrimary = document.getElementById('n2048-modal-primary');

  var elConfetti = document.getElementById('confetti-canvas');
  var elModeSolo = document.getElementById('n2048-mode-solo');
  var elModeOnline = document.getElementById('n2048-mode-online');
  var elRoomStrip = document.getElementById('n2048-room-strip');
  var elRoomCode = document.getElementById('n2048-room-code');
  var elRoomStatus = document.getElementById('n2048-room-status');
  var elStartOnline = document.getElementById('n2048-start-online');
  var elCopyInvite = document.getElementById('n2048-copy-invite');
  var elLeaveRoom = document.getElementById('n2048-leave-room');
  var elRoomPlayers = document.getElementById('n2048-room-players');

  // ---------- Confetti ----------
  var confetti = [];
  var confettiRaf = null;

  function stopConfetti() {
    if (confettiRaf !== null) {
      cancelAnimationFrame(confettiRaf);
      confettiRaf = null;
    }
    confetti = [];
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
    var palette = ['#a855f7', '#22d3ee', '#ec4899', '#fbbf24', '#34d399', '#ffffff'];
    for (var i = 0; i < 130; i++) {
      var left = i % 2 === 0;
      confetti.push({
        x: left ? w * 0.2 : w * 0.8,
        y: h * 0.65,
        vx: (left ? 1 : -1) * (2.6 + Math.random() * 6.5) + (Math.random() - 0.5) * 2.5,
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
      for (var i = 0; i < confetti.length; i++) {
        var p = confetti[i];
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
      if (alive > 0) confettiRaf = requestAnimationFrame(tick);
      else stopConfetti();
    }
    confettiRaf = requestAnimationFrame(tick);
  }

  // ---------- Persistence for In-Progress Run ----------
  function saveRunState() {
    if (state.gameOver) {
      try { window.localStorage.removeItem(SAVE_KEY); } catch (err) {}
      return;
    }
    try {
      var payload = {
        score: state.score,
        maxTile: state.maxTile,
        won2048: state.won2048,
        keepPlaying: state.keepPlaying,
        tiles: state.tiles.map(function (t) {
          return { r: t.r, c: t.c, value: t.value };
        })
      };
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    } catch (err) {
      // Ignore storage error
    }
  }

  function loadRunState() {
    try {
      var raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !Array.isArray(data.tiles) || data.tiles.length === 0) return null;
      return data;
    } catch (err) {
      return null;
    }
  }

  // ---------- Positioning & DOM Helpers ----------
  function getMetrics() {
    var bgGrid = elBoardInner ? elBoardInner.querySelector('.n2048-bg-grid') : null;
    if (bgGrid && elBoardInner.clientWidth > 0) {
      var slots = bgGrid.querySelectorAll('.n2048-slot');
      if (slots.length >= 2) {
        var cell = slots[0].offsetWidth;
        var gap = slots[1].offsetLeft - slots[0].offsetLeft - cell;
        if (cell > 0 && gap >= 0) {
          return { gap: gap, cell: cell, offX: slots[0].offsetLeft, offY: slots[0].offsetTop };
        }
      }
      var cs = getComputedStyle(bgGrid);
      var resolvedGap = parseFloat(cs.columnGap) || 12;
      var innerW = elBoardInner.clientWidth;
      return { gap: resolvedGap, cell: (innerW - resolvedGap * (SIZE - 1)) / SIZE, offX: 0, offY: 0 };
    }
    var innerSize = 360;
    var gapFb = 12;
    return { gap: gapFb, cell: (innerSize - gapFb * (SIZE - 1)) / SIZE, offX: 0, offY: 0 };
  }

  function tileClass(value) {
    var colorClass = value <= 2048 ? 'tile-' + value : 'tile-super';
    var lenClass = value >= 1024 ? ' n2048-tile--4d' : (value >= 128 ? ' n2048-tile--3d' : '');
    return 'n2048-tile ' + colorClass + lenClass;
  }

  function positionTileEl(tile, metrics) {
    var x = (metrics.offX || 0) + tile.c * (metrics.cell + metrics.gap);
    var y = (metrics.offY || 0) + tile.r * (metrics.cell + metrics.gap);
    tile.el.style.transform = 'translate3d(' + x.toFixed(2) + 'px, ' + y.toFixed(2) + 'px, 0)';
  }

  function createTileEl(tile, metrics) {
    var el = document.createElement('div');
    el.className = tileClass(tile.value) + (tile.isNew ? ' is-new' : '') + (tile.isMerged ? ' is-merged' : '');
    el.innerHTML = '<div class="n2048-tile__face">' + tile.value + '</div>';
    tile.el = el;
    positionTileEl(tile, metrics);
    return el;
  }

  function repositionAllTiles() {
    var metrics = getMetrics();
    for (var i = 0; i < state.tiles.length; i++) {
      if (state.tiles[i].el) {
        positionTileEl(state.tiles[i], metrics);
      }
    }
  }

  function renderFreshBoard() {
    elTileLayer.innerHTML = '';
    var metrics = getMetrics();
    var frag = document.createDocumentFragment();
    for (var i = 0; i < state.tiles.length; i++) {
      frag.appendChild(createTileEl(state.tiles[i], metrics));
    }
    elTileLayer.appendChild(frag);
  }

  function showScorePopup(points) {
    if (points <= 0) return;
    var pop = document.createElement('span');
    pop.className = 'n2048-score-pop';
    pop.textContent = '+' + points.toLocaleString('vi-VN');
    elScoreBox.appendChild(pop);
    pop.addEventListener('animationend', function () {
      if (pop.parentNode) pop.parentNode.removeChild(pop);
    });
  }

  function updateHUD() {
    elScore.textContent = state.score.toLocaleString('vi-VN');
    var best = Storage ? Math.max(Storage.getHighScore(GAME_ID), state.score) : state.score;
    elBest.textContent = best.toLocaleString('vi-VN');
    elMaxTile.textContent = String(state.maxTile);
    elGoalText.innerHTML = state.won2048
      ? 'Chế độ <strong>Vô tận</strong> · Đã đạt 2048!'
      : 'Mục tiêu: ghép tới ô <strong>2048</strong>';
    elBtnUndo.disabled = state.gameOver || state.undoStack.length === 0 || state.moving;
  }

  // ---------- Board Grid Logic ----------
  function buildGridMatrix() {
    var grid = [];
    for (var r = 0; r < SIZE; r++) {
      grid.push([null, null, null, null]);
    }
    for (var i = 0; i < state.tiles.length; i++) {
      var t = state.tiles[i];
      grid[t.r][t.c] = t;
    }
    return grid;
  }

  function getEmptyCells(grid) {
    var empty = [];
    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) {
        if (!grid[r][c]) empty.push({ r: r, c: c });
      }
    }
    return empty;
  }

  function computeMaxTile() {
    var max = 0;
    for (var i = 0; i < state.tiles.length; i++) {
      if (state.tiles[i].value > max) max = state.tiles[i].value;
    }
    return max || 2;
  }

  function spawnRandomTile() {
    var grid = buildGridMatrix();
    var empty = getEmptyCells(grid);
    if (empty.length === 0) return null;

    var spot = empty[(Math.random() * empty.length) | 0];
    var value = Math.random() < 0.9 ? 2 : 4;
    var tile = {
      id: state.nextId++,
      r: spot.r,
      c: spot.c,
      value: value,
      isNew: true,
      isMerged: false,
      el: null
    };
    state.tiles.push(tile);
    if (value > state.maxTile) state.maxTile = value;
    var metrics = getMetrics();
    elTileLayer.appendChild(createTileEl(tile, metrics));
    return tile;
  }

  function canMoveAny() {
    var grid = buildGridMatrix();
    if (getEmptyCells(grid).length > 0) return true;
    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) {
        var cur = grid[r][c].value;
        if (r + 1 < SIZE && grid[r + 1][c].value === cur) return true;
        if (c + 1 < SIZE && grid[r][c + 1].value === cur) return true;
      }
    }
    return false;
  }

  var VECTORS = {
    up:    { dr: -1, dc: 0 },
    down:  { dr: 1,  dc: 0 },
    left:  { dr: 0,  dc: -1 },
    right: { dr: 0,  dc: 1 }
  };

  function move(direction) {
    if (state.gameOver || state.moving) return;
    if (state.won2048 && !state.keepPlaying) return;
    var vec = VECTORS[direction];
    if (!vec) return;

    var grid = buildGridMatrix();
    var snapshot = {
      score: state.score,
      maxTile: state.maxTile,
      won2048: state.won2048,
      keepPlaying: state.keepPlaying,
      tiles: state.tiles.map(function (t) {
        return { r: t.r, c: t.c, value: t.value };
      })
    };

    var rows = [0, 1, 2, 3];
    var cols = [0, 1, 2, 3];
    if (vec.dr === 1) rows.reverse();
    if (vec.dc === 1) cols.reverse();

    var moved = false;
    var gainedScore = 0;
    var mergeCount = 0;
    var reached2048Now = false;
    var mergedFlags = {}; // 'r,c' -> true để mỗi ô chỉ merge 1 lần/lượt
    var mergedNewIds = {}; // chỉ bỏ qua các tile MỚI tạo trong lượt này (không dùng cờ isMerged cũ từ lượt trước!)
    var newTiles = [];
    var removedEls = [];
    var metrics = getMetrics();

    rows.forEach(function (r) {
      cols.forEach(function (c) {
        var tile = grid[r][c];
        if (!tile) return;

        var prevR = r;
        var prevC = c;
        var nextR = r + vec.dr;
        var nextC = c + vec.dc;

        while (nextR >= 0 && nextR < SIZE && nextC >= 0 && nextC < SIZE && !grid[nextR][nextC]) {
          prevR = nextR;
          prevC = nextC;
          nextR += vec.dr;
          nextC += vec.dc;
        }

        var canMerge =
          nextR >= 0 && nextR < SIZE &&
          nextC >= 0 && nextC < SIZE &&
          grid[nextR][nextC] &&
          grid[nextR][nextC].value === tile.value &&
          !mergedFlags[nextR + ',' + nextC];

        if (canMerge) {
          var targetTile = grid[nextR][nextC];
          var newVal = tile.value * 2;
          mergedFlags[nextR + ',' + nextC] = true;
          grid[r][c] = null;

          // Trượt ô đang di chuyển về đúng ô đích trước khi xóa
          tile.r = nextR;
          tile.c = nextC;
          if (tile.el) {
            tile.el.classList.add('is-removing');
            positionTileEl(tile, metrics);
            removedEls.push(tile.el);
          }
          if (targetTile.el) removedEls.push(targetTile.el);

          var mergedTile = {
            id: state.nextId++,
            r: nextR,
            c: nextC,
            value: newVal,
            isNew: false,
            isMerged: true,
            el: null
          };
          mergedNewIds[mergedTile.id] = true;
          grid[nextR][nextC] = mergedTile;
          newTiles.push(mergedTile);

          gainedScore += newVal;
          mergeCount += 1;
          if (newVal > state.maxTile) state.maxTile = newVal;
          if (newVal === 2048 && !state.won2048) {
            state.won2048 = true;
            reached2048Now = true;
          }
          moved = true;
        } else {
          grid[r][c] = null;
          grid[prevR][prevC] = tile;
          if (prevR !== r || prevC !== c) {
            moved = true;
            tile.r = prevR;
            tile.c = prevC;
            positionTileEl(tile, metrics);
          }
        }
      });
    });

    if (!moved) return;

    state.undoStack.push(snapshot);
    if (state.undoStack.length > MAX_UNDO) {
      state.undoStack.shift();
    }

    state.moving = true;
    state.score += gainedScore;

    // Thu thập lại các tile còn tồn tại sau lượt trượt (tránh xóa nhầm ô đã merge từ lượt trước!)
    var nextTileList = [];
    for (var rr = 0; rr < SIZE; rr++) {
      for (var cc = 0; cc < SIZE; cc++) {
        var cellTile = grid[rr][cc];
        if (cellTile && !mergedNewIds[cellTile.id]) {
          cellTile.isNew = false;
          cellTile.isMerged = false;
          if (cellTile.el) cellTile.el.classList.remove('is-new', 'is-merged');
          nextTileList.push(cellTile);
        }
      }
    }

    if (mergeCount > 0) {
      showScorePopup(gainedScore);
      triggerMergeFX(newTiles, gainedScore);
      if (EM) {
        var maxMerged = Math.max.apply(null, newTiles.map(function (t) { return t.value; }));
        if (maxMerged >= 1024) {
          EM.slam('🔥 Ô ' + maxMerged + '!! ĐỈNH!!', '');
          EM.setMood(el2048Mascot, 'hype', '🤩', 'Ô ' + maxMerged + '! Sắp phá đảo!', 2500, 'hype');
          EM.floatEmote('🔥', window.innerWidth / 2, window.innerHeight * 0.45, 4);
        } else if (maxMerged >= 256) {
          EM.slam('⚡ GHÉP ' + maxMerged + '!', 'emerald');
          EM.setMood(el2048Mascot, 'hype', '🥳', 'Cháy quá trời!', 2000, 'hype');
        } else if (maxMerged >= 64) {
          EM.setMood(el2048Mascot, 'happy', '🔥', 'Lên ' + maxMerged + ' rồi!', 1700, 'hype');
        } else if (mergeCount >= 2) {
          EM.setMood(el2048Mascot, 'happy', '😁', 'Gộp ' + mergeCount + ' ô cùng lúc!', 1500);
        }
      }
      if (AudioFX && typeof AudioFX.playMatch === 'function') {
        AudioFX.playMatch(Math.min(6, mergeCount - 1));
      }
    } else if (AudioFX && typeof AudioFX.playMove === 'function') {
      AudioFX.playMove();
    }

    // Lưu kỷ lục trực tiếp khi vượt điểm cao
    if (Storage && typeof Storage.setHighScore === 'function') {
      Storage.setHighScore(GAME_ID, state.score);
    }

    if (state.moveTimeoutId !== null) clearTimeout(state.moveTimeoutId);
    state.moveTimeoutId = setTimeout(function () {
      state.moveTimeoutId = null;
      for (var i = 0; i < removedEls.length; i++) {
        if (removedEls[i] && removedEls[i].parentNode) {
          removedEls[i].parentNode.removeChild(removedEls[i]);
        }
      }

      var curMetrics = getMetrics();
      for (var j = 0; j < newTiles.length; j++) {
        elTileLayer.appendChild(createTileEl(newTiles[j], curMetrics));
        nextTileList.push(newTiles[j]);
      }
      state.tiles = nextTileList;

      spawnRandomTile();
      state.maxTile = computeMaxTile();
      state.moving = false;
      saveRunState();
      updateHUD();
      sync3DTiles();
      push2048Progress('playing');

      if (reached2048Now) {
        if (Storage && typeof Storage.recordGameResult === 'function') {
          Storage.recordGameResult(GAME_ID, { won: true, score: state.score });
        }
        if (AudioFX) AudioFX.playWin();
        if (view3dOn && window.Neon20483D && window.Neon20483D.isReady()) {
          window.Neon20483D.triggerWinFireworks();
        }
        push2048Progress('won');
        launchConfetti();
        showModal('win');
        return;
      }

      if (!canMoveAny()) {
        state.gameOver = true;
        saveRunState();
        push2048Progress('finished');
        if (Storage) {
          if (!state.won2048) {
            Storage.recordGameResult(GAME_ID, { won: false, score: state.score });
          } else {
            Storage.setHighScore(GAME_ID, state.score);
          }
        }
        if (AudioFX) AudioFX.playLose();
        if (EM) { EM.slam('😭 HẾT NƯỚC ĐI!', 'danger'); EM.setMood(el2048Mascot, 'sad', '😭', 'Phục thù ván sau!', 3000, 'danger'); }
        updateHUD();
        showModal('gameover');
      }
    }, 125);
  }

  // ---------- Undo & Restart ----------
  function undoMove() {
    if (state.gameOver || state.moving || state.undoStack.length === 0) return;
    var snap = state.undoStack.pop();
    state.score = snap.score;
    state.maxTile = snap.maxTile;
    state.won2048 = snap.won2048;
    state.keepPlaying = snap.keepPlaying;
    state.tiles = snap.tiles.map(function (t) {
      return {
        id: state.nextId++,
        r: t.r,
        c: t.c,
        value: t.value,
        isNew: false,
        isMerged: false,
        el: null
      };
    });
    state.maxTile = computeMaxTile();

    if (AudioFX) AudioFX.playClick();
    renderFreshBoard();
    sync3DTiles();
    saveRunState();
    updateHUD();
  }

  function showModal(kind) {
    var best = Storage ? Math.max(Storage.getHighScore(GAME_ID), state.score) : state.score;
    var wins = Storage ? Storage.getWins(GAME_ID) : 0;

    if (kind === 'win') {
      elModal.style.setProperty('--res-accent', '#a855f7');
      elModal.style.setProperty('--res-accent-rgb', '168, 85, 247');
      elModalBadge.textContent = 'ĐẠT MỐC 2048';
      elModalTitle.textContent = 'Chinh phục 2048 Neon!';
      elModalSub.textContent = 'Bạn có thể tiếp tục chế độ vô tận để phá kỷ lục cao hơn.';
      elModalSecondary.textContent = 'Chơi lại';
      elModalPrimary.textContent = 'Tiếp tục vô tận';
      elModalPrimary.setAttribute('data-action', 'continue');
      elModalSecondary.setAttribute('data-action', 'restart');
    } else {
      elModal.style.setProperty('--res-accent', '#fb7185');
      elModal.style.setProperty('--res-accent-rgb', '251, 113, 133');
      elModalBadge.textContent = 'HẾT NƯỚC ĐI';
      elModalTitle.textContent = state.won2048 ? 'Hành trình tuyệt vời!' : 'Chưa thể tiến xa hơn!';
      elModalSub.textContent = 'Không còn ô trống hoặc cặp số giống nhau nào liền kề.';
      elModalSecondary.textContent = 'Xem bàn cờ';
      elModalPrimary.textContent = 'Chơi lại';
      elModalPrimary.setAttribute('data-action', 'restart');
      elModalSecondary.setAttribute('data-action', 'inspect');
    }

    elModalScore.textContent = state.score.toLocaleString('vi-VN');
    elModalBest.textContent = best.toLocaleString('vi-VN');
    elModalMax.textContent = String(state.maxTile);
    elModalWins.textContent = wins.toLocaleString('vi-VN');
    elOverlay.hidden = false;
  }

  function startNewGame(playSound) {
    if (playSound && AudioFX) AudioFX.playClick();
    if (state.moveTimeoutId !== null) {
      clearTimeout(state.moveTimeoutId);
      state.moveTimeoutId = null;
    }
    if (window.Neon20483D && window.Neon20483D.isReady() && typeof window.Neon20483D.clearFireworks === 'function') {
      window.Neon20483D.clearFireworks();
    }
    stopConfetti();
    elOverlay.hidden = true;

    state.tiles = [];
    state.score = 0;
    state.maxTile = 2;
    state.won2048 = false;
    state.keepPlaying = false;
    state.gameOver = false;
    state.moving = false;
    state.undoStack = [];
    elTileLayer.innerHTML = '';

    spawnRandomTile();
    spawnRandomTile();
    state.maxTile = computeMaxTile();
    sync3DTiles();
    saveRunState();
    updateHUD();
  }

  // ---------- Online Score Battle (đua điểm realtime 2-6 người) ----------
  function push2048Progress(status) {
    if (!state.isOnline || !Online || !state.roomCode) return;
    Online.updatePlayer(state.roomCode, {
      score: state.score,
      progress: state.maxTile,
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

    elRoomStrip.hidden = false;
    elModeSolo.classList.remove('ma-btn--primary');
    elModeOnline.classList.add('ma-btn--primary');
    elRoomCode.textContent = 'PHÒNG: ' + state.roomCode;
    elRoomStatus.textContent = 'Đua điểm (' + uids.length + '/6 người)';
    elStartOnline.hidden = !isHost;

    uids.sort(function (a, b) {
      return (Number(players[b].score) || 0) - (Number(players[a].score) || 0);
    });

    elRoomPlayers.innerHTML = '';
    uids.forEach(function (uid, idx) {
      var p = players[uid];
      var card = document.createElement('div');
      card.className = 'ma-room-player' + (idx === 0 && (Number(p.score) || 0) > 0 ? ' is-active' : '');
      card.innerHTML =
        '<span class="ma-avatar" style="background:' + Online.escapeHtml(p.avatarColor || '#a855f7') + ';">' +
          Online.escapeHtml(Online.getInitials(p.name || 'P')) +
          '<span class="ma-avatar__dot' + (p.online !== false ? ' is-online' : '') + '"></span>' +
        '</span>' +
        '<div class="ma-room-player__info">' +
          '<span class="ma-room-player__name">#' + (idx + 1) + ' ' + Online.escapeHtml(p.name || 'Player') + (uid === myUid ? ' (Bạn)' : '') + '</span>' +
          '<span class="ma-room-player__meta">' + (Number(p.score) || 0).toLocaleString('vi-VN') + 'đ · Max ' + (Number(p.progress) || 2) + '</span>' +
        '</div>';
      elRoomPlayers.appendChild(card);
    });
  }

  function enterOnlineRoom(code) {
    disconnectOnline(false);
    state.isOnline = true;
    state.roomCode = code;
    state.onlineSeq = -1;
    startNewGame(false);
    push2048Progress('playing');

    state.onlineUnsub = Online.subscribeRoom(code, function (room) {
      if (!room) {
        disconnectOnline(false);
        return;
      }
      state.roomData = room;
      var rs = room.state || {};
      var seq = Number(rs.seq) || 0;
      if (state.onlineSeq !== -1 && seq !== state.onlineSeq) {
        state.onlineSeq = seq;
        startNewGame(false);
        push2048Progress('playing');
      } else if (state.onlineSeq === -1) {
        state.onlineSeq = seq;
      }
      renderOnlineStrip();
    });
    renderOnlineStrip();
  }

  function openOnlineLobby() {
    if (!Online) return;
    Online.openRoomLobbyModal({
      gameId: '2048',
      gameTitle: 'Đua điểm 2048 Neon',
      maxPlayers: 6,
      getCreateOptions: function () {
        return {
          meta: { label: 'Đua điểm' },
          initialState: { status: 'playing', seq: 1 }
        };
      },
      onEnterRoom: function (code) { enterOnlineRoom(code); }
    });
  }

  function triggerMergeFX(mergedTiles, gained) {
    if (view3dOn && window.Neon20483D && window.Neon20483D.isReady()) return; // 3D engine renders its own shockwaves & sparks!
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (gained >= 32) {
      elBoardShell.classList.remove('is-merge-shake');
      void elBoardShell.offsetWidth;
      elBoardShell.classList.add('is-merge-shake');
      setTimeout(function () { elBoardShell.classList.remove('is-merge-shake'); }, 240);
    }
    var rect = elBoardInner.getBoundingClientRect();
    var m = getMetrics();
    var sparkColors = ['#e879f9', '#22d3ee', '#fbbf24', '#f472b6', '#ffffff'];
    mergedTiles.forEach(function (t) {
      var cx = rect.left + t.c * (m.cell + m.gap) + m.cell / 2;
      var cy = rect.top + t.r * (m.cell + m.gap) + m.cell / 2;
      var count = t.value >= 128 ? 16 : 8;
      for (var i = 0; i < count; i++) {
        var sp = document.createElement('span');
        sp.className = 'n2048-spark';
        var ang = Math.random() * Math.PI * 2;
        var dist = 36 + Math.random() * (t.value >= 128 ? 72 : 44);
        sp.style.left = cx + 'px';
        sp.style.top = cy + 'px';
        sp.style.background = sparkColors[(Math.random() * sparkColors.length) | 0];
        sp.style.boxShadow = '0 0 10px ' + sp.style.background;
        sp.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
        sp.style.setProperty('--dy', (Math.sin(ang) * dist).toFixed(1) + 'px');
        document.body.appendChild(sp);
        (function (el) { setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 580); })(sp);
      }
    });
  }

  function set2048View(use3d) {
    view3dOn = Boolean(use3d);
    var elView3dBtn = document.getElementById('n2048-view-3d');
    var elView2dBtn = document.getElementById('n2048-view-2d');
    var elBtnCam2048 = document.getElementById('btn-cam-2048');
    if (elView3dBtn) {
      elView3dBtn.classList.toggle('is-active', view3dOn);
      elView3dBtn.setAttribute('aria-pressed', view3dOn ? 'true' : 'false');
    }
    if (elView2dBtn) {
      elView2dBtn.classList.toggle('is-active', !view3dOn);
      elView2dBtn.setAttribute('aria-pressed', !view3dOn ? 'true' : 'false');
    }
    if (elBtnCam2048) elBtnCam2048.hidden = !view3dOn;
    elBoardShell.classList.toggle('is-view-3d', view3dOn);
    if (view3dOn) {
      tryMount20483D();
      if (window.Neon20483D && window.Neon20483D.isReady()) window.Neon20483D.resize();
    } else {
      requestAnimationFrame(repositionAllTiles);
      setTimeout(repositionAllTiles, 60);
    }
  }

  // ---------- Event Binding ----------
  function bindEvents() {
    var elView3dBtn = document.getElementById('n2048-view-3d');
    var elView2dBtn = document.getElementById('n2048-view-2d');
    var elBtnCam2048 = document.getElementById('btn-cam-2048');
    var elCam2048Label = document.getElementById('cam-2048-label');
    if (elView3dBtn) {
      elView3dBtn.addEventListener('click', function () {
        if (AudioFX) AudioFX.playClick();
        set2048View(true);
      });
    }
    if (elView2dBtn) {
      elView2dBtn.addEventListener('click', function () {
        if (AudioFX) AudioFX.playClick();
        set2048View(false);
      });
    }
    if (elBtnCam2048) {
      elBtnCam2048.addEventListener('click', function () {
        if (AudioFX) AudioFX.playClick();
        if (window.Neon20483D && window.Neon20483D.isReady()) {
          var res = window.Neon20483D.cycleCamera();
          if (elCam2048Label && res && res.label) elCam2048Label.textContent = res.label;
        }
      });
    }
    window.addEventListener('neon20483d:ready', tryMount20483D);
    if (elModeSolo) {
      elModeSolo.addEventListener('click', function () {
        if (!state.isOnline) return;
        if (AudioFX) AudioFX.playClick();
        disconnectOnline(true);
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
        Online.updateRoomState(state.roomCode, { status: 'playing', seq: state.onlineSeq + 1 });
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
      });
    }

    document.addEventListener('keydown', function (event) {
      if (state.moving) return;
      var k = event.key;

      if ((event.ctrlKey || event.metaKey) && k.toLowerCase() === 'z') {
        event.preventDefault();
        undoMove();
        return;
      }

      if (elOverlay && !elOverlay.hidden) return;

      if (k === 'ArrowUp' || k === 'w' || k === 'W')    { event.preventDefault(); move('up'); }
      if (k === 'ArrowDown' || k === 's' || k === 'S')  { event.preventDefault(); move('down'); }
      if (k === 'ArrowLeft' || k === 'a' || k === 'A')  { event.preventDefault(); move('left'); }
      if (k === 'ArrowRight' || k === 'd' || k === 'D') { event.preventDefault(); move('right'); }
    });

    // Touch / Pointer swipe directly on board
    elBoardShell.addEventListener('pointerdown', function (event) {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      state.touchActive = true;
      state.touchStartX = event.clientX;
      state.touchStartY = event.clientY;
    });

    elBoardShell.addEventListener('pointerup', function (event) {
      if (!state.touchActive) return;
      state.touchActive = false;
      var dx = event.clientX - state.touchStartX;
      var dy = event.clientY - state.touchStartY;
      var minSwipe = 28;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < minSwipe) return;

      if (Math.abs(dx) > Math.abs(dy)) {
        move(dx > 0 ? 'right' : 'left');
      } else {
        move(dy > 0 ? 'down' : 'up');
      }
    });

    elBoardShell.addEventListener('pointercancel', function () {
      state.touchActive = false;
    });

    // On-screen D-pad
    document.querySelectorAll('[data-dir]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        move(btn.getAttribute('data-dir'));
      });
    });

    elBtnUndo.addEventListener('click', undoMove);
    elBtnNew.addEventListener('click', function () { startNewGame(true); });

    elModalPrimary.addEventListener('click', function () {
      var act = elModalPrimary.getAttribute('data-action');
      if (act === 'continue') {
        if (AudioFX) AudioFX.playClick();
        state.keepPlaying = true;
        elOverlay.hidden = true;
        saveRunState();
        updateHUD();
      } else {
        startNewGame(true);
      }
    });

    elModalSecondary.addEventListener('click', function () {
      var act = elModalSecondary.getAttribute('data-action');
      if (act === 'inspect') {
        if (AudioFX) AudioFX.playClick();
        elOverlay.hidden = true;
      } else {
        startNewGame(true);
      }
    });

    window.addEventListener('resize', repositionAllTiles);
    window.addEventListener('mindarena:statschange', updateHUD);

    document.addEventListener('pointerdown', function unlockOnce() {
      if (AudioFX) AudioFX.unlock();
      document.removeEventListener('pointerdown', unlockOnce);
    }, { passive: true });

    if (EM) {
      EM.mountEmoteBar(document.getElementById('n2048-emote-bar'), function (item) {
        EM.setMood(el2048Mascot, 'happy', item.e, item.say, 1800, 'hype');
      });
    }
  }

  // ---------- Init ----------
  function init() {
    bindEvents();

    var saved = loadRunState();
    if (saved) {
      state.score = Number(saved.score) || 0;
      state.maxTile = Number(saved.maxTile) || 2;
      state.won2048 = Boolean(saved.won2048);
      state.keepPlaying = Boolean(saved.keepPlaying);
      state.tiles = saved.tiles.map(function (t) {
        return {
          id: state.nextId++,
          r: t.r,
          c: t.c,
          value: t.value,
          isNew: false,
          isMerged: false,
          el: null
        };
      });
      state.maxTile = computeMaxTile();
      renderFreshBoard();
      updateHUD();
      if (!canMoveAny()) {
        state.gameOver = true;
        showModal('gameover');
      }
    } else {
      startNewGame(false);
    }
    tryMount20483D();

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
