const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

// 直接从成品页面里取出内联的围棋引擎，确保发布文件与测试对象一致。
const html = fs.readFileSync(path.join(__dirname, '..', 'pages', '弈境.html'), 'utf8');
const match = html.match(/<script id="go-engine">([\s\S]*?)<\/script>/);
assert.ok(match, 'go engine script block should exist');
const context = { console };
vm.createContext(context);
vm.runInContext(match[1] + '\nthis.engine = createGoEngine();', context);
const e = context.engine;
const BLACK = e.BLACK;
const WHITE = e.WHITE;
const p = (size, r, c) => r * size + c;

// 基础提子
{
  const g = e.fromSetup(9, [p(9, 3, 4), p(9, 4, 3), p(9, 5, 4)], [p(9, 4, 4)], BLACK);
  const res = e.playMove(g, p(9, 4, 5));
  assert.equal(res.ok, true);
  assert.equal(res.captured.length, 1);
  assert.equal(res.game.board[p(9, 4, 4)], 0);
  assert.equal(res.game.captures[BLACK], 1);
  assert.equal(g.board[p(9, 4, 5)], 0, 'input game must not be mutated');
  assert.equal(e.describeMove(g, p(9, 4, 5)).title, '提子');
  console.log('capture ok');
}

// 禁入点
{
  const s = e.fromSetup(9, [], [p(9, 2, 3), p(9, 4, 3), p(9, 3, 2), p(9, 3, 4)], BLACK);
  const res = e.playMove(s, p(9, 3, 3));
  assert.equal(res.ok, false);
  assert.equal(res.error, 'suicide');
  assert.equal(e.listLegalMoves(s).includes(p(9, 3, 3)), false);
  assert.equal(e.describeMove(s, p(9, 3, 3)).title, '未能落子');
  console.log('suicide ok');
}

// 打劫
{
  const size = 7;
  const black = [p(size, 3, 3), p(size, 2, 4), p(size, 4, 4), p(size, 3, 5)];
  const white = [p(size, 2, 3), p(size, 4, 3), p(size, 3, 2)];
  const g = e.fromSetup(size, black, white, WHITE);
  const capture = e.playMove(g, p(size, 3, 4));
  assert.equal(capture.ok, true);
  assert.deepEqual(Array.from(capture.captured), [p(size, 3, 3)]);
  assert.equal(capture.game.ko, p(size, 3, 3));
  assert.equal(capture.game.captures[WHITE], 1);
  const immediate = e.playMove(capture.game, p(size, 3, 3));
  assert.equal(immediate.ok, false);
  assert.equal(immediate.error, 'ko');
  const passed = e.passMove(capture.game);
  assert.equal(passed.ok, true);
  assert.equal(passed.game.ko, -1);
  // 停一手后劫禁解除；此时轮到白棋，白可回填，不再是“劫”
  assert.notEqual(e.playMove(passed.game, p(size, 3, 3)).error, 'ko');
  console.log('ko ok');
}

// 数子（中国规则：子 + 空 + 贴目）
{
  const g = e.fromSetup(5, [p(5, 0, 1), p(5, 1, 0)], [p(5, 4, 4)], BLACK, 0.5);
  const result = e.scoreGame(g);
  assert.equal(result.blackStones, 2);
  assert.equal(result.blackTerritory, 1);
  assert.equal(result.black, 3);
  assert.equal(result.white, 1.5);
  assert.equal(result.winner, BLACK);
  assert.equal(result.margin, 1.5);
  // 9 路同一角落同样只算一子空
  const g9 = e.fromSetup(9, [p(9, 0, 1), p(9, 1, 0)], [p(9, 8, 8)], BLACK, 7.5);
  const r9 = e.scoreGame(g9);
  assert.equal(r9.blackTerritory, 1);
  assert.equal(r9.white, 8.5);
  const est = e.estimateScore(g9);
  assert.equal(est.isEstimate, true);
  assert.equal(est.ownership[p(9, 0, 0)], BLACK);
  console.log('scoring ok');
}

// 停一手与终局
{
  const g = e.createGame(9, 7.5);
  const one = e.passMove(g);
  assert.equal(one.game.ended, false);
  assert.equal(one.game.turn, WHITE);
  const two = e.passMove(one.game);
  assert.equal(two.game.ended, true);
  assert.ok(two.game.result);
  assert.equal(two.game.result.white, 7.5);
  assert.equal(e.playMove(two.game, p(9, 4, 4)).ok, false);
  assert.equal(e.findBestMove(two.game, 3), null);
  console.log('pass & end ok');
}

// 形势判断：被围住的空归一方
{
  const closed = e.fromSetup(5, [p(5, 0, 1), p(5, 1, 1), p(5, 2, 1), p(5, 2, 0)], [], BLACK, 7.5);
  const s = e.estimateScore(closed);
  assert.equal(s.ownership[p(5, 0, 0)], BLACK);
  assert.equal(s.ownership[p(5, 1, 0)], BLACK);
  console.log('estimate ok');
}

// 课堂题目：气与提子 / 打吃与逃跑 / 禁入点
{
  const surroundBlack = [p(9, 3, 4), p(9, 5, 4), p(9, 4, 3), p(9, 3, 5), p(9, 5, 5)];
  const surroundWhite = [p(9, 4, 4), p(9, 4, 5)];
  const lesson1 = e.fromSetup(9, surroundBlack, surroundWhite, BLACK);
  assert.equal(e.getGroupInfo(lesson1, p(9, 4, 4)).libCount, 1);
  assert.equal(e.getGroupInfo(lesson1, p(9, 4, 4)).liberties[0], p(9, 4, 6));
  assert.equal(e.playMove(lesson1, p(9, 4, 6)).capturedCount, 2);

  const lesson2 = e.fromSetup(9, surroundWhite, surroundBlack, WHITE);
  assert.equal(e.getGroupInfo(lesson2, p(9, 4, 4)).libCount, 1);
  const saved = e.playMove(lesson2, p(9, 4, 6));
  assert.equal(saved.ok, true);
  assert.ok(e.getGroupInfo(saved.game, p(9, 4, 6)).libCount >= 3);

  const lesson3 = e.fromSetup(9, [], [p(9, 3, 4), p(9, 5, 4), p(9, 4, 3), p(9, 4, 5)], BLACK);
  assert.equal(e.playMove(lesson3, p(9, 4, 4)).error, 'suicide');
  console.log('lessons ok');
}

// 四档 AI：开局手合法、不改输入、耗时可控
for (const size of [9, 13, 19]) {
  for (const level of [1, 2, 3, 4]) {
    const g = e.createGame(size, 7.5);
    const before = Buffer.from(g.board).toString('hex');
    const result = e.findBestMove(g, level);
    assert.ok(result, `level ${level} returns a move`);
    if (result.move !== e.PASS) {
      assert.ok(e.listLegalMoves(g).includes(result.move), `level ${level} move legal on ${size}`);
    }
    assert.equal(Buffer.from(g.board).toString('hex'), before, 'game not mutated');
    console.log(`opening ${size}x${size} L${level}: ${e.coordinateName(size, result.move)} depth=${result.depth} nodes=${result.nodes} ${result.timeMs.toFixed(1)}ms ${result.reason && result.reason.title}`);
  }
}

// AI 能找到提子
{
  const g = e.fromSetup(9, [p(9, 3, 4), p(9, 4, 3), p(9, 5, 4)], [p(9, 4, 4)], BLACK);
  for (const level of [2, 3, 4]) {
    const result = e.findBestMove(g, level);
    assert.equal(result.move, p(9, 4, 5), `level ${level} captures`);
  }
  const beginner = e.findBestMove(g, 1, { rng: () => 0 });
  assert.equal(beginner.move, p(9, 4, 5));
  console.log('AI capture ok');
}

// 电脑自对弈：9 路两档棋力完整下完一局，步数与计分自洽
{
  let game = e.createGame(9, 7.5);
  let moves = 0;
  while (!game.ended && moves < 400) {
    const level = game.turn === BLACK ? 1 : 2;
    const choice = e.findBestMove(game, level, { rng: () => 0.42 });
    assert.ok(choice, `AI has a move at ply ${moves}`);
    if (choice.move === e.PASS) {
      game = e.passMove(game).game;
    } else {
      const res = e.playMove(game, choice.move);
      assert.equal(res.ok, true, `AI move ${choice.move} should be legal`);
      game = res.game;
    }
    moves += 1;
  }
  assert.equal(game.ended, true, 'self-play game should finish');
  assert.ok(game.result && Number.isFinite(game.result.margin));
  assert.equal(game.result.margin, Math.abs(game.result.black - game.result.white));
  assert.equal(game.result.winner, game.result.black > game.result.white ? BLACK : WHITE);
  console.log(`self-play finished in ${moves} moves: B ${game.result.black} : W ${game.result.white}`);
}

console.log('ALL GO ENGINE TESTS PASSED');