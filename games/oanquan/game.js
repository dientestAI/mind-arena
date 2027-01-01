/**
 * MIND ARENA — Ô Ăn Quan Engine
 * Vòng 12 ô theo chiều kim đồng hồ:
 *   0: Quan trái | 1..5: Hàng trên (P2/AI, trái -> phải) | 6: Quan phải | 7..11: Hàng dưới (P1/Bạn, phải -> trái)
 * Hiển thị trên màn hình:
 *   Trên: [1][2][3][4][5]   |   Dưới: [11][10][9][8][7]
 */
(function () {
  'use strict';

  var GAME_ID = 'oanquan';
  var AudioFX = window.MindArenaAudio;
  var Storage = window.MindArenaStorage;

  var QUAN_VALUE = 10;
  var P2_PITS = [1, 2, 3, 4, 5];
  var P1_PITS = [7, 8, 9, 10, 11];

  var state = {
    pits: [],           // [{ dan: number, quan: boolean }]
    scores: { p1: { dan: 0, quan: 0, debt: 0 }, p2: { dan: 0, quan: 0, debt: 0 } },
    turn: 'p1',         // 'p1' | 'p2'
    mode: 'ai',         // 'ai' | 'pvp'
    diff: 'medium',     // 'easy' | 'medium' | 'hard'
    selectedPit: -1,
    busy: false,
    gameOver: false,
    undoStack: [],
    aiTimerId: null
  };

  // DOM refs
  var elBoard = document.getElementById('oaq-board');
  var elDirPicker = document.getElementById('oaq-dir-picker');
  var elGoLeft = document.getElementById('oaq-go-left');
  var elGoRight = document.getElementById('oaq-go-right');
  var elFxLayer = document.getElementById('oaq-fx-layer');
  var elLog = document.getElementById('oaq-log');
  var elTurnText = document.getElementById('oaq-turn-text');
  var elStatusSub = document.getElementById('oaq-status-sub');
  var elCardP1 = document.getElementById('oaq-card-p1');
  var elCardP2 = document.getElementById('oaq-card-p2');
  var elP1Name = document.getElementById('oaq-p1-name');
  var elP2Name = document.getElementById('oaq-p2-name');
  var elP1Meta = document.getElementById('oaq-p1-meta');
  var elP2Meta = document.getElementById('oaq-p2-meta');
  var elP1Score = document.getElementById('oaq-p1-score');
  var elP2Score = document.getElementById('oaq-p2-score');
  var elUndo = document.getElementById('oaq-undo');
  var elReset = document.getElementById('oaq-reset');
  var elModeAi = document.getElementById('oaq-mode-ai');
  var elModePvp = document.getElementById('oaq-mode-pvp');
  var elDiffWrap = document.getElementById('oaq-diff-wrap');
  var elOverlay = document.getElementById('oaq-overlay');
  var elModalBadge = document.getElementById('oaq-modal-badge');
  var elModalTitle = document.getElementById('oaq-modal-title');
  var elModalSub = document.getElementById('oaq-modal-sub');
  var elMP1Label = document.getElementById('oaq-m-p1-label');
  var elMP2Label = document.getElementById('oaq-m-p2-label');
  var elMP1Score = document.getElementById('oaq-m-p1-score');
  var elMP2Score = document.getElementById('oaq-m-p2-score');
  var elMWins = document.getElementById('oaq-m-wins');
  var elConfetti = document.getElementById('confetti-canvas');

  // Precomputed deterministic pebble scatter slots inside each pit
  var PEBBLE_SLOTS = [
    [50, 50], [32, 34], [68, 36], [34, 68], [67, 66],
    [50, 26], [24, 52], [76, 50], [50, 74], [40, 46],
    [61, 52], [44, 60], [58, 40], [28, 22], [72, 24], [30, 78]
  ];

  function isQuanPit(i) { return i === 0 || i === 6; }
  function step(idx, dir) { return (idx + dir + 12) % 12; }
  function sidePits(player) { return player === 'p1' ? P1_PITS : P2_PITS; }
  function other(player) { return player === 'p1' ? 'p2' : 'p1'; }
  function totalScore(sc) { return sc.dan + sc.quan * QUAN_VALUE - sc.debt; }

  function cloneStateData() {
    return {
      pits: state.pits.map(function (p) { return { dan: p.dan, quan: p.quan }; }),
      scores: {
        p1: { dan: state.scores.p1.dan, quan: state.scores.p1.quan, debt: state.scores.p1.debt },
        p2: { dan: state.scores.p2.dan, quan: state.scores.p2.quan, debt: state.scores.p2.debt }
      },
      turn: state.turn
    };
  }

  function simulateMove(pitsArr, player, startIdx, dir) {
    var pits = pitsArr.map(function (p) { return { dan: p.dan, quan: p.quan }; });
    var events = [];
    var capDan = 0;
    var capQuan = 0;

    var cur = startIdx;
    var hand = pits[cur].dan;
    pits[cur].dan = 0;
    events.push({ type: 'pick', pit: cur, count: hand });

    while (hand > 0) {
      while (hand > 0) {
        cur = step(cur, dir);
        pits[cur].dan += 1;
        hand -= 1;
        events.push({ type: 'drop', pit: cur });
      }
      var next = step(cur, dir);
      if (isQuanPit(next)) {
        break;
      }
      if (pits[next].dan > 0) {
        hand = pits[next].dan;
        pits[next].dan = 0;
        cur = next;
        events.push({ type: 'pick', pit: cur, count: hand });
      } else {
        // Ô kế trống -> kiểm tra ăn liên tiếp
        var checkEmpty = next;
        while (pits[checkEmpty].dan === 0 && !pits[checkEmpty].quan) {
          var target = step(checkEmpty, dir);
          if (pits[target].dan === 0 && !pits[target].quan) break;
          var gDan = pits[target].dan;
          var gQuan = pits[target].quan ? 1 : 0;
          pits[target].dan = 0;
          pits[target].quan = false;
          capDan += gDan;
          capQuan += gQuan;
          events.push({ type: 'capture', pit: target, dan: gDan, quan: gQuan });
          checkEmpty = step(target, dir);
        }
        break;
      }
    }

    return {
      pits: pits,
      events: events,
      capturedDan: capDan,
      capturedQuan: capQuan,
      gain: capDan + capQuan * QUAN_VALUE
    };
  }

  function applyRefillIfNeeded(pits, scores, player) {
    var owned = sidePits(player);
    var hasAny = owned.some(function (i) { return pits[i].dan > 0; });
    if (hasAny) return false;

    var needed = 5;
    var sc = scores[player];
    var paid = Math.min(sc.dan, needed);
    sc.dan -= paid;
    sc.debt += (needed - paid);
    owned.forEach(function (i) { pits[i].dan = 1; });
    return true;
  }

  function isGameEnded(pits) {
    return !pits[0].quan && pits[0].dan === 0 && !pits[6].quan && pits[6].dan === 0;
  }

  function finalizeRemaining(pits, scores) {
    P1_PITS.forEach(function (i) { scores.p1.dan += pits[i].dan; pits[i].dan = 0; });
    P2_PITS.forEach(function (i) { scores.p2.dan += pits[i].dan; pits[i].dan = 0; });
  }

  // ---------- AI Evaluation ----------
  function evaluateBoard(pits, scores) {
    var s2 = totalScore(scores.p2);
    var s1 = totalScore(scores.p1);
    var mob2 = P2_PITS.reduce(function (acc, i) { return acc + pits[i].dan; }, 0);
    var mob1 = P1_PITS.reduce(function (acc, i) { return acc + pits[i].dan; }, 0);
    return (s2 - s1) * 10 + (mob2 - mob1) * 0.25;
  }

  function getValidMoves(pits, player) {
    var list = [];
    sidePits(player).forEach(function (i) {
      if (pits[i].dan > 0) {
        list.push({ pit: i, dir: 1 });
        list.push({ pit: i, dir: -1 });
      }
    });
    return list;
  }

  function chooseAIMove() {
    var moves = getValidMoves(state.pits, 'p2');
    if (moves.length === 0) return null;
    if (state.diff === 'easy') {
      return moves[(Math.random() * moves.length) | 0];
    }

    var bestScore = -1e9;
    var bestMoves = [];

    for (var i = 0; i < moves.length; i++) {
      var mv = moves[i];
      var sim = simulateMove(state.pits, 'p2', mv.pit, mv.dir);
      var scCopy = {
        p1: { dan: state.scores.p1.dan, quan: state.scores.p1.quan, debt: state.scores.p1.debt },
        p2: { dan: state.scores.p2.dan + sim.capturedDan, quan: state.scores.p2.quan + sim.capturedQuan, debt: state.scores.p2.debt }
      };
      var val;
      if (state.diff === 'medium' || isGameEnded(sim.pits)) {
        if (isGameEnded(sim.pits)) finalizeRemaining(sim.pits, scCopy);
        val = evaluateBoard(sim.pits, scCopy) + Math.random() * 0.4;
      } else {
        // Hard: 2-ply lookahead against P1's best response
        var nextPits = sim.pits.map(function (p) { return { dan: p.dan, quan: p.quan }; });
        applyRefillIfNeeded(nextPits, scCopy, 'p1');
        var oppMoves = getValidMoves(nextPits, 'p1');
        var worst = 1e9;
        if (oppMoves.length === 0) {
          worst = evaluateBoard(nextPits, scCopy);
        } else {
          for (var j = 0; j < oppMoves.length; j++) {
            var om = oppMoves[j];
            var sim2 = simulateMove(nextPits, 'p1', om.pit, om.dir);
            var sc2 = {
              p1: { dan: scCopy.p1.dan + sim2.capturedDan, quan: scCopy.p1.quan + sim2.capturedQuan, debt: scCopy.p1.debt },
              p2: { dan: scCopy.p2.dan, quan: scCopy.p2.quan, debt: scCopy.p2.debt }
            };
            if (isGameEnded(sim2.pits)) finalizeRemaining(sim2.pits, sc2);
            var ev = evaluateBoard(sim2.pits, sc2);
            if (ev < worst) worst = ev;
          }
        }
        val = worst + Math.random() * 0.15;
      }

      if (val > bestScore + 0.01) {
        bestScore = val;
        bestMoves = [mv];
      } else if (Math.abs(val - bestScore) <= 0.01) {
        bestMoves.push(mv);
      }
    }

    return bestMoves[(Math.random() * bestMoves.length) | 0];
  }

  // ---------- Rendering ----------
  function renderPitStones(idx) {
    var box = document.getElementById('pit-stones-' + idx);
    var badge = document.getElementById('pit-badge-' + idx);
    if (!box || !badge) return;

    var p = state.pits[idx];
    box.innerHTML = '';
    var frag = document.createDocumentFragment();

    if (p.quan) {
      var q = document.createElement('span');
      q.className = 'oaq-stone oaq-stone--quan';
      q.style.left = '50%';
      q.style.top = p.dan > 0 ? '40%' : '50%';
      frag.appendChild(q);
    }

    var drawDan = Math.min(p.dan, 14);
    for (var i = 0; i < drawDan; i++) {
      var s = document.createElement('span');
      var slot = PEBBLE_SLOTS[i % PEBBLE_SLOTS.length];
      s.className = 'oaq-stone oaq-stone--c' + ((idx + i) % 4);
      s.style.left = slot[0] + '%';
      s.style.top = (p.quan ? Math.min(84, slot[1] + 18) : slot[1]) + '%';
      frag.appendChild(s);
    }
    box.appendChild(frag);

    if (isQuanPit(idx)) {
      badge.textContent = p.quan ? (p.dan > 0 ? '1Q+' + p.dan : '1Q') : String(p.dan);
    } else {
      badge.textContent = String(p.dan);
    }
  }

  function renderAll() {
    for (var i = 0; i < 12; i++) {
      renderPitStones(i);
    }

    var p1Tot = totalScore(state.scores.p1);
    var p2Tot = totalScore(state.scores.p2);
    elP1Score.textContent = String(p1Tot);
    elP2Score.textContent = String(p2Tot);
    elP1Meta.textContent = 'Quan: ' + state.scores.p1.quan + ' · Dân: ' + state.scores.p1.dan + (state.scores.p1.debt > 0 ? ' · Nợ: ' + state.scores.p1.debt : '');
    elP2Meta.textContent = 'Quan: ' + state.scores.p2.quan + ' · Dân: ' + state.scores.p2.dan + (state.scores.p2.debt > 0 ? ' · Nợ: ' + state.scores.p2.debt : '');

    elP1Name.textContent = state.mode === 'ai' ? 'Bạn (Dưới)' : 'Người 1 (Dưới)';
    var diffLabel = state.diff === 'easy' ? 'Dễ' : (state.diff === 'hard' ? 'Khó' : 'Vừa');
    elP2Name.textContent = state.mode === 'ai' ? 'AI (' + diffLabel + ')' : 'Người 2 (Trên)';

    elCardP1.classList.toggle('is-active', !state.gameOver && state.turn === 'p1');
    elCardP2.classList.toggle('is-active', !state.gameOver && state.turn === 'p2');

    if (state.gameOver) {
      elTurnText.textContent = 'Đã kết thúc';
      elStatusSub.textContent = p1Tot === p2Tot ? 'Hòa nhau!' : (p1Tot > p2Tot ? (state.mode === 'ai' ? 'Bạn thắng!' : 'Người 1 thắng!') : (state.mode === 'ai' ? 'AI thắng!' : 'Người 2 thắng!'));
    } else if (state.turn === 'p1') {
      elTurnText.textContent = state.mode === 'ai' ? 'Lượt của bạn' : 'Lượt Người 1';
      elStatusSub.textContent = state.selectedPit !== -1 ? 'Chọn hướng rải ← / →' : 'Chọn 1 ô hàng dưới';
    } else {
      elTurnText.textContent = state.mode === 'ai' ? 'AI đang tính...' : 'Lượt Người 2';
      elStatusSub.textContent = state.mode === 'ai' ? 'Vui lòng chờ chút' : 'Chọn 1 ô hàng trên';
    }

    var selectable = (!state.busy && !state.gameOver && (state.mode === 'pvp' || state.turn === 'p1')) ? sidePits(state.turn) : [];
    document.querySelectorAll('.oaq-pit').forEach(function (btn) {
      var idx = parseInt(btn.getAttribute('data-pit'), 10);
      var canPick = selectable.indexOf(idx) !== -1 && state.pits[idx].dan > 0;
      btn.classList.toggle('is-selectable', canPick);
      btn.classList.toggle('is-selected', idx === state.selectedPit);
    });

    elUndo.disabled = state.busy || state.undoStack.length === 0;
  }

  function showDirPicker(pitIdx) {
    var pitEl = elBoard.querySelector('[data-pit="' + pitIdx + '"]');
    if (!pitEl) return;
    var bRect = elBoard.getBoundingClientRect();
    var pRect = pitEl.getBoundingClientRect();
    elDirPicker.style.left = (pRect.left - bRect.left + pRect.width / 2) + 'px';
    elDirPicker.style.top = (pRect.top - bRect.top + (pitIdx >= 7 ? 0 : pRect.height + 50)) + 'px';
    elDirPicker.hidden = false;
  }

  function hideDirPicker() {
    state.selectedPit = -1;
    elDirPicker.hidden = true;
  }

  function showFloatPop(pitIdx, text, color) {
    var pitEl = elBoard.querySelector('[data-pit="' + pitIdx + '"]');
    if (!pitEl) return;
    var bRect = elBoard.getBoundingClientRect();
    var pRect = pitEl.getBoundingClientRect();
    var pop = document.createElement('span');
    pop.className = 'oaq-float-pop';
    pop.textContent = text;
    pop.style.left = (pRect.left - bRect.left + pRect.width / 2) + 'px';
    pop.style.top = (pRect.top - bRect.top + pRect.height / 2) + 'px';
    if (color) pop.style.color = color;
    elFxLayer.appendChild(pop);
    setTimeout(function () { if (pop.parentNode) pop.parentNode.removeChild(pop); }, 980);
  }

  function highlightPit(idx, cls, ms) {
    var el = elBoard.querySelector('[data-pit="' + idx + '"]');
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(function () { el.classList.remove(cls); }, ms || 260);
  }

  // ---------- Animated Move Execution ----------
  function executeMove(pitIdx, dir) {
    if (state.busy || state.gameOver) return;
    if (isQuanPit(pitIdx) || state.pits[pitIdx].dan <= 0) return;

    var mover = state.turn;
    state.undoStack.push(cloneStateData());
    if (state.undoStack.length > 20) state.undoStack.shift();

    hideDirPicker();
    state.busy = true;
    renderAll();

    var plan = simulateMove(state.pits, mover, pitIdx, dir);
    var workPits = state.pits.map(function (p) { return { dan: p.dan, quan: p.quan }; });
    var events = plan.events;
    var eIdx = 0;
    var hand = 0;
    var stepDelay = events.length > 20 ? 110 : 175;

    function runStep() {
      if (eIdx >= events.length) {
        state.pits = workPits;
        if (plan.gain > 0) {
          elLog.textContent = (mover === 'p1' ? elP1Name.textContent : elP2Name.textContent) +
            ' ăn được ' + plan.gain + ' điểm' + (plan.capturedQuan > 0 ? ' (gồm ' + plan.capturedQuan + ' Quan!)' : '') + '!';
        } else {
          elLog.textContent = (mover === 'p1' ? elP1Name.textContent : elP2Name.textContent) + ' đã rải xong lượt.';
        }

        if (isGameEnded(state.pits)) {
          finalizeRemaining(state.pits, state.scores);
          state.gameOver = true;
          state.busy = false;
          renderAll();
          finishGame();
          return;
        }

        state.turn = other(mover);
        var refilled = applyRefillIfNeeded(state.pits, state.scores, state.turn);
        if (refilled) {
          elLog.textContent += ' Bên ' + (state.turn === 'p1' ? elP1Name.textContent : elP2Name.textContent) + ' hết dân nên rải lại 5 quân.';
        }

        state.busy = false;
        renderAll();

        if (state.mode === 'ai' && state.turn === 'p2' && !state.gameOver) {
          state.aiTimerId = setTimeout(function () {
            state.aiTimerId = null;
            var mv = chooseAIMove();
            if (mv) executeMove(mv.pit, mv.dir);
          }, 580);
        }
        return;
      }

      var ev = events[eIdx++];
      if (ev.type === 'pick') {
        hand = workPits[ev.pit].dan;
        workPits[ev.pit].dan = 0;
        state.pits = workPits;
        renderPitStones(ev.pit);
        highlightPit(ev.pit, 'is-active-step', stepDelay + 120);
        if (AudioFX) AudioFX.playClick();
      } else if (ev.type === 'drop') {
        workPits[ev.pit].dan += 1;
        hand -= 1;
        state.pits = workPits;
        renderPitStones(ev.pit);
        highlightPit(ev.pit, 'is-active-step', stepDelay + 90);
        if (AudioFX) AudioFX.playMove();
      } else if (ev.type === 'capture') {
        workPits[ev.pit].dan = 0;
        workPits[ev.pit].quan = false;
        state.scores[mover].dan += ev.dan;
        state.scores[mover].quan += ev.quan;
        state.pits = workPits;
        renderPitStones(ev.pit);
        highlightPit(ev.pit, 'is-captured', 520);
        var pts = ev.dan + ev.quan * QUAN_VALUE;
        showFloatPop(ev.pit, '+' + pts + (ev.quan ? ' 👑' : ''), ev.quan ? '#fde047' : '#6ee7b7');
        if (AudioFX && AudioFX.playMatch) AudioFX.playMatch(ev.quan ? 4 : 2);
        elP1Score.textContent = String(totalScore(state.scores.p1));
        elP2Score.textContent = String(totalScore(state.scores.p2));
      }

      setTimeout(runStep, ev.type === 'capture' ? 320 : stepDelay);
    }

    runStep();
  }

  // ---------- Confetti ----------
  var confetti = [], cRaf = null;
  function stopConfetti() {
    if (cRaf !== null) { cancelAnimationFrame(cRaf); cRaf = null; }
    confetti = [];
    if (elConfetti) { var c = elConfetti.getContext('2d'); if (c) c.clearRect(0, 0, window.innerWidth, window.innerHeight); }
  }
  function launchConfetti() {
    if (!elConfetti) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = window.innerWidth, h = window.innerHeight;
    elConfetti.width = w * dpr; elConfetti.height = h * dpr;
    var ctx = elConfetti.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var pal = ['#fb923c', '#fde047', '#34d399', '#38bdf8', '#fb7185', '#ffffff'];
    confetti = [];
    for (var i = 0; i < 120; i++) {
      confetti.push({
        x: w * (i % 2 ? 0.2 : 0.8), y: h * 0.65,
        vx: (i % 2 ? 1 : -1) * (2.5 + Math.random() * 6.5) + (Math.random() - 0.5) * 2.5,
        vy: -(9 + Math.random() * 7.5), sz: 5 + Math.random() * 6,
        a: Math.random() * 6.28, sp: (Math.random() - 0.5) * 0.25,
        col: pal[i % pal.length], life: 1
      });
    }
    function tick() {
      ctx.clearRect(0, 0, w, h);
      var alive = 0;
      for (var i = 0; i < confetti.length; i++) {
        var p = confetti[i];
        if (p.life <= 0) continue;
        alive++; p.vy += 0.22; p.x += p.vx; p.y += p.vy; p.a += p.sp; p.life -= 0.008;
        ctx.save(); ctx.globalAlpha = Math.max(0, p.life);
        ctx.translate(p.x, p.y); ctx.rotate(p.a);
        ctx.fillStyle = p.col; ctx.fillRect(-p.sz / 2, -p.sz / 3, p.sz, p.sz * 0.66);
        ctx.restore();
      }
      if (alive > 0) cRaf = requestAnimationFrame(tick); else stopConfetti();
    }
    cRaf = requestAnimationFrame(tick);
  }

  function finishGame() {
    var p1 = totalScore(state.scores.p1);
    var p2 = totalScore(state.scores.p2);
    var won = p1 > p2;
    var draw = p1 === p2;

    if (Storage) {
      Storage.recordGameResult(GAME_ID, { won: state.mode === 'ai' ? won : (won || p2 > p1), score: Math.max(p1, 0) });
    }
    if (won || (state.mode === 'pvp' && !draw)) {
      if (AudioFX) AudioFX.playWin();
      launchConfetti();
    } else if (!draw) {
      if (AudioFX) AudioFX.playLose();
    }

    elModalBadge.textContent = draw ? 'HÒA NHAU' : (won ? 'CHIẾN THẮNG' : 'KẾT THÚC');
    elModalTitle.textContent = draw
      ? 'Bất phân thắng bại!'
      : (state.mode === 'ai' ? (won ? 'Bạn đã thắng AI!' : 'AI đã thắng ván này!') : (won ? 'Người chơi 1 thắng!' : 'Người chơi 2 thắng!'));
    elModalSub.textContent = 'Cả hai ô Quan đã hết — dân còn lại được cộng về từng bên.';
    elMP1Label.textContent = elP1Name.textContent;
    elMP2Label.textContent = elP2Name.textContent;
    elMP1Score.textContent = String(p1);
    elMP2Score.textContent = String(p2);
    elMWins.textContent = Storage ? String(Storage.getWins(GAME_ID)) : '0';
    elOverlay.hidden = false;
  }

  function resetGame(playSound) {
    if (playSound && AudioFX) AudioFX.playClick();
    if (state.aiTimerId !== null) { clearTimeout(state.aiTimerId); state.aiTimerId = null; }
    stopConfetti();
    hideDirPicker();
    elOverlay.hidden = true;

    state.pits = [];
    for (var i = 0; i < 12; i++) {
      state.pits.push(isQuanPit(i) ? { dan: 0, quan: true } : { dan: 5, quan: false });
    }
    state.scores = { p1: { dan: 0, quan: 0, debt: 0 }, p2: { dan: 0, quan: 0, debt: 0 } };
    state.turn = 'p1';
    state.busy = false;
    state.gameOver = false;
    state.undoStack = [];
    elLog.textContent = 'Sẵn sàng! Chạm 1 ô có quân ở hàng của bạn rồi chọn rải sang Trái ← hoặc Phải →.';
    renderAll();
  }

  function undo() {
    if (state.busy || state.undoStack.length === 0) return;
    if (state.aiTimerId !== null) { clearTimeout(state.aiTimerId); state.aiTimerId = null; }
    var snap = state.undoStack.pop();
    if (state.mode === 'ai' && snap.turn === 'p2' && state.undoStack.length > 0) {
      snap = state.undoStack.pop();
    }
    state.pits = snap.pits;
    state.scores = snap.scores;
    state.turn = snap.turn;
    state.gameOver = false;
    elOverlay.hidden = true;
    hideDirPicker();
    if (AudioFX) AudioFX.playClick();
    elLog.textContent = 'Đã hoàn tác nước đi.';
    renderAll();
  }

  // ---------- Events ----------
  function bindEvents() {
    elBoard.addEventListener('click', function (e) {
      var pit = e.target.closest('.oaq-pit');
      if (!pit || state.busy || state.gameOver) return;
      var idx = parseInt(pit.getAttribute('data-pit'), 10);
      if (state.mode === 'ai' && state.turn !== 'p1') return;
      if (sidePits(state.turn).indexOf(idx) === -1 || state.pits[idx].dan <= 0) return;

      if (AudioFX) AudioFX.playClick();
      if (state.selectedPit === idx) {
        hideDirPicker();
        renderAll();
      } else {
        state.selectedPit = idx;
        renderAll();
        showDirPicker(idx);
      }
    });

    elGoLeft.addEventListener('click', function () {
      if (state.selectedPit === -1) return;
      // On bottom row (7..11), moving visually LEFT goes 11->0 (+1). On top row (1..5), LEFT goes 2->1 (-1).
      var dir = state.selectedPit >= 7 ? 1 : -1;
      executeMove(state.selectedPit, dir);
    });

    elGoRight.addEventListener('click', function () {
      if (state.selectedPit === -1) return;
      // On bottom row (7..11), moving visually RIGHT goes 11->10 (-1). On top row (1..5), RIGHT goes 1->2 (+1).
      var dir = state.selectedPit >= 7 ? -1 : 1;
      executeMove(state.selectedPit, dir);
    });

    document.addEventListener('click', function (e) {
      if (!elDirPicker.hidden && !e.target.closest('#oaq-dir-picker') && !e.target.closest('.oaq-pit')) {
        hideDirPicker();
        renderAll();
      }
    });

    elModeAi.addEventListener('click', function () {
      if (state.mode === 'ai') return;
      state.mode = 'ai';
      elModeAi.classList.add('is-active'); elModeAi.setAttribute('aria-pressed', 'true');
      elModePvp.classList.remove('is-active'); elModePvp.setAttribute('aria-pressed', 'false');
      elDiffWrap.style.display = 'inline-flex';
      resetGame(true);
    });

    elModePvp.addEventListener('click', function () {
      if (state.mode === 'pvp') return;
      state.mode = 'pvp';
      elModePvp.classList.add('is-active'); elModePvp.setAttribute('aria-pressed', 'true');
      elModeAi.classList.remove('is-active'); elModeAi.setAttribute('aria-pressed', 'false');
      elDiffWrap.style.display = 'none';
      resetGame(true);
    });

    document.querySelectorAll('[data-diff]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var d = btn.getAttribute('data-diff');
        state.diff = d;
        document.querySelectorAll('[data-diff]').forEach(function (b) {
          b.classList.toggle('is-active', b.getAttribute('data-diff') === d);
        });
        resetGame(true);
      });
    });

    elUndo.addEventListener('click', undo);
    elReset.addEventListener('click', function () { resetGame(true); });
    document.getElementById('oaq-modal-close').addEventListener('click', function () { elOverlay.hidden = true; });
    document.getElementById('oaq-modal-replay').addEventListener('click', function () { resetGame(true); });
    window.addEventListener('resize', function () {
      if (state.selectedPit !== -1 && !elDirPicker.hidden) showDirPicker(state.selectedPit);
    });
  }

  bindEvents();
  resetGame(false);
})();
