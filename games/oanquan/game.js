/**
 * MIND ARENA — Ô Ăn Quan 3D Controller
 * Kết nối engine 3D sân gạch Bát Tràng (window.OAQ3D) với luật Ô Ăn Quan chuẩn,
 * AI 3 nhân vật (Tí dễ / Chị Na vừa / Ông Đồ khó), đồng dao "Nu na nu nống" & biểu cảm sống động!
 */
(function () {
  'use strict';

  var GAME_ID = 'oanquan';
  var AudioFX = window.MindArenaAudio;
  var Storage = window.MindArenaStorage;
  var FX = window.MindArenaEmotions;

  // Synthesized pentatonic wooden chime for "Nu na nu nống" sowing rhythm!
  var CHIME_NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
  var chimeCtx = null;
  function playChime(stepIdx) {
    if (AudioFX && AudioFX.isMuted && AudioFX.isMuted()) return;
    try {
      if (!chimeCtx) chimeCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (chimeCtx.state === 'suspended') chimeCtx.resume();
      var osc = chimeCtx.createOscillator();
      var gain = chimeCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(CHIME_NOTES[stepIdx % CHIME_NOTES.length], chimeCtx.currentTime);
      gain.gain.setValueAtTime(0.11, chimeCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, chimeCtx.currentTime + 0.16);
      osc.connect(gain); gain.connect(chimeCtx.destination);
      osc.start(); osc.stop(chimeCtx.currentTime + 0.17);
    } catch (err) {}
  }

  var QUAN_VALUE = 10;
  var P2_PITS = [1, 2, 3, 4, 5];
  var P1_PITS = [7, 8, 9, 10, 11];
  var CHANT = ['Nu', 'na', 'nu', 'nống'];

  var OPPONENTS = {
    easy:   { name: 'Tí (Dễ)',       emoji: '👦', hello: 'Chơi với em nha!' },
    medium: { name: 'Chị Na (Vừa)',  emoji: '👧', hello: 'Chơi công bằng nhé!' },
    hard:   { name: 'Ông Đồ (Khó)',  emoji: '👴', hello: 'Để lão thử sức cháu!' }
  };

  var QUAN_SVG =
    '<svg class="oaq-quan-gem" viewBox="0 0 80 80" fill="none" aria-hidden="true">' +
      '<defs><radialGradient id="qGemGrad" cx="34%" cy="28%" r="72%"><stop offset="0%" stop-color="#fff7ed"/><stop offset="30%" stop-color="#fb7185"/><stop offset="72%" stop-color="#be123c"/><stop offset="100%" stop-color="#4c0519"/></radialGradient></defs>' +
      '<polygon points="40,5 68,24 72,54 40,75 8,54 12,24" fill="url(#qGemGrad)" stroke="#fef08a" stroke-width="3.2"/>' +
      '<ellipse cx="31" cy="24" rx="8" ry="4.5" transform="rotate(-24 31 24)" fill="rgba(255,255,255,0.65)"/>' +
      '<text x="40" y="45" text-anchor="middle" fill="#fff7ed" font-family="Space Grotesk, sans-serif" font-size="16" font-weight="800">Q</text>' +
    '</svg>';

  var AI_TAUNTS = {
    pick: ['Xem chiêu này!', 'Nu na nu nống~', 'Để tính kỹ nè!'],
    cap: ['Hehe ăn nè 😋', 'Ngon lành!', 'Tới công chuyện!'],
    capQuan: ['AHAHA! ĂN QUAN!!', 'Đỉnh nóc kịch trần!'],
    sad: ['Ối dồi ôi!! 😭', 'Thôi mất Quan rồi...', 'Chơi ác ghê!'],
    react: ['Á à cà khịa hả? 😏', 'Coi chừng thua nha!', 'Haha zui quá!', 'Đợi đấy! 🔥']
  };
  var P1_QUOTES = {
    pick: ['Rải nào!', 'Nước này đẹp!', 'Lụm điểm thôi!'],
    cap: ['Ăn đậm rồi! 😍', 'Quá đã luôn!', 'Thêm điểm nè!'],
    capQuan: ['👑 ĂN QUAN!! ĐỈNH!!', 'Bất bại luôn!!'],
    sad: ['Đau tim quá 😭', 'Ớ mất điểm rồi!', 'Bình tĩnh gỡ lại!']
  };
  function pickOne(a) { return a[(Math.random() * a.length) | 0]; }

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

  var view3dOn = true;

  // DOM refs
  var elStage3d = document.getElementById('oaq-stage-3d');
  var el3dWrap = document.getElementById('oaq-3d-wrap');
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
  var elView3d = document.getElementById('oaq-view-3d');
  var elView2d = document.getElementById('oaq-view-2d');
  var elThemeWrap = document.getElementById('oaq-theme-wrap');
  var elCamBtn = document.getElementById('oaq-cam-btn');
  var elCamLabel = document.getElementById('oaq-cam-label');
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

  var PEBBLE_SLOTS = [[50,50],[30,32],[70,34],[32,70],[68,68],[50,24],[22,52],[78,50],[50,76],[40,44],[61,54],[42,62],[58,38],[26,22],[74,24],[28,80]];

  function is3DActive() { return view3dOn && window.OAQ3D && window.OAQ3D.isReady(); }
  function isQuanPit(i) { return i === 0 || i === 6; }
  function step(idx, dir) { return (idx + dir + 12) % 12; }
  function sidePits(player) { return player === 'p1' ? P1_PITS : P2_PITS; }
  function other(player) { return player === 'p1' ? 'p2' : 'p1'; }
  function totalScore(sc) { return sc.dan + sc.quan * QUAN_VALUE - sc.debt; }

  function sync3D() {
    if (is3DActive()) window.OAQ3D.syncState(state);
  }

  function setViewMode(use3d) {
    view3dOn = Boolean(use3d);
    if (elView3d) { elView3d.classList.toggle('is-active', view3dOn); elView3d.setAttribute('aria-pressed', view3dOn ? 'true' : 'false'); }
    if (elView2d) { elView2d.classList.toggle('is-active', !view3dOn); elView2d.setAttribute('aria-pressed', !view3dOn ? 'true' : 'false'); }
    if (elCamBtn) elCamBtn.hidden = !view3dOn;
    if (elThemeWrap) elThemeWrap.style.display = view3dOn ? 'inline-flex' : 'none';
    if (elStage3d) elStage3d.classList.toggle('is-view-3d', view3dOn);
    hideDirPicker();
    if (view3dOn && window.OAQ3D && window.OAQ3D.isReady()) {
      window.OAQ3D.resize();
      sync3D();
    }
  }

  function tryMount3D() {
    if (!window.OAQ3D || !el3dWrap) return;
    if (window.OAQ3D.isReady()) { sync3D(); return; }
    var ok = window.OAQ3D.mount(el3dWrap, {
      onPitClick: function (idx) { handlePitSelect(idx); }
    });
    if (ok) {
      elStage3d.classList.add('is-3d-ready');
      window.OAQ3D.setOpponentStyle(state.diff);
      setViewMode(view3dOn);
    } else {
      elStage3d.classList.remove('is-3d-ready', 'is-view-3d');
      setViewMode(false);
    }
  }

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
    var events = [], capDan = 0, capQuan = 0, cur = startIdx;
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
          var gDan = pits[target].dan, gQuan = pits[target].quan ? 1 : 0;
          pits[target].dan = 0; pits[target].quan = false;
          capDan += gDan; capQuan += gQuan;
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
    var sc = scores[player], paid = Math.min(sc.dan, 5);
    sc.dan -= paid; sc.debt += (5 - paid);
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
    sidePits(player).forEach(function (i) { if (pits[i].dan > 0) { list.push({ pit: i, dir: 1 }); list.push({ pit: i, dir: -1 }); } });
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

  function renderPitStones2D(idx) {
    var box = document.getElementById('pit-stones-' + idx);
    var badge = document.getElementById('pit-badge-' + idx);
    if (!box || !badge) return;
    var p = state.pits[idx];
    box.innerHTML = '';
    if (p.quan) {
      var wrap = document.createElement('div'); wrap.innerHTML = QUAN_SVG;
      var svg = wrap.firstChild; svg.style.left = '50%'; svg.style.top = p.dan > 0 ? '36%' : '46%';
      box.appendChild(svg);
    }
    for (var i = 0; i < Math.min(p.dan, 14); i++) {
      var s = document.createElement('span');
      var slot = PEBBLE_SLOTS[i % PEBBLE_SLOTS.length];
      s.className = 'oaq-stone oaq-stone--c' + ((idx + i) % 4);
      s.style.left = slot[0] + '%'; s.style.top = (p.quan ? Math.min(82, slot[1] + 20) : slot[1]) + '%';
      box.appendChild(s);
    }
    badge.textContent = isQuanPit(idx) ? (p.quan ? (p.dan > 0 ? '1Q+' + p.dan : '1Q') : String(p.dan)) : String(p.dan);
  }

  function renderAll() {
    for (var i = 0; i < 12; i++) renderPitStones2D(i);
    sync3D();

    var p1Tot = totalScore(state.scores.p1), p2Tot = totalScore(state.scores.p2);
    elP1Score.textContent = String(p1Tot);
    elP2Score.textContent = String(p2Tot);
    elP1Meta.textContent = 'Quan: ' + state.scores.p1.quan + ' · Dân: ' + state.scores.p1.dan + (state.scores.p1.debt > 0 ? ' · Nợ: ' + state.scores.p1.debt : '');
    elP2Meta.textContent = 'Quan: ' + state.scores.p2.quan + ' · Dân: ' + state.scores.p2.dan + (state.scores.p2.debt > 0 ? ' · Nợ: ' + state.scores.p2.debt : '');

    var oppInfo = OPPONENTS[state.diff];
    elP1Name.textContent = state.mode === 'ai' ? 'Bạn (Dưới)' : 'Người 1 (Dưới)';
    elP2Name.textContent = state.mode === 'ai' ? oppInfo.name : 'Người 2 (Trên)';

    elCardP1.classList.toggle('is-active', !state.gameOver && state.turn === 'p1');
    elCardP2.classList.toggle('is-active', !state.gameOver && state.turn === 'p2');

    if (state.gameOver) {
      elTurnText.textContent = 'Kết thúc!';
      elStatusSub.textContent = p1Tot === p2Tot ? 'Hòa nhau!' : (p1Tot > p2Tot ? (state.mode === 'ai' ? 'Bạn thắng!' : 'Người 1 thắng!') : (state.mode === 'ai' ? oppInfo.name + ' thắng!' : 'Người 2 thắng!'));
    } else if (state.turn === 'p1') {
      elTurnText.textContent = state.mode === 'ai' ? 'Đến lượt bạn' : 'Lượt Người 1';
      elStatusSub.textContent = state.selectedPit !== -1 ? 'Rải về bên nào?' : 'Chạm 1 ô hàng dưới';
    } else {
      elTurnText.textContent = state.mode === 'ai' ? oppInfo.name.split(' ')[0] + ' đang tính...' : 'Lượt Người 2';
      elStatusSub.textContent = state.mode === 'ai' ? '🤔 Nu na nu nống...' : 'Chạm 1 ô hàng trên';
    }

    var selectable = (!state.busy && !state.gameOver && (state.mode === 'pvp' || state.turn === 'p1')) ? sidePits(state.turn) : [];
    document.querySelectorAll('.oaq-pit').forEach(function (btn) {
      var idx = parseInt(btn.getAttribute('data-pit'), 10);
      btn.classList.toggle('is-selectable', selectable.indexOf(idx) !== -1 && state.pits[idx].dan > 0);
      btn.classList.toggle('is-selected', idx === state.selectedPit);
    });
    elUndo.disabled = state.busy || state.undoStack.length === 0;
  }

  function pitViewportPos(idx, yOff) {
    if (is3DActive()) {
      return window.OAQ3D.projectPitToViewport(idx, yOff || 0.55);
    }
    var pitEl = elBoard.querySelector('[data-pit="' + idx + '"]');
    if (!pitEl) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    var r = pitEl.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function showDirPicker(pitIdx) {
    var pt = pitViewportPos(pitIdx, 0.3);
    if (!pt) return;
    var y = pitIdx >= 7 ? pt.y - 16 : pt.y + 68;
    elDirPicker.style.left = Math.max(92, Math.min(window.innerWidth - 92, pt.x)) + 'px';
    elDirPicker.style.top = Math.max(90, Math.min(window.innerHeight - 50, y)) + 'px';
    elDirPicker.hidden = false;
  }

  function hideDirPicker() {
    state.selectedPit = -1;
    elDirPicker.hidden = true;
    sync3D();
  }

  function spawnViewportPop(pitIdx, text, cls) {
    var pt = pitViewportPos(pitIdx, 0.9);
    if (!pt) return;
    var el = document.createElement('span');
    el.className = cls || 'oaq-vp-pop';
    el.textContent = text;
    el.style.left = pt.x + 'px';
    el.style.top = pt.y + 'px';
    document.body.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1050);
  }

  function handlePitSelect(idx) {
    if (state.busy || state.gameOver) return;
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

    var plan = simulateMove(state.pits, mover, pitIdx, dir);
    var workPits = state.pits.map(function (p) { return { dan: p.dan, quan: p.quan }; });
    var events = plan.events;
    var eIdx = 0, chantIdx = 0;
    var stepDelay = events.length > 20 ? 150 : 210;

    function runStep() {
      if (eIdx >= events.length) {
        if (is3DActive()) window.OAQ3D.hideHand();
        state.pits = workPits;

        if (plan.capturedQuan > 0) {
          elLog.textContent = '👑 ' + (mover === 'p1' ? elP1Name.textContent : elP2Name.textContent) + ' ĂN TRỌN QUAN +' + plan.gain + ' điểm!!';
          if (is3DActive()) {
            window.OAQ3D.shakeBoard(0.3);
            window.OAQ3D.setOpponentMood(mover === 'p1' ? 'shock' : 'hype', 2.6);
          }
          if (FX) {
            FX.setMood(myMascot, 'hype', '🤩', pickOne(mover === 'p1' ? P1_QUOTES.capQuan : AI_TAUNTS.capQuan), 2800, 'hype');
            FX.setMood(oppMascot, 'shock', '😱', pickOne(mover === 'p1' ? AI_TAUNTS.sad : P1_QUOTES.sad), 2600, 'danger');
            FX.slam('👑 ĂN QUAN! +' + plan.gain, '');
            FX.floatEmote(mover === 'p1' ? '🤩' : '😱', window.innerWidth / 2, window.innerHeight * 0.45, 4);
          }
        } else if (plan.gain >= 5) {
          elLog.textContent = '🔥 ' + (mover === 'p1' ? elP1Name.textContent : elP2Name.textContent) + ' ăn đậm ' + plan.gain + ' dân!';
          if (is3DActive()) window.OAQ3D.setOpponentMood(mover === 'p1' ? 'sad' : 'happy', 2.0);
          if (FX) {
            FX.setMood(myMascot, 'happy', '🥳', pickOne(mover === 'p1' ? P1_QUOTES.cap : AI_TAUNTS.cap), 2200, 'hype');
            FX.setMood(oppMascot, 'sad', '😢', pickOne(mover === 'p1' ? AI_TAUNTS.sad : P1_QUOTES.sad), 2200, 'danger');
            FX.slam('🔥 ĂN ĐẬM +' + plan.gain + '!', 'emerald');
          }
        } else if (plan.gain > 0) {
          elLog.textContent = (mover === 'p1' ? elP1Name.textContent : elP2Name.textContent) + ' ăn được ' + plan.gain + ' điểm.';
          if (FX) FX.setMood(myMascot, 'happy', '😁', pickOne(mover === 'p1' ? P1_QUOTES.cap : AI_TAUNTS.cap), 1800);
        } else {
          elLog.textContent = (mover === 'p1' ? elP1Name.textContent : elP2Name.textContent) + ' đã rải xong lượt.';
        }

        if (isGameEnded(state.pits)) {
          finalizeRemaining(state.pits, state.scores);
          state.gameOver = true; state.busy = false;
          renderAll(); finishGame(); return;
        }

        state.turn = other(mover);
        if (applyRefillIfNeeded(state.pits, state.scores, state.turn)) {
          var rm = state.turn === 'p1' ? elMascotP1 : elMascotP2;
          if (FX) FX.setMood(rm, 'shock', '😅', 'Hết dân rồi, vay 5 quân!', 2400);
          elLog.textContent += ' Bên ' + (state.turn === 'p1' ? elP1Name.textContent : elP2Name.textContent) + ' vay 5 dân rải lại.';
        }

        state.busy = false;
        renderAll();

        if (state.mode === 'ai' && state.turn === 'p2' && !state.gameOver) {
          if (is3DActive()) window.OAQ3D.setOpponentMood('think', 1.4);
          if (FX) FX.setMood(elMascotP2, 'think', '🤔', 'Đợi chút đang tính...', 1200);
          state.aiTimerId = setTimeout(function () {
            state.aiTimerId = null;
            var mv = chooseAIMove();
            if (mv) executeMove(mv.pit, mv.dir);
          }, 700);
        }
        return;
      }

      var ev = events[eIdx++];
      if (is3DActive()) window.OAQ3D.moveHandTo(ev.pit, ev.type !== 'capture');

      if (ev.type === 'pick') {
        workPits[ev.pit].dan = 0;
        state.pits = workPits;
        renderPitStones2D(ev.pit); sync3D();
        if (AudioFX) AudioFX.playClick();
      } else if (ev.type === 'drop') {
        workPits[ev.pit].dan += 1;
        state.pits = workPits;
        renderPitStones2D(ev.pit); sync3D();
        if (is3DActive()) window.OAQ3D.spawnDropFX(ev.pit);
        spawnViewportPop(ev.pit, CHANT[chantIdx % 4], 'oaq-rhyme-pop');
        playChime(chantIdx);
        chantIdx++;
      } else if (ev.type === 'capture') {
        workPits[ev.pit].dan = 0; workPits[ev.pit].quan = false;
        state.scores[mover].dan += ev.dan;
        state.scores[mover].quan += ev.quan;
        state.pits = workPits;
        renderPitStones2D(ev.pit); sync3D();
        if (is3DActive()) {
          window.OAQ3D.spawnCaptureFX(ev.pit, ev.quan > 0);
          if (ev.quan > 0) window.OAQ3D.flyQuanToBasket(ev.pit, mover);
        }
        var pts = ev.dan + ev.quan * QUAN_VALUE;
        spawnViewportPop(ev.pit, '+' + pts + (ev.quan ? ' 👑' : ''), 'oaq-vp-pop');
        var vp = pitViewportPos(ev.pit, 0.5);
        if (FX && vp) FX.burstSparks(vp.x, vp.y, ev.quan ? ['#fde047', '#fb7185', '#ffffff'] : ['#34d399', '#fde047', '#38bdf8'], ev.quan ? 30 : 16);
        if (AudioFX && AudioFX.playMatch) AudioFX.playMatch(ev.quan ? 4 : 2);
        elP1Score.textContent = String(totalScore(state.scores.p1));
        elP2Score.textContent = String(totalScore(state.scores.p2));
      }

      setTimeout(runStep, ev.type === 'capture' ? 360 : stepDelay);
    }

    runStep();
  }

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
    if (is3DActive()) {
      window.OAQ3D.setOpponentMood(won ? 'sad' : (draw ? 'happy' : 'hype'), 5.0);
      if (won || (state.mode === 'pvp' && !draw)) window.OAQ3D.triggerWinFireworks();
    }
    if (FX) {
      FX.setMood(elMascotP1, won ? 'hype' : (draw ? 'happy' : 'sad'), won ? '🏆' : (draw ? '🤝' : '😭'), won ? 'Vô địch rồi!!' : (draw ? 'Hòa vui ghê!' : 'Phục thù thôi!'), 4000, won ? 'hype' : '');
      FX.setMood(elMascotP2, won ? 'sad' : (draw ? 'happy' : 'hype'), won ? '😭' : (draw ? '🤝' : '😎'), won ? 'Huhu thua mất rồi...' : (draw ? 'Ngang tài ngang sức!' : 'Quá đỉnh hehe!'), 4000, !won && !draw ? 'hype' : '');
    }
    elModalEmoji.textContent = draw ? '🤝' : (won ? '🏆' : '😭');
    elModalBadge.textContent = draw ? 'HÒA NHAU' : (won ? 'CHIẾN THẮNG' : 'KẾT THÚC');
    elModalTitle.textContent = draw ? 'Bất phân thắng bại!' : (state.mode === 'ai' ? (won ? 'Bạn thắng thuyết phục!' : OPPONENTS[state.diff].name + ' thắng!') : (won ? 'Người chơi 1 thắng!' : 'Người chơi 2 thắng!'));
    elModalSub.textContent = 'Cả hai Ông Quan đã về mẹt!';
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
    if (is3DActive()) { window.OAQ3D.hideHand(); window.OAQ3D.clearFireworks(); window.OAQ3D.setOpponentStyle(state.diff); window.OAQ3D.setOpponentMood('idle', 0); }

    state.pits = [];
    for (var i = 0; i < 12; i++) state.pits.push(isQuanPit(i) ? { dan: 0, quan: true } : { dan: 5, quan: false });
    state.scores = { p1: { dan: 0, quan: 0, debt: 0 }, p2: { dan: 0, quan: 0, debt: 0 } };
    state.turn = 'p1'; state.busy = false; state.gameOver = false; state.undoStack = [];
    elLog.textContent = 'Sẵn sàng! Chạm 1 ô có quân ở hàng dưới rồi chọn rải ← Trái hoặc Phải →.';
    var opp = OPPONENTS[state.diff];
    if (FX) {
      FX.setMood(elMascotP1, 'happy', '😎', 'Bắt đầu thôi!', 1900);
      FX.setMood(elMascotP2, 'idle', state.mode === 'ai' ? opp.emoji : '😄', state.mode === 'ai' ? opp.hello : 'Lên luôn!', 2100);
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
          if (is3DActive()) window.OAQ3D.setOpponentMood('happy', 1.6);
          setTimeout(function () {
            FX.setMood(elMascotP2, 'happy', item.e === '😭' ? '😏' : '😆', pickOne(AI_TAUNTS.react), 1900);
          }, 550);
        }
      });
    }

    elBoard.addEventListener('click', function (e) {
      var pit = e.target.closest('.oaq-pit');
      if (pit) handlePitSelect(parseInt(pit.getAttribute('data-pit'), 10));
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
      if (!elDirPicker.hidden && !e.target.closest('#oaq-dir-picker') && !e.target.closest('.oaq-pit') && !e.target.closest('#oaq-3d-wrap')) {
        hideDirPicker(); renderAll();
      }
    });

    elView3d.addEventListener('click', function () { if (AudioFX) AudioFX.playClick(); tryMount3D(); setViewMode(true); });
    elView2d.addEventListener('click', function () { if (AudioFX) AudioFX.playClick(); setViewMode(false); });
    elCamBtn.addEventListener('click', function () {
      if (AudioFX) AudioFX.playClick();
      if (is3DActive()) {
        var r = window.OAQ3D.cycleCamera();
        if (elCamLabel && r && r.label) elCamLabel.textContent = r.label;
      }
    });
    document.querySelectorAll('[data-theme]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var t = btn.getAttribute('data-theme');
        document.querySelectorAll('[data-theme]').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
        if (AudioFX) AudioFX.playClick();
        if (is3DActive()) window.OAQ3D.setTheme(t);
      });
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
    window.addEventListener('oaq3d:ready', tryMount3D);
  }

  bindEvents();
  resetGame(false);
  tryMount3D();
})();
