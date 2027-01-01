/**
 * MIND ARENA — Emotions, Mascots & Juice FX Module
 * API toàn cục: window.MindArenaFX
 *  - setMood(mascotEl, mood, faceEmoji, quote, durationMs, tone)
 *  - floatEmote(emoji, originX, originY)
 *  - burstSparks(x, y, colors, count)
 *  - slam(text, styleClass)
 *  - shake(el)
 *  - mountEmoteBar(containerEl, onReact)
 */
(function (global) {
  'use strict';

  var DEFAULT_EMOTES = [
    { e: '🔥', title: 'Cháy quá!',     say: 'Cháy hết mình!' },
    { e: '😎', title: 'Tự tin',        say: 'Quá ez luôn!' },
    { e: '😂', title: 'Cà khịa',       say: 'Cười xỉu haha!' },
    { e: '😱', title: 'Bất ngờ',       say: 'Ối dồi ôi!' },
    { e: '👏', title: 'Khen nước hay', say: 'Nước đi đỉnh!' },
    { e: '😭', title: 'Khóc ròng',     say: 'Đau tim quá!' }
  ];

  var bubbleTimers = new WeakMap();

  function setMood(mascotEl, mood, emoji, quote, durationMs, tone) {
    if (!mascotEl) return;
    var face = mascotEl.querySelector('.ma-mascot__face');
    if (face && emoji) face.textContent = emoji;

    mascotEl.classList.remove('mood-idle', 'mood-happy', 'mood-hype', 'mood-sad', 'mood-shock', 'mood-think');
    void mascotEl.offsetWidth;
    if (mood) mascotEl.classList.add('mood-' + mood);

    var bubble = mascotEl.querySelector('.ma-bubble');
    if (bubble && quote) {
      bubble.textContent = quote;
      bubble.classList.remove('is-danger', 'is-hype');
      if (tone === 'danger') bubble.classList.add('is-danger');
      else if (tone === 'hype') bubble.classList.add('is-hype');
      bubble.classList.add('is-visible');

      var prev = bubbleTimers.get(bubble);
      if (prev) clearTimeout(prev);
      bubbleTimers.set(bubble, setTimeout(function () {
        bubble.classList.remove('is-visible');
      }, durationMs || 2400));
    }
  }

  function floatEmote(emoji, originX, originY, count) {
    var n = count || 1;
    var baseX = typeof originX === 'number' ? originX : window.innerWidth * 0.5;
    var baseY = typeof originY === 'number' ? originY : window.innerHeight * 0.65;
    for (var i = 0; i < n; i++) {
      var el = document.createElement('span');
      el.className = 'ma-floating-emote';
      el.textContent = emoji;
      var jitterX = (Math.random() - 0.5) * (n > 1 ? 140 : 40);
      el.style.left = (baseX + jitterX) + 'px';
      el.style.top = (baseY + (Math.random() - 0.5) * 20) + 'px';
      el.style.setProperty('--drift', ((Math.random() - 0.5) * 110).toFixed(0) + 'px');
      el.style.setProperty('--r1', ((Math.random() - 0.5) * 28).toFixed(0) + 'deg');
      el.style.setProperty('--r2', ((Math.random() - 0.5) * 40).toFixed(0) + 'deg');
      el.style.animationDelay = (i * 0.08) + 's';
      document.body.appendChild(el);
      (function (node) {
        setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 1850);
      })(el);
    }
  }

  function burstSparks(x, y, colors, count) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var palette = colors || ['#fde047', '#fb923c', '#34d399', '#38bdf8', '#f472b6', '#ffffff'];
    var n = count || 16;
    for (var i = 0; i < n; i++) {
      var sp = document.createElement('span');
      sp.className = 'ma-spark';
      var ang = Math.random() * Math.PI * 2;
      var dist = 36 + Math.random() * 88;
      var col = palette[i % palette.length];
      sp.style.left = x + 'px';
      sp.style.top = y + 'px';
      sp.style.background = col;
      sp.style.boxShadow = '0 0 12px ' + col;
      sp.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
      sp.style.setProperty('--dy', (Math.sin(ang) * dist).toFixed(1) + 'px');
      document.body.appendChild(sp);
      (function (node) {
        setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 700);
      })(sp);
    }
  }

  var activeSlam = null;
  function slam(text, variant) {
    if (activeSlam && activeSlam.parentNode) activeSlam.parentNode.removeChild(activeSlam);
    var el = document.createElement('div');
    el.className = 'ma-slam-banner' + (variant ? ' is-' + variant : '');
    el.textContent = text;
    document.body.appendChild(el);
    activeSlam = el;
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
      if (activeSlam === el) activeSlam = null;
    }, 1400);
  }

  function shake(el) {
    if (!el) return;
    el.classList.remove('ma-shake');
    void el.offsetWidth;
    el.classList.add('ma-shake');
    setTimeout(function () { el.classList.remove('ma-shake'); }, 360);
  }

  function mountEmoteBar(containerEl, onReact) {
    if (!containerEl) return;
    containerEl.innerHTML = '';
    var bar = document.createElement('div');
    bar.className = 'ma-emote-bar';
    var lbl = document.createElement('span');
    lbl.className = 'ma-emote-bar__label';
    lbl.textContent = 'Cảm xúc';
    bar.appendChild(lbl);

    DEFAULT_EMOTES.forEach(function (item) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ma-emote-btn';
      btn.title = item.title;
      btn.setAttribute('aria-label', item.title);
      btn.textContent = item.e;
      btn.addEventListener('click', function () {
        var r = btn.getBoundingClientRect();
        floatEmote(item.e, r.left + r.width / 2, r.top, 3);
        if (global.MindArenaAudio) global.MindArenaAudio.playClick();
        if (typeof onReact === 'function') onReact(item);
      });
      bar.appendChild(btn);
    });
    containerEl.appendChild(bar);
  }

  global.MindArenaEmotions = {
    setMood: setMood,
    floatEmote: floatEmote,
    burstSparks: burstSparks,
    slam: slam,
    shake: shake,
    mountEmoteBar: mountEmoteBar
  };
})(window);
