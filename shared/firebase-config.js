/**
 * MIND ARENA — Cấu hình Firebase Realtime Database
 * Project ID: mind-arena-dientest (vùng Singapore asia-southeast1)
 *
 * Lưu ý bảo mật: apiKey/databaseURL của Firebase Web App là thông số public
 * phía client — quyền truy cập được bảo vệ bởi file database.rules.json.
 */
(function (global) {
  'use strict';

  var config = {
    apiKey: 'AIzaSyBAlg3FjvQNslhwQ308iU_q1q-ILAQDlSg',
    authDomain: 'mind-arena-dientest.firebaseapp.com',
    databaseURL: 'https://mind-arena-dientest-default-rtdb.asia-southeast1.firebasedatabase.app',
    projectId: 'mind-arena-dientest',
    storageBucket: 'mind-arena-dientest.firebasestorage.app',
    messagingSenderId: '268964100588',
    appId: '1:268964100588:web:525a5a3dd623ed0d3f28c9'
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
