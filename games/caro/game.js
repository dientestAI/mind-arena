/**
 * MIND ARENA — Cờ Caro 15x15 Game Controller
 * Tích hợp:
 *   - Chế độ Đấu AI (Dễ / Trung bình / Khó) & 2 Người chơi
 *   - Hoàn tác (Undo), Chơi lại, chọn cầm quân X/O
 *   - Bộ đếm 30s/lượt (tự tạm dừng khi ẩn tab hoặc AI đang tính)
 *   - Đường tia sáng SVG nối 5 quân thắng + Pháo hoa Confetti Canvas
 *   - Đồng bộ âm thanh (MindArenaAudio) & lưu kỷ lục/số trận thắng (MindArenaStorage)
 */
(function () {
  'use strict';

  var SIZE = 15;
  var GAME_ID = 'caro';
  var TURN_DURATION_MS = 30000;
  var HOSHI_COORDS = {
    '3,3': true,
    '3,11': true,
    '7,7': true,
    '11,3': true,
    '11,11': true
  };
  var DIRECTIONS = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1]
  ];

  var SVG_X =
    '<svg class="caro-piece caro-piece--x" viewBox="0 0 40 40" fill="none" aria-hidden="true">' +
      '<path d="M9.5 9.5L30.5 30.5M30.5 9.5L9.5 30.5" stroke="#22d3ee" stroke-width="5.2" stroke-linecap="round"/>' +
      '<path d="M9.5 9.5L30.5 30.5M30.5 9.5L9.5 30.5" stroke="#cffafe" stroke-width="1.6" stroke-linecap="round"/>' +
    '</svg>';

  var SVG_O =
    '<svg class="caro-piece caro-piece--o" viewBox="0 0 40 40" fill="none" aria-hidden="true">' +
      '<circle cx="20" cy="20" r="11.2" stroke="#ff4d94" stroke-width="5.2"/>' +
      '<circle cx="20" cy="20" r="11.2" stroke="#fce7f3" stroke-width="1.5"/>' +
    '</svg>';

  var SVG_MINI_X =
    '<svg width="18" height="18" viewBox="0 0 28 28" fill="none" aria-hidden="true">' +
      '<path d="M6.5 6.5L21.5 21.5M21.5 6.5L6.5 21.5" stroke="#22d3ee" stroke-width="3.6" stroke-linecap="round"/>' +
    '</svg>';

  var SVG_MINI_O =
    '<svg width="18" height="18" viewBox="0 0 28 28" fill="none" aria-hidden="true">' +
      '<circle cx="14" cy="14" r="7.8" stroke="#ff4d94" stroke-width="3.5"/>' +
    '</svg>';

  // ---------- Dependencies ----------
  var AudioFX = window.MindArenaAudio;
  var Storage = window.MindArenaStorage;
  var Online = window.MindArenaOnline;
  var AI = window.CaroAI;
  var EM = window.MindArenaEmotions;
  var elCaroMascot = document.getElementById('caro-mascot');

  // ---------- Game State ----------
  var state = {
    board: [],
    history: [],       // [{ r, c, player }]
    turn: 'X',
    mode: 'ai',        // 'ai' | 'pvp' | 'online'
    difficulty: 'hard',// 'easy' | 'medium' | 'hard'
    humanSide: 'X',    // 'X' | 'O' (dùng trong chế độ AI)
    gameOver: false,
    winner: null,      // 'X' | 'O' | 'draw' | null
    aiThinking: false,
    aiTimerId: null,
    resultModalTimerId: null,
    timerIntervalId: null,
    remainingMs: TURN_DURATION_MS,
    turnDeadline: 0,
    lastWarnSecond: 0,
    timerPausedForTab: false,
    sessionScore: { X: 0, draw: 0, O: 0 },
    // Online PvP state
    roomCode: '',
    roomData: null,
    myOnlineSide: 'X',
    onlineSeq: -1,
    onlineReady: false,
    onlineUnsub: null
  };

  // ---------- DOM Refs ----------
  var elGrid = document.getElementById('caro-grid');
  var elWinSvg = document.getElementById('caro-win-svg');
  var elTurnIcon = document.getElementById('turn-icon');
  var elTurnName = document.getElementById('turn-name');
  var elTurnLabel = document.getElementById('turn-label');
  var elThinking = document.getElementById('ai-thinking');
  var elTimerReadout = document.getElementById('timer-readout');
  var elTimerText = document.getElementById('timer-text');
  var elTimerFill = document.getElementById('timer-fill');

  var elAiOptions = document.getElementById('ai-options');
  var elScoreBoxX = document.getElementById('score-box-x');
  var elScoreBoxO = document.getElementById('score-box-o');
  var elScoreTagX = document.getElementById('score-tag-x');
  var elScoreTagO = document.getElementById('score-tag-o');
  var elScoreX = document.getElementById('score-x');
  var elScoreDraw = document.getElementById('score-draw');
  var elScoreO = document.getElementById('score-o');

  var elBtnUndo = document.getElementById('btn-undo');
  var elBtnRestart = document.getElementById('btn-restart');
  var elMoveCount = document.getElementById('meta-moves');
  var elMetaWins = document.getElementById('meta-total-wins');
  var elMetaHigh = document.getElementById('meta-high-score');

  var elStatusBanner = document.getElementById('status-banner');
  var elStatusText = document.getElementById('status-banner-text');
  var elStatusNewBtn = document.getElementById('status-banner-new');

  var elResultOverlay = document.getElementById('result-overlay');
  var elResultCard = document.getElementById('result-card');
  var elResultBadge = document.getElementById('result-badge');
  var elResultTitle = document.getElementById('result-title');
  var elResultSub = document.getElementById('result-sub');
  var elResultMoves = document.getElementById('result-moves');
  var elResultScore = document.getElementById('result-score');
  var elResultWins = document.getElementById('result-wins');
  var elResultReplay = document.getElementById('result-replay');
  var elResultInspect = document.getElementById('result-inspect');

  var elConfettiCanvas = document.getElementById('confetti-canvas');
  var elRoomStrip = document.getElementById('caro-room-strip');
  var elRoomCode = document.getElementById('caro-room-code');
  var elRoomStatus = document.getElementById('caro-room-status');
  var elRoomPlayers = document.getElementById('caro-room-players');
  var elCopyInvite = document.getElementById('caro-copy-invite');
  var elLeaveRoom = document.getElementById('caro-leave-room');
  var elBoardShell = document.getElementById('caro-board-shell');
  var el3dWrap = document.getElementById('caro-3d-wrap');
  var elBtnView3d = document.getElementById('btn-view-3d');
  var elBtnView2d = document.getElementById('btn-view-2d');
  var elBtnCamPreset = document.getElementById('btn-cam-preset');
  var elCamPresetLabel = document.getElementById('cam-preset-label');
  var cellButtons = [];
  var view3dEnabled = true;

  function is3dActive() {
    return view3dEnabled && Boolean(window.Caro3D && window.Caro3D.isReady());
  }

  function syncBoard3DState() {
    if (!window.Caro3D || !window.Caro3D.isReady()) return;
    window.Caro3D.clearBoard();
    for (var i = 0; i < state.history.length; i++) {
      var mv = state.history[i];
      window.Caro3D.placePiece(mv.r, mv.c, mv.player, false);
    }
    if (state.history.length > 0) {
      var last = state.history[state.history.length - 1];
      window.Caro3D.setLastMove(last.r, last.c, last.player);
    }
    window.Caro3D.setTurn(state.turn);
    if (state.gameOver && (state.winner === 'X' || state.winner === 'O') && state.history.length > 0) {
      var lastM = state.history[state.history.length - 1];
      var wl = findWinningLine(state.board, lastM.r, lastM.c, state.winner);
      if (wl) window.Caro3D.showWin(wl, state.winner);
    }
  }

  function setViewMode(use3d) {
    view3dEnabled = Boolean(use3d);
    if (elBtnView3d) {
      elBtnView3d.classList.toggle('is-active', view3dEnabled);
      elBtnView3d.setAttribute('aria-pressed', view3dEnabled ? 'true' : 'false');
    }
    if (elBtnView2d) {
      elBtnView2d.classList.toggle('is-active', !view3dEnabled);
      elBtnView2d.setAttribute('aria-pressed', !view3dEnabled ? 'true' : 'false');
    }
    if (elBtnCamPreset) elBtnCamPreset.hidden = !view3dEnabled;
    if (elBoardShell) {
      elBoardShell.classList.toggle('is-view-3d', view3dEnabled);
    }
    if (view3dEnabled && window.Caro3D && window.Caro3D.isReady()) {
      window.Caro3D.resize();
    }
  }

  function tryMountCaro3D() {
    if (!window.Caro3D || !el3dWrap) return;
    if (window.Caro3D.isReady()) return;
    var ok = window.Caro3D.mount(el3dWrap, {
      onCellClick: function (r, c) {
        if (state.gameOver || state.aiThinking) return;
        if (state.mode === 'ai' && state.turn === getAiSide()) return;
        if (!inBounds(r, c) || state.board[r][c]) return;
        if (state.mode === 'online') submitOnlineMove(r, c);
        else placeStone(r, c, state.turn);
      },
      getCellValue: function (r, c) {
        return inBounds(r, c) ? state.board[r][c] : null;
      },
      isLocked: function () {
        if (state.gameOver || state.aiThinking) return true;
        if (state.mode === 'online' && (!state.onlineReady || state.turn !== state.myOnlineSide)) return true;
        return false;
      },
      getTurn: function () { return state.turn; }
    });
    if (ok && elBoardShell) {
      elBoardShell.classList.add('is-3d-ready');
      syncBoard3DState();
      setViewMode(view3dEnabled);
    } else if (elBoardShell) {
      elBoardShell.classList.remove('is-3d-ready', 'is-view-3d');
      setViewMode(false);
    }
  }

  // ---------- Confetti Engine ----------
  var confettiParticles = [];
  var confettiRafId = null;

  function resizeConfettiCanvas() {
    if (!elConfettiCanvas) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    elConfettiCanvas.width = Math.floor(window.innerWidth * dpr);
    elConfettiCanvas.height = Math.floor(window.innerHeight * dpr);
    var ctx = elConfettiCanvas.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function stopConfetti() {
    if (confettiRafId !== null) {
      cancelAnimationFrame(confettiRafId);
      confettiRafId = null;
    }
    confettiParticles = [];
    if (elConfettiCanvas) {
      var ctx = elConfettiCanvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  function launchConfetti(winner) {
    if (!elConfettiCanvas) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    resizeConfettiCanvas();
    stopConfetti();

    var palette = winner === 'O'
      ? ['#ff4d94', '#f472b6', '#fbcfe8', '#c084fc', '#fbbf24', '#ffffff']
      : ['#22d3ee', '#38bdf8', '#a5f3fc', '#818cf8', '#fbbf24', '#ffffff'];

    var w = window.innerWidth;
    var h = window.innerHeight;
    var total = 135;

    for (var i = 0; i < total; i++) {
      var originType = i % 3;
      var startX, startY, vx, vy;
      if (originType === 0) {
        startX = w * 0.16 + (Math.random() - 0.5) * 60;
        startY = h * 0.72;
        vx = 3.2 + Math.random() * 6.5;
        vy = -(9.5 + Math.random() * 7.5);
      } else if (originType === 1) {
        startX = w * 0.84 + (Math.random() - 0.5) * 60;
        startY = h * 0.72;
        vx = -(3.2 + Math.random() * 6.5);
        vy = -(9.5 + Math.random() * 7.5);
      } else {
        startX = w * 0.5 + (Math.random() - 0.5) * Math.min(w * 0.5, 420);
        startY = h * 0.12;
        vx = (Math.random() - 0.5) * 7.2;
        vy = -(3.5 + Math.random() * 5.2);
      }

      confettiParticles.push({
        x: startX,
        y: startY,
        vx: vx,
        vy: vy,
        size: 5 + Math.random() * 6,
        ratio: 0.45 + Math.random() * 0.55,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.28,
        swayOffset: Math.random() * Math.PI * 2,
        color: palette[Math.floor(Math.random() * palette.length)],
        shape: Math.random() < 0.25 ? 'circle' : 'rect',
        life: 1,
        decay: 0.0042 + Math.random() * 0.0038
      });
    }

    var ctx = elConfettiCanvas.getContext('2d');
    var lastTime = performance.now();

    function frame(now) {
      var dt = Math.min(2.2, (now - lastTime) / 16.67);
      lastTime = now;
      ctx.clearRect(0, 0, w, h);

      var alive = 0;
      for (var i = 0; i < confettiParticles.length; i++) {
        var p = confettiParticles[i];
        if (p.life <= 0 || p.y > h + 40) continue;
        alive++;

        p.vy += 0.21 * dt;
        p.vx *= Math.pow(0.988, dt);
        p.x += (p.vx + Math.sin(now * 0.005 + p.swayOffset) * 0.9) * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
        p.life -= p.decay * dt;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.25));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;

        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -(p.size * p.ratio) / 2, p.size, p.size * p.ratio);
        }
        ctx.restore();
      }

      if (alive > 0) {
        confettiRafId = requestAnimationFrame(frame);
      } else {
        stopConfetti();
      }
    }

    confettiRafId = requestAnimationFrame(frame);
  }

  // ---------- Helpers ----------
  function createEmptyBoard() {
    var board = [];
    for (var r = 0; r < SIZE; r++) {
      var row = [];
      for (var c = 0; c < SIZE; c++) row.push(null);
      board.push(row);
    }
    return board;
  }

  function inBounds(r, c) {
    return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
  }

  function getAiSide() {
    return state.humanSide === 'X' ? 'O' : 'X';
  }

  function getPlayerLabel(side) {
    if (state.mode === 'online') {
      var players = (state.roomData && state.roomData.players) || {};
      var match = Object.keys(players).map(function (k) { return players[k]; }).filter(function (p) { return p.side === side; })[0];
      if (side === state.myOnlineSide) return 'Bạn (' + side + ')';
      return (match && match.name ? match.name : 'Đối thủ') + ' (' + side + ')';
    }
    if (state.mode === 'ai') {
      return side === state.humanSide ? 'Bạn (' + side + ')' : 'AI (' + side + ')';
    }
    return side === 'X' ? 'Người chơi 1 (X)' : 'Người chơi 2 (O)';
  }

  function getDifficultyLabel(diff) {
    if (diff === 'easy') return 'Dễ';
    if (diff === 'medium') return 'Trung bình';
    return 'Khó';
  }

  /**
   * Kiểm tra đoạn 5 quân liên tiếp có bị chặn 2 đầu bởi đối thủ không (Luật Caro VN).
   * Cạnh bàn cờ KHÔNG tính là bị chặn.
   */
  function findWinningLine(board, r, c, player) {
    var opp = player === 'X' ? 'O' : 'X';
    for (var i = 0; i < 4; i++) {
      var dr = DIRECTIONS[i][0];
      var dc = DIRECTIONS[i][1];
      var line = [{ r: r, c: c }];

      var s = 1;
      while (inBounds(r + dr * s, c + dc * s) && board[r + dr * s][c + dc * s] === player) {
        line.push({ r: r + dr * s, c: c + dc * s });
        s++;
      }
      var t = 1;
      while (inBounds(r - dr * t, c - dc * t) && board[r - dr * t][c - dc * t] === player) {
        line.unshift({ r: r - dr * t, c: c - dc * t });
        t++;
      }

      if (line.length >= 5) {
        var beforeR = line[0].r - dr;
        var beforeC = line[0].c - dc;
        var afterR = line[line.length - 1].r + dr;
        var afterC = line[line.length - 1].c + dc;
        var blockedBefore = inBounds(beforeR, beforeC) && board[beforeR][beforeC] === opp;
        var blockedAfter = inBounds(afterR, afterC) && board[afterR][afterC] === opp;

        // Luật Cờ Caro Việt Nam: 5+ quân liên tiếp bị đối thủ chặn cả 2 đầu KHÔNG thắng!
        if (blockedBefore && blockedAfter) continue;

        if (line.length === 5) return line;
        var placedIdx = 0;
        for (var k = 0; k < line.length; k++) {
          if (line[k].r === r && line[k].c === c) {
            placedIdx = k;
            break;
          }
        }
        var start = Math.max(0, Math.min(placedIdx - 2, line.length - 5));
        return line.slice(start, start + 5);
      }
    }
    return null;
  }

  function hasBlockedFive(board, r, c, player) {
    var opp = player === 'X' ? 'O' : 'X';
    for (var i = 0; i < 4; i++) {
      var dr = DIRECTIONS[i][0], dc = DIRECTIONS[i][1];
      var s = 1, t = 1;
      while (inBounds(r + dr * s, c + dc * s) && board[r + dr * s][c + dc * s] === player) s++;
      while (inBounds(r - dr * t, c - dc * t) && board[r - dr * t][c - dc * t] === player) t++;
      var len = s + t - 1;
      if (len >= 5) {
        var br = r - dr * t, bc = c - dc * t;
        var ar = r + dr * s, ac = c + dc * s;
        if (inBounds(br, bc) && board[br][bc] === opp && inBounds(ar, ac) && board[ar][ac] === opp) {
          return true;
        }
      }
    }
    return false;
  }

  function computeWinScore(winner) {
    var moveCount = state.history.length;
    var timeLeftSec = Math.max(0, Math.ceil(state.remainingMs / 1000));
    var efficiencyBonus = Math.max(0, (90 - moveCount) * 8);

    if (state.mode === 'ai') {
      var base = state.difficulty === 'hard' ? 2000 : (state.difficulty === 'medium' ? 1000 : 500);
      return base + efficiencyBonus + timeLeftSec * 5;
    }
    if (state.mode === 'online') {
      return 1500 + efficiencyBonus + timeLeftSec * 6;
    }
    return 400 + Math.max(0, (90 - moveCount) * 5) + timeLeftSec * 3;
  }

  // ---------- Board DOM Setup ----------
  function buildGridDOM() {
    elGrid.innerHTML = '';
    cellButtons = [];
    var frag = document.createDocumentFragment();

    for (var r = 0; r < SIZE; r++) {
      var rowArr = [];
      for (var c = 0; c < SIZE; c++) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'caro-cell';
        if (HOSHI_COORDS[r + ',' + c]) {
          btn.classList.add('is-hoshi');
        }
        btn.setAttribute('data-row', String(r));
        btn.setAttribute('data-col', String(c));
        btn.setAttribute('role', 'gridcell');
        btn.setAttribute('aria-label', 'Ô hàng ' + (r + 1) + ', cột ' + (c + 1));
        frag.appendChild(btn);
        rowArr.push(btn);
      }
      cellButtons.push(rowArr);
    }

    elGrid.appendChild(frag);
  }

  function renderCell(r, c, player, animate) {
    var btn = cellButtons[r][c];
    btn.innerHTML = '';
    btn.classList.remove('is-filled', 'has-x', 'has-o', 'is-win-cell', 'is-last-move');

    if (!player) {
      btn.setAttribute('aria-label', 'Ô hàng ' + (r + 1) + ', cột ' + (c + 1) + ', trống');
      return;
    }

    btn.classList.add('is-filled', player === 'X' ? 'has-x' : 'has-o');
    btn.setAttribute('aria-label', 'Ô hàng ' + (r + 1) + ', cột ' + (c + 1) + ', quân ' + player);

    if (animate) {
      var ripple = document.createElement('span');
      ripple.className = 'caro-ripple' + (player === 'O' ? ' caro-ripple--o' : '');
      btn.appendChild(ripple);
      ripple.addEventListener('animationend', function () {
        if (ripple.parentNode) ripple.parentNode.removeChild(ripple);
      });
    }

    btn.insertAdjacentHTML('beforeend', player === 'X' ? SVG_X : SVG_O);
    if (!animate) {
      var pieceEl = btn.querySelector('.caro-piece');
      if (pieceEl) pieceEl.style.animation = 'none';
    }
  }

  function updateLastMoveMarker() {
    var prev = elGrid.querySelectorAll('.is-last-move');
    for (var i = 0; i < prev.length; i++) {
      prev[i].classList.remove('is-last-move');
    }
    if (state.history.length > 0) {
      var last = state.history[state.history.length - 1];
      cellButtons[last.r][last.c].classList.add('is-last-move');
      if (is3dActive()) window.Caro3D.setLastMove(last.r, last.c, last.player);
    } else if (is3dActive()) {
      window.Caro3D.setLastMove(-1, -1, 'X');
    }
  }

  // ---------- SVG Winning Laser Beam ----------
  function clearWinBeam() {
    elWinSvg.innerHTML = '';
    elGrid.classList.remove('has-winner');
    var winCells = elGrid.querySelectorAll('.is-win-cell');
    for (var i = 0; i < winCells.length; i++) {
      winCells[i].classList.remove('is-win-cell');
    }
    if (window.Caro3D && window.Caro3D.isReady()) {
      window.Caro3D.clearWin();
    }
  }

  function drawWinBeam(winCells, winner) {
    if (!winCells || winCells.length < 2) return;
    elGrid.classList.add('has-winner');
    if (window.Caro3D && window.Caro3D.isReady()) {
      window.Caro3D.showWin(winCells, winner);
    }

    for (var i = 0; i < winCells.length; i++) {
      cellButtons[winCells[i].r][winCells[i].c].classList.add('is-win-cell');
    }

    var first = winCells[0];
    var last = winCells[winCells.length - 1];
    var x1 = first.c * 10 + 5;
    var y1 = first.r * 10 + 5;
    var x2 = last.c * 10 + 5;
    var y2 = last.r * 10 + 5;
    var length = Math.hypot(x2 - x1, y2 - y1);

    var color = winner === 'O' ? '#ff4d94' : '#22d3ee';
    var core = winner === 'O' ? '#fff1f2' : '#ecfeff';
    var filterId = 'beamGlowFilter_' + winner;

    elWinSvg.innerHTML =
      '<defs>' +
        '<filter id="' + filterId + '" x="-30%" y="-30%" width="160%" height="160%">' +
          '<feGaussianBlur stdDeviation="1.9" result="blur" />' +
          '<feMerge>' +
            '<feMergeNode in="blur" />' +
            '<feMergeNode in="blur" />' +
            '<feMergeNode in="SourceGraphic" />' +
          '</feMerge>' +
        '</filter>' +
      '</defs>' +
      '<line class="caro-beam-glow" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"' +
        ' stroke="' + color + '" stroke-width="3.4" filter="url(#' + filterId + ')"' +
        ' stroke-dasharray="' + length + '" stroke-dashoffset="' + length + '" />' +
      '<line class="caro-beam-core" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"' +
        ' stroke="' + core + '" stroke-width="1.25"' +
        ' stroke-dasharray="' + length + '" stroke-dashoffset="' + length + '" />' +
      '<circle cx="' + x1 + '" cy="' + y1 + '" r="3.4" fill="none" stroke="' + core + '" stroke-width="0.9" opacity="0.9" />' +
      '<circle cx="' + x2 + '" cy="' + y2 + '" r="3.4" fill="none" stroke="' + core + '" stroke-width="0.9" opacity="0.9" />';

    var glowLine = elWinSvg.querySelector('.caro-beam-glow');
    var coreLine = elWinSvg.querySelector('.caro-beam-core');

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (glowLine) glowLine.style.strokeDashoffset = '0';
        if (coreLine) coreLine.style.strokeDashoffset = '0';
      });
    });
  }

  // ---------- Timer Management (30s / turn) ----------
  function stopTurnTimer() {
    if (state.timerIntervalId !== null) {
      clearInterval(state.timerIntervalId);
      state.timerIntervalId = null;
    }
  }

  function renderTimerUI(ms) {
    var clamped = Math.max(0, Math.min(TURN_DURATION_MS, ms));
    var seconds = Math.ceil(clamped / 1000);
    var ratio = clamped / TURN_DURATION_MS;

    elTimerText.textContent = seconds + 's';
    elTimerFill.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';

    var isDanger = !state.gameOver && !state.aiThinking && seconds <= 5 && seconds > 0;
    var isWarning = !state.gameOver && !state.aiThinking && seconds <= 10 && seconds > 5;

    elTimerReadout.classList.toggle('is-warning', isWarning);
    elTimerReadout.classList.toggle('is-danger', isDanger);
    elTimerFill.classList.toggle('is-o', state.turn === 'O');
    elTimerFill.classList.toggle('is-warning', isWarning);
    elTimerFill.classList.toggle('is-danger', isDanger);

    return seconds;
  }

  function startTurnTimer(durationMs) {
    stopTurnTimer();
    state.remainingMs = durationMs !== undefined ? durationMs : TURN_DURATION_MS;
    state.turnDeadline = Date.now() + state.remainingMs;
    state.lastWarnSecond = 0;
    state.timerPausedForTab = false;
    renderTimerUI(state.remainingMs);

    if (state.gameOver || state.aiThinking) return;

    state.timerIntervalId = setInterval(function () {
      if (state.gameOver || state.aiThinking || state.timerPausedForTab) return;
      var left = state.turnDeadline - Date.now();
      state.remainingMs = Math.max(0, left);
      var sec = renderTimerUI(state.remainingMs);

      if (sec <= 5 && sec >= 1 && sec !== state.lastWarnSecond) {
        state.lastWarnSecond = sec;
        if (AudioFX && typeof AudioFX.playHover === 'function') {
          AudioFX.playHover();
        }
      }

      if (state.remainingMs <= 0) {
        stopTurnTimer();
        handleTimeout();
      }
    }, 100);
  }

  function handleTimeout() {
    if (state.gameOver) return;
    if (state.mode === 'online') {
      if (state.turn === state.myOnlineSide && state.onlineReady && Online) {
        var oppSide = state.turn === 'X' ? 'O' : 'X';
        Online.updateRoomState(state.roomCode, {
          winner: oppSide,
          reason: 'timeout',
          seq: state.onlineSeq + 1
        });
      }
      return;
    }
    var loser = state.turn;
    var winner = loser === 'X' ? 'O' : 'X';
    finishGame(winner, null, 'timeout');
  }

  // ---------- UI Sync ----------
  function syncStorageMeta() {
    if (!Storage) return;
    var stats = Storage.getGameStats(GAME_ID);
    elMetaHigh.textContent = stats.highScore > 0 ? stats.highScore.toLocaleString('vi-VN') : '—';
    elMetaWins.textContent = stats.wins.toLocaleString('vi-VN');
  }

  function updateHUD() {
    var onlineLocked = state.mode === 'online' && (!state.onlineReady || state.turn !== state.myOnlineSide);
    // Grid classes
    elGrid.classList.toggle('turn-x', state.turn === 'X');
    elGrid.classList.toggle('turn-o', state.turn === 'O');
    elGrid.classList.toggle('is-locked', state.gameOver || state.aiThinking || onlineLocked);
    if (window.Caro3D && window.Caro3D.isReady()) {
      window.Caro3D.setTurn(state.turn);
    }

    // Active turn indicator
    elTurnIcon.innerHTML = state.turn === 'X' ? SVG_MINI_X : SVG_MINI_O;
    elTurnIcon.classList.toggle('is-x', state.turn === 'X');
    elTurnIcon.classList.toggle('is-o', state.turn === 'O');
    elTurnName.classList.toggle('is-x', state.turn === 'X');
    elTurnName.classList.toggle('is-o', state.turn === 'O');

    if (state.mode === 'online' && !state.onlineReady) {
      elTurnLabel.textContent = 'Phòng Online';
      elTurnName.textContent = 'Đang chờ đối thủ vào...';
    } else if (state.gameOver) {
      elTurnLabel.textContent = 'Trạng thái';
      elTurnName.textContent = state.winner === 'draw' ? 'Hòa cờ' : getPlayerLabel(state.winner) + ' thắng';
    } else {
      elTurnLabel.textContent = 'Lượt hiện tại';
      elTurnName.textContent = getPlayerLabel(state.turn);
    }

    elThinking.hidden = !state.aiThinking;

    // Scoreboard labels & active turn highlight
    if (state.mode === 'online') {
      elScoreTagX.textContent = getPlayerLabel('X');
      elScoreTagO.textContent = getPlayerLabel('O');
    } else if (state.mode === 'ai') {
      elScoreTagX.textContent = state.humanSide === 'X' ? 'Bạn (X)' : 'AI (X)';
      elScoreTagO.textContent = state.humanSide === 'O' ? 'Bạn (O)' : 'AI (O)';
    } else {
      elScoreTagX.textContent = 'P1 (X)';
      elScoreTagO.textContent = 'P2 (O)';
    }
    elScoreX.textContent = String(state.sessionScore.X);
    elScoreDraw.textContent = String(state.sessionScore.draw);
    elScoreO.textContent = String(state.sessionScore.O);

    elScoreBoxX.classList.toggle('is-turn-x', !state.gameOver && state.turn === 'X');
    elScoreBoxO.classList.toggle('is-turn-o', !state.gameOver && state.turn === 'O');

    // AI options visibility & Room strip visibility
    elAiOptions.hidden = state.mode !== 'ai';
    if (elRoomStrip) elRoomStrip.hidden = state.mode !== 'online';

    // Move counter & Undo button state
    elMoveCount.textContent = String(state.history.length);
    var minUndoCount = (state.mode === 'ai' && state.humanSide === 'O') ? 2 : 1;
    elBtnUndo.disabled = state.mode === 'online' || state.gameOver || state.aiThinking || state.history.length < minUndoCount;

    // Segmented button active states
    document.querySelectorAll('[data-mode]').forEach(function (btn) {
      var active = btn.getAttribute('data-mode') === state.mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    document.querySelectorAll('[data-diff]').forEach(function (btn) {
      var active = btn.getAttribute('data-diff') === state.difficulty;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    document.querySelectorAll('[data-side]').forEach(function (btn) {
      var active = btn.getAttribute('data-side') === state.humanSide;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    syncStorageMeta();
  }

  // ---------- Game Flow ----------
  function cancelPendingAI() {
    if (state.aiTimerId !== null) {
      clearTimeout(state.aiTimerId);
      state.aiTimerId = null;
    }
    state.aiThinking = false;
  }

  function placeStone(r, c, player) {
    state.board[r][c] = player;
    state.history.push({ r: r, c: c, player: player });
    renderCell(r, c, player, true);
    if (window.Caro3D && window.Caro3D.isReady()) {
      window.Caro3D.placePiece(r, c, player, true);
    }
    updateLastMoveMarker();

    if (AudioFX && typeof AudioFX.playMove === 'function') {
      AudioFX.playMove();
    }

    var winLine = findWinningLine(state.board, r, c, player);
    if (winLine) {
      if (EM) {
        EM.slam(player === state.humanSide || state.mode !== 'ai' ? '🏆 NGŨ LIÊN THẮNG!' : '😱 AI NỐI 5 RỒI!', player === 'O' ? 'danger' : 'ice');
        EM.setMood(elCaroMascot, 'hype', '🤩', 'Đường 5 quá đỉnh!', 3000, 'hype');
      }
      finishGame(player, winLine, 'five');
      return;
    }

    // Luật VN: 5 quân liên tiếp bị chặn 2 đầu -> KHÔNG thắng, bắn hiệu ứng đặc biệt!
    if (hasBlockedFive(state.board, r, c, player)) {
      if (EM) {
        EM.slam('🛡️ CHẶN 2 ĐẦU!', 'ice');
        EM.setMood(elCaroMascot, 'shock', '😱', 'Bị chặn 2 đầu rồi — chưa thắng!', 2600, 'danger');
        EM.shake(elBoardShell);
      }
      if (AudioFX && AudioFX.playMismatch) AudioFX.playMismatch();
    } else if (EM && state.mode === 'ai') {
      if (player === state.humanSide && Math.random() < 0.35) {
        EM.setMood(elCaroMascot, 'happy', '😏', ['Nước này gắt nha!', 'Để coi AI đỡ nổi không!', 'Đánh chuẩn rồi!'][(Math.random() * 3) | 0], 1700);
      } else if (player === getAiSide() && Math.random() < 0.38) {
        EM.setMood(elCaroMascot, 'think', '🤖', ['Coi chừng nước đôi!', 'Hehe chặn nhé!', 'Nghĩ kỹ nha bạn!'][(Math.random() * 3) | 0], 1700);
      }
    }

    if (state.history.length >= SIZE * SIZE) {
      finishGame('draw', null, 'full');
      return;
    }

    state.turn = player === 'X' ? 'O' : 'X';
    updateHUD();

    if (state.mode === 'ai' && state.turn === getAiSide()) {
      scheduleAIMove();
    } else {
      startTurnTimer(TURN_DURATION_MS);
    }
  }

  function scheduleAIMove() {
    cancelPendingAI();
    stopTurnTimer();
    state.aiThinking = true;
    state.remainingMs = TURN_DURATION_MS;
    renderTimerUI(TURN_DURATION_MS);
    updateHUD();

    // Độ trễ ngắn tự nhiên để người chơi cảm nhận nhịp đấu mượt mà
    var delay = state.difficulty === 'easy' ? 320 : (state.difficulty === 'medium' ? 400 : 340);
    state.aiTimerId = setTimeout(function () {
      state.aiTimerId = null;
      if (state.gameOver || state.mode !== 'ai') {
        state.aiThinking = false;
        return;
      }

      var aiSide = getAiSide();
      var move = AI ? AI.chooseMove(state.board, aiSide, state.difficulty) : { r: 7, c: 7 };
      state.aiThinking = false;

      if (!move || !inBounds(move.r, move.c) || state.board[move.r][move.c]) {
        // Fallback an toàn nếu ô trả về không hợp lệ
        for (var r = 0; r < SIZE; r++) {
          for (var c = 0; c < SIZE; c++) {
            if (!state.board[r][c]) {
              placeStone(r, c, aiSide);
              return;
            }
          }
        }
        return;
      }

      placeStone(move.r, move.c, aiSide);
    }, delay);
  }

  function finishGame(winner, winLine, reason) {
    cancelPendingAI();
    stopTurnTimer();
    state.gameOver = true;
    state.winner = winner;

    if (winner === 'draw') {
      state.sessionScore.draw += 1;
    } else {
      state.sessionScore[winner] += 1;
    }

    if (winLine) {
      drawWinBeam(winLine, winner);
    }

    var isHumanWin = (state.mode === 'pvp' && winner !== 'draw')
      || (state.mode === 'ai' && winner === state.humanSide)
      || (state.mode === 'online' && winner === state.myOnlineSide);
    var isAiWin = (state.mode === 'ai' && winner === getAiSide())
      || (state.mode === 'online' && winner !== 'draw' && winner !== state.myOnlineSide);
    var awardedScore = 0;
    var totalWinsAfter = Storage ? Storage.getWins(GAME_ID) : 0;
    var isNewHigh = false;

    if (Storage) {
      if (isHumanWin) {
        awardedScore = computeWinScore(winner);
        var res = Storage.recordGameResult(GAME_ID, { won: true, score: awardedScore });
        if (res) {
          totalWinsAfter = res.stats.wins;
          isNewHigh = res.isNewHigh;
        }
      } else {
        var lossRes = Storage.recordGameResult(GAME_ID, { won: false });
        if (lossRes) {
          totalWinsAfter = lossRes.stats.wins;
        }
      }
    }

    if (isHumanWin) {
      if (AudioFX) AudioFX.playWin();
      launchConfetti(winner);
    } else if (isAiWin) {
      if (AudioFX) AudioFX.playLose();
    } else {
      if (AudioFX) AudioFX.playMatch(1);
    }

    updateHUD();
    showResultModal(winner, reason, awardedScore, totalWinsAfter, isNewHigh, isHumanWin);
  }

  function showResultModal(winner, reason, awardedScore, totalWins, isNewHigh, isHumanWin) {
    var accent = '#94a3b8';
    var accentRgb = '148, 163, 184';
    var badge = 'HÒA CỜ';
    var title = 'Bất phân thắng bại!';
    var subtitle = 'Toàn bộ 225 ô đã được lấp đầy.';

    if (winner === 'X' || winner === 'O') {
      accent = winner === 'O' ? '#ff4d94' : '#22d3ee';
      accentRgb = winner === 'O' ? '255, 77, 148' : '34, 211, 238';

      if (state.mode === 'online') {
        if (isHumanWin) {
          badge = isNewHigh ? 'KỶ LỤC & THẮNG ONLINE' : 'CHIẾN THẮNG ONLINE';
          title = 'Bạn đã hạ gục đối thủ!';
          subtitle = reason === 'timeout'
            ? 'Đối thủ hết 30 giây lượt đi.'
            : 'Chiến thắng thuyết phục với đường 5 quân liên tiếp!';
        } else {
          badge = 'THẤT BẠI';
          title = 'Đối thủ đã chiến thắng';
          subtitle = reason === 'timeout'
            ? 'Bạn đã hết 30 giây lượt đi.'
            : 'Hãy bấm Chơi lại để tái đấu ngay!';
        }
      } else if (state.mode === 'ai') {
        if (isHumanWin) {
          badge = isNewHigh ? 'KỶ LỤC MỚI' : 'CHIẾN THẮNG';
          title = 'Bạn đã chiến thắng!';
          subtitle = reason === 'timeout'
            ? 'AI hết thời gian lượt.'
            : 'Xuất sắc! Bạn đã hạ AI mức ' + getDifficultyLabel(state.difficulty) + '.';
        } else {
          badge = 'THẤT BẠI';
          title = 'AI giành chiến thắng';
          subtitle = reason === 'timeout'
            ? 'Bạn đã hết 30 giây lượt đi.'
            : 'AI mức ' + getDifficultyLabel(state.difficulty) + ' đã nối đủ 5 quân.';
        }
      } else {
        badge = isNewHigh ? 'KỶ LỤC MỚI' : 'CHIẾN THẮNG';
        title = (winner === 'X' ? 'Người chơi 1 (X)' : 'Người chơi 2 (O)') + ' thắng!';
        subtitle = reason === 'timeout'
          ? 'Đối thủ đã hết 30 giây suy nghĩ.'
          : 'Đường 5 quân liên tiếp quá đẳng cấp!';
      }
    }

    elResultCard.style.setProperty('--res-accent', accent);
    elResultCard.style.setProperty('--res-accent-rgb', accentRgb);
    elResultBadge.textContent = badge;
    elResultTitle.textContent = title;
    elResultSub.textContent = subtitle;
    elResultMoves.textContent = String(state.history.length);
    elResultScore.textContent = awardedScore > 0 ? '+' + awardedScore.toLocaleString('vi-VN') : '0';
    elResultWins.textContent = totalWins.toLocaleString('vi-VN');

    // Cập nhật status banner (dùng khi người chơi bấm "Xem bàn cờ")
    elStatusBanner.classList.toggle('is-x', winner === 'X');
    elStatusBanner.classList.toggle('is-o', winner === 'O');
    elStatusText.textContent = title;
    elStatusBanner.hidden = true;

    // Hiện modal hơi trễ 520ms nếu có đường tia sáng thắng để người chơi ngắm đường tia trước
    var showDelay = reason === 'five' ? 560 : 120;
    if (state.resultModalTimerId !== null) {
      clearTimeout(state.resultModalTimerId);
    }
    state.resultModalTimerId = setTimeout(function () {
      state.resultModalTimerId = null;
      if (state.gameOver) {
        elResultOverlay.hidden = false;
      }
    }, showDelay);
  }

  function undoMove() {
    if (state.gameOver || state.aiThinking || state.history.length === 0) return;

    var steps = 1;
    if (state.mode === 'ai') {
      // Đang ở lượt người chơi sau nước AI -> hoàn tác 2 nước để quay lại lượt người chơi
      var last = state.history[state.history.length - 1];
      if (last.player === getAiSide() && state.history.length >= 2) {
        steps = 2;
      } else if (state.humanSide === 'O' && state.history.length <= 1) {
        return;
      }
    }

    if (AudioFX) AudioFX.playClick();

    for (var i = 0; i < steps && state.history.length > 0; i++) {
      var popped = state.history.pop();
      state.board[popped.r][popped.c] = null;
      renderCell(popped.r, popped.c, null, false);
      if (window.Caro3D && window.Caro3D.isReady()) {
        window.Caro3D.removePiece(popped.r, popped.c);
      }
      state.turn = popped.player;
    }

    updateLastMoveMarker();
    updateHUD();
    startTurnTimer(TURN_DURATION_MS);
  }

  function resetGame(playSound) {
    if (playSound && AudioFX) AudioFX.playClick();

    cancelPendingAI();
    stopTurnTimer();
    if (state.resultModalTimerId !== null) {
      clearTimeout(state.resultModalTimerId);
      state.resultModalTimerId = null;
    }
    stopConfetti();
    clearWinBeam();

    elResultOverlay.hidden = true;
    elStatusBanner.hidden = true;

    state.board = createEmptyBoard();
    state.history = [];
    state.turn = 'X';
    state.gameOver = false;
    state.winner = null;
    state.remainingMs = TURN_DURATION_MS;

    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) {
        renderCell(r, c, null, false);
      }
    }
    if (window.Caro3D && window.Caro3D.isReady()) {
      window.Caro3D.clearBoard();
    }

    updateHUD();

    if (state.mode === 'online') {
      if (state.roomCode && Online && state.onlineReady) {
        Online.updateRoomState(state.roomCode, {
          moves: [],
          turn: 'X',
          winner: null,
          reason: null,
          turnDeadline: Online.serverNow() + TURN_DURATION_MS,
          seq: state.onlineSeq + 1
        });
      }
      return;
    }

    if (state.mode === 'ai' && state.humanSide === 'O') {
      scheduleAIMove();
    } else {
      startTurnTimer(TURN_DURATION_MS);
    }
  }

  // ---------- Online PvP Controller ----------
  function disconnectOnline(doLeave) {
    if (state.onlineUnsub) {
      state.onlineUnsub();
      state.onlineUnsub = null;
    }
    var oldCode = state.roomCode;
    state.roomCode = '';
    state.roomData = null;
    state.onlineReady = false;
    state.onlineSeq = -1;
    if (doLeave && oldCode && Online) {
      Online.leaveRoom(oldCode);
    }
  }

  function renderRoomStrip() {
    if (!elRoomStrip || !state.roomData) return;
    elRoomCode.textContent = 'PHÒNG: ' + state.roomCode;
    var playersObj = state.roomData.players || {};
    var uids = Object.keys(playersObj);
    elRoomStatus.textContent = uids.length < 2
      ? 'Đang chờ đối thủ vào...'
      : (state.gameOver ? 'Đã kết thúc — bấm Chơi lại để tái đấu' : 'Đang thi đấu trực tiếp');

    elRoomPlayers.innerHTML = '';
    uids.sort(function (a, b) {
      return playersObj[a].side === 'X' ? -1 : (playersObj[b].side === 'X' ? 1 : 0);
    }).forEach(function (uid) {
      var p = playersObj[uid];
      var isTurn = !state.gameOver && state.onlineReady && p.side === state.turn;
      var card = document.createElement('div');
      card.className = 'ma-room-player' + (isTurn ? ' is-active' : '');
      card.innerHTML =
        '<span class="ma-avatar" style="background:' + Online.escapeHtml(p.avatarColor || '#38bdf8') + ';">' +
          Online.escapeHtml(Online.getInitials(p.name || 'P')) +
          '<span class="ma-avatar__dot' + (p.online !== false ? ' is-online' : '') + '"></span>' +
        '</span>' +
        '<div class="ma-room-player__info">' +
          '<span class="ma-room-player__name">' + Online.escapeHtml(p.name || 'Người chơi') + (uid === Online.getUid() ? ' (Bạn)' : '') + '</span>' +
          '<span class="ma-room-player__meta">Cầm quân ' + Online.escapeHtml(p.side || '?') + '</span>' +
        '</div>';
      elRoomPlayers.appendChild(card);
    });
  }

  function enterOnlineRoom(code, isHost) {
    disconnectOnline(false);
    state.mode = 'online';
    state.roomCode = code;
    state.myOnlineSide = isHost ? 'X' : 'O';
    state.onlineSeq = -1;
    state.onlineReady = false;
    state.sessionScore = { X: 0, draw: 0, O: 0 };

    cancelPendingAI();
    stopTurnTimer();
    stopConfetti();
    clearWinBeam();
    elResultOverlay.hidden = true;
    elStatusBanner.hidden = true;
    state.board = createEmptyBoard();
    state.history = [];
    state.turn = 'X';
    state.gameOver = false;
    state.winner = null;
    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) renderCell(r, c, null, false);
    }
    if (window.Caro3D && window.Caro3D.isReady()) window.Caro3D.clearBoard();

    if (Online && Online.getUid()) {
      Online.updatePlayer(code, { side: isHost ? 'X' : 'O' }).catch(function () {});
    }

    state.onlineUnsub = Online.subscribeRoom(code, function (room) {
      if (!room) {
        disconnectOnline(false);
        state.mode = 'ai';
        resetGame(false);
        return;
      }
      state.roomData = room;
      var players = room.players || {};
      var uids = Object.keys(players);
      var myUid = Online.getUid();

      // Đảm bảo chủ phòng luôn cầm X, khách cầm O
      if (room.hostUid === myUid) {
        state.myOnlineSide = 'X';
        if (players[myUid] && players[myUid].side !== 'X') {
          Online.updatePlayer(code, { side: 'X' }).catch(function () {});
        }
      } else {
        state.myOnlineSide = 'O';
        if (players[myUid] && players[myUid].side !== 'O') {
          Online.updatePlayer(code, { side: 'O' }).catch(function () {});
        }
      }

      // Chủ phòng tự động mở ván khi đủ 2 người
      if (room.hostUid === myUid && room.status === 'waiting' && uids.length >= 2) {
        Online.updateRoomMeta(code, { status: 'playing' });
        Online.setRoomState(code, {
          moves: [],
          turn: 'X',
          winner: null,
          reason: null,
          turnDeadline: Online.serverNow() + TURN_DURATION_MS,
          seq: 1
        });
      }

      state.onlineReady = uids.length >= 2 && room.status === 'playing';
      var rs = room.state || {};
      var seq = Number(rs.seq) || 0;
      if (seq !== state.onlineSeq) {
        var wasReset = !Array.isArray(rs.moves) || rs.moves.length < state.history.length;
        state.onlineSeq = seq;
        var moves = Array.isArray(rs.moves) ? rs.moves : [];

        if (wasReset) {
          stopConfetti();
          clearWinBeam();
          elResultOverlay.hidden = true;
          elStatusBanner.hidden = true;
          state.gameOver = false;
          state.winner = null;
          state.board = createEmptyBoard();
          state.history = [];
          for (var rr = 0; rr < SIZE; rr++) {
            for (var cc = 0; cc < SIZE; cc++) renderCell(rr, cc, null, false);
          }
          if (window.Caro3D && window.Caro3D.isReady()) window.Caro3D.clearBoard();
        }

        // Áp dụng các nước đi mới
        for (var i = state.history.length; i < moves.length; i++) {
          var mv = moves[i];
          if (!mv || !inBounds(mv.r, mv.c)) continue;
          state.board[mv.r][mv.c] = mv.player;
          state.history.push({ r: mv.r, c: mv.c, player: mv.player });
          renderCell(mv.r, mv.c, mv.player, i === moves.length - 1);
          if (window.Caro3D && window.Caro3D.isReady()) {
            window.Caro3D.placePiece(mv.r, mv.c, mv.player, i === moves.length - 1);
          }
          if (i === moves.length - 1 && AudioFX) AudioFX.playMove();
        }
        updateLastMoveMarker();

        state.turn = rs.turn || 'X';

        if (rs.winner && !state.gameOver) {
          var winLine = null;
          if ((rs.winner === 'X' || rs.winner === 'O') && state.history.length > 0) {
            var lastMv = state.history[state.history.length - 1];
            winLine = findWinningLine(state.board, lastMv.r, lastMv.c, rs.winner);
          }
          finishGame(rs.winner, winLine, rs.reason || 'five');
        } else if (!rs.winner && state.onlineReady) {
          var leftMs = Math.max(1000, Math.min(TURN_DURATION_MS, (Number(rs.turnDeadline) || (Online.serverNow() + TURN_DURATION_MS)) - Online.serverNow()));
          startTurnTimer(leftMs);
        }
      }

      renderRoomStrip();
      updateHUD();
    });

    renderRoomStrip();
    updateHUD();
  }

  function submitOnlineMove(r, c) {
    if (!state.onlineReady || state.gameOver || state.turn !== state.myOnlineSide || !Online) return;
    if (state.board[r][c]) return;

    var nextMoves = state.history.concat([{ r: r, c: c, player: state.myOnlineSide }]);
    state.board[r][c] = state.myOnlineSide;
    var winLine = findWinningLine(state.board, r, c, state.myOnlineSide);
    state.board[r][c] = null;

    var winner = winLine ? state.myOnlineSide : (nextMoves.length >= SIZE * SIZE ? 'draw' : null);
    var reason = winLine ? 'five' : (winner === 'draw' ? 'full' : null);

    Online.updateRoomState(state.roomCode, {
      moves: nextMoves,
      turn: state.myOnlineSide === 'X' ? 'O' : 'X',
      winner: winner,
      reason: reason,
      turnDeadline: Online.serverNow() + TURN_DURATION_MS,
      seq: state.onlineSeq + 1
    });
  }

  function openOnlineLobby() {
    if (!Online) return;
    Online.openRoomLobbyModal({
      gameId: 'caro',
      gameTitle: 'Cờ Caro 15×15 (1v1)',
      maxPlayers: 2,
      getCreateOptions: function () {
        return {
          meta: { label: '1v1 Caro' },
          playerData: { side: 'X' },
          initialState: { moves: [], turn: 'X', winner: null, reason: null, turnDeadline: 0, seq: 0 }
        };
      },
      onEnterRoom: function (code, isHost) {
        enterOnlineRoom(code, isHost);
      },
      onCancel: function () {
        if (state.mode !== 'online') updateHUD();
      }
    });
  }

  // ---------- Event Listeners ----------
  function bindEvents() {
    // Click trên ô bàn cờ (event delegation)
    elGrid.addEventListener('click', function (event) {
      if (state.gameOver || state.aiThinking) return;
      if (state.mode === 'ai' && state.turn === getAiSide()) return;

      var cell = event.target.closest('.caro-cell');
      if (!cell) return;
      var r = parseInt(cell.getAttribute('data-row'), 10);
      var c = parseInt(cell.getAttribute('data-col'), 10);
      if (!inBounds(r, c) || state.board[r][c]) return;

      if (state.mode === 'online') {
        submitOnlineMove(r, c);
        return;
      }

      placeStone(r, c, state.turn);
    });

    if (elBtnView3d) {
      elBtnView3d.addEventListener('click', function () {
        if (AudioFX) AudioFX.playClick();
        if (!window.Caro3D || !window.Caro3D.isReady()) tryMountCaro3D();
        setViewMode(true);
      });
    }
    if (elBtnView2d) {
      elBtnView2d.addEventListener('click', function () {
        if (AudioFX) AudioFX.playClick();
        setViewMode(false);
      });
    }
    if (elBtnCamPreset) {
      elBtnCamPreset.addEventListener('click', function () {
        if (AudioFX) AudioFX.playClick();
        if (window.Caro3D && window.Caro3D.isReady()) {
          var res = window.Caro3D.cycleCamera();
          if (elCamPresetLabel && res && res.label) elCamPresetLabel.textContent = res.label;
        }
      });
    }
    window.addEventListener('caro3d:ready', tryMountCaro3D);

    // Chế độ chơi
    document.querySelectorAll('[data-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextMode = btn.getAttribute('data-mode');
        if (nextMode === 'online') {
          if (AudioFX) AudioFX.playClick();
          openOnlineLobby();
          return;
        }
        if (nextMode === state.mode) return;
        disconnectOnline(true);
        state.mode = nextMode;
        state.sessionScore = { X: 0, draw: 0, O: 0 };
        resetGame(true);
      });
    });

    if (elCopyInvite) {
      elCopyInvite.addEventListener('click', function () {
        if (!Online || !state.roomCode) return;
        var link = Online.buildInviteUrl(state.roomCode);
        Online.copyText(link).then(function () {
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
        state.sessionScore = { X: 0, draw: 0, O: 0 };
        resetGame(false);
      });
    }

    // Mức độ khó AI
    document.querySelectorAll('[data-diff]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextDiff = btn.getAttribute('data-diff');
        if (nextDiff === state.difficulty) return;
        state.difficulty = nextDiff;
        if (state.mode === 'ai') resetGame(true);
        else updateHUD();
      });
    });

    // Chọn cầm quân X / O khi đấu AI
    document.querySelectorAll('[data-side]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextSide = btn.getAttribute('data-side');
        if (nextSide === state.humanSide) return;
        state.humanSide = nextSide;
        resetGame(true);
      });
    });

    // Nút hành động
    elBtnUndo.addEventListener('click', undoMove);
    elBtnRestart.addEventListener('click', function () { resetGame(true); });
    elResultReplay.addEventListener('click', function () { resetGame(true); });
    elStatusNewBtn.addEventListener('click', function () { resetGame(true); });

    elResultInspect.addEventListener('click', function () {
      if (AudioFX) AudioFX.playClick();
      elResultOverlay.hidden = true;
      elStatusBanner.hidden = false;
    });

    // Phím tắt Ctrl+Z / Cmd+Z để hoàn tác
    document.addEventListener('keydown', function (event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !event.shiftKey) {
        if (!elBtnUndo.disabled) {
          event.preventDefault();
          undoMove();
        }
      }
    });

    // Tạm dừng bộ đếm khi người chơi chuyển tab
    document.addEventListener('visibilitychange', function () {
      if (state.gameOver || state.aiThinking) return;
      if (document.hidden) {
        state.timerPausedForTab = true;
        state.remainingMs = Math.max(0, state.turnDeadline - Date.now());
      } else if (state.timerPausedForTab) {
        state.timerPausedForTab = false;
        state.turnDeadline = Date.now() + state.remainingMs;
      }
    });

    // Đồng bộ thống kê nếu tab khác thay đổi
    window.addEventListener('mindarena:statschange', syncStorageMeta);
    window.addEventListener('resize', function () {
      if (confettiParticles.length > 0) resizeConfettiCanvas();
    });

    // Mở khóa AudioContext trên lần tương tác đầu tiên
    document.addEventListener('pointerdown', function unlockOnce() {
      if (AudioFX) AudioFX.unlock();
      document.removeEventListener('pointerdown', unlockOnce);
    }, { passive: true });

    if (EM) {
      EM.mountEmoteBar(document.getElementById('caro-emote-bar'), function (item) {
        EM.setMood(elCaroMascot, 'happy', item.e, item.say, 1800, 'hype');
      });
    }
  }

  // ---------- Init ----------
  function init() {
    buildGridDOM();
    bindEvents();
    resetGame(false);
    tryMountCaro3D();

    if (Online) {
      var urlRoom = Online.getRoomFromUrl();
      if (urlRoom) {
        Online.joinRoom(urlRoom).then(function (res) {
          var isHost = res.room.hostUid === Online.getUid();
          enterOnlineRoom(res.code, isHost);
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
