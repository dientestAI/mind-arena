/**
 * MIND ARENA — Ambient Visual FX Engine (shared/fx.js)
 * Tạo chiều sâu thị giác cao cấp, mượt 60fps trên cả PC và điện thoại:
 *  - Nền Canvas chòm sao / mạng nơ-ron phát sáng nhẹ tương tác với con trỏ chuột
 *  - Hiệu ứng nghiêng 3D (parallax tilt) + ánh kính lướt (specular sheen) trên thẻ game
 *  - Hiệu ứng gợn sáng (ripple) khi bấm nút CTA
 *  - Tự động tạm dừng khi ẩn tab và tôn trọng prefers-reduced-motion
 */
(function (global) {
  'use strict';

  var reducedMotion =
    global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer =
    global.matchMedia && global.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---------- 1. Live Cosmic Constellation & Dust Motes Canvas ---------- */
  function mountAmbientCanvas() {
    if (reducedMotion) return;
    if (document.getElementById('ma-fx-canvas')) return;

    var canvas = document.createElement('canvas');
    canvas.id = 'ma-fx-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText =
      'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;opacity:0.92;';
    document.body.insertBefore(canvas, document.body.firstChild);

    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var w = 0;
    var h = 0;
    var dpr = 1;
    var nodes = [];
    var rafId = null;
    var mouse = { x: -9999, y: -9999, active: false };
    var palette = [
      'rgba(56, 189, 248,',  // Sky Cyan
      'rgba(129, 140, 248,', // Indigo
      'rgba(168, 85, 247,',  // Neon Violet
      'rgba(236, 72, 153,',  // Magenta Pink
      'rgba(52, 211, 153,'   // Mint
    ];

    function resize() {
      dpr = Math.min(global.devicePixelRatio || 1, 1.75);
      w = global.innerWidth;
      h = global.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      var targetCount = w < 640 ? 24 : (w < 1100 ? 38 : 54);
      nodes = [];
      for (var i = 0; i < targetCount; i++) {
        var col = palette[i % palette.length];
        nodes.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.28,
          vy: (Math.random() - 0.5) * 0.26 - 0.04,
          r: 1.1 + Math.random() * 2.1,
          color: col,
          alpha: 0.25 + Math.random() * 0.45,
          pulse: Math.random() * Math.PI * 2,
          pulseSpeed: 0.012 + Math.random() * 0.02
        });
      }
    }

    function step() {
      ctx.clearRect(0, 0, w, h);
      var maxDist = w < 640 ? 96 : 138;
      var maxDistSq = maxDist * maxDist;

      // Update nodes
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        n.pulse += n.pulseSpeed;
        n.x += n.vx;
        n.y += n.vy;

        if (n.x < -20) n.x = w + 20;
        if (n.x > w + 20) n.x = -20;
        if (n.y < -20) n.y = h + 20;
        if (n.y > h + 20) n.y = -20;

        // Gentle magnetic drift toward pointer
        if (mouse.active) {
          var mdx = mouse.x - n.x;
          var mdy = mouse.y - n.y;
          var md2 = mdx * mdx + mdy * mdy;
          if (md2 < 28000 && md2 > 400) {
            n.x += mdx * 0.0022;
            n.y += mdy * 0.0022;
          }
        }
      }

      // Draw constellation links
      ctx.lineWidth = 0.8;
      for (var a = 0; a < nodes.length; a++) {
        var na = nodes[a];
        for (var b = a + 1; b < nodes.length; b++) {
          var nb = nodes[b];
          var dx = na.x - nb.x;
          var dy = na.y - nb.y;
          var d2 = dx * dx + dy * dy;
          if (d2 < maxDistSq) {
            var strength = (1 - d2 / maxDistSq) * 0.16;
            ctx.strokeStyle = 'rgba(148, 163, 255, ' + strength.toFixed(3) + ')';
            ctx.beginPath();
            ctx.moveTo(na.x, na.y);
            ctx.lineTo(nb.x, nb.y);
            ctx.stroke();
          }
        }

        // Link to cursor lightly
        if (mouse.active) {
          var cdx = na.x - mouse.x;
          var cdy = na.y - mouse.y;
          var cd2 = cdx * cdx + cdy * cdy;
          if (cd2 < 25000) {
            var cStrength = (1 - cd2 / 25000) * 0.3;
            ctx.strokeStyle = 'rgba(56, 189, 248, ' + cStrength.toFixed(3) + ')';
            ctx.beginPath();
            ctx.moveTo(na.x, na.y);
            ctx.lineTo(mouse.x, mouse.y);
            ctx.stroke();
          }
        }
      }

      // Draw glowing dust nodes
      for (var k = 0; k < nodes.length; k++) {
        var pt = nodes[k];
        var glow = pt.alpha + Math.sin(pt.pulse) * 0.14;
        ctx.fillStyle = pt.color + glow.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();

        if (pt.r > 2.2) {
          ctx.fillStyle = pt.color + (glow * 0.22).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.r * 3.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(step);
    }

    function start() {
      if (rafId === null && !document.hidden) {
        rafId = requestAnimationFrame(step);
      }
    }

    function stop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    if (finePointer) {
      document.addEventListener('pointermove', function (e) {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        mouse.active = true;
      }, { passive: true });
      document.addEventListener('pointerleave', function () {
        mouse.active = false;
      }, { passive: true });
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop();
      else start();
    });

    var resizeTimer = null;
    global.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 160);
    }, { passive: true });

    resize();
    start();
  }

  /* ---------- 2. Subtle 3D Card Tilt & Gloss Reflection ---------- */
  function attachCardTilt() {
    if (!finePointer || reducedMotion) return;
    var cards = document.querySelectorAll('.game-card');
    cards.forEach(function (card) {
      if (card.getAttribute('data-fx-tilt') === '1') return;
      card.setAttribute('data-fx-tilt', '1');

      card.addEventListener('pointermove', function (event) {
        var rect = card.getBoundingClientRect();
        var px = (event.clientX - rect.left) / rect.width;
        var py = (event.clientY - rect.top) / rect.height;
        var rx = (0.5 - py) * 7.5;
        var ry = (px - 0.5) * 8.5;

        card.style.setProperty('--spot-x', (event.clientX - rect.left) + 'px');
        card.style.setProperty('--spot-y', (event.clientY - rect.top) + 'px');
        card.style.setProperty('--tilt-x', rx.toFixed(2) + 'deg');
        card.style.setProperty('--tilt-y', ry.toFixed(2) + 'deg');
        card.classList.add('is-tilting');
      });

      card.addEventListener('pointerleave', function () {
        card.style.setProperty('--tilt-x', '0deg');
        card.style.setProperty('--tilt-y', '0deg');
        card.classList.remove('is-tilting');
      });
    });
  }

  /* ---------- 3. Tactile Glass Ripple on Buttons ---------- */
  function mountButtonRipples() {
    if (reducedMotion) return;
    document.addEventListener('pointerdown', function (event) {
      var btn = event.target.closest('.btn-play, .ma-btn--primary, .caro-btn--primary, .mem-restart-btn, .sdk-new-btn, .n2048-btn--primary, .nt-submit-btn');
      if (!btn || btn.disabled) return;
      var rect = btn.getBoundingClientRect();
      var size = Math.max(rect.width, rect.height) * 1.4;
      var ripple = document.createElement('span');
      ripple.className = 'ma-btn-ripple';
      ripple.style.width = size + 'px';
      ripple.style.height = size + 'px';
      ripple.style.left = (event.clientX - rect.left - size / 2) + 'px';
      ripple.style.top = (event.clientY - rect.top - size / 2) + 'px';
      if (getComputedStyle(btn).position === 'static') {
        btn.style.position = 'relative';
      }
      btn.style.overflow = 'hidden';
      btn.appendChild(ripple);
      setTimeout(function () {
        if (ripple.parentNode) ripple.parentNode.removeChild(ripple);
      }, 600);
    }, { passive: true });
  }

  function initFX() {
    mountAmbientCanvas();
    attachCardTilt();
    mountButtonRipples();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initFX);
  } else {
    initFX();
  }

  global.MindArenaFX = {
    refreshTilt: attachCardTilt
  };
})(window);
