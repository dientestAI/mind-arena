/**
 * MIND ARENA — Unified Online Multiplayer & Global Leaderboard Engine
 * Sử dụng Firebase Realtime Database (compat CDN v10.14.1 — không cần build tool).
 *
 * Tính năng:
 *  - Tài khoản/Biệt danh cố định + Màu avatar (Firebase Anonymous Auth + Google Sign-In tùy chọn)
 *  - Bảng xếp hạng toàn server (Top 20) cho cả 5 game (auto-sync từ MindArenaStorage)
 *  - Hệ thống phòng online (mã phòng 6 ký tự, link mời ?room=XXXXXX, phòng công khai, presence)
 *  - Đồng bộ thời gian server (serverTimeOffset) giúp timer đa thiết bị chuẩn xác
 *  - Hoạt động an toàn kể cả khi chưa cấu hình shared/firebase-config.js
 */
(function (global) {
  'use strict';

  var PROFILE_KEY = 'mind_arena_profile_v1';
  var FIREBASE_VERSION = '10.14.1';
  var CDN_BASE = 'https://www.gstatic.com/firebasejs/' + FIREBASE_VERSION + '/';
  var CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  var AVATAR_COLORS = [
    '#22d3ee', '#38bdf8', '#818cf8', '#a855f7',
    '#ec4899', '#fb7185', '#fb923c', '#fbbf24',
    '#34d399', '#a3e635'
  ];

  var GAME_META = {
    caro:   { label: 'Cờ Caro AI',        mode: 'max', unit: 'điểm', maxPlayers: 2, accent: '#22d3ee', path: 'games/caro/index.html' },
    '2048': { label: '2048 Neon',         mode: 'max', unit: 'điểm', maxPlayers: 6, accent: '#a855f7', path: 'games/2048/index.html' },
    memory: { label: 'Lật Thẻ 3D',        mode: 'min', unit: 'giây', maxPlayers: 6, accent: '#34d399', path: 'games/memory/index.html' },
    sudoku: { label: 'Sudoku Zen',        mode: 'max', unit: 'điểm', maxPlayers: 6, accent: '#f59e0b', path: 'games/sudoku/index.html' },
    noitu:  { label: 'Nối Từ Tiếng Việt', mode: 'max', unit: 'từ',   maxPlayers: 6, accent: '#ec4899', path: 'games/noitu/index.html' }
  };

  var sdkPromise = null;
  var initPromise = null;
  var app = null;
  var auth = null;
  var db = null;
  var currentUser = null;
  var serverTimeOffset = 0;

  var profile = loadLocalProfile();

  // ---------- Helpers ----------
  function loadLocalProfile() {
    var fallback = {
      displayName: 'Người chơi ' + Math.floor(100 + Math.random() * 899),
      avatarColor: AVATAR_COLORS[(Math.random() * AVATAR_COLORS.length) | 0],
      provider: 'anonymous',
      uid: ''
    };
    try {
      var raw = global.localStorage.getItem(PROFILE_KEY);
      if (!raw) {
        global.localStorage.setItem(PROFILE_KEY, JSON.stringify(fallback));
        return fallback;
      }
      var parsed = JSON.parse(raw);
      return {
        displayName: sanitizeName(parsed.displayName) || fallback.displayName,
        avatarColor: typeof parsed.avatarColor === 'string' ? parsed.avatarColor : fallback.avatarColor,
        provider: typeof parsed.provider === 'string' ? parsed.provider : 'anonymous',
        uid: typeof parsed.uid === 'string' ? parsed.uid : ''
      };
    } catch (err) {
      return fallback;
    }
  }

  function saveLocalProfile(next) {
    profile = {
      displayName: sanitizeName(next.displayName) || profile.displayName,
      avatarColor: next.avatarColor || profile.avatarColor,
      provider: next.provider || profile.provider,
      uid: next.uid !== undefined ? next.uid : profile.uid
    };
    try {
      global.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    } catch (err) {
      // Ignore
    }
    emit('mindarena:profilechange', { profile: getProfileSnapshot() });
    return getProfileSnapshot();
  }

  function sanitizeName(name) {
    return String(name || '')
      .normalize('NFC')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 24);
  }

  function getProfileSnapshot() {
    return {
      displayName: profile.displayName,
      avatarColor: profile.avatarColor,
      provider: profile.provider,
      uid: currentUser ? currentUser.uid : profile.uid,
      initials: getInitials(profile.displayName),
      isOnline: Boolean(db && currentUser)
    };
  }

  function getInitials(name) {
    var parts = String(name || 'M').trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return String(name || 'M').slice(0, 2).toUpperCase();
  }

  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function emit(name, detail) {
    try {
      global.dispatchEvent(new CustomEvent(name, { detail: detail }));
    } catch (err) {
      // Ignore
    }
  }

  function generateRoomCode() {
    var out = '';
    for (var i = 0; i < 6; i++) {
      out += CODE_ALPHABET[(Math.random() * CODE_ALPHABET.length) | 0];
    }
    return out;
  }

  function isConfigured() {
    return typeof global.isMindArenaFirebaseConfigured === 'function'
      ? global.isMindArenaFirebaseConfigured()
      : false;
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[src="' + src + '"]');
      if (existing) {
        if (existing.getAttribute('data-loaded') === 'true') return resolve();
        existing.addEventListener('load', resolve);
        existing.addEventListener('error', reject);
        return;
      }
      var s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.addEventListener('load', function () {
        s.setAttribute('data-loaded', 'true');
        resolve();
      });
      s.addEventListener('error', function () {
        reject(new Error('Không thể tải Firebase SDK: ' + src));
      });
      document.head.appendChild(s);
    });
  }

  function ensureFirebaseSDK() {
    if (global.firebase && global.firebase.database && global.firebase.auth) {
      return Promise.resolve();
    }
    if (sdkPromise) return sdkPromise;

    sdkPromise = loadScript(CDN_BASE + 'firebase-app-compat.js')
      .then(function () { return loadScript(CDN_BASE + 'firebase-auth-compat.js'); })
      .then(function () { return loadScript(CDN_BASE + 'firebase-database-compat.js'); });
    return sdkPromise;
  }

  function init() {
    if (!isConfigured()) {
      return Promise.resolve(false);
    }
    if (initPromise) return initPromise;

    initPromise = ensureFirebaseSDK()
      .then(function () {
        var cfg = global.MIND_ARENA_FIREBASE_CONFIG;
        app = global.firebase.apps && global.firebase.apps.length
          ? global.firebase.app()
          : global.firebase.initializeApp(cfg);
        auth = global.firebase.auth();
        db = global.firebase.database();

        // Theo dõi độ lệch thời gian server
        db.ref('.info/serverTimeOffset').on('value', function (snap) {
          serverTimeOffset = Number(snap.val()) || 0;
        });

        return new Promise(function (resolve) {
          var settled = false;
          var unsub = auth.onAuthStateChanged(function (user) {
            if (user) {
              currentUser = user;
              saveLocalProfile({
                uid: user.uid,
                provider: user.isAnonymous ? 'anonymous' : 'google',
                displayName: (!user.isAnonymous && user.displayName && profile.provider !== 'google')
                  ? sanitizeName(user.displayName)
                  : profile.displayName
              });
              syncProfileToServer();
              if (!settled) {
                settled = true;
                resolve(true);
              }
              return;
            }
            auth.signInAnonymously().catch(function () {
              if (!settled) {
                settled = true;
                resolve(false);
              }
            });
          });
          setTimeout(function () {
            if (!settled) {
              settled = true;
              resolve(Boolean(currentUser));
              if (typeof unsub === 'function' && currentUser) unsub();
            }
          }, 8000);
        });
      })
      .catch(function (err) {
        initPromise = null;
        console.warn('[MindArenaOnline] Init error:', err);
        return false;
      });

    return initPromise;
  }

  function serverNow() {
    return Date.now() + serverTimeOffset;
  }

  function syncProfileToServer() {
    if (!db || !currentUser) return Promise.resolve();
    return db.ref('users/' + currentUser.uid).update({
      displayName: profile.displayName,
      avatarColor: profile.avatarColor,
      provider: profile.provider,
      updatedAt: global.firebase.database.ServerValue.TIMESTAMP
    }).catch(function () {});
  }

  function updateProfile(patch) {
    var nextName = patch.displayName !== undefined ? sanitizeName(patch.displayName) : profile.displayName;
    if (!nextName || nextName.length < 2) {
      return Promise.reject(new Error('Biệt danh cần ít nhất 2 ký tự.'));
    }
    var nextColor = patch.avatarColor || profile.avatarColor;
    var snap = saveLocalProfile({ displayName: nextName, avatarColor: nextColor });

    if (db && currentUser) {
      return syncProfileToServer().then(function () {
        // Cập nhật tên hiển thị trên các mục leaderboard của chính user
        var gameIds = Object.keys(GAME_META);
        var tasks = gameIds.map(function (gid) {
          var ref = db.ref('leaderboard/' + gid + '/' + currentUser.uid);
          return ref.once('value').then(function (s) {
            if (s.exists()) {
              return ref.update({
                displayName: snap.displayName,
                avatarColor: snap.avatarColor
              });
            }
          }).catch(function () {});
        });
        return Promise.all(tasks).then(function () { return snap; });
      });
    }
    return Promise.resolve(snap);
  }

  function signInWithGoogle() {
    return init().then(function (ok) {
      if (!ok || !auth) throw new Error('Chưa cấu hình Firebase. Xem FIREBASE_SETUP.md.');
      var provider = new global.firebase.auth.GoogleAuthProvider();
      return auth.signInWithPopup(provider).then(function (cred) {
        var u = cred.user;
        currentUser = u;
        saveLocalProfile({
          uid: u.uid,
          provider: 'google',
          displayName: sanitizeName(u.displayName || profile.displayName)
        });
        return syncProfileToServer().then(function () {
          return syncAllLocalStats();
        }).then(function () {
          return getProfileSnapshot();
        });
      });
    });
  }

  function signOutToAnonymous() {
    if (!auth) return Promise.resolve();
    return auth.signOut().then(function () {
      return auth.signInAnonymously();
    }).then(function (cred) {
      currentUser = cred.user;
      saveLocalProfile({ uid: currentUser.uid, provider: 'anonymous' });
      return getProfileSnapshot();
    });
  }

  // ---------- Global Leaderboard ----------
  function submitScore(gameId, score, options) {
    var meta = GAME_META[gameId];
    if (!meta) return Promise.resolve(false);
    var numScore = Number(score);
    if (!Number.isFinite(numScore) || numScore <= 0) return Promise.resolve(false);

    return init().then(function (ok) {
      if (!ok || !db || !currentUser) return false;
      var ref = db.ref('leaderboard/' + gameId + '/' + currentUser.uid);
      var wins = (options && options.wins !== undefined)
        ? Number(options.wins)
        : (global.MindArenaStorage ? global.MindArenaStorage.getWins(gameId) : 0);

      return ref.once('value').then(function (snap) {
        var existing = snap.val();
        var shouldUpdate = !existing;
        var nextScore = numScore;
        var nextWins = Math.max(wins, existing ? (Number(existing.wins) || 0) : 0);

        if (existing) {
          var prevScore = Number(existing.score) || 0;
          if (meta.mode === 'min') {
            if (prevScore === 0 || numScore < prevScore) {
              shouldUpdate = true;
              nextScore = numScore;
            } else {
              nextScore = prevScore;
            }
          } else {
            if (numScore > prevScore) {
              shouldUpdate = true;
              nextScore = numScore;
            } else {
              nextScore = prevScore;
            }
          }
          if (nextWins > (Number(existing.wins) || 0)) shouldUpdate = true;
        }

        if (!shouldUpdate) return false;

        return ref.set({
          displayName: profile.displayName,
          avatarColor: profile.avatarColor,
          score: nextScore,
          wins: nextWins,
          updatedAt: global.firebase.database.ServerValue.TIMESTAMP
        }).then(function () { return true; });
      }).catch(function () {
        return false;
      });
    });
  }

  function syncAllLocalStats() {
    if (!global.MindArenaStorage) return Promise.resolve();
    var all = global.MindArenaStorage.getAllStats();
    var tasks = Object.keys(GAME_META).map(function (gid) {
      var st = all.games[gid];
      if (!st || st.highScore <= 0) return Promise.resolve();
      return submitScore(gid, st.highScore, { wins: st.wins });
    });
    return Promise.all(tasks);
  }

  function subscribeLeaderboard(gameId, limit, callback) {
    var meta = GAME_META[gameId];
    var max = limit || 20;
    var unsubFn = null;
    var cancelled = false;

    init().then(function (ok) {
      if (cancelled) return;
      if (!ok || !db || !meta) {
        callback([], { configured: isConfigured(), online: false });
        return;
      }

      var baseRef = db.ref('leaderboard/' + gameId).orderByChild('score');
      var query = meta.mode === 'min' ? baseRef.limitToFirst(max) : baseRef.limitToLast(max);

      var handler = function (snap) {
        var rows = [];
        snap.forEach(function (child) {
          var v = child.val();
          if (!v || !(Number(v.score) > 0)) return;
          rows.push({
            uid: child.key,
            displayName: v.displayName || 'Ẩn danh',
            avatarColor: v.avatarColor || '#38bdf8',
            score: Number(v.score) || 0,
            wins: Number(v.wins) || 0,
            isMe: currentUser && child.key === currentUser.uid
          });
        });
        rows.sort(function (a, b) {
          return meta.mode === 'min' ? (a.score - b.score) : (b.score - a.score);
        });
        callback(rows, { configured: true, online: true });
      };

      query.on('value', handler, function () {
        callback([], { configured: true, online: false });
      });

      unsubFn = function () { query.off('value', handler); };
    });

    return function () {
      cancelled = true;
      if (unsubFn) unsubFn();
    };
  }

  // ---------- Realtime Rooms Engine ----------
  function createRoom(options) {
    var opts = options || {};
    var gameId = opts.gameId || 'caro';
    var metaDef = GAME_META[gameId];
    var maxPlayers = opts.maxPlayers || (metaDef ? metaDef.maxPlayers : 2);
    var isPublic = opts.isPublic !== false;

    return init().then(function (ok) {
      if (!ok || !db || !currentUser) {
        throw new Error('Chưa cấu hình Firebase. Xem FIREBASE_SETUP.md để bật chế độ Online.');
      }

      var code = generateRoomCode();
      var roomRef = db.ref('rooms/' + code);
      var myPlayer = Object.assign({
        uid: currentUser.uid,
        name: profile.displayName,
        avatarColor: profile.avatarColor,
        ready: true,
        online: true,
        score: 0,
        progress: 0,
        status: 'ready',
        joinedAt: global.firebase.database.ServerValue.TIMESTAMP
      }, opts.playerData || {});

      var roomData = {
        code: code,
        gameId: gameId,
        hostUid: currentUser.uid,
        hostName: profile.displayName,
        status: 'waiting',
        isPublic: isPublic,
        maxPlayers: maxPlayers,
        meta: opts.meta || {},
        state: opts.initialState || {},
        createdAt: global.firebase.database.ServerValue.TIMESTAMP,
        players: {}
      };
      roomData.players[currentUser.uid] = myPlayer;

      return roomRef.set(roomData).then(function () {
        roomRef.child('players/' + currentUser.uid + '/online').onDisconnect().set(false);
        if (isPublic) {
          return db.ref('publicRooms/' + code).set({
            code: code,
            gameId: gameId,
            hostUid: currentUser.uid,
            hostName: profile.displayName,
            maxPlayers: maxPlayers,
            playerCount: 1,
            status: 'waiting',
            label: (opts.meta && opts.meta.label) ? opts.meta.label : '',
            createdAt: global.firebase.database.ServerValue.TIMESTAMP
          }).then(function () { return code; });
        }
        return code;
      });
    });
  }

  function joinRoom(rawCode, extraPlayerData) {
    var code = String(rawCode || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      return Promise.reject(new Error('Mã phòng phải gồm đúng 6 ký tự.'));
    }

    return init().then(function (ok) {
      if (!ok || !db || !currentUser) {
        throw new Error('Chưa cấu hình Firebase. Xem FIREBASE_SETUP.md để bật chế độ Online.');
      }

      var roomRef = db.ref('rooms/' + code);
      return roomRef.once('value').then(function (snap) {
        if (!snap.exists()) throw new Error('Không tìm thấy phòng ' + code + '.');
        var room = snap.val();
        var players = room.players || {};
        var count = Object.keys(players).length;
        var alreadyIn = Boolean(players[currentUser.uid]);

        if (!alreadyIn && count >= (room.maxPlayers || 2)) {
          throw new Error('Phòng ' + code + ' đã đầy.');
        }

        var myPlayerRef = roomRef.child('players/' + currentUser.uid);
        var myData = Object.assign({
          uid: currentUser.uid,
          name: profile.displayName,
          avatarColor: profile.avatarColor,
          ready: true,
          online: true,
          score: 0,
          progress: 0,
          status: room.status === 'playing' ? 'playing' : 'ready',
          joinedAt: global.firebase.database.ServerValue.TIMESTAMP
        }, alreadyIn ? { online: true, name: profile.displayName, avatarColor: profile.avatarColor } : (extraPlayerData || {}));

        return myPlayerRef.update(myData).then(function () {
          myPlayerRef.child('online').onDisconnect().set(false);
          if (room.isPublic) {
            var nextCount = alreadyIn ? count : count + 1;
            db.ref('publicRooms/' + code).update({ playerCount: nextCount }).catch(function () {});
          }
          return { code: code, room: room };
        });
      });
    });
  }

  function leaveRoom(code) {
    if (!code || !db || !currentUser) return Promise.resolve();
    var roomRef = db.ref('rooms/' + code);
    return roomRef.once('value').then(function (snap) {
      if (!snap.exists()) return;
      var room = snap.val();
      var players = Object.assign({}, room.players || {});
      delete players[currentUser.uid];
      var remainingUids = Object.keys(players);

      if (remainingUids.length === 0) {
        return Promise.all([
          roomRef.remove().catch(function () {}),
          db.ref('publicRooms/' + code).remove().catch(function () {})
        ]);
      }

      var ops = [roomRef.child('players/' + currentUser.uid).remove().catch(function () {})];
      if (room.hostUid === currentUser.uid) {
        var newHost = remainingUids[0];
        ops.push(roomRef.update({ hostUid: newHost, hostName: players[newHost].name || 'Chủ phòng' }).catch(function () {}));
        if (room.isPublic) {
          ops.push(db.ref('publicRooms/' + code).update({
            hostUid: newHost,
            hostName: players[newHost].name || 'Chủ phòng',
            playerCount: remainingUids.length
          }).catch(function () {}));
        }
      } else if (room.isPublic) {
        ops.push(db.ref('publicRooms/' + code).update({ playerCount: remainingUids.length }).catch(function () {}));
      }
      return Promise.all(ops);
    }).catch(function () {});
  }

  function subscribeRoom(code, callback) {
    var unsubFn = null;
    var cancelled = false;
    init().then(function (ok) {
      if (cancelled || !ok || !db) return;
      var ref = db.ref('rooms/' + code);
      var handler = function (snap) {
        callback(snap.exists() ? snap.val() : null);
      };
      ref.on('value', handler);
      unsubFn = function () { ref.off('value', handler); };
    });
    return function () {
      cancelled = true;
      if (unsubFn) unsubFn();
    };
  }

  function subscribePublicRooms(gameIdFilter, callback) {
    var unsubFn = null;
    var cancelled = false;
    init().then(function (ok) {
      if (cancelled) return;
      if (!ok || !db) {
        callback([], { configured: isConfigured(), online: false });
        return;
      }
      var ref = db.ref('publicRooms').orderByChild('createdAt').limitToLast(40);
      var handler = function (snap) {
        var rooms = [];
        snap.forEach(function (child) {
          var r = child.val();
          if (!r || !r.code) return;
          if (gameIdFilter && gameIdFilter !== 'all' && r.gameId !== gameIdFilter) return;
          if (r.status === 'finished') return;
          rooms.push(r);
        });
        rooms.sort(function (a, b) {
          return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0);
        });
        callback(rooms, { configured: true, online: true });
      };
      ref.on('value', handler, function () {
        callback([], { configured: true, online: false });
      });
      unsubFn = function () { ref.off('value', handler); };
    });
    return function () {
      cancelled = true;
      if (unsubFn) unsubFn();
    };
  }

  function updateRoomMeta(code, patch) {
    if (!db || !code) return Promise.resolve();
    var p = db.ref('rooms/' + code).update(patch);
    if (patch.status) {
      db.ref('publicRooms/' + code).once('value').then(function (s) {
        if (s.exists()) {
          db.ref('publicRooms/' + code).update({ status: patch.status }).catch(function () {});
        }
      }).catch(function () {});
    }
    return p;
  }

  function updateRoomState(code, statePatch) {
    if (!db || !code) return Promise.resolve();
    return db.ref('rooms/' + code + '/state').update(statePatch);
  }

  function setRoomState(code, fullState) {
    if (!db || !code) return Promise.resolve();
    return db.ref('rooms/' + code + '/state').set(fullState);
  }

  function updatePlayer(code, patch) {
    if (!db || !code || !currentUser) return Promise.resolve();
    return db.ref('rooms/' + code + '/players/' + currentUser.uid).update(patch);
  }

  function getRoomFromUrl() {
    try {
      var params = new URLSearchParams(global.location.search);
      var code = params.get('room');
      return code ? code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) : '';
    } catch (err) {
      return '';
    }
  }

  function buildInviteUrl(code, gamePathOverride) {
    var base = global.location.origin + global.location.pathname;
    if (gamePathOverride) {
      var dir = global.location.pathname.replace(/[^/]*$/, '');
      base = global.location.origin + dir + gamePathOverride;
    }
    return base + '?room=' + encodeURIComponent(code);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () {
        return legacyCopy(text);
      });
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (err) {
      return false;
    }
  }

  // ---------- Reusable Modals (Profile, Firebase Setup, Room Lobby) ----------
  function ensureModalRoot() {
    var existing = document.getElementById('ma-online-modal-root');
    if (existing) return existing;
    var root = document.createElement('div');
    root.id = 'ma-online-modal-root';
    document.body.appendChild(root);
    return root;
  }

  function closeModal() {
    var root = document.getElementById('ma-online-modal-root');
    if (root) root.innerHTML = '';
  }

  function openSetupModal() {
    var root = ensureModalRoot();
    root.innerHTML =
      '<div class="ma-online-overlay" data-ma-close>' +
        '<div class="ma-online-modal" role="dialog" aria-modal="true">' +
          '<div class="ma-online-modal__head">' +
            '<h2 class="ma-online-modal__title">Chưa cấu hình Firebase</h2>' +
            '<button type="button" class="ma-close-btn" data-ma-close aria-label="Đóng">✕</button>' +
          '</div>' +
          '<p style="font-size:0.88rem;color:#cbd5e1;line-height:1.55;margin:0 0 0.85rem;">' +
            'Hệ thống <strong>Phòng Online</strong> và <strong>Bảng Xếp Hạng Toàn Server</strong> đã sẵn sàng 100%. ' +
            'Bạn chỉ cần tạo 1 project Firebase miễn phí (khoảng 5 phút) và dán thông số vào file ' +
            '<code style="background:rgba(15,23,42,0.9);padding:0.15rem 0.4rem;border-radius:6px;color:#67e8f9;">shared/firebase-config.js</code>.' +
          '</p>' +
          '<ol style="font-size:0.82rem;color:#94a3b8;line-height:1.65;padding-left:1.2rem;margin:0 0 1.1rem;">' +
            '<li>Tạo project miễn phí tại <strong>console.firebase.google.com</strong></li>' +
            '<li>Bật <strong>Authentication → Anonymous</strong> (tùy chọn Google)</li>' +
            '<li>Tạo <strong>Realtime Database</strong> (chọn Singapore) &amp; dán file <code style="color:#fde68a;">database.rules.json</code></li>' +
            '<li>Dán <code>firebaseConfig</code> vào <code style="color:#67e8f9;">shared/firebase-config.js</code> rồi đẩy lên GitHub</li>' +
          '</ol>' +
          '<div style="display:flex;gap:0.55rem;justify-content:flex-end;">' +
            '<button type="button" class="ma-btn ma-btn--primary" data-ma-close>Đã hiểu</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    root.querySelectorAll('[data-ma-close]').forEach(function (el) {
      el.addEventListener('click', function (e) {
        if (e.target === el || el.classList.contains('ma-close-btn') || el.classList.contains('ma-btn')) {
          closeModal();
        }
      });
    });
  }

  function openProfileModal() {
    var root = ensureModalRoot();
    var snap = getProfileSnapshot();
    var selectedColor = snap.avatarColor;
    var configured = isConfigured();

    var swatchesHtml = AVATAR_COLORS.map(function (c) {
      return '<button type="button" class="ma-color-swatch' + (c === selectedColor ? ' is-selected' : '') + '"' +
        ' data-color="' + c + '" style="background:' + c + ';color:' + c + ';" aria-label="Chọn màu ' + c + '"></button>';
    }).join('');

    root.innerHTML =
      '<div class="ma-online-overlay" data-ma-backdrop>' +
        '<div class="ma-online-modal" role="dialog" aria-modal="true">' +
          '<div class="ma-online-modal__head">' +
            '<h2 class="ma-online-modal__title">Hồ sơ người chơi</h2>' +
            '<button type="button" class="ma-close-btn" data-ma-close aria-label="Đóng">✕</button>' +
          '</div>' +

          '<div style="display:flex;align-items:center;gap:0.85rem;margin-bottom:1.1rem;padding:0.78rem;border-radius:16px;background:rgba(7,11,22,0.62);border:1px solid rgba(148,163,184,0.14);">' +
            '<div id="ma-prof-preview" class="ma-avatar ma-avatar--lg" style="background:' + escapeHtml(selectedColor) + ';">' +
              '<span id="ma-prof-initials">' + escapeHtml(snap.initials) + '</span>' +
              '<span class="ma-avatar__dot' + (snap.isOnline ? ' is-online' : '') + '"></span>' +
            '</div>' +
            '<div style="min-width:0;flex:1;">' +
              '<strong style="display:block;font-size:1rem;color:#f8fafc;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" id="ma-prof-name-preview">' + escapeHtml(snap.displayName) + '</strong>' +
              '<span class="ma-status-pill' + (configured ? '' : ' is-warn') + '" style="margin-top:0.25rem;">' +
                (snap.provider === 'google' ? 'Đã liên kết Google' : (configured ? 'Tài khoản Online (ẩn danh)' : 'Lưu cục bộ · Chưa bật Firebase')) +
              '</span>' +
            '</div>' +
          '</div>' +

          '<div style="margin-bottom:0.95rem;">' +
            '<label class="ma-field-label" for="ma-prof-input">Biệt danh cố định (2–24 ký tự)</label>' +
            '<input id="ma-prof-input" type="text" class="ma-input" maxlength="24" value="' + escapeHtml(snap.displayName) + '" placeholder="Ví dụ: Cao Thủ Caro" />' +
          '</div>' +

          '<div style="margin-bottom:1.05rem;">' +
            '<span class="ma-field-label">Màu Avatar</span>' +
            '<div class="ma-color-grid">' + swatchesHtml + '</div>' +
          '</div>' +

          '<p id="ma-prof-msg" style="min-height:18px;font-size:0.78rem;color:#fda4af;margin:0 0 0.7rem;"></p>' +

          '<div style="display:flex;flex-direction:column;gap:0.55rem;">' +
            '<button id="ma-prof-save" type="button" class="ma-btn ma-btn--primary" style="width:100%;">Lưu hồ sơ</button>' +
            (configured
              ? (snap.provider === 'google'
                ? '<button id="ma-prof-logout" type="button" class="ma-btn ma-btn--danger" style="width:100%;">Đăng xuất Google (về ẩn danh)</button>'
                : '<button id="ma-prof-google" type="button" class="ma-btn ma-btn--google">Tiếp tục với Google (đồng bộ đa thiết bị)</button>')
              : '<button id="ma-prof-setup" type="button" class="ma-btn" style="width:100%;">Xem hướng dẫn bật Firebase Online</button>') +
          '</div>' +
        '</div>' +
      '</div>';

    var input = root.querySelector('#ma-prof-input');
    var preview = root.querySelector('#ma-prof-preview');
    var initialsEl = root.querySelector('#ma-prof-initials');
    var namePreview = root.querySelector('#ma-prof-name-preview');
    var msgEl = root.querySelector('#ma-prof-msg');

    input.addEventListener('input', function () {
      var val = sanitizeName(input.value) || 'M';
      initialsEl.textContent = getInitials(val);
      namePreview.textContent = val;
    });

    root.querySelectorAll('.ma-color-swatch').forEach(function (sw) {
      sw.addEventListener('click', function () {
        selectedColor = sw.getAttribute('data-color');
        preview.style.background = selectedColor;
        root.querySelectorAll('.ma-color-swatch').forEach(function (o) {
          o.classList.toggle('is-selected', o === sw);
        });
      });
    });

    root.querySelector('#ma-prof-save').addEventListener('click', function () {
      msgEl.style.color = '#fda4af';
      msgEl.textContent = '';
      updateProfile({ displayName: input.value, avatarColor: selectedColor })
        .then(function () {
          if (global.MindArenaAudio) global.MindArenaAudio.playClick();
          closeModal();
        })
        .catch(function (err) {
          msgEl.textContent = err.message || 'Không thể lưu hồ sơ.';
        });
    });

    var googleBtn = root.querySelector('#ma-prof-google');
    if (googleBtn) {
      googleBtn.addEventListener('click', function () {
        googleBtn.disabled = true;
        msgEl.style.color = '#94a3b8';
        msgEl.textContent = 'Đang mở đăng nhập Google...';
        signInWithGoogle()
          .then(function () {
            if (global.MindArenaAudio) global.MindArenaAudio.playWin();
            closeModal();
          })
          .catch(function (err) {
            googleBtn.disabled = false;
            msgEl.style.color = '#fda4af';
            msgEl.textContent = err.message || 'Đăng nhập Google thất bại.';
          });
      });
    }

    var logoutBtn = root.querySelector('#ma-prof-logout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', function () {
        signOutToAnonymous().then(function () { closeModal(); });
      });
    }

    var setupBtn = root.querySelector('#ma-prof-setup');
    if (setupBtn) {
      setupBtn.addEventListener('click', openSetupModal);
    }

    root.querySelector('[data-ma-close]').addEventListener('click', closeModal);
    root.querySelector('[data-ma-backdrop]').addEventListener('click', function (e) {
      if (e.target === e.currentTarget) closeModal();
    });
  }

  /**
   * Mở popup tạo/vào phòng Online dùng chung cho cả 5 game.
   * options: { gameId, gameTitle, maxPlayers, createOptions, onEnterRoom(code, room), onCancel() }
   */
  function openRoomLobbyModal(options) {
    if (!isConfigured()) {
      openSetupModal();
      return;
    }

    var opts = options || {};
    var gameId = opts.gameId || 'caro';
    var meta = GAME_META[gameId] || GAME_META.caro;
    var root = ensureModalRoot();
    var unsubPublic = null;

    function cleanupAndClose(cancelled) {
      if (unsubPublic) { unsubPublic(); unsubPublic = null; }
      closeModal();
      if (cancelled && typeof opts.onCancel === 'function') opts.onCancel();
    }

    root.innerHTML =
      '<div class="ma-online-overlay" data-ma-backdrop>' +
        '<div class="ma-online-modal" role="dialog" aria-modal="true">' +
          '<div class="ma-online-modal__head">' +
            '<div>' +
              '<span style="font-size:0.65rem;text-transform:uppercase;letter-spacing:0.14em;color:#67e8f9;font-weight:700;">CHƠI ONLINE</span>' +
              '<h2 class="ma-online-modal__title">' + escapeHtml(opts.gameTitle || meta.label) + '</h2>' +
            '</div>' +
            '<button type="button" class="ma-close-btn" data-ma-close aria-label="Đóng">✕</button>' +
          '</div>' +

          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:0.5rem;margin-bottom:0.9rem;">' +
            '<button id="ma-lobby-create-pub" type="button" class="ma-btn ma-btn--primary">Tạo phòng công khai</button>' +
            '<button id="ma-lobby-create-priv" type="button" class="ma-btn">Tạo phòng riêng</button>' +
          '</div>' +

          '<div style="display:flex;gap:0.45rem;margin-bottom:0.95rem;">' +
            '<input id="ma-lobby-code" type="text" class="ma-input ma-input--code" maxlength="6" placeholder="MÃ PHÒNG" />' +
            '<button id="ma-lobby-join" type="button" class="ma-btn">Vào</button>' +
          '</div>' +

          '<p id="ma-lobby-msg" style="min-height:18px;font-size:0.78rem;color:#fda4af;margin:0 0 0.65rem;"></p>' +

          '<div>' +
            '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.45rem;">' +
              '<span class="ma-field-label" style="margin:0;">Phòng đang mở</span>' +
              '<button id="ma-lobby-profile" type="button" style="background:none;border:none;color:#67e8f9;font-size:0.74rem;font-weight:600;cursor:pointer;">Đổi biệt danh</button>' +
            '</div>' +
            '<div id="ma-lobby-list" class="ma-list">' +
              '<p style="font-size:0.8rem;color:#64748b;text-align:center;padding:0.9rem 0;">Đang tải danh sách phòng...</p>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    var msgEl = root.querySelector('#ma-lobby-msg');
    var codeInput = root.querySelector('#ma-lobby-code');
    var listEl = root.querySelector('#ma-lobby-list');

    function handleCreate(isPublic) {
      msgEl.style.color = '#94a3b8';
      msgEl.textContent = 'Đang tạo phòng...';
      var extra = typeof opts.getCreateOptions === 'function' ? opts.getCreateOptions() : (opts.createOptions || {});
      createRoom({
        gameId: gameId,
        maxPlayers: opts.maxPlayers || meta.maxPlayers,
        isPublic: isPublic,
        meta: extra.meta || {},
        initialState: extra.initialState || {},
        playerData: extra.playerData || {}
      })
        .then(function (code) {
          cleanupAndClose(false);
          if (typeof opts.onEnterRoom === 'function') opts.onEnterRoom(code, true);
        })
        .catch(function (err) {
          msgEl.style.color = '#fda4af';
          msgEl.textContent = err.message || 'Không thể tạo phòng.';
        });
    }

    function handleJoin(code) {
      msgEl.style.color = '#94a3b8';
      msgEl.textContent = 'Đang vào phòng...';
      joinRoom(code)
        .then(function (res) {
          cleanupAndClose(false);
          if (typeof opts.onEnterRoom === 'function') opts.onEnterRoom(res.code, false);
        })
        .catch(function (err) {
          msgEl.style.color = '#fda4af';
          msgEl.textContent = err.message || 'Không thể vào phòng.';
        });
    }

    root.querySelector('#ma-lobby-create-pub').addEventListener('click', function () { handleCreate(true); });
    root.querySelector('#ma-lobby-create-priv').addEventListener('click', function () { handleCreate(false); });
    root.querySelector('#ma-lobby-join').addEventListener('click', function () { handleJoin(codeInput.value); });
    codeInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') handleJoin(codeInput.value);
    });
    root.querySelector('#ma-lobby-profile').addEventListener('click', function () {
      cleanupAndClose(true);
      openProfileModal();
    });
    root.querySelector('[data-ma-close]').addEventListener('click', function () { cleanupAndClose(true); });
    root.querySelector('[data-ma-backdrop]').addEventListener('click', function (e) {
      if (e.target === e.currentTarget) cleanupAndClose(true);
    });

    unsubPublic = subscribePublicRooms(gameId, function (rooms) {
      if (!rooms || rooms.length === 0) {
        listEl.innerHTML = '<p style="font-size:0.8rem;color:#64748b;text-align:center;padding:0.9rem 0;">Chưa có phòng công khai nào — hãy tạo phòng đầu tiên!</p>';
        return;
      }
      listEl.innerHTML = '';
      rooms.forEach(function (r) {
        var row = document.createElement('div');
        row.className = 'ma-list-row';
        var full = (Number(r.playerCount) || 1) >= (Number(r.maxPlayers) || 2);
        row.innerHTML =
          '<div style="min-width:0;flex:1;">' +
            '<strong style="display:block;font-size:0.84rem;color:#f8fafc;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' +
              escapeHtml(r.hostName || 'Chủ phòng') +
              (r.label ? ' <span style="font-size:0.7rem;color:#94a3b8;font-weight:500;">· ' + escapeHtml(r.label) + '</span>' : '') +
            '</strong>' +
            '<span style="font-family:var(--font-mono);font-size:0.7rem;color:#67e8f9;">' +
              escapeHtml(r.code) + ' · ' + (Number(r.playerCount) || 1) + '/' + (Number(r.maxPlayers) || 2) + ' người' +
              (r.status === 'playing' ? ' · Đang chơi' : '') +
            '</span>' +
          '</div>' +
          '<button type="button" class="ma-btn" style="height:34px;padding:0 0.78rem;font-size:0.76rem;"' + (full ? ' disabled' : '') + '>' +
            (full ? 'Đầy' : 'Vào phòng') +
          '</button>';
        var btn = row.querySelector('button');
        if (!full) {
          btn.addEventListener('click', function () { handleJoin(r.code); });
        }
        listEl.appendChild(row);
      });
    });
  }

  // ---------- Auto-sync local best scores to global leaderboard ----------
  global.addEventListener('mindarena:statschange', function (event) {
    if (!isConfigured() || !event.detail) return;
    var gid = event.detail.gameId;
    var st = event.detail.stats;
    if (gid && st && st.highScore > 0) {
      submitScore(gid, st.highScore, { wins: st.wins });
    }
  });

  // Auto-init seamlessly in background if Firebase config is present
  if (isConfigured()) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { init(); });
    } else {
      init();
    }
  }

  global.MindArenaOnline = {
    GAME_META: GAME_META,
    AVATAR_COLORS: AVATAR_COLORS,
    isConfigured: isConfigured,
    init: init,
    serverNow: serverNow,
    getUid: function () { return currentUser ? currentUser.uid : profile.uid; },
    getProfile: getProfileSnapshot,
    updateProfile: updateProfile,
    signInWithGoogle: signInWithGoogle,
    signOutToAnonymous: signOutToAnonymous,
    submitScore: submitScore,
    syncAllLocalStats: syncAllLocalStats,
    subscribeLeaderboard: subscribeLeaderboard,
    createRoom: createRoom,
    joinRoom: joinRoom,
    leaveRoom: leaveRoom,
    subscribeRoom: subscribeRoom,
    subscribePublicRooms: subscribePublicRooms,
    updateRoomMeta: updateRoomMeta,
    updateRoomState: updateRoomState,
    setRoomState: setRoomState,
    updatePlayer: updatePlayer,
    getRoomFromUrl: getRoomFromUrl,
    buildInviteUrl: buildInviteUrl,
    copyText: copyText,
    escapeHtml: escapeHtml,
    getInitials: getInitials,
    openProfileModal: openProfileModal,
    openSetupModal: openSetupModal,
    openRoomLobbyModal: openRoomLobbyModal,
    closeModal: closeModal
  };
})(window);
