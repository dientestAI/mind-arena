/**
 * MIND ARENA — Cấu hình Firebase Realtime Database
 * =========================================================================
 * Dán thông số firebaseConfig từ Firebase Console của bạn vào bên dưới.
 * Xem hướng dẫn chi tiết từng bước tại file FIREBASE_SETUP.md.
 *
 * Lưu ý bảo mật: apiKey/databaseURL của Firebase Web App là thông số public
 * phía client — quyền truy cập được bảo vệ bởi file database.rules.json.
 * Khi chưa điền thông số, toàn bộ 5 game vẫn chạy chế độ Chơi đơn / AI bình thường.
 */
(function (global) {
  'use strict';

  var config = {
    apiKey: '',
    authDomain: '',
    databaseURL: '',
    projectId: '',
    storageBucket: '',
    messagingSenderId: '',
    appId: ''
  };

  function isConfigured(cfg) {
    if (!cfg || typeof cfg !== 'object') return false;
    var required = ['apiKey', 'databaseURL', 'projectId', 'appId'];
    for (var i = 0; i < required.length; i++) {
      var val = String(cfg[required[i]] || '').trim();
      if (!val || /^YOUR_/i.test(val) || /^REPLACE_/i.test(val)) {
        return false;
      }
    }
    return /^https:\/\//.test(String(cfg.databaseURL).trim());
  }

  global.MIND_ARENA_FIREBASE_CONFIG = config;
  global.isMindArenaFirebaseConfigured = function () {
    return isConfigured(global.MIND_ARENA_FIREBASE_CONFIG);
  };
})(window);
