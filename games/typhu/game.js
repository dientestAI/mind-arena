/**
 * MIND ARENA — Cờ Tỷ Phú (Đại Gia Phố Việt) Engine
 * Bàn vuông 24 ô (7x7 perimeter), 2-4 người (Người & AI), tung đôi đi tiếp, Tù, Cơ Hội, Khí Vận, Nhà/Khách sạn.
 */
(function () {
  'use strict';

  var GAME_ID = 'typhu';
  var AudioFX = window.MindArenaAudio;
  var Storage = window.MindArenaStorage;
  var FX = window.MindArenaEmotions;
  var DICE_CHARS = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

  // 24 tiles clockwise starting from Bottom-Right corner (GO = 0)
  var TILES = [
    { id: 0,  type: 'go',      name: 'BẮT ĐẦU',   icon: '🚀', grid: [7, 7] },
    { id: 1,  type: 'prop',    name: 'Chợ Lớn',   group: 'brown',  color: '#d97706', price: 60,  rent: 12, houseCost: 40,  grid: [7, 6] },
    { id: 2,  type: 'chest',   name: 'Khí Vận',   icon: '💎', grid: [7, 5] },
    { id: 3,  type: 'prop',    name: 'Phố Cổ',    group: 'brown',  color: '#d97706', price: 80,  rent: 16, houseCost: 40,  grid: [7, 4] },
    { id: 4,  type: 'tax',     name: 'Thuế Phố',  icon: '💸', amount: 100, grid: [7, 3] },
    { id: 5,  type: 'station', name: 'Ga HN',     icon: '🚆', price: 150, group: 'station', color: '#94a3b8', grid: [7, 2] },
    { id: 6,  type: 'jail',    name: 'Ở Tù/Thăm', icon: '🔒', grid: [7, 1] },

    { id: 7,  type: 'prop',    name: 'Hải Phòng', group: 'cyan',   color: '#22d3ee', price: 100, rent: 20, houseCost: 50,  grid: [6, 1] },
    { id: 8,  type: 'chance',  name: 'Cơ Hội',    icon: '❓', grid: [5, 1] },
    { id: 9,  type: 'prop',    name: 'Hạ Long',   group: 'cyan',   color: '#22d3ee', price: 120, rent: 24, houseCost: 50,  grid: [4, 1] },
    { id: 10, type: 'prop',    name: 'Ninh Bình', group: 'cyan',   color: '#22d3ee', price: 120, rent: 24, houseCost: 50,  grid: [3, 1] },
    { id: 11, type: 'station', name: 'Nội Bài',   icon: '✈️', price: 150, group: 'station', color: '#94a3b8', grid: [2, 1] },

    { id: 12, type: 'parking', name: 'Bãi Đỗ',    icon: '🅿️', grid: [1, 1] },
    { id: 13, type: 'prop',    name: 'Cố Đô Huế', group: 'pink',   color: '#ec4899', price: 140, rent: 28, houseCost: 70,  grid: [1, 2] },
    { id: 14, type: 'prop',    name: 'Đà Nẵng',   group: 'pink',   color: '#ec4899', price: 160, rent: 32, houseCost: 70,  grid: [1, 3] },
    { id: 15, type: 'chest',   name: 'Khí Vận',   icon: '💎', grid: [1, 4] },
    { id: 16, type: 'prop',    name: 'Hội An',    group: 'pink',   color: '#ec4899', price: 160, rent: 32, houseCost: 70,  grid: [1, 5] },
    { id: 17, type: 'station', name: 'Bến Xe MT', icon: '🚌', price: 150, group: 'station', color: '#94a3b8', grid: [1, 6] },
    { id: 18, type: 'gotojail',name: 'VÀO TÙ!',   icon: '🚓', grid: [1, 7] },

    { id: 19, type: 'prop',    name: 'Nha Trang', group: 'gold',   color: '#fbbf24', price: 180, rent: 38, houseCost: 90,  grid: [2, 7] },
    { id: 20, type: 'prop',    name: 'Đà Lạt',    group: 'gold',   color: '#fbbf24', price: 200, rent: 44, houseCost: 90,  grid: [3, 7] },
    { id: 21, type: 'chance',  name: 'Cơ Hội',    icon: '❓', grid: [4, 7] },
    { id: 22, type: 'prop',    name: 'TP. HCM',   group: 'vip',    color: '#a855f7', price: 260, rent: 58, houseCost: 120, grid: [5, 7] },
    { id: 23, type: 'prop',    name: 'Phú Quốc',  group: 'vip',    color: '#a855f7', price: 300, rent: 68, houseCost: 120, grid: [6, 7] }
  ];

  var GROUP_TOTALS = { brown: 2, cyan: 3, pink: 3, gold: 2, vip: 2, station: 3 };
  var RENT_MULTS = [1, 2.2, 4.2, 7, 11];

  var CHANCE_CARDS = [
    { text: 'Trúng giải khuyến khích Vietlott! Nhận +150k.', cash: 150 },
    { text: 'Kẹt xe bị phạt vượt đèn đỏ. Đóng -80k vào Quỹ Bãi Đỗ.', tax: 80 },
    { text: 'Du lịch thần tốc về BẮT ĐẦU! Nhận +200k.', moveTo: 0, goBonus: true },
    { text: 'Đầu tư chứng khoán xanh ngát! Nhận +120k.', cash: 120 },
    { text: 'Bị giữ xe kiểm tra giấy tờ — vào Tù ngay!', jail: true },
    { text: 'Cổ phiếu bất động sản tăng giá: nhận +40k cho mỗi mảnh đất đang sở hữu.', perProp: 40 }
  ];

  var CHEST_CARDS = [
    { text: 'Được hoàn thuế thu nhập cá nhân! Nhận +100k.', cash: 100 },
    { text: 'Mời cả hội đi uống trà sữa & ăn phở. Trả -60k vào Quỹ.', tax: 60 },
    { text: 'Phí bảo trì vỉa hè: trả -25k cho mỗi nhà đang xây.', perHouse: -25 },
    { text: 'Gặp quý nhân đầu tư! Nhận +180k.', cash: 180 },
    { text: 'Quà sinh nhật: thu mỗi người chơi khác 30k.', collectAll: 30 },
    { text: 'Lên máy bay ra Phú Quốc ngắm hoàng hôn!', moveTo: 23, goBonus: false }
  ];

  var LINEUPS = {
    '1v1': [{ name: 'Bạn', isAI: false, color: '#34d399', badge: 'B' }, { name: 'AI Phú', isAI: true, color: '#38bdf8', badge: 'A1' }],
    '1v2': [{ name: 'Bạn', isAI: false, color: '#34d399', badge: 'B' }, { name: 'AI Minh', isAI: true, color: '#38bdf8', badge: 'A1' }, { name: 'AI Linh', isAI: true, color: '#f472b6', badge: 'A2' }],
    '1v3': [{ name: 'Bạn', isAI: false, color: '#34d399', badge: 'B' }, { name: 'AI Minh', isAI: true, color: '#38bdf8', badge: 'A1' }, { name: 'AI Linh', isAI: true, color: '#f472b6', badge: 'A2' }, { name: 'AI Huy', isAI: true, color: '#fbbf24', badge: 'A3' }],
    '2v1': [{ name: 'Người 1', isAI: false, color: '#34d399', badge: 'P1' }, { name: 'Người 2', isAI: false, color: '#fb923c', badge: 'P2' }, { name: 'AI Bot', isAI: true, color: '#38bdf8', badge: 'AI' }]
  };

  var cfg = { lineup: '1v2', maxRounds: 15 };
  var state = {
    players: [],
    ownership: {},      // tileId -> { ownerIdx, houses: 0..4 (4=hotel), mortgaged: bool }
    currentIdx: 0,
    round: 1,
    jackpot: 0,
    rolled: false,
    extraRoll: false,
    doublesStreak: 0,
    busy: false,
    gameOver: false,
    lastLandedTile: -1,
    aiTimer: null
  };

  // DOM refs
  var elSetup = document.getElementById('tp-setup');
  var elArena = document.getElementById('tp-arena');
  var elBoard = document.getElementById('tp-board');
  var elRoundChip = document.getElementById('tp-round-chip');
  var elJackpotChip = document.getElementById('tp-jackpot-chip');
  var elTurnDot = document.getElementById('tp-turn-dot');
  var elTurnName = document.getElementById('tp-turn-name');
  var elDie1 = document.getElementById('tp-die-1');
  var elDie2 = document.getElementById('tp-die-2');
  var elRollBtn = document.getElementById('tp-roll-btn');
  var elBailBtn = document.getElementById('tp-bail-btn');
  var elEndBtn = document.getElementById('tp-end-btn');
  var elPrompt = document.getElementById('tp-prompt');
  var elPromptTitle = document.getElementById('tp-prompt-title');
  var elPromptDesc = document.getElementById('tp-prompt-desc');
  var elPromptBtns = document.getElementById('tp-prompt-btns');
  var elLog = document.getElementById('tp-log');
  var elPlayers = document.getElementById('tp-players');
  var elOverlay = document.getElementById('tp-overlay');
  var elConfetti = document.getElementById('confetti-canvas');

  function fmt(val) { return Math.round(val).toLocaleString('vi-VN') + 'k'; }
  function curPlayer() { return state.players[state.currentIdx]; }
  function logMsg(msg) {
    var div = document.createElement('div');
    div.className = 'tp-log-item';
    div.textContent = msg;
    elLog.insertBefore(div, elLog.firstChild);
    while (elLog.children.length > 18) elLog.removeChild(elLog.lastChild);
  }

  function hasFullGroup(playerIdx, group) {
    if (!group || group === 'station') return false;
    var count = 0;
    TILES.forEach(function (t) {
      if (t.group === group && state.ownership[t.id] && state.ownership[t.id].ownerIdx === playerIdx && !state.ownership[t.id].mortgaged) {
        count++;
      }
    });
    return count === GROUP_TOTALS[group];
  }

  function calcRent(tile) {
    var own = state.ownership[tile.id];
    if (!own || own.mortgaged) return 0;
    if (tile.type === 'station') {
      var stCount = 0;
      TILES.forEach(function (t) {
        if (t.type === 'station' && state.ownership[t.id] && state.ownership[t.id].ownerIdx === own.ownerIdx && !state.ownership[t.id].mortgaged) stCount++;
      });
      return [0, 40, 80, 140, 220][Math.min(4, stCount)];
    }
    var base = tile.rent * (hasFullGroup(own.ownerIdx, tile.group) && own.houses === 0 ? 2 : 1);
    return Math.round(base * RENT_MULTS[Math.min(4, own.houses)]);
  }

  function calcNetWorth(pIdx) {
    var p = state.players[pIdx];
    var total = p.cash;
    Object.keys(state.ownership).forEach(function (tid) {
      var own = state.ownership[tid];
      if (own.ownerIdx !== pIdx) return;
      var t = TILES[Number(tid)];
      total += own.mortgaged ? Math.round(t.price * 0.5) : t.price;
      total += own.houses * (t.houseCost || 0);
    });
    return total;
  }

  function countProps(pIdx) {
    return Object.keys(state.ownership).filter(function (tid) { return state.ownership[tid].ownerIdx === pIdx; }).length;
  }

  // Build static 24 tile DOM once
  function buildBoardDOM() {
    elBoard.querySelectorAll('.tp-tile').forEach(function (el) { el.remove(); });
    TILES.forEach(function (t) {
      var el = document.createElement('button');
      el.type = 'button';
      el.className = 'tp-tile' + (t.type === 'go' || t.type === 'jail' || t.type === 'parking' || t.type === 'gotojail' ? ' is-corner' : '');
      el.setAttribute('data-tile', String(t.id));
      el.style.gridRow = String(t.grid[0]);
      el.style.gridColumn = String(t.grid[1]);

      var html = '';
      if (t.type === 'prop') {
        html += '<div class="tp-tile__band" style="background:' + t.color + ';"></div>';
        html += '<div class="tp-tile__houses" data-houses="' + t.id + '"></div>';
        html += '<span class="tp-tile__name">' + t.name + '</span>';
        html += '<span class="tp-tile__price">' + t.price + 'k</span>';
      } else if (t.type === 'station') {
        html += '<span class="tp-tile__icon">' + t.icon + '</span>';
        html += '<span class="tp-tile__name">' + t.name + '</span>';
        html += '<span class="tp-tile__price">' + t.price + 'k</span>';
      } else {
        html += '<span class="tp-tile__icon">' + t.icon + '</span>';
        html += '<span class="tp-tile__name">' + t.name + '</span>';
        if (t.type === 'tax') html += '<span class="tp-tile__price">-' + t.amount + 'k</span>';
      }
      html += '<div class="tp-tokens" data-tokens="' + t.id + '"></div>';
      html += '<div class="tp-tile__owner" data-owner="' + t.id + '" hidden></div>';
      el.innerHTML = html;
      el.addEventListener('click', function () { inspectTile(t.id); });
      elBoard.appendChild(el);
    });
  }

  function renderAll() {
    elRoundChip.textContent = cfg.maxRounds > 0 ? ('Vòng ' + state.round + ' / ' + cfg.maxRounds) : ('Vòng ' + state.round);
    elJackpotChip.textContent = '🏦 Quỹ: ' + fmt(state.jackpot);

    var p = curPlayer();
    if (p) {
      elTurnDot.style.background = p.color;
      elTurnDot.style.color = p.color;
      elTurnName.textContent = state.gameOver ? 'Ván đấu kết thúc' : ('Lượt của ' + p.name + (p.inJail ? ' (Trong Tù)' : ''));
    }

    var humanTurn = p && !p.isAI && !p.bankrupt && !state.gameOver;
    elRollBtn.hidden = !humanTurn || (state.rolled && !state.extraRoll);
    elRollBtn.disabled = state.busy;
    elRollBtn.textContent = state.extraRoll ? '🎲 Tung thêm (Đôi!)' : '🎲 Tung xúc xắc';
    elBailBtn.hidden = !(humanTurn && p.inJail && !state.rolled && p.cash >= 50);
    elBailBtn.disabled = state.busy;
    elEndBtn.hidden = !(humanTurn && state.rolled && !state.extraRoll && elPrompt.hidden);
    elEndBtn.disabled = state.busy;

    // Tiles
    TILES.forEach(function (t) {
      var tileEl = elBoard.querySelector('[data-tile="' + t.id + '"]');
      var tokBox = elBoard.querySelector('[data-tokens="' + t.id + '"]');
      var ownBar = elBoard.querySelector('[data-owner="' + t.id + '"]');
      var hBox = elBoard.querySelector('[data-houses="' + t.id + '"]');
      var own = state.ownership[t.id];

      tileEl.classList.toggle('is-landed', t.id === state.lastLandedTile);
      tileEl.classList.toggle('is-mortgaged', Boolean(own && own.mortgaged));

      if (own) {
        ownBar.hidden = false;
        ownBar.style.background = state.players[own.ownerIdx].color;
      } else {
        ownBar.hidden = true;
      }

      if (hBox) {
        if (!own || own.houses === 0) hBox.textContent = '';
        else if (own.houses === 4) hBox.textContent = '🏨';
        else hBox.textContent = '🏠'.repeat(own.houses);
      }

      tokBox.innerHTML = '';
      state.players.forEach(function (pl) {
        if (!pl.bankrupt && pl.pos === t.id) {
          var tk = document.createElement('span');
          tk.className = 'tp-token';
          tk.style.background = pl.color;
          tk.style.color = '#0b0f19';
          tk.textContent = pl.badge;
          tokBox.appendChild(tk);
        }
      });
    });

    // Players list with live mood emoji expressions!
    var maxNet = Math.max.apply(null, state.players.map(function (pp, ii) { return pp.bankrupt ? -1 : calcNetWorth(ii); }));
    elPlayers.innerHTML = '';
    state.players.forEach(function (pl, idx) {
      var net = pl.bankrupt ? 0 : calcNetWorth(idx);
      var moodEmoji = pl.bankrupt ? '💀' : (pl.inJail ? '😭' : (pl.cash < 200 ? '😰' : (net === maxNet && maxNet > 1600 ? '🤑' : (idx === state.currentIdx ? '😎' : '😊'))));
      var card = document.createElement('div');
      card.className = 'tp-pcard' + (idx === state.currentIdx && !state.gameOver ? ' is-active' : '') + (pl.bankrupt ? ' is-bankrupt' : '');
      card.innerHTML =
        '<span class="tp-pbadge" style="background:' + pl.color + ';font-size:1rem;">' + moodEmoji + '</span>' +
        '<div class="tp-pinfo">' +
          '<div class="tp-pname">' + pl.name + (pl.inJail ? ' <span style="font-size:0.66rem;color:#fbbf24;">🔒</span>' : '') + (pl.bankrupt ? ' <span style="font-size:0.64rem;color:#fb7185;">(Phá sản)</span>' : '') + '</div>' +
          '<div class="tp-pmeta">Đất: ' + countProps(idx) + ' · TS: ' + fmt(net) + '</div>' +
        '</div>' +
        '<span class="tp-pcash">' + fmt(pl.cash) + '</span>';
      elPlayers.appendChild(card);
    });
  }

  function hidePrompt() {
    elPrompt.hidden = true;
    elPromptBtns.innerHTML = '';
  }

  function showPrompt(title, desc, buttons) {
    elPromptTitle.textContent = title;
    elPromptDesc.textContent = desc;
    elPromptBtns.innerHTML = '';
    buttons.forEach(function (b) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tp-btn' + (b.cls ? ' ' + b.cls : '');
      btn.textContent = b.label;
      btn.addEventListener('click', b.onClick);
      elPromptBtns.appendChild(btn);
    });
    elPrompt.hidden = false;
    renderAll();
  }

  function inspectTile(tileId) {
    var t = TILES[tileId];
    var own = state.ownership[tileId];
    var p = curPlayer();
    if (t.type !== 'prop' && t.type !== 'station') {
      showPrompt(t.icon + ' ' + t.name, t.type === 'go' ? 'Qua hoặc đáp ô này nhận +200k.' : (t.type === 'parking' ? 'Đáp vào đây nhận toàn bộ Quỹ Bãi Đỗ (' + fmt(state.jackpot) + ').' : 'Ô chức năng đặc biệt.'), [
        { label: 'Đóng', onClick: hidePrompt }
      ]);
      renderAll();
      return;
    }

    var btns = [];
    var desc = 'Giá mua: ' + fmt(t.price);
    if (own) {
      desc = 'Chủ: ' + state.players[own.ownerIdx].name + (own.mortgaged ? ' (Đang cầm cố)' : ' · Tiền thuê hiện tại: ' + fmt(calcRent(t)));
      if (p && !p.isAI && !state.busy && !state.gameOver && own.ownerIdx === state.currentIdx) {
        if (!own.mortgaged && t.type === 'prop' && own.houses < 4 && p.cash >= t.houseCost) {
          btns.push({
            label: (own.houses === 3 ? '🏨 Lên Khách sạn' : '🏠 Xây nhà') + ' (-' + fmt(t.houseCost) + ')',
            cls: 'tp-btn--primary',
            onClick: function () {
              p.cash -= t.houseCost;
              own.houses += 1;
              if (AudioFX && AudioFX.playMatch) AudioFX.playMatch(2);
              logMsg(p.name + ' nâng cấp ' + t.name + ' lên ' + (own.houses === 4 ? 'Khách sạn 🏨!' : own.houses + ' nhà 🏠.'));
              hidePrompt();
              renderAll();
            }
          });
        }
        if (own.houses > 0) {
          var refund = Math.round(t.houseCost * 0.5);
          btns.push({
            label: 'Bán 1 nhà (+' + fmt(refund) + ')',
            onClick: function () {
              own.houses -= 1;
              p.cash += refund;
              if (AudioFX) AudioFX.playClick();
              logMsg(p.name + ' bán 1 nhà tại ' + t.name + ' thu +' + fmt(refund) + '.');
              hidePrompt();
              renderAll();
            }
          });
        } else if (own.mortgaged) {
          var unm = Math.round(t.price * 0.55);
          if (p.cash >= unm) {
            btns.push({
              label: 'Chuộc đất (-' + fmt(unm) + ')',
              cls: 'tp-btn--warn',
              onClick: function () {
                p.cash -= unm;
                own.mortgaged = false;
                if (AudioFX) AudioFX.playClick();
                logMsg(p.name + ' đã chuộc lại ' + t.name + '.');
                hidePrompt();
                renderAll();
              }
            });
          }
        }
      }
    }
    btns.push({ label: 'Đóng', onClick: function () { hidePrompt(); renderAll(); } });
    showPrompt((t.icon || '🏙️') + ' ' + t.name, desc, btns);
  }

  // Emergency liquidation when short on cash
  function ensureCash(pIdx, needed) {
    var p = state.players[pIdx];
    while (p.cash < needed) {
      // 1. Sell house first
      var houseTid = Object.keys(state.ownership).find(function (tid) {
        return state.ownership[tid].ownerIdx === pIdx && state.ownership[tid].houses > 0;
      });
      if (houseTid !== undefined) {
        var t1 = TILES[Number(houseTid)];
        state.ownership[houseTid].houses -= 1;
        var r1 = Math.round(t1.houseCost * 0.5);
        p.cash += r1;
        logMsg(p.name + ' tự bán 1 nhà ở ' + t1.name + ' (+' + fmt(r1) + ') để trả nợ.');
        continue;
      }
      // 2. Mortgage cheapest property
      var propTid = Object.keys(state.ownership).find(function (tid) {
        return state.ownership[tid].ownerIdx === pIdx && !state.ownership[tid].mortgaged;
      });
      if (propTid !== undefined) {
        var t2 = TILES[Number(propTid)];
        state.ownership[propTid].mortgaged = true;
        var r2 = Math.round(t2.price * 0.5);
        p.cash += r2;
        logMsg(p.name + ' cầm cố ' + t2.name + ' (+' + fmt(r2) + ') để trả nợ.');
        continue;
      }
      // 3. Bankrupt!
      p.bankrupt = true;
      p.cash = 0;
      Object.keys(state.ownership).forEach(function (tid) {
        if (state.ownership[tid].ownerIdx === pIdx) delete state.ownership[tid];
      });
      logMsg('💥 ' + p.name + ' đã PHÁ SẢN! Toàn bộ đất trả về ngân hàng.');
      if (FX) { FX.slam('💥 ' + p.name.toUpperCase() + ' PHÁ SẢN!', 'danger'); FX.shake(elBoard); }
      if (AudioFX) AudioFX.playLose();
      return false;
    }
    return true;
  }

  function chargePlayer(pIdx, amount, toIdx, toJackpot) {
    var p = state.players[pIdx];
    var ok = ensureCash(pIdx, amount);
    if (!ok) return false;
    p.cash -= amount;
    if (toJackpot) state.jackpot += amount;
    if (toIdx !== null && toIdx !== undefined) state.players[toIdx].cash += amount;
    return true;
  }

  function animateMove(pIdx, steps, done) {
    var p = state.players[pIdx];
    var left = steps;
    function tick() {
      if (left <= 0) {
        state.lastLandedTile = p.pos;
        renderAll();
        done();
        return;
      }
      p.pos = (p.pos + 1) % 24;
      left--;
      if (p.pos === 0) {
        p.cash += 200;
        logMsg('🎉 ' + p.name + ' đi qua ô BẮT ĐẦU (+200k).');
        if (AudioFX && AudioFX.playMatch) AudioFX.playMatch(0);
      } else if (AudioFX) {
        AudioFX.playMove();
      }
      renderAll();
      setTimeout(tick, 145);
    }
    tick();
  }

  function finishTurnStep() {
    state.busy = false;
    if (checkGameOver()) return;

    var p = curPlayer();
    if (p.isAI) {
      // AI smartly upgrades properties it owns
      Object.keys(state.ownership).forEach(function (tid) {
        var own = state.ownership[tid];
        var t = TILES[Number(tid)];
        if (own.ownerIdx === state.currentIdx && t.type === 'prop' && !own.mortgaged && own.houses < 4 && p.cash > t.houseCost + 240) {
          p.cash -= t.houseCost;
          own.houses += 1;
          logMsg(p.name + ' nâng cấp ' + t.name + ' lên ' + (own.houses === 4 ? 'Khách sạn 🏨' : own.houses + ' nhà 🏠') + '.');
        }
      });
      renderAll();
      state.aiTimer = setTimeout(function () {
        state.aiTimer = null;
        if (state.extraRoll && !p.bankrupt && !p.inJail) {
          doRoll();
        } else {
          nextPlayer();
        }
      }, 650);
    } else {
      renderAll();
    }
  }

  function resolveLanding() {
    var pIdx = state.currentIdx;
    var p = state.players[pIdx];
    var tile = TILES[p.pos];

    if (tile.type === 'go') {
      logMsg(p.name + ' dừng ngay tại BẮT ĐẦU.');
      finishTurnStep();
      return;
    }

    if (tile.type === 'parking') {
      if (state.jackpot > 0) {
        var bonus = state.jackpot;
        p.cash += bonus;
        state.jackpot = 0;
        logMsg('🎉 ' + p.name + ' ôm trọn Quỹ Bãi Đỗ +' + fmt(bonus) + '!');
        if (FX) { FX.slam('🏦 JACKPOT +' + fmt(bonus) + '!', 'emerald'); FX.floatEmote('🤑', window.innerWidth / 2, window.innerHeight * 0.45, 5); FX.burstSparks(window.innerWidth / 2, window.innerHeight * 0.45, ['#fde047', '#34d399', '#fff'], 26); }
        if (AudioFX && AudioFX.playMatch) AudioFX.playMatch(3);
      } else {
        logMsg(p.name + ' nghỉ chân ở Bãi Đỗ.');
      }
      finishTurnStep();
      return;
    }

    if (tile.type === 'jail') {
      logMsg(p.name + ' ghé thăm trại giam.');
      finishTurnStep();
      return;
    }

    if (tile.type === 'gotojail') {
      p.pos = 6;
      p.inJail = true;
      p.jailTurns = 0;
      state.extraRoll = false;
      state.doublesStreak = 0;
      state.lastLandedTile = 6;
      logMsg('🚓 ' + p.name + ' bị đưa thẳng vào Tù!');
      if (FX) { FX.slam('🚓 VÀO TÙ RỒI!', 'danger'); FX.shake(elBoard); FX.floatEmote('😭', window.innerWidth / 2, window.innerHeight * 0.45, 3); }
      if (AudioFX) AudioFX.playLose();
      renderAll();
      finishTurnStep();
      return;
    }

    if (tile.type === 'tax') {
      logMsg('💸 ' + p.name + ' đóng thuế ' + fmt(tile.amount) + ' vào Quỹ.');
      chargePlayer(pIdx, tile.amount, null, true);
      finishTurnStep();
      return;
    }

    if (tile.type === 'chance' || tile.type === 'chest') {
      var deck = tile.type === 'chance' ? CHANCE_CARDS : CHEST_CARDS;
      var card = deck[(Math.random() * deck.length) | 0];
      logMsg((tile.type === 'chance' ? '❓ Cơ Hội: ' : '💎 Khí Vận: ') + card.text);
      if (card.cash) p.cash += card.cash;
      if (card.tax) chargePlayer(pIdx, card.tax, null, true);
      if (card.perProp) p.cash += countProps(pIdx) * card.perProp;
      if (card.perHouse) {
        var houses = 0;
        Object.keys(state.ownership).forEach(function (tid) {
          if (state.ownership[tid].ownerIdx === pIdx) houses += state.ownership[tid].houses;
        });
        if (houses > 0) chargePlayer(pIdx, houses * Math.abs(card.perHouse), null, true);
      }
      if (card.collectAll) {
        state.players.forEach(function (other, oi) {
          if (oi !== pIdx && !other.bankrupt) chargePlayer(oi, card.collectAll, pIdx, false);
        });
      }
      if (card.jail) {
        p.pos = 6; p.inJail = true; p.jailTurns = 0; state.extraRoll = false; state.lastLandedTile = 6;
      }
      if (card.moveTo !== undefined) {
        var prev = p.pos;
        p.pos = card.moveTo;
        state.lastLandedTile = p.pos;
        if (card.goBonus && (card.moveTo === 0 || card.moveTo < prev)) p.cash += 200;
        renderAll();
        if (card.moveTo !== 0) { resolveLanding(); return; }
      }
      finishTurnStep();
      return;
    }

    // Property or Station
    var own = state.ownership[tile.id];
    if (!own) {
      if (p.isAI) {
        if (p.cash >= tile.price + 110) {
          p.cash -= tile.price;
          state.ownership[tile.id] = { ownerIdx: pIdx, houses: 0, mortgaged: false };
          logMsg('🏙️ ' + p.name + ' mua ' + tile.name + ' với giá ' + fmt(tile.price) + '.');
          if (AudioFX && AudioFX.playMatch) AudioFX.playMatch(1);
        } else {
          logMsg(p.name + ' bỏ qua ' + tile.name + '.');
        }
        finishTurnStep();
      } else {
        if (p.cash < tile.price) {
          logMsg(p.name + ' không đủ tiền mua ' + tile.name + ' (' + fmt(tile.price) + ').');
          finishTurnStep();
        } else {
          state.busy = false;
          showPrompt(
            'Mua ' + tile.name + '?',
            'Giá: ' + fmt(tile.price) + (tile.type === 'prop' ? ' · Thuê gốc: ' + fmt(tile.rent) : ' · Ga/Bến'),
            [
              {
                label: 'Mua ngay (-' + fmt(tile.price) + ')',
                cls: 'tp-btn--primary',
                onClick: function () {
                  p.cash -= tile.price;
                  state.ownership[tile.id] = { ownerIdx: pIdx, houses: 0, mortgaged: false };
                  logMsg('🏙️ ' + p.name + ' đã mua ' + tile.name + '!');
                  if (AudioFX && AudioFX.playMatch) AudioFX.playMatch(1);
                  hidePrompt();
                  renderAll();
                }
              },
              { label: 'Bỏ qua', onClick: function () { hidePrompt(); renderAll(); } }
            ]
          );
        }
      }
      return;
    }

    if (own.ownerIdx === pIdx) {
      if (tile.type === 'prop' && !own.mortgaged && own.houses < 4 && !p.isAI && p.cash >= tile.houseCost) {
        state.busy = false;
        showPrompt(
          'Nâng cấp ' + tile.name + '?',
          'Hiện có ' + (own.houses === 0 ? 'đất trống' : own.houses + ' nhà') + ' · Nâng lên tốn ' + fmt(tile.houseCost),
          [
            {
              label: (own.houses === 3 ? '🏨 Khách sạn' : '🏠 Thêm nhà') + ' (-' + fmt(tile.houseCost) + ')',
              cls: 'tp-btn--primary',
              onClick: function () {
                p.cash -= tile.houseCost;
                own.houses += 1;
                if (AudioFX && AudioFX.playMatch) AudioFX.playMatch(2);
                logMsg(p.name + ' nâng cấp ' + tile.name + '!');
                hidePrompt();
                renderAll();
              }
            },
            { label: 'Để sau', onClick: function () { hidePrompt(); renderAll(); } }
          ]
        );
        return;
      }
      logMsg(p.name + ' về thăm đất nhà ' + tile.name + '.');
      finishTurnStep();
      return;
    }

    if (own.mortgaged) {
      logMsg(tile.name + ' đang cầm cố — miễn tiền thuê!');
      finishTurnStep();
      return;
    }

    var rent = calcRent(tile);
    var owner = state.players[own.ownerIdx];
    logMsg('💰 ' + p.name + ' trả tiền thuê ' + fmt(rent) + ' cho ' + owner.name + ' tại ' + tile.name + '.');
    chargePlayer(pIdx, rent, own.ownerIdx, false);
    if (AudioFX) AudioFX.playClick();
    finishTurnStep();
  }

  function doRoll() {
    if (state.busy || state.gameOver) return;
    var p = curPlayer();
    if (!p || p.bankrupt) { nextPlayer(); return; }

    hidePrompt();
    state.busy = true;
    state.rolled = true;
    state.extraRoll = false;
    elDie1.classList.remove('is-rolling');
    elDie2.classList.remove('is-rolling');
    void elDie1.offsetWidth;
    elDie1.classList.add('is-rolling');
    elDie2.classList.add('is-rolling');
    if (AudioFX) AudioFX.playClick();

    setTimeout(function () {
      var d1 = 1 + ((Math.random() * 6) | 0);
      var d2 = 1 + ((Math.random() * 6) | 0);
      elDie1.textContent = DICE_CHARS[d1];
      elDie2.textContent = DICE_CHARS[d2];
      var sum = d1 + d2;
      var isDouble = d1 === d2;

      if (p.inJail) {
        if (isDouble) {
          p.inJail = false; p.jailTurns = 0;
          logMsg('🔓 ' + p.name + ' tung đôi ' + d1 + '+' + d2 + ' thoát Tù!');
        } else {
          p.jailTurns++;
          if (p.jailTurns >= 3) {
            logMsg('🔓 ' + p.name + ' hết 3 lượt Tù, đóng 50k ra khỏi Tù.');
            chargePlayer(state.currentIdx, 50, null, true);
            p.inJail = false;
          } else {
            logMsg('🔒 ' + p.name + ' tung ' + d1 + '+' + d2 + ' chưa thoát Tù (lượt ' + p.jailTurns + '/3).');
            finishTurnStep();
            return;
          }
        }
      } else if (isDouble) {
        state.doublesStreak++;
        if (state.doublesStreak >= 3) {
          logMsg('🚓 ' + p.name + ' tung đôi 3 lần liên tiếp — vào Tù!');
          p.pos = 6; p.inJail = true; p.jailTurns = 0; state.doublesStreak = 0; state.lastLandedTile = 6;
          finishTurnStep();
          return;
        }
        state.extraRoll = true;
        logMsg('🎲 ' + p.name + ' tung ĐÔI ' + d1 + '+' + d2 + ' = ' + sum + ' (được tung tiếp!).');
      } else {
        state.doublesStreak = 0;
        logMsg('🎲 ' + p.name + ' tung ' + d1 + '+' + d2 + ' = ' + sum + '.');
      }

      animateMove(state.currentIdx, sum, resolveLanding);
    }, 360);
  }

  function nextPlayer() {
    hidePrompt();
    if (checkGameOver()) return;
    var safety = 0;
    do {
      state.currentIdx = (state.currentIdx + 1) % state.players.length;
      if (state.currentIdx === 0) state.round++;
      safety++;
    } while (state.players[state.currentIdx].bankrupt && safety < 10);

    if (cfg.maxRounds > 0 && state.round > cfg.maxRounds) {
      finishMatch();
      return;
    }

    state.rolled = false;
    state.extraRoll = false;
    state.doublesStreak = 0;
    state.busy = false;
    renderAll();

    var p = curPlayer();
    if (p && p.isAI && !state.gameOver) {
      state.aiTimer = setTimeout(function () {
        state.aiTimer = null;
        if (p.inJail && p.cash >= 220) {
          p.cash -= 50; state.jackpot += 50; p.inJail = false; p.jailTurns = 0;
          logMsg('🔓 ' + p.name + ' đóng 50k bảo lãnh ra Tù.');
        }
        doRoll();
      }, 650);
    }
  }

  function checkGameOver() {
    var alive = state.players.filter(function (p) { return !p.bankrupt; });
    if (alive.length <= 1) {
      finishMatch();
      return true;
    }
    return false;
  }

  function launchConfetti() {
    if (!elConfetti) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = window.innerWidth, h = window.innerHeight;
    elConfetti.width = w * dpr; elConfetti.height = h * dpr;
    var ctx = elConfetti.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var pal = ['#34d399', '#fde047', '#38bdf8', '#f472b6', '#ffffff'];
    var parts = [];
    for (var i = 0; i < 120; i++) {
      parts.push({ x: w * (i % 2 ? 0.25 : 0.75), y: h * 0.65, vx: (i % 2 ? 1 : -1) * (2.5 + Math.random() * 6), vy: -(9 + Math.random() * 7), sz: 5 + Math.random() * 6, a: Math.random() * 6, sp: (Math.random() - 0.5) * 0.25, col: pal[i % pal.length], life: 1 });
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

  function finishMatch() {
    state.gameOver = true;
    state.busy = false;
    if (state.aiTimer) { clearTimeout(state.aiTimer); state.aiTimer = null; }
    hidePrompt();

    var ranked = state.players.map(function (pl, i) {
      return { name: pl.name, color: pl.color, isAI: pl.isAI, net: pl.bankrupt ? 0 : calcNetWorth(i), bankrupt: pl.bankrupt };
    }).sort(function (a, b) { return b.net - a.net; });

    var winner = ranked[0];
    var humanWon = !winner.isAI;
    var bestHumanNet = Math.max.apply(null, ranked.filter(function (r) { return !r.isAI; }).map(function (r) { return r.net; }));

    if (Storage) {
      Storage.recordGameResult(GAME_ID, { won: humanWon, score: bestHumanNet });
    }
    if (humanWon) {
      if (AudioFX) AudioFX.playWin();
      launchConfetti();
    } else if (AudioFX) {
      AudioFX.playLose();
    }

    document.getElementById('tp-winner-title').textContent = '👑 ' + winner.name + ' chiến thắng!';
    document.getElementById('tp-winner-sub').textContent = 'Tổng tài sản: ' + fmt(winner.net);
    var elRank = document.getElementById('tp-ranking');
    elRank.innerHTML = '';
    ranked.forEach(function (r, idx) {
      var row = document.createElement('div');
      row.className = 'tp-rank-row';
      row.innerHTML = '<span><strong>#' + (idx + 1) + '</strong> <span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + r.color + ';margin:0 4px;"></span>' + r.name + '</span><strong class="font-mono-num" style="color:#6ee7b7;">' + (r.bankrupt ? 'Phá sản' : fmt(r.net)) + '</strong>';
      elRank.appendChild(row);
    });
    elOverlay.hidden = false;
    renderAll();
  }

  function startMatch() {
    if (state.aiTimer) { clearTimeout(state.aiTimer); state.aiTimer = null; }
    elOverlay.hidden = true;
    elSetup.hidden = true;
    elArena.hidden = false;

    state.players = LINEUPS[cfg.lineup].map(function (t) {
      return { name: t.name, isAI: t.isAI, color: t.color, badge: t.badge, pos: 0, cash: 1500, inJail: false, jailTurns: 0, bankrupt: false };
    });
    state.ownership = {};
    state.currentIdx = 0;
    state.round = 1;
    state.jackpot = 0;
    state.rolled = false;
    state.extraRoll = false;
    state.doublesStreak = 0;
    state.busy = false;
    state.gameOver = false;
    state.lastLandedTile = -1;
    elLog.innerHTML = '';
    hidePrompt();
    buildBoardDOM();
    logMsg('🎉 Bắt đầu ván đấu! Mỗi đại gia khởi đầu với 1.500k.');
    renderAll();
  }

  // Events
  document.querySelectorAll('#tp-lineup-group .tp-opt').forEach(function (b) {
    b.addEventListener('click', function () {
      cfg.lineup = b.getAttribute('data-lineup');
      document.querySelectorAll('#tp-lineup-group .tp-opt').forEach(function (x) { x.classList.toggle('is-active', x === b); });
      if (AudioFX) AudioFX.playClick();
    });
  });

  document.querySelectorAll('#tp-round-group .tp-opt').forEach(function (b) {
    b.addEventListener('click', function () {
      cfg.maxRounds = parseInt(b.getAttribute('data-rounds'), 10);
      document.querySelectorAll('#tp-round-group .tp-opt').forEach(function (x) { x.classList.toggle('is-active', x === b); });
      if (AudioFX) AudioFX.playClick();
    });
  });

  document.getElementById('tp-start-btn').addEventListener('click', function () { if (AudioFX) AudioFX.playClick(); startMatch(); });
  document.getElementById('tp-new-btn').addEventListener('click', function () {
    if (state.aiTimer) { clearTimeout(state.aiTimer); state.aiTimer = null; }
    elArena.hidden = true;
    elSetup.hidden = false;
    elOverlay.hidden = true;
  });
  elRollBtn.addEventListener('click', doRoll);
  elBailBtn.addEventListener('click', function () {
    var p = curPlayer();
    if (!p || !p.inJail || p.cash < 50 || state.busy) return;
    p.cash -= 50; state.jackpot += 50; p.inJail = false; p.jailTurns = 0;
    logMsg('🔓 ' + p.name + ' đóng 50k bảo lãnh ra khỏi Tù.');
    if (AudioFX) AudioFX.playClick();
    renderAll();
  });
  elEndBtn.addEventListener('click', function () { if (!state.busy && state.rolled && !state.extraRoll) nextPlayer(); });
  document.getElementById('tp-modal-close').addEventListener('click', function () { elOverlay.hidden = true; });
  document.getElementById('tp-modal-restart').addEventListener('click', startMatch);
  if (FX) FX.mountEmoteBar(document.getElementById('tp-emote-bar'));
})();
