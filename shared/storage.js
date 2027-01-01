/**
 * MIND ARENA — Storage Module (localStorage)
 * Lưu & đọc điểm cao (High Score), số trận thắng, lượt chơi và cài đặt âm thanh
 * theo từng gameId. Có fallback bộ nhớ tạm nếu trình duyệt chặn localStorage.
 */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'mind_arena_data_v1';
  var SCHEMA_VERSION = 1;
  var KNOWN_GAMES = ['caro', '2048', 'memory', 'sudoku', 'noitu', 'oanquan', 'typhu', 'chess', 'minesweeper'];

  var memoryFallback = null;
  var canUseStorage = (function () {
    try {
      var probeKey = '__mind_arena_probe__';
      global.localStorage.setItem(probeKey, '1');
      global.localStorage.removeItem(probeKey);
      return true;
    } catch (err) {
      return false;
    }
  })();

  function createEmptyGameStats() {
    return {
      highScore: 0,
      wins: 0,
      plays: 0,
      lastPlayed: null
    };
  }

  function createDefaultData() {
    var games = {};
    for (var i = 0; i < KNOWN_GAMES.length; i++) {
      games[KNOWN_GAMES[i]] = createEmptyGameStats();
    }
    return {
      version: SCHEMA_VERSION,
      settings: {
        muted: false
      },
      games: games
    };
  }

  function normalizeGameStats(raw) {
    var base = createEmptyGameStats();
    if (!raw || typeof raw !== 'object') return base;
    base.highScore = Number.isFinite(Number(raw.highScore)) && Number(raw.highScore) >= 0
      ? Number(raw.highScore)
      : 0;
    base.wins = Number.isFinite(Number(raw.wins)) && Number(raw.wins) >= 0
      ? Math.floor(Number(raw.wins))
      : 0;
    base.plays = Number.isFinite(Number(raw.plays)) && Number(raw.plays) >= 0
      ? Math.floor(Number(raw.plays))
      : 0;
    base.lastPlayed = typeof raw.lastPlayed === 'string' ? raw.lastPlayed : null;
    return base;
  }

  function normalizeData(raw) {
    var data = createDefaultData();
    if (!raw || typeof raw !== 'object') return data;

    if (raw.settings && typeof raw.settings === 'object') {
      data.settings.muted = Boolean(raw.settings.muted);
    }

    if (raw.games && typeof raw.games === 'object') {
      var keys = Object.keys(raw.games);
      for (var i = 0; i < keys.length; i++) {
        var id = keys[i];
        data.games[id] = normalizeGameStats(raw.games[id]);
      }
    }
    return data;
  }

  function readData() {
    if (!canUseStorage) {
      if (!memoryFallback) memoryFallback = createDefaultData();
      return normalizeData(memoryFallback);
    }
    try {
      var serialized = global.localStorage.getItem(STORAGE_KEY);
      if (!serialized) return createDefaultData();
      return normalizeData(JSON.parse(serialized));
    } catch (err) {
      return createDefaultData();
    }
  }

  function writeData(data) {
    var clean = normalizeData(data);
    if (!canUseStorage) {
      memoryFallback = clean;
      return clean;
    }
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    } catch (err) {
      memoryFallback = clean;
    }
    return clean;
  }

  function emit(eventName, detail) {
    try {
      global.dispatchEvent(new CustomEvent(eventName, { detail: detail }));
    } catch (err) {
      // Ignore in environments without CustomEvent support
    }
  }

  function calcTotalWins(data) {
    var total = 0;
    var keys = Object.keys(data.games);
    for (var i = 0; i < keys.length; i++) {
      total += data.games[keys[i]].wins || 0;
    }
    return total;
  }

  function calcTotalPlays(data) {
    var total = 0;
    var keys = Object.keys(data.games);
    for (var i = 0; i < keys.length; i++) {
      total += data.games[keys[i]].plays || 0;
    }
    return total;
  }

  function ensureGame(data, gameId) {
    var key = String(gameId || '').trim();
    if (!key) return null;
    if (!data.games[key]) {
      data.games[key] = createEmptyGameStats();
    }
    return key;
  }

  var MindArenaStorage = {
    STORAGE_KEY: STORAGE_KEY,

    /** Trả về true nếu localStorage khả dụng. */
    isPersistent: function () {
      return canUseStorage;
    },

    /** Lấy toàn bộ dữ liệu thống kê của một game. */
    getGameStats: function (gameId) {
      var data = readData();
      var key = String(gameId || '').trim();
      return normalizeGameStats(data.games[key]);
    },

    /** Lấy điểm cao nhất của một game (mặc định 0). */
    getHighScore: function (gameId) {
      return this.getGameStats(gameId).highScore;
    },

    /**
     * Cập nhật điểm cao nhất nếu điểm mới tốt hơn.
     * options.mode: 'max' (mặc định - cao hơn tốt hơn) | 'min' (thấp hơn tốt hơn, ví dụ thời gian)
     * Trả về { updated: boolean, highScore: number, previous: number }.
     */
    setHighScore: function (gameId, score, options) {
      var numericScore = Number(score);
      if (!Number.isFinite(numericScore) || numericScore < 0) {
        return { updated: false, highScore: this.getHighScore(gameId), previous: this.getHighScore(gameId) };
      }

      var data = readData();
      var key = ensureGame(data, gameId);
      if (!key) {
        return { updated: false, highScore: 0, previous: 0 };
      }

      var mode = (options && options.mode === 'min') ? 'min' : 'max';
      var stats = data.games[key];
      var previous = stats.highScore;
      var updated = false;

      if (mode === 'min') {
        if (numericScore > 0 && (previous === 0 || numericScore < previous)) {
          stats.highScore = numericScore;
          updated = true;
        }
      } else {
        if (numericScore > previous) {
          stats.highScore = numericScore;
          updated = true;
        }
      }

      stats.lastPlayed = new Date().toISOString();
      writeData(data);

      if (updated) {
        emit('mindarena:statschange', {
          gameId: key,
          stats: normalizeGameStats(stats),
          totalWins: calcTotalWins(data)
        });
      }

      return { updated: updated, highScore: stats.highScore, previous: previous };
    },

    /** Lấy số trận thắng của một game. */
    getWins: function (gameId) {
      return this.getGameStats(gameId).wins;
    },

    /** Cộng thêm số trận thắng cho game (mặc định +1) và trả về tổng số trận thắng mới của game đó. */
    addWin: function (gameId, amount) {
      var delta = Number.isFinite(Number(amount)) ? Math.max(0, Math.floor(Number(amount))) : 1;
      var data = readData();
      var key = ensureGame(data, gameId);
      if (!key) return 0;

      data.games[key].wins += delta;
      data.games[key].lastPlayed = new Date().toISOString();
      writeData(data);

      var totalWins = calcTotalWins(data);
      emit('mindarena:statschange', {
        gameId: key,
        stats: normalizeGameStats(data.games[key]),
        totalWins: totalWins
      });
      return data.games[key].wins;
    },

    /** Tăng số lượt chơi cho game. */
    addPlay: function (gameId) {
      var data = readData();
      var key = ensureGame(data, gameId);
      if (!key) return 0;

      data.games[key].plays += 1;
      data.games[key].lastPlayed = new Date().toISOString();
      writeData(data);

      emit('mindarena:statschange', {
        gameId: key,
        stats: normalizeGameStats(data.games[key]),
        totalWins: calcTotalWins(data)
      });
      return data.games[key].plays;
    },

    /**
     * Ghi nhận kết quả một ván chơi trong một lần lưu duy nhất.
     * result: { won?: boolean, score?: number, mode?: 'max'|'min' }
     */
    recordGameResult: function (gameId, result) {
      var info = result || {};
      var data = readData();
      var key = ensureGame(data, gameId);
      if (!key) return null;

      var stats = data.games[key];
      var previousHigh = stats.highScore;
      var isNewHigh = false;

      stats.plays += 1;
      if (info.won) {
        stats.wins += 1;
      }

      if (info.score !== undefined && info.score !== null) {
        var numericScore = Number(info.score);
        if (Number.isFinite(numericScore) && numericScore >= 0) {
          var mode = info.mode === 'min' ? 'min' : 'max';
          if (mode === 'min') {
            if (numericScore > 0 && (previousHigh === 0 || numericScore < previousHigh)) {
              stats.highScore = numericScore;
              isNewHigh = true;
            }
          } else if (numericScore > previousHigh) {
            stats.highScore = numericScore;
            isNewHigh = true;
          }
        }
      }

      stats.lastPlayed = new Date().toISOString();
      writeData(data);

      var totalWins = calcTotalWins(data);
      var snapshot = normalizeGameStats(stats);
      emit('mindarena:statschange', {
        gameId: key,
        stats: snapshot,
        totalWins: totalWins
      });

      return {
        stats: snapshot,
        isNewHigh: isNewHigh,
        totalWins: totalWins
      };
    },

    /** Lấy tổng số trận thắng trên toàn cổng game. */
    getTotalWins: function () {
      return calcTotalWins(readData());
    },

    /** Lấy tổng số lượt chơi trên toàn cổng game. */
    getTotalPlays: function () {
      return calcTotalPlays(readData());
    },

    /** Lấy toàn bộ bản đồ thống kê cùng tổng hợp. */
    getAllStats: function () {
      var data = readData();
      return {
        games: data.games,
        totalWins: calcTotalWins(data),
        totalPlays: calcTotalPlays(data),
        muted: Boolean(data.settings.muted)
      };
    },

    /** Đọc trạng thái tắt âm thanh. */
    isMuted: function () {
      return Boolean(readData().settings.muted);
    },

    /** Lưu trạng thái tắt âm thanh. */
    setMuted: function (muted) {
      var data = readData();
      var next = Boolean(muted);
      data.settings.muted = next;
      writeData(data);
      emit('mindarena:mutechange', { muted: next });
      return next;
    },

    /** Xóa thống kê của một game cụ thể. */
    resetGameStats: function (gameId) {
      var data = readData();
      var key = String(gameId || '').trim();
      if (!key) return;
      data.games[key] = createEmptyGameStats();
      writeData(data);
      emit('mindarena:statschange', {
        gameId: key,
        stats: createEmptyGameStats(),
        totalWins: calcTotalWins(data)
      });
    },

    /** Xóa toàn bộ dữ liệu MIND ARENA (giữ hoặc reset cài đặt âm thanh). */
    resetAll: function (keepSettings) {
      var current = readData();
      var fresh = createDefaultData();
      if (keepSettings) {
        fresh.settings = { muted: current.settings.muted };
      }
      writeData(fresh);
      emit('mindarena:statschange', {
        gameId: null,
        stats: null,
        totalWins: 0
      });
      if (!keepSettings) {
        emit('mindarena:mutechange', { muted: false });
      }
    }
  };

  // Đồng bộ thống kê & âm thanh giữa nhiều tab đang mở
  global.addEventListener('storage', function (event) {
    if (event.key !== STORAGE_KEY) return;
    var data = readData();
    emit('mindarena:statschange', {
      gameId: null,
      stats: null,
      totalWins: calcTotalWins(data)
    });
    emit('mindarena:mutechange', {
      muted: Boolean(data.settings.muted)
    });
  });

  global.MindArenaStorage = MindArenaStorage;
})(window);
