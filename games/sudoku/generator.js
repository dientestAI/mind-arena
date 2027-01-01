/**
 * MIND ARENA — Sudoku 9x9 Unique-Solution Generator
 * Sử dụng bitmask 9-bit + thuật toán MRV (Minimum Remaining Values) để:
 *   1. Sinh nhanh bảng nghiệm 9x9 hợp lệ ngẫu nhiên
 *   2. Đục lỗ đối xứng/linh hoạt theo 3 mức: Dễ, Trung bình, Khó
 *   3. Kiểm chứng nghiêm ngặt countSolutions(board, 2) === 1 (duy nhất 1 nghiệm!)
 */
(function (global) {
  'use strict';

  var ALL_BITS = 0x1ff; // 9 bits (digit 1..9 -> bit 0..8)
  var DIFFICULTY_TARGETS = {
    easy:   { minClues: 40, maxClues: 43, label: 'Dễ' },
    medium: { minClues: 32, maxClues: 35, label: 'Trung bình' },
    hard:   { minClues: 26, maxClues: 29, label: 'Khó' }
  };

  // Bảng popcount cho 9-bit mask (0..511)
  var POPCOUNT = new Uint8Array(512);
  for (var m = 0; m < 512; m++) {
    var c = 0;
    var x = m;
    while (x) {
      x &= x - 1;
      c++;
    }
    POPCOUNT[m] = c;
  }

  function boxIndex(r, c) {
    return ((r / 3) | 0) * 3 + ((c / 3) | 0);
  }

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = (Math.random() * (i + 1)) | 0;
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function cloneGrid(grid) {
    var out = new Array(9);
    for (var r = 0; r < 9; r++) {
      out[r] = grid[r].slice();
    }
    return out;
  }

  function buildMasks(grid) {
    var rows = new Uint16Array(9);
    var cols = new Uint16Array(9);
    var boxes = new Uint16Array(9);

    for (var r = 0; r < 9; r++) {
      for (var c = 0; c < 9; c++) {
        var v = grid[r][c];
        if (v >= 1 && v <= 9) {
          var bit = 1 << (v - 1);
          var b = boxIndex(r, c);
          if ((rows[r] & bit) || (cols[c] & bit) || (boxes[b] & bit)) {
            return null; // Bảng không hợp lệ
          }
          rows[r] |= bit;
          cols[c] |= bit;
          boxes[b] |= bit;
        }
      }
    }
    return { rows: rows, cols: cols, boxes: boxes };
  }

  /**
   * Đếm số nghiệm của bảng Sudoku (dừng ngay khi đạt `limit`, mặc định 2).
   * Dùng MRV heuristic chọn ô ít ứng viên nhất để kiểm chứng siêu nhanh.
   */
  function countSolutions(grid, limit) {
    var maxSolutions = limit || 2;
    var work = cloneGrid(grid);
    var masks = buildMasks(work);
    if (!masks) return 0;

    var rows = masks.rows;
    var cols = masks.cols;
    var boxes = masks.boxes;
    var solutions = 0;

    function backtrack() {
      if (solutions >= maxSolutions) return;

      var bestR = -1;
      var bestC = -1;
      var bestMask = 0;
      var bestCount = 10;

      for (var r = 0; r < 9; r++) {
        for (var c = 0; c < 9; c++) {
          if (work[r][c] !== 0) continue;
          var b = boxIndex(r, c);
          var used = rows[r] | cols[c] | boxes[b];
          var avail = ALL_BITS & ~used;
          var count = POPCOUNT[avail];
          if (count === 0) return; // Nhánh cụt
          if (count < bestCount) {
            bestCount = count;
            bestR = r;
            bestC = c;
            bestMask = avail;
            if (count === 1) break;
          }
        }
        if (bestCount === 1) break;
      }

      if (bestR === -1) {
        solutions++;
        return;
      }

      var box = boxIndex(bestR, bestC);
      var bits = bestMask;
      while (bits && solutions < maxSolutions) {
        var lowBit = bits & -bits;
        bits ^= lowBit;
        var digit = 1;
        var tmp = lowBit;
        while (tmp > 1) {
          tmp >>= 1;
          digit++;
        }

        work[bestR][bestC] = digit;
        rows[bestR] |= lowBit;
        cols[bestC] |= lowBit;
        boxes[box] |= lowBit;

        backtrack();

        work[bestR][bestC] = 0;
        rows[bestR] ^= lowBit;
        cols[bestC] ^= lowBit;
        boxes[box] ^= lowBit;
      }
    }

    backtrack();
    return solutions;
  }

  /** Điền ngẫu nhiên 1 bảng nghiệm Sudoku 9x9 hoàn chỉnh. */
  function generateSolvedBoard() {
    var grid = [];
    for (var r = 0; r < 9; r++) {
      grid.push([0, 0, 0, 0, 0, 0, 0, 0, 0]);
    }

    // 3 khối chéo (0,0), (3,3), (6,6) hoàn toàn độc lập -> điền ngẫu nhiên ngay
    for (var k = 0; k < 3; k++) {
      var digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
      var idx = 0;
      for (var dr = 0; dr < 3; dr++) {
        for (var dc = 0; dc < 3; dc++) {
          grid[k * 3 + dr][k * 3 + dc] = digits[idx++];
        }
      }
    }

    var masks = buildMasks(grid);
    var rows = masks.rows;
    var cols = masks.cols;
    var boxes = masks.boxes;

    function fill() {
      var bestR = -1;
      var bestC = -1;
      var bestMask = 0;
      var bestCount = 10;

      for (var r = 0; r < 9; r++) {
        for (var c = 0; c < 9; c++) {
          if (grid[r][c] !== 0) continue;
          var used = rows[r] | cols[c] | boxes[boxIndex(r, c)];
          var avail = ALL_BITS & ~used;
          var count = POPCOUNT[avail];
          if (count === 0) return false;
          if (count < bestCount) {
            bestCount = count;
            bestR = r;
            bestC = c;
            bestMask = avail;
            if (count === 1) break;
          }
        }
        if (bestCount === 1) break;
      }

      if (bestR === -1) return true;

      var candidates = [];
      for (var d = 1; d <= 9; d++) {
        if (bestMask & (1 << (d - 1))) candidates.push(d);
      }
      shuffle(candidates);

      var b = boxIndex(bestR, bestC);
      for (var i = 0; i < candidates.length; i++) {
        var digit = candidates[i];
        var bit = 1 << (digit - 1);
        grid[bestR][bestC] = digit;
        rows[bestR] |= bit;
        cols[bestC] |= bit;
        boxes[b] |= bit;

        if (fill()) return true;

        grid[bestR][bestC] = 0;
        rows[bestR] ^= bit;
        cols[bestC] ^= bit;
        boxes[b] ^= bit;
      }
      return false;
    }

    fill();
    return grid;
  }

  /** Đếm số ô đã cho trên bảng. */
  function countClues(grid) {
    var count = 0;
    for (var r = 0; r < 9; r++) {
      for (var c = 0; c < 9; c++) {
        if (grid[r][c] !== 0) count++;
      }
    }
    return count;
  }

  /**
   * Đục lỗ khỏi bảng nghiệm đầy đủ sao cho LUÔN giữ duy nhất 1 nghiệm.
   */
  function carveUniquePuzzle(solution, targetClues, deadlineMs) {
    var puzzle = cloneGrid(solution);
    var clues = 81;

    // 1. Tạo danh sách các cặp đối xứng tâm (cho bố cục Sudoku đẹp mắt)
    var pairs = [];
    for (var idx = 0; idx < 41; idx++) {
      var r = (idx / 9) | 0;
      var c = idx % 9;
      pairs.push([r, c]);
    }
    shuffle(pairs);

    for (var i = 0; i < pairs.length && clues > targetClues; i++) {
      if (Date.now() > deadlineMs) break;
      var r1 = pairs[i][0];
      var c1 = pairs[i][1];
      var r2 = 8 - r1;
      var c2 = 8 - c1;

      if (puzzle[r1][c1] === 0) continue;

      var v1 = puzzle[r1][c1];
      var isCenter = r1 === r2 && c1 === c2;
      var v2 = isCenter ? 0 : puzzle[r2][c2];

      if (!isCenter && clues - 2 < targetClues) continue;

      puzzle[r1][c1] = 0;
      if (!isCenter) puzzle[r2][c2] = 0;

      if (countSolutions(puzzle, 2) === 1) {
        clues -= isCenter ? 1 : 2;
      } else {
        // Không duy nhất -> khôi phục
        puzzle[r1][c1] = v1;
        if (!isCenter) puzzle[r2][c2] = v2;
      }
    }

    // 2. Nếu đối xứng chưa đạt đủ targetClues (thường gặp ở mức Khó), thử bỏ lẻ từng ô
    if (clues > targetClues) {
      var singles = [];
      for (var sr = 0; sr < 9; sr++) {
        for (var sc = 0; sc < 9; sc++) {
          if (puzzle[sr][sc] !== 0) singles.push([sr, sc]);
        }
      }
      shuffle(singles);

      for (var j = 0; j < singles.length && clues > targetClues; j++) {
        if (Date.now() > deadlineMs) break;
        var rr = singles[j][0];
        var cc = singles[j][1];
        var saved = puzzle[rr][cc];
        if (saved === 0) continue;

        puzzle[rr][cc] = 0;
        if (countSolutions(puzzle, 2) === 1) {
          clues -= 1;
        } else {
          puzzle[rr][cc] = saved;
        }
      }
    }

    return { puzzle: puzzle, clues: clues };
  }

  /** Tính danh sách ứng viên hợp lệ của một ô trống (dùng cho gợi ý thông minh). */
  function getCandidates(grid, r, c) {
    if (grid[r][c] !== 0) return [];
    var used = 0;
    var bRow = ((r / 3) | 0) * 3;
    var bCol = ((c / 3) | 0) * 3;
    for (var i = 0; i < 9; i++) {
      if (grid[r][i]) used |= 1 << (grid[r][i] - 1);
      if (grid[i][c]) used |= 1 << (grid[i][c] - 1);
      var br = bRow + ((i / 3) | 0);
      var bc = bCol + (i % 3);
      if (grid[br][bc]) used |= 1 << (grid[br][bc] - 1);
    }
    var list = [];
    for (var d = 1; d <= 9; d++) {
      if (!(used & (1 << (d - 1)))) list.push(d);
    }
    return list;
  }

  /**
   * Sinh đề Sudoku mới có DUY NHẤT 1 NGHIỆM theo mức độ.
   * @param {'easy'|'medium'|'hard'} difficulty
   * @returns {{ puzzle: number[][], solution: number[][], clues: number, difficulty: string }}
   */
  function generate(difficulty) {
    var level = DIFFICULTY_TARGETS[difficulty] ? difficulty : 'medium';
    var cfg = DIFFICULTY_TARGETS[level];
    var targetClues =
      cfg.minClues + ((Math.random() * (cfg.maxClues - cfg.minClues + 1)) | 0);

    var bestResult = null;
    var maxAttempts = level === 'hard' ? 4 : 2;
    var globalDeadline = Date.now() + 360;

    for (var attempt = 0; attempt < maxAttempts; attempt++) {
      var solution = generateSolvedBoard();
      var remainingBudget = Math.max(80, globalDeadline - Date.now());
      var carved = carveUniquePuzzle(solution, targetClues, Date.now() + Math.min(remainingBudget, 160));

      if (!bestResult || carved.clues < bestResult.clues) {
        bestResult = {
          puzzle: carved.puzzle,
          solution: solution,
          clues: carved.clues,
          difficulty: level
        };
      }
      if (bestResult.clues <= cfg.maxClues) break;
      if (Date.now() >= globalDeadline) break;
    }

    return bestResult;
  }

  var SudokuGenerator = {
    DIFFICULTIES: DIFFICULTY_TARGETS,
    generate: generate,
    countSolutions: countSolutions,
    getCandidates: getCandidates,
    countClues: countClues
  };

  global.SudokuGenerator = SudokuGenerator;
})(window);
