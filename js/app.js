/* =========================================================
   XO Studio — Main UI Controller & Interactive CRUD Views
   Full Multi-language (zh-TW / en / ja / id) Support
   ========================================================= */
(function () {
  const { Store, Sound, Engine, I18n } = window.XOStudio;
  const t = (key, vars) => I18n.t(key, vars);

  function getModeLabel(mode) {
    const map = {
      classic: 'modeClassic',
      infinity: 'modeInfinity',
      grid4: 'modeGrid4',
      puzzle: 'modePuzzle'
    };
    return t(map[mode] || 'modeClassic');
  }

  function getModeRule(mode) {
    const map = {
      classic: ['ruleClassicTitle', 'ruleClassicDesc'],
      infinity: ['ruleInfinityTitle', 'ruleInfinityDesc'],
      grid4: ['ruleGrid4Title', 'ruleGrid4Desc'],
      puzzle: ['rulePuzzleTitle', 'rulePuzzleDesc']
    };
    const pair = map[mode] || map.classic;
    return { title: t(pair[0]), desc: t(pair[1]) };
  }

  // ---------- Application State ----------
  const state = {
    activeTab: 'play',
    mode: 'classic',
    opponent: 'ai',
    difficulty: 'medium',
    humanSide: 'X',
    selectedLevelId: null,

    size: 3,
    board: Array(9).fill(''),
    queues: { X: [], O: [] },
    turn: 'X',
    moves: 0,
    finished: false,
    winLine: [],
    winner: null,
    hintIndex: -1,
    hintReasonKey: null,
    historyStack: [],
    aiTimer: null,

    sessionScore: { X: 0, O: 0, draw: 0 },
    streak: { player: null, count: 0 },

    editingThemeId: null,
    editingLevelId: null,
    editorBrush: '#',
    editorSize: 3,
    editorBoard: Array(9).fill(''),
    editingRecordId: null
  };

  const $ = (id) => document.getElementById(id);

  // ---------- Toast Utility ----------
  function showToast(message) {
    const container = $('toast-container');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 2600);
  }

  // ---------- Confetti Celebration ----------
  function launchConfetti(colorA, colorB) {
    const canvas = $('confetti-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = [colorA || '#E85D4A', colorB || '#2F6FED', '#F5B841', '#10B981', '#EC4899'];
    const particles = Array.from({ length: 85 }, () => ({
      x: canvas.width * (0.2 + Math.random() * 0.6),
      y: canvas.height * 0.35 + (Math.random() * 40 - 20),
      vx: (Math.random() - 0.5) * 12,
      vy: -(Math.random() * 9 + 4),
      size: Math.random() * 7 + 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25,
      life: 1
    }));

    function frame() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.32;
        p.rot += p.vrot;
        p.life -= 0.014;
        if (p.life > 0) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
          ctx.restore();
        }
      }
      if (alive) {
        requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    requestAnimationFrame(frame);
  }

  // ---------- Language Refresh ----------
  function refreshAllLanguageUI() {
    I18n.applyStaticTranslations();
    updateModeUI();
    renderQuickThemeList();
    populatePuzzleSelect();
    renderBoard();
    updateStatusBar();
    updateScoreboard();
    refreshHintBanner();

    // Update form titles/buttons depending on editing mode
    if (state.editingThemeId) {
      const th = Store.getThemes().find((x) => x.id === state.editingThemeId);
      const loc = th ? I18n.localizeTheme(th) : null;
      $('theme-form-title').textContent = t('themeFormEdit', { name: loc ? loc.name : '' });
      $('btn-save-theme').textContent = t('btnUpdateTheme');
    } else {
      $('theme-form-title').textContent = t('themeFormAdd');
      $('btn-save-theme').textContent = t('btnSaveTheme');
    }

    if (state.editingLevelId) {
      const lv = Store.getLevels().find((x) => x.id === state.editingLevelId);
      const loc = lv ? I18n.localizeLevel(lv) : null;
      $('level-form-title').textContent = t('levelFormEdit', { name: loc ? loc.name : '' });
      $('btn-save-level').textContent = t('btnUpdateLevel');
    } else {
      $('level-form-title').textContent = t('levelFormAdd');
      $('btn-save-level').textContent = t('btnSaveLevel');
    }

    renderThemeCards();
    renderLevelCards();
    renderHistoryView();
  }

  // ---------- Navigation ----------
  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === 'tab-' + tabName);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (tabName === 'themes') renderThemeCards();
    if (tabName === 'levels') renderLevelCards();
    if (tabName === 'history') renderHistoryView();
    if (tabName === 'play') {
      renderQuickThemeList();
      populatePuzzleSelect();
      renderBoard();
      updateScoreboard();
    }
  }

  // ---------- Preferences (Sound, Dark Mode, Language) ----------
  function applyPrefs() {
    const prefs = Store.getPrefs();
    Sound.setEnabled(prefs.sound);
    $('sound-icon').textContent = prefs.sound ? '🔊' : '🔇';
    document.documentElement.setAttribute('data-color-mode', prefs.darkMode ? 'dark' : 'light');
    $('darkmode-icon').textContent = prefs.darkMode ? '☀️' : '🌙';
    const lang = I18n.setLang(prefs.lang || 'zh-TW');
    const langSel = $('lang-select');
    if (langSel) langSel.value = lang;
  }

  // ---------- Game Lifecycle ----------
  function clearAITimer() {
    if (state.aiTimer) {
      clearTimeout(state.aiTimer);
      state.aiTimer = null;
    }
  }

  function startNewGame() {
    clearAITimer();
    state.hintIndex = -1;
    state.hintReasonKey = null;
    state.finished = false;
    state.winLine = [];
    state.winner = null;
    state.moves = 0;
    state.historyStack = [];
    $('hint-banner').classList.add('hidden');

    if (state.mode === 'puzzle') {
      const levels = Store.getLevels();
      const rawLevel = levels.find((l) => l.id === state.selectedLevelId) || levels[0];
      const level = I18n.localizeLevel(rawLevel);
      state.selectedLevelId = level.id;
      state.size = level.size;
      state.board = [...level.board];
      state.turn = level.firstPlayer || 'X';
      state.queues = { X: [], O: [] };
      state.board.forEach((cell, idx) => {
        if (cell === 'X') state.queues.X.push(idx);
        if (cell === 'O') state.queues.O.push(idx);
      });
      $('puzzle-desc-text').textContent = `[${I18n.localizeDifficulty(level.difficulty)}] ${level.desc}`;
    } else if (state.mode === 'grid4') {
      state.size = 4;
      state.board = Array(16).fill('');
      state.queues = { X: [], O: [] };
      state.turn = 'X';
    } else {
      state.size = 3;
      state.board = Array(9).fill('');
      state.queues = { X: [], O: [] };
      state.turn = 'X';
    }

    updateModeUI();
    renderBoard();
    updateStatusBar();
    updateScoreboard();

    if (state.opponent === 'ai' && state.turn !== state.humanSide) {
      scheduleAIMove();
    }
  }

  function updateModeUI() {
    document.querySelectorAll('#mode-selector .mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === state.mode);
    });
    $('puzzle-selector-wrap').classList.toggle('hidden', state.mode !== 'puzzle');
    $('infinity-badge').classList.toggle('hidden', state.mode !== 'infinity');

    const rule = getModeRule(state.mode);
    $('mode-rule-title').textContent = rule.title;
    $('mode-rule-desc').textContent = rule.desc;

    $('ai-options-wrap').classList.toggle('hidden', state.opponent !== 'ai');
  }

  function getActiveThemeSafe() {
    return I18n.localizeTheme(Store.getActiveTheme());
  }

  function getPlayerLabel(side) {
    const theme = getActiveThemeSafe();
    const themeSideName = side === 'X' ? theme.xName : theme.oName;
    if (state.opponent === 'ai') {
      if (side === state.humanSide) return t('playerYou', { name: themeSideName });
      const diffMap = { easy: t('aiEasyName'), medium: t('aiMediumName'), hard: t('aiHardName') };
      return diffMap[state.difficulty];
    }
    return themeSideName;
  }

  function renderBoard() {
    const theme = getActiveThemeSafe();
    const stage = $('board-stage');
    const boardEl = $('game-board');

    stage.className = 'board-stage style-' + (theme.boardStyle || 'paper');
    boardEl.className = 'game-board size-' + state.size;
    boardEl.innerHTML = '';

    let fadingIdx = -1;
    if (!state.finished && state.mode === 'infinity' && state.queues[state.turn].length >= 3) {
      fadingIdx = state.queues[state.turn][0];
    }

    const isAITurn = state.opponent === 'ai' && state.turn !== state.humanSide;

    state.board.forEach((cellVal, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cell';
      btn.dataset.index = idx;
      btn.setAttribute('role', 'gridcell');

      if (cellVal === '#') {
        btn.classList.add('obstacle');
        btn.disabled = true;
        btn.innerHTML = '<span aria-hidden="true">🧱</span>';
      } else if (cellVal === 'X' || cellVal === 'O') {
        const sym = cellVal === 'X' ? theme.xSymbol : theme.oSymbol;
        const col = cellVal === 'X' ? theme.xColor : theme.oColor;
        btn.disabled = true;
        btn.style.color = col;
        btn.innerHTML = `<span class="cell-mark">${escapeHtml(sym)}</span>`;

        if (idx === fadingIdx) {
          btn.classList.add('fading');
          const badge = document.createElement('span');
          badge.className = 'cell-badge';
          badge.textContent = t('fadingBadge');
          btn.appendChild(badge);
        }
      } else {
        btn.disabled = state.finished || isAITurn;
        if (idx === state.hintIndex) {
          btn.classList.add('hint-cell');
          btn.innerHTML = `<span class="cell-badge" style="bottom:8px;">${escapeHtml(t('hintBadge'))}</span>`;
        }
        btn.addEventListener('click', () => handleCellClick(idx));
      }

      if (state.winLine.includes(idx)) {
        btn.classList.add('win-cell');
      }

      boardEl.appendChild(btn);
    });

    $('btn-undo').disabled = state.historyStack.length === 0 || (state.opponent === 'ai' && state.aiTimer !== null);
    $('btn-hint').disabled = state.finished || isAITurn;
  }

  function updateStatusBar() {
    const theme = getActiveThemeSafe();
    const dot = $('turn-dot');
    const text = $('status-text');

    $('move-counter').textContent = t('stepCount', { n: state.moves });
    $('active-theme-pill').textContent = theme.name;

    if (state.finished) {
      if (state.winner === 'draw') {
        dot.style.background = '#78716C';
        dot.style.boxShadow = '0 0 0 4px rgba(120,113,108,0.22)';
        text.textContent = t('statusDraw');
      } else {
        const winCol = state.winner === 'X' ? theme.xColor : theme.oColor;
        const winSym = state.winner === 'X' ? theme.xSymbol : theme.oSymbol;
        dot.style.background = winCol;
        dot.style.boxShadow = `0 0 0 4px ${winCol}33`;
        text.textContent = t('statusWin', { player: getPlayerLabel(state.winner), sym: winSym });
      }
    } else {
      const col = state.turn === 'X' ? theme.xColor : theme.oColor;
      const sym = state.turn === 'X' ? theme.xSymbol : theme.oSymbol;
      dot.style.background = col;
      dot.style.boxShadow = `0 0 0 4px ${col}33`;
      const isAITurn = state.opponent === 'ai' && state.turn !== state.humanSide;
      text.textContent = isAITurn
        ? t('statusAIThinking', { player: getPlayerLabel(state.turn) })
        : t('statusTurn', { player: getPlayerLabel(state.turn), sym });
    }
  }

  function refreshHintBanner() {
    if (state.hintIndex === -1 || !state.hintReasonKey) return;
    const row = Math.floor(state.hintIndex / state.size) + 1;
    const col = (state.hintIndex % state.size) + 1;
    $('hint-text').textContent = t('hintPrefix', { row, col, reason: t(state.hintReasonKey) });
  }

  function updateScoreboard() {
    const theme = getActiveThemeSafe();
    $('score-sym-x').textContent = theme.xSymbol;
    $('score-sym-x').style.color = theme.xColor;
    $('score-name-x').textContent = getPlayerLabel('X');
    $('score-val-x').textContent = state.sessionScore.X;

    $('score-sym-o').textContent = theme.oSymbol;
    $('score-sym-o').style.color = theme.oColor;
    $('score-name-o').textContent = getPlayerLabel('O');
    $('score-val-o').textContent = state.sessionScore.O;

    $('score-val-draw').textContent = state.sessionScore.draw;

    const cardX = $('score-card-x');
    const cardO = $('score-card-o');
    cardX.classList.toggle('active-turn', !state.finished && state.turn === 'X');
    cardO.classList.toggle('active-turn', !state.finished && state.turn === 'O');
    cardX.style.borderColor = !state.finished && state.turn === 'X' ? theme.xColor : '';
    cardO.style.borderColor = !state.finished && state.turn === 'O' ? theme.oColor : '';

    if (state.streak.count > 0 && state.streak.player) {
      $('streak-value').textContent = t('streakVal', {
        player: getPlayerLabel(state.streak.player),
        n: state.streak.count
      });
    } else {
      $('streak-value').textContent = t('streakNone');
    }

    renderMiniHistory();
  }

  function pushSnapshot() {
    state.historyStack.push({
      board: [...state.board],
      queues: { X: [...state.queues.X], O: [...state.queues.O] },
      turn: state.turn,
      moves: state.moves
    });
  }

  function handleCellClick(idx) {
    if (state.finished || state.board[idx] !== '') return;
    if (state.opponent === 'ai' && state.turn !== state.humanSide) return;

    executeMove(idx);

    if (!state.finished && state.opponent === 'ai' && state.turn !== state.humanSide) {
      scheduleAIMove();
    }
  }

  function scheduleAIMove() {
    clearAITimer();
    state.aiTimer = setTimeout(() => {
      state.aiTimer = null;
      if (state.finished) return;
      const aiIdx = Engine.chooseAIMove(
        state.board,
        state.queues,
        state.size,
        state.mode,
        state.turn,
        state.difficulty
      );
      if (aiIdx !== -1) {
        executeMove(aiIdx);
      }
    }, 420);
    updateStatusBar();
    renderBoard();
  }

  function executeMove(idx) {
    pushSnapshot();
    state.hintIndex = -1;
    state.hintReasonKey = null;
    $('hint-banner').classList.add('hidden');

    const mover = state.turn;
    const sim = Engine.simulateMove(state.board, state.queues, idx, mover, state.mode);
    state.board = sim.board;
    state.queues = sim.queues;
    state.moves += 1;

    if (mover === 'X') Sound.placeX();
    else Sound.placeO();

    const winInfo = Engine.checkWinner(state.board, state.size);
    if (winInfo) {
      state.finished = true;
      state.winner = winInfo.winner;
      state.winLine = winInfo.line;
      state.sessionScore[winInfo.winner] += 1;
      if (state.streak.player === winInfo.winner) {
        state.streak.count += 1;
      } else {
        state.streak = { player: winInfo.winner, count: 1 };
      }

      Sound.win();
      const theme = getActiveThemeSafe();
      launchConfetti(theme.xColor, theme.oColor);
      recordFinishedMatch(winInfo.winner);
    } else if (state.mode !== 'infinity' && Engine.getEmptyIndices(state.board).length === 0) {
      state.finished = true;
      state.winner = 'draw';
      state.sessionScore.draw += 1;
      state.streak = { player: null, count: 0 };
      Sound.draw();
      recordFinishedMatch('draw');
    } else {
      state.turn = Engine.opponentOf(mover);
    }

    renderBoard();
    updateStatusBar();
    updateScoreboard();
  }

  function recordFinishedMatch(winner) {
    const theme = getActiveThemeSafe();
    const players = `${getPlayerLabel('X')} vs ${getPlayerLabel('O')}`;
    let note = '';
    if (state.mode === 'puzzle') {
      const rawLvl = Store.getLevels().find((l) => l.id === state.selectedLevelId);
      if (rawLvl) note = t('noteLevelPrefix', { name: I18n.localizeLevel(rawLvl).name });
    } else if (state.mode === 'infinity') {
      note = t('noteInfinity');
    }
    Store.addHistoryRecord({
      mode: state.mode,
      players,
      winner,
      moves: state.moves,
      themeName: theme.name,
      note
    });
  }

  function handleUndo() {
    if (state.historyStack.length === 0) return;
    clearAITimer();
    Sound.click();

    let stepsToPop = 1;
    if (state.opponent === 'ai' && !state.finished && state.historyStack.length >= 2) {
      stepsToPop = 2;
    } else if (state.opponent === 'ai' && state.finished && state.turn === state.humanSide && state.historyStack.length >= 2) {
      stepsToPop = 2;
    }

    let snap = null;
    for (let i = 0; i < stepsToPop && state.historyStack.length > 0; i++) {
      snap = state.historyStack.pop();
    }
    if (!snap) return;

    state.board = snap.board;
    state.queues = snap.queues;
    state.turn = snap.turn;
    state.moves = snap.moves;
    state.finished = false;
    state.winner = null;
    state.winLine = [];
    state.hintIndex = -1;
    state.hintReasonKey = null;
    $('hint-banner').classList.add('hidden');

    renderBoard();
    updateStatusBar();
    updateScoreboard();
  }

  function handleHint() {
    if (state.finished) return;
    if (state.opponent === 'ai' && state.turn !== state.humanSide) return;

    const advice = Engine.computeBestMoveWithReason(
      state.board,
      state.queues,
      state.size,
      state.mode,
      state.turn
    );
    if (!advice) return;

    Sound.hint();
    state.hintIndex = advice.index;
    state.hintReasonKey = advice.reasonKey;
    refreshHintBanner();
    $('hint-banner').classList.remove('hidden');
    renderBoard();
  }

  // ---------- Quick Theme List & Puzzle Dropdown ----------
  function renderQuickThemeList() {
    const list = $('theme-quick-list');
    const themes = Store.getThemes().map((x) => I18n.localizeTheme(x));
    const activeId = Store.getActiveThemeId();
    list.innerHTML = '';

    themes.forEach((th) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-quick-item' + (th.id === activeId ? ' active' : '');
      btn.innerHTML = `
        <span class="theme-quick-left">
          <span class="theme-quick-name">${escapeHtml(th.name)}</span>
        </span>
        <span class="theme-swatches">
          <span class="swatch-chip" style="color:${th.xColor}">${escapeHtml(th.xSymbol)}</span>
          <span class="swatch-chip" style="color:${th.oColor}">${escapeHtml(th.oSymbol)}</span>
        </span>
      `;
      btn.addEventListener('click', () => {
        Store.setActiveThemeId(th.id);
        Sound.click();
        renderQuickThemeList();
        renderBoard();
        updateStatusBar();
        updateScoreboard();
        showToast(t('toastThemeApplied', { name: th.name }));
      });
      list.appendChild(btn);
    });
  }

  function populatePuzzleSelect() {
    const select = $('puzzle-select');
    const levels = Store.getLevels().map((x) => I18n.localizeLevel(x));
    if (!state.selectedLevelId || !levels.some((l) => l.id === state.selectedLevelId)) {
      state.selectedLevelId = levels[0].id;
    }
    select.innerHTML = '';
    levels.forEach((l) => {
      const opt = document.createElement('option');
      opt.value = l.id;
      opt.textContent = `[${I18n.localizeDifficulty(l.difficulty)}] ${l.name} (${l.size}×${l.size})`;
      opt.selected = l.id === state.selectedLevelId;
      select.appendChild(opt);
    });
    const current = levels.find((l) => l.id === state.selectedLevelId) || levels[0];
    $('puzzle-desc-text').textContent = `[${I18n.localizeDifficulty(current.difficulty)}] ${current.desc}`;
  }

  function renderMiniHistory() {
    const ul = $('mini-history-list');
    const list = Store.getHistory().slice(0, 3);
    ul.innerHTML = '';
    if (list.length === 0) {
      ul.innerHTML = `<li class="mini-history-item"><span style="color:var(--muted)">${escapeHtml(t('noHistoryMini'))}</span></li>`;
      return;
    }
    list.forEach((r) => {
      const li = document.createElement('li');
      li.className = 'mini-history-item';
      const badgeClass = r.winner === 'X' ? 'tag-win-x' : r.winner === 'O' ? 'tag-win-o' : '';
      const resultText = r.winner === 'draw' ? t('resDrawShort') : (r.winner === 'X' ? t('resXWinShort') : t('resOWinShort'));
      li.innerHTML = `
        <div class="mini-history-meta">
          <strong>${escapeHtml(r.players)}</strong>
          <span>${escapeHtml(getModeLabel(r.mode))} · ${escapeHtml(t('movesUnit', { n: r.moves }))}</span>
        </div>
        <span class="tag ${badgeClass}">${escapeHtml(resultText)}</span>
      `;
      ul.appendChild(li);
    });
  }

  // ==================== THEME CRUD ====================
  function renderThemeLivePreview() {
    const preview = $('theme-live-preview');
    const xSym = $('theme-x-symbol').value.trim() || '✕';
    const oSym = $('theme-o-symbol').value.trim() || '◯';
    const xCol = $('theme-x-color').value;
    const oCol = $('theme-o-color').value;
    const style = $('theme-board-style').value;

    const bgMap = { paper: '#F6F1E8', warm: '#FDF1D6', mint: '#E2F4EC', ink: '#171923' };
    const cellBg = style === 'ink' ? '#232738' : '#FFFFFF';
    preview.style.background = bgMap[style] || '#F6F1E8';

    const sample = ['X', '', 'O', '', 'X', 'O', '', '', 'X'];
    preview.innerHTML = '';
    sample.forEach((v) => {
      const c = document.createElement('div');
      c.className = 'mini-cell';
      c.style.background = cellBg;
      if (v === 'X') {
        c.textContent = xSym;
        c.style.color = xCol;
      } else if (v === 'O') {
        c.textContent = oSym;
        c.style.color = oCol;
      }
      preview.appendChild(c);
    });
  }

  function resetThemeForm() {
    state.editingThemeId = null;
    $('theme-id').value = '';
    $('theme-form-title').textContent = t('themeFormAdd');
    $('btn-save-theme').textContent = t('btnSaveTheme');
    $('btn-cancel-theme-edit').classList.add('hidden');
    $('theme-name').value = '';
    $('theme-x-symbol').value = '✕';
    $('theme-o-symbol').value = '◯';
    $('theme-x-name').value = 'X';
    $('theme-o-name').value = 'O';
    $('theme-x-color').value = '#E85D4A';
    $('theme-o-color').value = '#2F6FED';
    $('theme-board-style').value = 'paper';
    $('theme-desc').value = '';
    renderThemeLivePreview();
  }

  function loadThemeIntoForm(theme) {
    const loc = I18n.localizeTheme(theme);
    state.editingThemeId = theme.id;
    $('theme-id').value = theme.id;
    $('theme-form-title').textContent = t('themeFormEdit', { name: loc.name });
    $('btn-save-theme').textContent = t('btnUpdateTheme');
    $('btn-cancel-theme-edit').classList.remove('hidden');
    $('theme-name').value = loc.name;
    $('theme-x-symbol').value = theme.xSymbol;
    $('theme-o-symbol').value = theme.oSymbol;
    $('theme-x-name').value = loc.xName;
    $('theme-o-name').value = loc.oName;
    $('theme-x-color').value = theme.xColor;
    $('theme-o-color').value = theme.oColor;
    $('theme-board-style').value = theme.boardStyle || 'paper';
    $('theme-desc').value = loc.desc || '';
    renderThemeLivePreview();
    $('theme-name').focus();
  }

  function renderThemeCards() {
    const grid = $('theme-cards-grid');
    const query = ($('theme-search').value || '').trim().toLowerCase();
    const allThemes = Store.getThemes().map((x) => I18n.localizeTheme(x));
    const activeId = Store.getActiveThemeId();
    const filtered = allThemes.filter((th) =>
      th.name.toLowerCase().includes(query) ||
      (th.desc || '').toLowerCase().includes(query) ||
      th.xName.toLowerCase().includes(query) ||
      th.oName.toLowerCase().includes(query)
    );

    $('theme-count').textContent = filtered.length;
    grid.innerHTML = '';

    if (filtered.length === 0) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">${escapeHtml(t('noThemesFound'))}</div>`;
      return;
    }

    const bgMap = { paper: '#F6F1E8', warm: '#FDF1D6', mint: '#E2F4EC', ink: '#171923' };

    filtered.forEach((th) => {
      const isActive = th.id === activeId;
      const card = document.createElement('article');
      card.className = 'item-card' + (isActive ? ' is-active' : '');

      const sample = ['X', 'O', '', '', 'X', '', 'O', '', 'X'];
      const cellBg = th.boardStyle === 'ink' ? '#232738' : '#FFFFFF';
      const cellsHtml = sample.map((v) => {
        if (v === 'X') return `<div class="card-preview-cell" style="background:${cellBg};color:${th.xColor}">${escapeHtml(th.xSymbol)}</div>`;
        if (v === 'O') return `<div class="card-preview-cell" style="background:${cellBg};color:${th.oColor}">${escapeHtml(th.oSymbol)}</div>`;
        return `<div class="card-preview-cell" style="background:${cellBg}"></div>`;
      }).join('');

      card.innerHTML = `
        <div class="item-card-top">
          <h3 class="item-card-title">${escapeHtml(th.name)}</h3>
          <div class="item-badges">
            ${isActive ? `<span class="tag tag-active">${escapeHtml(t('tagUsing'))}</span>` : ''}
            ${th.builtin ? `<span class="tag">${escapeHtml(t('tagDemo'))}</span>` : `<span class="tag">${escapeHtml(t('tagCustom'))}</span>`}
          </div>
        </div>
        <div class="card-preview-strip" style="background:${bgMap[th.boardStyle] || '#F6F1E8'}">
          ${cellsHtml}
        </div>
        <p class="item-card-desc">${escapeHtml(th.desc || '')}</p>
        <div class="item-card-actions">
          <button type="button" class="btn btn-primary btn-apply-theme">${escapeHtml(isActive ? t('btnGoPlay') : t('btnApply'))}</button>
          <button type="button" class="btn btn-secondary btn-edit-theme">${escapeHtml(t('btnEdit'))}</button>
          <button type="button" class="btn btn-danger-ghost btn-del-theme">${escapeHtml(t('btnDelete'))}</button>
        </div>
      `;

      card.querySelector('.btn-apply-theme').addEventListener('click', () => {
        Store.setActiveThemeId(th.id);
        Sound.click();
        showToast(t('toastThemeAppliedLive', { name: th.name }));
        switchTab('play');
      });

      card.querySelector('.btn-edit-theme').addEventListener('click', () => {
        loadThemeIntoForm(th);
      });

      card.querySelector('.btn-del-theme').addEventListener('click', () => {
        const res = Store.deleteTheme(th.id);
        if (!res.ok) {
          showToast(t('toastMinOneTheme'));
          return;
        }
        if (state.editingThemeId === th.id) resetThemeForm();
        renderThemeCards();
        renderQuickThemeList();
        showToast(t('toastThemeDeleted', { name: th.name }));
      });

      grid.appendChild(card);
    });
  }

  // ==================== LEVEL EDITOR CRUD ====================
  function renderEditorBoard() {
    const boardEl = $('level-editor-board');
    boardEl.className = 'editor-board size-' + state.editorSize;
    boardEl.innerHTML = '';

    state.editorBoard.forEach((val, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'editor-cell';
      if (val === '#') {
        btn.textContent = '🧱';
        btn.style.background = 'var(--bg-subtle)';
      } else if (val === 'X') {
        btn.textContent = '✕';
        btn.style.color = '#E85D4A';
      } else if (val === 'O') {
        btn.textContent = '◯';
        btn.style.color = '#2F6FED';
      }
      btn.addEventListener('click', () => {
        state.editorBoard[idx] = state.editorBoard[idx] === state.editorBrush ? '' : state.editorBrush;
        $('level-form-error').classList.add('hidden');
        renderEditorBoard();
      });
      boardEl.appendChild(btn);
    });
  }

  function resetLevelForm() {
    state.editingLevelId = null;
    $('level-id').value = '';
    $('level-form-title').textContent = t('levelFormAdd');
    $('btn-save-level').textContent = t('btnSaveLevel');
    $('btn-cancel-level-edit').classList.add('hidden');
    $('level-name').value = '';
    $('level-size').value = '3';
    $('level-difficulty').value = '進階';
    $('level-first').value = 'X';
    $('level-desc').value = '';
    state.editorSize = 3;
    state.editorBoard = Array(9).fill('');
    $('level-form-error').classList.add('hidden');
    renderEditorBoard();
  }

  function loadLevelIntoForm(level) {
    const loc = I18n.localizeLevel(level);
    state.editingLevelId = level.id;
    $('level-id').value = level.id;
    $('level-form-title').textContent = t('levelFormEdit', { name: loc.name });
    $('btn-save-level').textContent = t('btnUpdateLevel');
    $('btn-cancel-level-edit').classList.remove('hidden');
    $('level-name').value = loc.name;
    $('level-size').value = String(level.size);
    $('level-difficulty').value = level.difficulty;
    $('level-first').value = level.firstPlayer || 'X';
    $('level-desc').value = loc.desc || '';
    state.editorSize = level.size;
    state.editorBoard = [...level.board];
    $('level-form-error').classList.add('hidden');
    renderEditorBoard();
    $('level-name').focus();
  }

  function renderLevelCards() {
    const grid = $('level-cards-grid');
    const diffFilter = $('level-filter-diff').value;
    const allLevels = Store.getLevels().map((x) => I18n.localizeLevel(x));
    const filtered = diffFilter === 'all' ? allLevels : allLevels.filter((l) => l.difficulty === diffFilter);

    $('level-count').textContent = filtered.length;
    grid.innerHTML = '';

    if (filtered.length === 0) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">${escapeHtml(t('noLevelsFound'))}</div>`;
      return;
    }

    filtered.forEach((lvl) => {
      const card = document.createElement('article');
      card.className = 'item-card';

      const cellsHtml = lvl.board.map((v) => {
        if (v === '#') return '<div class="card-preview-cell" style="background:var(--bg-subtle)">🧱</div>';
        if (v === 'X') return '<div class="card-preview-cell" style="color:#E85D4A">✕</div>';
        if (v === 'O') return '<div class="card-preview-cell" style="color:#2F6FED">◯</div>';
        return '<div class="card-preview-cell"></div>';
      }).join('');

      card.innerHTML = `
        <div class="item-card-top">
          <h3 class="item-card-title">${escapeHtml(lvl.name)}</h3>
          <div class="item-badges">
            <span class="tag">${escapeHtml(I18n.localizeDifficulty(lvl.difficulty))}</span>
            <span class="tag">${lvl.size}×${lvl.size}</span>
          </div>
        </div>
        <div class="card-preview-strip ${lvl.size === 4 ? 'grid-4' : ''}" style="background:var(--bg-subtle)">
          ${cellsHtml}
        </div>
        <p class="item-card-desc">${escapeHtml(lvl.desc || '')}</p>
        <div class="item-card-actions">
          <button type="button" class="btn btn-primary btn-play-level">${escapeHtml(t('btnPlayLevel'))}</button>
          <button type="button" class="btn btn-secondary btn-edit-level">${escapeHtml(t('btnEdit'))}</button>
          <button type="button" class="btn btn-danger-ghost btn-del-level">${escapeHtml(t('btnDelete'))}</button>
        </div>
      `;

      card.querySelector('.btn-play-level').addEventListener('click', () => {
        state.mode = 'puzzle';
        state.selectedLevelId = lvl.id;
        Sound.click();
        switchTab('play');
        populatePuzzleSelect();
        startNewGame();
        showToast(t('toastLevelLoaded', { name: lvl.name }));
      });

      card.querySelector('.btn-edit-level').addEventListener('click', () => {
        loadLevelIntoForm(lvl);
      });

      card.querySelector('.btn-del-level').addEventListener('click', () => {
        const res = Store.deleteLevel(lvl.id);
        if (!res.ok) {
          showToast(t('toastMinOneLevel'));
          return;
        }
        if (state.editingLevelId === lvl.id) resetLevelForm();
        renderLevelCards();
        populatePuzzleSelect();
        showToast(t('toastLevelDeleted', { name: lvl.name }));
      });

      grid.appendChild(card);
    });
  }

  // ==================== HISTORY CRUD ====================
  function formatTime(iso) {
    try {
      const d = new Date(iso);
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const hh = String(d.getHours()).padStart(2, '0');
      const min = String(d.getMinutes()).padStart(2, '0');
      return `${mm}/${dd} ${hh}:${min}`;
    } catch {
      return '';
    }
  }

  function renderHistoryView() {
    const all = Store.getHistory();
    const total = all.length;
    const xWins = all.filter((r) => r.winner === 'X').length;
    const oWins = all.filter((r) => r.winner === 'O').length;
    const avgMoves = total > 0 ? (all.reduce((s, r) => s + (Number(r.moves) || 0), 0) / total).toFixed(1) : '0';

    $('kpi-total').textContent = total;
    $('kpi-x-rate').textContent = total > 0 ? Math.round((xWins / total) * 100) + '%' : '0%';
    $('kpi-o-rate').textContent = total > 0 ? Math.round((oWins / total) * 100) + '%' : '0%';
    $('kpi-avg-moves').textContent = t('movesUnit', { n: avgMoves });

    const fMode = $('history-filter-mode').value;
    const fResult = $('history-filter-result').value;
    const filtered = all.filter((r) => {
      if (fMode !== 'all' && r.mode !== fMode) return false;
      if (fResult !== 'all' && r.winner !== fResult) return false;
      return true;
    });

    $('history-count').textContent = filtered.length;
    const tbody = $('history-tbody');
    tbody.innerHTML = '';

    if (filtered.length === 0) {
      $('history-empty').classList.remove('hidden');
      return;
    }
    $('history-empty').classList.add('hidden');

    filtered.forEach((r) => {
      const tr = document.createElement('tr');
      const tagClass = r.winner === 'X' ? 'tag-win-x' : r.winner === 'O' ? 'tag-win-o' : '';
      const resultText = r.winner === 'draw' ? t('optDraw') : (r.winner === 'X' ? t('optXWin') : t('optOWin'));
      tr.innerHTML = `
        <td style="white-space:nowrap;color:var(--muted)">${formatTime(r.timestamp)}</td>
        <td><span class="tag">${escapeHtml(getModeLabel(r.mode))}</span></td>
        <td><strong>${escapeHtml(r.players)}</strong></td>
        <td><span class="tag ${tagClass}">${escapeHtml(resultText)}</span></td>
        <td style="font-variant-numeric:tabular-nums;white-space:nowrap;">${escapeHtml(t('movesUnit', { n: r.moves }))}</td>
        <td style="color:var(--ink-soft)">${escapeHtml(r.note || '—')}</td>
        <td>
          <div class="table-actions">
            <button type="button" class="btn btn-secondary btn-sm btn-edit-rec">${escapeHtml(t('btnEdit'))}</button>
            <button type="button" class="btn btn-danger-ghost btn-sm btn-del-rec">${escapeHtml(t('btnDelete'))}</button>
          </div>
        </td>
      `;

      tr.querySelector('.btn-edit-rec').addEventListener('click', () => openRecordModal(r));
      tr.querySelector('.btn-del-rec').addEventListener('click', () => {
        Store.deleteHistoryRecord(r.id);
        renderHistoryView();
        renderMiniHistory();
        showToast(t('toastRecordDeleted'));
      });

      tbody.appendChild(tr);
    });
  }

  function openRecordModal(record) {
    if (record) {
      state.editingRecordId = record.id;
      $('record-modal-title').textContent = t('modalEditRecord');
      $('record-id').value = record.id;
      $('record-mode').value = record.mode;
      $('record-winner').value = record.winner;
      $('record-players').value = record.players;
      $('record-moves').value = record.moves;
      $('record-note').value = record.note || '';
    } else {
      state.editingRecordId = null;
      $('record-modal-title').textContent = t('modalAddRecord');
      $('record-id').value = '';
      $('record-mode').value = 'classic';
      $('record-winner').value = 'X';
      $('record-players').value = 'Player A vs Player B';
      $('record-moves').value = '7';
      $('record-note').value = '';
    }
    $('record-modal').classList.remove('hidden');
  }

  function closeRecordModal() {
    $('record-modal').classList.add('hidden');
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ==================== Event Bindings ====================
  function bindEvents() {
    // Language Switcher
    $('lang-select').addEventListener('change', (e) => {
      const nextLang = e.target.value;
      Store.savePrefs({ lang: nextLang });
      I18n.setLang(nextLang);
      Sound.click();
      refreshAllLanguageUI();
    });

    // Navigation tabs
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        Sound.click();
        switchTab(btn.dataset.tab);
      });
    });

    $('brand-home').addEventListener('click', (e) => {
      e.preventDefault();
      switchTab('play');
    });

    $('btn-goto-themes').addEventListener('click', () => switchTab('themes'));
    $('btn-goto-levels').addEventListener('click', () => switchTab('levels'));
    $('btn-goto-history').addEventListener('click', () => switchTab('history'));

    // Header actions
    $('btn-sound').addEventListener('click', () => {
      const next = !Sound.isEnabled();
      Store.savePrefs({ sound: next });
      applyPrefs();
      if (next) Sound.click();
      showToast(next ? t('toastSoundOn') : t('toastSoundOff'));
    });

    $('btn-darkmode').addEventListener('click', () => {
      const prefs = Store.getPrefs();
      Store.savePrefs({ darkMode: !prefs.darkMode });
      applyPrefs();
      Sound.click();
    });

    $('btn-help').addEventListener('click', () => $('help-modal').classList.remove('hidden'));
    $('btn-close-help').addEventListener('click', () => $('help-modal').classList.add('hidden'));
    $('btn-help-ok').addEventListener('click', () => $('help-modal').classList.add('hidden'));
    $('help-modal').addEventListener('click', (e) => {
      if (e.target === $('help-modal')) $('help-modal').classList.add('hidden');
    });

    // Mode selection
    document.querySelectorAll('#mode-selector .mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        Sound.click();
        state.mode = btn.dataset.mode;
        if (state.mode === 'puzzle') populatePuzzleSelect();
        startNewGame();
      });
    });

    $('puzzle-select').addEventListener('change', (e) => {
      state.selectedLevelId = e.target.value;
      startNewGame();
    });

    // Opponent / Difficulty / Side
    document.querySelectorAll('#opponent-selector .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        Sound.click();
        state.opponent = btn.dataset.opponent;
        document.querySelectorAll('#opponent-selector .seg-btn').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
        startNewGame();
      });
    });

    document.querySelectorAll('#difficulty-selector .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        Sound.click();
        state.difficulty = btn.dataset.difficulty;
        document.querySelectorAll('#difficulty-selector .seg-btn').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
        startNewGame();
      });
    });

    document.querySelectorAll('#side-selector .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        Sound.click();
        state.humanSide = btn.dataset.side;
        document.querySelectorAll('#side-selector .seg-btn').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
        startNewGame();
      });
    });

    // Board controls
    $('btn-restart').addEventListener('click', () => {
      Sound.click();
      startNewGame();
    });
    $('btn-undo').addEventListener('click', handleUndo);
    $('btn-hint').addEventListener('click', handleHint);
    $('btn-reset-session').addEventListener('click', () => {
      state.sessionScore = { X: 0, O: 0, draw: 0 };
      state.streak = { player: null, count: 0 };
      updateScoreboard();
      showToast(t('toastScoreReset'));
    });

    // Theme CRUD form bindings
    ['theme-x-symbol', 'theme-o-symbol', 'theme-x-color', 'theme-o-color', 'theme-board-style'].forEach((id) => {
      $(id).addEventListener('input', renderThemeLivePreview);
      $(id).addEventListener('change', renderThemeLivePreview);
    });

    document.querySelectorAll('.emoji-picks').forEach((group) => {
      const targetId = group.dataset.target;
      group.querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => {
          $(targetId).value = btn.textContent;
          renderThemeLivePreview();
        });
      });
    });

    $('btn-new-theme').addEventListener('click', () => {
      resetThemeForm();
      $('theme-name').focus();
    });
    $('btn-cancel-theme-edit').addEventListener('click', resetThemeForm);
    $('btn-reset-themes').addEventListener('click', () => {
      Store.resetThemes();
      resetThemeForm();
      renderThemeCards();
      renderQuickThemeList();
      renderBoard();
      showToast(t('toastThemesReset'));
    });

    $('theme-search').addEventListener('input', renderThemeCards);

    $('theme-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const payload = {
        name: $('theme-name').value,
        xSymbol: $('theme-x-symbol').value,
        oSymbol: $('theme-o-symbol').value,
        xName: $('theme-x-name').value,
        oName: $('theme-o-name').value,
        xColor: $('theme-x-color').value,
        oColor: $('theme-o-color').value,
        boardStyle: $('theme-board-style').value,
        desc: $('theme-desc').value
      };

      if (!payload.name.trim()) return;

      if (state.editingThemeId) {
        const updated = Store.updateTheme(state.editingThemeId, payload);
        showToast(t('toastThemeUpdated', { name: updated.name }));
      } else {
        const created = Store.createTheme(payload);
        Store.setActiveThemeId(created.id);
        showToast(t('toastThemeCreated', { name: created.name }));
      }

      Sound.click();
      resetThemeForm();
      renderThemeCards();
      renderQuickThemeList();
      renderBoard();
      updateStatusBar();
      updateScoreboard();
    });

    // Level CRUD form bindings
    $('level-size').addEventListener('change', (e) => {
      state.editorSize = Number(e.target.value) === 4 ? 4 : 3;
      state.editorBoard = Array(state.editorSize * state.editorSize).fill('');
      $('level-form-error').classList.add('hidden');
      renderEditorBoard();
    });

    document.querySelectorAll('#brush-bar .brush-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.editorBrush = btn.dataset.brush;
        document.querySelectorAll('#brush-bar .brush-btn').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
      });
    });

    $('btn-clear-editor-board').addEventListener('click', () => {
      state.editorBoard = Array(state.editorSize * state.editorSize).fill('');
      $('level-form-error').classList.add('hidden');
      renderEditorBoard();
    });

    $('btn-new-level').addEventListener('click', () => {
      resetLevelForm();
      $('level-name').focus();
    });
    $('btn-cancel-level-edit').addEventListener('click', resetLevelForm);
    $('btn-reset-levels').addEventListener('click', () => {
      Store.resetLevels();
      resetLevelForm();
      renderLevelCards();
      populatePuzzleSelect();
      showToast(t('toastLevelsReset'));
    });
    $('level-filter-diff').addEventListener('change', renderLevelCards);

    $('level-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const errEl = $('level-form-error');
      const empties = Engine.getEmptyIndices(state.editorBoard);
      if (empties.length < 2) {
        errEl.textContent = t('errMinEmpty');
        errEl.classList.remove('hidden');
        return;
      }
      if (Engine.checkWinner(state.editorBoard, state.editorSize)) {
        errEl.textContent = t('errAlreadyWon');
        errEl.classList.remove('hidden');
        return;
      }
      errEl.classList.add('hidden');

      const payload = {
        name: $('level-name').value,
        size: state.editorSize,
        difficulty: $('level-difficulty').value,
        firstPlayer: $('level-first').value,
        desc: $('level-desc').value,
        board: state.editorBoard
      };

      if (state.editingLevelId) {
        const updated = Store.updateLevel(state.editingLevelId, payload);
        showToast(t('toastLevelUpdated', { name: updated.name }));
      } else {
        const created = Store.createLevel(payload);
        state.selectedLevelId = created.id;
        showToast(t('toastLevelCreated', { name: created.name }));
      }

      Sound.click();
      resetLevelForm();
      renderLevelCards();
      populatePuzzleSelect();
    });

    // History CRUD bindings
    $('history-filter-mode').addEventListener('change', renderHistoryView);
    $('history-filter-result').addEventListener('change', renderHistoryView);
    $('btn-add-manual-record').addEventListener('click', () => openRecordModal(null));
    $('btn-close-record-modal').addEventListener('click', closeRecordModal);
    $('btn-cancel-record-modal').addEventListener('click', closeRecordModal);
    $('record-modal').addEventListener('click', (e) => {
      if (e.target === $('record-modal')) closeRecordModal();
    });

    $('btn-clear-history').addEventListener('click', () => {
      if (Store.getHistory().length === 0) {
        showToast(t('toastHistoryEmpty'));
        return;
      }
      Store.clearHistory();
      renderHistoryView();
      renderMiniHistory();
      showToast(t('toastHistoryCleared'));
    });

    $('record-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const payload = {
        mode: $('record-mode').value,
        winner: $('record-winner').value,
        players: $('record-players').value,
        moves: $('record-moves').value,
        note: $('record-note').value
      };

      if (state.editingRecordId) {
        Store.updateHistoryRecord(state.editingRecordId, payload);
        showToast(t('toastRecordUpdated'));
      } else {
        Store.addHistoryRecord(payload);
        showToast(t('toastRecordCreated'));
      }
      closeRecordModal();
      renderHistoryView();
      renderMiniHistory();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        $('help-modal').classList.add('hidden');
        closeRecordModal();
      }
    });
  }

  // ==================== Initialize ====================
  function init() {
    applyPrefs();
    bindEvents();
    I18n.applyStaticTranslations();
    resetThemeForm();
    resetLevelForm();
    renderQuickThemeList();
    populatePuzzleSelect();
    renderThemeLivePreview();
    renderEditorBoard();
    startNewGame();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
