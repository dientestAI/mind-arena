/**
 * MIND ARENA — Ô Ăn Quan v2.0 Engine
 * - Đồ họa sơn mài gỗ đỏ - ngọc bích, viên Quan hồng ngọc SVG cắt giác, sỏi pha lê bóng 3D
 * - Biểu cảm sống động (window.MindArenaFX): mascot phản ứng theo lượt, ăn dân, ăn Quan, vay quân
 * - Hạt rải vàng bay qua từng ô, spark burst, rung nhẹ khi ăn Quan & thanh Emote cà khịa trực tiếp
 */
(function () {
  'use strict';

  var GAME_ID = 'oanquan';
  var AudioFX = window.MindArenaAudio;
  var Storage = window.MindArenaStorage;
  var FX = window.MindArenaFX;

  var QUAN_VALUE = 10;
  var P2_PITS = [1, 2, 3, 4, 5];
  var P1_PITS = [7, 8, 9, 10, 11];

  var QUAN_SVG =
    '<svg class="oaq-quan-gem" viewBox="0 0 80 80" fill="none" aria-hidden="true">' +
      '<defs>' +
        '<radialGradient id="qGemGrad" cx="34%" cy="28%" r="72%">' +
          '<stop offset="0%" stop-color="#fff7ed"/>' +
          '<stop offset="30%" stop-color="#fb7185"/>' +
          '<stop offset="72%" stop-color="#be123c"/>' +
          '<stop offset="100%" stop-color="#4c0519"/>' +
        '</radialGradient>' +
        '<linearGradient id="qRim" x1="10" y1="10" x2="70" y2="70">' +
          '<stop offset="0%" stop-color="#fef08a"/>' +
          '<stop offset="100%" stop-color="#f59e0b"/>' +
        '</linearGradient>' +
      '</defs>' +
      '<polygon points="40,5 68,24 72,54 40,75 8,54 12,24" fill="url(#qGemGrad)" stroke="url(#qRim)" stroke-width="3.2"/>' +
      '<polygon points="40,14 58,28 60,49 40,63 20,49 22,28" fill="none" stroke="rgba(255,247,237,0.45)" stroke-width="1.6"/>' +
      '<path d="M40 5L40 75M12 24L40 36L68 24M8 54L40 36L72 54" stroke="rgba(255,255,255,0.22)" stroke-width="1.2"/>' +
      '<ellipse cx="31" cy="24" rx="8" ry="4.5" transform="rotate(-24 31 24)" fill="rgba(255,255,255,0.65)"/>' +
      '<text x="40" y="45" text-anchor="middle" fill="#fff7ed" font-family="Space Grotesk, sans-serif" font-size="16" font-weight="800">Q</text>' +
    '</svg>';

  var AI_TAUNTS = {
    pick: ['Tính kỹ rồi đấy!', 'Xem chiêu này!', 'Rải đều nào~'],
    cap: ['Hehe ăn nè 😋', 'Ngon lành cành đào!', 'Tới công chuyện!'],
    capQuan: ['AHAHA! ĂN QUAN!!', 'Đỉnh nóc kịch trần!'],
    sad: ['Ối dồi ôi!! 😭', 'Thôi xong rồi...', 'Chơi ác thế!'],
    react: ['Á à cà khịa hả? 😏', 'Coi chừng thua nha!', 'Haha zui quá!', 'Đợi đấy! 🔥']
  };

  var P1_QUOTES = {
    pick: ['Rải nào!', 'Nước này đẹp!', 'Lụm điểm thôi!'],
    cap: ['Ăn đậm rồi! 😍', 'Quá đã luôn!', 'Thêm điểm nè!'],
    capQuan: ['👑 ĂN QUAN!! ĐỈNH!!', 'Bất bại luôn!!'],
    sad: ['Đau tim quá 😭', 'Ớ mất điểm rồi!', 'Bình tĩnh gỡ lại!']
  };

  function pickOne(arr) { return arr[(Math.random() * arr.length) | 0]; }

  var state = {
    pits: [],
    scores: { p1: { dan: 0, quan: 0, debt: 0 }, p2: { dan: 0, quan: 0, debt: 0 } },
    turn: 'p1',
    mode: 'ai',
    diff: 'medium',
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
  var elMascotP1 = document.getElementById('oaq-mascot-p1');
  var elMascotP2 = document.getElementById('oaq-mascot-p2');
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
  var elModalEmoji = document.getElementById('oaq-modal-emoji');
  var elModalBadge = document.getElementById('oaq-modal-badge');
  var elModalTitle = document.getElementById('oaq-modal-title');
  var elModalSub = document.getElementById('oaq-modal-sub');
  var elMP1Label = document.getElementById('oaq-m-p1-label');
  var elMP2Label = document.getElementById('oaq-m-p2-label');
  var elMP1Score = document.getElementById('oaq-m-p1-score');
  var elMP2Score = document.getElementById('oaq-m-p2-score');
  var elMWins = document.getElementById('oaq-m-wins');
  var elConfetti = document.getElementById('confetti-canvas');

  var PEBBLE_SLOTS = [
    [50, 50], [30, 32], [70, 34], [32, 70], [68, 68],
    [50, 24], [22, 52], [78, 50], [50, 76], [40, 44],
    [61, 54], [42, 62], [58, 38], [26, 22], [74, 24], [28, 80]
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
    var capDan = 0, capQuan = 0;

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
      if (isQuanPit(next)) break;
      if (pits[next].dan > 0) {
        hand = pits[next].dan;
        pits[next].dan = 0;
        cur = next;
        events.push({ type: 'pick', pit: cur, count: hand });
      } else {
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

    return { pits: pits, events: events, capturedDan: capDan, capturedQuan: capQuan, gain: capDan + capQuan * QUAN_VALUE };
  }

  function applyRefillIfNeeded(pits, scores, player) {
    var owned = sidePits(player);
    if (owned.some(function (i) { return pits[i].dan > 0; })) return false;
    var needed = 5, sc = scores[player];
    var paid = Math.min(sc.dan, needed);
    sc.dan -= paid;
    sc.debt += (needed - paid);
    owned.forEach(function (i) { pits[i].dan = 1; });
    return true;
  }

  function isGameEnded(pits) { return !pits[0].quan && pits[0].dan === 0 && !pits[6].quan && pits[6].dan === 0; }
  function finalizeRemaining(pits, scores) {
    P1_PITS.forEach(function (i) { scores.p1.dan += pits[i].dan; pits[i].dan = 0; });
    P2_PITS.forEach(function (i) { scores.p2.dan += pits[i].dan; pits[i].dan = 0; });
  }

  function evaluateBoard(pits, scores) {
    var s2 = totalScore(scores.p2), s1 = totalScore(scores.p1);
    var mob2 = P2_PITS.reduce(function (a, i) { return a + pits[i].dan; }, 0);
    var mob1 = P1_PITS.reduce(function (a, i) { return a + pits[i].dan; }, 0);
    return (s2 - s1) * 10 + (mob2 - mob1) * 0.25;
  }

  function getValidMoves(pits, player) {
    var list = [];
    sidePits(player).forEach(function (i) {
      if (pits[i].dan > 0) { list.push({ pit: i, dir: 1 }); list.push({ pit: i, dir: -1 }); }
    });
    return list;
  }

  function chooseAIMove() {
    var moves = getValidMoves(state.pits, 'p2');
    if (moves.length === 0) return null;
    if (state.diff === 'easy') return moves[(Math.random() * moves.length) | 0];
    var bestScore = -1e9, bestMoves = [];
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
        var nextPits = sim.pits.map(function (p) { return { dan: p.dan, quan: p.quan }; });
        applyRefillIfNeeded(nextPits, scCopy, 'p1');
        var oppMoves = getValidMoves(nextPits, 'p1');
        var worst = 1e9;
        if (oppMoves.length === 0) worst = evaluateBoard(nextPits, scCopy);
        else {
          for (var j = 0; j < oppMoves.length; j++) {
            var sim2 = simulateMove(nextPits, 'p1', oppMoves[j].pit, oppMoves[j].dir);
            var sc2 = { p1: { dan: scCopy.p1.dan + sim2.capturedDan, quan: scCopy.p1.quan + sim2.capturedQuan, debt: scCopy.p1.debt }, p2: { dan: scCopy.p2.dan, quan: scCopy.p2.quan, debt: scCopy.p2.debt } };
            if (isGameEnded(sim2.pits)) finalizeRemaining(sim2.pits, sc2);
            var ev = evaluateBoard(sim2.pits, sc2);
            if (ev < worst) worst = ev;
          }
        }
        val = worst + Math.random() * 0.15;
      }
      if (val > bestScore + 0.01) { bestScore = val; bestMoves = [mv]; }
      else if (Math.abs(val - bestScore) <= 0.01) bestMoves.push(mv);
    }
    return bestMoves[(Math.random() * bestMoves.length) | 0];
  }

  function renderPitStones(idx) {
    var box = document.getElementById('pit-stones-' + idx);
    var badge = document.getElementById('pit-badge-' + idx);
    if (!box || !badge) return;
    var p = state.pits[idx];
    box.innerHTML = '';

    if (p.quan) {
      var wrap = document.createElement('div');
      wrap.innerHTML = QUAN_SVG;
      var svg = wrap.firstChild;
      svg.style.left = '50%';
      svg.style.top = p.dan > 0 ? '36%' : '46%';
      box.appendChild(svg);
    }

    var drawDan = Math.min(p.dan, 14);
    for (var i = 0; i < drawDan; i++) {
      var s = document.createElement('span');
      var slot = PEBBLE_SLOTS[i % PEBBLE_SLOTS.length];
      s.className = 'oaq-stone oaq-stone--c' + ((idx + i) % 4);
      s.style.left = slot[0] + '%';
      s.style.top = (p.quan ? Math.min(82, slot[1] + 20) : slot[1]) + '%';
      box.appendChild(s);
    }

    if (isQuanPit(idx)) badge.textContent = p.quan ? (p.dan > 0 ? '1Q+' + p.dan : '1Q') : String(p.dan);
    else badge.textContent = String(p.dan);
  }

  function renderAll() {
    for (var i = 0; i < 12; i++) renderPitStones(i);
    var p1Tot = totalScore(state.scores.p1), p2Tot = totalScore(state.scores.p2);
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
      elTurnText.textContent = 'Kết thúc!';
      elStatusSub.textContent = p1Tot === p2Tot ? 'Hòa nhau!' : (p1Tot > p2Tot ? (state.mode === 'ai' ? 'Bạn thắng!' : 'Người 1 thắng!') : (state.mode === 'ai' ? 'AI thắng!' : 'Người 2 thắng!'));
    } else if (state.turn === 'p1') {
      elTurnText.textContent = state.mode === 'ai' ? 'Lượt của bạn' : 'Lượt Người 1';
      elStatusSub.textContent = state.selectedPit !== -1 ? 'Chọn hướng rải ← / →' : 'Chọn 1 ô hàng dưới';
    } else {
      elTurnText.textContent = state.mode === 'ai' ? 'AI đang tính...' : 'Lượt Người 2';
      elStatusSub.textContent = state.mode === 'ai' ? '🤔 Suy nghĩ nước hiểm' : 'Chọn 1 ô hàng trên';
    }

    var selectable = (!state.busy && !state.gameOver && (state.mode === 'pvp' || state.turn === 'p1')) ? sidePits(state.turn) : [];
    document.querySelectorAll('.oaq-pit').forEach(function (btn) {
      var idx = parseInt(btn.getAttribute('data-pit'), 10);
      btn.classList.toggle('is-selectable', selectable.indexOf(idx) !== -1 && state.pits[idx].dan > 0);
      btn.classList.toggle('is-selected', idx === state.selectedPit);
    });
    elUndo.disabled = state.busy || state.undoStack.length === 0;
  }

  function pitCenterLocal(idx) {
    var pitEl = elBoard.querySelector('[data-pit="' + idx + '"]');
    if (!pitEl) return { x: 0, y: 0, vx: 0, vy: 0 };
    var br = elBoard.getBoundingClientRect();
    var pr = pitEl.getBoundingClientRect();
    return { x: pr.left - br.left + pr.width / 2, y: pr.top - br.top + pr.height / 2, vx: pr.left + pr.width / 2, vy: pr.top + pr.height / 2 };
  }

  function showDirPicker(pitIdx) {
    var pitEl = elBoard.querySelector('[data-pit="' + pitIdx + '"]');
    if (!pitEl) return;
    var bRect = elBoard.getBoundingClientRect(), pRect = pitEl.getBoundingClientRect();
    elDirPicker.style.left = (pRect.left - bRect.left + pRect.width / 2) + 'px';
    elDirPicker.style.top = (pRect.top - bRect.top + (pitIdx >= 7 ? 0 : pRect.height + 54)) + 'px';
    elDirPicker.hidden = false;
  }

  function hideDirPicker() { state.selectedPit = -1; elDirPicker.hidden = true; }

  function showFloatPop(pitIdx, text, color) {
    var c = pitCenterLocal(pitIdx);
    var pop = document.createElement('span');
    pop.className = 'oaq-float-pop';
    pop.textContent = text;
    pop.style.left = c.x + 'px';
    pop.style.top = c.y + 'px';
    if (color) pop.style.color = color;
    elFxLayer.appendChild(pop);
    setTimeout(function () { if (pop.parentNode) pop.parentNode.removeChild(pop); }, 1100);
  }

  function highlightPit(idx, cls, ms) {
    var el = elBoard.querySelector('[data-pit="' + idx + '"]');
    if (!el) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    setTimeout(function () { el.classList.remove(cls); }, ms || 260);
  }

  function executeMove(pitIdx, dir) {
    if (state.busy || state.gameOver) return;
    if (isQuanPit(pitIdx) || state.pits[pitIdx].dan <= 0) return;

    var mover = state.turn;
    var myMascot = mover === 'p1' ? elMascotP1 : elMascotP2;
    var oppMascot = mover === 'p1' ? elMascotP2 : elMascotP1;

    state.undoStack.push(cloneStateData());
    if (state.undoStack.length > 20) state.undoStack.shift();

    hideDirPicker();
    state.busy = true;
    renderAll();

    if (FX) FX.setMood(myMascot, 'happy', mover === 'p1' ? '😄' : '😏', pickOne(mover === 'p1' ? P1_QUOTES.pick : AI_TAUNTS.pick), 1600);

    var orb = document.createElement('span');
    orb.className = 'oaq-flying-orb';
    var startPos = pitCenterLocal(pitIdx);
    orb.style.left = startPos.x + 'px';
    orb.style.top = startPos.y + 'px';
    elFxLayer.appendChild(orb);

    var plan = simulateMove(state.pits, mover, pitIdx, dir);
    var workPits = state.pits.map(function (p) { return { dan: p.dan, quan: p.quan }; });
    var events = plan.events;
    var eIdx = 0;
    var stepDelay = events.length > 20 ? 110 : 170;

    function runStep() {
      if (eIdx >= events.length) {
        if (orb.parentNode) orb.parentNode.removeChild(orb);
        state.pits = workPits;

        if (plan.capturedQuan > 0) {
          elLog.textContent = '👑 ' + (mover === 'p1' ? elP1Name.textContent : elP2Name.textContent) + ' ĂN TRỌN QUAN +' + plan.gain + ' điểm!!';
          if (FX) {
            FX.setMood(myMascot, 'hype', '🤩', pickOne(mover === 'p1' ? P1_QUOTES.capQuan : AI_TAUNTS.capQuan), 2800, 'hype');
            FX.setMood(oppMascot, 'shock', '😱', pickOne(mover === 'p1' ? AI_TAUNTS.sad : P1_QUOTES.sad), 2600, 'danger');
            FX.slam('👑 ĂN QUAN! +' + plan.gain, '');
            FX.floatEmote(mover === 'p1' ? '🤩' : '😱', window.innerWidth / 2, window.innerHeight * 0.45, 4);
            FX.shake(elBoard);
          }
        } else if (plan.gain >= 5) {
          elLog.textContent = '🔥 ' + (mover === 'p1' ? elP1Name.textContent : elP2Name.textContent) + ' ăn đậm ' + plan.gain + ' dân!';
          if (FX) {
            FX.setMood(myMascot, 'happy', '🥳', pickOne(mover === 'p1' ? P1_QUOTES.cap : AI_TAUNTS.cap), 2200, 'hype');
            FX.setMood(oppMascot, 'sad', '😢', pickOne(mover === 'p1' ? AI_TAUNTS.sad : P1_QUOTES.sad), 2200, 'danger');
            FX.slam('🔥 ĂN ĐẬM +' + plan.gain + '!', 'emerald');
          }
        } else if (plan.gain > 0) {
          elLog.textContent = (mover === 'p1' ? elP1Name.textContent : elP2Name.textContent) + ' ăn được ' + plan.gain + ' điểm.';
          if (FX) FX.setMood(myMascot, 'happy', '😁', pickOne(mover === 'p1' ? P1_QUOTES.cap : AI_TAUNTS.cap), 1900);
        } else {
          elLog.textContent = (mover === 'p1' ? elP1Name.textContent : elP2Name.textContent) + ' đã rải xong lượt.';
        }

        if (isGameEnded(state.pits)) {
          finalizeRemaining(state.pits, state.scores);
          state.gameOver = true; state.busy = false;
          renderAll(); finishGame(); return;
        }

        state.turn = other(mover);
        var refilled = applyRefillIfNeeded(state.pits, state.scores, state.turn);
        if (refilled) {
          var rm = state.turn === 'p1' ? elMascotP1 : elMascotP2;
          if (FX) FX.setMood(rm, 'shock', '😅', 'Hết dân rồi, vay 5 quân!', 2400);
          elLog.textContent += ' Bên ' + (state.turn === 'p1' ? elP1Name.textContent : elP2Name.textContent) + ' vay 5 dân rải lại.';
        }

        state.busy = false;
        renderAll();

        if (state.mode === 'ai' && state.turn === 'p2' && !state.gameOver) {
          if (FX) FX.setMood(elMascotP2, 'think', '🤔', 'Đợi AI tính chút...', 1100);
          state.aiTimerId = setTimeout(function () {
            state.aiTimerId = null;
            var mv = chooseAIMove();
            if (mv) executeMove(mv.pit, mv.dir);
          }, 680);
        }
        return;
      }

      var ev = events[eIdx++];
      var pos = pitCenterLocal(ev.pit);
      orb.style.left = pos.x + 'px';
      orb.style.top = pos.y + 'px';

      if (ev.type === 'pick') {
        workPits[ev.pit].dan = 0;
        state.pits = workPits;
        renderPitStones(ev.pit);
        highlightPit(ev.pit, 'is-active-step', stepDelay + 120);
        if (AudioFX) AudioFX.playClick();
      } else if (ev.type === 'drop') {
        workPits[ev.pit].dan += 1;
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
        highlightPit(ev.pit, 'is-captured', 550);
        var pts = ev.dan + ev.quan * QUAN_VALUE;
        showFloatPop(ev.pit, '+' + pts + (ev.quan ? ' 👑' : ''), ev.quan ? '#fde047' : '#6ee7b7');
        if (FX) FX.burstSparks(pos.vx, pos.vy, ev.quan ? ['#fde047', '#fb7185', '#ffffff'] : ['#34d399', '#fde047', '#38bdf8'], ev.quan ? 28 : 16);
        if (AudioFX && AudioFX.playMatch) AudioFX.playMatch(ev.quan ? 4 : 2);
        elP1Score.textContent = String(totalScore(state.scores.p1));
        elP2Score.textContent = String(totalScore(state.scores.p2));
      }

      setTimeout(runStep, ev.type === 'capture' ? 320 : stepDelay);
    }

    runStep();
  }

  // Confetti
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
    for (var i = 0; i < 140; i++) {
      confetti.push({ x: w * (i % 2 ? 0.2 : 0.8), y: h * 0.65, vx: (i % 2 ? 1 : -1) * (2.5 + Math.random() * 6.5) + (Math.random() - 0.5) * 2.5, vy: -(9.5 + Math.random() * 7.8), sz: 5 + Math.random() * 6, a: Math.random() * 6.28, sp: (Math.random() - 0.5) * 0.25, col: pal[i % pal.length], life: 1 });
    }
    function tick() {
      ctx.clearRect(0, 0, w, h);
      var alive = 0;
      confetti.forEach(function (p) {
        if (p.life <= 0) return;
        alive++; p.vy += 0.22; p.x += p.vx; p.y += p.vy; p.a += p.sp; p.life -= 0.007;
        ctx.save(); ctx.globalAlpha = Math.max(0, p.life); ctx.translate(p.x, p.y); ctx.rotate(p.a);
        ctx.fillStyle = p.col; ctx.fillRect(-p.sz / 2, -p.sz / 3, p.sz, p.sz * 0.66); ctx.restore();
      });
      if (alive > 0) cRaf = requestAnimationFrame(tick); else stopConfetti();
    }
    cRaf = requestAnimationFrame(tick);
  }

  function finishGame() {
    var p1 = totalScore(state.scores.p1), p2 = totalScore(state.scores.p2);
    var won = p1 > p2, draw = p1 === p2;
    if (Storage) Storage.recordGameResult(GAME_ID, { won: state.mode === 'ai' ? won : !draw, score: Math.max(p1, 0) });
    if (won || (state.mode === 'pvp' && !draw)) { if (AudioFX) AudioFX.playWin(); launchConfetti(); }
    else if (!draw && AudioFX) AudioFX.playLose();

    if (FX) {
      FX.setMood(elMascotP1, won ? 'hype' : (draw ? 'happy' : 'sad'), won ? '🏆' : (draw ? '🤝' : '😭'), won ? 'Vô địch rồi!!' : (draw ? 'Hòa vui ghê!' : 'Phục thù thôi!'), 4000, won ? 'hype' : '');
      FX.setMood(elMascotP2, won ? 'sad' : (draw ? 'happy' : 'hype'), won ? '😭' : (draw ? '🤝' : '😎'), won ? 'Thua rồi huhu...' : (draw ? 'Ngang tài ngang sức!' : 'Quá đỉnh hehe!'), 4000, !won && !draw ? 'hype' : '');
    }

    elModalEmoji.textContent = draw ? '🤝' : (won ? '🏆' : '😭');
    elModalBadge.textContent = draw ? 'HÒA NHAU' : (won ? 'CHIẾN THẮNG' : 'KẾT THÚC');
    elModalTitle.textContent = draw ? 'Bất phân thắng bại!' : (state.mode === 'ai' ? (won ? 'Bạn thắng thuyết phục!' : 'AI thắng ván này!') : (won ? 'Người chơi 1 thắng!' : 'Người chơi 2 thắng!'));
    elModalSub.textContent = 'Cả hai ô Quan đã được thu hết!';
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
    stopConfetti(); hideDirPicker(); elOverlay.hidden = true;

    state.pits = [];
    for (var i = 0; i < 12; i++) state.pits.push(isQuanPit(i) ? { dan: 0, quan: true } : { dan: 5, quan: false });
    state.scores = { p1: { dan: 0, quan: 0, debt: 0 }, p2: { dan: 0, quan: 0, debt: 0 } };
    state.turn = 'p1'; state.busy = false; state.gameOver = false; state.undoStack = [];
    elLog.textContent = 'Sẵn sàng! Chạm 1 ô có quân ở hàng của bạn rồi chọn rải sang Trái ← hoặc Phải →.';
    if (FX) {
      FX.setMood(elMascotP1, 'happy', '😎', 'Bắt đầu thôi!', 1900);
      FX.setMood(elMascotP2, 'idle', state.mode === 'ai' ? '🤖' : '😄', state.mode === 'ai' ? 'Sẵn sàng chiến!' : 'Lên luôn!', 1900);
    }
    renderAll();
  }

  function undo() {
    if (state.busy || state.undoStack.length === 0) return;
    if (state.aiTimerId !== null) { clearTimeout(state.aiTimerId); state.aiTimerId = null; }
    var snap = state.undoStack.pop();
    if (state.mode === 'ai' && snap.turn === 'p2' && state.undoStack.length > 0) snap = state.undoStack.pop();
    state.pits = snap.pits; state.scores = snap.scores; state.turn = snap.turn;
    state.gameOver = false; elOverlay.hidden = true; hideDirPicker();
    if (AudioFX) AudioFX.playClick();
    if (FX) FX.setMood(elMascotP1, 'think', '😅', 'Đi lại nước khác!', 1600);
    elLog.textContent = 'Đã hoàn tác nước đi.';
    renderAll();
  }

  function bindEvents() {
    if (FX) {
      FX.mountEmoteBar(document.getElementById('oaq-emote-bar'), function (item) {
        FX.setMood(elMascotP1, 'happy', item.e, item.say, 1800, 'hype');
        if (state.mode === 'ai') {
          setTimeout(function () {
            FX.setMood(elMascotP2, 'happy', item.e === '😭' ? '😏' : '😆', pickOne(AI_TAUNTS.react), 1900);
          }, 550);
        }
      });
    }

    elBoard.addEventListener('click', function (e) {
      var pit = e.target.closest('.oaq-pit');
      if (!pit || state.busy || state.gameOver) return;
      var idx = parseInt(pit.getAttribute('data-pit'), 10);
      if (state.mode === 'ai' && state.turn !== 'p1') return;
      if (sidePits(state.turn).indexOf(idx) === -1 || state.pits[idx].dan <= 0) return;
      if (AudioFX) AudioFX.playClick();
      if (state.selectedPit === idx) { hideDirPicker(); renderAll(); }
      else { state.selectedPit = idx; renderAll(); showDirPicker(idx); }
    });

    elGoLeft.addEventListener('click', function () {
      if (state.selectedPit === -1) return;
      executeMove(state.selectedPit, state.selectedPit >= 7 ? 1 : -1);
    });
    elGoRight.addEventListener('click', function () {
      if (state.selectedPit === -1) return;
      executeMove(state.selectedPit, state.selectedPit >= 7 ? -1 : 1);
    });
    document.addEventListener('click', function (e) {
      if (!elDirPicker.hidden && !e.target.closest('#oaq-dir-picker') && !e.target.closest('.oaq-pit')) { hideDirPicker(); renderAll(); }
    });
    elModeAi.addEventListener('click', function () {
      if (state.mode === 'ai') return;
      state.mode = 'ai'; elModeAi.classList.add('is-active'); elModePvp.classList.remove('is-active'); elDiffWrap.style.display = 'inline-flex'; resetGame(true);
    });
    elModePvp.addEventListener('click', function () {
      if (state.mode === 'pvp') return;
      state.mode = 'pvp'; elModePvp.classList.add('is-active'); elModeAi.classList.remove('is-active'); elDiffWrap.style.display = 'none'; resetGame(true);
    });
    document.querySelectorAll('[data-diff]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.diff = btn.getAttribute('data-diff');
        document.querySelectorAll('[data-diff]').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
        resetGame(true);
      });
    });
    elUndo.addEventListener('click', undo);
    elReset.addEventListener('click', function () { resetGame(true); });
    document.getElementById('oaq-modal-close').addEventListener('click', function () { elOverlay.hidden = true; });
    document.getElementById('oaq-modal-replay').addEventListener('click', function () { resetGame(true); });
    window.addEventListener('resize', function () { if (state.selectedPit !== -1 && !elDirPicker.hidden) showDirPicker(state.selectedPit); });
  }

  bindEvents();
  resetGame(false);
})();
