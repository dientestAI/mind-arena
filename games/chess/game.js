/**
 * MIND ARENA — Cờ Vua Neon 8x8 Engine
 * Đầy đủ luật chuẩn: Nhập thành, Bắt tốt qua đường, Phong cấp, Chiếu / Chiếu hết / Hòa cờ.
 * AI 3 mức: Easy (random), Medium (Alpha-Beta depth 2), Hard (Alpha-Beta depth 3 + PST).
 */
(function () {
  'use strict';

  var GAME_ID = 'chess';
  var AudioFX = window.MindArenaAudio;
  var Storage = window.MindArenaStorage;
  var FX = window.MindArenaEmotions;

  // Crisp handcrafted vector SVG chess piece silhouettes (consistent across Windows/Mac/iOS/Android!)
  var PIECE_PATHS = {
    k: '<path d="M22.5 5v6M19.5 8h6" stroke-width="2.6" stroke-linecap="round"/><path d="M22.5 14c-3.5 0-5 2.5-5 5 0 1.4.6 2.7 1.6 3.6-3.2 1.2-7.1 3.7-7.1 8.4 0 2.5 1.5 4.2 3.5 5.2v2.3h14v-2.3c2-1 3.5-2.7 3.5-5.2 0-4.7-3.9-7.2-7.1-8.4 1-.9 1.6-2.2 1.6-3.6 0-2.5-1.5-5-5-5z"/><path d="M13 38.5h19v3H13z"/>',
    q: '<circle cx="8" cy="13" r="2.6"/><circle cx="15" cy="9" r="2.6"/><circle cx="22.5" cy="7.5" r="2.6"/><circle cx="30" cy="9" r="2.6"/><circle cx="37" cy="13" r="2.6"/><path d="M9 15.5l4 16h19l4-16-6.5 6-2-9-5 8-5-8-2 9-6.5-6z"/><path d="M12.5 34h20v3.5h-20zM11 38.5h23v3H11z"/>',
    r: '<path d="M11 10h5v4h3.5v-4h6v4H29v-4h5v8l-3 3.5v11.5l3 3.5H11l3-3.5V21.5L11 18V10z"/><path d="M10.5 38h24v3.5h-24z"/>',
    b: '<circle cx="22.5" cy="8.5" r="2.8"/><path d="M22.5 12c-5 4-7.5 8.8-7.5 14 0 3.6 2 6.6 4.8 8.2L15 38h15l-4.8-3.8c2.8-1.6 4.8-4.6 4.8-8.2 0-5.2-2.5-10-7.5-14z"/><path d="M19 23.5h7M22.5 20v7" stroke-width="2" stroke-linecap="round"/><path d="M12 38.5h21v3H12z"/>',
    n: '<path d="M14 38.5l2-9c-2.5-2.5-3.5-6-3-10 .5-4.5 3.5-8.5 8-10.5l1.5-3.5 3.5 2.5c3.5.5 6.5 2.8 8 6.5 1 2.5 1.5 6 1.5 10l-4 1.5-3.5-2.5-2.5 3.5 4.5 11.5H14z"/><circle cx="23.5" cy="14" r="1.4" class="ch-eye"/><path d="M12 38.5h21v3H12z"/>',
    p: '<circle cx="22.5" cy="13.5" r="5.2"/><path d="M16 22c2-1.8 11-1.8 13 0-1.5 3-1 7.5 3.5 12.5v3h-20v-3c4.5-5 5-9.5 3.5-12.5z"/><path d="M11 38h23v3.5H11z"/>'
  };

  function pieceSVG(code) {
    var col = code[0], type = code[1];
    var fill = col === 'w' ? '#e0f2fe' : '#23163b';
    var stroke = col === 'w' ? '#0284c7' : '#f472b6';
    var eyeFill = col === 'w' ? '#0c4a6e' : '#fde047';
    var inner = PIECE_PATHS[type].replace('class="ch-eye"', 'fill="' + eyeFill + '" stroke="none"');
    return '<svg class="ch-piece-svg ch-piece-svg--' + col + '" viewBox="0 0 45 45" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
  }

  var GLYPHS = {
    wp: '♙', wn: '♘', wb: '♗', wr: '♖', wq: '♕', wk: '♔',
    bp: '♟', bn: '♞', bb: '♝', br: '♜', bq: '♛', bk: '♚'
  };
  var FILES = 'abcdefgh';
  var VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

  // Simplified piece-square bonus tables (White perspective, row 0 = rank 8)
  var PST_P = [
    [0,0,0,0,0,0,0,0],[50,50,50,50,50,50,50,50],[10,10,20,30,30,20,10,10],
    [5,5,10,25,25,10,5,5],[0,0,0,20,20,0,0,0],[5,-5,-10,0,0,-10,-5,5],
    [5,10,10,-20,-20,10,10,5],[0,0,0,0,0,0,0,0]
  ];
  var PST_N = [
    [-50,-40,-30,-30,-30,-30,-40,-50],[-40,-20,0,0,0,0,-20,-40],[-30,0,10,15,15,10,0,-30],
    [-30,5,15,20,20,15,5,-30],[-30,0,15,20,20,15,0,-30],[-30,5,10,15,15,10,5,-30],
    [-40,-20,0,5,5,0,-20,-40],[-50,-40,-30,-30,-30,-30,-40,-50]
  ];
  var PST_CENTER = [
    [-20,-10,-10,-5,-5,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,5,10,10,5,0,-10],
    [-5,5,10,15,15,10,5,-5],[-5,5,10,15,15,10,5,-5],[-10,0,5,10,10,5,0,-10],
    [-10,0,0,0,0,0,0,-10],[-20,-10,-10,-5,-5,-10,-10,-20]
  ];

  var state = {
    board: [],
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null, // {r, c}
    selected: null,
    legalForSel: [],
    lastMove: null,
    history: [],
    snapshots: [],
    captured: { w: [], b: [] }, // pieces captured BY w / BY b
    mode: 'ai',
    diff: 'medium',
    flipped: false,
    pendingPromo: null,
    gameOver: false,
    aiTimer: null
  };

  var elBoard = document.getElementById('ch-board');
  var elStatus = document.getElementById('ch-status');
  var elHistory = document.getElementById('ch-history');
  var elPromo = document.getElementById('ch-promo');
  var elUndo = document.getElementById('ch-undo');
  var elOverlay = document.getElementById('ch-overlay');
  var elConfetti = document.getElementById('confetti-canvas');

  function opp(c) { return c === 'w' ? 'b' : 'w'; }
  function inBounds(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }
  function cloneBoard(b) { return b.map(function (row) { return row.slice(); }); }

  function initialBoard() {
    return [
      ['br','bn','bb','bq','bk','bb','bn','br'],
      ['bp','bp','bp','bp','bp','bp','bp','bp'],
      [null,null,null,null,null,null,null,null],
      [null,null,null,null,null,null,null,null],
      [null,null,null,null,null,null,null,null],
      [null,null,null,null,null,null,null,null],
      ['wp','wp','wp','wp','wp','wp','wp','wp'],
      ['wr','wn','wb','wq','wk','wb','wn','wr']
    ];
  }

  function findKing(board, color) {
    var target = color + 'k';
    for (var r = 0; r < 8; r++) {
      for (var c = 0; c < 8; c++) {
        if (board[r][c] === target) return { r: r, c: c };
      }
    }
    return null;
  }

  function isSquareAttacked(board, tr, tc, byColor) {
    var pr = byColor === 'w' ? tr + 1 : tr - 1;
    if (inBounds(pr, tc - 1) && board[pr][tc - 1] === byColor + 'p') return true;
    if (inBounds(pr, tc + 1) && board[pr][tc + 1] === byColor + 'p') return true;

    var kn = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    for (var i = 0; i < 8; i++) {
      var nr = tr + kn[i][0], nc = tc + kn[i][1];
      if (inBounds(nr, nc) && board[nr][nc] === byColor + 'n') return true;
    }

    for (var dr = -1; dr <= 1; dr++) {
      for (var dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        var kr = tr + dr, kc = tc + dc;
        if (inBounds(kr, kc) && board[kr][kc] === byColor + 'k') return true;
      }
    }

    var orth = [[-1,0],[1,0],[0,-1],[0,1]];
    for (var o = 0; o < 4; o++) {
      var r = tr + orth[o][0], c = tc + orth[o][1];
      while (inBounds(r, c)) {
        var p = board[r][c];
        if (p) { if (p === byColor + 'r' || p === byColor + 'q') return true; break; }
        r += orth[o][0]; c += orth[o][1];
      }
    }

    var diag = [[-1,-1],[-1,1],[1,-1],[1,1]];
    for (var d = 0; d < 4; d++) {
      var r2 = tr + diag[d][0], c2 = tc + diag[d][1];
      while (inBounds(r2, c2)) {
        var p2 = board[r2][c2];
        if (p2) { if (p2 === byColor + 'b' || p2 === byColor + 'q') return true; break; }
        r2 += diag[d][0]; c2 += diag[d][1];
      }
    }
    return false;
  }

  function inCheck(board, color) {
    var k = findKing(board, color);
    return k ? isSquareAttacked(board, k.r, k.c, opp(color)) : false;
  }

  function applyMoveRaw(board, castling, ep, mv) {
    var nb = cloneBoard(board);
    var nc = { wK: castling.wK, wQ: castling.wQ, bK: castling.bK, bQ: castling.bQ };
    var nextEp = null;
    var p = nb[mv.fr][mv.fc];
    var color = p[0], type = p[1];
    var captured = nb[mv.tr][mv.tc];

    nb[mv.fr][mv.fc] = null;
    if (mv.enPassant) {
      captured = nb[mv.fr][mv.tc];
      nb[mv.fr][mv.tc] = null;
    }
    nb[mv.tr][mv.tc] = mv.promo ? (color + mv.promo) : p;

    if (mv.castle === 'K') {
      nb[mv.tr][5] = nb[mv.tr][7];
      nb[mv.tr][7] = null;
    } else if (mv.castle === 'Q') {
      nb[mv.tr][3] = nb[mv.tr][0];
      nb[mv.tr][0] = null;
    }

    if (type === 'p' && Math.abs(mv.tr - mv.fr) === 2) {
      nextEp = { r: (mv.tr + mv.fr) / 2, c: mv.fc };
    }

    if (p === 'wk') { nc.wK = false; nc.wQ = false; }
    if (p === 'bk') { nc.bK = false; nc.bQ = false; }
    if (mv.fr === 7 && mv.fc === 0 || mv.tr === 7 && mv.tc === 0) nc.wQ = false;
    if (mv.fr === 7 && mv.fc === 7 || mv.tr === 7 && mv.tc === 7) nc.wK = false;
    if (mv.fr === 0 && mv.fc === 0 || mv.tr === 0 && mv.tc === 0) nc.bQ = false;
    if (mv.fr === 0 && mv.fc === 7 || mv.tr === 0 && mv.tc === 7) nc.bK = false;

    return { board: nb, castling: nc, ep: nextEp, captured: captured };
  }

  function generatePseudoMoves(board, castling, ep, color) {
    var moves = [];
    for (var r = 0; r < 8; r++) {
      for (var c = 0; c < 8; c++) {
        var p = board[r][c];
        if (!p || p[0] !== color) continue;
        var type = p[1];

        if (type === 'p') {
          var dir = color === 'w' ? -1 : 1;
          var startR = color === 'w' ? 6 : 1;
          var promoR = color === 'w' ? 0 : 7;
          if (inBounds(r + dir, c) && !board[r + dir][c]) {
            if (r + dir === promoR) {
              ['q','r','b','n'].forEach(function (pr) { moves.push({ fr: r, fc: c, tr: r + dir, tc: c, promo: pr }); });
            } else {
              moves.push({ fr: r, fc: c, tr: r + dir, tc: c });
              if (r === startR && !board[r + 2 * dir][c]) {
                moves.push({ fr: r, fc: c, tr: r + 2 * dir, tc: c });
              }
            }
          }
          [-1, 1].forEach(function (dc) {
            var nr = r + dir, nc = c + dc;
            if (!inBounds(nr, nc)) return;
            if (board[nr][nc] && board[nr][nc][0] !== color) {
              if (nr === promoR) {
                ['q','r','b','n'].forEach(function (pr) { moves.push({ fr: r, fc: c, tr: nr, tc: nc, promo: pr }); });
              } else {
                moves.push({ fr: r, fc: c, tr: nr, tc: nc });
              }
            } else if (ep && ep.r === nr && ep.c === nc) {
              moves.push({ fr: r, fc: c, tr: nr, tc: nc, enPassant: true });
            }
          });
        } else if (type === 'n') {
          [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]].forEach(function (d) {
            var nr = r + d[0], nc = c + d[1];
            if (inBounds(nr, nc) && (!board[nr][nc] || board[nr][nc][0] !== color)) moves.push({ fr: r, fc: c, tr: nr, tc: nc });
          });
        } else if (type === 'b' || type === 'r' || type === 'q') {
          var dirs = [];
          if (type !== 'r') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
          if (type !== 'b') dirs.push([-1,0],[1,0],[0,-1],[0,1]);
          dirs.forEach(function (d) {
            var nr = r + d[0], nc = c + d[1];
            while (inBounds(nr, nc)) {
              if (!board[nr][nc]) {
                moves.push({ fr: r, fc: c, tr: nr, tc: nc });
              } else {
                if (board[nr][nc][0] !== color) moves.push({ fr: r, fc: c, tr: nr, tc: nc });
                break;
              }
              nr += d[0]; nc += d[1];
            }
          });
        } else if (type === 'k') {
          for (var dr = -1; dr <= 1; dr++) {
            for (var dc = -1; dc <= 1; dc++) {
              if (!dr && !dc) continue;
              var nr = r + dr, nc = c + dc;
              if (inBounds(nr, nc) && (!board[nr][nc] || board[nr][nc][0] !== color)) moves.push({ fr: r, fc: c, tr: nr, tc: nc });
            }
          }
          // Castling
          var homeR = color === 'w' ? 7 : 0;
          if (r === homeR && c === 4 && !isSquareAttacked(board, homeR, 4, opp(color))) {
            var canK = color === 'w' ? castling.wK : castling.bK;
            var canQ = color === 'w' ? castling.wQ : castling.bQ;
            if (canK && !board[homeR][5] && !board[homeR][6] && board[homeR][7] === color + 'r' &&
                !isSquareAttacked(board, homeR, 5, opp(color)) && !isSquareAttacked(board, homeR, 6, opp(color))) {
              moves.push({ fr: homeR, fc: 4, tr: homeR, tc: 6, castle: 'K' });
            }
            if (canQ && !board[homeR][1] && !board[homeR][2] && !board[homeR][3] && board[homeR][0] === color + 'r' &&
                !isSquareAttacked(board, homeR, 3, opp(color)) && !isSquareAttacked(board, homeR, 2, opp(color))) {
              moves.push({ fr: homeR, fc: 4, tr: homeR, tc: 2, castle: 'Q' });
            }
          }
        }
      }
    }
    return moves;
  }

  function getLegalMoves(board, castling, ep, color) {
    return generatePseudoMoves(board, castling, ep, color).filter(function (mv) {
      var res = applyMoveRaw(board, castling, ep, mv);
      return !inCheck(res.board, color);
    });
  }

  function evaluate(board) {
    var score = 0;
    for (var r = 0; r < 8; r++) {
      for (var c = 0; c < 8; c++) {
        var p = board[r][c];
        if (!p) continue;
        var w = p[0] === 'w';
        var t = p[1];
        var tr = w ? r : 7 - r;
        var bonus = t === 'p' ? PST_P[tr][c] : (t === 'n' ? PST_N[tr][c] : (t === 'k' ? 0 : PST_CENTER[tr][c]));
        var val = VALUES[t] + bonus;
        score += w ? -val : val; // positive = good for Black AI
      }
    }
    return score;
  }

  function orderMoves(board, moves) {
    return moves.sort(function (a, b) {
      var ca = board[a.tr][a.tc] ? VALUES[board[a.tr][a.tc][1]] : 0;
      var cb = board[b.tr][b.tc] ? VALUES[board[b.tr][b.tc][1]] : 0;
      var pa = a.promo ? 800 : 0;
      var pb = b.promo ? 800 : 0;
      return (cb + pb) - (ca + pa);
    });
  }

  function alphaBeta(board, castling, ep, depth, alpha, beta, color) {
    var legal = getLegalMoves(board, castling, ep, color);
    if (legal.length === 0) {
      if (inCheck(board, color)) return color === 'b' ? (-50000 - depth) : (50000 + depth);
      return 0;
    }
    if (depth === 0) return evaluate(board);

    orderMoves(board, legal);
    if (color === 'b') {
      var maxV = -1e9;
      for (var i = 0; i < legal.length; i++) {
        var next = applyMoveRaw(board, castling, ep, legal[i]);
        var v = alphaBeta(next.board, next.castling, next.ep, depth - 1, alpha, beta, 'w');
        if (v > maxV) maxV = v;
        if (v > alpha) alpha = v;
        if (beta <= alpha) break;
      }
      return maxV;
    } else {
      var minV = 1e9;
      for (var j = 0; j < legal.length; j++) {
        var next2 = applyMoveRaw(board, castling, ep, legal[j]);
        var v2 = alphaBeta(next2.board, next2.castling, next2.ep, depth - 1, alpha, beta, 'b');
        if (v2 < minV) minV = v2;
        if (v2 < beta) beta = v2;
        if (beta <= alpha) break;
      }
      return minV;
    }
  }

  function pickAIMove() {
    var legal = getLegalMoves(state.board, state.castling, state.enPassant, 'b');
    if (legal.length === 0) return null;
    if (state.diff === 'easy') return legal[(Math.random() * legal.length) | 0];
    var depth = state.diff === 'hard' ? 3 : 2;
    orderMoves(state.board, legal);
    var best = -1e9;
    var bestList = [];
    for (var i = 0; i < legal.length; i++) {
      var mv = legal[i];
      var next = applyMoveRaw(state.board, state.castling, state.enPassant, mv);
      var val = alphaBeta(next.board, next.castling, next.ep, depth - 1, -1e9, 1e9, 'w') + Math.random() * 6;
      if (val > best) { best = val; bestList = [mv]; }
      else if (Math.abs(val - best) < 2) bestList.push(mv);
    }
    return bestList[(Math.random() * bestList.length) | 0];
  }

  function moveToNotation(piece, mv, captured, isCheckNow) {
    if (mv.castle === 'K') return 'O-O' + (isCheckNow ? '+' : '');
    if (mv.castle === 'Q') return 'O-O-O' + (isCheckNow ? '+' : '');
    var t = piece[1];
    var pref = t === 'p' ? (captured ? FILES[mv.fc] : '') : t.toUpperCase();
    var cap = captured ? 'x' : '';
    var dest = FILES[mv.tc] + (8 - mv.tr);
    var pr = mv.promo ? '=' + mv.promo.toUpperCase() : '';
    return pref + cap + dest + pr + (isCheckNow ? '+' : '');
  }

  function isInsufficientMaterial() {
    var pieces = [];
    for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) if (state.board[r][c]) pieces.push(state.board[r][c][1]);
    if (pieces.length === 2) return true;
    if (pieces.length === 3 && (pieces.indexOf('b') !== -1 || pieces.indexOf('n') !== -1)) return true;
    return false;
  }

  function commitMove(mv) {
    state.snapshots.push({
      board: cloneBoard(state.board),
      turn: state.turn,
      castling: { wK: state.castling.wK, wQ: state.castling.wQ, bK: state.castling.bK, bQ: state.castling.bQ },
      enPassant: state.enPassant ? { r: state.enPassant.r, c: state.enPassant.c } : null,
      lastMove: state.lastMove,
      history: state.history.slice(),
      captured: { w: state.captured.w.slice(), b: state.captured.b.slice() }
    });

    var movingPiece = state.board[mv.fr][mv.fc];
    var res = applyMoveRaw(state.board, state.castling, state.enPassant, mv);
    var mover = state.turn;
    state.board = res.board;
    state.castling = res.castling;
    state.enPassant = res.ep;
    if (res.captured) state.captured[mover].push(res.captured);
    state.lastMove = mv;
    state.selected = null;
    state.legalForSel = [];
    state.turn = opp(mover);

    var checkNow = inCheck(state.board, state.turn);
    state.history.push(moveToNotation(movingPiece, mv, res.captured, checkNow));

    var mW = document.getElementById('ch-mascot-w');
    var mB = document.getElementById('ch-mascot-b');
    var myM = mover === 'w' ? mW : mB;
    var opM = mover === 'w' ? mB : mW;

    if (res.captured && AudioFX && AudioFX.playMatch) AudioFX.playMatch(res.captured[1] === 'q' ? 4 : 1);
    else if (AudioFX) AudioFX.playMove();

    renderAll();

    if (FX) {
      var targetSq = elBoard.querySelector('[data-r="' + mv.tr + '"][data-c="' + mv.tc + '"]');
      var rect = targetSq ? targetSq.getBoundingClientRect() : null;
      if (res.captured) {
        if (rect) FX.burstSparks(rect.left + rect.width / 2, rect.top + rect.height / 2, mover === 'w' ? ['#38bdf8', '#fde047', '#fff'] : ['#f472b6', '#fde047', '#fff'], res.captured[1] === 'q' ? 28 : 14);
        if (res.captured[1] === 'q') {
          FX.slam('💥 ĂN HẬU!!', mover === 'w' ? 'ice' : 'danger');
          FX.setMood(myM, 'hype', '🤩', 'Ăn luôn Hậu!!', 2600, 'hype');
          FX.setMood(opM, 'shock', '😱', 'Mất Hậu rồi!! 😭', 2600, 'danger');
          FX.shake(elBoard);
        } else {
          FX.setMood(myM, 'happy', '😏', 'Lụm quân!', 1700);
          FX.setMood(opM, 'sad', '😣', 'Ái chà...', 1700);
        }
      }
      if (checkNow) {
        FX.slam('⚠️ CHIẾU TƯỚNG!', 'danger');
        FX.setMood(myM, 'hype', '🔥', 'Chiếu tướng!', 2000, 'hype');
        FX.setMood(opM, 'shock', '😰', 'Nguy to rồi!', 2000, 'danger');
        FX.shake(elBoard);
      }
    }

    var nextLegal = getLegalMoves(state.board, state.castling, state.enPassant, state.turn);
    if (nextLegal.length === 0) {
      finishGame(checkNow ? opp(state.turn) : 'draw', checkNow ? 'CHIẾU HẾT' : 'HÒA CỜ');
      return;
    }
    if (isInsufficientMaterial()) {
      finishGame('draw', 'THIẾU QUÂN HÒA');
      return;
    }

    if (state.mode === 'ai' && state.turn === 'b' && !state.gameOver) {
      state.aiTimer = setTimeout(function () {
        state.aiTimer = null;
        var am = pickAIMove();
        if (am) commitMove(am);
      }, 360);
    }
  }

  function launchConfetti() {
    if (!elConfetti) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = window.innerWidth, h = window.innerHeight;
    elConfetti.width = w * dpr; elConfetti.height = h * dpr;
    var ctx = elConfetti.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var pal = ['#38bdf8', '#fde047', '#f472b6', '#34d399', '#ffffff'];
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

  function finishGame(winner, badge) {
    state.gameOver = true;
    var wMat = materialScore('w');
    var score = Math.max(100, 1000 + wMat - state.history.length * 6);
    if (Storage && (state.mode === 'ai' ? winner === 'w' : winner !== 'draw')) {
      Storage.recordGameResult(GAME_ID, { won: true, score: score });
    } else if (Storage && winner !== 'draw') {
      Storage.recordGameResult(GAME_ID, { won: false });
    }
    if (winner === 'w' || (state.mode === 'pvp' && winner !== 'draw')) {
      if (AudioFX) AudioFX.playWin();
      launchConfetti();
    } else if (winner !== 'draw' && AudioFX) {
      AudioFX.playLose();
    }

    document.getElementById('ch-modal-badge').textContent = badge;
    document.getElementById('ch-modal-title').textContent = winner === 'draw' ? 'Bất phân thắng bại!' : (winner === 'w' ? 'Quân Trắng thắng!' : 'Quân Đen thắng!');
    document.getElementById('ch-modal-sub').textContent = 'Tổng cộng ' + state.history.length + ' nước đi.';
    elOverlay.hidden = false;
    renderAll();
  }

  function materialScore(color) {
    var sum = 0;
    for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) {
      var p = state.board[r][c];
      if (!p) continue;
      sum += p[0] === color ? VALUES[p[1]] : -VALUES[p[1]];
    }
    return sum;
  }

  function renderAll() {
    elBoard.innerHTML = '';
    var kingInCheck = inCheck(state.board, state.turn) ? findKing(state.board, state.turn) : null;
    var legalMap = {};
    state.legalForSel.forEach(function (mv) { legalMap[mv.tr + ',' + mv.tc] = mv; });

    for (var vr = 0; vr < 8; vr++) {
      for (var vc = 0; vc < 8; vc++) {
        var r = state.flipped ? 7 - vr : vr;
        var c = state.flipped ? 7 - vc : vc;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ch-sq ' + ((r + c) % 2 === 0 ? 'is-light' : 'is-dark');
        if (state.lastMove && ((state.lastMove.fr === r && state.lastMove.fc === c) || (state.lastMove.tr === r && state.lastMove.tc === c))) btn.classList.add('is-last');
        if (state.selected && state.selected.r === r && state.selected.c === c) btn.classList.add('is-selected');
        if (kingInCheck && kingInCheck.r === r && kingInCheck.c === c) btn.classList.add('is-check');
        var lm = legalMap[r + ',' + c];
        if (lm) {
          btn.classList.add('is-legal');
          if (state.board[r][c] || lm.enPassant) btn.classList.add('is-capture');
        }
        btn.setAttribute('data-r', String(r));
        btn.setAttribute('data-c', String(c));

        if (vc === 0) btn.innerHTML += '<span class="ch-coord ch-coord--rank">' + (8 - r) + '</span>';
        if (vr === 7) btn.innerHTML += '<span class="ch-coord ch-coord--file">' + FILES[c] + '</span>';
        var p = state.board[r][c];
        if (p) btn.innerHTML += pieceSVG(p);
        elBoard.appendChild(btn);
      }
    }

    var diffLabel = state.diff === 'easy' ? 'Dễ' : (state.diff === 'hard' ? 'Khó' : 'Vừa');
    document.getElementById('ch-name-b').textContent = state.mode === 'ai' ? 'AI Đen (' + diffLabel + ')' : 'Người 2 (Đen)';
    document.getElementById('ch-name-w').textContent = state.mode === 'ai' ? 'Bạn (Trắng)' : 'Người 1 (Trắng)';
    document.getElementById('ch-card-w').classList.toggle('is-active', !state.gameOver && state.turn === 'w');
    document.getElementById('ch-card-b').classList.toggle('is-active', !state.gameOver && state.turn === 'b');
    document.getElementById('ch-cap-w').textContent = state.captured.w.map(function (p) { return GLYPHS[p]; }).join('');
    document.getElementById('ch-cap-b').textContent = state.captured.b.map(function (p) { return GLYPHS[p]; }).join('');

    var adv = Math.round(materialScore('w') / 100);
    document.getElementById('ch-adv-w').textContent = adv > 0 ? '+' + adv : '';
    document.getElementById('ch-adv-b').textContent = adv < 0 ? '+' + (-adv) : '';

    elStatus.classList.toggle('is-check', Boolean(kingInCheck) && !state.gameOver);
    elStatus.textContent = state.gameOver
      ? 'Trận đấu đã kết thúc'
      : (kingInCheck ? ('⚠️ Chiếu tướng! Lượt ' + (state.turn === 'w' ? 'Trắng' : 'Đen')) : ('Lượt của quân ' + (state.turn === 'w' ? 'Trắng' : 'Đen')));

    elUndo.disabled = state.snapshots.length === 0 || Boolean(state.aiTimer);

    if (state.history.length === 0) {
      elHistory.innerHTML = '<span class="text-xs text-slate-500 col-span-2">Chưa có nước đi nào.</span>';
    } else {
      elHistory.innerHTML = '';
      for (var i = 0; i < state.history.length; i += 2) {
        var n = (i / 2) + 1;
        var s1 = document.createElement('span');
        s1.textContent = n + '. ' + state.history[i];
        var s2 = document.createElement('span');
        s2.textContent = state.history[i + 1] || '';
        elHistory.appendChild(s1);
        elHistory.appendChild(s2);
      }
      elHistory.scrollTop = elHistory.scrollHeight;
    }
  }

  function resetGame(playSound) {
    if (playSound && AudioFX) AudioFX.playClick();
    if (state.aiTimer) { clearTimeout(state.aiTimer); state.aiTimer = null; }
    state.board = initialBoard();
    state.turn = 'w';
    state.castling = { wK: true, wQ: true, bK: true, bQ: true };
    state.enPassant = null;
    state.selected = null;
    state.legalForSel = [];
    state.lastMove = null;
    state.history = [];
    state.snapshots = [];
    state.captured = { w: [], b: [] };
    state.pendingPromo = null;
    state.gameOver = false;
    elPromo.hidden = true;
    elOverlay.hidden = true;
    renderAll();
  }

  function undo() {
    if (state.snapshots.length === 0 || state.aiTimer) return;
    var snap = state.snapshots.pop();
    if (state.mode === 'ai' && snap.turn === 'b' && state.snapshots.length > 0) snap = state.snapshots.pop();
    state.board = snap.board;
    state.turn = snap.turn;
    state.castling = snap.castling;
    state.enPassant = snap.enPassant;
    state.lastMove = snap.lastMove;
    state.history = snap.history;
    state.captured = snap.captured;
    state.selected = null;
    state.legalForSel = [];
    state.gameOver = false;
    elOverlay.hidden = true;
    if (AudioFX) AudioFX.playClick();
    renderAll();
  }

  elBoard.addEventListener('click', function (e) {
    if (state.gameOver || state.aiTimer || state.pendingPromo) return;
    if (state.mode === 'ai' && state.turn !== 'w') return;
    var sq = e.target.closest('.ch-sq');
    if (!sq) return;
    var r = parseInt(sq.getAttribute('data-r'), 10);
    var c = parseInt(sq.getAttribute('data-c'), 10);

    var match = state.legalForSel.filter(function (mv) { return mv.tr === r && mv.tc === c; });
    if (match.length > 0) {
      if (match.length > 1 && match[0].promo) {
        state.pendingPromo = { fr: match[0].fr, fc: match[0].fc, tr: r, tc: c };
        elPromo.hidden = false;
      } else {
        commitMove(match[0]);
      }
      return;
    }

    var p = state.board[r][c];
    if (p && p[0] === state.turn) {
      if (AudioFX) AudioFX.playClick();
      state.selected = { r: r, c: c };
      state.legalForSel = getLegalMoves(state.board, state.castling, state.enPassant, state.turn)
        .filter(function (mv) { return mv.fr === r && mv.fc === c; });
    } else {
      state.selected = null;
      state.legalForSel = [];
    }
    renderAll();
  });

  document.querySelectorAll('.ch-promo-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!state.pendingPromo) return;
      var mv = { fr: state.pendingPromo.fr, fc: state.pendingPromo.fc, tr: state.pendingPromo.tr, tc: state.pendingPromo.tc, promo: btn.getAttribute('data-piece') };
      state.pendingPromo = null;
      elPromo.hidden = true;
      commitMove(mv);
    });
  });

  document.getElementById('ch-mode-ai').addEventListener('click', function () {
    state.mode = 'ai';
    document.getElementById('ch-mode-ai').classList.add('is-active');
    document.getElementById('ch-mode-pvp').classList.remove('is-active');
    document.getElementById('ch-diff-wrap').style.display = 'grid';
    resetGame(true);
  });
  document.getElementById('ch-mode-pvp').addEventListener('click', function () {
    state.mode = 'pvp';
    document.getElementById('ch-mode-pvp').classList.add('is-active');
    document.getElementById('ch-mode-ai').classList.remove('is-active');
    document.getElementById('ch-diff-wrap').style.display = 'none';
    resetGame(true);
  });
  document.querySelectorAll('[data-diff]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.diff = b.getAttribute('data-diff');
      document.querySelectorAll('[data-diff]').forEach(function (x) { x.classList.toggle('is-active', x === b); });
      resetGame(true);
    });
  });
  elUndo.addEventListener('click', undo);
  document.getElementById('ch-flip').addEventListener('click', function () { state.flipped = !state.flipped; if (AudioFX) AudioFX.playClick(); renderAll(); });
  document.getElementById('ch-new').addEventListener('click', function () { resetGame(true); });
  document.getElementById('ch-modal-close').addEventListener('click', function () { elOverlay.hidden = true; });
  document.getElementById('ch-modal-new').addEventListener('click', function () { resetGame(true); });

  if (FX) {
    FX.mountEmoteBar(document.getElementById('ch-emote-bar'), function (item) {
      FX.setMood(document.getElementById('ch-mascot-w'), 'happy', item.e, item.say, 1800, 'hype');
      if (state.mode === 'ai') {
        setTimeout(function () {
          FX.setMood(document.getElementById('ch-mascot-b'), 'happy', '😏', 'Để xem ai thắng nha!', 1800);
        }, 550);
      }
    });
  }

  resetGame(false);
})();
