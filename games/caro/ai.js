/**
 * MIND ARENA — Cờ Caro 15x15 AI Engine
 * Hỗ trợ 3 cấp độ:
 *   - easy   : Biết chặn/đánh nước gần, thi thoảng bỏ lỡ để người mới dễ thở
 *   - medium : Tính điểm tấn công & phòng thủ theo mẫu 2/3/4/5, chặn nước 3 & nước 4
 *   - hard   : Nhận diện thế đôi (4-3, 3-3, 4-4), chặn nước 3/4 sớm + Alpha-Beta Minimax
 */
(function (global) {
  'use strict';

  var SIZE = 15;
  var DIRECTIONS = [
    [0, 1],   // ngang
    [1, 0],   // dọc
    [1, 1],   // chéo chính
    [1, -1]   // chéo phụ
  ];

  // Bảng trọng số điểm chiến thuật (Caro 5 quân tự do)
  var SCORE = {
    FIVE: 100000000,
    LIVE_FOUR: 12000000,
    DOUBLE_THREAT: 4500000,   // 4+3 hoặc double-4
    BLOCKED_FOUR: 420000,
    DOUBLE_THREE: 950000,     // 2 đường 3 mở cùng lúc (gần như chắc thắng)
    LIVE_THREE: 95000,
    SPLIT_LIVE_THREE: 78000,
    BLOCKED_THREE: 4200,
    LIVE_TWO: 2600,
    SPLIT_TWO: 1400,
    BLOCKED_TWO: 260,
    LIVE_ONE: 65
  };

  function inBounds(r, c) {
    return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
  }

  /**
   * Trích xuất chuỗi mẫu độ dài 9 quanh ô (r, c) theo hướng (dr, dc) sau khi giả định đặt quân `player`.
   * Ký tự: 'X' = quân player, 'O' = đối thủ hoặc ngoài bàn, '.' = trống.
   */
  function getLinePattern(board, r, c, dr, dc, player) {
    var opp = player === 'X' ? 'O' : 'X';
    var line = '';
    for (var step = -4; step <= 4; step++) {
      if (step === 0) {
        line += 'M'; // ô đang xét
        continue;
      }
      var nr = r + dr * step;
      var nc = c + dc * step;
      if (!inBounds(nr, nc)) {
        line += 'O';
      } else if (board[nr][nc] === player) {
        line += 'P';
      } else if (board[nr][nc] === opp) {
        line += 'O';
      } else {
        line += '.';
      }
    }
    return line;
  }

  /** Phân loại giá trị thế cờ của 1 trục sau khi đặt quân vào giữa ('M'). */
  function classifyAxis(board, r, c, dr, dc, player) {
    var raw = getLinePattern(board, r, c, dr, dc, player);
    var filled = raw.replace('M', 'P');
    var opp = player === 'X' ? 'O' : 'X';

    // Đếm chuỗi liền quanh tâm trực tiếp trên bàn để kiểm tra chuẩn luật VN "chặn 2 đầu"
    var sStep = 1, tStep = 1;
    while (inBounds(r + dr * sStep, c + dc * sStep) && board[r + dr * sStep][c + dc * sStep] === player) sStep++;
    while (inBounds(r - dr * tStep, c - dc * tStep) && board[r - dr * tStep][c - dc * tStep] === player) tStep++;
    var exactTotal = sStep + tStep - 1;
    var blkLeft = inBounds(r - dr * tStep, c - dc * tStep) && board[r - dr * tStep][c - dc * tStep] === opp;
    var blkRight = inBounds(r + dr * sStep, c + dc * sStep) && board[r + dr * sStep][c + dc * sStep] === opp;

    var left = 0;
    var right = 0;
    for (var i = 3; i >= 0 && filled[i] === 'P'; i--) left++;
    for (var j = 5; j <= 8 && filled[j] === 'P'; j++) right++;
    var total = 1 + left + right;
    var openLeftIdx = 4 - left - 1;
    var openRightIdx = 4 + right + 1;
    var openLeft = openLeftIdx >= 0 && filled[openLeftIdx] === '.';
    var openRight = openRightIdx <= 8 && filled[openRightIdx] === '.';
    var openEnds = (openLeft ? 1 : 0) + (openRight ? 1 : 0);

    // 1. Thắng ngay (>= 5 liên tiếp và KHÔNG bị đối thủ chặn cả 2 đầu!)
    if (exactTotal >= 5) {
      if (blkLeft && blkRight) {
        return { score: 0, kind: 'dead' };
      }
      return { score: SCORE.FIVE, kind: 'five' };
    }

    // 2. Tứ mở (4 liền, mở 2 đầu) -> thắng chắc ở lượt sau
    if (total === 4 && openEnds === 2) {
      return { score: SCORE.LIVE_FOUR, kind: 'live4' };
    }

    // 3. Tứ chặn 1 đầu: nếu đầu mở bên kia là .O (đặt vào thành OXXXXXO bị chặn 2 đầu) -> vô hại!
    if (total === 4 && openEnds === 1) {
      if (openLeft && blkRight) {
        var farL = openLeftIdx - 1;
        if (farL >= 0 && filled[farL] === 'O') return { score: 120, kind: 'dead' };
      }
      if (openRight && blkLeft) {
        var farR = openRightIdx + 1;
        if (farR <= 8 && filled[farR] === 'O') return { score: 120, kind: 'dead' };
      }
      return { score: SCORE.BLOCKED_FOUR, kind: 'block4' };
    }

    // 4. Tứ rời (ví dụ: P.PPP, PP.PP, PPP.P) -> cũng là đe dọa thắng ngay 1 nước!
    if (
      /PPP\.P/.test(filled) ||
      /PP\.PP/.test(filled) ||
      /P\.PPP/.test(filled)
    ) {
      // Đếm riêng kiểm tra xem ô trống có tạo 5 không: bất kỳ mẫu trên đều tạo 5
      // Kiểm tra đặc biệt: nếu 2 đầu mở hai tứ rời đối xứng như .P.PPP. hoặc P.PP.P
      var split4Count = 0;
      if (/P\.PPP/.test(filled)) split4Count++;
      if (/PPP\.P/.test(filled)) split4Count++;
      if (/PP\.PP/.test(filled)) split4Count++;
      if (split4Count >= 2 || /P\.PP\.P/.test(filled)) {
        return { score: SCORE.LIVE_FOUR * 0.9, kind: 'live4' };
      }
      return { score: SCORE.BLOCKED_FOUR * 0.96, kind: 'block4' };
    }

    // 5. Tam mở 2 đầu (.PPP.) có ít nhất 1 ô trống thêm ở hai phía để thành tứ mở
    if (total === 3 && openEnds === 2) {
      var canGrowLeft = openLeftIdx - 1 >= 0 && filled[openLeftIdx - 1] !== 'O';
      var canGrowRight = openRightIdx + 1 <= 8 && filled[openRightIdx + 1] !== 'O';
      if (canGrowLeft || canGrowRight) {
        return { score: SCORE.LIVE_THREE, kind: 'live3' };
      }
      return { score: SCORE.BLOCKED_THREE, kind: 'block3' };
    }

    // 6. Tam rời mở 2 đầu (.PP.P. hoặc .P.PP.)
    if (/\.PP\.P\./.test(filled) || /\.P\.PP\./.test(filled)) {
      return { score: SCORE.SPLIT_LIVE_THREE, kind: 'live3' };
    }

    // 7. Tam chặn 1 đầu (OPPP.. hoặc ..PPPO) hoặc tam rời 1 đầu
    if (total === 3 && openEnds === 1) {
      var twoEmptySide =
        (openLeft && openLeftIdx - 1 >= 0 && filled[openLeftIdx - 1] === '.') ||
        (openRight && openRightIdx + 1 <= 8 && filled[openRightIdx + 1] === '.');
      if (twoEmptySide) {
        return { score: SCORE.BLOCKED_THREE, kind: 'block3' };
      }
      return { score: 350, kind: 'dead' };
    }
    if (/\.PP\.PO|OP\.PP\.|O\.PP\.P|P\.PP\.O|\.P\.PPO|OPP\.P\.|P\.P\.P/.test(filled)) {
      if (/\.[P]{1}\.[P]{1}\.[P]{1}\./.test(filled)) {
        return { score: SCORE.BLOCKED_THREE * 1.4, kind: 'block3' };
      }
      return { score: SCORE.BLOCKED_THREE * 0.78, kind: 'block3' };
    }

    // 8. Nhị mở / nhị rời
    if (total === 2 && openEnds === 2) {
      return { score: SCORE.LIVE_TWO, kind: 'live2' };
    }
    if (/\.P\.P\./.test(filled) || /\.P\.\.P\./.test(filled)) {
      return { score: SCORE.SPLIT_TWO, kind: 'live2' };
    }
    if (total === 2 && openEnds === 1) {
      return { score: SCORE.BLOCKED_TWO, kind: 'block2' };
    }

    // 9. Đơn mở
    if (total === 1 && openEnds === 2) {
      return { score: SCORE.LIVE_ONE, kind: 'live1' };
    }

    return { score: 10, kind: 'none' };
  }

  /** Tính tổng điểm tấn công nếu `player` đặt quân tại (r, c), kèm phát hiện thế đôi. */
  function evaluatePointForPlayer(board, r, c, player) {
    var totalScore = 0;
    var live4 = 0;
    var block4 = 0;
    var live3 = 0;

    for (var i = 0; i < 4; i++) {
      var res = classifyAxis(board, r, c, DIRECTIONS[i][0], DIRECTIONS[i][1], player);
      totalScore += res.score;
      if (res.kind === 'five') {
        return { score: SCORE.FIVE, threat: 'five', live4: 0, block4: 0, live3: 0 };
      }
      if (res.kind === 'live4') live4++;
      else if (res.kind === 'block4') block4++;
      else if (res.kind === 'live3') live3++;
    }

    // Thưởng cực lớn cho các đòn kết hợp không thể chặn (Fork / Thế đôi)
    var threat = 'none';
    if (live4 >= 1) {
      threat = 'live4';
    } else if (block4 >= 2) {
      totalScore += SCORE.DOUBLE_THREAT;
      threat = 'double4';
    } else if (block4 >= 1 && live3 >= 1) {
      totalScore += SCORE.DOUBLE_THREAT * 0.96;
      threat = '4and3';
    } else if (live3 >= 2) {
      totalScore += SCORE.DOUBLE_THREE;
      threat = 'double3';
    } else if (block4 >= 1) {
      threat = 'block4';
    } else if (live3 >= 1) {
      threat = 'live3';
    }

    // Ưu tiên nhẹ vị trí trung tâm khi đầu ván
    var centerBias = (14 - (Math.abs(r - 7) + Math.abs(c - 7))) * 8;
    return {
      score: totalScore + centerBias,
      threat: threat,
      live4: live4,
      block4: block4,
      live3: live3
    };
  }

  /** Đếm số quân đang có trên bàn. */
  function countPieces(board) {
    var count = 0;
    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) {
        if (board[r][c]) count++;
      }
    }
    return count;
  }

  /** Sinh danh sách các ô trống ứng viên trong bán kính `radius` quanh các quân đã đặt. */
  function getCandidateCells(board, radius) {
    var rad = radius || 2;
    var visited = new Uint8Array(SIZE * SIZE);
    var cells = [];
    var hasPiece = false;

    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) {
        if (!board[r][c]) continue;
        hasPiece = true;
        var rMin = Math.max(0, r - rad);
        var rMax = Math.min(SIZE - 1, r + rad);
        var cMin = Math.max(0, c - rad);
        var cMax = Math.min(SIZE - 1, c + rad);
        for (var nr = rMin; nr <= rMax; nr++) {
          for (var nc = cMin; nc <= cMax; nc++) {
            var idx = nr * SIZE + nc;
            if (!board[nr][nc] && !visited[idx]) {
              visited[idx] = 1;
              cells.push({ r: nr, c: nc });
            }
          }
        }
      }
    }

    if (!hasPiece) {
      return [{ r: 7, c: 7 }];
    }
    return cells;
  }

  /** Sắp xếp ứng viên theo tổng điểm tấn công + phòng thủ. */
  function scoreCandidates(board, aiPlayer, defenseMultiplier, radius) {
    var opp = aiPlayer === 'X' ? 'O' : 'X';
    var candidates = getCandidateCells(board, radius || 2);
    var scored = [];

    for (var i = 0; i < candidates.length; i++) {
      var cell = candidates[i];
      var atk = evaluatePointForPlayer(board, cell.r, cell.c, aiPlayer);
      var def = evaluatePointForPlayer(board, cell.r, cell.c, opp);

      // Cộng điểm: cân bằng tấn công chủ động và phòng thủ chặn nước 3/4
      var combined = atk.score + def.score * defenseMultiplier;

      scored.push({
        r: cell.r,
        c: cell.c,
        score: combined,
        atk: atk,
        def: def
      });
    }

    scored.sort(function (a, b) {
      return b.score - a.score;
    });
    return scored;
  }

  /** Kiểm tra nhanh ô (r, c) vừa đặt có tạo thành >= 5 quân liên tiếp và KHÔNG bị đối thủ chặn 2 đầu không. */
  function isWinningMove(board, r, c, player) {
    var opp = player === 'X' ? 'O' : 'X';
    for (var i = 0; i < 4; i++) {
      var dr = DIRECTIONS[i][0];
      var dc = DIRECTIONS[i][1];
      var s = 1;
      while (inBounds(r + dr * s, c + dc * s) && board[r + dr * s][c + dc * s] === player) s++;
      var t = 1;
      while (inBounds(r - dr * t, c - dc * t) && board[r - dr * t][c - dc * t] === player) t++;
      if (s + t - 1 >= 5) {
        var br = r - dr * t, bc = c - dc * t;
        var ar = r + dr * s, ac = c + dc * s;
        var blockedBefore = inBounds(br, bc) && board[br][bc] === opp;
        var blockedAfter = inBounds(ar, ac) && board[ar][ac] === opp;
        if (!(blockedBefore && blockedAfter)) return true;
      }
    }
    return false;
  }

  /** Đánh giá tĩnh toàn bàn cho nhánh lá của Alpha-Beta Minimax (nhanh, tập trung vào đe dọa). */
  function evaluateBoardHeuristic(board, aiPlayer) {
    var opp = aiPlayer === 'X' ? 'O' : 'X';
    var candidates = getCandidateCells(board, 1);
    var bestAi = 0;
    var bestOpp = 0;
    var sumAi = 0;
    var sumOpp = 0;

    for (var i = 0; i < candidates.length; i++) {
      var cell = candidates[i];
      var a = evaluatePointForPlayer(board, cell.r, cell.c, aiPlayer);
      var d = evaluatePointForPlayer(board, cell.r, cell.c, opp);

      if (a.score > bestAi) bestAi = a.score;
      if (d.score > bestOpp) bestOpp = d.score;
      sumAi += Math.min(a.score, 200000) * 0.12;
      sumOpp += Math.min(d.score, 200000) * 0.14;
    }

    // Ưu tiên phòng thủ một chút nếu đối thủ có nước mở nguy hiểm
    return (bestAi + sumAi) - (bestOpp * 1.18 + sumOpp);
  }

  /** Minimax có cắt tỉa Alpha-Beta cho chế độ Khó. */
  function minimax(board, depth, alpha, beta, maximizing, aiPlayer, deadline, lastR, lastC) {
    var opp = aiPlayer === 'X' ? 'O' : 'X';
    var mover = maximizing ? aiPlayer : opp;

    if (Date.now() > deadline || depth === 0) {
      return evaluateBoardHeuristic(board, aiPlayer);
    }

    var pool = scoreCandidates(board, mover, 1.08, 2);
    var width = depth >= 2 ? 7 : 6;
    var limit = Math.min(width, pool.length);

    if (limit === 0) return 0;

    if (maximizing) {
      var maxEval = -Infinity;
      for (var i = 0; i < limit; i++) {
        var m = pool[i];
        if (m.atk.threat === 'five') return SCORE.FIVE - (4 - depth) * 10000;
        board[m.r][m.c] = aiPlayer;
        var val = minimax(board, depth - 1, alpha, beta, false, aiPlayer, deadline, m.r, m.c);
        board[m.r][m.c] = null;

        if (val > maxEval) maxEval = val;
        if (val > alpha) alpha = val;
        if (beta <= alpha) break;
      }
      return maxEval;
    } else {
      var minEval = Infinity;
      for (var j = 0; j < limit; j++) {
        var om = pool[j];
        if (om.atk.threat === 'five') return -SCORE.FIVE + (4 - depth) * 10000;
        board[om.r][om.c] = opp;
        var oVal = minimax(board, depth - 1, alpha, beta, true, aiPlayer, deadline, om.r, om.c);
        board[om.r][om.c] = null;

        if (oVal < minEval) minEval = oVal;
        if (oVal < beta) beta = oVal;
        if (beta <= alpha) break;
      }
      return minEval;
    }
  }

  /** Chế độ Dễ: thiên về đánh gần, thỉnh thoảng bỏ lỡ nước chặn. */
  function pickEasyMove(board, aiPlayer) {
    var scored = scoreCandidates(board, aiPlayer, 0.72, 1);
    if (scored.length === 0) return { r: 7, c: 7 };

    // Thắng ngay với xác suất 65%
    if (scored[0].atk.threat === 'five' && Math.random() < 0.65) {
      return { r: scored[0].r, c: scored[0].c };
    }
    // Chặn tứ của người chơi với xác suất 45%
    for (var i = 0; i < Math.min(4, scored.length); i++) {
      if (scored[i].def.threat === 'five' && Math.random() < 0.45) {
        return { r: scored[i].r, c: scored[i].c };
      }
    }

    // Chọn ngẫu nhiên trong nhóm 6 ứng viên tốt đầu
    var topK = Math.min(6, scored.length);
    var weights = [];
    var sum = 0;
    for (var j = 0; j < topK; j++) {
      var w = topK - j;
      weights.push(w);
      sum += w;
    }
    var roll = Math.random() * sum;
    var acc = 0;
    for (var k = 0; k < topK; k++) {
      acc += weights[k];
      if (roll <= acc) return { r: scored[k].r, c: scored[k].c };
    }
    return { r: scored[0].r, c: scored[0].c };
  }

  /** Chế độ Trung bình: luôn thắng/chặn nước 4, biết chặn nước 3 mở & ưu tiên điểm cao. */
  function pickMediumMove(board, aiPlayer) {
    var scored = scoreCandidates(board, aiPlayer, 1.05, 2);
    if (scored.length === 0) return { r: 7, c: 7 };

    var best;
    // 1. Thắng ngay
    for (var i = 0; i < scored.length; i++) {
      if (scored[i].atk.threat === 'five') return { r: scored[i].r, c: scored[i].c };
    }
    // 2. Chặn thắng ngay của đối thủ (nước 4)
    for (var j = 0; j < scored.length; j++) {
      if (scored[j].def.threat === 'five') return { r: scored[j].r, c: scored[j].c };
    }
    // 3. Tạo tứ mở / chặn tứ mở / chặn nước đôi
    for (var a = 0; a < scored.length; a++) {
      if (scored[a].atk.threat === 'live4') return { r: scored[a].r, c: scored[a].c };
    }
    for (var b = 0; b < scored.length; b++) {
      if (scored[b].def.threat === 'live4') return { r: scored[b].r, c: scored[b].c };
    }

    // 4. Chọn linh hoạt giữa top 2 nếu điểm sát nhau
    if (scored.length >= 2 && scored[1].score >= scored[0].score * 0.88 && Math.random() < 0.25) {
      best = scored[1];
    } else {
      best = scored[0];
    }
    return { r: best.r, c: best.c };
  }

  /** Chế độ Khó: chiến thuật tức thời + chặn nước 3/4 + thế đôi + Alpha-Beta depth 3. */
  function pickHardMove(board, aiPlayer) {
    var pieces = countPieces(board);
    if (pieces === 0) return { r: 7, c: 7 };
    if (pieces === 1) {
      // Đáp trả sát ô đầu tiên ở phía hướng trung tâm
      var first = null;
      for (var r = 0; r < SIZE && !first; r++) {
        for (var c = 0; c < SIZE; c++) {
          if (board[r][c]) { first = { r: r, c: c }; break; }
        }
      }
      var dr = first.r < 7 ? 1 : (first.r > 7 ? -1 : 1);
      var dc = first.c < 7 ? 1 : (first.c > 7 ? -1 : 1);
      var nr = Math.min(SIZE - 1, Math.max(0, first.r + dr));
      var nc = Math.min(SIZE - 1, Math.max(0, first.c + dc));
      if (!board[nr][nc]) return { r: nr, c: nc };
    }

    var scored = scoreCandidates(board, aiPlayer, 1.15, 2);
    if (scored.length === 0) return { r: 7, c: 7 };

    // 1. Thắng ngay lập tức
    for (var i = 0; i < scored.length; i++) {
      if (scored[i].atk.threat === 'five') return { r: scored[i].r, c: scored[i].c };
    }
    // 2. Bắt buộc chặn 5 của đối thủ
    for (var j = 0; j < scored.length; j++) {
      if (scored[j].def.threat === 'five') return { r: scored[j].r, c: scored[j].c };
    }
    // 3. Tạo tứ mở (chắc thắng sau 1 nước)
    for (var a = 0; a < scored.length; a++) {
      if (scored[a].atk.threat === 'live4') return { r: scored[a].r, c: scored[a].c };
    }
    // 4. Tạo đòn kép 4-4 hoặc 4-3
    for (var b = 0; b < scored.length; b++) {
      if (scored[b].atk.threat === 'double4' || scored[b].atk.threat === '4and3') {
        return { r: scored[b].r, c: scored[b].c };
      }
    }
    // 5. Chặn tứ mở / 4-4 / 4-3 của đối thủ (phòng thủ tuyệt đối)
    for (var d = 0; d < scored.length; d++) {
      if (scored[d].def.threat === 'live4' || scored[d].def.threat === 'double4' || scored[d].def.threat === '4and3') {
        return { r: scored[d].r, c: scored[d].c };
      }
    }
    // 6. Tạo 3-3 mở hoặc chặn 3-3 mở
    for (var e = 0; e < scored.length; e++) {
      if (scored[e].atk.threat === 'double3') return { r: scored[e].r, c: scored[e].c };
    }
    for (var f = 0; f < scored.length; f++) {
      if (scored[f].def.threat === 'double3') return { r: scored[f].r, c: scored[f].c };
    }

    // 7. Chạy Alpha-Beta Minimax (depth = 2 phản hồi đối thủ + tấn công nối tiếp) với giới hạn 220ms
    var deadline = Date.now() + 220;
    var rootWidth = Math.min(9, scored.length);
    var bestMove = { r: scored[0].r, c: scored[0].c };
    var bestVal = -Infinity;

    for (var k = 0; k < rootWidth; k++) {
      var cand = scored[k];
      board[cand.r][cand.c] = aiPlayer;
      var moveVal = minimax(board, 2, -Infinity, Infinity, false, aiPlayer, deadline, cand.r, cand.c);
      board[cand.r][cand.c] = null;

      // Pha trộn nhỏ điểm heuristic gốc để phá vỡ thế hòa
      var blended = moveVal + cand.score * 0.08;
      if (blended > bestVal) {
        bestVal = blended;
        bestMove = { r: cand.r, c: cand.c };
      }
      if (Date.now() > deadline) break;
    }

    return bestMove;
  }

  var CaroAI = {
    SIZE: SIZE,
    isWinningMove: isWinningMove,
    evaluatePointForPlayer: evaluatePointForPlayer,

    /**
     * Chọn nước đi tốt nhất cho AI.
     * @param {Array<Array<string|null>>} board - ma trận 15x15 chứa 'X', 'O', hoặc null
     * @param {'X'|'O'} aiPlayer
     * @param {'easy'|'medium'|'hard'} difficulty
     * @returns {{r: number, c: number}}
     */
    chooseMove: function (board, aiPlayer, difficulty) {
      // Sao chép nhẹ bàn cờ để đảm bảo hàm thuần khiết, không làm biến đổi state thật
      var copy = board.map(function (row) { return row.slice(); });
      if (difficulty === 'easy') return pickEasyMove(copy, aiPlayer);
      if (difficulty === 'medium') return pickMediumMove(copy, aiPlayer);
      return pickHardMove(copy, aiPlayer);
    }
  };

  global.CaroAI = CaroAI;
})(window);
