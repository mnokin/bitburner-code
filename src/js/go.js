/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog("ALL");
  ns.ui.openTail();
  ns.ui.resizeTail(540, 240);

  /** @type {GoOpponent[]} */
  const opponents = [
    "No AI", "Netburners", "Slum Snakes", "The Black Hand",
    "Tetrads", "Daedalus", "Illuminati", "????????????"
  ];
  const opponentArg = ns.args[0];
  const OPPONENT = opponentArg === undefined
    ? "The Black Hand"
    : opponents.find(opponent => opponent === opponentArg);
  if (OPPONENT === undefined) {
    ns.tprint(`ERREUR : adversaire IPvGO invalide. Choix possibles : ${opponents.join(", ")}`);
    return;
  }

  const requestedBoardSize = ns.args[1] === undefined ? 7 : Number(ns.args[1]);
  /** @type {(5 | 7 | 9 | 13)[]} */
  const boardSizes = [5, 7, 9, 13];
  const BOARD_SIZE = boardSizes.find(size => size === requestedBoardSize);
  if (BOARD_SIZE === undefined) {
    ns.tprint("ERREUR : taille de plateau IPvGO invalide. Valeurs possibles : 5, 7, 9 ou 13.");
    return;
  }

  let sessionWins = 0;
  let sessionLosses = 0;
  let currentStreak = 0;
  let movesPlayed = 0;

  // Lance ou reprend une partie
  ns.go.resetBoardState(OPPONENT, BOARD_SIZE);

  while (true) {
    const board = ns.go.getBoardState();
    const validMoves = ns.go.analysis.getValidMoves();
    const moveHistory = ns.go.getMoveHistory();
    const gameState = ns.go.getGameState();

    // Mise à jour du tableau de bord
    updateTail(ns, OPPONENT, BOARD_SIZE, sessionWins, sessionLosses, currentStreak, movesPlayed, gameState);

    // Fin de partie détectée
    if (gameState.currentPlayer === "None") {
      const won = gameState.blackScore > gameState.whiteScore;
      if (won) {
        sessionWins++;
        currentStreak = currentStreak >= 0 ? currentStreak + 1 : 1;
      } else {
        sessionLosses++;
        currentStreak = currentStreak <= 0 ? currentStreak - 1 : -1;
      }

      movesPlayed = 0;
      updateTail(ns, OPPONENT, BOARD_SIZE, sessionWins, sessionLosses, currentStreak, movesPlayed, gameState);
      await ns.sleep(400);
      ns.go.resetBoardState(OPPONENT, BOARD_SIZE);
      continue;
    }

    // Tour du joueur (Noir = "Black", représenté par "X" sur le plateau)
    if (gameState.currentPlayer === "Black") {
      const move = chooseBestMove(board, validMoves, moveHistory);
      if (move) {
        await ns.go.makeMove(move[0], move[1]);
        movesPlayed++;
      } else {
        await ns.go.passTurn();
      }
    } else {
      await ns.sleep(50);
    }
  }
}

function updateTail(ns, opponent, size, wins, losses, streak, moves, gameState) {
  ns.clearLog();
  const stats = ns.go.analysis.getStats()?.[opponent];
  const streakStr = streak > 0 ? `+${streak} 🔥` : `${streak}`;

  const blackScore = Number(gameState?.blackScore ?? 0).toFixed(1);
  const whiteScore = Number(gameState?.whiteScore ?? 0).toFixed(1);

  ns.print(`⚫⚪ IPvGO BOT | Adversaire : ${opponent} (${size}x${size})`);
  ns.print("------------------------------------------------------------");
  ns.print(`Session       : ${wins} Victoires / ${losses} Défaites (Série : ${streakStr})`);
  ns.print(`Score plateau : Noir (Toi) ${blackScore} vs Blanc ${whiteScore} | Coup #${moves}`);

  if (stats) {
    const nodePower = Number(stats.nodePower ?? 0).toFixed(0);
    const bonusPct = Number(((stats.bonusPercent ?? 1) - 1) * 100).toFixed(2);
    ns.print("------------------------------------------------------------");
    ns.print(`Total Faction : ${stats.wins ?? 0}W / ${stats.losses ?? 0}L | Meilleure série : ${stats.highestWinStreak ?? 0}`);
    ns.print(`Nœuds capturés: ${stats.nodes ?? 0} (Puissance : ${nodePower})`);
    ns.print(`Bonus actif   : +${bonusPct}% ${stats.bonusDescription ?? ""}`);
  }
}

function chooseBestMove(board, validMoves, moveHistory) {
  const size = board.length;
  const history = new Set(moveHistory.map(boardKey));
  const candidates = [];

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      if (!validMoves[x][y]) continue;

      const result = playMove(board, x, y, "X", history);
      if (!result) continue;
      candidates.push({
        move: [x, y],
        board: result.board,
        captures: result.captures,
        score: evaluateBoard(result.board) + result.captures * 2,
        tieBreak: Math.random(),
      });
    }
  }

  if (candidates.length === 0) return null;

  // Search replies for the strongest first moves, keeping work bounded on 13x13 boards.
  candidates.sort((a, b) => b.score - a.score || b.tieBreak - a.tieBreak);
  const bestCandidates = candidates.slice(0, 10);
  let bestScore = -Infinity;
  let bestMoves = [];

  for (const candidate of bestCandidates) {
    let worstReplyScore = candidate.score;
    for (let x = 0; x < size; x++) {
      for (let y = 0; y < size; y++) {
        if (candidate.board[x][y] !== ".") continue;
        const reply = playMove(candidate.board, x, y, "O", history);
        if (!reply) continue;

        const score = evaluateBoard(reply.board) +
          (candidate.captures - reply.captures) * 2;
        worstReplyScore = Math.min(worstReplyScore, score);
      }
    }

    if (worstReplyScore > bestScore) {
      bestScore = worstReplyScore;
      bestMoves = [candidate.move];
    } else if (worstReplyScore === bestScore) {
      bestMoves.push(candidate.move);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}

function playMove(board, x, y, color, history) {
  const size = board.length;
  if (board[x][y] !== ".") return null;

  const next = board.map(column => column.split(""));
  next[x][y] = color;
  const enemy = color === "X" ? "O" : "X";
  const checked = new Set();
  let captures = 0;

  for (const [nx, ny] of neighbors(x, y, size)) {
    if (next[nx][ny] !== enemy) continue;
    const group = getGroup(next, nx, ny);
    const key = group.stones[0];
    if (checked.has(key)) continue;
    checked.add(key);

    if (group.liberties.size === 0) {
      captures += group.stones.length;
      for (const stone of group.stones) {
        next[Math.floor(stone / size)][stone % size] = ".";
      }
    }
  }

  if (getGroup(next, x, y).liberties.size === 0) return null;

  const nextBoard = next.map(column => column.join(""));
  if (history.has(boardKey(nextBoard))) return null;
  return { board: nextBoard, captures };
}

function getGroup(board, x, y) {
  const size = board.length;
  const color = board[x][y];
  const stones = [];
  const liberties = new Set();
  const visited = new Set([x * size + y]);
  const queue = [[x, y]];

  for (let i = 0; i < queue.length; i++) {
    const [cx, cy] = queue[i];
    stones.push(cx * size + cy);
    for (const [nx, ny] of neighbors(cx, cy, size)) {
      const key = nx * size + ny;
      if (board[nx][ny] === ".") {
        liberties.add(key);
      } else if (board[nx][ny] === color && !visited.has(key)) {
        visited.add(key);
        queue.push([nx, ny]);
      }
    }
  }

  return { stones, liberties };
}

function evaluateBoard(board) {
  const size = board.length;
  let score = 0;
  const visited = new Set();

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      if (board[x][y] !== "." || visited.has(x * size + y)) continue;

      const region = [];
      const borders = new Set();
      const queue = [[x, y]];
      visited.add(x * size + y);
      for (let i = 0; i < queue.length; i++) {
        const [cx, cy] = queue[i];
        region.push([cx, cy]);
        for (const [nx, ny] of neighbors(cx, cy, size)) {
          const cell = board[nx][ny];
          if (cell === ".") {
            const key = nx * size + ny;
            if (!visited.has(key)) {
              visited.add(key);
              queue.push([nx, ny]);
            }
          } else if (cell === "X" || cell === "O") {
            borders.add(cell);
          }
        }
      }

      if (borders.size === 1) {
        score += (borders.has("X") ? 1 : -1) * region.length;
      } else if (borders.size === 2) {
        score += (borders.has("X") ? 1 : -1) * 0.1 * region.length;
      }
    }
  }

  const checked = new Set();
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      const color = board[x][y];
      if (color !== "X" && color !== "O") continue;
      const key = x * size + y;
      if (checked.has(key)) continue;

      const group = getGroup(board, x, y);
      for (const stone of group.stones) checked.add(stone);
      const sign = color === "X" ? 1 : -1;
      const edgeDistance = Math.min(x, y, size - 1 - x, size - 1 - y);
      score += sign * (0.15 + Math.max(-0.2, 0.45 - Math.abs(edgeDistance - 2) * 0.08));

      if (group.liberties.size === 1) {
        score -= sign * group.stones.length * 5;
      } else if (group.liberties.size === 2) {
        score -= sign * group.stones.length * 0.75;
      }
    }
  }

  return score;
}

function neighbors(x, y, size) {
  const points = [];
  if (x > 0) points.push([x - 1, y]);
  if (x < size - 1) points.push([x + 1, y]);
  if (y > 0) points.push([x, y - 1]);
  if (y < size - 1) points.push([x, y + 1]);
  return points;
}

function boardKey(board) {
  return board.join("|");
}
