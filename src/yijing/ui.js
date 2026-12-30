(() => {
  'use strict';

  const engine = createGoEngine();
  const BLACK = engine.BLACK;
  const WHITE = engine.WHITE;
  const EMPTY = engine.EMPTY;
  const PASS = engine.PASS;
  const KOMI = 7.5;
  const PREFS_KEY = 'yijing-prefs-v1';
  const LESSONS_KEY = 'yijing-lessons-v1';
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const LEVELS = {
    1: { name: '启蒙', seal: '壹', note: '轻松落子，偶有疏漏' },
    2: { name: '棋友', seal: '贰', note: '懂守气，会提子' },
    3: { name: '棋手', seal: '叁', note: '会读一步应手' },
    4: { name: '国手', seal: '肆', note: '攻防推演，步步紧逼' },
  };

  const $ = (id) => document.getElementById(id);
  const dom = {
    rulesBtn: $('rulesBtn'), academyRulesBtn: $('academyRulesBtn'), soundBtn: $('soundBtn'),
    rulesModal: $('rulesModal'), rulesKnowBtn: $('rulesKnowBtn'),
    humanDuel: $('humanDuel'), aiDuel: $('aiDuel'), humanStone: $('humanStone'), humanSide: $('humanSide'),
    humanCaptures: $('humanCaptures'), aiName: $('aiName'), aiAvatar: $('aiAvatar'), aiSide: $('aiSide'),
    aiStone: $('aiStone'), aiCaptures: $('aiCaptures'), turnPill: $('turnPill'), turnSeal: $('turnSeal'),
    turnTitle: $('turnTitle'), turnSub: $('turnSub'), arena: document.querySelector('.arena'),
    boardWrap: $('boardWrap'), boardScene: $('boardScene'), board3d: $('board3d'), boardSurface: $('boardSurface'),
    boardGrid: $('boardGrid'), boardLines: $('boardLines'), territoryLayer: $('territoryLayer'),
    markerLayer: $('markerLayer'), ghostStone: $('ghostStone'), stoneLayer: $('stoneLayer'), fxLayer: $('fxLayer'),
    probeTip: $('probeTip'), hitLayer: $('hitLayer'), reviewBar: $('reviewBar'), reviewPrevBtn: $('reviewPrevBtn'),
    reviewCount: $('reviewCount'), reviewNextBtn: $('reviewNextBtn'), reviewExitBtn: $('reviewExitBtn'),
    feedbackBar: $('feedbackBar'), feedbackSeal: $('feedbackSeal'), feedbackTitle: $('feedbackTitle'),
    feedbackText: $('feedbackText'), feedbackMeta: $('feedbackMeta'), sidebar: $('sidebar'),
    playUI: $('playUI'), lessonPanel: $('lessonPanel'), levelGrid: $('levelGrid'), levelHint: $('levelHint'),
    sizeGroup: $('sizeGroup'), colorGroup: $('colorGroup'), legalToggle: $('legalToggle'),
    territoryToggle: $('territoryToggle'), positionLead: $('positionLead'), blackBar: $('blackBar'),
    whiteBar: $('whiteBar'), blackScore: $('blackScore'), whiteScore: $('whiteScore'), komiText: $('komiText'),
    moveCount: $('moveCount'), recordList: $('recordList'), recordEmpty: $('recordEmpty'), moveList: $('moveList'),
    hintBtn: $('hintBtn'), undoBtn: $('undoBtn'), passBtn: $('passBtn'), restartBtn: $('restartBtn'),
    engineNote: $('engineNote'), tutStep: $('tutStep'), tutProgress: $('tutProgress'), tutTitle: $('tutTitle'),
    tutIntro: $('tutIntro'), tutGoal: $('tutGoal'), tutTip: $('tutTip'), tutSuccess: $('tutSuccess'),
    tutSuccessTitle: $('tutSuccessTitle'), tutSuccessText: $('tutSuccessText'), tutHintBtn: $('tutHintBtn'),
    tutRedoBtn: $('tutRedoBtn'), tutNextBtn: $('tutNextBtn'), tutExitBtn: $('tutExitBtn'),
    tutListItems: $('tutListItems'), lessonDeck: $('lessonDeck'),
    confirmModal: $('confirmModal'), confirmEyebrow: $('confirmEyebrow'), confirmTitle: $('confirmTitle'),
    confirmText: $('confirmText'), confirmCancelBtn: $('confirmCancelBtn'), confirmOkBtn: $('confirmOkBtn'),
    resultModal: $('resultModal'), resultCard: $('resultCard'), resultCloseBtn: $('resultCloseBtn'),
    resultEyebrow: $('resultEyebrow'), resultSeal: $('resultSeal'), resultTitle: $('resultTitle'),
    resultDesc: $('resultDesc'), resultBlack: $('resultBlack'), resultWhite: $('resultWhite'),
    resultMoves: $('resultMoves'), resultCaps: $('resultCaps'), resultLevel: $('resultLevel'),
    resultAgainBtn: $('resultAgainBtn'), resultReviewBtn: $('resultReviewBtn'), toast: $('toast'),
  };
  const lessonCards = Array.from(document.querySelectorAll('.lesson-card'));
  const lessonLaunches = Array.from(document.querySelectorAll('.lesson-launch'));

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }
  function otherColor(color) {
    return color === BLACK ? WHITE : BLACK;
  }
  function p(size, row, col) {
    return row * size + col;
  }
  function formatPoints(value) {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
  }
  function sizeShort(size) {
    return `${size} 路`;
  }
  function sizeName(size) {
    return size === 9 ? '九路小局' : size === 13 ? '十三路' : '十九路';
  }
  function colorName(color) {
    return color === BLACK ? '黑棋' : '白棋';
  }
  function actorLabel(color) {
    return color === prefs.color ? '你' : '电脑';
  }
  function loadJson(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (error) {
      return fallback;
    }
  }
  function saveJson(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      /* 本地存储不可用时，设置只在本次页面内生效。 */
    }
  }

  function loadPrefs() {
    const raw = loadJson(PREFS_KEY, {}) || {};
    const level = [1, 2, 3, 4].includes(Number(raw.level)) ? Number(raw.level) : 2;
    const size = [9, 13, 19].includes(Number(raw.size)) ? Number(raw.size) : 9;
    const color = Number(raw.color) === WHITE ? WHITE : BLACK;
    return {
      level, size, color,
      sound: raw.sound !== false,
      legal: raw.legal !== false,
      territory: raw.territory === true,
    };
  }
  function loadProgress() {
    const raw = loadJson(LESSONS_KEY, []);
    return LESSONS.map((_, index) => Boolean(raw && raw[index]));
  }
  function saveProgress() { saveJson(LESSONS_KEY, app.progress); }
  function savePrefs() { saveJson(PREFS_KEY, prefs); }

  const prefs = loadPrefs();

  /* ---------- 四堂互动小课 ---------- */
  const SURR_BLACK = [p(9, 3, 4), p(9, 5, 4), p(9, 4, 3), p(9, 3, 5), p(9, 5, 5)];
  const SURR_WHITE = [p(9, 4, 4), p(9, 4, 5)];
  const TARGET_CAPTURE = p(9, 4, 6);
  const CENTER_FORBIDDEN = p(9, 4, 4);
  const FORBIDDEN_WHITE = [p(9, 3, 4), p(9, 5, 4), p(9, 4, 3), p(9, 4, 5)];
  const OPENING_ACCEPTED = (() => {
    const geo = engine.geometry(9);
    const list = [];
    for (let idx = 0; idx < geo.count; idx++) if (geo.opening[idx] === 1) list.push(idx);
    return list;
  })();
  const LESSONS = [
    {
      num: '第一课', title: '气与提子', category: '基础', minutes: '约 1 分钟', kind: 'capture',
      intro: '棋子上下左右相邻的空点，就是它的「气」。一块棋的气被全部堵住，它就要被提掉。',
      goal: '白棋两子只剩最后一口气。你执黑，先找到这口气，再落子把它们提掉。',
      tip: '先看白棋两子上下左右的空点，再数一数哪些已经被黑棋占住。只剩的那一个空点，就是它的最后一口气。',
      enter: '在棋盘上找出白棋的最后一口气并落子。',
      wrongText: '还没找到最后一口气。先看白棋两子周围，哪里还是空的？',
      hintText: '白棋两子只剩 G5 这一口气，落在这里就能提子。',
      setup: { black: SURR_BLACK, white: SURR_WHITE, turn: BLACK },
      accepted: [TARGET_CAPTURE], target: TARGET_CAPTURE,
      successTitle: '提子成功',
      successText: '落在 G5，白棋两子气尽，被提离棋盘。气尽则提，这就是围棋最基本的吃子。',
    },
    {
      num: '第二课', title: '打吃与长出', category: '手筋', minutes: '约 1 分钟', kind: 'escape',
      intro: '一块棋只剩一口气时，叫作「打吃」。这时不能停着不动，要设法让自己的棋长出气来。',
      goal: '现在换白棋落子。白棋两子只剩一口气，找出能让它们长出气的那一点。',
      tip: '白棋两子与 G5 相邻。落在 G5，三颗白棋连成一块，气就会从 1 口变成 3 口。',
      enter: '白棋两子被黑棋围住，只剩一口气。轮到你执白，救出它们。',
      wrongText: '白棋两子只有 G5 这一口气。只有下在那里，才能让它们长出气来。',
      hintText: '白棋两子只剩 G5 一口气，落在那里就能向外长出三口气。',
      setup: { black: SURR_BLACK, white: SURR_WHITE, turn: WHITE },
      accepted: [TARGET_CAPTURE], target: TARGET_CAPTURE,
      successTitle: '长出成功',
      successText: '白棋在 G5 长出，三颗白棋连成一块，共有 3 口气，转危为安。',
    },
    {
      num: '第三课', title: '禁入点', category: '规则', minutes: '约 1 分钟', kind: 'forbidden',
      intro: '有些空点看上去很诱人，落子后却一口气也没有，又不能提子——这就是「禁入点」。',
      goal: '白棋四子围住了中心 E5，它们还有别的气。轮到你执黑：点一下 E5，看看会发生什么。',
      tip: '不要只看“包围”。想一想：黑棋落在 E5 后，上下左右还有空点吗？能提掉白棋吗？',
      enter: '找到白棋四子围住的中心点，点一下试试看。',
      wrongText: '本课要找的是白棋围住的中心点 E5。旁边的点还可以下，但都带不出“禁入点”的道理。',
      hintText: '试一试白棋四子围住的中心点 E5。',
      setup: { black: [], white: FORBIDDEN_WHITE, turn: BLACK },
      accepted: [CENTER_FORBIDDEN], target: CENTER_FORBIDDEN,
      successTitle: '你找到了禁入点',
      successText: '黑棋落在 E5 后没有气，也不能提掉白棋——这就是禁入点。以后看到“无气又无提子”的点，就不要再下了。',
    },
    {
      num: '第四课', title: '金角银边', category: '布局', minutes: '约 2 分钟', kind: 'opening',
      intro: '棋盘很大，第一手从哪里开始？角部用最少的子就能围住一片空，叫作「金角」；边上次之，是「银边」；中腹四面受敌，叫「草肚皮」。',
      goal: '空枰开局，轮到你执黑。请在任意一个角的星位一带（三线、四线）落下第一子。',
      tip: '看四个角：离两条边各三、四路的位置，就是角上最常见的落点，例如 C7、G7、C3、G3。',
      enter: '在角部的星位一带领取你的第一手。',
      wrongText: '这一手也能下，不过本课想请你先占角：四个角的三线、四线，才是金角所在。',
      hintText: '试试左上角的 C7——三线星位，是角上最经典的起点之一。',
      setup: { black: [], white: [], turn: BLACK },
      accepted: OPENING_ACCEPTED, target: p(9, 2, 2),
      successTitle: '占角成功',
      successText: '角部用子少、围空快。先占角，再守边，最后向中腹发展；这就是「金角银边草肚皮」。',
    },
  ];

  const app = {
    mode: 'game',
    timeline: [],
    tutorial: null,
    progress: loadProgress(),
    reviewIndex: null,
    aiThinking: false,
    aiToken: 0,
    aiTimer: null,
    resultTimer: null,
    hintInfo: null,
    flash: null,
    builtSize: 0,
    hitButtons: [],
    rovingIdx: 0,
    lastRenderedAnimationMove: 0,
    confirmAction: null,
    metricsCell: 0,
  };

  let audioCtx = null;
  let toastTimer = null;
  let miniSeq = 0;

  /* ================================================================
     视图与状态
     ================================================================ */
  function currentEntry() {
    return app.timeline[app.timeline.length - 1];
  }
  function currentGame() {
    if (app.mode === 'tutorial' && app.tutorial) return app.tutorial.game;
    return currentEntry().state;
  }
  function getView() {
    if (app.mode === 'tutorial' && app.tutorial) {
      const tutorial = app.tutorial;
      const lesson = LESSONS[tutorial.index];
      const interactive = !tutorial.done;
      return {
        mode: 'tutorial',
        game: tutorial.game,
        actual: tutorial.game,
        entry: null,
        reviewing: false,
        interactive,
        humanColor: lesson.setup.turn,
        reviewIndex: null,
        animate: tutorial.game.moveNo > app.lastRenderedAnimationMove,
      };
    }
    const actual = currentEntry().state;
    const reviewing = app.reviewIndex !== null;
    const entry = reviewing ? app.timeline[app.reviewIndex] : currentEntry();
    const game = entry.state;
    const interactive = !reviewing && !actual.ended && !app.aiThinking && actual.turn === prefs.color;
    return {
      mode: reviewing ? 'review' : actual.ended ? 'ended' : 'game',
      game,
      actual,
      entry,
      reviewing,
      interactive,
      humanColor: prefs.color,
      reviewIndex: app.reviewIndex,
      animate: !reviewing && game.moveNo > app.lastRenderedAnimationMove,
    };
  }

  /* ================================================================
     声音：全部用 Web Audio 合成，无任何资源文件
     ================================================================ */
  function ensureAudio() {
    if (!prefs.sound) return null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') {
        const resumed = audioCtx.resume();
        if (resumed && resumed.catch) resumed.catch(() => {});
      }
      return audioCtx;
    } catch (error) {
      return null;
    }
  }
  function tone(ctx, kind, f1, f2, duration, gainValue, when, delay) {
    const start = when + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind;
    osc.frequency.setValueAtTime(f1, start);
    if (f2 && f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, gainValue), start + Math.min(0.012, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }
  function noiseBurst(ctx, when, duration, gainValue, frequency, q) {
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = q || 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.0001, gainValue), when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(when);
    source.stop(when + duration + 0.02);
  }
  function playSound(type) {
    if (!prefs.sound) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const when = ctx.currentTime + 0.008;
    try {
      if (type === 'place') {
        tone(ctx, 'triangle', 190, 78, 0.085, 0.11, when);
        noiseBurst(ctx, when, 0.035, 0.09, 1250, 0.9);
      } else if (type === 'capture') {
        tone(ctx, 'triangle', 210, 82, 0.11, 0.14, when);
        noiseBurst(ctx, when, 0.045, 0.12, 1400, 0.9);
        tone(ctx, 'triangle', 250, 92, 0.12, 0.1, when, 0.085);
        noiseBurst(ctx, when + 0.085, 0.04, 0.08, 1700, 0.9);
        tone(ctx, 'sine', 740, 560, 0.17, 0.035, when, 0.03);
      } else if (type === 'pass') {
        tone(ctx, 'sine', 390, 300, 0.16, 0.045, when);
        noiseBurst(ctx, when, 0.13, 0.028, 1800, 0.5);
      } else if (type === 'hint') {
        tone(ctx, 'sine', 660, 660, 0.18, 0.05, when);
        tone(ctx, 'sine', 990, 990, 0.28, 0.045, when, 0.085);
      } else if (type === 'illegal') {
        tone(ctx, 'triangle', 95, 72, 0.1, 0.065, when);
        noiseBurst(ctx, when, 0.025, 0.035, 260, 0.7);
      } else if (type === 'win') {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, index) => tone(ctx, 'sine', f, f, 0.55, 0.055, when, index * 0.11));
      } else if (type === 'lose') {
        [392, 329.63, 261.63].forEach((f, index) => tone(ctx, 'sine', f, f, 0.5, 0.04, when, index * 0.14));
      }
    } catch (error) {
      /* 某些浏览器会限制音频上下文；静默失败即可。 */
    }
  }
  function updateSoundButton() {
    dom.soundBtn.setAttribute('aria-pressed', prefs.sound ? 'true' : 'false');
    dom.soundBtn.setAttribute('aria-label', prefs.sound ? '关闭音效' : '开启音效');
    dom.soundBtn.classList.toggle('is-off', !prefs.sound);
    dom.soundBtn.title = prefs.sound ? '关闭音效' : '开启音效';
  }

  function showToast(text, duration) {
    dom.toast.textContent = text;
    dom.toast.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.remove('is-visible'), duration || 1900);
  }

  /* ================================================================
     弹窗
     ================================================================ */
  function syncModalState() {
    const anyOpen = Boolean(document.querySelector('dialog.modal[open]'));
    document.body.classList.toggle('has-modal', anyOpen);
  }
  function openDialog(dialog) {
    if (!dialog.open) dialog.showModal();
    syncModalState();
  }
  document.querySelectorAll('dialog.modal').forEach((dialog) => {
    dialog.addEventListener('close', () => {
      syncModalState();
      if (dialog === dom.confirmModal) app.confirmAction = null;
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close('dismiss');
    });
  });
  function openRules() {
    openDialog(dom.rulesModal);
  }
  function askConfirm(options) {
    dom.confirmEyebrow.textContent = options.eyebrow || 'CONFIRM';
    dom.confirmTitle.textContent = options.title || '确定吗？';
    dom.confirmText.textContent = options.text || '';
    dom.confirmOkBtn.textContent = options.okText || '确定';
    dom.confirmCancelBtn.textContent = options.cancelText || '取消';
    app.confirmAction = options.onOk || null;
    openDialog(dom.confirmModal);
    dom.confirmCancelBtn.focus();
  }

  /* ================================================================
     棋盘结构与度量
     ================================================================ */
  function pctFor(idx, size) {
    const col = idx % size;
    const row = Math.floor(idx / size);
    const denom = size - 1;
    return [(col / denom) * 100, (row / denom) * 100];
  }
  function buildLinesSvg(geo) {
    const n = geo.size;
    const step = 1000 / (n - 1);
    const inner = n <= 9 ? 2.1 : n <= 13 ? 1.75 : 1.45;
    const outer = inner * 1.75;
    const starR = n <= 9 ? 7.4 : n <= 13 ? 5.8 : 4.6;
    let html = `<g stroke-width="${inner}">`;
    for (let i = 0; i < n; i++) {
      const pos = (i * step).toFixed(3);
      if (i !== 0 && i !== n - 1) {
        html += `<line x1="0" y1="${pos}" x2="1000" y2="${pos}"></line>`;
        html += `<line x1="${pos}" y1="0" x2="${pos}" y2="1000"></line>`;
      }
    }
    html += '</g>';
    for (const star of geo.stars) {
      const cx = (star.col * step).toFixed(3);
      const cy = (star.row * step).toFixed(3);
      html += `<circle cx="${cx}" cy="${cy}" r="${starR}"></circle>`;
    }
    html += `<rect x="0" y="0" width="1000" height="1000" stroke-width="${outer}"></rect>`;
    return html;
  }
  function ensureBoardStructure(size) {
    if (app.builtSize === size) return;
    app.builtSize = size;
    const geo = engine.geometry(size);
    dom.boardLines.innerHTML = buildLinesSvg(geo);
    dom.boardLines.setAttribute('viewBox', '0 0 1000 1000');
    dom.fxLayer.innerHTML = '';
    dom.stoneLayer.innerHTML = '';
    dom.hitLayer.innerHTML = '';
    dom.hitLayer.classList.remove('is-interactive');
    const fragment = document.createDocumentFragment();
    const buttons = [];
    const denom = size - 1;
    for (let idx = 0; idx < geo.count; idx++) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'hit-point';
      button.dataset.idx = String(idx);
      button.tabIndex = -1;
      const col = idx % size;
      const row = Math.floor(idx / size);
      button.style.left = `${((col / denom) * 100).toFixed(4)}%`;
      button.style.top = `${((row / denom) * 100).toFixed(4)}%`;
      button.setAttribute('aria-label', `${engine.coordinateName(size, idx)}，交叉点`);
      buttons.push(button);
      fragment.appendChild(button);
    }
    dom.hitLayer.appendChild(fragment);
    app.hitButtons = buttons;
    app.rovingIdx = clamp(app.rovingIdx, 0, geo.count - 1);
    dom.boardScene.dataset.size = String(size);
    updateBoardMetrics();
  }
  function updateBoardMetrics() {
    const width = dom.boardGrid.clientWidth;
    const size = app.builtSize || (app.tutorial ? 9 : prefs.size);
    if (!width) return;
    const cell = width / (size - 1);
    dom.boardGrid.style.setProperty('--cell', `${cell.toFixed(3)}px`);
    dom.boardScene.style.setProperty('--thick', `${Math.max(14, width * 0.064).toFixed(1)}px`);
    app.metricsCell = cell;
  }
  function hideGhost() {
    dom.ghostStone.classList.remove('is-visible', 'is-risky', 'black', 'white');
    dom.probeTip.classList.remove('is-visible', 'is-danger', 'is-below');
    dom.probeTip.style.left = '50%';
    dom.probeTip.style.top = '50%';
  }
  function showProbeAt(idx, text, danger, size) {
    const [x, y] = pctFor(idx, size);
    dom.probeTip.textContent = text;
    dom.probeTip.style.left = `${clamp(x, 19, 81).toFixed(3)}%`;
    dom.probeTip.style.top = `${y.toFixed(3)}%`;
    dom.probeTip.classList.add('is-visible');
    dom.probeTip.classList.toggle('is-danger', Boolean(danger));
    dom.probeTip.classList.toggle('is-below', y < 25);
  }
  function showGhostAt(idx, color, risky, size) {
    const [x, y] = pctFor(idx, size);
    dom.ghostStone.style.left = `${x.toFixed(3)}%`;
    dom.ghostStone.style.top = `${y.toFixed(3)}%`;
    dom.ghostStone.classList.remove('black', 'white');
    dom.ghostStone.classList.add(color === BLACK ? 'black' : 'white');
    dom.ghostStone.classList.toggle('is-risky', Boolean(risky));
    dom.ghostStone.classList.add('is-visible');
  }

  /* ================================================================
     棋盘渲染、提子动效
     ================================================================ */
  function clearFx() {
    dom.fxLayer.innerHTML = '';
  }
  function spawnCaptureFx(indices, color, size) {
    if (!indices || !indices.length) return;
    const fragment = document.createDocumentFragment();
    indices.forEach((idx, index) => {
      const [x, y] = pctFor(idx, size);
      const ripple = document.createElement('div');
      ripple.className = 'fx-ripple';
      ripple.style.left = `${x.toFixed(3)}%`;
      ripple.style.top = `${y.toFixed(3)}%`;
      ripple.style.setProperty('--fx-delay', `${index * 34}ms`);
      fragment.appendChild(ripple);

      const node = document.createElement('div');
      node.className = `fx-stone ${color === BLACK ? 'black' : 'white'}`;
      node.style.left = `${x.toFixed(3)}%`;
      node.style.top = `${y.toFixed(3)}%`;
      const dir = Math.random() < 0.5 ? -1 : 1;
      node.style.setProperty('--spin', `${(55 + Math.random() * 95) * dir}deg`);
      node.style.setProperty('--drift', `${(6 + Math.random() * 14) * dir}px`);
      node.style.setProperty('--fx-delay', `${index * 34}ms`);
      const shadow = document.createElement('span');
      shadow.className = 'stone-shadow';
      const body = document.createElement('span');
      body.className = 'stone-body';
      node.appendChild(shadow);
      node.appendChild(body);
      fragment.appendChild(node);
    });
    dom.fxLayer.appendChild(fragment);
    const removeAt = 760 + indices.length * 34;
    setTimeout(() => {
      if (!dom.fxLayer) return;
      Array.from(dom.fxLayer.childNodes).forEach((node) => {
        if (node.nodeType === 1 && node.classList.contains('fx-stone') && node.classList.contains(color === BLACK ? 'black' : 'white')) {
          const delay = parseFloat(node.style.getPropertyValue('--fx-delay')) || 0;
          if (delay + 640 <= removeAt) {
            if (node.parentNode) node.parentNode.removeChild(node);
          }
        }
      });
      Array.from(dom.fxLayer.childNodes).forEach((node) => {
        if (node.nodeType === 1 && node.classList.contains('fx-ripple')) {
          const delay = parseFloat(node.style.getPropertyValue('--fx-delay')) || 0;
          if (delay + 600 <= removeAt) {
            if (node.parentNode) node.parentNode.removeChild(node);
          }
        }
      });
    }, removeAt + 60);
  }

  function renderBoard(view) {
    const game = view.game;
    const size = game.size;
    const state = game;
    ensureBoardStructure(size);
    hideGhost();
    dom.stoneLayer.innerHTML = '';
    dom.markerLayer.innerHTML = '';
    dom.territoryLayer.innerHTML = '';

    const isTutorial = view.mode === 'tutorial';
    const interactive = view.interactive;
    const legalSet = interactive && !isTutorial ? new Set(engine.listLegalMoves(state)) : null;

    // 形势图：复盘时也保留，方便讲清每一手的价值
    if (prefs.territory && !isTutorial) {
      const ownership = state.ended ? engine.scoreGame(state).ownership : engine.estimateScore(state).ownership;
      const territoryFrag = document.createDocumentFragment();
      for (let idx = 0; idx < state.board.length; idx++) {
        if (state.board[idx] !== EMPTY || !ownership[idx]) continue;
        const mark = document.createElement('span');
        mark.className = `territory-mark ${ownership[idx] === BLACK ? 'black' : 'white'}`;
        const [x, y] = pctFor(idx, size);
        mark.style.left = `${x.toFixed(3)}%`;
        mark.style.top = `${y.toFixed(3)}%`;
        territoryFrag.appendChild(mark);
      }
      dom.territoryLayer.appendChild(territoryFrag);
    }

    // 棋谱标记：落点提示、上一手、支招 / 课堂提示
    if (prefs.legal && legalSet && legalSet.size) {
      const markerFrag = document.createDocumentFragment();
      for (const idx of legalSet) {
        const dot = document.createElement('span');
        dot.className = 'legal-dot';
        const [x, y] = pctFor(idx, size);
        dot.style.left = `${x.toFixed(3)}%`;
        dot.style.top = `${y.toFixed(3)}%`;
        markerFrag.appendChild(dot);
      }
      dom.markerLayer.appendChild(markerFrag);
    }
    if (state.lastMove >= 0 && state.board[state.lastMove] !== EMPTY && state.moveNo > 0) {
      const last = document.createElement('span');
      last.className = `last-marker ${state.board[state.lastMove] === WHITE ? 'on-white' : ''}`;
      const [x, y] = pctFor(state.lastMove, size);
      last.style.left = `${x.toFixed(3)}%`;
      last.style.top = `${y.toFixed(3)}%`;
      dom.markerLayer.appendChild(last);
    }
    const hintIdx = isTutorial
      ? (app.tutorial && app.tutorial.hintIdx >= 0 ? app.tutorial.hintIdx : -1)
      : (app.hintInfo && app.hintInfo.idx !== PASS && !view.reviewing ? app.hintInfo.idx : -1);
    if (hintIdx >= 0 && state.board[hintIdx] === EMPTY) {
      const hint = document.createElement('span');
      hint.className = 'hint-marker';
      const [x, y] = pctFor(hintIdx, size);
      hint.style.left = `${x.toFixed(3)}%`;
      hint.style.top = `${y.toFixed(3)}%`;
      dom.markerLayer.appendChild(hint);
    }

    // 棋子
    const stoneFrag = document.createDocumentFragment();
    const newMove = view.animate && state.lastMove >= 0 ? state.lastMove : -1;
    for (let idx = 0; idx < state.board.length; idx++) {
      const color = state.board[idx];
      if (color === EMPTY) continue;
      const stone = document.createElement('div');
      stone.className = `stone ${color === BLACK ? 'black' : 'white'}`;
      stone.dataset.idx = String(idx);
      if (idx === newMove && !view.reviewing) stone.classList.add('is-new');
      const [x, y] = pctFor(idx, size);
      stone.style.left = `${x.toFixed(3)}%`;
      stone.style.top = `${y.toFixed(3)}%`;
      const shadow = document.createElement('span');
      shadow.className = 'stone-shadow';
      const body = document.createElement('span');
      body.className = 'stone-body';
      stone.appendChild(shadow);
      stone.appendChild(body);
      stoneFrag.appendChild(stone);
    }
    dom.stoneLayer.appendChild(stoneFrag);
    if (!view.reviewing) app.lastRenderedAnimationMove = state.moveNo;

    // 点击层状态与无障碍标签
    dom.hitLayer.classList.toggle('is-interactive', interactive);
    const roving = clamp(app.rovingIdx, 0, app.hitButtons.length - 1);
    for (let idx = 0; idx < app.hitButtons.length; idx++) {
      const button = app.hitButtons[idx];
      const coord = engine.coordinateName(size, idx);
      const stone = state.board[idx];
      let label;
      if (stone !== EMPTY) {
        label = `${coord}，已有${colorName(stone)}`;
      } else if (!interactive) {
        label = `${coord}，空位`;
      } else if (isTutorial) {
        label = `${coord}，空位，点击尝试落子`;
      } else if (legalSet.has(idx)) {
        label = `${coord}，空位，可落子`;
      } else {
        const probe = engine.probeMove(state, idx);
        label = probe.ok ? `${coord}，空位，可落子` : `${coord}，${probe.error === 'ko' ? '打劫禁着点' : '禁入点'}，不可落子`;
      }
      button.setAttribute('aria-label', label);
      button.tabIndex = interactive && idx === roving ? 0 : -1;
    }
    requestAnimationFrame(updateBoardMetrics);
    updateBoardMetrics();
  }

  /* ================================================================
     界面渲染
     ================================================================ */
  function renderDuel(view) {
    const state = view.game;
    const humanColor = view.humanColor;
    const aiColor = otherColor(humanColor);
    const isTutorial = view.mode === 'tutorial';
    const tutorial = app.tutorial;
    let activeHuman = false;
    let activeAI = false;
    let seal = '';
    let title = '';
    let sub = '';
    let isWhiteSeal = false;
    let thinking = false;
    let warn = false;

    dom.humanStone.className = `mini-stone ${humanColor === BLACK ? 'black' : 'white'}`;
    dom.aiStone.className = `mini-stone ${aiColor === BLACK ? 'black' : 'white'}`;
    dom.humanSide.textContent = `执${humanColor === BLACK ? '黑' : '白'}`;
    dom.aiSide.textContent = isTutorial ? '示范' : `执${aiColor === BLACK ? '黑' : '白'}`;
    dom.humanCaptures.textContent = `提子 ${state.captures[humanColor] || 0}`;
    dom.aiCaptures.textContent = `提子 ${state.captures[aiColor] || 0}`;
    dom.aiName.textContent = isTutorial ? '学堂' : LEVELS[prefs.level].name;
    dom.aiAvatar.textContent = isTutorial ? '学' : '弈';

    if (isTutorial) {
      const lesson = LESSONS[tutorial.index];
      const humanTurn = lesson.setup.turn;
      if (tutorial.done) {
        seal = '成';
        title = '本课通关';
        sub = '点「下一课」继续';
      } else {
        activeHuman = true;
        seal = humanTurn === BLACK ? '黑' : '白';
        isWhiteSeal = humanTurn === WHITE;
        title = '轮到你落子';
        sub = '互动课堂 · 按提示落子';
      }
    } else if (view.reviewing) {
      const entry = view.entry;
      const actor = entry && entry.actor ? entry.actor : null;
      seal = actor ? (actor === BLACK ? '黑' : '白') : '复';
      isWhiteSeal = actor === WHITE;
      title = `复盘 · ${view.reviewIndex === 0 ? '开局' : `第 ${view.reviewIndex} 手`}`;
      sub = '用上方按钮逐手回看';
    } else if (state.ended) {
      const result = state.result || engine.scoreGame(state);
      seal = result.winner === BLACK ? '黑' : '白';
      isWhiteSeal = result.winner === WHITE;
      title = result.winner === prefs.color ? '你赢了' : '电脑赢了';
      sub = `终局 · 胜 ${formatPoints(result.margin)} 点`;
    } else {
      const turn = state.turn;
      if (app.aiThinking) {
        activeAI = true;
        thinking = true;
        seal = aiColor === BLACK ? '黑' : '白';
        isWhiteSeal = aiColor === WHITE;
        title = '电脑思考中';
        sub = `${LEVELS[prefs.level].name} · 正在推演`;
      } else {
        activeHuman = turn === humanColor;
        activeAI = turn === aiColor;
        seal = turn === BLACK ? '黑' : '白';
        isWhiteSeal = turn === WHITE;
        title = activeHuman ? '轮到你落子' : '电脑回合';
        if (activeHuman && state.passes === 1) {
          sub = '对手已停一手 · 再停即数子';
          warn = true;
        } else {
          sub = `${sizeName(state.size)} · 第 ${state.moveNo} 手`;
        }
      }
    }

    dom.humanDuel.classList.toggle('is-active', activeHuman);
    dom.aiDuel.classList.toggle('is-active', activeAI);
    dom.turnPill.classList.toggle('is-white', isWhiteSeal);
    dom.turnPill.classList.toggle('is-thinking', thinking);
    dom.turnPill.classList.toggle('is-warn', warn);
    dom.turnSeal.textContent = seal;
    dom.turnTitle.textContent = title;
    dom.turnSub.textContent = sub;
  }

  function commentSeal(comment) {
    if (!comment) return '评';
    if (comment.title === '自紧一气') return '慎';
    if (comment.title === '未能落子') return '禁';
    return comment.title ? comment.title.charAt(0) : '评';
  }
  function feedbackFromEntry(entry, review) {
    if (!entry) return { title: '落子有声，手谈开始', text: '', tone: 'calm', seal: '评', meta: '本手棋评' };
    const comment = entry.comment || { title: '落子', text: '', tone: 'calm' };
    if (entry.type === 'start') {
      return { title: review ? '复盘 · 开局' : '落子有声，手谈开始', text: comment.text, tone: 'calm', seal: '评', meta: review ? '复盘 · 开局' : '本手棋评' };
    }
    const who = entry.actor === prefs.color ? '你' : '电脑';
    const prefix = review ? `复盘 · ${who}` : who;
    return {
      title: `${prefix} · ${comment.title}`,
      text: comment.text,
      tone: comment.tone || 'calm',
      seal: review ? '复' : commentSeal(comment),
      meta: review ? `第 ${app.reviewIndex} / ${app.timeline.length - 1} 手` : (entry.actor === prefs.color ? '本手棋评' : `电脑应手 · ${LEVELS[prefs.level].name}`),
    };
  }
  function getFeedback(view) {
    if (view.mode === 'tutorial' && app.tutorial) {
      return app.tutorial.feedback || { title: '互动课堂', text: '', tone: 'calm', seal: '学', meta: '互动课堂' };
    }
    if (app.flash) return app.flash;
    if (app.hintInfo) {
      const desc = app.hintInfo.desc;
      return {
        title: `支招 · ${desc.title}`,
        text: app.hintInfo.idx === PASS ? desc.text : `${desc.text} 建议落点已用金色圆环标出，轻点即可落子。`,
        tone: desc.tone || 'calm',
        seal: '招',
        meta: '支招 · 不代你落子',
      };
    }
    if (view.reviewing) return feedbackFromEntry(view.entry, true);
    return feedbackFromEntry(currentEntry(), false);
  }
  function renderFeedback(view) {
    const fb = getFeedback(view);
    dom.feedbackBar.dataset.tone = fb.tone || 'calm';
    dom.feedbackSeal.textContent = fb.seal || '评';
    dom.feedbackTitle.textContent = fb.title;
    dom.feedbackText.textContent = fb.text;
    dom.feedbackMeta.textContent = fb.meta || '本手棋评';
  }
  function setFeedbackOnly(view) {
    renderFeedback(view);
  }

  function renderReviewBar(view) {
    const reviewing = view.reviewing;
    dom.reviewBar.hidden = !reviewing;
    if (!reviewing) return;
    const total = app.timeline.length - 1;
    const index = app.reviewIndex;
    dom.reviewCount.textContent = index === 0 ? '开局' : `第 ${index} / ${total} 手`;
    dom.reviewPrevBtn.disabled = index <= 0;
    dom.reviewNextBtn.disabled = index >= total;
  }

  function canUndo() {
    if (app.mode !== 'game' || app.aiThinking || app.reviewIndex !== null) return false;
    const game = currentGame();
    if (game.ended) return false;
    return app.timeline.some((entry) => entry.actor === prefs.color);
  }
  function renderPlayUI(view) {
    const isTutorial = view.mode === 'tutorial';
    dom.playUI.hidden = isTutorial;
    dom.lessonPanel.hidden = !isTutorial;
    dom.sidebar.classList.toggle('is-tutorial', isTutorial);
    dom.arena.classList.toggle('is-tutorial', isTutorial);

    dom.lessonDeck.classList.toggle('is-active', isTutorial);
    lessonCards.forEach((card, index) => {
      const isCurrent = isTutorial && app.tutorial.index === index;
      const done = Boolean(app.progress[index]);
      card.classList.toggle('is-current', isCurrent);
      card.classList.toggle('is-done', done);
      const stateEl = card.querySelector('.lesson-state');
      if (stateEl) {
        if (isCurrent) stateEl.textContent = done ? '已过关 · 再练一次' : '正在学习';
        else if (done) stateEl.textContent = '已过关 · 再练一次';
        else stateEl.textContent = '开始这一课';
      }
      const launch = card.querySelector('.lesson-launch');
      if (launch) launch.setAttribute('aria-pressed', isCurrent ? 'true' : 'false');
    });

    if (isTutorial) {
      renderLessonPanel(view);
      return;
    }

    // 棋力、棋盘、执子
    const settingsLocked = app.aiThinking;
    dom.levelGrid.querySelectorAll('.level-card').forEach((button) => {
      const level = Number(button.dataset.level);
      const active = level === prefs.level;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
      button.disabled = settingsLocked;
      const pips = button.querySelectorAll('.level-pips i');
      pips.forEach((pip, index) => pip.classList.toggle('on', index < level));
    });
    dom.levelHint.textContent = `${LEVELS[prefs.level].name} · ${LEVELS[prefs.level].note}`;
    dom.sizeGroup.querySelectorAll('.seg-btn').forEach((button) => {
      const active = Number(button.dataset.size) === prefs.size;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
      button.disabled = settingsLocked;
    });
    dom.colorGroup.querySelectorAll('.seg-btn').forEach((button) => {
      const active = Number(button.dataset.color) === prefs.color;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
      button.disabled = settingsLocked;
    });
    dom.legalToggle.setAttribute('aria-pressed', prefs.legal ? 'true' : 'false');
    dom.territoryToggle.setAttribute('aria-pressed', prefs.territory ? 'true' : 'false');

    // 形势判断
    const state = view.game;
    const estimate = state.ended ? engine.scoreGame(state) : engine.estimateScore(state);
    const black = estimate.black;
    const white = estimate.white;
    const total = Math.max(1, black + white);
    dom.blackBar.style.width = `${((black / total) * 100).toFixed(2)}%`;
    dom.whiteBar.style.width = `${((white / total) * 100).toFixed(2)}%`;
    dom.blackScore.textContent = formatPoints(black);
    dom.whiteScore.textContent = formatPoints(white);
    dom.komiText.textContent = formatPoints(state.komi);
    const diff = white - black;
    if (state.ended) {
      dom.positionLead.textContent = `${diff > 0 ? '白' : '黑'}方胜 ${formatPoints(Math.abs(diff))} 点`;
    } else if (diff > 0) {
      dom.positionLead.textContent = `白方领先 ${formatPoints(diff)} 点`;
    } else if (diff < 0) {
      dom.positionLead.textContent = `黑方领先 ${formatPoints(-diff)} 点`;
    } else {
      dom.positionLead.textContent = '形势持平';
    }
    dom.engineNote.textContent = `${LEVELS[prefs.level].name} · ${sizeShort(prefs.size)} · 中国规则数子 · 贴目 ${formatPoints(KOMI)}`;

    // 按钮状态
    dom.hintBtn.disabled = !view.interactive;
    dom.passBtn.disabled = !view.interactive;
    dom.undoBtn.disabled = !canUndo();
    dom.hintBtn.title = app.hintInfo ? '收起支招标记（快捷键 H）' : '给当前局面一个参考落点（快捷键 H）';
    dom.restartBtn.disabled = false;
  }

  function renderLessonPanel(view) {
    const tutorial = app.tutorial;
    const lesson = LESSONS[tutorial.index];
    const total = LESSONS.length;
    dom.tutStep.textContent = `第 ${tutorial.index + 1} 课 / 共 ${total} 课`;
    dom.tutProgress.innerHTML = LESSONS.map((_, index) => {
      const cls = app.progress[index] ? 'is-done' : (index === tutorial.index ? 'is-current' : '');
      return `<i class="${cls}"></i>`;
    }).join('');
    dom.tutTitle.textContent = lesson.title;
    dom.tutIntro.textContent = lesson.intro;
    dom.tutGoal.textContent = lesson.goal;
    dom.tutTip.textContent = lesson.tip;
    dom.tutSuccess.hidden = !tutorial.done;
    dom.tutSuccessTitle.textContent = tutorial.successTitle || lesson.successTitle;
    dom.tutSuccessText.textContent = tutorial.successText || lesson.successText;
    dom.tutHintBtn.disabled = tutorial.done;
    dom.tutNextBtn.disabled = !tutorial.done;
    dom.tutNextBtn.textContent = tutorial.index >= total - 1 ? '回到对弈' : '下一课';
    dom.tutNextBtn.title = tutorial.index >= total - 1 ? '结束课堂，回到当前对局' : '开始下一课';
    dom.tutListItems.innerHTML = LESSONS.map((item, index) => {
      const cls = [
        'tut-link',
        index === tutorial.index ? 'is-current' : '',
        app.progress[index] ? 'is-done' : '',
      ].filter(Boolean).join(' ');
      const status = app.progress[index] ? '已完成' : (index === tutorial.index ? '学习中' : `第 ${index + 1} 课`);
      return `<button class="${cls}" type="button" data-lesson="${index}"><span class="num">${String(index + 1).padStart(2, '0')}</span><span class="name">${item.title}</span><span class="state">${status}</span></button>`;
    }).join('');
  }

  function renderRecord(view) {
    if (view.mode === 'tutorial') return;
    const total = app.timeline.length - 1;
    dom.moveCount.textContent = `${total} 手`;
    dom.recordEmpty.hidden = total > 0;
    dom.moveList.hidden = total === 0;
    if (total === 0) {
      dom.moveList.innerHTML = '';
      return;
    }
    const currentIdx = view.reviewing ? app.reviewIndex : total;
    let html = '';
    for (let index = 1; index <= total; index++) {
      const entry = app.timeline[index];
      const isAI = entry.actor !== prefs.color;
      const coord = entry.idx === PASS ? '停一手' : engine.coordinateName(view.actual.size, entry.idx);
      const tag = entry.idx === PASS ? '' : (entry.comment && entry.comment.title ? entry.comment.title : '');
      const dot = entry.actor === BLACK ? 'black' : 'white';
      html += `<li><button class="move-entry ${isAI ? 'is-ai' : ''} ${index === currentIdx ? 'is-current' : ''}" type="button" data-entry-index="${index}" aria-label="第 ${index} 手，${entry.actor === prefs.color ? '你' : '电脑'}，${coord}${tag ? '，' + tag : ''}，点击复盘">
        <span class="move-no">${String(index).padStart(2, '0')}</span>
        <span class="move-dot ${dot}" aria-hidden="true"></span>
        <span class="move-coord">${coord}</span>
        <span class="move-tag">${tag}</span>
      </button></li>`;
    }
    dom.moveList.innerHTML = html;
    const currentItem = dom.moveList.querySelector(`[data-entry-index="${currentIdx}"]`);
    if (currentItem) {
      const list = dom.recordList;
      const top = currentItem.offsetTop;
      const bottom = top + currentItem.offsetHeight;
      if (view.reviewing) {
        if (top < list.scrollTop) list.scrollTop = Math.max(0, top - 30);
        else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight + 24;
      }
    }
  }

  function renderAll() {
    const view = getView();
    renderDuel(view);
    renderBoard(view);
    renderPlayUI(view);
    renderRecord(view);
    renderReviewBar(view);
    renderFeedback(view);
  }
  function renderThinkingUI() {
    const view = getView();
    renderDuel(view);
    renderPlayUI(view);
    renderFeedback(view);
  }

  /* ================================================================
     对局操作
     ================================================================ */
  function staticStartText() {
    return prefs.color === BLACK
      ? '你执黑先行。点选交叉点落子，电脑执白，会在你落子后应手。'
      : '你执白后行。电脑执黑先行，稍等它落下第一子。';
  }
  function stopPending() {
    app.aiToken++;
    if (app.aiTimer) {
      clearTimeout(app.aiTimer);
      app.aiTimer = null;
    }
    if (app.resultTimer) {
      clearTimeout(app.resultTimer);
      app.resultTimer = null;
    }
    app.aiThinking = false;
  }
  function startNewGame() {
    stopPending();
    if (dom.resultModal.open) dom.resultModal.close('dismiss');
    clearFx();
    hideGhost();
    app.mode = 'game';
    app.tutorial = null;
    app.reviewIndex = null;
    app.hintInfo = null;
    app.flash = null;
    app.lastRenderedAnimationMove = 0;
    app.rovingIdx = 0;
    const state = engine.createGame(prefs.size, KOMI, BLACK);
    app.timeline = [{
      type: 'start', state, actor: null, idx: null, capturedCount: 0,
      comment: { title: '落子有声，手谈开始', text: staticStartText(), tone: 'calm' },
    }];
    renderAll();
    if (prefs.color === WHITE) scheduleAI();
  }
  function createEntry(before, idx, result) {
    return {
      type: idx === PASS ? 'pass' : 'move',
      state: result.game,
      actor: before.turn,
      idx,
      capturedCount: result.capturedCount || 0,
      comment: engine.describeMove(before, idx),
    };
  }
  function commitEntry(entry) {
    app.flash = null;
    app.hintInfo = null;
    app.reviewIndex = null;
    app.timeline.push(entry);
  }
  function animateImpact() {
    dom.boardScene.classList.remove('is-impact');
    void dom.boardScene.offsetWidth;
    dom.boardScene.classList.add('is-impact');
    setTimeout(() => dom.boardScene.classList.remove('is-impact'), 380);
  }
  function handleBoardClick(idx) {
    if (app.mode === 'tutorial') {
      handleTutorialClick(idx);
      return;
    }
    if (app.reviewIndex !== null) {
      showToast('正在复盘，点「回到对局」后再落子。');
      return;
    }
    const game = currentGame();
    if (app.aiThinking) {
      showToast('电脑正在思考，稍候片刻。');
      return;
    }
    if (game.ended) {
      showToast('本局已结束，可以点棋谱复盘，或重开一局。');
      return;
    }
    if (game.turn !== prefs.color) {
      showToast('现在还没轮到你落子。');
      return;
    }
    const before = game;
    const actor = before.turn;
    const result = engine.playMove(before, idx);
    if (!result.ok) {
      dom.feedbackBar.dataset.tone = 'warn';
      dom.feedbackSeal.textContent = '禁';
      dom.feedbackTitle.textContent = result.error === 'ko' ? '打劫 · 暂不能立即回提' : '这一手不能下';
      dom.feedbackText.textContent = engine.errorMessage(result.error);
      dom.feedbackMeta.textContent = '落子提示';
      playSound('illegal');
      animateImpact();
      hideGhost();
      return;
    }
    clearFx();
    if (result.capturedCount > 0) {
      spawnCaptureFx(result.captured, otherColor(actor), before.size);
      playSound('capture');
      animateImpact();
    } else {
      playSound('place');
    }
    hideGhost();
    commitEntry(createEntry(before, idx, result));
    renderAll();
    if (result.game.ended) {
      scheduleResultModal(++app.aiToken);
    } else {
      scheduleAI();
    }
  }
  function scheduleAI() {
    if (app.mode !== 'game') return;
    const game = currentGame();
    const aiColor = otherColor(prefs.color);
    if (game.ended || game.turn !== aiColor) return;
    stopPending();
    const token = app.aiToken;
    app.aiThinking = true;
    const level = prefs.level;
    renderThinkingUI();
    app.aiTimer = setTimeout(() => {
      app.aiTimer = null;
      if (token !== app.aiToken || app.mode !== 'game') return;
      const before = currentGame();
      if (before.ended || before.turn !== aiColor) {
        app.aiThinking = false;
        renderAll();
        return;
      }
      let aiResult = null;
      try {
        aiResult = engine.findBestMove(before, level, { timeMs: level === 3 ? 1400 : 2400 });
      } catch (error) {
        console.error('AI move failed', error);
      }
      if (token !== app.aiToken || app.mode !== 'game') return;
      app.aiThinking = false;
      let idx = aiResult && typeof aiResult.move === 'number' ? aiResult.move : PASS;
      let result = idx === PASS ? engine.passMove(before) : engine.playMove(before, idx);
      if (!result || !result.ok) {
        const legal = engine.listLegalMoves(before);
        if (legal.length) {
          idx = legal[0];
          result = engine.playMove(before, idx);
        } else {
          idx = PASS;
          result = engine.passMove(before);
        }
      }
      clearFx();
      if (result.capturedCount > 0) {
        spawnCaptureFx(result.captured, otherColor(before.turn), before.size);
        playSound('capture');
        animateImpact();
      } else {
        playSound(idx === PASS ? 'pass' : 'place');
      }
      app.flash = null;
      app.hintInfo = null;
      app.timeline.push(createEntry(before, idx, result));
      renderAll();
      if (result.game.ended) scheduleResultModal(app.aiToken);
    }, 360 + Math.round(Math.random() * 170));
  }
  function executePass() {
    if (app.mode !== 'game') return;
    const game = currentGame();
    if (game.ended) return;
    if (app.aiThinking || game.turn !== prefs.color) {
      showToast('还没轮到你落子。');
      return;
    }
    const result = engine.passMove(game);
    if (!result.ok) return;
    clearFx();
    hideGhost();
    playSound('pass');
    commitEntry(createEntry(game, PASS, result));
    renderAll();
    if (result.game.ended) {
      scheduleResultModal(++app.aiToken);
    } else {
      scheduleAI();
    }
  }
  function handlePass() {
    if (app.mode !== 'game' || app.reviewIndex !== null) return;
    const game = currentGame();
    if (game.ended) return;
    if (app.aiThinking) {
      showToast('电脑正在思考，稍候片刻。');
      return;
    }
    if (game.turn !== prefs.color) {
      showToast('还没轮到你落子。');
      return;
    }
    if (game.passes === 1) {
      askConfirm({
        eyebrow: 'PASS & COUNT',
        title: '停一手并数子？',
        text: '对手刚刚停了一手。你再停一手，双方连续停一手，将按中国规则数子：己方棋子数 + 围住的空点数，白棋另加贴目 7.5。',
        okText: '停一手，数子',
        cancelText: '再看看棋盘',
        onOk: executePass,
      });
    } else {
      executePass();
    }
  }
  function handleUndo() {
    if (!canUndo()) return;
    stopPending();
    let removedHuman = false;
    while (app.timeline.length > 1) {
      const entry = app.timeline.pop();
      if (entry.actor === prefs.color) removedHuman = true;
      const top = currentEntry();
      if (removedHuman && top.state.turn === prefs.color && !top.state.ended) break;
    }
    app.reviewIndex = null;
    app.hintInfo = null;
    app.flash = {
      title: '悔棋 · 退回上一回合',
      text: '你上一次落子与电脑的应手一并收回，现在重新轮到你。',
      tone: 'calm', seal: '悔', meta: '对局提示',
    };
    clearFx();
    hideGhost();
    app.lastRenderedAnimationMove = currentGame().moveNo;
    app.rovingIdx = 0;
    renderAll();
    const game = currentGame();
    if (game.turn !== prefs.color && !game.ended) scheduleAI();
  }
  function handleHint() {
    if (app.mode !== 'game') return;
    if (app.reviewIndex !== null) {
      showToast('正在复盘，回到对局后再支招。');
      return;
    }
    const game = currentGame();
    if (game.ended) {
      showToast('本局已经结束。');
      return;
    }
    if (app.aiThinking) {
      showToast('电脑正在思考，稍候片刻。');
      return;
    }
    if (game.turn !== prefs.color) {
      showToast('还没轮到你落子。');
      return;
    }
    if (app.hintInfo) {
      app.hintInfo = null;
      renderAll();
      return;
    }
    const result = engine.findBestMove(game, 4, { timeMs: 1600 });
    if (!result) return;
    app.flash = null;
    if (result.move === PASS) {
      app.hintInfo = {
        idx: PASS,
        desc: {
          title: '可以停一手',
          text: '当前局面已经没有值得争的要点。若对手也已停一手，双方连续停一手即进入数子。',
          tone: 'calm',
        },
      };
    } else {
      app.hintInfo = { idx: result.move, desc: engine.describeMove(game, result.move) };
    }
    playSound('hint');
    renderAll();
  }

  /* ---------- 终局 ---------- */
  function scheduleResultModal(token) {
    if (app.resultTimer) clearTimeout(app.resultTimer);
    app.resultTimer = setTimeout(() => {
      app.resultTimer = null;
      if (token !== app.aiToken || app.mode !== 'game') return;
      const game = currentGame();
      if (!game.ended || app.reviewIndex !== null) return;
      showResultModal();
    }, 620);
  }
  function showResultModal() {
    if (app.mode !== 'game') return;
    const game = currentGame();
    if (!game.ended) return;
    const result = game.result || engine.scoreGame(game);
    const humanWon = result.winner === prefs.color;
    dom.resultCard.dataset.result = humanWon ? 'win' : 'lose';
    dom.resultSeal.textContent = humanWon ? '胜' : '负';
    dom.resultEyebrow.textContent = humanWon ? 'YOU WIN · 手谈一局' : 'GAME OVER · 棋差一着';
    dom.resultTitle.textContent = humanWon ? '这一局，你赢了' : '这一局，电脑赢了';
    const winnerName = result.winner === BLACK ? '黑棋' : '白棋';
    const loserName = result.winner === BLACK ? '白棋' : '黑棋';
    dom.resultDesc.textContent = humanWon
      ? `你执${prefs.color === BLACK ? '黑' : '白'}，${winnerName}以 ${formatPoints(result.margin)} 点胜出。收束稳健，官子有功。`
      : `${winnerName}以 ${formatPoints(result.margin)} 点胜出，${loserName}这一局的收获，可以回到棋谱里慢慢找。`;
    dom.resultBlack.textContent = formatPoints(result.black);
    dom.resultWhite.textContent = formatPoints(result.white);
    dom.resultMoves.textContent = `共 ${game.moveNo} 手`;
    dom.resultCaps.textContent = `你提子 ${game.captures[prefs.color]} · 电脑提子 ${game.captures[otherColor(prefs.color)]}`;
    dom.resultLevel.textContent = `${LEVELS[prefs.level].name} · ${sizeShort(prefs.size)}`;
    if (!dom.resultModal.open) openDialog(dom.resultModal);
    playSound(humanWon ? 'win' : 'lose');
    setTimeout(() => { try { dom.resultAgainBtn.focus(); } catch (error) { /* ignore */ } }, 60);
  }

  /* ---------- 复盘 ---------- */
  function enterReview(index) {
    if (app.mode !== 'game' || app.timeline.length <= 1) return;
    const targetIdx = clamp(Number(index) || 0, 0, app.timeline.length - 1);
    if (app.aiThinking) stopPending();
    if (app.resultTimer) {
      clearTimeout(app.resultTimer);
      app.resultTimer = null;
    }
    if (dom.resultModal.open) dom.resultModal.close('review');
    app.reviewIndex = targetIdx;
    app.hintInfo = null;
    app.flash = null;
    clearFx();
    hideGhost();
    app.lastRenderedAnimationMove = currentGame().moveNo;
    renderAll();
    ensureBoardVisible();
  }
  function stepReview(delta) {
    if (app.reviewIndex === null) return;
    const next = clamp(app.reviewIndex + delta, 0, app.timeline.length - 1);
    if (next === app.reviewIndex) return;
    app.reviewIndex = next;
    app.hintInfo = null;
    app.flash = null;
    renderAll();
    const currentItem = dom.moveList.querySelector(`[data-entry-index="${next}"]`);
    if (currentItem) currentItem.blur();
  }
  function exitReview() {
    if (app.reviewIndex === null) return;
    app.reviewIndex = null;
    app.flash = null;
    app.lastRenderedAnimationMove = currentGame().moveNo;
    renderAll();
    const game = currentGame();
    if (!game.ended && game.turn !== prefs.color) scheduleAI();
  }

  /* ================================================================
     互动课堂
     ================================================================ */
  function buildLessonState(lesson) {
    const s = lesson.setup;
    const game = engine.fromSetup(9, s.black.slice(), s.white.slice(), s.turn, KOMI);
    return game;
  }
  function startLesson(index) {
    const lessonIndex = clamp(Number(index) || 0, 0, LESSONS.length - 1);
    stopPending();
    if (dom.resultModal.open) dom.resultModal.close('dismiss');
    clearFx();
    hideGhost();
    app.aiToken++;
    app.aiThinking = false;
    app.reviewIndex = null;
    app.hintInfo = null;
    app.flash = null;
    app.mode = 'tutorial';
    const lesson = LESSONS[lessonIndex];
    const game = buildLessonState(lesson);
    app.tutorial = {
      index: lessonIndex,
      game,
      done: false,
      hintIdx: -1,
      feedback: {
        title: `学堂 · ${lesson.title}`,
        text: `本课目标：${lesson.goal}`,
        tone: 'calm', seal: '学', meta: `互动课堂 · 第 ${lessonIndex + 1} 课`,
      },
      successTitle: lesson.successTitle,
      successText: lesson.successText,
    };
    app.lastRenderedAnimationMove = game.moveNo;
    app.rovingIdx = 0;
    renderAll();
    ensureBoardVisible();
  }
  function exitTutorial() {
    if (app.mode !== 'tutorial') return;
    stopPending();
    app.mode = 'game';
    app.tutorial = null;
    app.hintInfo = null;
    app.flash = null;
    clearFx();
    hideGhost();
    app.lastRenderedAnimationMove = currentGame().moveNo;
    renderAll();
    const game = currentGame();
    if (!game.ended && game.turn !== prefs.color) scheduleAI();
    ensureBoardVisible();
  }
  function completeLesson(feedback, successTitle, successText) {
    const tutorial = app.tutorial;
    if (!tutorial) return;
    tutorial.done = true;
    tutorial.hintIdx = -1;
    tutorial.feedback = feedback;
    tutorial.successTitle = successTitle;
    tutorial.successText = successText;
    app.progress[tutorial.index] = true;
    saveProgress();
    playSound('hint');
    renderAll();
  }
  function handleTutorialHint() {
    if (app.mode !== 'tutorial' || !app.tutorial || app.tutorial.done) return;
    const tutorial = app.tutorial;
    const lesson = LESSONS[tutorial.index];
    tutorial.hintIdx = lesson.target;
    tutorial.feedback = {
      title: '提示落点',
      text: `${lesson.hintText} 金色圆环已经标在棋盘上。`,
      tone: 'calm', seal: '招', meta: '互动课堂 · 提示',
    };
    playSound('hint');
    renderAll();
  }
  function tutorialWrong() {
    const tutorial = app.tutorial;
    const lesson = LESSONS[tutorial.index];
    tutorial.feedback = {
      title: '再想一想',
      text: lesson.wrongText,
      tone: 'caution', seal: '思', meta: '互动课堂 · 想一想',
    };
    playSound('illegal');
    renderFeedback(getView());
  }
  function handleTutorialClick(idx) {
    const tutorial = app.tutorial;
    if (!tutorial || tutorial.done) return;
    const lesson = LESSONS[tutorial.index];
    const before = tutorial.game;
    if (before.board[idx] !== EMPTY) {
      tutorialWrong();
      return;
    }
    if (!lesson.accepted.includes(idx)) {
      tutorialWrong();
      return;
    }
    if (lesson.kind === 'forbidden') {
      const probe = engine.probeMove(before, idx);
      if (probe.ok) {
        tutorialWrong();
        return;
      }
      const feedback = {
        title: '禁入点 · 确实不能下',
        text: '黑棋落在 E5 后没有气，又不能提掉白棋（它们还有别的气），所以这是禁入点。',
        tone: 'good', seal: '禁', meta: '互动课堂 · 完成',
      };
      playSound('illegal');
      completeLesson(feedback, lesson.successTitle, lesson.successText);
      return;
    }
    const result = engine.playMove(before, idx);
    if (!result.ok) {
      tutorialWrong();
      return;
    }
    clearFx();
    if (result.capturedCount > 0) {
      spawnCaptureFx(result.captured, otherColor(before.turn), before.size);
      playSound('capture');
      animateImpact();
    } else {
      playSound('place');
    }
    tutorial.game = result.game;
    tutorial.hintIdx = -1;
    let successText = lesson.successText;
    if (lesson.kind === 'escape') {
      const group = engine.getGroupInfo(result.game, idx);
      const libs = group ? group.libCount : 3;
      successText = `白棋在 G5 长出，三颗白棋连成一块，共有 ${libs} 口气，转危为安。`;
    }
    const feedback = {
      title: `${lesson.successTitle} · ${lesson.kind === 'opening' ? 'C7' : 'G5'}`,
      text: successText,
      tone: 'good', seal: '成', meta: '互动课堂 · 完成',
    };
    // 第四课提示是 C7，但学员可能落在别的角；通用标题更准确。
    if (lesson.kind === 'opening') feedback.title = '占角成功 · 第一手';
    completeLesson(feedback, lesson.successTitle, successText);
  }

  function ensureBoardVisible() {
    if (!dom.boardScene || !dom.boardScene.getBoundingClientRect) return;
    const rect = dom.boardScene.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight;
    if (rect.top < 8 || rect.bottom > vh - 24) {
      try {
        // 对齐到对弈区顶部，让顶栏整条滚出视野，避免半截悬在页面上沿。
        const arena = dom.arena || document.querySelector('.arena');
        if (!arena) return;
        const top = Math.max(0, arena.getBoundingClientRect().top + window.scrollY - 2);
        window.scrollTo({ top, behavior: reduceMotion ? 'auto' : 'smooth' });
      } catch (error) { /* 老浏览器不支持对象参数 */ }
    }
  }

  /* ================================================================
     设置切换
     ================================================================ */
  function applySettingAndRestart(apply) {
    apply();
    savePrefs();
    startNewGame();
  }
  function handleLevelClick(level) {
    if (level === prefs.level) return;
    prefs.level = level;
    savePrefs();
    app.hintInfo = null;
    app.flash = {
      title: `电脑棋力 · ${LEVELS[level].name}`,
      text: `${LEVELS[level].note}。下一手电脑落子时生效。`,
      tone: 'calm', seal: '弈', meta: '对局设置',
    };
    renderAll();
  }
  function handleSizeClick(size) {
    if (size === prefs.size) return;
    const hasProgress = app.timeline.length > 1 && !currentGame().ended && app.mode === 'game';
    const apply = () => { prefs.size = size; savePrefs(); startNewGame(); };
    if (hasProgress) {
      askConfirm({
        eyebrow: 'CHANGE BOARD',
        title: `换作 ${sizeShort(size)} 棋盘？`,
        text: `切换棋盘会另起一局，当前棋谱（共 ${app.timeline.length - 1} 手）将被清空。棋力与执子保持不变。`,
        okText: `换 ${sizeShort(size)}，重新开局`,
        cancelText: '继续这局',
        onOk: apply,
      });
    } else {
      apply();
    }
  }
  function handleColorClick(color) {
    if (color === prefs.color) return;
    const hasProgress = app.timeline.length > 1 && !currentGame().ended && app.mode === 'game';
    const apply = () => { prefs.color = color; savePrefs(); startNewGame(); };
    if (hasProgress) {
      askConfirm({
        eyebrow: 'SWITCH SIDES',
        title: `改执${color === BLACK ? '黑棋' : '白棋'}？`,
        text: `换边会另起一局，当前棋谱（共 ${app.timeline.length - 1} 手）将被清空。${color === BLACK ? '你执黑先行。' : '你执白后行，电脑执黑先行。'}`,
        okText: '换边，重新开局',
        cancelText: '继续这局',
        onOk: apply,
      });
    } else {
      apply();
    }
  }
  function handleRestart() {
    if (app.mode !== 'game') return;
    const game = currentGame();
    const hasProgress = app.timeline.length > 1 || game.moveNo > 0;
    if (hasProgress && !game.ended) {
      askConfirm({
        eyebrow: 'NEW GAME',
        title: '另起一局？',
        text: '当前棋谱将被清空，电脑棋力、棋盘路数与执子保持为当前选择。',
        okText: '重新开局',
        cancelText: '继续这局',
        onOk: startNewGame,
      });
    } else {
      startNewGame();
    }
  }

  /* ================================================================
     指针与键盘交互
     ================================================================ */
  function updateHover(idx) {
    const view = getView();
    const game = view.game;
    if (!view.interactive || game.ended) {
      hideGhost();
      return;
    }
    if (view.mode === 'tutorial') {
      const lesson = LESSONS[app.tutorial.index];
      if (!lesson.accepted.includes(idx) || lesson.kind === 'forbidden') {
        hideGhost();
        return;
      }
      dom.probeTip.classList.remove('is-visible', 'is-danger', 'is-below');
      showGhostAt(idx, lesson.setup.turn, false, game.size);
      return;
    }
    if (game.board[idx] !== EMPTY) {
      hideGhost();
      return;
    }
    const probe = engine.probeMove(game, idx);
    if (probe.ok) {
      dom.probeTip.classList.remove('is-visible', 'is-danger', 'is-below');
      showGhostAt(idx, game.turn, probe.selfAtari, game.size);
      if (probe.selfAtari) showProbeAt(idx, '自紧一气 · 落子后只剩 1 口气', true, game.size);
    } else {
      hideGhost();
      showProbeAt(idx, probe.error === 'ko' ? '打劫 · 暂不能立即回提' : '禁入点 · 落子后无气', true, game.size);
    }
  }

  /* ================================================================
     学堂卡片与规则小图
     ================================================================ */
  function miniSvg(spec) {
    const seq = ++miniSeq;
    const size = spec.size || 7;
    const pad = 20;
    const span = 100;
    const step = span / (size - 1);
    const stoneR = step * 0.43;
    const xy = (r, c) => [pad + c * step, pad + r * step];
    const black = spec.black || [];
    const white = spec.white || [];
    const marks = spec.marks || [];
    let s = `<svg viewBox="0 0 140 140" role="img" aria-hidden="true" focusable="false">`;
    s += `<defs>
      <radialGradient id="mb${seq}" cx="35%" cy="30%" r="72%">
        <stop offset="0" stop-color="#6a7274"></stop><stop offset=".34" stop-color="#282d30"></stop><stop offset="1" stop-color="#050708"></stop>
      </radialGradient>
      <radialGradient id="mw${seq}" cx="34%" cy="28%" r="76%">
        <stop offset="0" stop-color="#fffef8"></stop><stop offset=".42" stop-color="#eee5d3"></stop><stop offset="1" stop-color="#aa9b82"></stop>
      </radialGradient>
    </defs>`;
    s += `<rect x="0" y="0" width="140" height="140" fill="#d1a15d"></rect>`;
    s += `<rect x="3" y="3" width="134" height="134" rx="7" fill="none" stroke="rgba(89,50,20,.12)" stroke-width="1"></rect>`;
    s += `<g stroke="#3e2613" stroke-opacity=".82" stroke-width="1.25" fill="none">`;
    for (let i = 0; i < size; i++) {
      const q = (pad + i * step).toFixed(2);
      if (i !== 0 && i !== size - 1) {
        s += `<line x1="${pad}" y1="${q}" x2="${pad + span}" y2="${q}"></line>`;
        s += `<line x1="${q}" y1="${pad}" x2="${q}" y2="${pad + span}"></line>`;
      }
    }
    s += `<rect x="${pad}" y="${pad}" width="${span}" height="${span}" stroke-width="2.1"></rect>`;
    if (size >= 7) {
      const c = pad + span / 2;
      s += `<circle cx="${c}" cy="${c}" r="2.2" fill="#3b2411" stroke="none"></circle>`;
    }
    s += `</g>`;

    // 先画“气/落点”圆环与虚影
    for (const mark of marks) {
      const [x, y] = xy(mark.r, mark.c);
      if (mark.type === 'ring') {
        s += `<circle cx="${x}" cy="${y}" r="${(step * 0.24).toFixed(2)}" fill="rgba(255,242,203,.26)" stroke="#ffe5ac" stroke-width="1.9"></circle>`;
      } else if (mark.type === 'ghost-black' || mark.type === 'ghost-white') {
        const fill = mark.type === 'ghost-black' ? `url(#mb${seq})` : `url(#mw${seq})`;
        s += `<circle cx="${x}" cy="${y}" r="${stoneR.toFixed(2)}" fill="${fill}" opacity=".5" stroke="#ffe3a8" stroke-width="1.5" stroke-dasharray="3 2.2"></circle>`;
      }
    }
    const drawStone = (r, c, fill, stroke) => {
      const [x, y] = xy(r, c);
      return `<circle cx="${x}" cy="${y}" r="${stoneR.toFixed(2)}" fill="${fill}" stroke="${stroke}" stroke-width=".7"></circle><ellipse cx="${(x - stoneR * 0.26).toFixed(2)}" cy="${(y - stoneR * 0.34).toFixed(2)}" rx="${(stoneR * 0.3).toFixed(2)}" ry="${(stoneR * 0.16).toFixed(2)}" fill="rgba(255,255,255,.16)" transform="rotate(-24 ${(x - stoneR * 0.26).toFixed(2)} ${(y - stoneR * 0.34).toFixed(2)})"></ellipse>`;
    };
    for (const [r, c] of black) s += drawStone(r, c, `url(#mb${seq})`, '#050707');
    for (const [r, c] of white) s += drawStone(r, c, `url(#mw${seq})`, '#786850');

    // 再画禁止、劫争等覆盖标记
    for (const mark of marks) {
      const [x, y] = xy(mark.r, mark.c);
      if (mark.type === 'x') {
        const d = step * 0.25;
        s += `<path d="M${(x - d).toFixed(2)} ${(y - d).toFixed(2)} L${(x + d).toFixed(2)} ${(y + d).toFixed(2)} M${(x + d).toFixed(2)} ${(y - d).toFixed(2)} L${(x - d).toFixed(2)} ${(y + d).toFixed(2)}" stroke="#b83825" stroke-width="3" stroke-linecap="round"></path>`;
      } else if (mark.type === 'ko') {
        const r = step * 0.3;
        s += `<path d="M ${(x + r).toFixed(2)} ${y.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 1 1 ${(x - r * 0.15).toFixed(2)} ${(y - r * 0.98).toFixed(2)}" fill="none" stroke="#ffe2a6" stroke-width="2" stroke-linecap="round"></path><path d="M ${(x - r * 0.5).toFixed(2)} ${(y - r * 1.08).toFixed(2)} L ${(x - r * 0.15).toFixed(2)} ${(y - r * 0.98).toFixed(2)} L ${(x - r * 0.48).toFixed(2)} ${(y - r * 0.67).toFixed(2)}" fill="none" stroke="#ffe2a6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path>`;
      }
    }
    s += `</svg>`;
    return s;
  }

  function renderMiniArt() {
    const lessonSpecs = [
      { size: 7, black: [[2, 3], [4, 3], [3, 2], [2, 4], [4, 4]], white: [[3, 3], [3, 4]], marks: [{ r: 3, c: 5, type: 'ghost-black' }] },
      { size: 7, black: [[2, 3], [4, 3], [3, 2], [2, 4], [4, 4]], white: [[3, 3], [3, 4]], marks: [{ r: 3, c: 5, type: 'ghost-white' }] },
      { size: 7, white: [[2, 3], [4, 3], [3, 2], [3, 4]], marks: [{ r: 3, c: 3, type: 'x' }] },
      { size: 7, black: [[1, 1], [5, 1]], white: [[1, 5]], marks: [{ r: 5, c: 5, type: 'ring' }] },
    ];
    document.querySelectorAll('.mini-board').forEach((node) => {
      const index = Number(node.dataset.mini);
      if (lessonSpecs[index]) node.innerHTML = miniSvg(lessonSpecs[index]);
    });
    const ruleSpecs = [
      { size: 5, black: [[2, 2]], marks: [{ r: 1, c: 2, type: 'ring' }, { r: 3, c: 2, type: 'ring' }, { r: 2, c: 1, type: 'ring' }, { r: 2, c: 3, type: 'ring' }] },
      { size: 5, black: [[1, 2], [3, 2], [2, 1], [1, 3], [3, 3]], white: [[2, 2], [2, 3]], marks: [{ r: 2, c: 4, type: 'ghost-black' }] },
      { size: 5, white: [[1, 2], [3, 2], [2, 1], [2, 3]], marks: [{ r: 2, c: 2, type: 'x' }] },
      { size: 5, black: [[2, 2]], white: [[2, 3], [1, 2], [3, 2], [1, 3], [3, 3]], marks: [{ r: 2, c: 2, type: 'ko' }] },
    ];
    document.querySelectorAll('[data-rule-art]').forEach((node) => {
      const index = Number(node.dataset.ruleArt);
      if (ruleSpecs[index]) node.innerHTML = miniSvg(ruleSpecs[index]);
    });
  }

  /* ================================================================
     事件绑定
     ================================================================ */
  dom.rulesBtn.addEventListener('click', openRules);
  dom.academyRulesBtn.addEventListener('click', openRules);
  dom.rulesKnowBtn.addEventListener('click', () => dom.rulesModal.close('ok'));
  document.querySelectorAll('[data-close-rules]').forEach((button) => button.addEventListener('click', () => dom.rulesModal.close('ok')));

  dom.soundBtn.addEventListener('click', () => {
    prefs.sound = !prefs.sound;
    savePrefs();
    updateSoundButton();
    if (prefs.sound) {
      playSound('hint');
      showToast('音效已开启');
    } else {
      showToast('音效已关闭');
    }
  });

  dom.levelGrid.addEventListener('click', (event) => {
    const button = event.target.closest('.level-card');
    if (!button || button.disabled) return;
    handleLevelClick(Number(button.dataset.level));
  });
  dom.sizeGroup.addEventListener('click', (event) => {
    const button = event.target.closest('.seg-btn');
    if (!button || button.disabled) return;
    handleSizeClick(Number(button.dataset.size));
  });
  dom.colorGroup.addEventListener('click', (event) => {
    const button = event.target.closest('.seg-btn');
    if (!button || button.disabled) return;
    handleColorClick(Number(button.dataset.color));
  });
  dom.legalToggle.addEventListener('click', () => {
    prefs.legal = !prefs.legal;
    savePrefs();
    renderAll();
  });
  dom.territoryToggle.addEventListener('click', () => {
    prefs.territory = !prefs.territory;
    savePrefs();
    renderAll();
  });

  dom.hintBtn.addEventListener('click', handleHint);
  dom.undoBtn.addEventListener('click', handleUndo);
  dom.passBtn.addEventListener('click', handlePass);
  dom.restartBtn.addEventListener('click', handleRestart);

  dom.reviewPrevBtn.addEventListener('click', () => stepReview(-1));
  dom.reviewNextBtn.addEventListener('click', () => stepReview(1));
  dom.reviewExitBtn.addEventListener('click', exitReview);
  dom.moveList.addEventListener('click', (event) => {
    const button = event.target.closest('.move-entry');
    if (!button) return;
    enterReview(Number(button.dataset.entryIndex));
  });

  dom.tutExitBtn.addEventListener('click', exitTutorial);
  dom.tutHintBtn.addEventListener('click', handleTutorialHint);
  dom.tutRedoBtn.addEventListener('click', () => {
    if (app.mode === 'tutorial' && app.tutorial) startLesson(app.tutorial.index);
  });
  dom.tutNextBtn.addEventListener('click', () => {
    if (app.mode !== 'tutorial' || !app.tutorial || !app.tutorial.done) return;
    if (app.tutorial.index >= LESSONS.length - 1) exitTutorial();
    else startLesson(app.tutorial.index + 1);
  });
  dom.tutListItems.addEventListener('click', (event) => {
    const button = event.target.closest('.tut-link');
    if (!button) return;
    startLesson(Number(button.dataset.lesson));
  });
  lessonLaunches.forEach((button) => button.addEventListener('click', () => startLesson(Number(button.dataset.lesson))));

  dom.confirmCancelBtn.addEventListener('click', () => dom.confirmModal.close('cancel'));
  dom.confirmOkBtn.addEventListener('click', () => {
    const action = app.confirmAction;
    app.confirmAction = null;
    dom.confirmModal.close('ok');
    if (typeof action === 'function') action();
  });
  dom.resultAgainBtn.addEventListener('click', () => {
    dom.resultModal.close('again');
    startNewGame();
  });
  dom.resultReviewBtn.addEventListener('click', () => {
    dom.resultModal.close('review');
    enterReview(app.timeline.length - 1);
  });
  dom.resultCloseBtn.addEventListener('click', () => dom.resultModal.close('close'));

  // 棋盘点击、悬停预览、方向键移动焦点
  dom.hitLayer.addEventListener('click', (event) => {
    const button = event.target.closest('.hit-point');
    if (!button) return;
    handleBoardClick(Number(button.dataset.idx));
  });
  dom.hitLayer.addEventListener('pointermove', (event) => {
    if (event.pointerType && event.pointerType !== 'mouse') return;
    const button = event.target.closest('.hit-point');
    if (!button) {
      hideGhost();
      return;
    }
    if (button.dataset.idx === undefined) return;
    updateHover(Number(button.dataset.idx));
  });
  dom.hitLayer.addEventListener('pointerleave', hideGhost);
  dom.hitLayer.addEventListener('pointercancel', hideGhost);
  dom.hitLayer.addEventListener('keydown', (event) => {
    const button = event.target.closest('.hit-point');
    if (!button) return;
    let dr = 0;
    let dc = 0;
    if (event.key === 'ArrowUp') dr = -1;
    else if (event.key === 'ArrowDown') dr = 1;
    else if (event.key === 'ArrowLeft') dc = -1;
    else if (event.key === 'ArrowRight') dc = 1;
    else return;
    event.preventDefault();
    const view = getView();
    if (!view.interactive) return;
    const size = view.game.size;
    const idx = Number(button.dataset.idx);
    let row = Math.floor(idx / size) + dr;
    let col = (idx % size) + dc;
    row = clamp(row, 0, size - 1);
    col = clamp(col, 0, size - 1);
    const nextIdx = row * size + col;
    const target = app.hitButtons[nextIdx];
    if (!target) return;
    button.tabIndex = -1;
    target.tabIndex = 0;
    app.rovingIdx = nextIdx;
    target.focus();
    hideGhost();
  });

  // 快捷键：H 支招、U 悔棋；复盘时 ←/→ 翻页，Esc 退出复盘
  document.addEventListener('keydown', (event) => {
    if (document.querySelector('dialog.modal[open]')) return;
    if (app.mode === 'game' && app.reviewIndex !== null) {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepReview(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepReview(1);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        exitReview();
      }
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'h') {
      event.preventDefault();
      handleHint();
    } else if (key === 'u') {
      event.preventDefault();
      if (canUndo()) handleUndo();
    } else if (key === 'escape') {
      if (app.flash) {
        app.flash = null;
        renderAll();
      }
      hideGhost();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hideGhost();
  });
  window.addEventListener('blur', hideGhost);
  window.addEventListener('resize', () => {
    hideGhost();
    updateBoardMetrics();
  });

  if (typeof ResizeObserver !== 'undefined') {
    let rafPending = false;
    const observer = new ResizeObserver(() => {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        updateBoardMetrics();
        hideGhost();
      });
    });
    observer.observe(dom.boardSurface);
  }

  /* ================================================================
     启动
     ================================================================ */
  renderMiniArt();
  dom.komiText.textContent = formatPoints(KOMI);
  updateSoundButton();
  startNewGame();
  requestAnimationFrame(() => requestAnimationFrame(updateBoardMetrics));
})();
