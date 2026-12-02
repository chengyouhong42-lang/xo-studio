/* =========================================================
   XO Studio — Data Layer & LocalStorage CRUD Persistence
   ========================================================= */
window.XOStudio = window.XOStudio || {};

(function (ns) {
  const KEYS = {
    THEMES: 'xo_studio_themes_v1',
    ACTIVE_THEME: 'xo_studio_active_theme_v1',
    LEVELS: 'xo_studio_levels_v1',
    HISTORY: 'xo_studio_history_v1',
    PREFS: 'xo_studio_prefs_v1'
  };

  const DEFAULT_THEMES = [
    {
      id: 'theme-studio-classic',
      name: '經典設計室',
      xSymbol: '✕',
      oSymbol: '◯',
      xName: '珊瑚 X',
      oName: '鈷藍 O',
      xColor: '#E85D4A',
      oColor: '#2F6FED',
      boardStyle: 'paper',
      desc: '靈感來自瑞士平面設計，高對比珊瑚紅與鈷藍配色。',
      builtin: true
    },
    {
      id: 'theme-night-market',
      name: '台灣夜市對決',
      xSymbol: '🧋',
      oSymbol: '🍗',
      xName: '珍奶派',
      oName: '雞排派',
      xColor: '#B45309',
      oColor: '#D97706',
      boardStyle: 'warm',
      desc: '珍珠奶茶與香酥雞排的宵夜王者爭霸戰！',
      builtin: true
    },
    {
      id: 'theme-pets',
      name: '萌寵派對',
      xSymbol: '🐱',
      oSymbol: '🐶',
      xName: '貓派',
      oName: '狗派',
      xColor: '#DB2777',
      oColor: '#0D9488',
      boardStyle: 'mint',
      desc: '清新薄荷綠棋盤，解決千古難題：貓派還是狗派？',
      builtin: true
    },
    {
      id: 'theme-neon-arcade',
      name: '深夜霓虹畫室',
      xSymbol: '◆',
      oSymbol: '●',
      xName: '霓虹菱',
      oName: '電光圓',
      xColor: '#FF5E7E',
      oColor: '#38BDF8',
      boardStyle: 'ink',
      desc: '深色幾何極簡風格，適合深夜激戰與投影展示。',
      builtin: true
    }
  ];

  const DEFAULT_LEVELS = [
    {
      id: 'level-center-wall',
      name: '中央高牆',
      size: 3,
      difficulty: '入門',
      firstPlayer: 'X',
      desc: '中央格被障礙封鎖！誰能善用四個角落創造雙殺連線？',
      board: ['', '', '', '', '#', '', '', '', ''],
      builtin: true
    },
    {
      id: 'level-one-shot',
      name: '絕地逆轉殘局',
      size: 3,
      difficulty: '進階',
      firstPlayer: 'X',
      desc: '對手已經聽牌！找出唯一能防守兼製造反殺機會的關鍵一手。',
      board: ['O', '', 'X', '', 'O', '', '', '', ''],
      builtin: true
    },
    {
      id: 'level-diagonal-blocks',
      name: '雙柱迷宮',
      size: 3,
      difficulty: '進階',
      firstPlayer: 'X',
      desc: '兩處障礙切斷斜線，比拚邊格控制的精準計算。',
      board: ['', '#', '', '', '', '', '', '#', ''],
      builtin: true
    },
    {
      id: 'level-fortress-4x4',
      name: '4×4 雙堡壘陣',
      size: 4,
      difficulty: '大師',
      firstPlayer: 'X',
      desc: '4×4 大棋盤四子連線，中央對角設有兩座障礙堡壘！',
      board: [
        '', '', '', '',
        '', '#', '', '',
        '', '', '#', '',
        '', '', '', ''
      ],
      builtin: true
    }
  ];

  const DEFAULT_HISTORY = [
    {
      id: 'hist-demo-1',
      timestamp: new Date(Date.now() - 1000 * 60 * 42).toISOString(),
      mode: 'infinity',
      players: '玩家 (X) vs 進階 AI (O)',
      winner: 'X',
      moves: 9,
      themeName: '經典設計室',
      note: '利用對手第 1 顆消失的空檔完成斜線絕殺！'
    },
    {
      id: 'hist-demo-2',
      timestamp: new Date(Date.now() - 1000 * 60 * 18).toISOString(),
      mode: 'puzzle',
      players: '玩家 (X) vs 無敵 AI (O)',
      winner: 'draw',
      moves: 8,
      themeName: '台灣夜市對決',
      note: '中央高牆關卡攻防拉鋸，成功守成平手。'
    }
  ];

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function safeRead(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return clone(fallback);
      const parsed = JSON.parse(raw);
      return parsed;
    } catch (e) {
      return clone(fallback);
    }
  }

  function safeWrite(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  function uid(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  }

  // ---------- Themes CRUD ----------
  function getThemes() {
    const list = safeRead(KEYS.THEMES, DEFAULT_THEMES);
    if (!Array.isArray(list) || list.length === 0) {
      safeWrite(KEYS.THEMES, DEFAULT_THEMES);
      return clone(DEFAULT_THEMES);
    }
    return list;
  }

  function saveThemes(list) {
    safeWrite(KEYS.THEMES, list);
  }

  function createTheme(payload) {
    const themes = getThemes();
    const item = {
      id: uid('theme'),
      name: payload.name.trim(),
      xSymbol: payload.xSymbol.trim() || '✕',
      oSymbol: payload.oSymbol.trim() || '◯',
      xName: payload.xName.trim() || '先手 X',
      oName: payload.oName.trim() || '後手 O',
      xColor: payload.xColor || '#E85D4A',
      oColor: payload.oColor || '#2F6FED',
      boardStyle: payload.boardStyle || 'paper',
      desc: payload.desc.trim() || '自訂設計主題',
      builtin: false
    };
    themes.unshift(item);
    saveThemes(themes);
    return item;
  }

  function updateTheme(id, payload) {
    const themes = getThemes();
    const idx = themes.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    themes[idx] = {
      ...themes[idx],
      name: payload.name.trim(),
      xSymbol: payload.xSymbol.trim() || '✕',
      oSymbol: payload.oSymbol.trim() || '◯',
      xName: payload.xName.trim() || '先手 X',
      oName: payload.oName.trim() || '後手 O',
      xColor: payload.xColor || '#E85D4A',
      oColor: payload.oColor || '#2F6FED',
      boardStyle: payload.boardStyle || 'paper',
      desc: payload.desc.trim() || '自訂設計主題'
    };
    saveThemes(themes);
    return themes[idx];
  }

  function deleteTheme(id) {
    const themes = getThemes();
    if (themes.length <= 1) return { ok: false, reason: '至少需要保留一個主題造型。' };
    const next = themes.filter((t) => t.id !== id);
    saveThemes(next);
    if (getActiveThemeId() === id) {
      setActiveThemeId(next[0].id);
    }
    return { ok: true, themes: next };
  }

  function resetThemes() {
    saveThemes(DEFAULT_THEMES);
    setActiveThemeId(DEFAULT_THEMES[0].id);
    return clone(DEFAULT_THEMES);
  }

  function getActiveThemeId() {
    const id = safeRead(KEYS.ACTIVE_THEME, DEFAULT_THEMES[0].id);
    const themes = getThemes();
    if (themes.some((t) => t.id === id)) return id;
    return themes[0].id;
  }

  function setActiveThemeId(id) {
    safeWrite(KEYS.ACTIVE_THEME, id);
  }

  function getActiveTheme() {
    const themes = getThemes();
    const id = getActiveThemeId();
    return themes.find((t) => t.id === id) || themes[0];
  }

  // ---------- Levels CRUD ----------
  function getLevels() {
    const list = safeRead(KEYS.LEVELS, DEFAULT_LEVELS);
    if (!Array.isArray(list) || list.length === 0) {
      safeWrite(KEYS.LEVELS, DEFAULT_LEVELS);
      return clone(DEFAULT_LEVELS);
    }
    return list;
  }

  function saveLevels(list) {
    safeWrite(KEYS.LEVELS, list);
  }

  function createLevel(payload) {
    const levels = getLevels();
    const item = {
      id: uid('level'),
      name: payload.name.trim(),
      size: Number(payload.size) === 4 ? 4 : 3,
      difficulty: payload.difficulty || '進階',
      firstPlayer: payload.firstPlayer === 'O' ? 'O' : 'X',
      desc: payload.desc.trim() || '自訂挑戰殘局關卡',
      board: [...payload.board],
      builtin: false
    };
    levels.unshift(item);
    saveLevels(levels);
    return item;
  }

  function updateLevel(id, payload) {
    const levels = getLevels();
    const idx = levels.findIndex((l) => l.id === id);
    if (idx === -1) return null;
    levels[idx] = {
      ...levels[idx],
      name: payload.name.trim(),
      size: Number(payload.size) === 4 ? 4 : 3,
      difficulty: payload.difficulty || '進階',
      firstPlayer: payload.firstPlayer === 'O' ? 'O' : 'X',
      desc: payload.desc.trim() || '自訂挑戰殘局關卡',
      board: [...payload.board]
    };
    saveLevels(levels);
    return levels[idx];
  }

  function deleteLevel(id) {
    const levels = getLevels();
    if (levels.length <= 1) return { ok: false, reason: '至少需要保留一個殘局關卡。' };
    const next = levels.filter((l) => l.id !== id);
    saveLevels(next);
    return { ok: true, levels: next };
  }

  function resetLevels() {
    saveLevels(DEFAULT_LEVELS);
    return clone(DEFAULT_LEVELS);
  }

  // ---------- Match History CRUD ----------
  function getHistory() {
    const raw = localStorage.getItem(KEYS.HISTORY);
    if (raw === null) {
      safeWrite(KEYS.HISTORY, DEFAULT_HISTORY);
      return clone(DEFAULT_HISTORY);
    }
    const list = safeRead(KEYS.HISTORY, []);
    return Array.isArray(list) ? list : [];
  }

  function saveHistory(list) {
    safeWrite(KEYS.HISTORY, list);
  }

  function addHistoryRecord(payload) {
    const list = getHistory();
    const record = {
      id: uid('hist'),
      timestamp: payload.timestamp || new Date().toISOString(),
      mode: payload.mode || 'classic',
      players: payload.players.trim() || '玩家 X vs 玩家 O',
      winner: payload.winner || 'draw',
      moves: Number(payload.moves) || 1,
      themeName: payload.themeName || getActiveTheme().name,
      note: (payload.note || '').trim()
    };
    list.unshift(record);
    saveHistory(list);
    return record;
  }

  function updateHistoryRecord(id, payload) {
    const list = getHistory();
    const idx = list.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    list[idx] = {
      ...list[idx],
      mode: payload.mode || list[idx].mode,
      players: payload.players.trim() || list[idx].players,
      winner: payload.winner || list[idx].winner,
      moves: Number(payload.moves) || list[idx].moves,
      note: (payload.note || '').trim()
    };
    saveHistory(list);
    return list[idx];
  }

  function deleteHistoryRecord(id) {
    const list = getHistory().filter((r) => r.id !== id);
    saveHistory(list);
    return list;
  }

  function clearHistory() {
    saveHistory([]);
    return [];
  }

  // ---------- Preferences ----------
  function getPrefs() {
    return safeRead(KEYS.PREFS, { sound: true, darkMode: false, lang: 'zh-TW' });
  }

  function savePrefs(patch) {
    const current = getPrefs();
    const merged = { ...current, ...patch };
    safeWrite(KEYS.PREFS, merged);
    return merged;
  }

  ns.Store = {
    getThemes,
    createTheme,
    updateTheme,
    deleteTheme,
    resetThemes,
    getActiveThemeId,
    setActiveThemeId,
    getActiveTheme,
    getLevels,
    createLevel,
    updateLevel,
    deleteLevel,
    resetLevels,
    getHistory,
    addHistoryRecord,
    updateHistoryRecord,
    deleteHistoryRecord,
    clearHistory,
    getPrefs,
    savePrefs
  };
})(window.XOStudio);
