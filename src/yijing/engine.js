/* ================================================================
   弈境 · 围棋引擎（纯函数式核心，无任何外部依赖）
   - 规则：气、提子、禁入点、打劫、停一手、中国规则数子
   - 棋力：四档启发式 + 限宽 Alpha-Beta 推演
   ================================================================ */
function createGoEngine() {
  'use strict';

  const BLACK = 1;
  const WHITE = 2;
  const EMPTY = 0;
  const PASS = -1;
  const LETTERS = 'ABCDEFGHJKLMNOPQRST';
  const geometryCache = Object.create(null);
  const TIME_UP = { timedOut: true };

  function otherColor(color) {
    return color === BLACK ? WHITE : BLACK;
  }

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  /* ---------- 几何：相邻点、星位、角落开局点 ---------- */
  function starPoints(size) {
    if (size === 9) {
      return [[2, 2], [2, 6], [4, 4], [6, 2], [6, 6]];
    }
    if (size === 13) {
      return [[3, 3], [3, 9], [6, 6], [9, 3], [9, 9]];
    }
    if (size === 19) {
      const starLines = [3, 9, 15];
      const points = [];
      for (const r of starLines) {
        for (const c of starLines) points.push([r, c]);
      }
      return points;
    }
    const lo = Math.max(1, Math.floor(size / 3) - 1);
    const hi = size - 1 - lo;
    return [[lo, lo], [lo, hi], [hi, lo], [hi, hi]];
  }

  function geometry(size) {
    const key = String(size);
    if (geometryCache[key]) return geometryCache[key];
    const n = size * size;
    const neighbors = new Array(n);
    const edgeRow = new Uint8Array(n);
    const edgeCol = new Uint8Array(n);
    const opening = new Uint8Array(n);

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const idx = r * size + c;
        const list = [];
        if (r > 0) list.push(idx - size);
        if (r < size - 1) list.push(idx + size);
        if (c > 0) list.push(idx - 1);
        if (c < size - 1) list.push(idx + 1);
        neighbors[idx] = list;
        edgeRow[idx] = Math.min(r, size - 1 - r);
        edgeCol[idx] = Math.min(c, size - 1 - c);
        // 四角的 3-3、3-4、4-3、4-4 一带：布局阶段的候选手。
        if (edgeRow[idx] >= 2 && edgeRow[idx] <= 3 && edgeCol[idx] >= 2 && edgeCol[idx] <= 3) {
          opening[idx] = 1;
        }
      }
    }

    const stars = starPoints(size).map(([r, c]) => {
      return { row: r, col: c, idx: r * size + c };
    });

    const geo = {
      size,
      count: n,
      neighbors,
      edgeRow,
      edgeCol,
      opening,
      stars,
      letters: LETTERS.slice(0, size),
    };
    geometryCache[key] = geo;
    return geo;
  }

  function coordinateName(size, idx) {
    if (idx === PASS) return '停一手';
    if (idx < 0 || idx >= size * size) return '';
    const col = idx % size;
    const row = Math.floor(idx / size);
    return LETTERS[col] + String(size - row);
  }

  function errorMessage(code) {
    switch (code) {
      case 'ko': return '打劫：不能立即回提，请先在别处落一子。';
      case 'suicide': return '禁入点：落子后无气，也不能提掉对方。';
      case 'occupied': return '这里已经有棋子了。';
      case 'ended': return '本局已经结束。';
      case 'invalid': return '这里不是棋盘上的交叉点。';
      default: return '这一手不能落在那里。';
    }
  }

  /* ---------- 气与棋块 ---------- */
  function groupFrom(board, geo, start) {
    if (board[start] === EMPTY) return null;
    const color = board[start];
    const visited = new Uint8Array(geo.count);
    const libertySeen = new Uint8Array(geo.count);
    const stack = [start];
    const stones = [];
    const liberties = [];
    visited[start] = 1;

    while (stack.length) {
      const point = stack.pop();
      stones.push(point);
      const nbs = geo.neighbors[point];
      for (let i = 0; i < nbs.length; i++) {
        const nb = nbs[i];
        if (board[nb] === EMPTY) {
          if (!libertySeen[nb]) {
            libertySeen[nb] = 1;
            liberties.push(nb);
          }
        } else if (board[nb] === color && !visited[nb]) {
          visited[nb] = 1;
          stack.push(nb);
        }
      }
    }
    return { color, stones, liberties, libCount: liberties.length };
  }

  function buildGroups(board, geo) {
    const n = geo.count;
    const groupAt = new Int16Array(n);
    groupAt.fill(-1);
    const visited = new Uint8Array(n);
    const libertyStamp = new Int32Array(n);
    const groups = [];
    let stamp = 0;
    let nextGroupId = 0;

    for (let start = 0; start < n; start++) {
      if (board[start] === EMPTY || visited[start]) continue;
      const color = board[start];
      const stack = [start];
      const stones = [];
      const liberties = [];
      const gid = nextGroupId++;
      visited[start] = 1;
      stamp++;

      while (stack.length) {
        const point = stack.pop();
        stones.push(point);
        groupAt[point] = gid;
        const nbs = geo.neighbors[point];
        for (let i = 0; i < nbs.length; i++) {
          const nb = nbs[i];
          if (board[nb] === EMPTY) {
            if (libertyStamp[nb] !== stamp) {
              libertyStamp[nb] = stamp;
              liberties.push(nb);
            }
          } else if (board[nb] === color && !visited[nb]) {
            visited[nb] = 1;
            stack.push(nb);
          }
        }
      }
      groups.push({ id: gid, color, stones, liberties, libCount: liberties.length });
    }
    return { groups, groupAt, count: groups.length };
  }

  /* ---------- 空区归属（是否被某一方完全包围） ---------- */
  function classifyEmptyRegions(board, geo) {
    const n = geo.count;
    const visited = new Uint8Array(n);
    const regionId = new Int32Array(n);
    regionId.fill(-1);
    const owner = new Uint8Array(n);
    const regionSize = new Uint16Array(n);
    const regions = [];

    for (let start = 0; start < n; start++) {
      if (board[start] !== EMPTY || visited[start]) continue;
      const stack = [start];
      const points = [];
      visited[start] = 1;
      let boundaryMask = 0;

      while (stack.length) {
        const point = stack.pop();
        points.push(point);
        const nbs = geo.neighbors[point];
        for (let i = 0; i < nbs.length; i++) {
          const nb = nbs[i];
          if (board[nb] === EMPTY) {
            if (!visited[nb]) {
              visited[nb] = 1;
              stack.push(nb);
            }
          } else {
            boundaryMask |= board[nb] === BLACK ? 1 : 2;
          }
        }
      }

      const rid = regions.length;
      const regionOwner = boundaryMask === 1 ? BLACK : boundaryMask === 2 ? WHITE : EMPTY;
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        regionId[p] = rid;
        owner[p] = regionOwner;
        regionSize[p] = points.length;
      }
      regions.push({ id: rid, owner: regionOwner, size: points.length, points });
    }
    return { owner, regionId, regionSize, regions };
  }

  /* ---------- 影响力场：用于形势判断与选点参考 ---------- */
  function influenceFields(board, geo) {
    const n = geo.count;
    const size = geo.size;
    const black = new Float32Array(n);
    const white = new Float32Array(n);
    const weights = [0, 1, 0.42, 0.16];
    const target = (color) => (color === BLACK ? black : white);

    for (let idx = 0; idx < n; idx++) {
      const color = board[idx];
      if (color === EMPTY) continue;
      const field = target(color);
      const r0 = Math.floor(idx / size);
      const c0 = idx % size;
      for (let dr = -3; dr <= 3; dr++) {
        const r = r0 + dr;
        if (r < 0 || r >= size) continue;
        const adr = dr < 0 ? -dr : dr;
        for (let dc = -3; dc <= 3; dc++) {
          const c = c0 + dc;
          if (c < 0 || c >= size) continue;
          const adc = dc < 0 ? -dc : dc;
          const dist = adr > adc ? adr : adc;
          if (dist === 0) continue;
          field[r * size + c] += weights[dist];
        }
      }
    }
    return { black, white };
  }

  // 中盘判断“成空”时只采信真正被围住、且不算过大的空区。
  // 盘上只有一颗子时，其余整盘空点虽然边界只有这一色，却显然还不是铁空。
  function secureRegionLimit(geo) {
    return Math.max(4, Math.floor(geo.count * 0.4));
  }

  function emptyRegionInfo(board, geo) {
    const n = geo.count;
    const visited = new Uint8Array(n);
    const owner = new Uint8Array(n);
    const regionSize = new Uint16Array(n);
    for (let start = 0; start < n; start++) {
      if (board[start] !== EMPTY || visited[start]) continue;
      const stack = [start];
      const points = [];
      visited[start] = 1;
      let mask = 0;
      while (stack.length) {
        const p = stack.pop();
        points.push(p);
        const nbs = geo.neighbors[p];
        for (let i = 0; i < nbs.length; i++) {
          const nb = nbs[i];
          if (board[nb] === EMPTY) {
            if (!visited[nb]) {
              visited[nb] = 1;
              stack.push(nb);
            }
          } else {
            mask |= board[nb] === BLACK ? 1 : 2;
          }
        }
      }
      const regionOwner = mask === 1 ? BLACK : mask === 2 ? WHITE : EMPTY;
      for (let i = 0; i < points.length; i++) {
        owner[points[i]] = regionOwner;
        regionSize[points[i]] = points.length;
      }
    }
    return { owner, regionSize };
  }

  function estimateScoreInternal(state, geo) {
    const board = state.board;
    const n = geo.count;
    const regions = classifyEmptyRegions(board, geo);
    const infl = influenceFields(board, geo);
    const ownership = new Uint8Array(n);
    let blackStones = 0;
    let whiteStones = 0;

    for (let i = 0; i < n; i++) {
      if (board[i] === BLACK) blackStones++;
      else if (board[i] === WHITE) whiteStones++;
    }

    let blackTerritory = 0;
    let whiteTerritory = 0;
    let neutral = 0;
    const secureLimit = secureRegionLimit(geo);
    for (let i = 0; i < n; i++) {
      if (board[i] !== EMPTY) continue;
      let owner = regions.owner[i];
      if (owner && regions.regionSize[i] > secureLimit) owner = EMPTY;
      if (!owner) {
        const diff = infl.black[i] - infl.white[i];
        if (diff >= 2.25) owner = BLACK;
        else if (diff <= -2.25) owner = WHITE;
      }
      ownership[i] = owner;
      if (owner === BLACK) blackTerritory++;
      else if (owner === WHITE) whiteTerritory++;
      else neutral++;
    }

    const komi = typeof state.komi === 'number' ? state.komi : 7.5;
    const black = blackStones + blackTerritory;
    const white = whiteStones + whiteTerritory + komi;
    const diff = white - black;
    return {
      black,
      white,
      diff,
      winner: diff > 0 ? WHITE : BLACK,
      margin: Math.abs(diff),
      blackTerritory,
      whiteTerritory,
      neutral,
      ownership,
      komi,
      isEstimate: true,
    };
  }

  /* ---------- 棋局创建 ---------- */
  function createGame(size, komi, turn) {
    const boardSize = Number(size) || 9;
    const geo = geometry(boardSize);
    return {
      size: boardSize,
      board: new Uint8Array(geo.count),
      turn: turn === WHITE ? WHITE : BLACK,
      captures: [0, 0, 0],
      ko: -1,
      passes: 0,
      moveNo: 0,
      lastMove: -1,
      ended: false,
      komi: typeof komi === 'number' ? komi : 7.5,
      result: null,
    };
  }

  function cloneGame(game) {
    return {
      size: game.size,
      board: game.board.slice(),
      turn: game.turn,
      captures: game.captures.slice(),
      ko: game.ko,
      passes: game.passes,
      moveNo: game.moveNo,
      lastMove: game.lastMove,
      ended: game.ended,
      komi: game.komi,
      result: game.result ? Object.assign({}, game.result) : null,
    };
  }

  function fromSetup(size, black, white, turn, komi) {
    const game = createGame(size, komi, turn);
    const geo = geometry(game.size);
    for (const idx of black || []) {
      if (idx < 0 || idx >= geo.count) throw new RangeError('setup stone out of range');
      if (game.board[idx] !== EMPTY) throw new Error('setup stones overlap');
      game.board[idx] = BLACK;
    }
    for (const idx of white || []) {
      if (idx < 0 || idx >= geo.count) throw new RangeError('setup stone out of range');
      if (game.board[idx] !== EMPTY) throw new Error('setup stones overlap');
      game.board[idx] = WHITE;
    }
    game.turn = turn === WHITE ? WHITE : BLACK;
    game.lastMove = -1;
    game.ko = -1;
    game.moveNo = 0;
    return game;
  }

  /* ---------- 落子、提子、打劫 ---------- */
  function playMoveRaw(board, geo, color, idx, ko) {
    const n = geo.count;
    if (typeof idx !== 'number' || idx < 0 || idx >= n || (idx | 0) !== idx) {
      return { error: 'invalid' };
    }
    if (board[idx] !== EMPTY) return { error: 'occupied' };
    if (idx === ko) return { error: 'ko' };

    const opp = otherColor(color);
    const next = board.slice();
    next[idx] = color;
    const captured = [];
    const checked = new Uint8Array(n);
    const adjacent = geo.neighbors[idx];

    for (let i = 0; i < adjacent.length; i++) {
      const nb = adjacent[i];
      if (next[nb] !== opp || checked[nb]) continue;
      const group = groupFrom(next, geo, nb);
      for (let k = 0; k < group.stones.length; k++) checked[group.stones[k]] = 1;
      if (group.libCount === 0) {
        for (let k = 0; k < group.stones.length; k++) {
          const stone = group.stones[k];
          next[stone] = EMPTY;
          captured.push(stone);
        }
      }
    }

    const ownGroup = groupFrom(next, geo, idx);
    if (ownGroup.libCount === 0) return { error: 'suicide' };

    let koPoint = -1;
    // 单子提单子，且提后己方也只有一口气：形成打劫。
    if (
      captured.length === 1 &&
      ownGroup.stones.length === 1 &&
      ownGroup.libCount === 1 &&
      ownGroup.liberties[0] === captured[0]
    ) {
      koPoint = captured[0];
    }
    return { board: next, captured, koPoint, ownGroup };
  }

  function probeMove(game, idx) {
    if (game.ended) return { ok: false, error: 'ended' };
    const geo = geometry(game.size);
    const raw = playMoveRaw(game.board, geo, game.turn, idx, game.ko);
    if (raw.error) return { ok: false, error: raw.error };
    return {
      ok: true,
      error: null,
      captured: raw.captured.slice(),
      capturedCount: raw.captured.length,
      ownLibs: raw.ownGroup.libCount,
      selfAtari: raw.captured.length === 0 && raw.ownGroup.libCount === 1,
      koPoint: raw.koPoint,
    };
  }

  function passMove(game) {
    if (game.ended) return { ok: false, error: 'ended' };
    const next = cloneGame(game);
    next.passes = game.passes + 1;
    next.ko = -1;
    next.lastMove = -1;
    next.moveNo = game.moveNo + 1;
    next.turn = otherColor(game.turn);
    if (next.passes >= 2) {
      next.ended = true;
      next.result = scoreGame(next);
    }
    return { ok: true, pass: true, game: next, captured: [], capturedCount: 0 };
  }

  function playMove(game, idx) {
    if (game.ended) return { ok: false, error: 'ended' };
    if (idx === PASS) return passMove(game);
    const geo = geometry(game.size);
    const color = game.turn;
    const raw = playMoveRaw(game.board, geo, color, idx, game.ko);
    if (raw.error) return { ok: false, error: raw.error };
    const next = cloneGame(game);
    next.board = raw.board;
    next.turn = otherColor(color);
    next.ko = raw.koPoint;
    next.passes = 0;
    next.moveNo = game.moveNo + 1;
    next.lastMove = idx;
    next.captures[color] += raw.captured.length;
    return {
      ok: true,
      game: next,
      captured: raw.captured,
      capturedCount: raw.captured.length,
      koPoint: raw.koPoint,
      ownLibs: raw.ownGroup.libCount,
      movedBy: color,
    };
  }

  /* ---------- 终局：中国规则数子 ---------- */
  function scoreGame(game) {
    const geo = geometry(game.size);
    const regions = classifyEmptyRegions(game.board, geo);
    let blackStones = 0;
    let whiteStones = 0;
    let blackTerritory = 0;
    let whiteTerritory = 0;
    let neutral = 0;
    const ownership = new Uint8Array(geo.count);

    for (let i = 0; i < geo.count; i++) {
      if (game.board[i] === BLACK) blackStones++;
      else if (game.board[i] === WHITE) whiteStones++;
      else {
        const owner = regions.owner[i];
        ownership[i] = owner;
        if (owner === BLACK) blackTerritory++;
        else if (owner === WHITE) whiteTerritory++;
        else neutral++;
      }
    }

    const black = blackStones + blackTerritory;
    const white = whiteStones + whiteTerritory + game.komi;
    const diff = white - black;
    return {
      black,
      white,
      diff,
      winner: diff > 0 ? WHITE : BLACK,
      margin: Math.abs(diff),
      blackStones,
      whiteStones,
      blackTerritory,
      whiteTerritory,
      neutral,
      komi: game.komi,
      ownership,
      isEstimate: false,
    };
  }

  function estimateScore(game) {
    return estimateScoreInternal(game, geometry(game.size));
  }

  /* ---------- 全盘快速评估：形势 + 气紧惩罚 ---------- */
  function quickEval(state, perspective) {
    const geo = geometry(state.size);
    const estimate = estimateScoreInternal(state, geo);
    let whiteMargin = estimate.white - estimate.black;
    const groups = buildGroups(state.board, geo).groups;
    for (let i = 0; i < groups.length; i++) {
      const group = groups[i];
      if (group.libCount === 1) {
        const penalty = 2.2 + group.stones.length * 0.9;
        whiteMargin += group.color === WHITE ? -penalty : penalty;
      } else if (group.libCount === 2) {
        const penalty = 0.25 + group.stones.length * 0.08;
        whiteMargin += group.color === WHITE ? -penalty : penalty;
      }
    }
    return perspective === WHITE ? whiteMargin : -whiteMargin;
  }

  /* ---------- 候选着法评估 ---------- */
  function buildMeta(state, geo) {
    const board = state.board;
    const n = geo.count;
    const groups = buildGroups(board, geo);
    const regions = classifyEmptyRegions(board, geo);
    const influence = influenceFields(board, geo);
    const near = new Uint8Array(n);
    let blackStones = 0;
    let whiteStones = 0;
    const size = geo.size;

    for (let idx = 0; idx < n; idx++) {
      const color = board[idx];
      if (color === EMPTY) continue;
      if (color === BLACK) blackStones++;
      else whiteStones++;
      const r0 = Math.floor(idx / size);
      const c0 = idx % size;
      const r1 = Math.max(0, r0 - 2);
      const r2 = Math.min(size - 1, r0 + 2);
      const c1 = Math.max(0, c0 - 2);
      const c2 = Math.min(size - 1, c0 + 2);
      for (let r = r1; r <= r2; r++) {
        for (let c = c1; c <= c2; c++) near[r * size + c] = 1;
      }
    }
    return {
      groups: groups.groups,
      groupAt: groups.groupAt,
      regions,
      influence,
      near,
      stoneCount: blackStones + whiteStones,
      blackStones,
      whiteStones,
    };
  }

  function uniqueGroupIds(board, geo, idx, color, groupAt) {
    const ids = [];
    const nbs = geo.neighbors[idx];
    for (let i = 0; i < nbs.length; i++) {
      const nb = nbs[i];
      if (board[nb] === color) {
        const id = groupAt[nb];
        if (!ids.includes(id)) ids.push(id);
      }
    }
    return ids;
  }

  function countAdjacent(board, geo, idx, color) {
    let count = 0;
    const nbs = geo.neighbors[idx];
    for (let i = 0; i < nbs.length; i++) {
      if (board[nbs[i]] === color) count++;
    }
    return count;
  }

  function axisPositionBonus(edge, earlyWeight) {
    const lateWeight = 1 - earlyWeight;
    switch (edge) {
      case 0: return -8.6 * earlyWeight + 0.5 * lateWeight;
      case 1: return -1.7 * earlyWeight + 1.3 * lateWeight;
      case 2: return 4.8 * earlyWeight + 1.4 * lateWeight;
      case 3: return 3.9 * earlyWeight + 0.9 * lateWeight;
      default: return 0.7 * earlyWeight + 0.5 * lateWeight;
    }
  }

  function assessCandidate(state, meta, geo, idx) {
    const board = state.board;
    const color = state.turn;
    const opp = otherColor(color);
    const raw = playMoveRaw(board, geo, color, idx, state.ko);
    if (raw.error) return { ok: false, error: raw.error };

    const regions = meta.regions;
    if (
      regions.owner[idx] === opp &&
      regions.regionSize[idx] <= secureRegionLimit(geo) &&
      raw.captured.length === 0
    ) {
      return { ok: false, error: 'invasion' };
    }

    const ownIds = uniqueGroupIds(board, geo, idx, color, meta.groupAt);
    const oppIds = uniqueGroupIds(board, geo, idx, opp, meta.groupAt);
    const adjacentOwn = countAdjacent(board, geo, idx, color);
    const adjacentOpp = countAdjacent(board, geo, idx, opp);
    const ownLibs = raw.ownGroup.libCount;
    const ownSize = raw.ownGroup.stones.length;
    const capturedCount = raw.captured.length;
    const n = geo.count;

    let savedGroups = 0;
    let savedStones = 0;
    for (let i = 0; i < ownIds.length; i++) {
      const group = meta.groups[ownIds[i]];
      if (group.libCount === 1 && ownLibs >= 2) {
        savedGroups++;
        savedStones += group.stones.length;
      }
    }

    let atariGroups = 0;
    let atariStones = 0;
    const handled = [];
    const rawBoard = raw.board;
    const nbs = geo.neighbors[idx];
    for (let i = 0; i < nbs.length; i++) {
      const nb = nbs[i];
      if (rawBoard[nb] !== opp || handled.includes(nb)) continue;
      const group = groupFrom(rawBoard, geo, nb);
      for (let k = 0; k < group.stones.length; k++) handled.push(group.stones[k]);
      if (group.libCount === 1) {
        atariGroups++;
        atariStones += group.stones.length;
      }
    }

    const stoneFraction = meta.stoneCount / n;
    const earlyWeight = clamp(1 - stoneFraction * 2.8, 0.12, 1);
    const selfAtari = ownLibs === 1 && capturedCount === 0;
    let score = 0;

    // 提子、救棋、打吃、连接、分断
    score += capturedCount * 15;
    if (savedGroups > 0) score += 7.5 + Math.min(15, savedStones * 1.25) + (savedGroups - 1) * 2;
    if (atariGroups > 0) score += Math.min(14, 3.8 + atariStones * 1.5) + (atariGroups - 1) * 1.2;
    if (ownIds.length >= 2) score += (ownIds.length - 1) * 2.4;
    if (oppIds.length >= 2) score += (oppIds.length - 1) * 2.0;

    // 自身气数
    score += Math.min(ownLibs, 4) * 1.25;
    if (ownLibs >= 5) score += 0.7;
    if (ownLibs === 1) {
      score -= capturedCount > 0 ? 4.2 : 22 + Math.min(5, ownSize) * 1.4;
    } else if (ownLibs === 2) {
      score -= capturedCount > 0 ? 0.4 : 2.6;
    }

    // 棋形：避免重复、空三角
    if (
      adjacentOwn >= 2 &&
      adjacentOpp === 0 &&
      capturedCount === 0 &&
      savedGroups === 0 &&
      atariGroups === 0 &&
      ownIds.length === 1
    ) {
      score -= adjacentOwn >= 3 ? 3.2 : 1.6;
    }
    if (ownIds.length >= 2 && adjacentOpp >= 1 && ownLibs <= 3 && capturedCount === 0) {
      score -= 1.5;
    }

    // 位置：金角银边草肚皮；越到后盘，位置因素越轻
    const edgeR = geo.edgeRow[idx];
    const edgeC = geo.edgeCol[idx];
    score += (axisPositionBonus(edgeR, earlyWeight) + axisPositionBonus(edgeC, earlyWeight)) * 0.5;
    if (edgeR >= 1 && edgeR <= 3 && edgeC >= 1 && edgeC <= 3) {
      score += 2.0 * earlyWeight + 0.25 * (1 - earlyWeight);
    }
    if (edgeR === 0) score -= 3.0 * earlyWeight;
    if (edgeC === 0) score -= 3.0 * earlyWeight;

    // 双方影响力：远离对方厚势，靠近己方依托
    const ownPressure = color === BLACK ? meta.influence.black[idx] : meta.influence.white[idx];
    const oppPressure = color === BLACK ? meta.influence.white[idx] : meta.influence.black[idx];
    const pressureDelta = oppPressure - ownPressure;
    if (pressureDelta > 0.55 && capturedCount === 0 && savedGroups === 0) {
      score -= Math.min(5.2, pressureDelta * 1.35);
    } else if (pressureDelta < -0.4 && ownLibs >= 3 && capturedCount === 0) {
      score += Math.min(0.9, -pressureDelta * 0.25);
    }

    // 靠近对方上一手，优先考虑局部应手
    if (state.lastMove >= 0) {
      const r1 = Math.floor(idx / geo.size);
      const c1 = idx % geo.size;
      const r2 = Math.floor(state.lastMove / geo.size);
      const c2 = state.lastMove % geo.size;
      if (Math.max(Math.abs(r1 - r2), Math.abs(c1 - c2)) <= 2) score += 0.65;
    }

    score += adjacentOwn * 0.25 + adjacentOpp * 0.15;

    return {
      ok: true,
      idx,
      score,
      raw,
      captured: raw.captured,
      capturedCount,
      ownLibs,
      ownSize,
      ownGroup: raw.ownGroup,
      atariGroups,
      atariStones,
      savedGroups,
      savedStones,
      connectedGroups: ownIds.length,
      cutGroups: oppIds.length,
      selfAtari,
      pressureDelta,
    };
  }

  function sortCandidates(list, rng, noise) {
    if (noise <= 0) {
      list.sort((a, b) => b.score - a.score);
      return list;
    }
    const rand = rng || Math.random;
    for (let i = 0; i < list.length; i++) {
      list[i].sortScore = list[i].score + (rand() * 2 - 1) * noise;
    }
    list.sort((a, b) => b.sortScore - a.sortScore);
    return list;
  }

  function generateCandidates(state, meta, geo, noise, rng) {
    const board = state.board;
    const color = state.turn;
    const opp = otherColor(color);
    const n = geo.count;
    const list = [];
    const minOpenRegion = geo.size <= 9 ? 8 : geo.size <= 13 ? 10 : 12;
    const secureLimit = secureRegionLimit(geo);

    for (let idx = 0; idx < n; idx++) {
      if (board[idx] !== EMPTY) continue;
      const regionOwner = meta.regions.owner[idx];
      const regionSize = meta.regions.regionSize[idx];
      const secureOwn = regionOwner === color && regionSize <= secureLimit;
      const secureOpp = regionOwner === opp && regionSize <= secureLimit;
      if (secureOwn) continue; // 不填自己已经围住的成空
      const openCorner =
        geo.opening[idx] === 1 &&
        regionOwner === EMPTY &&
        regionSize >= minOpenRegion;
      if (!meta.near[idx] && !openCorner) continue;
      if (secureOpp && !meta.near[idx]) continue;

      const result = assessCandidate(state, meta, geo, idx);
      if (!result.ok) continue;
      if (secureOpp && result.capturedCount === 0) continue;
      list.push(result);
    }
    return sortCandidates(list, rng, noise || 0);
  }

  function stateAfterCandidate(state, candidate) {
    const next = {
      size: state.size,
      board: candidate.raw.board,
      turn: otherColor(state.turn),
      captures: state.captures.slice(),
      ko: candidate.raw.koPoint,
      passes: 0,
      moveNo: state.moveNo + 1,
      lastMove: candidate.idx,
      ended: false,
      komi: state.komi,
      result: null,
    };
    next.captures[state.turn] += candidate.capturedCount;
    return next;
  }

  /* ---------- 限宽推演 ---------- */
  function makeSearchContext(level, deadline) {
    if (level <= 3) {
      return { level, depth: 2, rootBeam: 8, childBeam: 6, leafBeam: 5, deadline, nodes: 0 };
    }
    return { level, depth: 3, rootBeam: 8, childBeam: 6, leafBeam: 5, deadline, nodes: 0 };
  }

  function search(state, depth, alpha, beta, ctx) {
    ctx.nodes++;
    if ((ctx.nodes & 31) === 0 && Date.now() > ctx.deadline) throw TIME_UP;
    if (depth <= 0) return quickEval(state, state.turn);
    const geo = geometry(state.size);
    const meta = buildMeta(state, geo);
    const moves = generateCandidates(state, meta, geo, 0, null);
    if (!moves.length) return quickEval(state, state.turn);

    const limit = depth >= 2 ? ctx.childBeam : ctx.leafBeam;
    let best = -Infinity;
    const max = Math.min(limit, moves.length);
    for (let i = 0; i < max; i++) {
      const move = moves[i];
      const next = stateAfterCandidate(state, move);
      const value = move.score - search(next, depth - 1, -beta, -alpha, ctx);
      if (value > best) best = value;
      if (value > alpha) alpha = value;
      if (alpha >= beta) break;
    }
    return best === -Infinity ? quickEval(state, state.turn) : best;
  }

  /* ---------- 四档电脑棋手 ---------- */
  function findBestMove(game, level, options) {
    if (game.ended) return null;
    const opts = options || {};
    const lv = clamp(Number(level) || 2, 1, 4);
    const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const started = Date.now();
    const geo = geometry(game.size);
    const meta = buildMeta(game, geo);
    const noise = lv === 1 ? 12 : lv === 2 ? 3.2 : 0;
    const candidates = generateCandidates(game, meta, geo, noise, rng);

    if (!candidates.length) {
      return {
        move: PASS, pass: true, score: quickEval(game, game.turn), depth: 0, nodes: 0,
        candidates: 0, timeMs: Date.now() - started, reason: 'pass', passReason: '已经没有可争之处',
      };
    }

    let bestMove = null;
    let bestValue = -Infinity;
    let nodes = 0;
    let depthUsed = 0;
    let timedOut = false;

    if (lv <= 2) {
      const top = Math.min(candidates.length, lv === 1 ? 3 : 2);
      let pick = 0;
      if (top > 1) {
        const roll = rng();
        if (lv === 1) pick = roll < 0.68 ? 0 : roll < 0.9 ? 1 : 2;
        else pick = roll < 0.86 ? 0 : 1;
      }
      bestMove = candidates[pick];
      bestValue = bestMove.sortScore !== undefined ? bestMove.sortScore : bestMove.score;
      depthUsed = 1;
    } else {
      const ctx = makeSearchContext(lv, started + (opts.timeMs || (lv === 3 ? 1400 : 2400)));
      depthUsed = ctx.depth;
      const rootCount = Math.min(candidates.length, ctx.rootBeam);
      let completed = 0;
      for (let i = 0; i < rootCount; i++) {
        const candidate = candidates[i];
        const next = stateAfterCandidate(game, candidate);
        try {
          const value = candidate.score - search(next, ctx.depth - 1, -Infinity, Infinity, ctx);
          if (value > bestValue) {
            bestValue = value;
            bestMove = candidate;
          }
          completed++;
        } catch (error) {
          if (error !== TIME_UP) throw error;
          timedOut = true;
          break;
        }
      }
      nodes = ctx.nodes;
      if (!bestMove) {
        bestMove = candidates[0];
        bestValue = bestMove.score;
        depthUsed = 1;
      } else if (completed < rootCount && completed > 0) {
        // 未搜完所有根节点时，不保证替代手一定更差；回退到启发式首选更稳妥。
        const fallback = candidates[0];
        const searched = candidates.indexOf(bestMove);
        if (searched > 0) {
          // 启发式首选已参与完整搜索且没有胜出时，保留搜索结果；否则取启发式首选。
          let firstCompleted = false;
          for (let i = 0; i < completed; i++) if (candidates[i] === fallback) firstCompleted = true;
          if (!firstCompleted) {
            bestMove = fallback;
            bestValue = fallback.score;
            depthUsed = 1;
          }
        }
      }
      if (opts.timeMs && timedOut) { /* 返回已完成的最佳手 */ }
    }

    // 停一手：只有局面已进入收束、且所有候选手都不值得下时才停。
    if (
      lv >= 2 &&
      meta.stoneCount >= geo.count * 0.5 &&
      bestMove.score < 0.3 &&
      bestMove.capturedCount === 0 &&
      bestMove.savedGroups === 0 &&
      bestMove.selfAtari
    ) {
      return {
        move: PASS, pass: true, score: bestValue, depth: depthUsed, nodes, candidates: candidates.length,
        timeMs: Date.now() - started, reason: 'pass', passReason: '可争之处已尽',
      };
    }

    return {
      move: bestMove.idx,
      pass: false,
      score: bestValue,
      depth: depthUsed,
      nodes,
      candidates: candidates.length,
      timeMs: Date.now() - started,
      timedOut,
      reason: describeMove(game, bestMove.idx),
    };
  }

  /* ---------- 每一手的“本手棋评” ---------- */
  function describeMove(before, idx) {
    if (idx === PASS) {
      return { title: '停一手', text: '把落子权交给对方；双方连续停一手，即进入数子。', tone: 'calm' };
    }
    const geo = geometry(before.size);
    if (before.ended) {
      return { title: '棋局已终', text: '本局已经结束，可以从棋谱回看这一手。', tone: 'calm' };
    }
    const meta = buildMeta(before, geo);
    const result = assessCandidate(before, meta, geo, idx);
    if (!result.ok) {
      return { title: '未能落子', text: errorMessage(result.error), tone: 'warn' };
    }

    const colorName = before.turn === BLACK ? '黑棋' : '白棋';
    const oppName = before.turn === BLACK ? '白棋' : '黑棋';
    let title = '';
    let text = '';
    let tone = 'good';

    if (result.capturedCount > 0) {
      title = '提子';
      text = `落下后提掉${oppName} ${result.capturedCount} 子，气尽则提。`;
      if (result.selfAtari) text += '不过己方只剩 1 口气，还需留意。';
    } else if (result.selfAtari) {
      title = '自紧一气';
      text = '落子后己方只剩 1 口气，小心对方下一手把你提走。';
      tone = 'warn';
    } else if (result.savedGroups > 0) {
      title = '长出';
      text = `救回己方只剩一气的棋，落子后气增到 ${result.ownLibs} 口。`;
    } else if (result.atariGroups > 0) {
      title = '打吃';
      text = `让对方 ${result.atariStones} 子只剩一口气，下一手就有提子机会。`;
    } else if (result.connectedGroups >= 2) {
      title = '连接';
      text = `把 ${result.connectedGroups} 块己方棋连成一体，棋形更厚。`;
    } else if (result.cutGroups >= 2 && result.ownLibs >= 2) {
      title = '分断';
      text = `卡在对方 ${result.cutGroups} 块棋之间，切断它们的联络。`;
    } else if (geo.edgeRow[idx] >= 1 && geo.edgeRow[idx] <= 3 && geo.edgeCol[idx] >= 1 && geo.edgeCol[idx] <= 3) {
      title = meta.stoneCount === 0 ? '占角' : '角部';
      text = meta.stoneCount === 0
        ? '角上用子少、围空快，是空枰开局的第一落点。'
        : '角部效率最高，守角或挂角都在这里展开。';
    } else if (geo.edgeRow[idx] <= 2 || geo.edgeCol[idx] <= 2) {
      title = '边路';
      text = '边路绵长，易守易连，是角部向全局过渡的地方。';
    } else {
      title = '中腹';
      text = meta.stoneCount < 4 ? '中腹四面受敌，开局不宜过早深入。' : '向中央发展，兼顾全局与模样。';
      if (meta.stoneCount < 4) tone = 'caution';
    }

    if (result.ownLibs === 2 && result.capturedCount === 0 && result.savedGroups === 0 && tone !== 'warn' && result.atariGroups === 0) {
      text += ' 这一手落定后只有 2 口气，别忘记留意打吃。';
      if (tone === 'good') tone = 'caution';
    }

    return {
      title,
      text,
      tone,
      colorName,
      features: {
        captured: result.capturedCount,
        ownLibs: result.ownLibs,
        atariGroups: result.atariGroups,
        atariStones: result.atariStones,
        savedGroups: result.savedGroups,
        connectedGroups: result.connectedGroups,
        cutGroups: result.cutGroups,
        selfAtari: result.selfAtari,
      },
    };
  }

  function getGroupInfo(game, idx) {
    if (idx < 0 || idx >= game.size * game.size) return null;
    const group = groupFrom(game.board, geometry(game.size), idx);
    if (!group) return null;
    return {
      color: group.color,
      stones: group.stones.slice(),
      liberties: group.liberties.slice(),
      libCount: group.libCount,
      size: group.stones.length,
    };
  }

  function listLegalMoves(game) {
    if (game.ended) return [];
    const geo = geometry(game.size);
    const moves = [];
    for (let idx = 0; idx < geo.count; idx++) {
      if (game.board[idx] !== EMPTY) continue;
      if (!playMoveRaw(game.board, geo, game.turn, idx, game.ko).error) moves.push(idx);
    }
    return moves;
  }

  return {
    BLACK,
    WHITE,
    EMPTY,
    PASS,
    geometry,
    coordinateName,
    errorMessage,
    createGame,
    cloneGame,
    fromSetup,
    playMove,
    passMove,
    probeMove,
    scoreGame,
    estimateScore,
    findBestMove,
    describeMove,
    getGroupInfo,
    listLegalMoves,
    quickEval,
    groupInfo: getGroupInfo,
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { createGoEngine };
}
