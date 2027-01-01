/**
 * MIND ARENA — Shared Subpage Header Module
 * Tự động render thanh điều hướng phía trên cho các trang con trong games/<gameId>/:
 *  - Nút "← Quay lại Cổng Game"
 *  - Tên game hiện tại (kèm điểm nhấn màu riêng)
 *  - Điểm cao mini (tùy chọn khi truyền gameId)
 *  - Nút bật/tắt âm thanh đồng bộ với audio.js & storage.js
 *
 * Cách dùng đơn giản nhất trong trang con:
 *   <div id="mind-arena-header"
 *        data-game-id="caro"
 *        data-game-title="Cờ Caro AI"
 *        data-game-accent="#38bdf8"
 *        data-home-path="../../index.html"></div>
 *   <script src="../../shared/storage.js"></script>
 *   <script src="../../shared/audio.js"></script>
 *   <script src="../../shared/header.js"></script>
 */
(function (global) {
  'use strict';

  var SVG_SOUND_ON =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M11 5L6 9H2v6h4l5 4V5z"></path>' +
      '<path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>' +
      '<path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>' +
    '</svg>';

  var SVG_SOUND_OFF =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M11 5L6 9H2v6h4l5 4V5z"></path>' +
      '<line x1="23" y1="9" x2="17" y2="15"></line>' +
      '<line x1="17" y1="9" x2="23" y2="15"></line>' +
    '</svg>';

  var SVG_ARROW_LEFT =
    '<svg class="ma-back-btn__arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M19 12H5"></path>' +
      '<path d="M12 19l-7-7 7-7"></path>' +
    '</svg>';

  var SVG_TROPHY =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path>' +
      '<path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path>' +
      '<path d="M4 22h16"></path>' +
      '<path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"></path>' +
      '<path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"></path>' +
      '<path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path>' +
    '</svg>';

  function hexToRgbTuple(hex) {
    var clean = String(hex || '').replace('#', '').trim();
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '56, 189, 248';
    var num = parseInt(clean, 16);
    var r = (num >> 16) & 255;
    var g = (num >> 8) & 255;
    var b = num & 255;
    return r + ', ' + g + ', ' + b;
  }

  function formatNumber(val) {
    try {
      return Number(val || 0).toLocaleString('vi-VN');
    } catch (err) {
      return String(val || 0);
    }
  }

  function formatTime(totalSeconds) {
    var sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    var mins = Math.floor(sec / 60);
    var rem = sec % 60;
    return String(mins).padStart(2, '0') + ':' + String(rem).padStart(2, '0');
  }

  function formatStatValue(val, format) {
    var num = Number(val) || 0;
    if (num <= 0) return '—';
    if (format === 'time') return formatTime(num);
    if (format === 'streak') return formatNumber(num) + ' từ';
    return formatNumber(num);
  }

  function isMuted() {
    if (global.MindArenaAudio && typeof global.MindArenaAudio.isMuted === 'function') {
      return global.MindArenaAudio.isMuted();
    }
    if (global.MindArenaStorage && typeof global.MindArenaStorage.isMuted === 'function') {
      return global.MindArenaStorage.isMuted();
    }
    return false;
  }

  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderHeader(targetEl, config) {
    var opts = config || {};
    var title = opts.title || document.title.replace(/\s*[|·\-–—]\s*MIND ARENA.*$/i, '').trim() || 'Trò chơi';
    var gameId = opts.gameId || '';
    var accent = opts.accent || '#38bdf8';
    var accentRgb = hexToRgbTuple(accent);
    var homePath = opts.homePath || '../../index.html';
    var scoreFormat = opts.scoreFormat || 'number';
    var showStats = opts.showStats !== false && Boolean(gameId) && Boolean(global.MindArenaStorage);
    var hasOnline = Boolean(global.MindArenaOnline);

    var headerEl = document.createElement('header');
    headerEl.className = 'ma-sub-header';
    headerEl.setAttribute('role', 'banner');
    headerEl.style.setProperty('--ma-header-accent', accent);
    headerEl.style.setProperty('--ma-header-accent-rgb', accentRgb);

    var highScore = showStats ? global.MindArenaStorage.getHighScore(gameId) : 0;
    var statLabel = scoreFormat === 'time' ? 'Nhanh nhất' : 'Kỷ lục';
    var statHtml = showStats
      ? '<div class="ma-stat-badge" title="' + (scoreFormat === 'time' ? 'Thời gian hoàn thành nhanh nhất' : 'Điểm cao nhất của trò chơi này') + '">' +
          '<span style="color:' + escapeHtml(accent) + ';display:inline-flex">' + SVG_TROPHY + '</span>' +
          '<span class="ma-stat-badge__label">' + statLabel + '</span>' +
          '<strong class="font-mono-num" data-ma-highscore>' + escapeHtml(formatStatValue(highScore, scoreFormat)) + '</strong>' +
        '</div>'
      : '';

    headerEl.innerHTML =
      '<div class="ma-sub-header__inner">' +
        '<div class="ma-sub-header__left">' +
          '<a class="ma-back-btn" href="' + escapeHtml(homePath) + '" aria-label="Quay lại Cổng Game">' +
            SVG_ARROW_LEFT +
            '<span class="ma-back-btn__label-full">Quay lại Cổng Game</span>' +
            '<span class="ma-back-btn__label-short">Cổng Game</span>' +
          '</a>' +
        '</div>' +

        '<div class="ma-sub-header__center">' +
          '<span class="ma-sub-header__eyebrow">MIND ARENA</span>' +
          '<div class="ma-sub-header__title-wrap">' +
            '<span class="ma-sub-header__dot" aria-hidden="true"></span>' +
            '<h1 class="ma-sub-header__title">' + escapeHtml(title) + '</h1>' +
          '</div>' +
        '</div>' +

        '<div class="ma-sub-header__right">' +
          statHtml +
          (hasOnline
            ? '<button type="button" class="ma-profile-btn" data-ma-profile-btn title="Tài khoản / Biệt danh Online">' +
                '<span class="ma-avatar" data-ma-profile-avatar><span data-ma-profile-initials>M</span><span class="ma-avatar__dot" data-ma-profile-dot></span></span>' +
                '<span class="ma-profile-name" data-ma-profile-name>Hồ sơ</span>' +
              '</button>'
            : '') +
          '<button type="button" class="ma-sound-btn" data-ma-sound-toggle aria-label="Bật hoặc tắt âm thanh" aria-pressed="false">' +
            '<span data-ma-sound-icon style="display:inline-flex">' + SVG_SOUND_ON + '</span>' +
            '<span class="ma-sound-btn__label" data-ma-sound-label>Âm thanh</span>' +
          '</button>' +
        '</div>' +
      '</div>';

    var soundBtn = headerEl.querySelector('[data-ma-sound-toggle]');
    var soundIcon = headerEl.querySelector('[data-ma-sound-icon]');
    var soundLabel = headerEl.querySelector('[data-ma-sound-label]');
    var backLink = headerEl.querySelector('.ma-back-btn');
    var highScoreEl = headerEl.querySelector('[data-ma-highscore]');
    var profileBtn = headerEl.querySelector('[data-ma-profile-btn]');
    var profileAvatar = headerEl.querySelector('[data-ma-profile-avatar]');
    var profileInitials = headerEl.querySelector('[data-ma-profile-initials]');
    var profileDot = headerEl.querySelector('[data-ma-profile-dot]');
    var profileName = headerEl.querySelector('[data-ma-profile-name]');

    function syncProfileUI() {
      if (!profileBtn || !global.MindArenaOnline) return;
      var p = global.MindArenaOnline.getProfile();
      profileAvatar.style.background = p.avatarColor;
      profileInitials.textContent = p.initials;
      profileName.textContent = p.displayName;
      profileDot.classList.toggle('is-online', p.isOnline);
    }

    function syncSoundUI(muted) {
      soundBtn.classList.toggle('is-muted', muted);
      soundBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
      soundBtn.setAttribute('aria-label', muted ? 'Bật âm thanh' : 'Tắt âm thanh');
      soundBtn.title = muted ? 'Âm thanh đang tắt — nhấn để bật' : 'Âm thanh đang bật — nhấn để tắt';
      soundIcon.innerHTML = muted ? SVG_SOUND_OFF : SVG_SOUND_ON;
      if (soundLabel) {
        soundLabel.textContent = muted ? 'Đã tắt' : 'Âm thanh';
      }
    }

    function syncStatsUI() {
      if (!highScoreEl || !gameId || !global.MindArenaStorage) return;
      var latest = global.MindArenaStorage.getHighScore(gameId);
      highScoreEl.textContent = formatStatValue(latest, scoreFormat);
    }

    syncSoundUI(isMuted());
    syncProfileUI();

    if (profileBtn) {
      profileBtn.addEventListener('click', function () {
        if (global.MindArenaAudio && !isMuted()) global.MindArenaAudio.playClick();
        global.MindArenaOnline.openProfileModal();
      });
      global.addEventListener('mindarena:profilechange', syncProfileUI);
    }

    soundBtn.addEventListener('click', function () {
      if (global.MindArenaAudio && typeof global.MindArenaAudio.toggleMute === 'function') {
        syncSoundUI(global.MindArenaAudio.toggleMute());
      } else if (global.MindArenaStorage && typeof global.MindArenaStorage.setMuted === 'function') {
        syncSoundUI(global.MindArenaStorage.setMuted(!isMuted()));
      }
    });

    backLink.addEventListener('click', function (event) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
        return;
      }
      if (global.MindArenaAudio && typeof global.MindArenaAudio.playClick === 'function' && !isMuted()) {
        event.preventDefault();
        global.MindArenaAudio.playClick();
        setTimeout(function () {
          global.location.href = backLink.getAttribute('href');
        }, 85);
      }
    });

    global.addEventListener('mindarena:mutechange', function (event) {
      syncSoundUI(Boolean(event.detail && event.detail.muted));
    });

    if (showStats) {
      global.addEventListener('mindarena:statschange', syncStatsUI);
    }

    if (targetEl && targetEl.parentNode) {
      // Thay thế thẻ giữ chỗ để position: sticky hoạt động trực tiếp trong <body>
      targetEl.parentNode.replaceChild(headerEl, targetEl);
    } else if (document.body) {
      document.body.insertBefore(headerEl, document.body.firstChild);
    }

    return headerEl;
  }

  function readDatasetConfig(el) {
    if (!el) return null;
    return {
      gameId: el.getAttribute('data-game-id') || '',
      title: el.getAttribute('data-game-title') || '',
      accent: el.getAttribute('data-game-accent') || '#38bdf8',
      homePath: el.getAttribute('data-home-path') || '../../index.html',
      scoreFormat: el.getAttribute('data-score-format') || 'number',
      showStats: el.getAttribute('data-show-stats') !== 'false'
    };
  }

  var MindArenaHeader = {
    /** Khởi tạo thủ công thanh header với object cấu hình. */
    init: function (options) {
      var opts = options || {};
      var target = typeof opts.target === 'string'
        ? document.querySelector(opts.target)
        : (opts.target || document.getElementById('mind-arena-header'));
      return renderHeader(target, opts);
    }
  };

  function autoMount() {
    var existing = document.querySelector('.ma-sub-header');
    if (existing) return;

    var mountEl = document.getElementById('mind-arena-header');
    if (mountEl) {
      renderHeader(mountEl, readDatasetConfig(mountEl));
      return;
    }

    var scriptEl = document.querySelector('script[data-game-title], script[data-ma-header]');
    if (scriptEl) {
      renderHeader(null, readDatasetConfig(scriptEl));
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoMount);
  } else {
    autoMount();
  }

  global.MindArenaHeader = MindArenaHeader;
})(window);
