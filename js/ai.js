/* =========================================================
   XO Studio — Game Engine & Minimax / Tactical AI
   Supports 3x3, Infinity 3x3 (max 3 pieces/player), 4x4, & Obstacle Puzzles
   ========================================================= */
window.XOStudio = window.XOStudio || {};

(function (ns) {
  function getWinningLines(size) {
    const lines = [];
    // Rows
    for (let r = 0; r < size; r++) {
      const line = [];
      for (let c = 0; c < size; c++) line.push(r * size + c);
      lines.push(line);
    }
    // Cols
    for (let c = 0; c < size; c++) {
      const line = [];
      for (let r = 0; r < size; r++) line.push(r * size + c);
      lines.push(line);
    }
    // Main diagonal
    const d1 = [];
    const d2 = [];
    for (let i = 0; i < size; i++) {
      d1.push(i * size + i);
      d2.push(i * size + (size - 1 - i));
    }
    lines.push(d1, d2);
    return lines;
  }

  function checkWinner(board, size) {
    const lines = getWinningLines(size);
    for (const line of lines) {
      const first = board[line[0]];
      if (first !== 'X' && first !== 'O') continue;
      if (line.every((idx) => board[idx] === first)) {
        return { winner: first, line };
      }
    }
    return null;
  }

  function getEmptyIndices(board) {
    const res = [];
    for (let i = 0; i < board.length; i++) {
      if (board[i] === '') res.push(i);
    }
    return res;
  }

  function opponentOf(player) {
    return player === 'X' ? 'O' : 'X';
  }

  // Simulate move including Infinity Mode FIFO rule
  function simulateMove(board, queues, idx, player, mode) {
    const nextBoard = [...board];
    const nextQueues = {
      X: [...(queues?.X || [])],
      O: [...(queues?.O || [])]
    };

    if (mode === 'infinity' && nextQueues[player].length >= 3) {
      const oldest = nextQueues[player].shift();
      nextBoard[oldest] = '';
    }
    nextBoard[idx] = player;
    nextQueues[player].push(idx);
    return { board: nextBoard, queues: nextQueues };
  }

  // Heuristic evaluation for 4x4 or depth-capped searches
  function evaluateHeuristic(board, size, aiPlayer) {
    const opp = opponentOf(aiPlayer);
    const lines = getWinningLines(size);
    let score = 0;
    for (const line of lines) {
      let aiCount = 0;
      let oppCount = 0;
      let blocked = false;
      for (const idx of line) {
        if (board[idx] === '#') {
          blocked = true;
          break;
        }
        if (board[idx] === aiPlayer) aiCount++;
        else if (board[idx] === opp) oppCount++;
      }
      if (blocked) continue;
      if (aiCount > 0 && oppCount === 0) {
        score += Math.pow(6, aiCount);
      } else if (oppCount > 0 && aiCount === 0) {
        score -= Math.pow(6.5, oppCount);
      }
    }
    return score;
  }

  function minimax(board, queues, size, mode, depth, maxDepth, isMax, aiPlayer, alpha, beta) {
    const win = checkWinner(board, size);
    const opp = opponentOf(aiPlayer);
    if (win) {
      return win.winner === aiPlayer ? 10000 - depth * 10 : -10000 + depth * 10;
    }
    const empties = getEmptyIndices(board);
    if (empties.length === 0) return 0;
    if (depth >= maxDepth) {
      return evaluateHeuristic(board, size, aiPlayer);
    }

    if (isMax) {
      let best = -Infinity;
      for (const idx of empties) {
        const sim = simulateMove(board, queues, idx, aiPlayer, mode);
        const val = minimax(sim.board, sim.queues, size, mode, depth + 1, maxDepth, false, aiPlayer, alpha, beta);
        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const idx of empties) {
        const sim = simulateMove(board, queues, idx, opp, mode);
        const val = minimax(sim.board, sim.queues, size, mode, depth + 1, maxDepth, true, aiPlayer, alpha, beta);
        if (val < best) best = val;
        if (best < beta) beta = best;
        if (beta <= alpha) break;
      }
      return best;
    }
  }

  // Find immediate winning move for a given player
  function findImmediateWin(board, queues, size, mode, player) {
    const empties = getEmptyIndices(board);
    for (const idx of empties) {
      const sim = simulateMove(board, queues, idx, player, mode);
      const win = checkWinner(sim.board, size);
      if (win && win.winner === player) return idx;
    }
    return -1;
  }

  function computeBestMoveWithReason(board, queues, size, mode, player) {
    const empties = getEmptyIndices(board);
    if (empties.length === 0) return null;

    const opp = opponentOf(player);

    // 1. Immediate win
    const winIdx = findImmediateWin(board, queues, size, mode, player);
    if (winIdx !== -1) {
      return { index: winIdx, reasonKey: 'hintReasonWin' };
    }

    // 2. Immediate block
    const blockIdx = findImmediateWin(board, queues, size, mode, opp);
    if (blockIdx !== -1) {
      return { index: blockIdx, reasonKey: 'hintReasonBlock' };
    }

    // 3. Full Minimax (3x3 classic/puzzle) or depth-limited Alpha-Beta (Infinity / 4x4)
    let maxDepth = 9;
    if (mode === 'infinity') maxDepth = 6;
    if (size === 4) maxDepth = empties.length > 10 ? 3 : 4;

    // Speed up opening on empty 3x3/4x4 board
    if (empties.length === 9 && size === 3) {
      return { index: 4, reasonKey: 'hintReasonCenter3' };
    }
    if (empties.length === 16 && size === 4) {
      const centers = [5, 6, 9, 10];
      const pick = centers[Math.floor(Math.random() * centers.length)];
      return { index: pick, reasonKey: 'hintReasonCenter4' };
    }

    let bestScore = -Infinity;
    let bestMoves = [];

    for (const idx of empties) {
      const sim = simulateMove(board, queues, idx, player, mode);
      const score = minimax(sim.board, sim.queues, size, mode, 1, maxDepth, false, player, -Infinity, Infinity);
      if (score > bestScore) {
        bestScore = score;
        bestMoves = [idx];
      } else if (score === bestScore) {
        bestMoves.push(idx);
      }
    }

    const chosen = bestMoves[Math.floor(Math.random() * bestMoves.length)];
    let reasonKey = 'hintReasonDefault';
    if (size === 3 && chosen === 4) {
      reasonKey = 'hintReasonCore';
    } else if (size === 3 && [0, 2, 6, 8].includes(chosen)) {
      reasonKey = 'hintReasonCorner';
    } else if (mode === 'infinity') {
      reasonKey = 'hintReasonInfinity';
    }

    return { index: chosen, reasonKey };
  }

  function chooseAIMove(board, queues, size, mode, aiPlayer, difficulty) {
    const empties = getEmptyIndices(board);
    if (empties.length === 0) return -1;

    if (difficulty === 'easy') {
      // 70% random, 30% tactical
      if (Math.random() < 0.7) {
        return empties[Math.floor(Math.random() * empties.length)];
      }
    }

    if (difficulty === 'medium') {
      const winIdx = findImmediateWin(board, queues, size, mode, aiPlayer);
      if (winIdx !== -1) return winIdx;
      const blockIdx = findImmediateWin(board, queues, size, mode, opponentOf(aiPlayer));
      if (blockIdx !== -1 && Math.random() < 0.85) return blockIdx;
      if (Math.random() < 0.4) {
        return empties[Math.floor(Math.random() * empties.length)];
      }
    }

    const best = computeBestMoveWithReason(board, queues, size, mode, aiPlayer);
    return best ? best.index : empties[0];
  }

  ns.Engine = {
    getWinningLines,
    checkWinner,
    getEmptyIndices,
    opponentOf,
    simulateMove,
    computeBestMoveWithReason,
    chooseAIMove
  };
})(window.XOStudio);
