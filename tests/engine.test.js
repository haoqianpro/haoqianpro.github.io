const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const html = fs.readFileSync(path.join(__dirname, '..', 'pages', '楚河汉界.html'), 'utf8');
const match = html.match(/<script id="xiangqi-engine">([\s\S]*?)<\/script>/);
assert.ok(match, 'engine script block should exist');
const context = { console, performance, Date, Math, parseInt, String, Number, Error, Array, Object, Map, Int32Array };
vm.createContext(context);
vm.runInContext(match[1] + '\nthis.engine = createXiangqiEngine();', context);
const e = context.engine;
const R = e.RED;
const B = e.BLACK;

function perft(board, color, depth) {
  const moves = e.legalMoves(board, color);
  if (depth === 1) return moves.length;
  let total = 0;
  for (const move of moves) {
    const captured = e.applyMove(board, move);
    total += perft(board, 3 - color, depth - 1);
    e.undoMove(board, move, captured);
  }
  return total;
}

const initial = e.initialBoard();
assert.equal(e.toFen(initial), e.START_FEN, 'initial FEN round-trip');
assert.equal(e.legalMoves(initial, R).length, 44, 'initial red legal moves');

// 标准象棋初始局面的 perft 数据（44 / 1920 / 79666 / 3290240）
assert.equal(perft(initial.slice(), R, 1), 44);
assert.equal(perft(initial.slice(), R, 2), 1920);
assert.equal(perft(initial.slice(), R, 3), 79666);
assert.equal(perft(initial.slice(), R, 4), 3290240);
console.log('perft 1-4 ok: 44 / 1920 / 79666 / 3290240');

// 记谱
const notation = (board, color, from, to) => {
  const move = e.legalMoves(board, color).find((item) => item.from === from && item.to === to);
  assert.ok(move, `move ${from}->${to} should be legal`);
  return e.formatMove(board, move, color);
};
assert.equal(notation(initial, R, 64, 67), '炮八平五');
assert.equal(notation(initial, R, 58, 49), '兵五进一');
assert.equal(notation(initial, R, 82, 65), '马八进七');
assert.equal(notation(initial, R, 81, 72), '车九进一');
assert.equal(notation(initial, B, 31, 40), '卒5进1');
assert.equal(notation(initial, B, 1, 20), '马2进3');

let work = initial.slice();
let m = e.legalMoves(work, R).find((item) => item.from === 64 && item.to === 67);
e.applyMove(work, m);
assert.equal(notation(work, B, 2, 22), '象3进5');
let twoRooks = e.fromFen('4k4/9/9/9/R3p4/9/9/9/9/R3K4 r');
assert.equal(notation(twoRooks, R, 36, 27), '前车进一');
assert.equal(notation(twoRooks, R, 36, 37), '前车平八');
assert.equal(notation(twoRooks, R, 81, 72), '后车进一');
console.log('notation ok');

// 马腿
const horseBoard = e.fromFen('4k4/9/9/9/4P4/4H4/9/9/9/4K4 r');
const horseTargets = e.legalMoves(horseBoard, R).filter((item) => item.from === 49).map((item) => item.to);
assert.ok(!horseTargets.includes(30) && !horseTargets.includes(32), 'horse leg blocks upward jumps');
assert.ok(horseTargets.includes(66) && horseTargets.includes(68), 'unblocked downward jumps remain');

// 象眼与不能过河
const elephantBoard = e.fromFen('5k3/9/9/9/9/2E6/9/9/9/4K4 r');
const elephantTargets = e.legalMoves(elephantBoard, R).filter((item) => item.from === 47).map((item) => item.to);
assert.deepEqual(elephantTargets.sort((a, b) => a - b), [63, 67]);
const blockedElephant = e.fromFen('5k3/9/9/9/9/2E6/3P5/9/9/4K4 r');
const blockedElephantTargets = e.legalMoves(blockedElephant, R).filter((item) => item.from === 47).map((item) => item.to);
assert.ok(!blockedElephantTargets.includes(67), 'elephant eye blocks the lower-right move');

// 炮架：必须隔一个棋子吃子
const cannonBoard = e.fromFen('4k4/9/9/9/9/9/9/9/3K5/C1P1r4 r');
const cannonTargets = e.legalMoves(cannonBoard, R).filter((item) => item.from === 81).map((item) => item.to);
assert.ok(cannonTargets.includes(82), 'cannon can slide before the screen');
assert.ok(cannonTargets.includes(85), 'cannon can capture the first piece after exactly one screen');
assert.ok(!cannonTargets.includes(83) && !cannonTargets.includes(84), 'cannon cannot land on or pass through occupied/screen squares beyond');

// 将帅照面：挡住将帅的车不能横移离开
const facingBoard = e.fromFen('4k4/9/9/9/9/4R4/9/9/9/4K4 r');
const blockerTargets = e.legalMoves(facingBoard, R).filter((item) => item.from === 49).map((item) => item.to);
assert.ok(!blockerTargets.some((target) => Math.floor(target / 9) === 5 && target !== 49), 'blocking rook cannot expose facing kings');
assert.ok(blockerTargets.includes(40), 'blocking rook may stay on the file');

// 将死
const mateBoard = e.fromFen('R2ak4/3P1P3/9/4p4/9/9/9/9/9/4K4 r');
const mateMove = e.legalMoves(mateBoard, R).find((item) => item.from === 0 && item.to === 3);
assert.ok(mateMove, 'mate-in-one move should exist');
assert.equal(e.formatMove(mateBoard, mateMove, R), '车九平六');
e.applyMove(mateBoard, mateMove);
assert.equal(e.legalMoves(mateBoard, B).length, 0, 'mated side has no legal moves');
assert.equal(e.isInCheck(mateBoard, B), true, 'mated king is in check');
const mateSearchBoard = e.fromFen('R2ak4/3P1P3/9/4p4/9/9/9/9/9/4K4 r');
const mateSearch = e.findBestMove(mateSearchBoard, R, 3);
e.applyMove(mateSearchBoard, mateSearch.move);
assert.equal(e.legalMoves(mateSearchBoard, B).length, 0, 'master level should finish with mate in one');
console.log('special rules and mate ok');

// 四个难度都给出合法着法
for (const level of [1, 2, 3, 4]) {
  const board = e.initialBoard();
  const result = e.findBestMove(board, R, level);
  assert.ok(result && result.move, `level ${level} should return a move`);
  const legal = e.legalMoves(board, R).some((move) => move.from === result.move.from && move.to === result.move.to);
  assert.ok(legal, `level ${level} move should be legal`);
  assert.ok(result.timeMs < 6000, `level ${level} stays within a reasonable time budget`);
  assert.equal(e.toFen(board), e.START_FEN, `level ${level} must not mutate the caller's board`);
  console.log(`AI level ${level}: ${e.formatMove(board, result.move, R)} depth=${result.depth} nodes=${result.nodes} time=${result.timeMs.toFixed(1)}ms`);
}

// 无子可动时 findBestMove 返回 null
const afterMate = e.fromFen('R2ak4/3P1P3/9/4p4/9/9/9/9/9/4K4 r');
e.applyMove(afterMate, e.legalMoves(afterMate, R).find((item) => item.from === 0 && item.to === 3));
assert.equal(e.findBestMove(afterMate, B, 2), null, 'checkmated side has no move');

console.log('ALL ENGINE TESTS PASSED');
