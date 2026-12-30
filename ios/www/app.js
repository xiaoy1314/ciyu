/* ==================== 词宇 ==================== */
/* 基础存储键：用户数据会加上 ::userId 后缀，实现多用户独立保存 */
var BASE_KEYS = {
  theme: 'spell_theme',
  custom: 'spell_custom_books',
  progress: 'spell_progress',
  daily: 'spell_daily',
  fullPacks: 'spell_full_packs',
  selLib: 'spell_sel_lib',
  dictBackfill: 'spell_dict_backfill_v1',
  voice: 'spell_voice_mode',
  studyPrefs: 'spell_study_prefs_v1',
  memProfile: 'spell_memory_profile_v1',
  memLog: 'spell_memory_log_v1',
  skillMemProfiles: 'spell_skill_memory_profiles_v2',
  skillMemLogs: 'spell_skill_memory_logs_v2',
  transferModel: 'spell_skill_transfer_model_v1',
  wallpaper: 'spell_wallpaper_v1',
  wallpaperMeta: 'spell_wallpaper_meta_v1',
  dictQueue: 'spell_dict_queue_v1'
};
var USER_STORE = {
  users: 'spell_users_v1',
  active: 'spell_active_user_v1',
  migrated: 'spell_users_migrated_v1'
};

function lsGet(k, fb) {
  try { var v = localStorage.getItem(k); return v == null ? fb : JSON.parse(v); }
  catch (e) { return fb; }
}
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

/* 页面层叠结构：每个 .page-layer 是独立滚动、自带不透明背景的整页容器；同一时刻最多两个，动画结束即移除非当前层 */
function pageHostEl() { return document.getElementById('pageScroll'); }
function activePageLayer() {
  var host = pageHostEl();
  if (!host) return null;
  return host.querySelector(':scope > .page-layer.is-active') || host.querySelector(':scope > .page-layer');
}
function activeAppEl() {
  var layer = activePageLayer();
  return layer ? layer.querySelector('.app') : null;
}
function pageScrollEl() { return activePageLayer() || pageHostEl(); }
function getPageScrollY() {
  var el = pageScrollEl();
  return el ? el.scrollTop : (window.scrollY || window.pageYOffset || 0);
}
function setPageScrollY(y) {
  var el = pageScrollEl();
  if (el) { try { el.scrollTo({ top: y, behavior: 'instant' }); } catch (e) { el.scrollTop = y; } }
  else window.scrollTo(0, y);
}
/* ===== 微信/移动 WebView 键盘与回弹兼容（思路参考开源 preventoverscrolljs 与 iOS viewport shim） ===== */
/* 1) 边缘回弹拦截：到达滚动边界时阻止继续拖拽，避免 WebView 下拉/上顶露出黑底 */
(function installOverscrollGuard() {
  if (!window.matchMedia || !window.matchMedia('(pointer: coarse)').matches) return;
  var startY = 0, startX = 0, scroller = null;
  function findScroller(el) {
    while (el && el !== document.body && el !== document.documentElement) {
      var cs = getComputedStyle(el);
      if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 2) return el;
      el = el.parentElement;
    }
    return pageScrollEl();
  }
  document.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) { scroller = null; return; }
    startY = e.touches[0].clientY;
    startX = e.touches[0].clientX;
    scroller = findScroller(e.target);
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (!scroller || e.touches.length !== 1 || !e.cancelable) return;
    var dy = e.touches[0].clientY - startY;
    var dx = e.touches[0].clientX - startX;
    if (Math.abs(dy) <= Math.abs(dx)) return; // 横向手势不拦截
    var top = scroller.scrollTop;
    var atTop = top <= 0;
    var atBottom = top + scroller.clientHeight >= scroller.scrollHeight - 1;
    if ((atTop && dy > 0) || (atBottom && dy < 0)) e.preventDefault();
  }, { passive: false });
  document.addEventListener('touchend', function () { scroller = null; }, { passive: true });
})();
/* 2) 生命周期复位：键盘打开时切后台/切回来，iOS 会残留平移和灰色/黑色空区，失焦并复位视口 */
function blurActiveTextControl() {
  var ae = document.activeElement;
  if (isTextControl(ae)) { try { ae.blur(); } catch (e) {} }
}
function resetViewportPan() {
  try {
    if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
    if (document.documentElement.scrollTop) document.documentElement.scrollTop = 0;
    if (document.body.scrollTop) document.body.scrollTop = 0;
  } catch (e) {}
}
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'hidden') { blurActiveTextControl(); return; }
  resetViewportPan();
  updatePageHeight();
  scheduleStudySync();
});
window.addEventListener('pagehide', blurActiveTextControl);
window.addEventListener('pageshow', function () {
  resetViewportPan();
  updatePageHeight();
  scheduleStudySync();
});
document.addEventListener('focusout', function () {
  setTimeout(function () {
    if (!isTextControl(document.activeElement)) {
      resetViewportPan(); // 键盘收起后消除 iOS 的视口平移残留
      scheduleStudySync();
    }
  }, 260);
});

/* 键盘弹出时浏览器会自动滚动以露出输入框，导致画面跳动；这里在键盘动画结束后恢复原滚动位置 */
var kbScrollLockY = null, kbScrollRestoreTimer = 0, kbResizePending = false;
(function () {
  document.addEventListener('scroll', function (e) {
    if (e.target && e.target.classList && e.target.classList.contains('page-layer') && !kbResizePending) {
      kbScrollLockY = e.target.scrollTop;
    }
  }, true);
})();
function handleKeyboardResize() {
  if (window.innerWidth > 720) return;
  if (document.body.classList.contains('modal-open')) return;
  if (!isTextControl(document.activeElement)) return;
  if (kbScrollLockY == null) kbScrollLockY = getPageScrollY();
  kbResizePending = true;
  if (kbScrollRestoreTimer) clearTimeout(kbScrollRestoreTimer);
  kbScrollRestoreTimer = setTimeout(function () {
    kbScrollRestoreTimer = 0;
    var sc = pageScrollEl();
    kbResizePending = false;
    if (sc && kbScrollLockY != null && Math.abs(sc.scrollTop - kbScrollLockY) > 2) {
      sc.scrollTop = kbScrollLockY;
    }
    ensureFocusedVisible();
    kbScrollLockY = getPageScrollY();
  }, 150);
}

function initUserContext() {
  var users = lsGet(USER_STORE.users, []);
  if (!Array.isArray(users) || !users.length) {
    users = [{ id: 'u_default', name: '我的账号', createdAt: Date.now() }];
    lsSet(USER_STORE.users, users);
  }
  var activeId = lsGet(USER_STORE.active, users[0].id);
  var exists = users.some(function (u) { return u.id === activeId; });
  if (!exists) activeId = users[0].id;
  // 旧版单用户数据自动迁移到当前账号
  if (!lsGet(USER_STORE.migrated, false)) {
    ['custom', 'progress', 'daily', 'fullPacks', 'selLib', 'dictBackfill', 'dictQueue'].forEach(function (k) {
      var legacyKey = BASE_KEYS[k], scopedKey = legacyKey + '::' + activeId;
      try {
        if (localStorage.getItem(legacyKey) != null && localStorage.getItem(scopedKey) == null) {
          localStorage.setItem(scopedKey, localStorage.getItem(legacyKey));
        }
      } catch (e) {}
    });
    lsSet(USER_STORE.migrated, true);
  }
  lsSet(USER_STORE.active, activeId);
  return { users: users, activeId: activeId };
}
var __userCtx = initUserContext();
function userScopedKey(base) { return base + '::' + __userCtx.activeId; }
var KEYS = {
  theme: BASE_KEYS.theme,
  custom: userScopedKey(BASE_KEYS.custom),
  progress: userScopedKey(BASE_KEYS.progress),
  daily: userScopedKey(BASE_KEYS.daily),
  fullPacks: userScopedKey(BASE_KEYS.fullPacks),
  selLib: userScopedKey(BASE_KEYS.selLib),
  dictBackfill: userScopedKey(BASE_KEYS.dictBackfill),
  voice: userScopedKey(BASE_KEYS.voice),
  studyPrefs: userScopedKey(BASE_KEYS.studyPrefs),
  memProfile: userScopedKey(BASE_KEYS.memProfile),
  memLog: userScopedKey(BASE_KEYS.memLog),
  skillMemProfiles: userScopedKey(BASE_KEYS.skillMemProfiles),
  skillMemLogs: userScopedKey(BASE_KEYS.skillMemLogs),
  transferModel: userScopedKey(BASE_KEYS.transferModel),
  wallpaper: userScopedKey(BASE_KEYS.wallpaper),
  wallpaperMeta: userScopedKey(BASE_KEYS.wallpaperMeta),
  dictQueue: userScopedKey(BASE_KEYS.dictQueue)
};

var state = {
  theme: lsGet(KEYS.theme, 'light'),
  customBooks: lsGet(KEYS.custom, []),
  progress: lsGet(KEYS.progress, {}),
  daily: lsGet(KEYS.daily, {}),
  users: __userCtx.users,
  activeUserId: __userCtx.activeId,
  view: 'home',
  bookId: null,
  session: null,
  search: '',
  listLimit: 100,
  selectMode: false,
  selectedKeys: {},
  moveTargetGid: null,
  groupFilter: {},
  appliedPacks: lsGet(KEYS.fullPacks, {}),
  selLib: lsGet(KEYS.selLib, 'cet4'),
  voiceMode: lsGet(KEYS.voice, 'online'),
  wallpaper: lsGet(KEYS.wallpaper, ''),
  wallpaperMeta: lsGet(KEYS.wallpaperMeta, null),
  studyPrefs: null
};

var DOWNLOAD_FILES = [
  { id: 'cet4', name: '四级词汇', count: 4388, file: '四级词汇-完整版.txt' },
  { id: 'cet6', name: '六级词汇', count: 3853, file: '六级词汇-完整版.txt' },
  { id: 'tem4', name: '专四词汇', count: 4905, file: '专四词汇-完整版.txt' },
  { id: 'tem8', name: '专八词汇', count: 12158, file: '专八词汇-完整版.txt' },
  { id: 'all', name: '全部合集', count: 25304, file: '词宇完整词库合集.txt' }
];
var PALETTE = ['#5B8DEF', '#8B7CE8', '#38BFA7', '#F09A5B', '#EF6E8A', '#4BB8D8', '#9B7CE8', '#63B76C'];
var INTERVALS = [1, 2, 4, 7, 15, 30, 60, 120]; // 天，随 level 增长

var ICONS = {
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/></svg>',
  volume: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
  upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>'
};

/* ==================== 工具 ==================== */
function $(sel, root) { return (root || document).querySelector(sel); }
function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function uid() { return 'c_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7); }
function todayStr() {
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function dayStr(offset) {
  var d = new Date(); d.setDate(d.getDate() + offset);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function weekday(dOffset) {
  var names = ['日', '一', '二', '三', '四', '五', '六'];
  return names[new Date(dayStr(dOffset) + 'T00:00:00').getDay()];
}

var toastTimer = null;
function toast(msg) {
  var el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2200);
}

var ttsAudio = null, ttsToken = 0;
function stopTtsAudio() {
  ttsToken++;
  if (ttsAudio) {
    try { ttsAudio.onerror = null; ttsAudio.pause(); } catch (e) {}
  }
  if ('speechSynthesis' in window) { try { window.speechSynthesis.cancel(); } catch (e) {} }
}
function speakWebSpeech(word, token) {
  if (!('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(String(word || ''));
    u.lang = 'en-US'; u.rate = 0.86;
    var voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
    for (var i = 0; i < voices.length; i++) {
      if (/^en[-_](US|GB|AU)/i.test(voices[i].lang || '')) { u.voice = voices[i]; break; }
    }
    window.speechSynthesis.speak(u);
  } catch (e) {}
}
/* 真人发音优先：有道词典音频接口（兼容各手机浏览器/WebView），失败再降级到系统语音合成 */
function speak(word) {
  var w = String(word || '').trim();
  if (!w) return;
  var token = ++ttsToken;
  if (state.voiceMode === 'system') {
    // 本地系统语音合成：不发起任何发音网络请求
    if (ttsAudio) { try { ttsAudio.onerror = null; ttsAudio.pause(); } catch (e) {} }
    speakWebSpeech(w, token);
    return;
  }
  if ('speechSynthesis' in window) { try { window.speechSynthesis.cancel(); } catch (e) {} }
  var urls = [
    'https://dict.youdao.com/dictvoice?audio=' + encodeURIComponent(w) + '&type=2',
    'https://dict.youdao.com/dictvoice?audio=' + encodeURIComponent(w) + '&type=1'
  ];
  function tryPlay(idx) {
    if (token !== ttsToken) return;
    if (idx >= urls.length) { speakWebSpeech(w, token); return; }
    if (!ttsAudio) {
      ttsAudio = new Audio();
      ttsAudio.preload = 'auto';
    }
    var a = ttsAudio;
    a.onerror = function () { if (token === ttsToken) tryPlay(idx + 1); };
    try { a.pause(); } catch (e) {}
    a.src = urls[idx];
    var p;
    try { p = a.play(); } catch (e) { tryPlay(idx + 1); return; }
    if (p && p.catch) {
      p.catch(function () { if (token === ttsToken) tryPlay(idx + 1); });
    }
  }
  tryPlay(0);
}

/* ==================== 主题 ==================== */
function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
  var btn = $('#themeBtn');
  if (btn) btn.innerHTML = state.theme === 'dark' ? ICONS.sun : ICONS.moon;
  // 状态栏颜色统一：有自定义背景时取背景顶部主色，否则用主题色
  var meta = state.wallpaper && state.wallpaperMeta;
  var color = (meta && meta.color) ? meta.color : (state.theme === 'dark' ? '#000000' : '#ffffff');
  // 同步浏览器/系统状态栏颜色（PWA 与 Android WebView 壳均生效）
  $$('meta[name="theme-color"]').forEach(function (m) {
    m.removeAttribute('media');
    m.setAttribute('content', color);
  });
  // Android 状态栏图标明暗：有背景按背景顶部亮度，无背景按主题
  var lightBg = meta ? !!meta.bright : (state.theme !== 'dark');
  if (window.CiyuApp && window.CiyuApp.setTheme) {
    try { window.CiyuApp.setTheme(lightBg ? 'light' : 'dark'); } catch (e) {}
  }
}

/* ==================== 自定义背景 ==================== */
function applyWallpaper() {
  var w = state.wallpaper || '';
  var root = document.documentElement;
  if (w) {
    root.classList.add('has-wallpaper');
    root.style.setProperty('--wallpaper', 'url("' + w + '")');
  } else {
    root.classList.remove('has-wallpaper');
    root.style.removeProperty('--wallpaper');
  }
  applyTheme(); // 同步状态栏颜色与图标明暗
}
/* 计算背景顶部（状态栏区域）的主色与亮度，用于统一状态栏色彩 */
function computeWallpaperMeta(canvas) {
  try {
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    var sampleH = Math.max(24, Math.round(h * 0.12)); // 取顶部 12% 作为状态栏区域
    var d = ctx.getImageData(0, 0, w, sampleH).data;
    var r = 0, g = 0, b = 0, n = 0;
    for (var i = 0; i < d.length; i += 16) {
      r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
    }
    r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n);
    var lum = (r * 299 + g * 587 + b * 114) / 1000; // 感知亮度 0~255
    function hx(v) { v = Math.max(0, Math.min(255, v)); return ('0' + v.toString(16)).slice(-2); }
    return { color: '#' + hx(r) + hx(g) + hx(b), bright: lum > 150 };
  } catch (e) { return null; }
}
function wallpaperModal() {
  var has = !!state.wallpaper;
  var preview = has
    ? '<div class="wp-preview has"><img src="' + esc(state.wallpaper) + '" alt="当前背景" /></div>'
    : '<div class="wp-preview empty">未设置自定义背景</div>';
  openModal(modalHead('自定义背景', '上传一张图片作为应用背景，页面会自动适配并延伸到状态栏。') +
    '<div class="about-sec">' + preview +
      '<div class="wp-tip">图片仅保存在本机（当前账号），不会上传；建议使用竖版图片，效果更佳。</div>' +
      '<div class="wp-actions">' +
        '<button class="btn primary" data-action="pick-wallpaper">📷 上传图片</button>' +
        (has ? '<button class="btn ghost" data-action="clear-wallpaper">恢复默认背景</button>' : '') +
      '</div>' +
      '<input type="file" id="wallpaperInput" accept="image/*" hidden />' +
    '</div>' +
    '<div class="modal-actions"><button class="btn primary" data-action="close-modal">完成</button></div>');
}
function pickWallpaper() {
  var inp = $('#wallpaperInput');
  if (inp) inp.click();
}
function clearWallpaper() {
  state.wallpaper = '';
  state.wallpaperMeta = null;
  lsSet(KEYS.wallpaper, '');
  lsSet(KEYS.wallpaperMeta, null);
  applyWallpaper();
  wallpaperModal();
  haptic(10);
  toast('已恢复默认背景');
}
function handleWallpaperFile(file) {
  if (!file) return;
  if (!/^image\//.test(file.type || '')) { toast('请选择图片文件'); return; }
  readExifOrientation(file).then(function (orientation) {
    return prepareImage(file, orientation, 0, { maxEdge: 1600, enhance: false });
  }).then(function (prepared) {
    var canvas = prepared.canvas;
    var dataUrl = (canvas && canvas.toDataURL) ? canvas.toDataURL('image/jpeg', 0.82) : '';
    if (!dataUrl || dataUrl.length < 100) { toast('图片处理失败'); return; }
    if (dataUrl.length > 3.5 * 1024 * 1024) { toast('图片过大，请换一张更小的图片'); return; }
    var meta = (canvas && canvas.getContext) ? computeWallpaperMeta(canvas) : null;
    state.wallpaper = dataUrl;
    state.wallpaperMeta = meta;
    lsSet(KEYS.wallpaper, dataUrl);
    lsSet(KEYS.wallpaperMeta, meta);
    applyWallpaper();
    wallpaperModal();
    haptic(10);
    toast('自定义背景已生效');
  }).catch(function () { toast('图片处理失败'); });
}
var themeBusy = false;
function toggleTheme() {
  if (themeBusy) return;
  var nextTheme = state.theme === 'dark' ? 'light' : 'dark';
  var root = document.documentElement;
  function commit() {
    state.theme = nextTheme;
    lsSet(KEYS.theme, state.theme);
    applyTheme();
  }
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { commit(); return; }
  // 纯合成层淡出 → 不可见时一次切换（并关闭全站过渡避免逐帧重算）→ 淡入
  themeBusy = true;
  root.classList.remove('theme-fade-in');
  root.classList.add('theme-fade-out');
  setTimeout(function () {
    root.classList.add('theme-swap');
    commit();
    // 等新主题完整绘制一帧后，再移除过渡封锁并淡入
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        root.classList.remove('theme-swap');
        root.classList.remove('theme-fade-out');
        root.classList.add('theme-fade-in');
        setTimeout(function () {
          root.classList.remove('theme-fade-in');
          themeBusy = false;
        }, 280);
      });
    });
  }, 120);
}

/* ==================== 词库 / 进度 ==================== */
function getAllBooks() { return BUILTIN_BOOKS.concat(state.customBooks); }
function getBook(id) {
  return getAllBooks().filter(function (b) { return b.id === id; })[0] || null;
}

/* 分组：内置词库按每 20 词自动分单元；自建词本默认一组 */
function ensureGroups() {
  getAllBooks().forEach(function (b) {
    if (b.builtin) {
      // 内置词库（四六级/专四专八）不再按单元分组，直接平铺陈列
      b.groups = [];
      return;
    }
    if (!b.groups || !b.groups.length) {
      b.groups = [{ id: 'g_default', name: '默认分组' }];
      b.words.forEach(function (w) { if (!w.groupId) w.groupId = 'g_default'; });
    } else {
      b.words.forEach(function (w) { if (!w.groupId) w.groupId = b.groups[0].id; });
    }
  });
  lsSet(KEYS.custom, state.customBooks);
}
function groupOf(b, id) { return (b.groups || []).filter(function (g) { return g.id === id; })[0] || null; }
function getCurrentGroup(bookId) { return state.groupFilter[bookId] || 'all'; }
function wordsInGroup(b, gid) { return !gid || gid === 'all' ? b.words : b.words.filter(function (w) { return w.groupId === gid; }); }

/* 完整词库包：合并到内置词库并持久化 */
function mergePack(bookId, pack) {
  var b = getBook(bookId);
  if (!b || !pack) return 0;
  var existing = {};
  b.words.forEach(function (w) { existing[wordKey(w)] = 1; });
  var targetGroup = (b.groups && b.groups[b.groups.length - 1] && b.groups[b.groups.length - 1].id) || 'g_default';
  var added = 0;
  pack.words.forEach(function (w) {
    var k = wordKey(w);
    if (!existing[k]) {
      if (!b.builtin) w.groupId = targetGroup;
      if (wordDictMap) enrichWordRecord(w);
      b.words.push(w);
      existing[k] = 1;
      added++;
    }
  });
  return added;
}
function applySavedPacks() {
  FULL_PACKS.forEach(function (pack) {
    if (state.appliedPacks[pack.bookId]) mergePack(pack.bookId, pack);
  });
}

function wordKey(w) { return String(w.word || '').toLowerCase().trim(); }
function getSrs(bookId, key) {
  var b = state.progress[bookId];
  return b && b[key] ? b[key] : null;
}
function statusOf(bookId, key) {
  var s = getSrs(bookId, key);
  if (!s || typeof s.level !== 'number' || s.level < 0) return 'new';
  return s.status || 'learning';
}
function setSrs(bookId, key, s) {
  if (!state.progress[bookId]) state.progress[bookId] = {};
  state.progress[bookId][key] = s;
  lsSet(KEYS.progress, state.progress);
}
/* 统计口径（全站统一）：
   - 单词本词数 = 本内实际存储的单词总数（b.words.length，本内导入/添加时已按单词去重）
   - 待背 / 未掌握 = 状态不是 mastered 的单词数（new + learning + review）
   - 跨词本不去重：同一个词出现在几个自建词本里就分别计数几次（每个词本有独立学习进度）
   所有界面数字统一走 bookWordCount / bookPendingCount / dueItems 这几个函数 */
function bookWordCount(b) { return b && b.words ? b.words.length : 0; }
function bookPendingCount(b, groupId) {
  if (!b || !b.words) return 0;
  var list = (groupId && groupId !== 'all') ? wordsInGroup(b, groupId) : b.words;
  var n = 0;
  for (var i = 0; i < list.length; i++) {
    if (statusOf(b.id, wordKey(list[i])) !== 'mastered') n++;
  }
  return n;
}
function bookStats(bookId) {
  var book = getBook(bookId);
  var out = { total: 0, new: 0, learning: 0, review: 0, mastered: 0, learned: 0, pending: 0, pct: 0 };
  if (!book) return out;
  out.total = bookWordCount(book);
  book.words.forEach(function (w) {
    var st = statusOf(bookId, wordKey(w));
    if (out[st] != null) out[st]++;
  });
  out.learned = out.learning + out.review + out.mastered;
  out.pending = out.total - out.mastered;
  out.pct = out.total ? Math.round(out.mastered / out.total * 100) : 0;
  return out;
}
function dueItems(bookId, mode, groupId) {
  var book = getBook(bookId);
  if (!book) return [];
  return book.words.map(function (w) { return { w: w, key: wordKey(w) }; }).filter(function (o) {
    if (groupId && groupId !== 'all' && o.w.groupId !== groupId) return false;
    var st = statusOf(bookId, o.key);
    if (mode === 'new') return st === 'new';
    if (mode === 'all') return true;
    // 复习：所有已学过的单词（未学过的除外），不受到期时间限制，可随时主动复习
    if (mode === 'review') return st !== 'new';
    if (mode === 'scheduled') {
      if (st === 'new') return true;
      var scheduledState = getSrs(bookId, o.key) || {};
      var nowScheduled = Date.now();
      var skillStates = scheduledState.skills || {};
      var hasSkillState = Object.keys(skillStates).length > 0;
      if (hasSkillState) return Object.keys(skillStates).some(function (name) {
        var skillState = skillStates[name];
        return skillState && skillState.nextReview && skillState.nextReview <= nowScheduled;
      });
      return st !== 'new' && scheduledState.nextReview && scheduledState.nextReview <= nowScheduled;
    }
    // 待背 / 开始背诵：保留旧版未掌握整词；若整词已掌握，但仍有未掌握的独立能力，也继续纳入。
    var wordState = getSrs(bookId, o.key);
    var hasWeakSkill = !!(wordState && wordState.skills && Object.keys(wordState.skills).some(function (k) {
      return !wordState.skills[k] || wordState.skills[k].status !== 'mastered';
    }));
    return st !== 'mastered' || hasWeakSkill;
  });
}
function totalDue() {
  var n = 0;
  getAllBooks().forEach(function (b) { n += dueItems(b.id, 'due').length; });
  return n;
}
function totalMastered() {
  var n = 0;
  getAllBooks().forEach(function (b) { n += bookStats(b.id).mastered; });
  return n;
}
function calcStreak() {
  var i = 0, count = 0;
  if (!state.daily[dayStr(0)]) i = 1; // 今天没学，从昨天算起
  while (state.daily[dayStr(-i)] && state.daily[dayStr(-i)].known + state.daily[dayStr(-i)].unknown > 0) {
    count++; i++;
    if (i > 365) break;
  }
  return count;
}
function addDaily(known) {
  var d = todayStr();
  if (!state.daily[d]) state.daily[d] = { known: 0, unknown: 0 };
  state.daily[d][known ? 'known' : 'unknown']++;
  lsSet(KEYS.daily, state.daily);
}

/* ==================== 渲染入口 ==================== */
var lastRenderedView = null;
/* 视图层级：用于判断页面切换是「推入」（进入更深的层级）还是「返回」 */
var VIEW_DEPTH = { home: 0, library: 0, me: 0, detail: 1, study: 2, account: 1, backup: 1, stats: 1 };
/* 底部导航页签顺序（用于切换方向与滚动位置记忆） */
var TAB_ORDER = { home: 0, library: 1, me: 2 };
var viewScrollMem = {}, pendingScrollRestore = null;
/* 页面转场辅助：来源记录 / 上一页 HTML 预览（用于手势返回）/ 跳过下一次转场动画 */
var viewEnterFrom = {}, prevPageHtmlByView = {}, suppressNextTransition = false;
/* 页面转场时长与缓动：360ms ease-out（前快后慢、零过冲、柔和停稳），进入/返回/左滑手势统一使用 */
var PAGE_TRANS_MS = 360;
var PAGE_TRANS_EASE = 'cubic-bezier(.2,.8,.2,1)';
var VIEWPORT_W = window.innerWidth || 390; // 缓存视口宽度：转场期间避免读取 innerWidth 触发强制同步布局
/* 页面导航锁：transState.active（转场中）或 swipeState.active/ending（左滑中/收尾中）时禁止任何新的跳转 */
var transState = { active: false, anim: null, timer: 0, moving: null, raf: 0, oldLayer: null, newLayer: null, type: '' };
var swipeState = { tracking: false, active: false, ending: false, layer: null, underlay: null, timer: 0, dx: 0, startX: 0, startY: 0 };
var pendingRender = null; // 转场期间收到的同视图重绘，转场结束后再执行
/* 统一按压反馈状态（pointerdown 立即触发，不等待 click） */
var PRESS_SELECTOR = 'button, a, label, summary, [role="button"], [data-action], .book-card, .flashcard, .group-item, .pack-row, .upload-zone, .me-row, .lib-tab, .bn-item, .choice-opt, .sheet-btn, .pub-card, .data-link, .word-row, .me-card, .study-card, .install-tip, .dict-cand-card, .book-icon, .pub-source, .detail-head, .detail-actions';
var PRESS_CANCEL_SELECTOR = 'input, textarea, select, option, [contenteditable="true"], [data-no-press]';
var PRESS_MOVE_LIMIT = 10;
var pressFxState = { el: null, pointerId: null, x: 0, y: 0, rect: null, scrollY: 0, scrollTop: 0, resetTimer: 0 };
var pressFxLayer = null, pressFxGlow = null;
var pressFxRadiusCache = (typeof WeakMap !== 'undefined') ? new WeakMap() : null;

/* 导航是否被锁：转场动画中、左滑跟手中、左滑收尾中，一律禁止触发新的页面跳转 */
function isNavLocked() {
  return transState.active || swipeState.active || swipeState.ending;
}
/* 取页面容器下所有页面层（含 swipe-underlay） */
function pageLayers(host) {
  var h = host || pageHostEl();
  if (!h) return [];
  return Array.prototype.slice.call(h.querySelectorAll(':scope > .page-layer'));
}
/* 只保留指定页面层，其余（旧层 / 重复层 / 残留 underlay）立即从 DOM 移除 */
function prunePageLayers(keep) {
  var host = pageHostEl();
  if (!host) return;
  keep = keep || [];
  var layers = pageLayers(host);
  for (var i = layers.length - 1; i >= 0; i--) {
    var l = layers[i];
    if (keep.indexOf(l) >= 0) continue;
    if (l.parentNode) l.parentNode.removeChild(l);
  }
}
function resetLayerStyles(l) {
  if (!l) return;
  l.classList.remove('page-moving', 'swiping');
  l.style.transform = '';
  l.style.opacity = '';
  l.style.willChange = '';
  l.style.zIndex = '';
  l.style.transition = '';
}
/* 结束当前进行中的转场：取消动画与兜底计时器，只保留当前 active 层并立即移除旧层，保证 DOM 里只剩一个 page-layer */
function finishActiveTransition() {
  pressFxCancel();
  var root = document.documentElement;
  var host = pageHostEl();
  clearTimeout(transState.timer);
  if (transState.raf) {
    try { cancelAnimationFrame(transState.raf); } catch (e) {}
    transState.raf = 0;
  }
  if (transState.anim) {
    try { transState.anim.onfinish = null; transState.anim.cancel(); } catch (e) {}
    transState.anim = null;
  }
  transState.timer = 0;
  transState.active = false;
  transState.moving = null;
  transState.oldLayer = null;
  transState.newLayer = null;
  transState.type = '';
  root.classList.remove('page-transitioning');
  if (host) {
    var activeLayer = host.querySelector(':scope > .page-layer.is-active') || pageLayers(host)[0] || null;
    // 转场结束或被新的 render 打断：只保留 active 层，旧层和任何多余层全部删掉
    prunePageLayers(activeLayer ? [activeLayer] : []);
    if (activeLayer) {
      if (!activeLayer.classList.contains('is-active')) activeLayer.classList.add('is-active');
      resetLayerStyles(activeLayer);
    }
    host.classList.remove('is-transitioning');
  }
  if (pendingRender) {
    var pr = pendingRender; pendingRender = null;
    setTimeout(function () { render(pr.preserveScroll); }, 0);
  }
}

function render(preserveScroll) {
  // 转场进行中：同一视图的异步重绘（词典回填、数据刷新等）延迟到转场结束再执行，不打断动画、不新增页面层
  if (transState.active && state.view === lastRenderedView) {
    pendingRender = { preserveScroll: !!preserveScroll };
    return;
  }
  // 若正在左滑手势或收尾，先中止手势并移除 underlay，避免与新页面层叠加
  if (swipeState.active || swipeState.ending || swipeState.underlay) abortSwipeGesture();
  pressFxCancel();
  hideWordTip();
  finishActiveTransition();
  var host = pageHostEl();
  if (!host) return;
  var prevLayer = activePageLayer();
  var prevApp = prevLayer ? prevLayer.querySelector('.app') : null;
  var savedY = prevLayer ? prevLayer.scrollTop : 0;
  var prevViewName = lastRenderedView;
  var viewChanged = state.view !== lastRenderedView;
  var transType = '';
  var skippingTransition = suppressNextTransition;
  suppressNextTransition = false;
  var animated = false;
  if (viewChanged && prevViewName) {
    viewEnterFrom[state.view] = prevViewName;
    if (!skippingTransition) {
      var pd = VIEW_DEPTH[prevViewName];
      var cd = VIEW_DEPTH[state.view];
      if (pd !== undefined && cd !== undefined && pd !== cd) {
        transType = cd > pd ? 'push' : 'pop';
        if (transType === 'push' && prevApp) prevPageHtmlByView[state.view] = prevApp.innerHTML;
        animated = true;
      }
    }
  }
  var targetY = preserveScroll ? savedY : (pendingScrollRestore != null ? pendingScrollRestore : 0);
  pendingScrollRestore = null;

  // 需要动画（进/退子页面）时新建第二个页面层；同层/标签直切/首次渲染复用当前层，DOM 里始终只有一个页面
  var reuse = !!prevLayer && !animated;
  var layer, app;
  if (reuse) {
    layer = prevLayer;
    layer.className = 'page-layer is-active';
    layer.style.transform = '';
    layer.style.opacity = '';
    layer.style.willChange = '';
    layer.style.zIndex = '';
    layer.style.transition = '';
    app = prevApp || layer.querySelector('.app');
    if (!app) {
      app = document.createElement('main');
      app.className = 'app';
      layer.appendChild(app);
    }
  } else {
    layer = document.createElement('section');
    layer.className = 'page-layer is-active';
    app = document.createElement('main');
    app.className = 'app';
    app.id = 'app';
    layer.appendChild(app);
    if (prevApp && prevApp.id === 'app') prevApp.removeAttribute('id');
  }
  if (app.id !== 'app') app.id = 'app';
  layer.setAttribute('data-view', state.view);
  if (animated) {
    if (prevLayer) prevLayer.classList.remove('is-active');
    host.appendChild(layer);
  } else if (!reuse) {
    host.appendChild(layer);
  }
  // 硬约束：DOM 中最多两层（旧页 + 新页），任何额外残留层立刻清理
  var layersNow = pageLayers(host);
  if (layersNow.length > (animated ? 2 : 1)) {
    if (animated && prevLayer) prunePageLayers([prevLayer, layer]);
    else prunePageLayers([layer]);
  }

  if (state.view === 'home') app.innerHTML = viewHome();
  else if (state.view === 'library') app.innerHTML = viewLibrary();
  else if (state.view === 'detail') app.innerHTML = viewDetail();
  else if (state.view === 'study') app.innerHTML = viewStudy();
  else if (state.view === 'stats') app.innerHTML = viewStats();
  else if (state.view === 'me') app.innerHTML = viewMe();
  else if (state.view === 'account') app.innerHTML = viewAccount();
  else if (state.view === 'backup') app.innerHTML = viewBackup();
  if (state.view === 'detail') { updateSearchMeta(getBook(state.bookId)); updateSelectBar(); }
  if (state.view === 'library') loadPublicPacks();
  $$('.nav-btn').forEach(function (b) {
    var nav = b.getAttribute('data-nav');
    b.classList.toggle('active', nav === state.view || (nav === 'home' && state.view === 'home'));
  });
  var bn = $('#bottomNav');
  if (bn) {
    var showBottom = state.view === 'home' || state.view === 'library' || state.view === 'me';
    bn.classList.toggle('bn-hide', !showBottom);
    $$('.bn-item', bn).forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-page') === state.view);
    });
  }
  if (state.view !== 'detail') { state.selectMode = false; state.selectedKeys = {}; }
  document.body.classList.toggle('on-study', state.view === 'study' && !!(state.studySession && !state.studySession.done));
  if (document.body.classList.contains('on-study')) scheduleStudySync();
  attachTilt();

  // 切换目标页滚动位置（新层/标签直切由记忆恢复，返回携带缓存的滚动位置）
  if (preserveScroll) {
    if (savedY !== layer.scrollTop) layer.scrollTop = savedY;
  } else if (targetY !== 0) {
    layer.scrollTop = targetY;
  } else if (layer.scrollTop !== 0) {
    layer.scrollTop = 0;
  }

  if (viewChanged) lastRenderedView = state.view;
  if (state.view === 'home' || state.view === 'library') requestAnimationFrame(updateLibTabsFade);
  if (state.view === 'home' || state.view === 'library' || state.view === 'me') updateBottomNavIndicator(!bnIndInited);
  if (viewChanged && animated) {
    startLayerTransition(transType, prevLayer, layer);
  }
}

/* 两层页面切换：两层内容都已完整渲染后，下一帧才用 translateX（360ms ease-out）启动动画。
   push：旧层完整静止在下，新层不透明从右滑入覆盖；pop：下层目标完整静止，当前层不透明向右滑出。
   动画期间加锁（isNavLocked + CSS pointer-events），结束后 finishActiveTransition 立即移除旧层，DOM 只留一层。 */
function startLayerTransition(type, oldLayer, newLayer) {
  pressFxCancel();
  var host = pageHostEl();
  var root = document.documentElement;
  if (!host || !oldLayer || !newLayer || !newLayer.parentNode || !newLayer.animate || !window.requestAnimationFrame) {
    finishActiveTransition();
    return;
  }
  // 启动前再次确认只有旧、新两层
  prunePageLayers([oldLayer, newLayer]);
  root.classList.add('page-transitioning');
  host.classList.add('is-transitioning');
  var moving = (type === 'push') ? newLayer : oldLayer;
  moving.classList.add('page-moving');
  moving.style.willChange = 'transform';
  moving.style.opacity = '1';
  // 动画启动前先摆好起始位置，避免第一帧闪现新页或空白
  if (type === 'push') newLayer.style.transform = 'translate3d(100%,0,0)';
  transState.active = true;
  transState.type = type;
  transState.oldLayer = oldLayer;
  transState.newLayer = newLayer;
  transState.moving = moving;
  transState.anim = null;
  var done = function () {
    if (!transState.active) return;
    finishActiveTransition();
  };
  // 兜底计时器在 rAF 之前就挂上：即使 rAF / onfinish 被后台节流也不会残留旧层
  transState.timer = setTimeout(done, PAGE_TRANS_MS + 140);
  transState.raf = requestAnimationFrame(function () {
    transState.raf = 0;
    if (!transState.active || transState.moving !== moving) return;
    var opts = { duration: PAGE_TRANS_MS, easing: PAGE_TRANS_EASE, fill: 'both' };
    var frames = (type === 'push')
      ? [{ transform: 'translate3d(100%,0,0)' }, { transform: 'translate3d(0,0,0)' }]
      : [{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(100%,0,0)' }];
    var anim;
    try {
      anim = moving.animate(frames, opts);
    } catch (e) {
      done();
      return;
    }
    transState.anim = anim;
    anim.onfinish = done;
  });
}

/* 底部导航选中高光胶囊：300ms ease-out 平滑滑到新位置，宽度随位置一起过渡；仅在首次渲染或尺寸变化时立即定位 */
var bnGeoTab = null; // 缓存三个页签的位置，避免每次切换读取 offsetWidth 触发布局
var bnIndInited = false;
function updateBottomNavIndicator(instant) {
  var bn = document.getElementById('bottomNav');
  if (!bn) return;
  var ind = bn.querySelector('.bn-ind');
  var act = bn.querySelector('.bn-item.active');
  if (!ind || !act) return;
  var page = act.getAttribute('data-page');
  if (instant || !bnGeoTab || !bnGeoTab[page]) {
    bnGeoTab = {};
    $$('.bn-item', bn).forEach(function (it) {
      var pg = it.getAttribute('data-page');
      if (it.offsetWidth) bnGeoTab[pg] = { left: it.offsetLeft, width: it.offsetWidth };
    });
  }
  var geo = bnGeoTab[page];
  if (!geo) return;
  if (instant) ind.classList.add('no-anim');
  var w = geo.width + 'px';
  if (ind.style.width !== w) ind.style.width = w;
  ind.style.transform = 'translate3d(' + geo.left + 'px,0,0)';
  if (instant) { void ind.offsetWidth; ind.classList.remove('no-anim'); }
  bnIndInited = true;
}
window.addEventListener('resize', function () { VIEWPORT_W = window.innerWidth || 390; bnGeoTab = null; updateBottomNavIndicator(true); });

/* ==================== 左边缘右滑返回手势（跟手 + 松手判定返回或弹回） ====================
   手势期间 DOM 只有 2 层：当前页 + swipe-underlay（目标页）；
   取消或完成时先移除 underlay / 复位当前层，再交还 render，任何时刻都不会出现第 3 层。 */
function swipeTargetView() {
  if (!(VIEW_DEPTH[state.view] > 0)) return '';
  return viewEnterFrom[state.view] || ({ detail: 'home', study: 'detail', account: 'me', backup: 'me', stats: 'me' })[state.view] || '';
}
function swipeUnderlayHtml(target) {
  var html = '';
  try {
    if (target === 'home') html = viewHome();
    else if (target === 'library') html = viewLibrary();
    else if (target === 'detail') html = viewDetail();
    else if (target === 'study') html = viewStudy();
    else if (target === 'stats') html = viewStats();
    else if (target === 'me') html = viewMe();
    else if (target === 'account') html = viewAccount();
    else if (target === 'backup') html = viewBackup();
  } catch (e) { html = ''; }
  return html || prevPageHtmlByView[state.view] || '';
}
function swipeCleanup() {
  var st = swipeState;
  clearTimeout(st.timer);
  st.timer = 0;
  var host = pageHostEl();
  if (st.underlay && st.underlay.parentNode) st.underlay.parentNode.removeChild(st.underlay);
  st.underlay = null;
  if (st.layer) resetLayerStyles(st.layer);
  st.layer = null;
  st.tracking = false;
  st.active = false;
  st.ending = false;
  st.dx = 0;
  document.documentElement.classList.remove('page-transitioning');
  if (host) host.classList.remove('is-transitioning');
  // 保险：只保留当前 active 层
  var activeLayer = host ? (host.querySelector(':scope > .page-layer.is-active') || pageLayers(host)[0] || null) : null;
  prunePageLayers(activeLayer ? [activeLayer] : []);
}
function abortSwipeGesture() {
  swipeCleanup();
}
function beginSwipe() {
  var st = swipeState;
  var host = pageHostEl();
  if (!host || transState.active || st.underlay || isNavLocked()) return false;
  var layers = pageLayers(host);
  var layer = host.querySelector(':scope > .page-layer.is-active') || layers[0];
  if (!layer) return false;
  // 只允许从单层开始：多余层先清理
  if (layers.length !== 1) prunePageLayers([layer]);
  pressFxCancel();
  st.layer = layer;
  document.documentElement.classList.add('page-transitioning');
  host.classList.add('is-transitioning');
  layer.classList.add('page-moving', 'swiping');
  layer.style.transition = 'none';
  layer.style.willChange = 'transform';
  layer.style.opacity = '1';
  var target = swipeTargetView();
  var u = document.createElement('section');
  u.className = 'page-layer swipe-underlay';
  u.setAttribute('data-view', target || 'home');
  var ua = document.createElement('main');
  ua.className = 'app';
  ua.innerHTML = swipeUnderlayHtml(target);
  var stEls = ua.querySelectorAll('.search-sticky, .select-bar, .study-top');
  for (var i = 0; i < stEls.length; i++) { stEls[i].style.position = 'static'; stEls[i].style.top = 'auto'; }
  u.appendChild(ua);
  host.appendChild(u);
  st.underlay = u;
  // 硬约束：手势期间最多 2 层
  if (pageLayers(host).length > 2) prunePageLayers([layer, u]);
  return true;
}
document.addEventListener('touchstart', function (e) {
  var st = swipeState;
  // 自愈：若上一次手势因多指/系统打断停在 active 但已不跟踪，先清理残留 underlay 与锁，避免长期两层并排、点击全失效
  if (st.active && !st.tracking) { swipeCleanup(); return; }
  if (isNavLocked()) return;
  if (e.touches.length !== 1) return;
  if (document.body.classList.contains('modal-open')) return;
  if (!swipeTargetView()) return;
  var t = e.touches[0];
  if (t.clientX > 26) return;
  st.tracking = true; st.active = false;
  st.startX = t.clientX; st.startY = t.clientY; st.dx = 0;
}, { passive: true });
document.addEventListener('touchmove', function (e) {
  var st = swipeState;
  if (!st.tracking) return;
  // 多指触摸：直接按取消处理滑回并清理，不能只把 tracking 置 false 留下 active 卡死
  if (e.touches.length !== 1) { finishSwipe(false); return; }
  var t = e.touches[0];
  var mx = t.clientX - st.startX, my = t.clientY - st.startY;
  if (!st.active) {
    if (mx > 12 && mx > Math.abs(my) * 1.3) {
      if (!beginSwipe()) { st.tracking = false; return; }
      st.active = true;
    } else if (Math.abs(my) > 16 && Math.abs(my) > mx) {
      st.tracking = false; return;
    } else {
      return;
    }
  }
  if (e.cancelable) e.preventDefault();
  var w = VIEWPORT_W || 390;
  st.dx = Math.max(0, Math.min(w, mx));
  if (st.layer) st.layer.style.transform = 'translate3d(' + st.dx + 'px,0,0)';
}, { passive: false });
function finishSwipe(allowCommit) {
  var st = swipeState;
  if (!st.tracking && !st.active) return;
  st.tracking = false;
  if (!st.active || !st.layer) { swipeCleanup(); return; }
  st.ending = true;
  var w = VIEWPORT_W || 390;
  var shouldBack = allowCommit && st.dx > Math.min(110, w * 0.3);
  // 返回与取消都使用与页面转场一致的 360ms ease-out（前快后慢、无过冲），避免闪空白
  var trans = 'transform ' + PAGE_TRANS_MS + 'ms ' + PAGE_TRANS_EASE;
  if (shouldBack) {
    var target = swipeTargetView();
    var layer = st.layer;
    layer.style.transition = trans;
    layer.style.transform = 'translate3d(' + w + 'px,0,0)';
    st.timer = setTimeout(function () {
      clearTimeout(st.timer);
      st.timer = 0;
      st.ending = false;
      if (state.view === 'study') stopStudyAudio();
      if (target && !transState.active) {
        // 先同帧移除 underlay、复位当前层并解除锁，再让 render 复用当前层切到目标页
        if (st.underlay && st.underlay.parentNode) st.underlay.parentNode.removeChild(st.underlay);
        st.underlay = null;
        resetLayerStyles(layer);
        st.layer = null; st.active = false; st.tracking = false; st.dx = 0;
        document.documentElement.classList.remove('page-transitioning');
        var host = pageHostEl();
        if (host) host.classList.remove('is-transitioning');
        suppressNextTransition = true;
        state.view = target;
        render();
      } else {
        swipeCleanup();
      }
    }, PAGE_TRANS_MS + 20);
  } else {
    st.layer.style.transition = trans;
    st.layer.style.transform = 'translate3d(0,0,0)';
    st.timer = setTimeout(function () { swipeCleanup(); }, PAGE_TRANS_MS + 20);
  }
}
document.addEventListener('touchend', function () { finishSwipe(true); }, { passive: true });
document.addEventListener('touchcancel', function () { finishSwipe(false); }, { passive: true });

/* 词库分类标签横向滚动：右侧渐隐，提示还能继续往右滑 */
function updateLibTabsFade() {
  var app = activeAppEl();
  var el = app ? app.querySelector('.lib-tabs') : null;
  if (!el) return;
  var more = (el.scrollWidth - el.scrollLeft - el.clientWidth) > 6;
  el.classList.toggle('scroll-more', more);
}
document.addEventListener('scroll', function (e) {
  if (e.target && e.target.classList && e.target.classList.contains('lib-tabs')) updateLibTabsFade();
}, true);
function switchPage(page) {
  if (TAB_ORDER[page] == null) return;
  if (isNavLocked()) return;
  if (state.view === page) return;
  if (page === 'library') loadPublicPacks();
  if (TAB_ORDER[state.view] != null) viewScrollMem[state.view] = getPageScrollY();
  state.view = page;
  state.search = '';
  pendingScrollRestore = (viewScrollMem[page] != null) ? viewScrollMem[page] : 0;
  render();
}

/* ---------- 首页词库选择器（可切换） ---------- */
function librarySelectorHtml() {
  var books = getAllBooks();
  // 选中项兜底：指向存在的词库
  if (!getBook(state.selLib)) state.selLib = BUILTIN_BOOKS[0].id;
  var cur = getBook(state.selLib);
  var st = bookStats(cur.id);
  var totalBuiltin = BUILTIN_BOOKS.reduce(function (n, b) { return n + b.words.length; }, 0);

  // 切换标签
  var tabs = books.map(function (b) {
    var active = b.id === cur.id;
    return '<button class="lib-tab' + (active ? ' active' : '') + '" data-action="select-lib" data-id="' + esc(b.id) + '"' +
      ' style="--accent-color:' + esc(b.color || '#5B8DEF') + '"' + (active ? ' aria-current="true"' : '') + '>' +
      esc(b.sub ? b.sub.toUpperCase() : 'MY') + ' <span class="lt-name">' + esc(b.name) + '</span></button>';
  }).join('');

  return '<section class="section">' +
    '<div class="section-head"><h2>选择要背的词库</h2>' +
      '<span class="sub">切换选择，查看要背的内容 · 内置共 ' + totalBuiltin + ' 词</span></div>' +
    '<div class="lib-switch glass" style="--accent-color:' + esc(cur.color || '#5B8DEF') + '">' +
      '<div class="lib-tabs" role="tablist">' + tabs + '</div>' +
      '<div class="lib-stage"><div class="lib-body" role="tabpanel">' + libBodyInnerHtml(cur) + '</div></div>' +
    '</div>' +
  '</section>';
}

/* 词库面板内容（可单独替换，用于轮盘切换动画） */
function libBodyInnerHtml(cur) {
  var st = bookStats(cur.id);
  var previewWords = cur.words.slice(0, 12).map(function (w) {
    return '<div class="lp-word"><b>' + esc(w.word) + '</b>' +
      (w.phonetic ? '<i>' + esc(w.phonetic) + '</i>' : '') +
      '<span>' + esc(w.meaning || '') + '</span></div>';
  }).join('');
  return '' +
    '<div class="lib-meta">' +
      '<div class="book-icon">' + esc(cur.sub ? cur.sub.slice(0, 2) : 'MY') + '</div>' +
      '<div class="lib-meta-text">' +
        '<h3>' + esc(cur.name) + '</h3>' +
        '<p>' + esc(cur.sub || '自建词库') + ' · 共 ' + st.total + ' 词 · 待背 ' + st.pending + ' · 已掌握 ' + st.mastered + '（' + st.pct + '%）</p>' +
        '<div class="progress-track"><i style="width:' + st.pct + '%"></i></div>' +
      '</div>' +
    '</div>' +
    '<div class="lib-preview">' +
      '<div class="lp-head"><span>词表预览</span><span>展示前 ' + Math.min(12, st.total) + ' 词 · 共 ' + st.total + ' 词</span></div>' +
      '<div class="lp-grid">' + (previewWords || '<div class="empty">该词库还没有单词</div>') + '</div>' +
    '</div>' +
    '<div class="lib-actions">' +
      '<button class="btn primary" data-action="study" data-book="' + esc(cur.id) + '" data-mode="due">开始背诵</button>' +
      '<button class="btn" data-action="study" data-book="' + esc(cur.id) + '" data-mode="scheduled">计划复习 · ' + dueItems(cur.id, 'scheduled').length + '</button>' +
      '<button class="btn" data-action="open-book" data-id="' + esc(cur.id) + '">进入词库</button>' +
      '<button class="btn" data-action="download-book" data-id="' + esc(cur.id) + '">↓ 下载此词库</button>' +
      '<button class="btn sm ghost" data-action="download-all">下载全部</button>' +
    '</div>';
}

/* 切换词库：双面板交叉轮盘动画，全程有内容覆盖，不闪白、不重建整页 */
var libSwitchBusy = false;
function switchLib(id) {
  if (!getBook(id) || id === state.selLib || libSwitchBusy) return;
  var stage = $('.lib-stage');
  var oldBody = $('.lib-body', stage || document);
  if (!stage || !oldBody) return;

  var books = getAllBooks();
  var oldIdx = -1, newIdx = -1;
  books.forEach(function (b, i) {
    if (b.id === state.selLib) oldIdx = i;
    if (b.id === id) newIdx = i;
  });
  var next = newIdx > oldIdx;
  state.selLib = id;
  lsSet(KEYS.selLib, id);

  $$('.lib-tab').forEach(function (btn) {
    var on = btn.getAttribute('data-id') === id;
    btn.classList.toggle('active', on);
    if (on) btn.setAttribute('aria-current', 'true');
    else btn.removeAttribute('aria-current');
  });
  var activeTab = $('.lib-tab.active');
  if (activeTab && activeTab.scrollIntoView) {
    try { activeTab.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' }); } catch (e) {}
  }
  var sw = $('.lib-switch');
  if (sw) sw.style.setProperty('--accent-color', getBook(id).color || '#5B8DEF');

  // 固定舞台高度，放入新面板，两块面板叠放交叉滚动
  stage.style.height = oldBody.offsetHeight + 'px';
  stage.classList.add('is-switching');
  var newBody = document.createElement('div');
  newBody.className = 'lib-body';
  newBody.setAttribute('role', 'tabpanel');
  newBody.innerHTML = libBodyInnerHtml(getBook(id));
  stage.appendChild(newBody);

  oldBody.classList.add(next ? 'wheel-out-left' : 'wheel-out-right');
  newBody.classList.add(next ? 'wheel-in-right' : 'wheel-in-left');
  libSwitchBusy = true;
  setTimeout(function () {
    if (oldBody.parentNode) oldBody.parentNode.removeChild(oldBody);
    newBody.classList.remove('wheel-in-right', 'wheel-in-left');
    stage.classList.remove('is-switching');
    stage.style.height = '';
    libSwitchBusy = false;
  }, 480);
}

/* ---------- 首页 ---------- */
function viewHome() {
  var mastered = totalMastered(), streak = calcStreak();
  var totalBuiltin = BUILTIN_BOOKS.reduce(function (n, b) { return n + bookWordCount(b); }, 0);
  // 口径统一：待背诵 = 内置待背 + 自建待背；自建词数 = 所有自建词本总词数之和（按词本累计，跨本不去重）
  var builtinDue = BUILTIN_BOOKS.reduce(function (n, b) { return n + bookPendingCount(b); }, 0);
  var customDue = state.customBooks.reduce(function (n, b) { return n + bookPendingCount(b); }, 0);
  var due = builtinDue + customDue;
  var customTotal = state.customBooks.reduce(function (n, b) { return n + bookWordCount(b); }, 0);
  var customBooksCount = state.customBooks.length;
  var dueNote = customBooksCount ? '（内置待背 ' + builtinDue + ' + 自建待背 ' + customDue + '）' : '（内置待背 ' + builtinDue + '）';
  var customHtml = state.customBooks.map(bookCardHtml).join('') ||
    '<div class="empty home-empty">还没有单词本，点击右上角「新建单词本」开始</div>';

  var installTip = '';
  if (!isAppEnv() && !lsGet('spell_install_dismissed', false)) {
    var pf = detectPlatform();
    if (pf === 'ios' || pf === 'harmony' || pf === 'android') {
      var tipTxt = pf === 'ios' ? '添加到主屏幕，像 App 一样全屏使用' : (pf === 'harmony' ? '把词宇添加到桌面，打开更方便' : '安装到桌面，离线也能背单词');
      if (isWeChatBrowser()) tipTxt = '在浏览器打开后，可添加到桌面像 App 一样使用';
      installTip = '<div class="install-tip" data-action="install-app">' +
        '<span class="it-ico">↓</span><span class="it-text">' + tipTxt + '</span>' +
        '<span class="it-go">查看步骤</span>' +
        '<button class="it-close" data-action="dismiss-install-tip" aria-label="不再提示">×</button></div>';
    }
  }
  return '' +
  installTip +
  '<section class="section home-books">' +
    '<div class="section-head">' +
      '<div><h2>我的单词本</h2><span class="sub">' +
        '<span class="sub-line">待背诵 ' + due + dueNote + '</span>' +
        '<span class="sub-line">已掌握 ' + mastered + ' · 连续 ' + streak + ' 天</span>' +
        (customBooksCount ? '<span class="sub-line">自建 ' + customBooksCount + ' 本共 ' + customTotal + ' 词（按词本累计）</span>' : '') +
      '</span></div>' +
      '<button class="btn sm primary" data-action="create-book">＋ 新建单词本</button>' +
    '</div>' +
    '<div class="book-grid">' + customHtml + '</div>' +
  '</section>' +

  librarySelectorHtml();
}

/* ---------- 第二页：词库中心（完整词库数据中心 + 公开词库） ---------- */
function dataLinkHtml() {
  var totalBuiltin = BUILTIN_BOOKS.reduce(function (n, b) { return n + b.words.length; }, 0);
  return '<section class="section">' +
    '<div class="data-link glass" data-action="open-packs">' +
      '<div class="dl-icon">📦</div>' +
      '<div class="dl-text"><h2>完整词库数据中心</h2>' +
        '<p>勾选需要的完整词库包，下载后自动并入对应词库并补全音标词性 · 已收录 <b>' + totalBuiltin + '</b> 词</p></div>' +
      '<button class="btn primary">获取完整词库 →</button>' +
    '</div>' +
  '</section>';
}
var pubDownloadState = {};
function publicBookCardHtml(pb) {
  var imported = state.customBooks.some(function (b) { return b.id === 'pub_' + pb.id; });
  var st = imported ? null : pubDownloadState[pb.id];
  var busy = !!(st && st.status === 'downloading');
  var failed = !!(st && st.status === 'error');
  var actions;
  if (imported) {
    actions = '<button class="btn sm primary" data-action="study-public" data-pid="' + esc(pb.id) + '">开始背诵</button>' +
      '<button class="btn sm ghost" data-action="go-book" data-id="pub_' + esc(pb.id) + '">查看词本</button>' +
      '<span class="pub-done">已下载到本地</span>';
  } else if (busy) {
    actions = '<button class="btn sm primary pub-busy" disabled><i class="pub-spin"></i>' +
        (st.phase === 'build' ? '正在写入本地…' : '正在下载…') + '</button>' +
      '<span class="pub-note">正在从开源仓库获取词表</span>';
  } else {
    actions = '<button class="btn sm primary" data-action="import-public-study" data-pid="' + esc(pb.id) + '">↓ 下载并背诵</button>' +
      '<button class="btn sm ghost" data-action="import-public" data-pid="' + esc(pb.id) + '">仅下载到本地</button>' +
      (failed ? '<span class="pub-note err">' + esc(st.msg || '下载失败，请重试') + '</span>' : '');
  }
  return '<div class="pub-card glass' + (busy ? ' is-busy' : '') + '" style="--accent-color:' + esc(pb.color || '#5B8DEF') + '">' +
    '<div class="pub-top">' +
      '<div class="book-icon" style="--accent-color:' + esc(pb.color || '#5B8DEF') + '">' + esc((pb.sub || '公开').slice(0, 2)) + '</div>' +
      '<div class="pub-title"><h3>' + esc(pb.name) + '</h3>' +
        '<div class="pub-meta">' + pb.count + ' 词 · ' + esc(pb.size || '') + '</div></div>' +
    '</div>' +
    '<p class="pub-desc">' + esc(pb.desc || '') + '</p>' +
    (pb.sample ? '<div class="pub-sample">' + esc(pb.sample) + ' …</div>' : '') +
    '<details class="pub-more">' +
      '<summary>来源与协议</summary>' +
      '<div class="pub-source">来源：<a href="' + esc(pb.page || '#') + '" target="_blank" rel="noopener" data-action="open-ext" data-url="' + esc(pb.page || '') + '">' +
        esc(pb.repo || '查看来源') + ' ↗</a> · 协议：' + esc(pb.license || '见仓库') + ' · 点击下载后联网保存到本地</div>' +
    '</details>' +
    '<div class="pub-actions">' + actions + '</div>' +
  '</div>';
}
function publicBooksHtml() {
  if (typeof getPublicBooks === 'undefined') return '<div class="pub-loading">正在加载公开词库目录…</div>';
  var list = getPublicBooks();
  if (!list.length) return '<div class="empty">暂无公开词库</div>';
  return list.map(publicBookCardHtml).join('');
}
var publicPacksLoading = false, publicPacksCbs = [];
function loadPublicPacks(cb) {
  if (typeof getPublicBooks !== 'undefined') { if (cb) cb(); return; }
  if (cb) publicPacksCbs.push(cb);
  if (publicPacksLoading) return;
  publicPacksLoading = true;
  var pre = $('#publicBooks');
  if (pre && !pre.getAttribute('data-loaded')) pre.innerHTML = '<div class="pub-loading">正在加载公开词库目录…</div>';
  var sc = document.createElement('script');
  sc.src = 'publicpacks.js';
  sc.onload = function () {
    publicPacksLoading = false;
    var el = $('#publicBooks');
    if (el) { el.innerHTML = publicBooksHtml(); el.setAttribute('data-loaded', '1'); }
    var cbs = publicPacksCbs.slice(); publicPacksCbs = [];
    cbs.forEach(function (fn) { try { fn(); } catch (e) {} });
  };
  sc.onerror = function () {
    publicPacksLoading = false;
    var el = $('#publicBooks');
    if (el) el.innerHTML = '<div class="pub-loading">公开词库目录加载失败，请检查网络后重试</div>';
    toast('公开词库目录加载失败');
  };
  document.head.appendChild(sc);
}
function refreshPublicBooks() {
  var el = $('#publicBooks');
  if (el) el.innerHTML = publicBooksHtml();
}
function viewLibrary() {
  return '' +
  '<section class="section lib-page">' +
    '<div class="section-head"><div><h2>词库</h2><span class="sub">完整词库数据中心 · 公开词库按需下载</span></div></div>' +
    dataLinkHtml() +
    '<div class="section-head pub-head"><div><h2>公开词库</h2>' +
      '<span class="sub">仅接入开源词库链接，不内置词条；选择后联网下载，保存到本地即可离线背诵</span></div></div>' +
    '<div id="publicBooks" class="pub-grid">' + publicBooksHtml() + '</div>' +
  '</section>';
}
function findPublicBook(pid) {
  if (typeof getPublicBooks === 'undefined') return null;
  return getPublicBooks().filter(function (p) { return p.id === pid; })[0] || null;
}
/* 解析开源词表（每行：单词\t释义），按单词去重，保持原始顺序 */
function parsePublicWords(raw) {
  var seen = {}, out = [];
  String(raw || '').replace(/\r/g, '').split('\n').forEach(function (l) {
    var p = l.split('\t');
    var w = (p[0] || '').trim();
    if (!w) return;
    var key = w.toLowerCase();
    if (seen[key]) return;
    seen[key] = 1;
    out.push({ word: w, meaning: (p[1] || '').trim() || '（暂无释义）' });
  });
  return out;
}
function setPubState(pid, st) {
  if (st) pubDownloadState[pid] = st; else delete pubDownloadState[pid];
  refreshPublicBooks();
}
/* 依次尝试多个开源镜像地址，任一成功即返回解析后的词表 */
function fetchPublicWords(pb) {
  var urls = (pb.urls || []).slice();
  var idx = 0;
  function attempt() {
    if (idx >= urls.length) return Promise.reject(new Error('network'));
    var url = urls[idx++];
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { try { if (ctrl) ctrl.abort(); } catch (e) {} }, 20000);
    var opts = { method: 'GET' };
    if (ctrl) opts.signal = ctrl.signal;
    return fetch(url, opts).then(function (res) {
      clearTimeout(timer);
      if (!res.ok) throw new Error('http ' + res.status);
      return res.text();
    }).then(function (txt) {
      var list = parsePublicWords(txt);
      if (!list.length || list.length < 100) throw new Error('bad content');
      return list;
    }).catch(function () {
      clearTimeout(timer);
      return attempt();
    });
  }
  return attempt();
}
function importPublicBook(pid, startStudyAfter) {
  var pb = findPublicBook(pid);
  if (!pb) { loadPublicPacks(refreshPublicBooks); return; }
  var bookId = 'pub_' + pb.id;
  var existing = state.customBooks.filter(function (b) { return b.id === bookId; })[0];
  if (existing) {
    delete pubDownloadState[pid];
    if (startStudyAfter) { state.selLib = existing.id; lsSet(KEYS.selLib, existing.id); startStudy(existing.id, 'due', 'all'); }
    else { state.bookId = existing.id; state.view = 'detail'; state.search = ''; render(); }
    return;
  }
  var cur = pubDownloadState[pid];
  if (cur && cur.status === 'downloading') return;
  if (navigator.onLine === false) {
    setPubState(pid, { status: 'error', msg: '当前未联网，请连接网络后重试' });
    toast('当前未联网，无法下载词库');
    return;
  }
  haptic(10);
  setPubState(pid, { status: 'downloading', phase: 'fetch' });
  toast('正在下载「' + pb.name + '」…');
  var dictReady = loadWordDict(); // 与下载并行加载本地词典
  fetchPublicWords(pb).then(function (list) {
    setPubState(pid, { status: 'downloading', phase: 'build' });
    return Promise.resolve(dictReady).catch(function () {}).then(function () { return list; });
  }).then(function (list) {
    var words = list.map(function (w) {
      var rec = { word: w.word, phonetic: '', meaning: w.meaning, example: '', exampleTranslation: '', groupId: 'g_default' };
      try { enrichWordRecord(rec); } catch (e) {}
      return rec;
    });
    var book = {
      id: bookId, name: pb.name, sub: '公开词库', desc: pb.desc || '来自公开词库',
      color: pb.color || '#5B8DEF', words: words,
      groups: [{ id: 'g_default', name: '默认分组' }],
      source: pb.source || '', sourceUrl: pb.page || '',
      createdAt: Date.now(), builtin: false
    };
    state.customBooks.push(book);
    if (!lsSet(KEYS.custom, state.customBooks)) {
      state.customBooks.pop();
      setPubState(pid, { status: 'error', msg: '本地存储空间不足，请清理后重试' });
      toast('本地存储空间不足，未能保存词库');
      return;
    }
    scheduleClassify(book.id, words);
    setPubState(pid, null);
    haptic([12, 30, 18]);
    if (startStudyAfter) {
      state.selLib = book.id; lsSet(KEYS.selLib, book.id);
      startStudy(book.id, 'due', 'all');
      toast('已下载「' + pb.name + '」共 ' + words.length + ' 词');
    } else {
      state.bookId = book.id; state.view = 'detail'; state.search = '';
      render();
      toast('已下载「' + pb.name + '」到我的单词本');
    }
  }).catch(function () {
    setPubState(pid, { status: 'error', msg: '下载失败，请检查网络后重试' });
    toast('「' + pb.name + '」下载失败，请检查网络后重试');
  });
}
function bookCardHtml(b) {
  var st = bookStats(b.id);
  return '<div class="book-card" data-action="open-book" data-id="' + esc(b.id) + '" style="--accent-color:' + esc(b.color || '#5B8DEF') + '">' +
    '<button type="button" class="card-more" data-action="book-more" data-id="' + esc(b.id) + '" aria-label="更多操作">···</button>' +
    '<div class="book-icon">' + esc(b.sub ? b.sub.slice(0, 2) : 'MY') + '</div>' +
    '<h3>' + esc(b.name) + '</h3>' +
    '<div class="sub">' + esc(b.sub || '自建词库') + ' · 共 ' + st.total + ' 词 · 待背 ' + st.pending + '</div>' +
    '<div class="desc">' + esc(b.desc || '我的自定义词库') + '</div>' +
    '<div class="progress-track"><i style="width:' + st.pct + '%"></i></div>' +
    '<div class="pct"><span>已掌握 ' + st.mastered + ' / ' + st.total + '</span><span>' + st.pct + '%</span></div>' +
    (b.builtin ? '' : '<div class="card-admin"><button class="mini-btn" data-action="edit-book" data-id="' + esc(b.id) + '">✎ 编辑</button></div>') +
  '</div>';
}

/* ---------- 详情页 ---------- */
function viewDetail() {
  var b = getBook(state.bookId);
  if (!b) { state.view = 'home'; return viewHome(); }
  var st = bookStats(b.id);
  var custom = !b.builtin;
  var curGroup = getCurrentGroup(b.id);
  var pendingAll = bookPendingCount(b);
  var pendingScope = bookPendingCount(b, curGroup);
  return '' +
  '<section class="detail-head glass" style="--accent-color:' + esc(b.color || '#5B8DEF') + '">' +
    '<button class="back-btn" data-action="go-home">← 词库</button>' +
    '<div class="detail-title">' +
      '<h1>' + esc(b.name) + '</h1>' +
      '<p>' + esc(b.sub || '自建词库') + ' · 共 ' + st.total + ' 个单词 · 待背 ' + pendingAll + (curGroup !== 'all' ? ' · 当前分组待背 ' + pendingScope : '') + (custom ? ' · 可编辑' : '') + ' · 智能混合背诵</p>' +
      (custom ? '<div class="detail-admin"><button class="btn sm" data-action="edit-book">✎ 编辑词本</button><button class="btn sm danger" data-action="delete-book">删除词本</button></div>' : '') +
    '</div>' +
    '<div class="detail-actions" style="--accent:' + esc(b.color || '#5b8def') + '">' +
      '<button class="btn primary" data-action="study" data-mode="due">开始背诵' + (pendingScope ? ' · 待背 ' + pendingScope : '') + '</button>' +
      '<button class="btn" data-action="study" data-mode="scheduled">计划复习 · ' + dueItems(b.id, 'scheduled', curGroup).length + '</button>' +
      '<button class="btn" data-action="study" data-mode="review">随时复习</button>' +
      '<button class="btn" data-action="download-book">↓ 下载词表</button>' +
      (custom ? '<button class="btn" data-action="import-words">' + ICONS.upload + ' 导入单词</button>' : '') +
    '</div>' +
  '</section>' +

  (custom ? '' :
    '<div class="search-sticky" id="searchSticky">' +
      '<span class="search-ico">⌕</span>' +
      '<input id="searchInput" class="search-input" type="search" inputmode="search" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="搜索 ' + esc(b.name) + ' 的单词 / 释义" value="' + esc(state.search) + '" />' +
      '<button class="search-clear' + (state.search.trim() ? '' : ' hidden') + '" data-action="clear-search" id="searchClear" aria-label="清空搜索">×</button>' +
      '<span class="search-count" id="searchCount"></span>' +
    '</div>') +

  '<div class="stats-row">' +
    '<div class="stat-box"><div class="n">' + st.new + '</div><div class="l">未学习</div></div>' +
    '<div class="stat-box"><div class="n">' + st.learning + '</div><div class="l">学习中</div></div>' +
    '<div class="stat-box"><div class="n">' + st.review + '</div><div class="l">复习中</div></div>' +
    '<div class="stat-box"><div class="n">' + st.mastered + '</div><div class="l">已掌握</div></div>' +
  '</div>' +

  (custom ? dictStatusPanelHtml(b) : '') +
  (custom ? groupsPanelHtml(b, curGroup) : '') +

  (custom ?
    '<section class="panel">' +
      '<div class="panel-head">' +
        '<h2>单词列表' + (curGroup !== 'all' ? ' · ' + esc((groupOf(b, curGroup) || {}).name || '') : '') + '</h2>' +
        '<button class="btn sm select-entry" data-action="start-select">多选</button>' +
        '<button class="btn sm" data-action="add-word">＋ 添加单词</button>' +
        '<input id="searchInput" class="search-input" type="search" inputmode="search" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="搜索单词 / 释义" value="' + esc(state.search) + '" />' +
      '</div>' +
      '<div class="select-bar hidden" id="selectBar">' +
        '<label class="select-all"><input type="checkbox" id="selectAllChk" /><span>全选</span></label>' +
        '<span class="select-count" id="selectCount">已选 0 词</span>' +
        '<div class="select-ops">' +
          '<button class="btn sm primary" id="moveSelBtn" data-action="move-selected-groups">移动到分组</button>' +
          '<button class="btn sm danger" id="delSelBtn" data-action="delete-selected-words">删除</button>' +
          '<button class="btn sm ghost" data-action="exit-select">完成</button>' +
        '</div>' +
      '</div>' +
      '<div id="wordList" class="word-list">' + wordListHtml(b) + '</div>' +
    '</section>'
    :
    '<section class="panel list-panel">' +
      '<div class="panel-head"><h2>全部单词</h2><span class="sub">按顺序逐个陈列 · 共 ' + b.words.length + ' 词</span></div>' +
      '<div id="wordList" class="word-list">' + wordListHtml(b) + '</div>' +
    '</section>'
  ) +

  (custom ? '<div style="text-align:right;margin-top:18px"><button class="btn sm danger" data-action="delete-book">删除此单词本</button></div>' : '');
}
function groupsPanelHtml(b, cur) {
  var rows = '<div class="group-item' + (cur === 'all' ? ' active' : '') + '" data-action="select-group" data-group="all">' +
    '<span class="gi-icon all">全</span><span class="gi-name">全部单词</span><span class="gi-count">共 ' + b.words.length + ' 词 · 待背 ' + bookPendingCount(b) + '</span>' +
    '<button class="btn sm primary gi-study" data-action="study-group" data-group="all">背诵</button></div>';
  (b.groups || []).forEach(function (g) {
    var gCount = wordsInGroup(b, g.id).length;
    rows += '<div class="group-item' + (cur === g.id ? ' active' : '') + '" data-action="select-group" data-group="' + esc(g.id) + '">' +
      '<span class="gi-icon">' + esc(String(g.name).slice(0, 1)) + '</span>' +
      '<span class="gi-name">' + esc(g.name) + '</span><span class="gi-count">共 ' + gCount + ' 词 · 待背 ' + bookPendingCount(b, g.id) + '</span>' +
      '<button class="btn sm gi-study" data-action="study-group" data-group="' + esc(g.id) + '">背诵</button></div>';
  });
  return '<section class="panel groups-panel">' +
    '<div class="panel-head"><h2>分组背诵</h2><span class="sub">可背整本，也可只背某个分组</span>' +
      (b.builtin ? '' : '<button class="btn sm" data-action="manage-groups">管理分组</button>') + '</div>' +
    '<div class="group-list">' + rows + '</div></section>';
}
function groupOptionsHtml(b, current) {
  return (b.groups || []).map(function (g) {
    return '<option value="' + esc(g.id) + '"' + (g.id === current ? ' selected' : '') + '>' + esc(g.name) + '</option>';
  }).join('');
}
/* 安卓 App 内：下载词库文件链接也走原生保存到「下载」目录 */
document.addEventListener('click', function (e) {
  if (!(window.CiyuApp && window.CiyuApp.saveFile)) return;
  var a = e.target && e.target.closest ? e.target.closest('a[download]') : null;
  if (!a) return;
  e.preventDefault();
  var href = a.getAttribute('href');
  var name = a.getAttribute('download') || '词宇下载.txt';
  fetch(href).then(function (r) { return r.text(); }).then(function (txt) {
    window.CiyuApp.saveFile(name, txt);
  }).catch(function () { toast('下载失败，请重试'); });
});
function downloadText(filename, text, noBom) {
  if (window.CiyuApp && window.CiyuApp.saveFile) {
    try { window.CiyuApp.saveFile(filename, noBom ? text : '\ufeff' + text); return; } catch (e) {}
  }
  var blob = new Blob([noBom ? text : '\ufeff' + text], { type: noBom ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}
function bookToText(b) {
  return b.words.map(function (w) {
    return [w.word, w.phonetic || '', w.meaning || '', w.example || '', w.exampleTranslation || ''].join('|');
  }).join('\n');
}
function downloadBook(bookId) {
  var b = getBook(bookId);
  if (!b) return;
  downloadText(b.name + '-' + b.words.length + '词.txt', bookToText(b));
  haptic([10, 30, 10]);
  toast('已下载「' + b.name + '」词表');
}
function downloadAll() {
  var text = BUILTIN_BOOKS.map(function (b) {
    return '【' + b.name + ' · ' + b.words.length + ' 词】\n' + bookToText(b);
  }).join('\n\n');
  downloadText('词宇内置词库合集.txt', text);
  haptic([10, 30, 10]);
  toast('已下载全部内置词库');
}

function packsModal() {
  var rows = FULL_PACKS.map(function (p) {
    var applied = !!state.appliedPacks[p.bookId];
    return '<label class="pack-row' + (applied ? ' done' : '') + '">' +
      '<input type="checkbox" class="pack-check" value="' + esc(p.bookId) + '"' + (applied ? ' disabled' : '') + ' />' +
      '<span class="pack-icon">' + esc(p.bookId.toUpperCase().replace('TEM', '专').replace('CET', '')) + '</span>' +
      '<span class="pack-info"><b>' + esc(p.name) + '</b><small>' + esc(p.desc) + ' · ' + p.words.length + ' 词</small></span>' +
      '<span class="pack-status">' + (applied ? '已并入 ✓' : '可获取') + '</span></label>';
  }).join('');
  var dlLinks = DOWNLOAD_FILES.map(function (f) {
    var href = encodeURI('downloads/' + f.file);
    return '<a class="dl-file' + (f.id === 'all' ? ' all' : '') + '" href="' + href + '" download="' + esc(f.file) + '">' +
      '<b>' + esc(f.name) + '</b><span>' + f.count + ' 词 · 含音标词性</span></a>';
  }).join('');
  openModal(modalHead('完整词库数据中心', '勾选需要的词库包，获取后词条会连同音标、词性一起并入词库；也可以直接下载完整词库文件。') +
    '<div class="pack-list">' + rows + '</div>' +
    '<label class="switch-line"><input type="checkbox" id="alsoDownload" checked /><span>同时下载词表文件到本机</span></label>' +
    '<div class="dl-direct"><div class="dl-direct-title">直接下载完整词库文件</div><div class="dl-file-grid">' + dlLinks + '</div></div>' +
    '<div class="modal-actions"><button class="btn ghost" data-action="close-modal">取消</button>' +
    '<button class="btn primary" data-action="apply-packs">获取并并入</button></div>');
}
function applyPacks() {
  var btn = $('.modal [data-action="apply-packs"]');
  if (btn && btn.disabled) return;
  var ids = $$('.pack-check:checked').map(function (el) { return el.value; })
    .filter(function (id) { return !state.appliedPacks[id]; });
  if (!ids.length) { toast('请选择要获取的词库包'); return; }
  var alsoDl = !!($('#alsoDownload') && $('#alsoDownload').checked);
  if (btn) { btn.disabled = true; btn.textContent = '正在准备完整词库…'; }
  var proceed = function () {
    var dlParts = [], total = 0;
    ids.forEach(function (id) {
      var pack = FULL_PACKS.filter(function (p) { return p.bookId === id; })[0];
      var added = mergePack(id, pack);
      total += added;
      state.appliedPacks[id] = true;
      if (alsoDl) {
        var b = getBook(id);
        if (b) dlParts.push('【' + b.name + '完整版 · ' + b.words.length + ' 词】\n' + bookToText(b));
      }
    });
    lsSet(KEYS.fullPacks, state.appliedPacks);
    if (alsoDl) downloadText('词宇完整词库包.txt', dlParts.join('\n\n'));
    closeModal();
    render();
    haptic([15, 40, 15, 40, 25]);
    toast(alsoDl ? '已下载并并入 ' + total + ' 个单词' : '已并入 ' + total + ' 个单词');
  };
  // 先加载本地词典，把完整词库包里的音标 / 词性一并补全
  loadWordDict().then(proceed).catch(proceed);
}

function haptic(pattern) { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {} }
/* 单次触感反馈：App 壳优先（原生 Vibrator），网页用 vibrate 兜底 */
function hapticOnce(ms) {
  ms = ms || 16;
  try {
    if (window.CiyuApp && window.CiyuApp.haptic) { window.CiyuApp.haptic(ms); return; }
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch (e) {}
}
function attachTilt() {
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return;
  var app = activeAppEl();
  if (!app) return;
  $$('.book-card, .flashcard', app).forEach(function (card) {
    card.addEventListener('mousemove', function (e) {
      var r = card.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      card.style.setProperty('--ry', ((px - 0.5) * 9).toFixed(2) + 'deg');
      card.style.setProperty('--rx', ((0.5 - py) * 9).toFixed(2) + 'deg');
      card.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
      card.style.setProperty('--my', (py * 100).toFixed(1) + '%');
    });
    card.addEventListener('mouseleave', function () {
      card.style.setProperty('--ry', '0deg');
      card.style.setProperty('--rx', '0deg');
    });
  });
}
function flyOut(known) {
  var card = $('.flashcard');
  if (!card) return;
  var r = card.getBoundingClientRect();
  var ghost = card.cloneNode(true);
  ghost.classList.remove('flashcard');
  ghost.classList.add('fly-ghost', known ? 'fly-yes' : 'fly-no');
  ghost.style.cssText = 'position:fixed;left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;margin:0;z-index:95;pointer-events:none;';
  document.body.appendChild(ghost);
  requestAnimationFrame(function () { ghost.classList.add('go'); });
  setTimeout(function () { if (ghost.parentNode) ghost.parentNode.removeChild(ghost); }, 560);
}

function filteredWords(b) {
  var q = state.search.trim().toLowerCase();
  var gid = getCurrentGroup(b.id);
  return b.words.filter(function (w) {
    if (gid !== 'all' && w.groupId !== gid) return false;
    if (!q) return true;
    return (w.word + ' ' + w.meaning + ' ' + (w.example || '')).toLowerCase().indexOf(q) >= 0;
  });
}
function groupPickBtnHtml(b, w) {
  var g = groupOf(b, w.groupId) || (b.groups && b.groups[0]) || null;
  var name = g ? g.name : '默认分组';
  return '<button type="button" class="group-pick" data-action="open-group-pick" data-key="' + esc(wordKey(w)) + '" data-gid="' + esc(g ? g.id : '') + '" aria-haspopup="listbox">' +
    '<span class="gp-dot"></span><span class="gp-label">' + esc(name) + '</span><span class="gp-caret">▾</span></button>';
}
var groupPickOpenKey = null;
function closeGroupPick() {
  var menu = $('#groupPickMenu');
  if (menu && menu.parentNode) menu.parentNode.removeChild(menu);
  groupPickOpenKey = null;
  $$('.group-pick.open').forEach(function (el) { el.classList.remove('open'); });
}
function openGroupPick(btn) {
  var b = getBook(state.bookId);
  if (!b || b.builtin) return;
  var key = btn.getAttribute('data-key');
  if (groupPickOpenKey === key) { closeGroupPick(); return; }
  closeGroupPick();
  var curGid = btn.getAttribute('data-gid');
  var w = b.words.filter(function (x) { return wordKey(x) === key; })[0];
  if (w) curGid = w.groupId;
  var opts = (b.groups || []).map(function (g) {
    var on = g.id === curGid;
    return '<button type="button" class="group-pick-opt' + (on ? ' current' : '') + '" role="option" data-action="pick-word-group" data-key="' + esc(key) + '" data-gid="' + esc(g.id) + '">' +
      '<span class="gp-check">' + (on ? '✓' : '') + '</span>' +
      '<span class="gp-opt-name">' + esc(g.name) + '</span>' +
      '<span class="gp-opt-count">' + wordsInGroup(b, g.id).length + '</span></button>';
  }).join('');
  var menu = document.createElement('div');
  menu.className = 'group-pick-menu';
  menu.id = 'groupPickMenu';
  menu.setAttribute('role', 'listbox');
  menu.innerHTML = opts;
  document.body.appendChild(menu);
  var r = btn.getBoundingClientRect();
  var mw = menu.offsetWidth, mh = menu.offsetHeight;
  var vh = window.innerHeight, vw = window.innerWidth;
  var left = Math.max(8, Math.min(r.left, vw - mw - 8));
  var top = r.bottom + 6;
  if (top + mh > vh - 8 && r.top - mh - 6 > 8) top = r.top - mh - 6;
  menu.style.left = Math.round(left) + 'px';
  menu.style.top = Math.round(top) + 'px';
  btn.classList.add('open');
  groupPickOpenKey = key;
}
function pickWordGroup(key, gid) {
  var b = getBook(state.bookId);
  if (!b || !key || !gid) { closeGroupPick(); return; }
  var changed = false;
  b.words.forEach(function (w) { if (wordKey(w) === key && w.groupId !== gid) { w.groupId = gid; changed = true; } });
  closeGroupPick();
  if (!changed) return;
  lsSet(KEYS.custom, state.customBooks);
  haptic(10);
  refreshDetailKeepListScroll();
  var gname = groupOf(b, gid);
  toast('已移入「' + (gname ? gname.name : '分组') + '」');
}
function wordRowHtml(b, w, selecting) {
  var key = wordKey(w);
  var names = { new: '未学', learning: '学习中', review: '复习中', mastered: '已掌握' };
  if (selecting) {
    var on = !!(state.selectedKeys && state.selectedKeys[key]);
    return '<div class="word-row selectable' + (on ? ' selected' : '') + '" data-action="toggle-select" data-key="' + esc(key) + '">' +
      '<span class="row-check">✓</span>' +
      '<div class="w">' + esc(w.word) + (w.phonetic ? '<span class="ph-in">' + esc(w.phonetic) + '</span>' : '') + '</div>' +
      '<div class="mean">' + esc(displayMeaning(w)) + '</div>' +
    '</div>';
  }
  var stt = statusOf(b.id, key);
  return '<div class="word-row" data-key="' + esc(key) + '">' +
    '<div class="w">' + esc(w.word) + (b.builtin ? '' : groupPickBtnHtml(b, w)) + '</div>' +
    '<div class="ph">' + esc(w.phonetic) + '</div>' +
    '<div class="mean">' + wordMeaningHtml(w) + wordDictExtraHtml(w) + (w.example ? '<div class="ex">' + esc(w.example) + '</div>' : '') + '</div>' +
    '<div class="word-actions"><span class="badge ' + stt + '">' + (names[stt] || stt) + '</span>' +
      (b.builtin ? '' : ' <button class="edit-word" data-action="edit-word" data-key="' + esc(key) + '" title="编辑">✎</button><button class="remove-word" data-action="remove-word" data-key="' + esc(key) + '" title="移除">×</button>') +
    '</div>' +
  '</div>';
}
function wordListHtml(b) {
  var words = filteredWords(b);
  if (!words.length) return '<div class="empty">没有匹配的单词</div>';
  var searching = !!state.search.trim();
  var limit = searching ? Math.min(state.listLimit || 100, 30) : (state.listLimit || 100);
  var shown = words.slice(0, limit);
  var selecting = state.selectMode && !b.builtin;
  var rows = shown.map(function (w) { return wordRowHtml(b, w, selecting); }).join('');
  if (words.length > shown.length) {
    rows += '<button class="btn sm load-more" data-action="load-more">显示更多（还有 ' + (words.length - shown.length) + ' 词）</button>';
  }
  return rows;
}
function updateSearchMeta(b) {
  var count = $('#searchCount');
  if (!count || !b) return;
  var q = state.search.trim();
  var n = filteredWords(b).length;
  count.textContent = q ? (n ? '找到 ' + n + ' 词' : '无匹配') : '共 ' + b.words.length + ' 词';
  var clr = $('#searchClear');
  if (clr) clr.classList.toggle('hidden', !q);
}
function renderWordList() {
  closeGroupPick();
  var b = getBook(state.bookId);
  var el = $('#wordList');
  if (b && el) {
    var keepTop = el.scrollTop;
    el.innerHTML = wordListHtml(b);
    el.scrollTop = state.selectMode ? keepTop : 0;
  }
  updateSearchMeta(b);
  updateSelectBar();
}
/* 详情页数字联动刷新：删除单词 / 移动分组后，标题总词数、待背数、分组计数一起更新 */
function refreshDetailKeepListScroll() {
  var list = $('#wordList');
  var top = list ? list.scrollTop : 0;
  render(true);
  var list2 = $('#wordList');
  if (list2) list2.scrollTop = top;
}
/* ---------- 单词多选 / 批量分组 ---------- */
function selectedKeysInBook(b) {
  var keys = state.selectedKeys || {}, out = [];
  if (!b) return out;
  b.words.forEach(function (w) { var k = wordKey(w); if (keys[k]) out.push(k); });
  return out;
}
function updateSelectBar() {
  var bar = $('#selectBar');
  var b = getBook(state.bookId);
  if (!bar) return;
  bar.classList.toggle('hidden', !state.selectMode);
  if (!state.selectMode) return;
  if (!b) return;
  var keys = state.selectedKeys || {};
  var total = selectedKeysInBook(b).length;
  var filtered = filteredWords(b);
  var allSel = filtered.length > 0 && filtered.every(function (w) { return keys[wordKey(w)]; });
  var someSel = filtered.some(function (w) { return keys[wordKey(w)]; });
  var chk = $('#selectAllChk');
  if (chk) { chk.checked = allSel; chk.indeterminate = !allSel && someSel; }
  var cnt = $('#selectCount');
  if (cnt) cnt.textContent = '已选 ' + total + ' 词';
  var mv = $('#moveSelBtn');
  if (mv) mv.disabled = total === 0;
  var dv = $('#delSelBtn');
  if (dv) dv.disabled = total === 0;
}
function enterSelectMode(key) {
  var b = getBook(state.bookId);
  if (!b || b.builtin) return;
  state.selectMode = true;
  state.selectedKeys = {};
  if (key) state.selectedKeys[key] = 1;
  haptic([12, 30, 12]);
  renderWordList();
}
function exitSelectMode() {
  state.selectMode = false;
  state.selectedKeys = {};
  renderWordList();
}
function toggleSelectKey(key, rowEl) {
  if (!state.selectMode || !key) return;
  if (!state.selectedKeys) state.selectedKeys = {};
  if (state.selectedKeys[key]) delete state.selectedKeys[key];
  else state.selectedKeys[key] = 1;
  if (rowEl) rowEl.classList.toggle('selected', !!state.selectedKeys[key]);
  haptic(8);
  updateSelectBar();
}
function toggleSelectAll(checked) {
  var b = getBook(state.bookId);
  if (!b) return;
  if (!state.selectedKeys) state.selectedKeys = {};
  var filtered = filteredWords(b);
  filtered.forEach(function (w) {
    var k = wordKey(w);
    if (checked) state.selectedKeys[k] = 1;
    else delete state.selectedKeys[k];
  });
  haptic(10);
  renderWordList();
}
function deleteWordModal(key) {
  var b = getBook(state.bookId);
  if (!b || b.builtin) return;
  var w = b.words.filter(function (x) { return wordKey(x) === key; })[0];
  if (!w) return;
  pendingDeleteWordKey = key;
  openSheet(
    '<div class="sheet-title">删除单词</div>' +
    '<div class="sheet-sub">将删除「' + esc(w.word) + '」及其学习进度，删除后无法恢复。</div>' +
    '<div class="sheet-actions">' +
      '<button class="sheet-btn danger" data-action="confirm-delete-word">确认删除</button>' +
    '</div>' +
    '<button class="sheet-btn cancel" data-action="close-modal">取消</button>');
}
function deleteSelectedModal() {
  var b = getBook(state.bookId);
  if (!b || b.builtin) return;
  var keys = selectedKeysInBook(b);
  if (!keys.length) { toast('请先选择要删除的单词'); return; }
  pendingDeleteKeys = keys.slice();
  openSheet(
    '<div class="sheet-title">删除所选单词</div>' +
    '<div class="sheet-sub">将删除选中的 ' + keys.length + ' 个单词及其学习进度，删除后无法恢复。</div>' +
    '<div class="sheet-actions">' +
      '<button class="sheet-btn danger" data-action="confirm-delete-selected">确认删除（' + keys.length + ' 词）</button>' +
    '</div>' +
    '<button class="sheet-btn cancel" data-action="close-modal">取消</button>');
}
function moveSelectedModal() {
  var b = getBook(state.bookId);
  if (!b || b.builtin) return;
  var keys = selectedKeysInBook(b);
  if (!keys.length) { toast('请先选择要分组的单词'); return; }
  var cur = getCurrentGroup(b.id);
  if (!state.moveTargetGid || !groupOf(b, state.moveTargetGid)) {
    state.moveTargetGid = (cur !== 'all' && groupOf(b, cur)) ? cur : ((b.groups && b.groups[0] && b.groups[0].id) || 'g_default');
  }
  var target = state.moveTargetGid;
  var opts = (b.groups || []).map(function (g) {
    return '<button type="button" class="move-group-opt' + (g.id === target ? ' selected' : '') + '" data-action="pick-move-group" data-gid="' + esc(g.id) + '">' +
      '<span class="mg-radio"></span>' +
      '<span class="mg-radio-name">' + esc(g.name) + '</span>' +
      '<span class="mg-radio-count">' + wordsInGroup(b, g.id).length + ' 词</span></button>';
  }).join('');
  openModal(modalHead('移动到分组', '将选中的 ' + keys.length + ' 个单词移入指定分组；也可以新建一个分组。') +
    '<div class="move-group-list">' + opts + '</div>' +
    '<div class="field" style="margin-top:14px"><label>或新建分组</label>' +
      '<input id="moveNewGroup" placeholder="例如：高频真题词" maxlength="20" /></div>' +
    '<div class="modal-actions"><button class="btn ghost" data-action="close-modal">取消</button>' +
    '<button class="btn primary" data-action="confirm-move-group">移动 ' + keys.length + ' 词</button></div>');
}

/* ---------- 背诵（智能混合：看词识义 / 听音选词 / 听音默写） ---------- */
var STUDY_MODE_LABEL = { card: '看词识义', choice: '听音选词', spell: '听音默写', context: '语境默写', meaning: '看义写词' };

/* ==================== 背诵顺序模式（默认 / 日常频率 / 考试频率）与防扎堆乱序 ==================== */
var STUDY_ORDER_LABEL = { def: '默认顺序', daily: '日常频率', exam: '考试频率' };
/* 每组背诵单词数（从待背池中随机抽取），默认 10 个一组；all = 全部剩余单词 */
var STUDY_BATCH_OPTIONS = [5, 10, 15, 20, 25, 30, 'all'];
function normGroupSize(v) {
  if (v === 'all') return 'all';
  var n = parseInt(v, 10);
  return STUDY_BATCH_OPTIONS.indexOf(n) >= 0 ? n : 10;
}
function normStudyPrefs(p) {
  p = p || {};
  return {
    order: (p.order === 'daily' || p.order === 'exam') ? p.order : 'def',
    shuffle: p.shuffle !== false,
    groupSize: normGroupSize(p.groupSize),
    // 听音题目开关：false = 不推送听音选词 / 听音默写（不便听音频时使用）
    audioQuiz: p.audioQuiz !== false
  };
}
function getStudyPrefs() {
  if (!state.studyPrefs) state.studyPrefs = normStudyPrefs(lsGet(KEYS.studyPrefs, {}));
  return state.studyPrefs;
}
function saveStudyPrefs(p) {
  state.studyPrefs = normStudyPrefs(p);
  lsSet(KEYS.studyPrefs, state.studyPrefs);
  return state.studyPrefs;
}
/* ==================== 单词词频分类接口（上传单词后自动在后台分类） ====================
   本地优先：用内置的日常词频 / 真题词频索引直接分类（离线、瞬间完成）；
   在线补全：本地索引没有的单词，后台异步请求 Datamuse 词频接口补充频率，结果缓存到本地并写回单词记录（rec.cls）。
   可替换接口：window.CiyuClassify.classifyBook(bookId, words) / classify(word) / classificationOf(wordRecord) */
var WORD_CLS_CACHE_KEY = 'spell_word_cls_online_v1';
var wordClsOnlineCache = null;
var clsJobChain = Promise.resolve();
function getWordClsCache() {
  if (!wordClsOnlineCache) {
    var c = lsGet(WORD_CLS_CACHE_KEY, {});
    wordClsOnlineCache = (c && typeof c === 'object') ? c : {};
  }
  return wordClsOnlineCache;
}
function saveWordClsCache() { try { lsSet(WORD_CLS_CACHE_KEY, wordClsOnlineCache || {}); } catch (e) {} }
function clsWordOf(x) { return String(typeof x === 'string' ? x : ((x && x.word) || '')).trim().toLowerCase(); }
function clsRecordOf(x) { return (x && typeof x === 'object' && !Array.isArray(x)) ? x : null; }
function buildWordClass(rec, online) {
  if (!rec || !rec.word) return null;
  var w = wordKey(rec);
  var rank = (typeof getDailyFreqRank === 'function') ? getDailyFreqRank(w) : 0;
  var ex = (typeof getExamFreqInfo === 'function') ? getExamFreqInfo(w) : null;
  var df = (online && online.df) ? online.df : 0;
  var dt;
  if (rank) dt = rank <= 3000 ? 0 : (rank <= 8000 ? 1 : 2);
  else if (online && online.done) dt = (online.dt != null) ? online.dt : (df >= 10 ? 0 : (df >= 1 ? 1 : 2));
  else dt = 2;
  var src = rank ? 1 : ((online && online.done) ? 2 : 0);
  rec.cls = {
    c: 1, d: rank || 0, dt: dt, df: df,
    f: ex ? (ex.f || 0) : 0, c4: ex ? (ex.c4 || 0) : 0, x: ex ? (ex.flags || 0) : 0,
    s: src, t: Date.now()
  };
  return rec.cls;
}
/* 在线词频查询（Datamuse，免费 CORS 接口，返回频率 f:每百万词出现次数），结果本地缓存 */
function lookupWordClassOnline(word) {
  var w = String(word || '').trim().toLowerCase();
  if (!w || !/^[a-z][a-z'\- ]*$/.test(w)) return Promise.resolve(null);
  var cache = getWordClsCache();
  if (cache[w]) return Promise.resolve(cache[w]);
  if (!window.fetch || navigator.onLine === false) return Promise.resolve(null);
  var ctrl = window.AbortController ? new AbortController() : null;
  var timer = setTimeout(function () { try { if (ctrl) ctrl.abort(); } catch (e) {} }, 7000);
  var opts = { method: 'GET' };
  if (ctrl) opts.signal = ctrl.signal;
  var url = 'https://api.datamuse.com/words?sp=' + encodeURIComponent(w) + '&md=f&max=1';
  return fetch(url, opts).then(function (res) {
    clearTimeout(timer);
    if (!res.ok) throw new Error('http');
    return res.json();
  }).then(function (arr) {
    var hit = null;
    (arr || []).forEach(function (it) { if (String(it.word || '').toLowerCase() === w) hit = it; });
    var entry;
    if (!hit) entry = { done: 1, df: 0, dt: 2, miss: 1 };
    else {
      var df = 0;
      (hit.tags || []).forEach(function (tag) {
        if (String(tag).indexOf('f:') === 0) df = parseFloat(String(tag).slice(2)) || 0;
      });
      if (!df && typeof hit.freq === 'number') df = hit.freq;
      entry = { done: 1, df: df, dt: df >= 10 ? 0 : (df >= 1 ? 1 : 2) };
    }
    cache[w] = entry;
    saveWordClsCache();
    return entry;
  }).catch(function () { clearTimeout(timer); return null; });
}
/* 对一个词本（或其中部分单词）执行后台分类：先本地同步分类，再并发补全本地没有的词 */
function classifyBookWords(bookId, words, opts) {
  opts = opts || {};
  var book = getBook(bookId);
  if (!book || book.builtin) return Promise.resolve({ done: 0, changed: 0 });
  var targets = (words && words.length ? words : book.words).filter(function (w) { return w && w.word; });
  var changed = 0;
  var cache = getWordClsCache();
  targets.forEach(function (w) {
    var before = w.cls ? JSON.stringify(w.cls) : '';
    buildWordClass(w, cache[wordKey(w)] || null);
    if (JSON.stringify(w.cls) !== before) changed++;
  });
  if (changed) lsSet(KEYS.custom, state.customBooks);
  var need = targets.filter(function (w) { return w.cls && !w.cls.d && !w.cls.f && !w.cls.c4 && w.cls.s !== 2 && !cache[wordKey(w)]; });
  if (!need.length || navigator.onLine === false || !window.fetch) {
    return Promise.resolve({ done: targets.length, changed: changed });
  }
  return new Promise(function (resolve) {
    var i = 0, running = 0, finished = 0, onlineChanged = 0;
    function finishOne() {
      finished++;
      if (finished >= need.length) {
        if (changed || onlineChanged) lsSet(KEYS.custom, state.customBooks);
        if (opts.notify && onlineChanged) toast('后台已自动完成 ' + targets.length + ' 个单词的词频分类');
        resolve({ done: targets.length, changed: changed + onlineChanged });
      }
    }
    function pump() {
      while (running < 3 && i < need.length) {
        (function (w) {
          running++;
          lookupWordClassOnline(w.word).then(function (entry) {
            var old = w.cls ? JSON.stringify(w.cls) : '';
            buildWordClass(w, entry);
            if (w.cls && w.cls.s === 2 && JSON.stringify(w.cls) !== old) onlineChanged++;
            running--;
            finishOne();
            pump();
          }, function () {
            running--;
            finishOne();
            pump();
          });
        })(need[i++]);
      }
    }
    if (!need.length) { resolve({ done: targets.length, changed: changed }); return; }
    pump();
  });
}
/* 上传/导入/添加单词后调用：非阻塞，后台串行执行，避免同时发出大量请求 */
function scheduleClassify(bookId, words) {
  var run = function () { return classifyBookWords(bookId, words, { notify: true }); };
  clsJobChain = clsJobChain.then(run, run).catch(function () {});
  setTimeout(function () { clsJobChain = clsJobChain; }, 0);
  return clsJobChain;
}
/* 启动时给历史上传的单词补做分类（只处理尚未分类或待在线补全的） */
function backfillWordClasses() {
  if (navigator.onLine === false) return;
  state.customBooks.forEach(function (b) {
    if (!b || b.builtin || !b.words) return;
    var missing = b.words.filter(function (w) {
      if (!w || !w.word) return false;
      if (!w.cls || w.cls.c !== 1) return true;
      return w.cls.s === 0;
    });
    if (missing.length) scheduleClassify(b.id, missing);
  });
}
window.CiyuClassify = {
  version: 1,
  classify: function (wordOrRecord) {
    var rec = clsRecordOf(wordOrRecord);
    if (rec) { buildWordClass(rec, getWordClsCache()[wordKey(rec)] || null); return rec.cls; }
    var tmp = { word: String(wordOrRecord || '').trim() };
    buildWordClass(tmp, getWordClsCache()[tmp.word.toLowerCase()] || null);
    return tmp.cls;
  },
  classificationOf: function (wordOrRecord) { return { daily: dailyInfo(wordOrRecord), exam: examInfo(wordOrRecord) }; },
  classifyBook: function (bookId, words) { return scheduleClassify(bookId, words); },
  lookupOnline: lookupWordClassOnline
};

function dailyInfo(x) {
  var w = clsWordOf(x), rec = clsRecordOf(x);
  var r = (typeof getDailyFreqRank === 'function') ? getDailyFreqRank(w) : 0;
  if (r && r <= 3000) return { rank: r, tier: 0, label: '日常高频', df: 0, source: 'local' };
  if (r && r <= 8000) return { rank: r, tier: 1, label: '日常常用', df: 0, source: 'local' };
  if (r) return { rank: r, tier: 2, label: '不常用', df: 0, source: 'local' };
  var cls = (rec && rec.cls && rec.cls.c === 1) ? rec.cls : null;
  if (cls && cls.df > 0) {
    var df = cls.df;
    var tier = df >= 10 ? 0 : (df >= 1 ? 1 : 2);
    var label = tier === 0 ? '日常高频' : (tier === 1 ? '日常常用' : '不常用');
    var est = tier === 0 ? Math.max(1, Math.round(3000 / Math.max(df, 1))) : (tier === 1 ? Math.max(3001, Math.round(8000 / Math.max(df, 0.25))) : 999999);
    return { rank: est, tier: tier, label: label, df: df, source: 'online' };
  }
  return { rank: 999999, tier: 2, label: '不常用', df: 0, source: cls ? 'online' : 'none' };
}
function examInfo(x) {
  var w = clsWordOf(x), rec = clsRecordOf(x);
  var info = (typeof getExamFreqInfo === 'function') ? getExamFreqInfo(w) : null;
  if ((!info || (!info.f && !info.c4)) && rec && rec.cls && rec.cls.c === 1 && rec.cls.f) {
    info = { f: rec.cls.f, c4: rec.cls.c4 || 0, flags: rec.cls.x || 0 };
  }
  if (!info || (!info.f && !info.c4)) return { f: 0, c4: 0, tier: 2, label: '暂无真题记录', detail: '' };
  var f = info.f || 0;
  var tier = f >= 40 ? 0 : (f >= 10 ? 1 : 2);
  var label = tier === 0 ? '考试高频' : (tier === 1 ? '考试中频' : '考试低频');
  var exams = [];
  if (info.flags & 1) exams.push('四六级');
  if (info.flags & 2) exams.push('考研');
  var pieces = [];
  if (info.c4 > 0) pieces.push('四级近年 ' + info.c4 + ' 次');
  if (f > 0) pieces.push((exams.length ? exams.join('/') : '真题') + ' ' + f + ' 次');
  return { f: f, c4: info.c4 || 0, tier: tier, label: label, detail: pieces.join(' · ') };
}
function firstLetterGroup(word) {
  var c = String(word || '').trim().charAt(0).toLowerCase();
  return /[a-z]/.test(c) ? c : '#';
}
/* 打乱数组，同时避免同首字母单词成堆相邻 */
function shuffleNoCluster(arr) {
  var n = arr.length;
  if (n < 3) return shuffle(arr);
  var buckets = {}, keys = [];
  arr.forEach(function (it) {
    var w = it && it.w ? it.w.word : (it && it.word !== undefined ? it.word : it);
    var g = firstLetterGroup(w);
    if (!buckets[g]) { buckets[g] = []; keys.push(g); }
    buckets[g].push(it);
  });
  keys.forEach(function (k) { shuffle(buckets[k]); });
  var out = [], last = '';
  while (out.length < n) {
    var avail = [];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (buckets[k].length && (k !== last || keys.length === 1)) avail.push(k);
    }
    if (!avail.length) {
      for (var j2 = 0; j2 < keys.length; j2++) if (buckets[keys[j2]].length) avail.push(keys[j2]);
    }
    var totalW = 0, q;
    for (q = 0; q < avail.length; q++) totalW += buckets[avail[q]].length;
    var r = Math.random() * totalW, acc = 0, pick = avail[0];
    for (q = 0; q < avail.length; q++) {
      acc += buckets[avail[q]].length;
      if (r <= acc) { pick = avail[q]; break; }
    }
    out.push(buckets[pick].pop());
    last = pick;
  }
  return out;
}
function studyTierOf(wordOrRec, order) {
  if (order === 'daily') { var d = dailyInfo(wordOrRec); return { tier: d.tier, score: d.rank }; }
  if (order === 'exam') { var e = examInfo(wordOrRec); return { tier: e.tier, score: -e.f }; }
  return { tier: 0, score: 0 };
}
/* 按顺序模式排序；开启乱序时在每个优先级档位内部打乱并避免同首字母扎堆 */
function orderStudyItems(items, prefs) {
  var p = normStudyPrefs(prefs);
  if (p.order === 'def') return p.shuffle ? shuffleNoCluster(items) : items.slice();
  var dec = items.map(function (it, i) {
    var ti = studyTierOf(it.w || it, p.order);
    return { it: it, tier: ti.tier, score: ti.score, idx: i };
  });
  dec.sort(function (a, b) {
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (a.score !== b.score) return a.score - b.score;
    return a.idx - b.idx;
  });
  if (!p.shuffle) return dec.map(function (d) { return d.it; });
  var out = [], i = 0;
  while (i < dec.length) {
    var j = i;
    while (j < dec.length && dec[j].tier === dec[i].tier) j++;
    var mixed = shuffleNoCluster(dec.slice(i, j).map(function (d) { return d.it; }));
    if (out.length && mixed.length > 1) {
      var prevG = firstLetterGroup(out[out.length - 1].w ? out[out.length - 1].w.word : out[out.length - 1].word);
      if (firstLetterGroup(mixed[0].w ? mixed[0].w.word : mixed[0].word) === prevG) {
        for (var k = 1; k < mixed.length; k++) {
          var g2 = firstLetterGroup(mixed[k].w ? mixed[k].w.word : mixed[k].word);
          if (g2 !== prevG) { var t = mixed[0]; mixed[0] = mixed[k]; mixed[k] = t; break; }
        }
      }
    }
    for (var m = 0; m < mixed.length; m++) out.push(mixed[m]);
    i = j;
  }
  return out;
}
function studyFreqTagHtml(wordOrRec) {
  var s = state.studySession;
  var order = s && s.order ? s.order : getStudyPrefs().order;
  if (order === 'daily') {
    var d = dailyInfo(wordOrRec);
    var detail;
    if (d.source === 'online' && d.df > 0) detail = '联网词频 ' + (d.df >= 0.1 ? d.df.toFixed(1) : d.df.toFixed(2)) + '/百万';
    else if (d.rank <= 8000) detail = '日常词频第 ' + d.rank + ' 位';
    else detail = d.source === 'online' ? '词频较低或未收录' : '日常较少使用';
    return '<div class="freq-tag tier-' + d.tier + '"><b>' + d.label + '</b><span>' + detail + '</span></div>';
  }
  if (order === 'exam') {
    var e = examInfo(wordOrRec);
    return '<div class="freq-tag tier-' + e.tier + '"><b>' + e.label + '</b>' +
      (e.detail ? '<span>' + esc(e.detail) + '</span>' : '') + '</div>';
  }
  return '';
}
function studyOrderModal() {
  var s = state.studySession;
  var p = getStudyPrefs();
  var book = (s && getBook(s.bookId)) || getBook(state.bookId) || null;
  var words = [];
  if (book) {
    if (s && s.groupId && s.groupId !== 'all') words = wordsInGroup(book, s.groupId);
    else words = book.words || [];
    var seen = {};
    words = words.filter(function (w) { var k = wordKey(w); if (seen[k]) return false; seen[k] = 1; return true; });
  }
  var dailyHigh = 0, examHigh = 0, examMid = 0;
  words.forEach(function (w) {
    if (dailyInfo(w).tier === 0) dailyHigh++;
    var e = examInfo(w);
    if (e.tier === 0) examHigh++;
    else if (e.tier === 1) examMid++;
  });
  function opt(key, title, desc) {
    return '<button type="button" class="voice-opt' + (p.order === key ? ' selected' : '') + '" data-action="pick-study-order" data-order="' + key + '">' +
      '<span class="vo-radio"></span><span class="vo-text"><b>' + title + '</b><small>' + desc + '</small></span></button>';
  }
  openModal(modalHead('背诵模式', '选择背诵顺序，右上角可随时切换') +
    '<div class="about-sec"><h3>背诵顺序</h3><div class="voice-opts">' +
      opt('def', '默认顺序', '不按词频排序，按词库原有范围背诵') +
      opt('daily', '日常频率', '按日常使用频率优先背高频词 · 当前范围日常高频 ' + dailyHigh + ' 词') +
      opt('exam', '考试频率', '按四六级/考研等公开真题语料词频优先背高频词 · 当前范围考试高频 ' + examHigh + ' 词、中频 ' + examMid + ' 词') +
    '</div></div>' +
    '<div class="about-sec"><h3>乱序打乱</h3><div class="voice-opts">' +
      '<button type="button" class="voice-opt' + (p.shuffle ? ' selected' : '') + '" data-action="toggle-study-shuffle">' +
        '<span class="vo-radio"></span><span class="vo-text"><b>打乱顺序 · 避免同首字母扎堆</b><small>开启后同首字母单词不会相邻成堆出现；关闭则按顺序模式依次背诵</small></span></button>' +
    '</div></div>' +
    '<div class="about-sec"><h3>模式说明</h3>' +
      '<p>日常频率参考 hermitdave/FrequencyWords 英语日常高频词表；考试频率参考 exam-data 公开的 CETVocabulary、NETEMVocabulary 真题词频语料（四六级、考研、专四专八约 200 套试卷），四级近年次数来自 2015-2023 共 76 套四级真题统计。词频仅供参考，请以实际考试与教材为准。上传的单词会自动在后台完成词频分类，本地词表没有的词会联网查询公开词频接口补充分类结果。</p>' +
    '</div>' +
    '<div class="modal-actions"><button class="btn ghost" data-action="close-modal">完成</button></div>');
}
function applyStudyOrder(order, shuffleOn) {
  var cur = getStudyPrefs();
  var p = saveStudyPrefs({ order: order, shuffle: shuffleOn, groupSize: cur.groupSize, audioQuiz: cur.audioQuiz });
  var s = state.studySession;
  if (s && !s.done) {
    s.order = p.order;
    s.orderShuffle = p.shuffle;
    if (s.index < s.queue.length) {
      var cur = s.queue[s.index];
      var rest = s.queue.slice(s.index + 1);
      if (rest.length > 1) rest = orderStudyItems(rest, p);
      s.queue = s.queue.slice(0, s.index + 1).concat(rest);
    }
  }
  render();
  toast('已切换为' + STUDY_ORDER_LABEL[p.order] + (p.shuffle ? ' · 乱序打乱' : ' · 顺序背诵'));
}
/* 切换每组背诵单词数（5/10/15/20/25/30/全部）；背诵中切换会按新分组重新随机抽取 */
function applyStudyBatchSize(val) {
  var cur = getStudyPrefs();
  var p = saveStudyPrefs({ order: cur.order, shuffle: cur.shuffle, groupSize: val, audioQuiz: cur.audioQuiz });
  var s = state.studySession;
  if (s && !s.done) {
    startStudy(s.bookId, s.filterMode, s.groupId);
  } else {
    render();
  }
  toast(p.groupSize === 'all' ? '已切换为：全部剩余单词一起背' : '已切换为：每组随机抽取 ' + p.groupSize + ' 个单词');
}
var studyPoolByLen = null, studyDistractorCache = {}, studySpeakTimer = 0;

function getStudyPoolByLen() {
  if (studyPoolByLen) return studyPoolByLen;
  var map = {};
  function add(w) {
    w = String(w || '').trim().toLowerCase();
    if (!/^[a-z][a-z'-]{2,}$/.test(w)) return;
    var L = w.length;
    (map[L] = map[L] || []).push(w);
  }
  getAllBooks().forEach(function (b) { b.words.forEach(function (w) { add(w.word); }); });
  // 完整词库包中的全部考试词汇也加入干扰项池
  if (typeof FULL_PACKS !== 'undefined' && FULL_PACKS) {
    FULL_PACKS.forEach(function (p) { (p.words || []).forEach(function (w) { add(w.word); }); });
  }
  if (typeof OCR_COMMON_LIST !== 'undefined' && OCR_COMMON_LIST) {
    // 只用最高频的常用词，避免混入生僻名字/拟声词
    var lim = Math.min(OCR_COMMON_LIST.length, 10000);
    for (var i = 0; i < lim; i++) add(OCR_COMMON_LIST[i]);
  }
  Object.keys(map).forEach(function (k) {
    var seen = {}, out = [];
    map[k].forEach(function (w) { if (!seen[w]) { seen[w] = 1; out.push(w); } });
    map[k] = out;
  });
  studyPoolByLen = map;
  return map;
}
/* 生成形近词干扰项：优先编辑距离 1~2、首尾字母相同、长度相近的词 */
function getChoiceDistractors(word) {
  var target = String(word || '').toLowerCase().trim();
  if (studyDistractorCache[target]) return studyDistractorCache[target];
  var map = getStudyPoolByLen(), L = target.length, scored = [];
  for (var len = Math.max(3, L - 1); len <= L + 1; len++) {
    var arr = map[len];
    if (!arr) continue;
    for (var i = 0; i < arr.length; i++) {
      var c = arr[i];
      if (c === target) continue;
      // 排除目标词直接加 s/ed/ing 的简单变形，避免选项过于简单
      if (c.indexOf(target) === 0 && c.length - target.length <= 2) continue;
      if (target.indexOf(c) === 0 && target.length - c.length <= 2) continue;
      var d = editDist(target, c, 2);
      if (d > 2) continue;
      // 形近词优先同首字母或只差一个字母，长度最多差 1
      if (L >= 4 && c.charAt(0) !== target.charAt(0) && d > 1) continue;
      var score = d === 1 ? 60 : (d === 2 ? 34 : 12);
      if (c.length === target.length) score += 6;
      if (c.charAt(0) === target.charAt(0)) score += 10;
      if (c.charAt(c.length - 1) === target.charAt(target.length - 1)) score += 6;
      var cp = 0, maxp = Math.min(c.length, target.length);
      while (cp < maxp && c.charAt(cp) === target.charAt(cp)) cp++;
      score += cp * 2;
      scored.push({ w: c, s: score });
    }
  }
  scored.sort(function (a, b) { return b.s - a.s; });
  var top = scored.slice(0, 28);
  shuffle(top);
  var out = [];
  for (var j = 0; j < top.length && out.length < 3; j++) out.push(top[j].w);
  if (out.length < 3) {
    var all = map[L] || [], idx = Math.floor(Math.random() * Math.max(1, all.length));
    for (var k = 0; k < all.length && out.length < 3; k++) {
      var cw = all[(idx + k) % all.length];
      if (cw !== target && out.indexOf(cw) < 0) out.push(cw);
    }
  }
  studyDistractorCache[target] = out;
  return out;
}
function buildChoiceOptions(item) {
  if (item.options) return item.options;
  var correct = item.w.word;
  var raw = [correct].concat(getChoiceDistractors(item.w.word));
  var seen = {}, clean = [];
  raw.forEach(function (o) { var k = String(o || '').toLowerCase(); if (o && !seen[k]) { seen[k] = 1; clean.push(o); } });
  if (clean.length < 4) {
    var b = getBook(state.bookId);
    if (b) b.words.forEach(function (w) {
      if (clean.length < 4) {
        var k = String(w.word).toLowerCase();
        if (!seen[k]) { seen[k] = 1; clean.push(w.word); }
      }
    });
  }
  shuffle(clean);
  item.options = clean;
  return clean;
}
function autoPlayStudyWord(delay) {
  clearTimeout(studySpeakTimer);
  function fire() {
    var s = state.studySession;
    if (!s || s.done || state.view !== 'study') return;
    var it = s.queue[s.index];
    if (!it) return;
    if (it.mode === 'choice' || it.mode === 'spell') speak(it.w.word);
  }
  if (delay) studySpeakTimer = setTimeout(fire, delay);
  else fire();
}
function stopStudyAudio() {
  clearTimeout(studySpeakTimer);
  stopTtsAudio();
}
/* ==================== 语境默写：生成不含目标单词的释义/语境句子 ==================== */
var CLUE_CACHE_KEY = 'spell_context_clues_v1';
var clueCacheObj = null;
function getClueCache() {
  if (!clueCacheObj) {
    var c = lsGet(CLUE_CACHE_KEY, {});
    clueCacheObj = (c && typeof c === 'object') ? c : {};
  }
  return clueCacheObj;
}
function saveClueCache() { try { lsSet(CLUE_CACHE_KEY, clueCacheObj || {}); } catch (e) {} }
function clueRegexEscape(str) { return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function clueWordForms(word) {
  var w = String(word || '').toLowerCase().trim();
  var forms = [w, w + 's', w + 'es', w + 'ed', w + 'd', w + 'ing'];
  if (/e$/.test(w)) { forms.push(w.slice(0, -1) + 'ing'); forms.push(w.slice(0, -1) + 'ed'); }
  if (/y$/.test(w)) { forms.push(w.slice(0, -1) + 'ies'); forms.push(w.slice(0, -1) + 'ied'); }
  var seen = {}, out = [];
  forms.forEach(function (f) { if (f && !seen[f]) { seen[f] = 1; out.push(f); } });
  out.sort(function (a, b) { return b.length - a.length; });
  return out;
}
function clueContainsTarget(text, word) {
  var t = String(text || ''), w = String(word || '').toLowerCase().trim();
  if (!w) return false;
  var forms = clueWordForms(w);
  for (var i = 0; i < forms.length; i++) {
    if (new RegExp('\\b' + clueRegexEscape(forms[i]) + '\\b', 'i').test(t)) return true;
  }
  if (w.length >= 5) {
    var stem = w.replace(/e$/, '');
    if (stem.length >= 4 && new RegExp('\\b' + clueRegexEscape(stem) + '[a-z]{0,4}\\b', 'i').test(t)) return true;
  }
  return false;
}
function maskWordInSentence(text, word) {
  var t = String(text || '');
  var forms = clueWordForms(word);
  var changed = false;
  forms.forEach(function (f) {
    var re = new RegExp('\\b' + clueRegexEscape(f) + '\\b', 'gi');
    if (re.test(t)) { t = t.replace(re, '____'); changed = true; }
  });
  if (!changed && String(word || '').length >= 5) {
    var stem = String(word).toLowerCase().replace(/e$/, '');
    var re2 = new RegExp('\\b' + clueRegexEscape(stem) + '[a-z]{0,4}\\b', 'gi');
    if (re2.test(t)) { t = t.replace(re2, '____'); changed = true; }
  }
  return changed ? t : '';
}
function buildLocalClue(rec) {
  var w = rec && rec.word ? rec.word : '';
  if (rec && rec.example) {
    var masked = maskWordInSentence(rec.example, w);
    if (masked && clueContainsTarget(masked, w) === false && masked.indexOf('____') >= 0) return masked;
  }
  var meaning = String((rec && rec.meaning) || '').replace(/\s+/g, ' ').trim();
  if (meaning && !isMeaningPlaceholder(meaning)) return 'A word that means: ' + meaning;
  return 'A word you have learned before. Try to recall its spelling.';
}
function fetchContextClueOnline(word) {
  var key = String(word || '').trim().toLowerCase();
  if (!key || !/^[a-z][a-z'\- ]*$/.test(key)) return Promise.resolve(null);
  var cache = getClueCache();
  if (cache[key]) return Promise.resolve(cache[key]);
  if (!window.fetch || navigator.onLine === false) return Promise.resolve(null);
  var url = 'https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(key);
  var req;
  if (typeof fetchJsonTimeout === 'function') req = fetchJsonTimeout(url, 4500);
  else req = fetch(url).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  return Promise.resolve(req).then(function (data) {
    var defs = [];
    (Array.isArray(data) ? data : []).forEach(function (entry) {
      (entry.meanings || []).forEach(function (m) {
        (m.definitions || []).forEach(function (d) {
          if (d && d.definition) defs.push(String(d.definition).replace(/\s+/g, ' ').trim());
        });
      });
    });
    var pick = '';
    for (var i = 0; i < defs.length; i++) {
      var d = defs[i];
      if (d.length < 12 || d.length > 220) continue;
      if (clueContainsTarget(d, key)) continue;
      pick = d; break;
    }
    if (!pick) return null;
    pick = pick.charAt(0).toUpperCase() + pick.slice(1);
    if (!/[.!?]$/.test(pick)) pick += '.';
    cache[key] = pick;
    saveClueCache();
    return pick;
  }).catch(function () { return null; });
}
function prepareContextClue(item) {
  if (!item) return '';
  if (item.clue) return item.clue;
  var key = wordKey(item.w);
  var cache = getClueCache();
  if (cache[key]) { item.clue = cache[key]; return item.clue; }
  item.clue = buildLocalClue(item.w);
  fetchContextClueOnline(key).then(function (clue) {
    if (!clue) return;
    item.clue = clue;
    var cur = state.studySession;
    if (!cur || cur.done || cur.phase !== 'question') return;
    var it = cur.queue[cur.index];
    if (it && it.mode === 'context' && wordKey(it.w) === key) {
      it.clue = clue;
      var el = $('#clueText');
      if (el) el.textContent = clue;
    }
  });
  return item.clue;
}
function chooseStudyMode(bookId, item, idx, studyMode, audioQuizOn) {
  // 第二遍（背完本组单词后的巩固题）：听音选词 / 听音默写 / 看义写词；语境默写只在「复习」模式出现
  // 关闭听音题目时（audioQuizOn === false）不再推送听音类题目，改推看义写词（复习另有语境默写）
  var allowContext = studyMode === 'review';
  var audioOn = audioQuizOn !== false;
  // 已有五维数据时优先选择最紧迫的能力；新词/旧数据仍走原有兼容流程。
  var adaptiveMode = chooseAdaptiveStudyMode(bookId, item, audioOn, allowContext);
  if (adaptiveMode) return adaptiveMode;
  if (!audioOn) {
    if (allowContext) { var noAudioCy = ['meaning', 'context']; return noAudioCy[idx % noAudioCy.length]; }
    return 'meaning';
  }
  var srs = getSrs(bookId, item.key);
  var lv = srs && typeof srs.level === 'number' ? srs.level : -1;
  if (lv >= 3) {
    if (allowContext) { var hiCy = ['spell', 'meaning', 'context']; return hiCy[idx % hiCy.length]; }
    return idx % 2 === 0 ? 'spell' : 'meaning';
  }
  if (allowContext) {
    var cy = ['choice', 'spell', 'context', 'meaning'];
    return cy[idx % cy.length];
  }
  var cy2 = ['choice', 'spell', 'meaning'];
  return cy2[idx % cy2.length];
}
/* 题目推送机制：以 10 个单词为一组，先把这一组的单词全部「看词识义」背一遍，
   背完本组后再推送听音选词 / 听音默写 / 看义写词等需要熟悉单词的巩固题；不足 10 个也按所选数量走完再推送 */
var STUDY_CHUNK_SIZE = 10;
function buildStudyQueue(bookId, items, filterMode, audioQuizOn) {
  var queue = [];
  if (filterMode === 'scheduled') {
    items.forEach(function (it, idx) {
      var ws = getSrs(bookId, it.key);
      var mode = (!ws || statusOf(bookId, it.key) === 'new') ? 'card' :
        (chooseDueSkillMode(bookId, it, audioQuizOn !== false) || 'card');
      queue.push({ w: it.w, key: it.key, mode: mode, requeues: 0, options: null });
    });
    return queue;
  }
  for (var start = 0; start < items.length; start += STUDY_CHUNK_SIZE) {
    var chunk = items.slice(start, start + STUDY_CHUNK_SIZE);
    chunk.forEach(function (it) {
      queue.push({ w: it.w, key: it.key, mode: 'card', requeues: 0, options: null });
    });
    chunk.forEach(function (it, j) {
      queue.push({ w: it.w, key: it.key, mode: chooseStudyMode(bookId, it, j, filterMode, audioQuizOn), requeues: 0, options: null });
    });
  }
  return queue;
}
/* 不便听音频：连续 2 次听音题答错后询问；选择「是」后不再推送听音题（剩余队列即时改写为文字题型） */
function stripAudioFromQueue(s) {
  if (!s) return;
  for (var i = s.index + 1; i < s.queue.length; i++) {
    var it = s.queue[i];
    if (it.mode === 'choice' || it.mode === 'spell') {
      it.mode = chooseStudyMode(s.bookId, it, i, s.filterMode, false);
      it.options = null;
    }
  }
}
function maybeAskAudioQuiz(s) {
  if (!s || s.done) return;
  if (s.audioAsked) return;
  if ((s.audioWrongStreak || 0) < 2) return;
  if (getStudyPrefs().audioQuiz === false) return;
  s.audioAsked = true;
  openSheet(
    '<div class="sheet-title">是否不便听音频？</div>' +
    '<div class="sheet-sub">你已经连续两次没听对听音题了。如果不方便听声音，可以选择「是」：之后不再推送听音选词 / 听音默写，巩固题改用「看义写词」等文字题型；随时可在「设置 → 听音题目」重新开启。</div>' +
    '<div class="sheet-actions">' +
      '<button class="sheet-btn primary" data-action="audio-ask-yes">是，不推听音题</button>' +
      '<button class="sheet-btn" data-action="audio-ask-no">不是，继续</button>' +
    '</div>');
}
function startStudy(bookId, mode, groupId) {
  state.bookId = bookId;
  stopStudyAudio();
  var gid = groupId || getCurrentGroup(bookId);
  var prefs = getStudyPrefs();
  var pool = dueItems(bookId, mode, gid).slice();
  var fallbackReview = false;
  if (!pool.length && mode === 'due') {
    // 没有新词也没有到期单词时，回退到「复习已学单词」，保证用户随时还能继续背
    pool = dueItems(bookId, 'review', gid).slice();
    fallbackReview = pool.length > 0;
  }
  if (!pool.length) { toast('当前范围没有需要背诵的单词'); return; }
  if (fallbackReview) toast('当前没有新词或到期单词，已切换为复习已学单词');
  var poolTotal = pool.length;
  var picked = pool;
  if (prefs.groupSize !== 'all' && pool.length > prefs.groupSize) {
    // 从待背单词中随机抽取用户选择的数量
    picked = shuffle(pool.slice()).slice(0, prefs.groupSize);
  }
  var items = orderStudyItems(picked, prefs);
  var queue = buildStudyQueue(bookId, items, mode, prefs.audioQuiz !== false);
  state.studySession = {
    bookId: bookId,
    filterMode: mode,
    groupId: gid,
    order: prefs.order,
    orderShuffle: prefs.shuffle,
    groupSize: prefs.groupSize,
    audioOff: prefs.audioQuiz === false,
    audioWrongStreak: 0,
    audioAsked: false,
    poolTotal: poolTotal,
    wordTotal: items.length,
    queue: queue,
    index: 0,
    phase: 'question',
    flipped: false,
    lastKnown: null,
    lastChoice: null,
    spellValue: '',
    recorded: false,
    known: 0,
    unknown: 0,
    requeued: 0,
    done: false
  };
  state.view = 'study';
  render();
  autoPlayStudyWord(0);
}
function shuffle(a) {
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function currentStudyItem() {
  var s = state.studySession;
  return s && !s.done ? s.queue[s.index] : null;
}
function viewStudy() {
  var s = state.studySession;
  if (!s) { state.view = 'home'; return viewHome(); }
  if (s.done) return studyCompleteHtml(s);
  var item = s.queue[s.index];
  var pct = Math.round(s.index / s.queue.length * 100);
  var label = STUDY_MODE_LABEL[item.mode] || '看词识义';
  var orderLabel = STUDY_ORDER_LABEL[s.order || getStudyPrefs().order] || '默认顺序';
  var freqTag = studyFreqTagHtml(item.w);
  var body;
  if (s.phase === 'feedback' && item.mode !== 'card') {
    body = studyFeedbackHtml(s, item, label);
  } else if (item.mode === 'choice') {
    var opts = buildChoiceOptions(item);
    body = '<div class="study-card mode-choice glass">' +
      '<div class="mode-badge">' + label + '</div>' + freqTag +
      '<button class="study-speak" data-action="study-speak" aria-label="播放发音">' + ICONS.volume + '<span>播放发音</span></button>' +
      '<div class="study-prompt">听发音，选出正确的单词</div>' +
      '<div class="choice-grid">' + opts.map(function (opt, i) {
        return '<button class="choice-opt" data-action="study-choice" data-word="' + esc(opt) + '">' +
          '<span class="opt-key">' + (i + 1) + '</span>' + esc(opt) + '</button>';
      }).join('') + '</div>' +
      '</div>';
  } else if (item.mode === 'context') {
    var clueText = prepareContextClue(item);
    body = '<div class="study-card mode-context glass">' +
      '<div class="mode-badge">' + label + '</div>' + freqTag +
      '<div class="study-prompt">读释义语境，想出对应的单词并默写出来</div>' +
      '<div class="clue-box"><span class="clue-ico">“</span><div id="clueText">' + esc(clueText) + '</div></div>' +
      '<button type="button" class="clue-hint-btn" data-action="toggle-clue-hint">需要提示？查看中文释义</button>' +
      '<div class="clue-hint hidden" id="clueHint">' + esc(item.w.meaning) + '</div>' +
      '<div class="spell-row">' +
        '<input id="spellInput" class="spell-input" type="text" inputmode="text" enterkeyhint="done" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="输入你想到的单词" />' +
        '<button class="btn primary spell-submit" data-action="study-spell-submit">提交</button>' +
      '</div>' +
      '<button class="btn sm ghost spell-reveal" data-action="study-spell-reveal">不会，查看答案</button>' +
      '</div>';
  } else if (item.mode === 'meaning') {
    body = '<div class="study-card mode-spell mode-meaning glass">' +
      '<div class="mode-badge">' + label + '</div>' + freqTag +
      '<div class="study-prompt">看中文释义，写出对应的英文单词</div>' +
      '<div class="clue-box meaning-box"><div class="meaning-text">' + esc(displayMeaning(item.w)) + '</div></div>' +
      '<div class="spell-row">' +
        '<input id="spellInput" class="spell-input" type="text" inputmode="text" enterkeyhint="done" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="输入英文单词" />' +
        '<button class="btn primary spell-submit" data-action="study-spell-submit">提交</button>' +
      '</div>' +
      '<button class="btn sm ghost spell-reveal" data-action="study-spell-reveal">不会，查看答案</button>' +
      '</div>';
  } else if (item.mode === 'spell') {
    body = '<div class="study-card mode-spell glass">' +
      '<div class="mode-badge">' + label + '</div>' + freqTag +
      '<button class="study-speak" data-action="study-speak" aria-label="播放发音">' + ICONS.volume + '<span>播放发音</span></button>' +
      '<div class="study-prompt">听发音，输入你听到的单词</div>' +
      '<div class="spell-row">' +
        '<input id="spellInput" class="spell-input" type="text" inputmode="text" enterkeyhint="done" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="输入单词" />' +
        '<button class="btn primary spell-submit" data-action="study-spell-submit">提交</button>' +
      '</div>' +
      '<button class="btn sm ghost spell-reveal" data-action="study-spell-reveal">不会，查看答案</button>' +
      '</div>';
  } else {
    var revealed = s.phase === 'reveal';
    var knownNow = s.lastKnown === true;
    var backTagCls = revealed ? (knownNow ? ' ok' : ' no') : '';
    var backTagTxt = revealed ? (knownNow ? '认识 ✓' : '不认识 · 再记一次') : '释义';
    var verdictHtml = revealed
      ? ('<div class="card-verdict ' + (knownNow ? 'ok' : 'no') + '">' + (knownNow ? '记得不错，再看一眼释义巩固一下' : '没关系，翻面记住它') + '</div>' +
         '<button class="btn primary big card-next-btn" data-action="study-next">下一题 →</button>')
      : '';
    body = '<div class="flashcard' + (revealed ? ' flipped' : '') + '">' +
      '<div class="fc-inner">' +
        '<div class="fc-face fc-front">' +
          '<div class="fc-label">' + label + '</div>' +
          freqTag +
          '<div class="fc-word study-word" data-word="' + esc(String(item.w.word || '').toLowerCase()) + '">' + esc(item.w.word) + '</div>' +
          studyPhoneticHtml(item.w) +
          '<button class="speak-btn" data-action="speak" data-word="' + esc(item.w.word) + '" aria-label="朗读">' + ICONS.volume + '</button>' +
          '<div class="fc-hint">先判断是否认识，再翻面看释义</div>' +
        '</div>' +
        '<div class="fc-face fc-back">' +
          '<div class="fc-back-tag' + backTagCls + '" id="fcBackTag">' + backTagTxt + '</div>' +
          '<div class="back-word-row">' +
            '<span class="back-word study-word" data-word="' + esc(String(item.w.word || '').toLowerCase()) + '">' + esc(item.w.word) + '</span>' +
            '<button class="back-speak" data-action="speak" data-word="' + esc(item.w.word) + '" aria-label="播放发音" title="播放发音">' + ICONS.volume + '</button>' +
          '</div>' +
          studyPhoneticHtml(item.w) +
          '<div class="back-mean">' + esc(item.w.meaning) + '</div>' +
          (item.w.example ? '<div class="fc-eg">' + esc(item.w.example) + (item.w.exampleTranslation ? '<span class="trans">' + esc(item.w.exampleTranslation) + '</span>' : '') + '</div>' : '') +
          '<div class="fc-hint">看一眼释义，加深记忆后再继续</div>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="study-actions decision' + (revealed ? ' hidden' : '') + '" id="studyActions">' +
      '<button class="btn big no" data-action="answer" data-known="false">不认识 · 稍后再看</button>' +
      '<button class="btn big yes" data-action="answer" data-known="true">认识 ✓</button>' +
    '</div>' +
    '<div class="card-reveal-panel' + (revealed ? '' : ' hidden') + '" id="cardRevealPanel">' + verdictHtml + '</div>' +
    '<div class="study-tip">' + (revealed ? '按 Enter 或点「下一题」继续' : '先选择认识 / 不认识，翻面看释义加深记忆') + '</div>';
  }
  return '<div class="study-wrap">' +
    '<div class="study-top">' +
      '<button class="back-btn" data-action="close-study">✕ 退出</button>' +
      '<div class="study-progress"><i style="width:' + pct + '%"></i></div>' +
      '<span class="count">' + (s.index + 1) + ' / ' + s.queue.length + '</span>' +
      '<button class="study-order-btn" data-action="open-study-order" aria-label="切换背诵模式" title="切换背诵模式">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>' +
        '<span>' + orderLabel + '</span></button>' +
    '</div>' +
    body +
  '</div>';
}
/* 背诵卡片音标：优先取单词自带音标，缺失时依次从考试词库索引 / 本地 ECDICT 词典查，再异步联网补全 */
function studyPhoneticOf(w) {
  if (!w) return '';
  if (w.phonetic && String(w.phonetic).trim()) return String(w.phonetic).trim();
  var k = String(w.word || '').trim().toLowerCase();
  if (!k) return '';
  try {
    var idx = getExamWordIndex();
    var ex = idx[k];
    if (ex && ex.phonetic && String(ex.phonetic).trim()) {
      w.phonetic = String(ex.phonetic).trim();
      return w.phonetic;
    }
  } catch (e) {}
  if (wordDictMap) {
    var info = lookupWordDict(k);
    if (info && info.phonetic && String(info.phonetic).trim()) {
      w.phonetic = String(info.phonetic).trim();
      return w.phonetic;
    }
  }
  ensureStudyPhoneticAsync(w, k);
  return '';
}
var studyPhoneticLoading = {};
function ensureStudyPhoneticAsync(w, k) {
  if (!w || !k || studyPhoneticLoading[k]) return;
  studyPhoneticLoading[k] = true;
  function apply(ph) {
    if (!ph) return false;
    ph = String(ph).trim();
    if (!ph) return false;
    w.phonetic = ph;
    try {
      $$('.study-phonetic[data-word]').forEach(function (el) {
        if (el.getAttribute('data-word') === k) {
          el.textContent = ph;
          el.classList.remove('hidden');
        }
      });
    } catch (e) {}
    return true;
  }
  function fromLocal() {
    var info = lookupWordDict(k);
    return !!(info && apply(info.phonetic));
  }
  var p = wordDictMap ? Promise.resolve(fromLocal()) : loadWordDict().then(function () { return fromLocal(); });
  p.then(function (ok) {
    if (ok) return true;
    if (typeof fetchOnlineWordInfo !== 'function') return false;
    return fetchOnlineWordInfo(k, { forPhonetic: true }).then(function (oinfo) {
      return apply(oinfo && oinfo.phonetic ? oinfo.phonetic : '');
    });
  }).catch(function () {}).then(function () {
    delete studyPhoneticLoading[k];
  });
}
function studyPhoneticHtml(w) {
  var ph = studyPhoneticOf(w);
  var k = esc(String(w.word || '').trim().toLowerCase());
  if (ph) return '<div class="fc-phonetic study-phonetic" data-word="' + k + '">' + esc(ph) + '</div>';
  return '<div class="fc-phonetic study-phonetic hidden" data-word="' + k + '"></div>';
}
/* ===== 背诵/复习：点击单词展开 词性 + 音标 的半透明悬浮框（不阻挡当前页面） ===== */
function extractPosFromMeaning(str) {
  var m = String(str || '').match(/(?:^|[\s;；,，、/（(])((?:n|v|vt|vi|adj|adv|prep|conj|pron|num|art|int|interj|aux|abbr|pl)\.)/gi);
  if (!m) return '';
  var seen = {}, out = [];
  m.forEach(function (t) {
    var p = t.replace(/^[\s;；,，、/（(]/, '').toLowerCase();
    if (!p) return;
    if (!seen[p]) { seen[p] = 1; out.push(p); }
  });
  return out.join(' / ');
}
function wordPosOf(w) {
  if (!w) return '';
  var pos = extractPosFromMeaning(w.meaning);
  if (pos) return pos;
  var k = String(w.word || '').trim().toLowerCase();
  if (!k) return '';
  try {
    var idx = getExamWordIndex();
    var ex = idx[k];
    if (ex && ex.meaning) { pos = extractPosFromMeaning(ex.meaning); if (pos) return pos; }
  } catch (e) {}
  if (wordDictMap) {
    var info = lookupWordDict(k);
    if (info && info.meaning) pos = extractPosFromMeaning(info.meaning);
  }
  return pos;
}
var wordTipTimer = 0;
function hideWordTip() {
  var tip = document.getElementById('wordTip');
  if (tip && !tip.classList.contains('hidden')) { tip.classList.add('hidden'); tip.classList.remove('show'); }
  if (wordTipTimer) { clearTimeout(wordTipTimer); wordTipTimer = 0; }
}
var wordTipWordText = '';
function showWordTip(el, wRec) {
  var item = currentStudyItem();
  var w = wRec || (item && item.w);
  if (!w || !el) return;
  var tip = document.getElementById('wordTip');
  if (!tip) {
    tip = document.createElement('div');
    tip.id = 'wordTip';
    tip.className = 'word-tip hidden';
    tip.setAttribute('aria-hidden', 'true');
    document.body.appendChild(tip);
  }
  wordTipWordText = String(w.word || '').trim();
  var phonetic = studyPhoneticOf(w) || '—';
  var pos = wordPosOf(w) || '—';
  var mean = String(w.meaning || '').trim();
  if (mean && pos !== '—') {
    // 悬浮框已单独显示词性，释义去掉开头的词性前缀避免重复
    mean = mean.replace(/^\s*(?:(?:n|v|vt|vi|adj|adv|prep|conj|pron|num|art|int|interj|aux|abbr|pl)\.\s*)+/i, '').trim() || mean;
  }
  tip.innerHTML = '<div class="wt-pos">' + esc(pos) + '</div>' +
    '<div class="wt-ph" role="button" title="点击播放读音" aria-label="播放读音"><span>' + esc(phonetic) + '</span>' + ICONS.volume + '</div>' +
    (mean ? '<div class="wt-mean">' + esc(mean) + '</div>' : '');
  tip.classList.remove('hidden');
  tip.style.visibility = 'hidden';
  tip.style.left = '0px';
  tip.style.top = '0px';
  var r = el.getBoundingClientRect();
  var tw = tip.offsetWidth, th = tip.offsetHeight;
  var left = r.left + r.width / 2 - tw / 2;
  var pad = 8;
  left = Math.max(pad, Math.min(window.innerWidth - tw - pad, left));
  var gap = 10;
  var top = r.top - th - gap;
  var below = false;
  if (top < 64) { top = r.bottom + gap; below = true; }
  tip.style.left = Math.round(left) + 'px';
  tip.style.top = Math.round(top) + 'px';
  tip.style.visibility = '';
  tip.classList.remove('show');
  void tip.offsetWidth;
  tip.classList.add('show');
  if (wordTipTimer) clearTimeout(wordTipTimer);
  wordTipTimer = setTimeout(hideWordTip, 3200);
}
/* 反馈页「你输入的是 xxx」：点击查看该单词信息；不是单词则提示无此单词 */
function normalizeTypedWord(raw) {
  return String(raw || '').trim().toLowerCase();
}
function lookupTypedWord(word) {
  var k = normalizeTypedWord(word);
  if (!/^[a-z][a-z'\-]*$/.test(k) || k.length > 40) return Promise.resolve(null);
  function fromLocal() {
    try {
      var idx = getExamWordIndex();
      var ex = idx[k];
      if (ex && (ex.meaning || ex.phonetic)) return { word: k, phonetic: ex.phonetic || '', meaning: ex.meaning || '' };
    } catch (e) {}
    try {
      var books = getAllBooks();
      for (var i = 0; i < books.length; i++) {
        var ws = books[i].words || [];
        for (var j = 0; j < ws.length; j++) {
          if (String(ws[j].word || '').trim().toLowerCase() === k) {
            return { word: ws[j].word || k, phonetic: ws[j].phonetic || '', meaning: ws[j].meaning || '' };
          }
        }
      }
    } catch (e2) {}
    if (wordDictMap) {
      var info = lookupWordDict(k);
      if (info && (info.phonetic || info.meaning)) return { word: k, phonetic: info.phonetic || '', meaning: info.meaning || '' };
    }
    return null;
  }
  var hit = fromLocal();
  if (hit) return Promise.resolve(hit);
  if (wordDictMap) return Promise.resolve(null);
  return loadWordDict().then(function () { return fromLocal(); }).catch(function () { return null; });
}
function showTypedWordTip(el) {
  var raw = el.getAttribute('data-word') || el.textContent || '';
  lookupTypedWord(raw).then(function (rec) {
    if (!rec) { hideWordTip(); toast('无此单词'); return; }
    showWordTip(el, rec);
  }).catch(function () { hideWordTip(); toast('无此单词'); });
}
function studyFeedbackHtml(s, item, label) {
  var w = item.w, correct = !!s.lastKnown;
  var yours = '';
  if (!correct && (item.mode === 'spell' || item.mode === 'context' || item.mode === 'meaning') && s.spellValue) yours = '<div class="feedback-yours">你输入的是：<button type="button" class="typed-word" data-word="' + esc(s.spellValue) + '">' + esc(s.spellValue) + '</button></div>';
  if (!correct && item.mode === 'choice' && s.lastChoice) yours = '<div class="feedback-yours">你选择的是：<b>' + esc(s.lastChoice) + '</b></div>';
  return '<div class="study-card feedback-card glass ' + (correct ? 'is-correct' : 'is-wrong') + '">' +
    '<div class="mode-badge">' + label + '</div>' + studyFreqTagHtml(w) +
    '<div class="feedback-state">' + (correct ? '回答正确 ✓' : '没关系，再记一次') + '</div>' +
    '<div class="feedback-word"><span class="study-word" data-word="' + esc(String(w.word || '').toLowerCase()) + '">' + esc(w.word) + '</span>' +
      '<button class="fb-speak" data-action="study-speak" aria-label="播放发音">' + ICONS.volume + '</button>' +
    '</div>' +
    studyPhoneticHtml(w) +
    '<div class="feedback-mean">' + esc(w.meaning) + '</div>' +
    (w.example ? '<div class="fc-eg">' + esc(w.example) + (w.exampleTranslation ? '<span class="trans">' + esc(w.exampleTranslation) + '</span>' : '') + '</div>' : '') +
    yours +
    '<button class="btn primary big feedback-next" data-action="study-next">下一题 →</button>' +
    '<div class="study-tip">按 Enter 继续</div>' +
  '</div>';
}
function studyCompleteHtml(s) {
  var total = s.known + s.unknown;
  var rate = total ? Math.round(s.known / total * 100) : 0;
  var nextDue = dueItems(s.bookId, 'due').length;
  var reviewLeft = dueItems(s.bookId, 'review').length;
  return '<div class="study-wrap"><div class="complete glass">' +
    '<div class="emoji">🎉</div>' +
    '<h1>本轮背诵完成！</h1>' +
    '<p>记忆会随时间巩固，明天记得回来复习哦</p>' +
    '<div class="complete-stats">' +
      '<div><div class="n">' + total + '</div><div class="l">已背诵</div></div>' +
      '<div><div class="n" style="color:var(--success)">' + s.known + '</div><div class="l">答对</div></div>' +
      '<div><div class="n" style="color:var(--danger)">' + s.unknown + '</div><div class="l">需巩固</div></div>' +
      '<div><div class="n">' + rate + '%</div><div class="l">正确率</div></div>' +
    '</div>' +
    '<div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap">' +
      (nextDue ? '<button class="btn primary" data-action="study" data-mode="due" data-book="' + esc(s.bookId) + '">继续背诵 · 待背 ' + nextDue + '</button>' :
        (reviewLeft ? '<button class="btn primary" data-action="study" data-mode="review" data-book="' + esc(s.bookId) + '">继续复习已学单词</button>' : '')) +
      '<button class="btn" data-action="go-book" data-id="' + esc(s.bookId) + '">返回词库详情</button>' +
      '<button class="btn ghost" data-action="go-home">回到首页</button>' +
    '</div>' +
  '</div></div>';
}
function flipCard() {
  // 看词识义改为「先判断认识/不认识，再自动翻面看释义」，不再支持先翻面偷看
  var s = state.studySession;
  if (!s || s.done || s.phase !== 'question') return;
  var item = currentStudyItem();
  if (!item || item.mode !== 'card') return;
  toast('先选择「认识」或「不认识」，再翻面看释义');
}
/* ===== 五维记忆状态 v3：在保留旧版整词进度的同时，为五种考察能力维护独立 DSR ===== */
var SKILL_MODE_MAP = {
  card: 'meaning',          // 看词回忆释义
  choice: 'listening',      // 听音频选词
  spell: 'listeningRecall', // 听音频默写
  meaning: 'spelling',      // 根据中文写英文
  context: 'contextRecall'  // 根据释义句写英文
};
var SKILL_TO_MODE = {
  meaning: 'card', listening: 'choice', listeningRecall: 'spell',
  spelling: 'meaning', contextRecall: 'context'
};
function getSkillState(bookId, key, skill) {
  var wordState = getSrs(bookId, key);
  if (!wordState) return null;
  if (!wordState.skills || typeof wordState.skills !== 'object') wordState.skills = {};
  return wordState.skills[skill] || null;
}
function setSkillState(bookId, key, skill, skillState) {
  var wordState = getSrs(bookId, key);
  if (!wordState) wordState = { level: 0, correct: 0, wrong: 0, nextReview: 0, lastReview: 0 };
  if (!wordState.skills || typeof wordState.skills !== 'object') wordState.skills = {};
  wordState.skills[skill] = skillState;
  setSrs(bookId, key, wordState);
}
/* ===== 第二阶段：五种能力独立校准、独立策略与可验证迁移 ===== */
var SKILL_NAMES = ['meaning', 'listening', 'listeningRecall', 'spelling', 'contextRecall'];
function defaultSkillMemProfiles() {
  var out = {};
  SKILL_NAMES.forEach(function (name) {
    out[name] = { v: 1, theta: Object.assign({}, MMC_THETA_DEFAULT), alpha: 1,
      policy: null, policyAlpha: 1, fitAt: 0, policyAt: 0,
      stats: { n: 0, brier: null, lastFitN: 0 } };
  });
  return out;
}
function getSkillMemProfiles() {
  var p = lsGet(KEYS.skillMemProfiles, null);
  if (!p || typeof p !== 'object') p = defaultSkillMemProfiles();
  var defaults = defaultSkillMemProfiles();
  SKILL_NAMES.forEach(function (name) {
    if (!p[name]) p[name] = defaults[name];
    if (!p[name].theta) p[name].theta = Object.assign({}, MMC_THETA_DEFAULT);
    if (!(p[name].alpha > 0)) p[name].alpha = 1;
    if (!p[name].stats) p[name].stats = { n: 0, brier: null, lastFitN: 0 };
  });
  return p;
}
function saveSkillMemProfiles(p) { lsSet(KEYS.skillMemProfiles, p); }
function getSkillMemLogs() {
  var logs = lsGet(KEYS.skillMemLogs, {});
  return logs && typeof logs === 'object' ? logs : {};
}
function getSkillProfile(skill) {
  var profiles = getSkillMemProfiles();
  return profiles[skill] || defaultSkillMemProfiles()[skill];
}
function recordSkillMemoryReview(skill, elapsedDays, predictedP, hBefore, dBefore, known, prevTransition) {
  var all = getSkillMemLogs();
  if (!Array.isArray(all[skill])) all[skill] = [];
  all[skill].push({ t: Math.round(elapsedDays * 1000) / 1000,
    h: Math.round(hBefore * 100) / 100, d: Math.round(dBefore * 10) / 10,
    p: Math.round(predictedP * 1000) / 1000, r: known ? 1 : 0,
    prev: prevTransition || null, ts: Date.now() });
  if (all[skill].length > 500) all[skill] = all[skill].slice(-500);
  lsSet(KEYS.skillMemLogs, all);
  maybeFitSkillMemoryModel(skill, all[skill].length);
}
var skillFitTimers = {}, skillFitBusy = {};
function maybeFitSkillMemoryModel(skill, count) {
  var profiles = getSkillMemProfiles(), profile = profiles[skill];
  if (!profile || skillFitBusy[skill]) return;
  var alphaLastN = (profile.stats && profile.stats.lastFitN) || 0;
  var thetaLastN = (profile.thetaStats && profile.thetaStats.lastAttemptN) || 0;
  var runAlpha = count >= 12 && count - alphaLastN >= 12;
  // θ 需要前瞻结果；至少 120 条配对观测且两种结果各 40 条才允许拟合。
  var runTheta = count >= 120 && count - thetaLastN >= 40;
  if (!runAlpha && !runTheta) return;
  clearTimeout(skillFitTimers[skill]);
  skillFitTimers[skill] = setTimeout(function () {
    if (skillFitBusy[skill]) return;
    skillFitBusy[skill] = true;
    try {
      var logs = getSkillMemLogs()[skill] || [];
      var alphaFit = runAlpha ? mmcFitRecallCalibration(logs) : null;
      var p = getSkillMemProfiles(), target = p[skill];
      if (alphaFit) {
        target.alpha = alphaFit.alpha;
        target.fitAt = Date.now();
      }
      var thetaFit = (runTheta && typeof mmcFitTheta === 'function') ?
        mmcFitTheta(logs, target.alpha, target.theta) : null;
      target.thetaStats = target.thetaStats || { lastAttemptN:0 };
      if (runTheta) target.thetaStats.lastAttemptN = logs.length;
      var thetaChanged = false;
      if (thetaFit) {
        var oldTheta = JSON.stringify(target.theta);
        target.theta = thetaFit.theta;
        target.thetaFitAt = Date.now();
        target.thetaStats = { n:thetaFit.n, sourceSuccessN:thetaFit.successN,
          sourceFailureN:thetaFit.failureN, outcomeSuccessN:thetaFit.outcomeSuccessN,
          outcomeFailureN:thetaFit.outcomeFailureN,
          validationLoss:Math.round(thetaFit.validationLoss * 10000) / 10000,
          baselineValidationLoss:Math.round(thetaFit.baselineValidationLoss * 10000) / 10000,
          lastAttemptN:logs.length };
        thetaChanged = oldTheta !== JSON.stringify(target.theta);
      }
      if (alphaFit || thetaFit || runTheta) {
        target.stats = target.stats || { n:0, brier:null, lastFitN:0 };
        if (alphaFit) {
          target.stats.n = alphaFit.n;
          target.stats.brier = Math.round(alphaFit.brier * 1000) / 1000;
        }
        if (alphaFit) target.stats.lastFitN = logs.length;
        target.stats.at = Date.now();
        if (!target.policy || thetaChanged ||
            Math.abs(target.alpha - (target.policyAlpha || 1)) >= 0.05) {
          // 每种能力仅使用自己的 α、θ 与日志重解自己的策略表。
          target.policy = mmcSolvePolicy(target.theta, target.alpha);
          target.policyAt = Date.now();
          target.policyAlpha = target.alpha;
          target.policyTheta = Object.assign({}, target.theta);
        }
        saveSkillMemProfiles(p);
      }
    } catch (e) {} finally { skillFitBusy[skill] = false; }
  }, 900);
}
/* 迁移系数只由真实的跨题型配对结果学习；样本不足时严格为 0。 */
function getTransferModel() {
  var m = lsGet(KEYS.transferModel, null);
  if (!m || typeof m !== 'object') m = { v: 1, pairs: {}, updatedAt: 0 };
  if (!m.pairs) m.pairs = {};
  return m;
}
function transferPairKey(source, target) { return source + '>' + target; }
function learnedTransferCoefficient(source, target) {
  var pair = getTransferModel().pairs[transferPairKey(source, target)];
  // 每个方向至少 80 个配对观测，且源能力成功/失败各至少 35 次。
  if (!pair || (pair.n || 0) < 80 ||
      (pair.successSourceN || 0) < 35 || (pair.failureSourceN || 0) < 35) return 0;
  var n1 = pair.successSourceN, n0 = pair.failureSourceN;
  var p1 = (pair.successTargetN + 1) / (n1 + 2);
  var p0 = (pair.failureTargetN + 1) / (n0 + 2);
  var se = Math.sqrt(p1 * (1 - p1) / (n1 + 2) + p0 * (1 - p0) / (n0 + 2));
  // 采用差值的 95% 置信下界；只有证据支持正相关时才给迁移增益。
  var lower = (p1 - p0) - 1.96 * se;
  if (lower <= 0) return 0;
  var shrink = Math.min(1, pair.n / 200);
  // 这是预测性关联，不宣称因果；最大系数 0.10，后续应用仍有额外上限。
  return Math.max(0, Math.min(0.10, lower * shrink));
}
function recordTransferSourceEvidence(wordState, source, known, now) {
  if (!wordState._transferPending) wordState._transferPending = {};
  SKILL_NAMES.forEach(function (target) {
    if (target === source) return;
    if (!Array.isArray(wordState._transferPending[target])) wordState._transferPending[target] = [];
    wordState._transferPending[target].push({ source: source, success: !!known, ts: now });
    if (wordState._transferPending[target].length > 5) wordState._transferPending[target].shift();
  });
}
function resolveTransferEvidence(wordState, target, targetKnown) {
  var pending = wordState._transferPending && wordState._transferPending[target];
  if (!pending || !pending.length) return;
  var now = Date.now(), model = getTransferModel(), latestBySource = {};
  // 只把源能力之后 14 天内发生的目标能力测验视为配对；过期证据丢弃。
  pending.forEach(function (event) {
    if (!event || !event.ts || now < event.ts || now - event.ts > 14 * 86400000) return;
    if (!latestBySource[event.source] || event.ts > latestBySource[event.source].ts)
      latestBySource[event.source] = event;
  });
  Object.keys(latestBySource).forEach(function (source) {
    var event = latestBySource[source];
    var key = transferPairKey(event.source, target), pair = model.pairs[key];
    if (!pair) pair = model.pairs[key] = { n:0, successSourceN:0, successTargetN:0, failureSourceN:0, failureTargetN:0 };
    pair.n++;
    if (event.success) { pair.successSourceN++; if (targetKnown) pair.successTargetN++; }
    else { pair.failureSourceN++; if (targetKnown) pair.failureTargetN++; }
  });
  model.updatedAt = now;
  lsSet(KEYS.transferModel, model);
  wordState._transferPending[target] = [];
}
function applyLearnedTransfer(wordState, source, known, now) {
  if (!known || !wordState.skills) return;
  SKILL_NAMES.forEach(function (target) {
    if (target === source) return;
    var coefficient = learnedTransferCoefficient(source, target);
    var targetState = wordState.skills[target];
    if (!targetState || !coefficient || !targetState.h) return;
    // 不篡改目标能力 lastReview；已到期任务绝不因迁移而延期。
    if (targetState.nextReview && targetState.nextReview <= now) return;
    var base = targetState.baseH || targetState.h;
    var cap = base * 1.20;
    var bonus = Math.min(0.03, coefficient * 0.20);
    targetState.h = Math.min(cap, targetState.h * (1 + bonus));
    var targetProfile = getSkillProfile(target);
    var days = mmcNextInterval(targetState.h, targetState.d, targetProfile.policy);
    var proposed = now + days * 86400000;
    var maxAllowed = targetState.nextReview ? targetState.nextReview + (targetState.nextReview - (targetState.lastReview || now)) * 0.20 : proposed;
    targetState.nextReview = Math.min(proposed, maxAllowed);
  });
}

function updateSkillSrs(bookId, key, mode, known, wRec) {
  var skill = SKILL_MODE_MAP[mode];
  if (!skill) return;
  var now = Date.now();
  var wordState = getSrs(bookId, key);
  if (!wordState) return; // 旧版整词状态先由 updateSrs 建立
  if (!wordState.skills || typeof wordState.skills !== 'object') wordState.skills = {};
  var ss = wordState.skills[skill];
  var prof = getSkillProfile(skill);
  var theta = prof.theta || MMC_THETA_DEFAULT;
  var alpha = typeof prof.alpha === 'number' ? prof.alpha : 1;
  var policy = prof.policy;
  if (!ss) {
    var d0 = initialWordDifficulty(wRec || key);
    ss = { d: d0, h: mmcStartHalfLife(d0), reps: 0, lapses: 0,
      correct: 0, wrong: 0, lastReview: 0, nextReview: 0, reviewCount: 0 };
  }
  var elapsed = ss.lastReview ? Math.max(0.01, (now - ss.lastReview) / 86400000) : 0;
  var hBefore = ss.h, dBefore = ss.d;
  var pRecall = elapsed ? mmcRecallProbability(ss.h, elapsed, alpha) : 0.92;
  var pEval = Math.max(0.05, Math.min(0.98, pRecall));
  if (ss.lastReview) {
    ss.lastInterval = Math.max(0, elapsed);
    recordSkillMemoryReview(skill, elapsed, pRecall, hBefore, dBefore, known, ss._thetaPending || null);
  }
  resolveTransferEvidence(wordState, skill, known);
  if (known) {
    ss.h = mmcNextHalfLife(ss.h, pEval, ss.d, true, theta);
    ss.reps = (ss.reps || 0) + 1;
    ss.correct = (ss.correct || 0) + 1;
  } else {
    ss.h = mmcNextHalfLife(ss.h, pEval, ss.d, false, theta);
    ss.d = Math.min(18, ss.d + (theta.dInc || 2));
    ss.lapses = (ss.lapses || 0) + 1;
    ss.wrong = (ss.wrong || 0) + 1;
    ss.reps = 0;
  }
  ss.h = Math.max(0.4, Math.min(360, ss.h));
  ss.d = Math.max(1, Math.min(18, ss.d));
  ss.baseH = ss.baseH || ss.h;
  ss.lastReview = now;
  ss.reviewCount = (ss.reviewCount || 0) + 1;
  var days = mmcNextInterval(ss.h, ss.d, policy);
  ss.nextReview = now + Math.max(1, Math.min(365, days)) * 86400000;
  ss.predictedRecallAtNext = mmcRecallProbability(ss.h, days, alpha);
  // 留存本次真实状态转移的输入；下一次同能力测验的结果作为前瞻标签。
  ss._thetaPending = { h:hBefore, p:pEval, d:dBefore, known:known ? 1 : 0 };
  ss.status = ss.h >= 180 ? 'mastered' : (ss.reps >= 3 ? 'review' : 'learning');
  wordState.skills[skill] = ss;
  recordTransferSourceEvidence(wordState, skill, known, now);
  applyLearnedTransfer(wordState, skill, known, now);
  setSrs(bookId, key, wordState);
}
function chooseAdaptiveStudyMode(bookId, item, audioQuizOn, allowContext) {
  var ws = getSrs(bookId, item.key);
  if (!ws || !ws.skills) return null;
  var skills = SKILL_NAMES;
  var candidates = [];
  skills.forEach(function (name) {
    if (name === 'contextRecall' && allowContext === false) return;
    if (name === 'listening' || name === 'listeningRecall') {
      if (audioQuizOn === false) return;
    }
    var st = ws.skills[name];
    if (!st) { candidates.push({ name: name, due: true, score: 1.35 }); return; }
    var alpha = getSkillProfile(name).alpha || 1;
    var elapsed = st.lastReview ? Math.max(0, (Date.now() - st.lastReview) / 86400000) : 999;
    var recall = st.lastReview ? mmcRecallProbability(st.h, elapsed, alpha) : 0;
    var due = !st.nextReview || Date.now() >= st.nextReview;
    // 已到期任务优先；未到期时主动复习仍可选择记忆风险较高的能力。
    var urgency = 1 - recall;
    candidates.push({ name: name, due: due, score: (due ? 1 : 0) + urgency * 0.35 });
  });
  if (!candidates.length) return null;
  candidates.sort(function (a, b) { return b.score - a.score; });
  return SKILL_TO_MODE[candidates[0].name] || null;
}

function chooseDueSkillMode(bookId, item, audioQuizOn) {
  var ws = getSrs(bookId, item.key);
  if (!ws || !ws.skills) return chooseAdaptiveStudyMode(bookId, item, audioQuizOn, true);
  var now = Date.now(), candidates = [];
  SKILL_NAMES.forEach(function (name) {
    if ((name === 'listening' || name === 'listeningRecall') && audioQuizOn === false) return;
    var st = ws.skills[name];
    if (!st || !st.nextReview || st.nextReview > now) return;
    var alpha = getSkillProfile(name).alpha || 1;
    var elapsed = st.lastReview ? Math.max(0, (now - st.lastReview) / 86400000) : 999;
    var recall = st.lastReview ? mmcRecallProbability(st.h, elapsed, alpha) : 0;
    var overdueDays = Math.max(0, (now - st.nextReview) / 86400000);
    candidates.push({ name: name, score: (1 - recall) + Math.min(1, overdueDays / 7) * 0.25 });
  });
  if (!candidates.length) return null;
  candidates.sort(function (a, b) { return b.score - a.score; });
  return SKILL_TO_MODE[candidates[0].name] || null;
}

function recordStudyResult(known) {
  var s = state.studySession, item = currentStudyItem();
  if (!s || !item || s.recorded) return;
  s.recorded = true;
  updateSrs(s.bookId, item.key, known, item.w);
  updateSkillSrs(s.bookId, item.key, item.mode, known, item.w);
  addDaily(known);
  if (known) s.known++; else s.unknown++;
  // 答错：稍后重现，并自动降级成更简单的模式（默写→选词→看词）
  if (!known) {
    var rq = item.requeues || 0;
    if (rq < 2) {
      var nextMode = item.mode === 'spell' ? 'choice' : 'card';
      var copy = { w: item.w, key: item.key, mode: nextMode, requeues: rq + 1, options: null };
      var at = Math.min(s.queue.length, s.index + 4);
      s.queue.splice(at, 0, copy);
      s.requeued++;
    }
  }
}
function nextStudyItem() {
  var s = state.studySession;
  if (!s || s.done) return;
  clearTimeout(studySpeakTimer);
  s.index++;
  s.phase = 'question';
  s.recorded = false;
  s.flipped = false;
  s.lastKnown = null;
  s.lastChoice = null;
  s.spellValue = '';
  var finished = s.index >= s.queue.length;
  if (finished) {
    s.done = true;
    stopStudyAudio();
  }
  render();
  if (!finished) {
    var c = $('.study-card, .flashcard');
    if (c) {
      c.classList.add('card-enter');
      setTimeout(function () { c.classList.remove('card-enter'); }, 520);
    }
    autoPlayStudyWord(0);
  }
}
function answer(known) {
  var s = state.studySession;
  if (!s || s.done || s.phase !== 'question') return;
  var item = currentStudyItem();
  if (!item || item.mode !== 'card') return;
  hapticOnce(known ? 16 : 30);
  recordStudyResult(known);
  s.lastKnown = known;
  s.phase = 'reveal';
  s.flipped = true;
  // 无论认识与否都翻面显示释义，加深记忆
  var card = $('.flashcard');
  // 认识：卡片轻弹 + 绿色柔光；不认识：左右轻晃 + 红色柔光
  if (card) { card.classList.add('flipped', 'is-flipping', known ? 'fb-ok' : 'fb-no'); }
  // 单词条翻转时自动播放一遍单词读音
  try { speak(item.w.word); } catch (e) {}
  var actions = $('#studyActions');
  if (actions) actions.classList.add('hidden');
  var tag = $('#fcBackTag');
  if (tag) {
    tag.textContent = known ? '认识 ✓' : '不认识 · 再记一次';
    tag.className = 'fc-back-tag ' + (known ? 'ok' : 'no');
    // 结果标签弹入动画
    tag.classList.remove('verdict-pop'); void tag.offsetWidth; tag.classList.add('verdict-pop');
  }
  var panel = $('#cardRevealPanel');
  if (panel) {
    panel.innerHTML = '<div class="card-verdict ' + (known ? 'ok' : 'no') + '">' +
        (known ? '记得不错，再看一眼释义巩固一下' : '没关系，翻面记住它') + '</div>' +
      '<button class="btn primary big card-next-btn" data-action="study-next">下一题 →</button>';
    panel.classList.remove('hidden');
  }
  var tip = $('.study-tip');
  if (tip) tip.textContent = '按 Enter 或点「下一题」继续';
  setTimeout(function () { if (card) card.classList.remove('is-flipping'); }, 760);
}
function answerChoice(selected) {
  var s = state.studySession, item = currentStudyItem();
  if (!s || !item || s.phase !== 'question' || item.mode !== 'choice') return;
  var correct = String(selected || '').toLowerCase().trim() === String(item.w.word || '').toLowerCase().trim();
  s.lastChoice = selected;
  s.lastKnown = correct;
  hapticOnce(correct ? 16 : 30);
  recordStudyResult(correct);
  s.phase = 'feedback';
  render();
  // 进入反馈页自动播放一遍单词读音
  try { speak(item.w.word); } catch (e) {}
  // 连续答错 2 道听音题：询问是否不便听音频
  s.audioWrongStreak = correct ? 0 : (s.audioWrongStreak || 0) + 1;
  if (!correct) maybeAskAudioQuiz(s);
}
function submitSpell(reveal) {
  var s = state.studySession, item = currentStudyItem();
  if (!s || !item || s.phase !== 'question' || (item.mode !== 'spell' && item.mode !== 'context' && item.mode !== 'meaning')) return;
  var inp = $('#spellInput');
  var val = inp ? inp.value.trim() : '';
  if (!reveal && !val) { toast('请先输入单词'); if (inp) inp.focus(); return; }
  var norm = function (x) { return String(x || '').toLowerCase().replace(/[’']/g, "'").trim(); };
  var correct = !reveal && norm(val) === norm(item.w.word);
  s.spellValue = val;
  s.lastKnown = correct;
  if (inp) inp.blur();
  hapticOnce(correct ? 16 : 30);
  recordStudyResult(correct);
  s.phase = 'feedback';
  render();
  // 进入反馈页（听音默写 / 语境默写 / 看义写词）自动播放一遍单词读音
  try { speak(item.w.word); } catch (e) {}
  // 听音默写属于听音题：连续答错 2 次询问是否不便听音频（语境默写 / 看义写词不影响计数）
  if (item.mode === 'spell') {
    s.audioWrongStreak = correct ? 0 : (s.audioWrongStreak || 0) + 1;
    if (!correct) maybeAskAudioQuiz(s);
  }
}
/* ===== 间隔重复规划系统框架（SSP-MMC + SSP-MMC-Plus）=====
   - 记忆模型：DSR（难度 d、记忆稳定性/半衰期 h、回忆概率 R(t)=2^(-α·t/h)），状态转移采用可学习参数 θ 的 DHP 方程；
   - 框架闭环：复习日志 → 记忆预测校准（拟合个人 α）→ 值迭代重解随机最短路径 MDP → 更新个性化最优间隔策略；
   - 数据均只保存在本机，按账号隔离。 */
function defaultMemProfile() {
  return { v: 2, theta: Object.assign({}, MMC_THETA_DEFAULT), alpha: 1, targetHalfLife: 360,
    fitAt: 0, policyAt: 0, policyAlpha: 1, policy: null, stats: { n: 0, brier: null, lastFitN: 0 } };
}
function getMemProfile() {
  var p = lsGet(KEYS.memProfile, null);
  if (!p || typeof p !== 'object') p = defaultMemProfile();
  if (!p.theta) p.theta = Object.assign({}, MMC_THETA_DEFAULT);
  if (typeof p.alpha !== 'number' || !(p.alpha > 0)) p.alpha = 1;
  if (!p.stats) p.stats = { n: 0, brier: null, lastFitN: 0 };
  return p;
}
function saveMemProfile(p) { lsSet(KEYS.memProfile, p); }
function getMemLogs() { var a = lsGet(KEYS.memLog, []); return Array.isArray(a) ? a : []; }
function recordMemoryReview(elapsedDays, predictedP, hBefore, dBefore, known) {
  var logs = getMemLogs();
  logs.push({
    t: Math.round(elapsedDays * 1000) / 1000,
    h: Math.round(hBefore * 100) / 100,
    d: Math.round(dBefore * 10) / 10,
    p: Math.round(predictedP * 1000) / 1000,
    r: known ? 1 : 0,
    ts: Date.now()
  });
  if (logs.length > 500) logs = logs.slice(logs.length - 500);
  lsSet(KEYS.memLog, logs);
  maybeFitMemoryModel(logs);
}
var memFitBusy = false, memFitTimer = 0;
/* 框架迭代：每新增 12 条复习日志，后台重新校准记忆模型并按需重解最优策略 */
function maybeFitMemoryModel(logs) {
  if (memFitBusy) return;
  var p = getMemProfile();
  var lastN = (p.stats && p.stats.lastFitN) || 0;
  if (logs.length < 12 || logs.length - lastN < 12) return;
  clearTimeout(memFitTimer);
  memFitTimer = setTimeout(function () {
    if (memFitBusy) return;
    memFitBusy = true;
    try {
      var fit = mmcFitRecallCalibration(getMemLogs());
      if (fit) {
        p = getMemProfile();
        p.alpha = fit.alpha;
        p.fitAt = Date.now();
        p.stats = { n: fit.n, brier: Math.round(fit.brier * 1000) / 1000, lastFitN: getMemLogs().length, at: p.fitAt };
        saveMemProfile(p);
        if (!p.policy || Math.abs(p.alpha - (p.policyAlpha || 1)) >= 0.05) {
          setTimeout(function () {
            try {
              var prof = getMemProfile();
              prof.policy = mmcSolvePolicy(prof.theta, prof.alpha);
              prof.policyAt = Date.now();
              prof.policyAlpha = prof.alpha;
              saveMemProfile(prof);
              if (state.view === 'stats') render();
            } catch (e) {}
          }, 500);
        }
      }
    } catch (e) {}
    memFitBusy = false;
  }, 800);
}
function resetMemoryModel() {
  lsSet(KEYS.memLog, []);
  saveMemProfile(defaultMemProfile());
  toast('已重置记忆模型校准');
  render();
}
/* ===== SSP-MMC 记忆模型（Ye, Su & Cao, KDD 2022）：难度 d + 记忆半衰期 h + 回忆概率 R(t)=2^(-t/h) ===== */
function initialWordDifficulty(wRec) {
  var d = 5;
  try {
    var di = dailyInfo(wRec);
    d = di.tier === 0 ? 4 : (di.tier === 1 ? 5 : 6);
    var word = clsWordOf(wRec);
    if (word.length >= 9) d += 0.5;
    if (word.length >= 12) d += 0.5;
  } catch (e) {}
  return Math.max(1, Math.min(10, d));
}
/* 把旧版 level 间隔数据平滑迁移成 DSR 状态，已学进度不丢失 */
function migrateSrsState(s, wRec) {
  if (!s) return s;
  if (typeof s.h !== 'number' || !isFinite(s.h) || s.h <= 0) {
    var lv = typeof s.level === 'number' && s.level >= 0 ? s.level : 0;
    var oldDays = INTERVALS[Math.min(lv, INTERVALS.length - 1)] || 1;
    s.h = Math.max(1, Math.min(360, oldDays * 1.35));
    s.d = Math.max(1, Math.min(18, initialWordDifficulty(wRec || s.word || '') + Math.min(4, (s.wrong || 0) * 0.5)));
    s.reps = lv >= 1 ? lv : 0;
    s.lapses = s.wrong || 0;
    if (s.status !== 'mastered') s.status = lv >= 3 ? 'review' : 'learning';
  }
  s.d = Math.max(1, Math.min(18, typeof s.d === 'number' ? s.d : 5));
  s.reps = s.reps || 0;
  s.lapses = s.lapses || 0;
  s.level = typeof s.level === 'number' ? s.level : 0;
  return s;
}
function updateSrs(bookId, key, known, wRec) {
  var now = Date.now();
  var s = getSrs(bookId, key);
  var prof = getMemProfile();
  var theta = prof.theta, alpha = prof.alpha, policy = prof.policy;
  var isNew = !s || typeof s.level !== 'number' || s.level < 0;
  if (!s) s = { level: -1, correct: 0, wrong: 0, nextReview: 0, lastReview: 0 };
  if (isNew) {
    // 首次学习：按单词词频先验给出初始难度，再按 SSP-MMC 初始半衰期公式建立记忆状态
    s.d = initialWordDifficulty(wRec || key);
    s.h = mmcStartHalfLife(s.d);
    s.reps = 0; s.lapses = 0;
    s.correct = s.correct || 0; s.wrong = s.wrong || 0;
    s.level = 0;
    s.lastReview = now;
    if (known) {
      s.reps = 1; s.correct++;
      s.h = mmcNextHalfLife(s.h, 0.92, s.d, true, theta);
    } else {
      s.wrong++; s.lapses++;
      s.d = Math.min(18, s.d + 1);
      s.h = Math.max(0.4, s.h * 0.45);
    }
  } else {
    migrateSrsState(s, wRec);
    var elapsed = Math.max(0.01, (now - (s.lastReview || now)) / 86400000);
    var hBefore = s.h, dBefore = s.d;
    var p = mmcRecallProbability(s.h, elapsed, alpha);
    var pEval = Math.max(0.05, Math.min(0.98, p));
    recordMemoryReview(elapsed, p, hBefore, dBefore, known);
    s.lastReview = now;
    if (known) {
      s.h = mmcNextHalfLife(s.h, pEval, s.d, true, theta);
      s.reps++; s.correct++;
      s.level = Math.min(7, (typeof s.level === 'number' ? s.level : 0) + 1);
    } else {
      s.h = mmcNextHalfLife(s.h, pEval, s.d, false, theta);
      s.d = Math.min(18, s.d + (theta.dInc || 2));
      s.lapses++; s.wrong++; s.reps = 0;
      s.level = 0;
    }
  }
  s.h = Math.max(0.4, Math.min(360, s.h));
  var days = mmcNextInterval(s.h, s.d, policy);
  days = Math.max(1, Math.min(365, Math.round(days)));
  s.lastInterval = days;
  s.nextReview = now + days * 86400000;
  // 状态映射：记忆半衰期达到 180 天视为已掌握，复习成功 3 次以上进入复习中
  if (s.h >= 180) s.status = 'mastered';
  else if (s.reps >= 3) s.status = 'review';
  else s.status = 'learning';
  setSrs(bookId, key, s);
}

/* ---------- 学习记录 ---------- */
function viewStats() {
  var last7 = [];
  var max = 1;
  for (var i = 6; i >= 0; i--) {
    var d = state.daily[dayStr(-i)] || { known: 0, unknown: 0 };
    last7.push({ key: dayStr(-i), label: i === 0 ? '今天' : '周' + weekday(-i), known: d.known, unknown: d.unknown });
    max = Math.max(max, d.known + d.unknown);
  }
  var bars = last7.map(function (d) {
    var kh = Math.round(d.known / max * 160), uh = Math.round(d.unknown / max * 160);
    return '<div class="chart-col">' +
      '<div class="bar-stack" style="height:' + Math.max(kh + uh, 2) + 'px">' +
        '<div class="bar-seg unknown" style="height:' + uh + 'px"></div>' +
        '<div class="bar-seg known" style="height:' + kh + 'px"></div>' +
      '</div>' +
      '<div class="day">' + d.label + '</div>' +
    '</div>';
  }).join('');
  var books = getAllBooks().map(function (b) {
    var st = bookStats(b.id);
    return '<div class="book-progress-row"><div class="name">' + esc(b.name) + '</div>' +
      '<div class="track"><i style="width:' + st.pct + '%"></i></div>' +
      '<div class="p">' + st.pct + '%</div></div>';
  }).join('');

  var totalKnown = 0, totalUnknown = 0;
  Object.keys(state.daily).forEach(function (k) { totalKnown += state.daily[k].known || 0; totalUnknown += state.daily[k].unknown || 0; });

  var mp = getMemProfile(), mlogs = getMemLogs();
  var memCard = '<div class="chart-wrap glass memory-card" style="margin-top:16px">' +
    '<h2 style="margin:0 0 8px;font-size:17px">记忆模型（SSP-MMC-Plus 框架）</h2>' +
    '<p class="memory-desc">结合 KDD 2022 SSP-MMC 与 IEEE TKDE 2023 SSP-MMC-Plus：每次复习更新难度 d 与记忆稳定性 h，记录本机复习日志，交替校准记忆预测并用值迭代重解最优间隔策略。</p>' +
    '<div class="mem-grid">' +
      '<div><div class="n">' + mlogs.length + '</div><div class="l">本机复习日志</div></div>' +
      '<div><div class="n">×' + Number(mp.alpha).toFixed(2) + '</div><div class="l">记忆校准系数</div></div>' +
      '<div><div class="n">' + (mp.stats && mp.stats.brier != null ? mp.stats.brier : '—') + '</div><div class="l">预测误差 Brier</div></div>' +
      '<div><div class="n">' + (mp.policy ? '个性化' : '标准') + '</div><div class="l">复习策略表</div></div>' +
    '</div>' +
    '<button class="btn sm ghost" data-action="reset-memory-model">重置模型校准</button>' +
  '</div>';
  return '<section class="section">' +
    '<div class="section-head"><div><h2>学习记录</h2><span class="sub">坚持的力量看得见</span></div>' +
      '<button class="btn sm" data-action="go-home">← 返回</button></div>' +
    '<div class="stats-grid">' +
      '<div class="stat-box"><div class="n">' + totalKnown + '</div><div class="l">累计认识</div></div>' +
      '<div class="stat-box"><div class="n">' + totalUnknown + '</div><div class="l">累计巩固</div></div>' +
      '<div class="stat-box"><div class="n">' + totalMastered() + '</div><div class="l">已掌握单词</div></div>' +
      '<div class="stat-box"><div class="n">' + calcStreak() + '</div><div class="l">连续学习天数</div></div>' +
    '</div>' +
    memCard +
    '<div class="chart-wrap glass" style="margin-top:16px">' +
      '<h2 style="margin:0;font-size:17px">近 7 天背诵</h2>' +
      '<div class="legend"><span><i style="background:var(--success)"></i>认识</span><span><i style="background:var(--danger)"></i>巩固</span></div>' +
      '<div class="chart-bars">' + bars + '</div>' +
    '</div>' +
    '<div class="chart-wrap glass" style="margin-top:16px">' +
      '<h2 style="margin:0 0 10px;font-size:17px">各词库掌握进度</h2>' +
      books +
    '</div>' +
  '</section>';
}

/* ==================== 弹窗 ==================== */
var modalOpenScrollY = 0, pendingDeleteBookId = null, pendingDeleteKey = null, pendingDeleteWordKey = null, pendingDeleteKeys = null;
var modalOpenView = '', sheetCloseTimer = 0;
function openModal(html) {
  clearTimeout(sheetCloseTimer);
  var already = document.body.classList.contains('modal-open');
  if (!already) {
    modalOpenScrollY = getPageScrollY();
  }
  modalOpenView = state.view;
  document.body.classList.add('modal-open');
  $('#modalRoot').innerHTML = '<div class="overlay" id="overlay"><div class="modal">' + html + '</div></div>';
  lastVvh = -1; lastVvt = -1;
  if (typeof updateViewportVars === 'function') updateViewportVars();
}
/* ---------- iOS 风格底部弹出菜单（bottom sheet）：弹性滑入 / 可拖拽下滑关闭 ---------- */
function openSheet(html) {
  clearTimeout(sheetCloseTimer);
  var already = document.body.classList.contains('modal-open');
  if (!already) {
    modalOpenScrollY = getPageScrollY();
  }
  modalOpenView = state.view;
  document.body.classList.add('modal-open');
  $('#modalRoot').innerHTML = '<div class="overlay sheet-overlay" id="overlay"><div class="sheet" id="sheet">' +
    '<div class="sheet-grip" aria-hidden="true"></div>' + html + '</div></div>';
  lastVvh = -1; lastVvt = -1;
  if (typeof updateViewportVars === 'function') updateViewportVars();
  var sheet = $('#sheet');
  if (sheet) {
    void sheet.offsetWidth; // 先以 translateY(100%) 落位，再加 .open 触发弹性滑入
    sheet.classList.add('open');
    bindSheetDrag(sheet);
  }
}
function bindSheetDrag(sheet) {
  var startY = 0, dy = 0, dragging = false;
  sheet.addEventListener('pointerdown', function (e) {
    if (e.target.closest('button, a, input, textarea, select')) return;
    dragging = true; startY = e.clientY; dy = 0;
    sheet.classList.add('dragging');
    try { sheet.setPointerCapture(e.pointerId); } catch (err) {}
  });
  sheet.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    dy = Math.max(0, e.clientY - startY);
    sheet.style.transform = 'translateY(' + dy + 'px)';
  });
  var finish = function (e) {
    if (!dragging) return;
    dragging = false;
    sheet.classList.remove('dragging');
    sheet.style.transform = '';
    var h = sheet.getBoundingClientRect().height || 1;
    if (dy > Math.min(110, h * 0.26)) {
      closeModal();
    } else {
      sheet.classList.add('snap-back');
      setTimeout(function () { sheet.classList.remove('snap-back'); }, 300);
    }
  };
  sheet.addEventListener('pointerup', finish);
  sheet.addEventListener('pointercancel', finish);
}
function cleanupModalDom() {
  clearTimeout(sheetCloseTimer);
  var wasOpen = document.body.classList.contains('modal-open');
  $('#modalRoot').innerHTML = '';
  document.body.classList.remove('modal-open');
  document.body.classList.remove('ime-open');
  lastVvh = -1; lastVvt = -1;
  try {
    document.documentElement.style.removeProperty('--vvh');
    document.documentElement.style.removeProperty('--vvt');
  } catch (e) {}
  if (wasOpen && modalOpenView === state.view) setPageScrollY(modalOpenScrollY);
  if (typeof syncViewportVars === 'function') syncViewportVars();
  // 关闭弹窗后，底部导航高亮回到当前视图
  $$('.bn-item').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-page') === state.view); });
}
function closeModal() {
  var root = $('#modalRoot');
  var sheet = root ? root.querySelector('.sheet') : null;
  if (sheet && !sheet.classList.contains('closing')) {
    // 底部菜单：反向滑出约 200ms 后再清理
    sheet.classList.remove('open');
    sheet.classList.add('closing');
    var ov = root.querySelector('.overlay');
    if (ov) ov.classList.add('closing');
    clearTimeout(sheetCloseTimer);
    sheetCloseTimer = setTimeout(cleanupModalDom, 210);
    return;
  }
  cleanupModalDom();
}

function modalHead(title, desc) {
  return '<h2>' + esc(title) + '</h2><p class="desc-sm">' + desc + '</p>';
}

/* 单词文本解析 */
function stripWordNumbering(w) {
  return String(w || '').replace(/^\s*(?:\(?\d{1,4}\)|\d{1,4}\s*[.、．):：])\s*/, '').trim();
}
/* 清理历史上传词本里带序号前缀的单词（如「20. fling」），并迁移学习进度 */
function cleanupNumberedWords() {
  var changedBooks = false;
  state.customBooks.forEach(function (b) {
    if (!b || !b.words || !b.words.length) return;
    var seen = {}, map = {}, newWords = [], changed = false;
    b.words.forEach(function (w) {
      if (!w || !w.word) return;
      var orig = w.word;
      var cleaned = stripWordNumbering(orig);
      if (cleaned && cleaned !== orig) { w.word = cleaned; changed = true; }
      var k = wordKey(w);
      if (seen[k]) return;
      seen[k] = 1;
      newWords.push(w);
      var ok = String(orig).toLowerCase().trim();
      if (ok !== k) map[ok] = k;
    });
    if (changed || newWords.length !== b.words.length) {
      b.words = newWords;
      if (state.progress[b.id] && Object.keys(map).length) {
        Object.keys(map).forEach(function (oldK) {
          if (state.progress[b.id][oldK] && !state.progress[b.id][map[oldK]]) {
            state.progress[b.id][map[oldK]] = state.progress[b.id][oldK];
          }
          if (oldK !== map[oldK]) delete state.progress[b.id][oldK];
        });
        lsSet(KEYS.progress, state.progress);
      }
      changedBooks = true;
    }
  });
  if (changedBooks) lsSet(KEYS.custom, state.customBooks);
  return changedBooks;
}
function parseWordText(text) {
  var lines = String(text || '').replace(/\r/g, '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
  var seen = {}, out = [];
  lines.forEach(function (line) {
    line = line.replace(/^\s*(?:\(?\d{1,4}\)|\d{1,4}\s*[.、．):：])\s*/, '');
    var parts;
    if (line.indexOf('|') >= 0) parts = line.split('|');
    else if (line.indexOf('\t') >= 0) parts = line.split('\t');
    else if (line.indexOf(',') >= 0) parts = line.split(',');
    else parts = line.split(/\s{2,}/);
    parts = parts.map(function (p) { return p.trim(); });
    var w = stripWordNumbering(parts[0] || '');
    if (!w || seen[w.toLowerCase()]) return;
    if (/^(word|单词|vocabulary|词汇)$/i.test(w)) return;
    seen[w.toLowerCase()] = 1;
    var phonetic = '', meaning = '', example = '', trans = '';
    if (parts.length <= 2) { meaning = parts[1] || ''; }
    else { phonetic = parts[1] || ''; meaning = parts[2] || ''; example = parts[3] || ''; trans = parts[4] || ''; }
    out.push({ word: w, phonetic: phonetic, meaning: meaning || '（暂无释义）', example: example, exampleTranslation: trans });
  });
  return out;
}
var SAMPLE_TEXT = 'serendipity|/ˌserənˈdɪpəti/|n. 意外发现美好事物的运气|Finding this cafe was pure serendipity.|发现这家咖啡馆纯属机缘巧合。\nresilient|/rɪˈzɪliənt/|adj. 有韧性的；能快速恢复的|Children are often very resilient.|孩子们通常很有韧性。';

/* ===== 离线词典补充：导入单词后自动补全音标 / 词性 / 释义 / 例句 ===== */
var wordDictMap = null, wordDictPromise = null;
function loadWordDict() {
  if (wordDictMap) return Promise.resolve(wordDictMap);
  if (wordDictPromise) return wordDictPromise;
  wordDictPromise = new Promise(function (resolve) {
    function build() {
      var map = {}, raw = (typeof OCR_DICT_TSV !== 'undefined' && OCR_DICT_TSV) || '';
      if (!raw) { wordDictMap = map; resolve(map); return; }
      var lines = raw.split('\n'), i = 0, n = lines.length;
      // 分片构建索引，避免一次性解析 10 万词条阻塞输入框打字
      function step() {
        var end = Math.min(n, i + 5000);
        for (; i < end; i++) {
          var p = lines[i].split('\t');
          if (p[0]) map[p[0]] = (p[1] || '') + '\u0001' + (p[2] || '');
        }
        if (i < n) {
          if (window.requestIdleCallback) requestIdleCallback(step, { timeout: 40 }); else setTimeout(step, 0);
        } else {
          wordDictMap = map;
          resolve(map);
        }
      }
      step();
    }
    if (typeof OCR_DICT_TSV !== 'undefined') { build(); return; }
    var s = document.createElement('script');
    s.src = 'dictdata.js';
    s.onload = build;
    s.onerror = function () { wordDictMap = {}; wordDictPromise = null; resolve({}); };
    document.head.appendChild(s);
  });
  return wordDictPromise;
}
function parseDictEntry(val) {
  if (!val) return null;
  var idx = val.indexOf('\u0001');
  return { phonetic: val.slice(0, idx), meaning: val.slice(idx + 1) };
}
/* 常见不规则词形还原表（复数 / 过去式 / 过去分词 / 比较级等） */
var IRREGULAR_LEMMA = {
  am: 'be', is: 'be', are: 'be', was: 'be', were: 'be', been: 'be',
  went: 'go', gone: 'go', did: 'do', done: 'do', had: 'have', has: 'have',
  made: 'make', said: 'say', found: 'find', took: 'take', taken: 'take',
  came: 'come', saw: 'see', seen: 'see', gave: 'give', given: 'give',
  knew: 'know', known: 'know', grew: 'grow', grown: 'grow', drew: 'draw', drawn: 'draw',
  wrote: 'write', written: 'write', spoke: 'speak', spoken: 'speak',
  broke: 'break', broken: 'break', chose: 'choose', chosen: 'choose',
  drove: 'drive', driven: 'drive', ate: 'eat', eaten: 'eat', fell: 'fall', fallen: 'fall',
  felt: 'feel', kept: 'keep', slept: 'sleep', met: 'meet', paid: 'pay',
  told: 'tell', sold: 'sell', sent: 'send', spent: 'spend', built: 'build',
  bought: 'buy', brought: 'bring', thought: 'think', caught: 'catch', taught: 'teach',
  fought: 'fight', flew: 'fly', flown: 'fly', ran: 'run', began: 'begin', begun: 'begin',
  drank: 'drink', drunk: 'drink', sang: 'sing', sung: 'sing', swam: 'swim', swum: 'swim',
  rang: 'ring', rung: 'ring', rose: 'rise', risen: 'rise', threw: 'throw', thrown: 'throw',
  wore: 'wear', worn: 'wear', bore: 'bear', born: 'bear', borne: 'bear',
  tore: 'tear', torn: 'tear', swore: 'swear', sworn: 'swear',
  children: 'child', men: 'man', women: 'woman', feet: 'foot', teeth: 'tooth',
  mice: 'mouse', geese: 'goose', oxen: 'ox', people: 'person',
  wives: 'wife', knives: 'knife', wolves: 'wolf', leaves: 'leaf', halves: 'half',
  shelves: 'shelf', thieves: 'thief', loaves: 'loaf', calves: 'calf', selves: 'self',
  lives: 'life',
  better: 'good', best: 'good', worse: 'bad', worst: 'bad', further: 'far', farthest: 'far',
  lay: 'lie', lain: 'lie', laid: 'lay', led: 'lead', fed: 'feed', held: 'hold',
  stood: 'stand', understood: 'understand', won: 'win', lost: 'lose',
  forgot: 'forget', forgotten: 'forget', hid: 'hide', hidden: 'hide',
  rode: 'ride', ridden: 'ride', shone: 'shine', froze: 'freeze', frozen: 'freeze',
  stole: 'steal', stolen: 'steal', woke: 'wake', woken: 'wake',
  dealt: 'deal', meant: 'mean', heard: 'hear', dreamt: 'dream', learnt: 'learn', burnt: 'burn',
  beat: 'beat', beaten: 'beat', became: 'become', could: 'can', might: 'may', should: 'shall', would: 'will', must: 'must'
};
function wordFormCandidates(k) {
  var out = [], seen = {};
  function add(v) {
    if (!v || v === k || v.length < 2 || seen[v]) return;
    seen[v] = 1; out.push(v);
  }
  if (IRREGULAR_LEMMA[k]) add(IRREGULAR_LEMMA[k]);
  if (/ied$/.test(k)) add(k.slice(0, -3) + 'y');
  if (/ies$/.test(k)) add(k.slice(0, -3) + 'y');
  if (/(ses|xes|zes|ches|shes|oes)$/.test(k)) add(k.slice(0, -2));
  if (/es$/.test(k)) { add(k.slice(0, -1)); add(k.slice(0, -2)); }
  if (/s$/.test(k) && !/ss$/.test(k)) add(k.slice(0, -1));
  if (/ed$/.test(k)) {
    add(k.slice(0, -2));
    add(k.slice(0, -1));
    if (/([bcdfghjklmnpqrstvwxz])\1ed$/.test(k)) add(k.slice(0, -3));
  }
  if (/ing$/.test(k)) {
    add(k.slice(0, -3));
    add(k.slice(0, -3) + 'e');
    if (/ying$/.test(k)) add(k.slice(0, -4) + 'ie');
    if (/([bcdfghjklmnpqrstvwxz])\1ing$/.test(k)) add(k.slice(0, -4));
  }
  if (/ving$/.test(k)) add(k.slice(0, -4) + 'fe');
  if (/ier$/.test(k)) add(k.slice(0, -3) + 'y');
  if (/ier$/.test(k)) add(k.slice(0, -3) + 'y');
  if (/er$/.test(k)) {
    add(k.slice(0, -2));
    add(k.slice(0, -1));
    if (/([bcdfghjklmnpqrstvwxz])\1er$/.test(k)) add(k.slice(0, -3));
  }
  if (/iest$/.test(k)) add(k.slice(0, -4) + 'y');
  if (/est$/.test(k)) {
    add(k.slice(0, -3));
    add(k.slice(0, -2));
    if (/([bcdfghjklmnpqrstvwxz])\1est$/.test(k)) add(k.slice(0, -4));
  }
  if (/ily$/.test(k)) add(k.slice(0, -3) + 'y');
  if (/ly$/.test(k)) add(k.slice(0, -2));
  return out;
}
function lookupWordDict(word) {
  if (!wordDictMap) return null;
  var k = String(word || '').trim().toLowerCase();
  if (!k) return null;
  var variants = [k];
  if (/['’]/.test(k)) variants.push(k.replace(/['’]/g, ''));
  for (var i = 0; i < variants.length; i++) {
    var v = variants[i];
    var direct = parseDictEntry(wordDictMap[v]);
    if (direct) {
      if (!direct.phonetic) {
        var pforms = wordFormCandidates(v);
        for (var c = 0; c < pforms.length; c++) {
          var base = parseDictEntry(wordDictMap[pforms[c]]);
          if (base && base.phonetic) { direct.phonetic = base.phonetic; break; }
        }
      }
      if (direct.phonetic || direct.meaning) {
        direct.base = v; direct.exact = true;
        return direct;
      }
    }
    // 词形变化（复数、过去式、进行时等）回退到原形
    var forms = wordFormCandidates(v);
    for (var f = 0; f < forms.length; f++) {
      var be = parseDictEntry(wordDictMap[forms[f]]);
      if (be) {
        var note = '（' + forms[f] + ' 的词形变化）';
        return { phonetic: be.phonetic || '', meaning: (be.meaning || '') + note, base: forms[f], lemma: true };
      }
    }
    // 复合词：tree-like / bamboo-like 等按部分拼接
    if (v.indexOf('-') > 0) {
      var segs = v.split('-'), phs = [], means = [];
      for (var si = 0; si < segs.length; si++) {
        var e = parseDictEntry(wordDictMap[segs[si]]);
        if (e) {
          if (e.phonetic) phs.push(e.phonetic);
          if (e.meaning) means.push(e.meaning.split('；')[0].replace(/^[a-z]+\.\s*/i, '').slice(0, 16));
        } else if (segs[si]) means.push(segs[si]);
      }
      if (phs.length || means.length) return { phonetic: phs.join(' '), meaning: means.join(' + '), base: v, compound: true };
    }
  }
  return null;
}
var examWordIndex = null;
function getExamWordIndex() {
  if (examWordIndex) return examWordIndex;
  var idx = {};
  BUILTIN_BOOKS.forEach(function (b) { b.words.forEach(function (w) { idx[String(w.word || '').toLowerCase()] = w; }); });
  if (typeof FULL_PACKS !== 'undefined') FULL_PACKS.forEach(function (p) { p.words.forEach(function (w) { var k = String(w.word || '').toLowerCase(); if (!idx[k]) idx[k] = w; }); });
  examWordIndex = idx;
  return idx;
}
/* 释义占位判定与展示文案 */
function isMeaningPlaceholder(m) {
  var t = String(m == null ? '' : m).trim();
  return !t || t === '（暂无释义）' || t === '释义待补充' || t === '暂未查到释义';
}
function displayMeaning(w) {
  if (!w) return '';
  if (!isMeaningPlaceholder(w.meaning)) return String(w.meaning);
  if (w.dictState === 'missing') return '暂未查到释义';
  if (w.dictState === 'candidate' || w.onlineCand) return '释义待补充（有候选）';
  return '释义待补充';
}
/* 基于 ECDICT 的拼写纠正：仅接受编辑距离 1、且为高频共用词或考试词库收录的候选，
   优先同首字母、词频更高的词，避免把正确拼写误改成生僻词。 */
function buildDictEditCandidates(w) {
  var letters = 'abcdefghijklmnopqrstuvwxyz', out = [], seen = {}, i, j, c;
  function add(v) {
    if (!v || v === w || seen[v] || v.length < 2) return;
    seen[v] = 1; out.push(v);
  }
  for (i = 0; i < w.length - 1; i++) {
    if (w.charAt(i) !== w.charAt(i + 1)) add(w.slice(0, i) + w.charAt(i + 1) + w.charAt(i) + w.slice(i + 2));
  }
  for (i = 0; i < w.length; i++) add(w.slice(0, i) + w.slice(i + 1));
  for (i = 0; i < w.length; i++) for (j = 0; j < 26; j++) {
    c = letters.charAt(j);
    if (c !== w.charAt(i)) add(w.slice(0, i) + c + w.slice(i + 1));
  }
  for (i = 0; i <= w.length; i++) for (j = 0; j < 26; j++) {
    c = letters.charAt(j);
    add(w.slice(0, i) + c + w.slice(i));
  }
  return out;
}
function correctWordByDict(w) {
  if (!wordDictMap || !w || w.length < 3 || !/^[a-z]+$/.test(w)) return '';
  var lex = getOcrLex();
  var cands = buildDictEditCandidates(w);
  var best = '', bestScore = 1e18;
  for (var i = 0; i < cands.length; i++) {
    var c = cands[i];
    if (!wordDictMap[c]) continue;
    var rank = lex.rank[c];
    var isExam = lex.exam[c] !== undefined;
    if (rank === undefined && !isExam) continue;
    var score = (rank === undefined ? 30000 : rank) + (c.charAt(0) === w.charAt(0) ? 0 : 8000);
    if (score < bestScore) { bestScore = score; best = c; }
  }
  return best;
}
/* 本地优先解析：精确词条 → 词形还原 → ECDICT 拼写纠正；命中则无需联网 */
function localResolveWord(word) {
  var k = String(word || '').trim().toLowerCase();
  if (!k || !wordDictMap) return null;
  var info = lookupWordDict(k);
  if (info) {
    return { hit: true, info: info, word: k, corrected: false, base: info.base || k, via: info.lemma ? 'lemma' : 'exact' };
  }
  var fixed = correctWordByDict(k);
  if (fixed) {
    var finfo = lookupWordDict(fixed);
    if (finfo) return { hit: true, info: finfo, word: fixed, corrected: true, from: k, base: fixed, via: 'spell' };
  }
  return null;
}

/* 为一条单词记录补全缺失的音标、词性、释义与例句；已手动填写的内容不覆盖 */
function enrichWordRecord(w) {
  if (!w || !w.word) return w;
  var k = String(w.word).trim().toLowerCase();
  var info = lookupWordDict(k);
  var idx = getExamWordIndex(), exam = idx[k];
  if (!exam) {
    var forms = wordFormCandidates(k);
    for (var i = 0; i < forms.length; i++) { if (idx[forms[i]]) { exam = idx[forms[i]]; break; } }
  }
  if ((!w.phonetic || !String(w.phonetic).trim())) {
    if (info && info.phonetic) w.phonetic = info.phonetic;
    else if (exam && exam.phonetic) w.phonetic = exam.phonetic;
  }
  var placeholder = isMeaningPlaceholder(w.meaning);
  if (placeholder) {
    if (exam && exam.meaning && exam.example) w.meaning = exam.meaning;
    else if (info && info.meaning) w.meaning = info.meaning;
    else if (exam && exam.meaning) w.meaning = exam.meaning;
    else w.meaning = '（暂无释义）';
  } else if (info && info.meaning) {
    // 用户只填了中文释义时，自动补上词性前缀
    var posM = info.meaning.match(/^((?:n|v|vt|vi|adj|adv|prep|conj|pron|num|art|int|interj|aux|abbr|pl)\.)/i);
    if (posM && !/^(?:n|v|vt|vi|adj|adv|prep|conj|pron|num|art|int|interj|aux|abbr|pl)\./i.test(String(w.meaning).trim())) {
      w.meaning = posM[1] + ' ' + String(w.meaning).trim();
    }
  }
  if (!w.example && exam && exam.example) {
    w.example = exam.example;
    if (!w.exampleTranslation && exam.exampleTranslation) w.exampleTranslation = exam.exampleTranslation;
  }
  return w;
}

/* ===== 联网词典补充 ============================================================
   本地优先：导入前先做词形还原 + ECDICT 拼写纠正，本地能解决的不联网；
   缓存：联网成功结果永久保存在本机；查不到写负缓存 30 天内不重复查询；设备内同一单词只查询一次；
   网络：只发送单个英文单词（不上传图片与单词本），限并发 3、单请求 3 秒超时、失败最多重试 2 次且间隔递增；
   队列：导入不等待联网，未命中词标记「释义待补充」写入持久队列，后台补齐后自动更新；离线等待恢复网络；
   校验：在线返回词与原词相似度不足时不自动采用，只作为候选交由用户选择。
   ========================================================================== */
var ONLINE_CACHE_KEY = 'spell_online_dict_v2';
var ONLINE_LEGACY_CACHE_KEY = 'spell_online_dict_v1';
var ONLINE_NEG_KEY = 'spell_online_dict_neg_v1';
var ONLINE_NEG_TTL = 30 * 24 * 60 * 60 * 1000;
var ONLINE_TIMEOUT_MS = 3000;
var ONLINE_MAX_RETRIES = 2;
var ONLINE_RETRY_BASE_MS = 500;
var ONLINE_SIM_THRESHOLD = 0.78;
var DICT_CONCURRENCY = 3;
var ONLINE_REQ_CONCURRENCY = 3;
var onlineWordCache = null, onlineNegCache = null, onlineInflight = {};
var onlineStats = { requests: 0, retries: 0, maxConcurrent: 0 };
var onlineReqActive = 0, onlineReqQueue = [];

function dictSleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
function getOnlineWordCache() {
  if (!onlineWordCache) {
    var c = lsGet(ONLINE_CACHE_KEY, null);
    if (!c || typeof c !== 'object') c = {};
    var migrated = false;
    var legacy = lsGet(ONLINE_LEGACY_CACHE_KEY, {});
    if (legacy && typeof legacy === 'object') {
      Object.keys(legacy).forEach(function (k) {
        var e = legacy[k];
        if (!c[k] && e && (e.phonetic || e.meaning || e.example)) {
          c[k] = { phonetic: e.phonetic || '', meaning: e.meaning || '', example: e.example || '', ts: Date.now(), source: 'legacy', candidate: false };
          migrated = true;
        }
      });
    }
    onlineWordCache = c;
    if (migrated) lsSet(ONLINE_CACHE_KEY, c);
  }
  return onlineWordCache;
}
function saveOnlineWordCache() { try { lsSet(ONLINE_CACHE_KEY, onlineWordCache || {}); } catch (e) {} }
function getOnlineNegCache() {
  if (!onlineNegCache) {
    var c = lsGet(ONLINE_NEG_KEY, {});
    var now = Date.now(), out = {}, changed = false;
    if (c && typeof c === 'object') {
      Object.keys(c).forEach(function (k) {
        var t = +c[k] || 0;
        if (t && now - t < ONLINE_NEG_TTL) out[k] = t; else changed = true;
      });
    }
    onlineNegCache = out;
    if (changed) lsSet(ONLINE_NEG_KEY, out);
  }
  return onlineNegCache;
}
function isNegCached(word) {
  var c = getOnlineNegCache(), k = String(word || '').toLowerCase();
  var t = c[k];
  if (!t) return false;
  if (Date.now() - t >= ONLINE_NEG_TTL) { delete c[k]; lsSet(ONLINE_NEG_KEY, c); return false; }
  return true;
}
function markNegCached(word) {
  var c = getOnlineNegCache(), k = String(word || '').toLowerCase();
  c[k] = Date.now(); lsSet(ONLINE_NEG_KEY, c);
}
function hasLocalDictData(word) {
  var k = String(word || '').trim().toLowerCase();
  if (!k) return false;
  if (lookupWordDict(k)) return true;
  if (wordDictMap && correctWordByDict(k)) return true;
  var idx = getExamWordIndex();
  if (idx[k]) return true;
  var forms = wordFormCandidates(k);
  for (var i = 0; i < forms.length; i++) if (idx[forms[i]]) return true;
  return false;
}
function needsOnlineEnrich(w) {
  if (!w || !w.word) return false;
  var placeholder = isMeaningPlaceholder(w.meaning);
  var noPh = !w.phonetic || !String(w.phonetic).trim();
  if (placeholder) return true;
  if (noPh && !hasLocalDictData(w.word)) return true;
  return false;
}

/* ---------- 结果相似度校验 ---------- */
function normDictWord(s) { return String(s || '').trim().toLowerCase().replace(/[^a-z'-]/g, '').replace(/^['-]+|['-]+$/g, ''); }
function lemmaMatches(a, b) {
  if (a === b) return true;
  var fa = wordFormCandidates(a);
  if (fa.indexOf(b) >= 0) return true;
  var fb = wordFormCandidates(b);
  return fb.indexOf(a) >= 0;
}
function onlineSimilarity(a, b) {
  a = normDictWord(a); b = normDictWord(b);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (lemmaMatches(a, b)) return 0.95;
  var maxLen = Math.max(a.length, b.length);
  if (!maxLen) return 0;
  var d = editDist(a, b, maxLen);
  return Math.max(0, 1 - d / maxLen);
}

/* ---------- 网络请求：限并发 + 3s 超时 + 最多 2 次递增退避重试 ---------- */
function drainOnlineReqQueue() {
  while (onlineReqActive < ONLINE_REQ_CONCURRENCY && onlineReqQueue.length) {
    var fn = onlineReqQueue.shift();
    fn();
  }
}
function withOnlineReqSlot(task) {
  return new Promise(function (resolve) {
    function run() {
      onlineReqActive++;
      onlineStats.requests++;
      if (onlineReqActive > onlineStats.maxConcurrent) onlineStats.maxConcurrent = onlineReqActive;
      var p;
      try { p = Promise.resolve(task()); } catch (e) { p = Promise.resolve({ ok: false, status: 0, error: 'network', retryable: true }); }
      p.then(function (r) {
        onlineReqActive--;
        drainOnlineReqQueue();
        resolve(r || { ok: false, status: 0, error: 'network', retryable: true });
      }, function () {
        onlineReqActive--;
        drainOnlineReqQueue();
        resolve({ ok: false, status: 0, error: 'network', retryable: true });
      });
    }
    if (onlineReqActive < ONLINE_REQ_CONCURRENCY) run(); else onlineReqQueue.push(run);
  });
}
function retryOnlineOnce(runOnce) {
  var attempt = 0;
  function attemptOnce() {
    attempt++;
    return withOnlineReqSlot(runOnce).then(function (res) {
      if (res.ok || res.miss || res.status === 400 || res.status === 403 || res.retryable === false) return res;
      if (attempt > ONLINE_MAX_RETRIES) return res;
      onlineStats.retries++;
      var delay = ONLINE_RETRY_BASE_MS * Math.pow(2, attempt - 1); // 0.5s → 1s
      return dictSleep(delay).then(attemptOnce);
    });
  }
  return attemptOnce();
}
function fetchDictApiOnce(word) {
  return new Promise(function (resolve) {
    if (!window.fetch) { resolve({ ok: false, status: 0, error: 'network', retryable: true }); return; }
    var done = false;
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () {
      if (done) return;
      done = true;
      if (ctrl) { try { ctrl.abort(); } catch (e) {} }
      resolve({ ok: false, status: 0, error: 'timeout', retryable: true });
    }, ONLINE_TIMEOUT_MS);
    function finish(res) { if (done) return; done = true; clearTimeout(timer); resolve(res); }
    try {
      var opts = ctrl ? { signal: ctrl.signal } : {};
      fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(word), opts).then(function (r) {
        if (done) return;
        if (r.status === 404) { finish({ ok: false, status: 404, miss: true }); return; }
        if (!r.ok) {
          finish({ ok: false, status: r.status, retryable: r.status === 408 || r.status === 429 || r.status >= 500 });
          return;
        }
        return r.json().then(function (j) { finish({ ok: true, status: r.status, data: j }); }, function () { finish({ ok: false, status: r.status, error: 'json', retryable: true }); });
      }, function () { finish({ ok: false, status: 0, error: 'network', retryable: true }); });
    } catch (e) { finish({ ok: false, status: 0, error: 'network', retryable: true }); }
  });
}
function parseYoudaoPayload(query, data) {
  var entries = (data && data.data && data.data.entries) || (data && data.entries) || [];
  if (!entries.length) return null;
  var best = null;
  for (var i = 0; i < entries.length; i++) {
    var e = entries[i];
    if (!e || !e.explain) continue;
    var rawEntry = String(e.entry || '').trim();
    if (!rawEntry || /\s/.test(rawEntry)) continue; // 跳过词组 / 例句条目（只查单个单词）
    var score = onlineSimilarity(rawEntry, query);
    if (!best || score > best.score) best = { word: rawEntry, explain: String(e.explain).trim(), score: score };
  }
  return best;
}
function fetchYoudaoOnce(word) {
  return new Promise(function (resolve) {
    if (typeof document === 'undefined') { resolve({ ok: false, status: 0, retryable: false }); return; }
    var cbName = '__yd_cb_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var script = document.createElement('script');
    var done = false;
    var timer = setTimeout(function () { finish({ ok: false, status: 0, error: 'timeout', retryable: true }); }, ONLINE_TIMEOUT_MS);
    function finish(res) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (script.parentNode) script.parentNode.removeChild(script);
      setTimeout(function () { try { delete window[cbName]; } catch (e) { window[cbName] = undefined; } }, 3500);
      resolve(res);
    }
    window[cbName] = function (data) {
      if (done) return;
      var parsed = null;
      try { parsed = parseYoudaoPayload(word, data); } catch (e) { parsed = null; }
      if (!parsed) { finish({ ok: true, status: 200, data: null }); return; }
      finish({ ok: true, status: 200, data: parsed });
    };
    script.onerror = function () { finish({ ok: false, status: 0, error: 'network', retryable: true }); };
    script.src = 'https://dict.youdao.com/suggest?num=3&doctype=json&q=' + encodeURIComponent(word) + '&callback=' + encodeURIComponent(cbName);
    document.head.appendChild(script);
  });
}

/* ---------- 结果解析与相似度校验 ---------- */
function parseDictionaryEntry(entry) {
  var phonetic = '', parts = [], example = '';
  var posMap = { noun: 'n.', verb: 'v.', adjective: 'adj.', adverb: 'adv.', preposition: 'prep.', conjunction: 'conj.', pronoun: 'pron.', interjection: 'int.', exclamation: 'int.', numeral: 'num.', article: 'art.', determiner: 'det.', auxiliary: 'aux.' };
  if (!entry) return { phonetic: '', meaning: '', example: '' };
  if (entry.phonetic) phonetic = entry.phonetic;
  (entry.phonetics || []).forEach(function (p) { if (!phonetic && p && p.text) phonetic = p.text; });
  (entry.meanings || []).forEach(function (m) {
    var pos = posMap[String(m.partOfSpeech || '').toLowerCase()] || '';
    var defs = (m.definitions || []).filter(function (d) { return d && d.definition; });
    if (defs.length) {
      var d0 = String(defs[0].definition).replace(/\s+/g, ' ').trim();
      if (d0.length > 110) d0 = d0.slice(0, 108) + '…';
      if (parts.length < 3) parts.push((pos ? pos + ' ' : '') + d0);
      if (!example) {
        for (var i = 0; i < defs.length; i++) {
          if (defs[i].example) { example = String(defs[i].example).trim(); break; }
        }
      }
    }
  });
  if (phonetic) {
    phonetic = String(phonetic).trim();
    if (phonetic && !/^\/.*\/$/.test(phonetic)) phonetic = '/' + phonetic.replace(/^\/+|\/+$/g, '') + '/';
  }
  return { phonetic: phonetic, meaning: parts.join('；'), example: example };
}
function evalDictResult(key, res) {
  if (!res || res.miss || res.status === 404) return { state: 'miss' };
  if (!res.ok) return { state: 'error' };
  var data = res.data;
  if (!Array.isArray(data) || !data.length) return { state: 'miss' };
  var best = null;
  for (var i = 0; i < data.length; i++) {
    var e = data[i]; if (!e) continue;
    var w = normDictWord(e.word || key) || key;
    var score = onlineSimilarity(w, key);
    if (!best || score > best.score) best = { entry: e, word: w, score: score };
  }
  if (!best) return { state: 'miss' };
  var info = parseDictionaryEntry(best.entry);
  if (!info.phonetic && !info.meaning && !info.example) return { state: 'miss' };
  if (best.score >= ONLINE_SIM_THRESHOLD) return { state: 'hit', info: info, score: best.score, source: 'dictionaryapi', word: best.word };
  return { state: 'candidate', candidate: { word: best.word, phonetic: info.phonetic, meaning: info.meaning, example: info.example, score: best.score }, score: best.score };
}
function evalYoudaoResult(key, res) {
  if (!res) return { state: 'error' };
  if (res.miss) return { state: 'miss' };
  if (!res.ok) return { state: 'error' };
  var best = res.data;
  if (!best || !best.explain) return { state: 'miss' };
  var info = { phonetic: '', meaning: best.explain, example: '' };
  if (best.score >= ONLINE_SIM_THRESHOLD) return { state: 'hit', info: info, score: best.score, source: 'youdao', word: best.word };
  return { state: 'candidate', candidate: { word: best.word, phonetic: '', meaning: best.explain, example: '', score: best.score }, score: best.score };
}
function combineOnlineResults(key, dRes, yRes) {
  var dr = evalDictResult(key, dRes), yr = evalYoudaoResult(key, yRes);
  var hitD = dr.state === 'hit', hitY = yr.state === 'hit';
  if (hitD || hitY) {
    var info = {
      phonetic: (hitD && dr.info.phonetic) || (hitY && yr.info.phonetic) || '',
      meaning: (hitY && yr.info.meaning) || (hitD && dr.info.meaning) || '',
      example: (hitD && dr.info.example) || (hitY && yr.info.example) || ''
    };
    return { status: 'hit', info: info, score: Math.max(dr.score || 0, yr.score || 0), source: (hitD ? 'dictionaryapi' : '') + (hitY ? (hitD ? '+youdao' : 'youdao') : '') };
  }
  if (dr.state === 'candidate' || yr.state === 'candidate') {
    var pick = (dr.state === 'candidate' && yr.state === 'candidate') ? ((dr.score || 0) >= (yr.score || 0) ? dr : yr) : (dr.state === 'candidate' ? dr : yr);
    var c = pick.candidate;
    var other = pick === dr ? yr : dr;
    if (other.state === 'candidate' && normDictWord(other.candidate.word) === normDictWord(c.word)) {
      c.phonetic = c.phonetic || other.candidate.phonetic || '';
      // 同一候选词时优先使用有道中文释义，音标/例句由 Free Dictionary 补齐
      var zhMeaning = (yr.state === 'candidate' && yr.candidate.meaning) || '';
      var enMeaning = (dr.state === 'candidate' && dr.candidate.meaning) || '';
      if (yr.state === 'candidate' && dr.state === 'candidate') c.meaning = zhMeaning || enMeaning || c.meaning || '';
      else c.meaning = c.meaning || other.candidate.meaning || '';
      c.example = c.example || other.candidate.example || '';
    }
    return { status: 'candidate', candidate: c };
  }
  if (dr.state === 'miss' && yr.state === 'miss') return { status: 'miss' };
  return { status: 'error' };
}

function lookupOnlineWord(word, opts) {
  var key = String(word || '').trim().toLowerCase();
  if (!key || !/^[a-z][a-z'-]{1,30}$/.test(key)) return Promise.resolve({ status: 'miss' });
  // 网关层再次兜底本地解析：本地词典 / 词形还原 / ECDICT 纠正能解决的绝不再联网
  var localRes = wordDictMap ? localResolveWord(key) : null;
  if (localRes && localRes.hit && localRes.info && (localRes.info.phonetic || localRes.info.meaning)) {
    if (!(opts && opts.forPhonetic && !localRes.info.phonetic)) {
      return Promise.resolve({ status: 'local', info: localRes.info, word: localRes.word });
    }
  }
  var cache = getOnlineWordCache();
  if (cache[key]) {
    var ce = cache[key];
    if (ce.candidate) {
      return Promise.resolve({ status: 'candidate', candidate: { word: ce.word || key, phonetic: ce.phonetic || '', meaning: ce.meaning || '', example: ce.example || '', score: ce.score || 0 } });
    }
    return Promise.resolve({ status: 'hit', info: { phonetic: ce.phonetic || '', meaning: ce.meaning || '', example: ce.example || '' } });
  }
  if (isNegCached(key)) return Promise.resolve({ status: 'neg' });
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve({ status: 'offline' });
  if (!window.fetch) return Promise.resolve({ status: 'offline' });
  if (onlineInflight[key]) return onlineInflight[key];
  var p = Promise.all([
    retryOnlineOnce(function () { return fetchDictApiOnce(key); }),
    retryOnlineOnce(function () { return fetchYoudaoOnce(key); })
  ]).then(function (res) {
    return combineOnlineResults(key, res[0], res[1]);
  }).catch(function () { return { status: 'error' }; }).then(function (result) {
    delete onlineInflight[key];
    if (result.status === 'hit' && result.info) {
      cache[key] = { phonetic: result.info.phonetic || '', meaning: result.info.meaning || '', example: result.info.example || '', ts: Date.now(), source: result.source || 'online', candidate: false };
      saveOnlineWordCache();
    } else if (result.status === 'candidate' && result.candidate) {
      var c = result.candidate;
      cache[key] = { word: c.word || key, phonetic: c.phonetic || '', meaning: c.meaning || '', example: c.example || '', score: c.score || 0, ts: Date.now(), source: 'online', candidate: true };
      saveOnlineWordCache();
    } else if (result.status === 'miss') {
      markNegCached(key);
    }
    return result;
  });
  onlineInflight[key] = p;
  return p;
}
/* 兼容旧调用：仅返回可自动采用的结果（候选/查不到/失败返回 null） */
function fetchOnlineWordInfo(word, opts) {
  return lookupOnlineWord(word, opts).then(function (res) {
    if (res && res.status === 'hit' && res.info) return res.info;
    return null;
  });
}
function applyOnlineInfoToWord(w, info) {
  if (!w || !info) return false;
  var changed = false;
  if ((!w.phonetic || !String(w.phonetic).trim()) && info.phonetic) { w.phonetic = info.phonetic; changed = true; }
  if (isMeaningPlaceholder(w.meaning) && info.meaning) { w.meaning = info.meaning; changed = true; }
  else if (!isMeaningPlaceholder(w.meaning) && info.meaning) {
    var m = String(info.meaning).match(/^((?:n|v|vt|vi|adj|adv|prep|conj|pron|num|art|int|interj|aux|abbr|pl)\.)/i);
    if (m && !/^(?:n|v|vt|vi|adj|adv|prep|conj|pron|num|art|int|interj|aux|abbr|pl)\./i.test(String(w.meaning).trim())) {
      w.meaning = m[1] + ' ' + String(w.meaning).trim();
      changed = true;
    }
  }
  if (!w.example && info.example) { w.example = info.example; changed = true; }
  return changed;
}

/* ---------- 导入前本地处理：精确/词形还原/拼写纠正 + 应用本地缓存 ---------- */
function prepareWordsLocally(words) {
  var stats = { filled: 0, localFilled: 0, fixed: 0, pending: [] };
  (words || []).forEach(function (w) {
    if (!w || !w.word) return;
    var beforeKey = wordKey(w);
    var beforePlaceholder = isMeaningPlaceholder(w.meaning);
    var res = localResolveWord(beforeKey);
    if (res && res.corrected) {
      w.word = res.word;
      w.localCorrection = beforeKey;
      stats.fixed++;
    }
    enrichWordRecord(w);
    if (beforePlaceholder && !isMeaningPlaceholder(w.meaning)) stats.localFilled++;
    var key = wordKey(w);
    if (needsOnlineEnrich(w)) {
      var cache = getOnlineWordCache();
      var ce = cache[key];
      if (ce) {
        if (ce.candidate) {
          w.onlineCand = { word: ce.word || key, phonetic: ce.phonetic || '', meaning: ce.meaning || '', example: ce.example || '', score: ce.score || 0 };
          w.dictState = 'candidate'; w.dictAt = Date.now();
        } else {
          applyOnlineInfoToWord(w, ce);
          w.dictState = 'filled'; w.dictAt = Date.now();
          stats.filled++;
        }
      } else if (isNegCached(key)) {
        w.dictState = 'missing'; w.dictAt = Date.now();
      } else {
        w.dictState = 'pending';
        stats.pending.push(w);
      }
    }
  });
  return stats;
}

function queueDictForWords(bookId, words) {
  var n = 0;
  (words || []).forEach(function (w) {
    if (!w || !needsOnlineEnrich(w)) return;
    if (w.onlineCand || w.dictState === 'candidate' || w.dictState === 'missing') return;
    w.dictState = 'pending';
    enqueueDictWord(bookId, w.word);
    n++;
  });
  return n;
}
function dedupeWordsByKey(words, existingMap) {
  var out = [], skipped = 0;
  (words || []).forEach(function (w) {
    var k = wordKey(w);
    if (!k || existingMap[k]) { skipped++; return; }
    existingMap[k] = 1;
    out.push(w);
  });
  return { list: out, skipped: skipped };
}

/* ---------- 待补充队列（持久化，后台限并发 3 逐个补齐，离线自动等待恢复） ---------- */
var dictQueue = null, dictQueueRunning = false, dictQueuePaused = false;
var dictQueueState = 'idle', dictQueueWaitUntil = 0, dictQueueTimer = 0;
var dictRunStats = { filled: 0, missing: 0, candidate: 0 };
function getDictQueue() {
  if (!dictQueue) {
    var q = lsGet(KEYS.dictQueue, []);
    dictQueue = Array.isArray(q) ? q.filter(function (t) { return t && t.bookId && t.word; }) : [];
  }
  return dictQueue;
}
function saveDictQueue() { try { lsSet(KEYS.dictQueue, dictQueue || []); } catch (e) {} }
function enqueueDictWord(bookId, word) {
  var k = wordKey({ word: word });
  if (!bookId || !k) return;
  var q = getDictQueue();
  for (var i = 0; i < q.length; i++) if (q[i].bookId === bookId && q[i].word === k) return;
  q.push({ bookId: bookId, word: k, ts: Date.now() });
  saveDictQueue();
}
function removeDictQueueForWord(bookId, key) {
  var q = getDictQueue(), out = q.filter(function (t) { return !(t.bookId === bookId && t.word === key); });
  if (out.length !== q.length) { dictQueue = out; saveDictQueue(); }
}
function removeDictQueueForBook(bookId) {
  var q = getDictQueue(), out = q.filter(function (t) { return t.bookId !== bookId; });
  if (out.length !== q.length) { dictQueue = out; saveDictQueue(); }
}
function findBookWord(bookId, key) {
  var b = getBook(bookId);
  if (!b || b.builtin) return null;
  for (var i = 0; i < b.words.length; i++) {
    if (wordKey(b.words[i]) === key) return { book: b, word: b.words[i] };
  }
  return null;
}
function setDictQueueState(st) {
  if (dictQueueState !== st) {
    var wasRunning = dictQueueState === 'running';
    dictQueueState = st;
    if (wasRunning && st === 'idle') {
      var s = dictRunStats;
      if (s.filled || s.missing || s.candidate) {
        var parts = [];
        if (s.filled) parts.push('补齐 ' + s.filled + ' 个');
        if (s.candidate) parts.push('候选待确认 ' + s.candidate + ' 个');
        if (s.missing) parts.push('查不到 ' + s.missing + ' 个');
        toast('释义补充完成：' + parts.join('，'));
      }
      dictRunStats = { filled: 0, missing: 0, candidate: 0 };
    }
  }
  updateDictStatusUI();
}
function scheduleDictQueueRetry(ms) {
  if (dictQueueTimer) clearTimeout(dictQueueTimer);
  dictQueueTimer = setTimeout(function () {
    dictQueueTimer = 0;
    dictQueueWaitUntil = 0;
    dictQueuePaused = false;
    pumpDictQueue();
  }, Math.max(500, ms || 1500));
}
function kickDictQueue(force) {
  if (force) {
    dictQueuePaused = false;
    dictQueueWaitUntil = 0;
    if (dictQueueTimer) { clearTimeout(dictQueueTimer); dictQueueTimer = 0; }
  }
  pumpDictQueue();
}
function processDictQueueTask(task) {
  var found = findBookWord(task.bookId, task.word);
  if (!found) return Promise.resolve('done');
  if (!needsOnlineEnrich(found.word)) {
    if (found.word.dictState === 'pending') {
      found.word.dictState = 'filled';
      found.word.dictAt = Date.now();
      lsSet(KEYS.custom, state.customBooks);
      updateDictWordUI(found.book.id, task.word);
    }
    return Promise.resolve('done');
  }
  return lookupOnlineWord(found.word.word).then(function (res) {
    var f = findBookWord(task.bookId, task.word);
    if (!f) return 'done';
    var w = f.word;
    if ((res.status === 'hit' || res.status === 'local') && res.info) {
      var oldKey = wordKey(w);
      var newKey = oldKey;
      if (res.status === 'local' && res.word && res.word !== oldKey) {
        // 历史遗留的拼写错误词：本地纠正后同步迁移学习进度
        newKey = res.word;
        w.word = res.word;
        w.localCorrection = oldKey;
        if (state.progress[f.book.id] && state.progress[f.book.id][oldKey] && !state.progress[f.book.id][newKey]) {
          state.progress[f.book.id][newKey] = state.progress[f.book.id][oldKey];
          delete state.progress[f.book.id][oldKey];
          lsSet(KEYS.progress, state.progress);
        }
      }
      applyOnlineInfoToWord(w, res.info);
      w.dictState = 'filled'; w.dictAt = Date.now();
      delete w.onlineCand;
      dictRunStats.filled++;
      lsSet(KEYS.custom, state.customBooks);
      updateDictWordUI(f.book.id, newKey);
      return 'done';
    }
    if (res.status === 'candidate' && res.candidate) {
      w.onlineCand = res.candidate;
      w.dictState = 'candidate'; w.dictAt = Date.now();
      dictRunStats.candidate++;
      lsSet(KEYS.custom, state.customBooks);
      updateDictWordUI(f.book.id, task.word);
      return 'done';
    }
    if (res.status === 'miss' || res.status === 'neg') {
      w.dictState = 'missing'; w.dictAt = Date.now();
      dictRunStats.missing++;
      lsSet(KEYS.custom, state.customBooks);
      updateDictWordUI(f.book.id, task.word);
      return 'done';
    }
    w.dictState = 'pending';
    lsSet(KEYS.custom, state.customBooks);
    updateDictWordUI(f.book.id, task.word);
    return res.status === 'offline' ? 'offline' : 'retry';
  }).catch(function () { return 'retry'; });
}
function pumpDictQueue() {
  if (dictQueueRunning) return;
  var q = getDictQueue();
  if (!q.length) { dictQueueRunning = false; setDictQueueState('idle'); return; }
  if (navigator.onLine === false) { dictQueueRunning = false; setDictQueueState('offline'); return; }
  if (Date.now() < dictQueueWaitUntil && !dictQueuePaused) { setDictQueueState('waiting'); scheduleDictQueueRetry(dictQueueWaitUntil - Date.now()); return; }
  if (dictQueuePaused) { dictQueueRunning = false; setDictQueueState('waiting'); scheduleDictQueueRetry(Math.max(1000, dictQueueWaitUntil - Date.now())); return; }
  dictQueueRunning = true;
  setDictQueueState('running');
  var active = 0;
  function terminate() {
    dictQueueRunning = false;
    var q2 = getDictQueue();
    if (!q2.length) { dictQueuePaused = false; setDictQueueState('idle'); return; }
    if (navigator.onLine === false) { setDictQueueState('offline'); return; }
    if (dictQueuePaused || Date.now() < dictQueueWaitUntil) {
      setDictQueueState('waiting');
      scheduleDictQueueRetry(Math.max(1000, dictQueueWaitUntil - Date.now()));
      return;
    }
    setDictQueueState('pending');
    setTimeout(pumpDictQueue, 0);
  }
  function launch() {
    while (active < DICT_CONCURRENCY && !dictQueuePaused) {
      var qq = getDictQueue();
      if (!qq.length) break;
      var task = qq.shift();
      saveDictQueue();
      active++;
      (function (task) {
        processDictQueueTask(task).then(function (outcome) {
          active--;
          if (outcome === 'retry' || outcome === 'offline') {
            var q3 = getDictQueue();
            q3.unshift(task); saveDictQueue();
            dictQueuePaused = true;
            dictQueueWaitUntil = Date.now() + (outcome === 'offline' ? 15000 : 12000);
          }
          if (active === 0) terminate(); else launch();
        }, function () {
          active--;
          var q4 = getDictQueue();
          q4.unshift(task); saveDictQueue();
          dictQueuePaused = true;
          dictQueueWaitUntil = Date.now() + 12000;
          if (active === 0) terminate(); else launch();
        });
      })(task);
    }
    if (active === 0) terminate();
  }
  launch();
}

/* ---------- 释义状态 UI ---------- */
function getBookDictCounts(b) {
  var c = { filled: 0, pending: 0, missing: 0, candidate: 0, fixed: 0 };
  ((b && b.words) || []).forEach(function (w) {
    if (!w) return;
    if (w.localCorrection) c.fixed++;
    if (w.onlineCand || w.dictState === 'candidate') c.candidate++;
    else if (isMeaningPlaceholder(w.meaning)) {
      if (w.dictState === 'missing') c.missing++; else c.pending++;
    } else c.filled++;
  });
  return c;
}
function dictQueueStatusLine(c) {
  var q = getDictQueue();
  if (c.pending > 0) {
    if (navigator.onLine === false) return '无网络：已进入待补充队列，恢复网络后自动继续';
    if (dictQueueRunning) return '后台联网补充中，可先正常使用';
    if (q.length && (dictQueuePaused || Date.now() < dictQueueWaitUntil)) return '网络异常，稍后自动重试';
    return '待补充词将在后台自动联网补齐';
  }
  if (c.candidate > 0) return '有在线候选释义待确认，请点击查看';
  if (c.missing > 0) return '查不到的词 30 天内不再重复联网查询';
  return '本地词典与在线补充已全部完成';
}
function dictStatusInnerHtml(b) {
  var c = getBookDictCounts(b);
  var chips = '<span class="ds-chip filled">已补齐 ' + c.filled + '</span>' +
    '<span class="ds-chip pending' + (c.pending ? ' on' : '') + '">待补充 ' + c.pending + '</span>' +
    '<span class="ds-chip missing' + (c.missing ? ' on' : '') + '">查不到 ' + c.missing + '</span>' +
    (c.candidate ? '<span class="ds-chip cand on">候选 ' + c.candidate + '</span>' : '') +
    (c.fixed ? '<span class="ds-chip fix">已纠正拼写 ' + c.fixed + '</span>' : '');
  return '<div class="ds-head"><span class="ds-title">释义补充</span>' +
    '<span class="ds-status">' + esc(dictQueueStatusLine(c)) + '</span>' +
    (c.pending ? '<button type="button" class="ds-action" data-action="retry-dict-queue">立即补充</button>' : '') +
  '</div><div class="ds-chips">' + chips + '</div>';
}
function dictStatusPanelHtml(b) {
  if (!b || b.builtin || !b.words || !b.words.length) return '';
  return '<div class="dict-status glass" id="dictStatus">' + dictStatusInnerHtml(b) + '</div>';
}
function wordMeaningHtml(w) {
  if (isMeaningPlaceholder(w.meaning)) {
    if (w.dictState === 'missing') return '<span class="dict-placeholder missing">暂未查到释义</span>';
    if (w.dictState === 'candidate' || w.onlineCand) return '<span class="dict-placeholder cand">释义待补充</span>';
    return '<span class="dict-placeholder pending">释义待补充</span>';
  }
  var h = esc(w.meaning);
  if (w.dictState === 'filled') h += ' <span class="dict-tag filled">已补齐</span>';
  if (w.localCorrection) h += '<div class="dict-note">已纠正拼写：' + esc(w.localCorrection) + ' → ' + esc(w.word) + '</div>';
  return h;
}
function wordDictExtraHtml(w) {
  var h = '';
  if (w.onlineCand) {
    var c = w.onlineCand;
    var preview = String(c.meaning || '').replace(/\s+/g, ' ');
    if (preview.length > 26) preview = preview.slice(0, 24) + '…';
    h += '<div class="dict-cand-line"><span class="dict-tag cand">候选释义</span> ' +
      '<span class="dc-word">' + esc(c.word || '') + '</span> ' + esc(preview) +
      ' <button type="button" class="dict-link-btn" data-action="open-dict-cand" data-key="' + esc(wordKey(w)) + '">查看并选择</button></div>';
  }
  if (w.dictState === 'missing' && isMeaningPlaceholder(w.meaning)) {
    h += '<div class="dict-note">在线未查到匹配释义，30 天内不再重复查询，可点 ✎ 手动补充</div>';
  }
  return h;
}
function updateDictStatusUI() {
  var el = document.getElementById('dictStatus');
  if (!el) return;
  var b = getBook(state.bookId);
  if (!b || b.builtin) return;
  el.innerHTML = dictStatusInnerHtml(b);
}
function updateDictWordUI(bookId, key) {
  updateDictStatusUI();
  if (state.view !== 'detail' || state.bookId !== bookId || state.selectMode) return;
  var b = getBook(bookId);
  if (!b || b.builtin) return;
  var w = null;
  for (var i = 0; i < b.words.length; i++) if (wordKey(b.words[i]) === key) { w = b.words[i]; break; }
  if (!w) return;
  var rows = document.querySelectorAll('#wordList .word-row');
  for (var j = 0; j < rows.length; j++) {
    if (rows[j].getAttribute('data-key') === key) {
      var tmp = document.createElement('div');
      tmp.innerHTML = wordRowHtml(b, w, false);
      if (tmp.firstChild) rows[j].parentNode.replaceChild(tmp.firstChild, rows[j]);
      break;
    }
  }
}
function retryPendingDictForBook(bookId) {
  var b = getBook(bookId);
  if (!b || b.builtin) return 0;
  var n = 0, changed = false;
  (b.words || []).forEach(function (w) {
    if (!w || !needsOnlineEnrich(w)) return;
    if (w.onlineCand || w.dictState === 'missing' || w.dictState === 'candidate') return;
    if (w.dictState !== 'pending') { w.dictState = 'pending'; changed = true; }
    enqueueDictWord(b.id, w.word);
    n++;
  });
  if (changed) lsSet(KEYS.custom, state.customBooks);
  return n;
}
function openDictCandSheet(key) {
  var b = getBook(state.bookId);
  if (!b || b.builtin) return;
  var w = null;
  for (var i = 0; i < b.words.length; i++) if (wordKey(b.words[i]) === key) { w = b.words[i]; break; }
  if (!w || !w.onlineCand) { toast('没有待确认的候选释义'); return; }
  var c = w.onlineCand;
  var pct = Math.round((c.score || 0) * 100);
  openSheet(
    '<div class="sheet-title">确认在线候选释义</div>' +
    '<div class="sheet-sub">在线返回的「' + esc(c.word || '') + '」与「' + esc(w.word) + '」相似度约 ' + pct + '%，未达到自动采用标准，请确认是否使用。</div>' +
    '<div class="dict-cand-card">' +
      '<div class="dcc-word">' + esc(c.word || w.word) + (c.phonetic ? '<span class="dcc-ph">' + esc(c.phonetic) + '</span>' : '') + '</div>' +
      '<div class="dcc-mean">' + esc(c.meaning || '（无释义）') + '</div>' +
      (c.example ? '<div class="dcc-ex">' + esc(c.example) + '</div>' : '') +
    '</div>' +
    '<div class="sheet-actions">' +
      '<button class="sheet-btn primary" data-action="accept-dict-cand" data-key="' + esc(key) + '">采用此释义</button>' +
      '<button class="sheet-btn danger" data-action="dismiss-dict-cand" data-key="' + esc(key) + '">忽略，标记查不到</button>' +
    '</div>' +
    '<button class="sheet-btn cancel" data-action="close-modal">关闭</button>'
  );
}
function acceptDictCandidate(key) {
  var b = getBook(state.bookId);
  if (!b || b.builtin) { closeModal(); return; }
  var w = null;
  for (var i = 0; i < b.words.length; i++) if (wordKey(b.words[i]) === key) { w = b.words[i]; break; }
  if (!w || !w.onlineCand) { closeModal(); return; }
  var c = w.onlineCand;
  applyOnlineInfoToWord(w, c);
  w.dictState = 'filled'; w.dictAt = Date.now();
  delete w.onlineCand;
  var cache = getOnlineWordCache();
  cache[key] = { phonetic: c.phonetic || '', meaning: c.meaning || '', example: c.example || '', ts: Date.now(), source: 'candidate-accepted', candidate: false };
  saveOnlineWordCache();
  lsSet(KEYS.custom, state.customBooks);
  closeModal();
  render(true);
  toast('已采用候选释义');
}
function dismissDictCandidate(key) {
  var b = getBook(state.bookId);
  if (!b || b.builtin) { closeModal(); return; }
  var w = null;
  for (var i = 0; i < b.words.length; i++) if (wordKey(b.words[i]) === key) { w = b.words[i]; break; }
  if (w) {
    delete w.onlineCand;
    w.dictState = 'missing'; w.dictAt = Date.now();
    var cache = getOnlineWordCache();
    if (cache[key]) { delete cache[key]; saveOnlineWordCache(); }
    markNegCached(key);
    lsSet(KEYS.custom, state.customBooks);
  }
  closeModal();
  render(true);
  toast('已忽略候选释义');
}

function initDictQueueEvents() {
  window.addEventListener('online', function () {
    dictQueuePaused = false; dictQueueWaitUntil = 0;
    if (dictQueueTimer) { clearTimeout(dictQueueTimer); dictQueueTimer = 0; }
    updateDictStatusUI();
    kickDictQueue(true);
  });
  window.addEventListener('offline', function () {
    updateDictStatusUI();
  });
}
initDictQueueEvents();
window.CiyuDict = {
  resolveLocal: localResolveWord,
  lookupOnline: lookupOnlineWord,
  similarity: onlineSimilarity,
  prepareLocally: prepareWordsLocally,
  queueSize: function () { return getDictQueue().length; },
  queueState: function () { return dictQueueState; },
  stats: function () { return { requests: onlineStats.requests, retries: onlineStats.retries, maxConcurrent: onlineStats.maxConcurrent, requestsActive: onlineReqActive }; },
  cache: function () { return getOnlineWordCache(); },
  negCache: function () { return getOnlineNegCache(); },
  retryPending: function (bookId) { var n = retryPendingDictForBook(bookId || state.bookId); kickDictQueue(true); return n; }
};

/* ===== 图片 OCR 识别（Tesseract.js，常驻 worker + 预加载） ===== */
var TESS_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
var tessPromise = null, ocrWorkerPromise = null, ocrProgressCb = null;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (tessPromise) return tessPromise;
  tessPromise = new Promise(function (resolve, reject) {
    var s = document.createElement('script');
    s.src = TESS_CDN;
    s.onload = function () { resolve(window.Tesseract); };
    s.onerror = function () { tessPromise = null; reject(new Error('OCR 引擎加载失败，请检查网络')); };
    document.head.appendChild(s);
  });
  return tessPromise;
}
/* 获取复用的识别 worker（只初始化一次，后续识别直接复用，大幅提速） */
function getOcrWorker(onProgress) {
  if (onProgress) ocrProgressCb = onProgress;
  if (ocrWorkerPromise) return ocrWorkerPromise;
  ocrWorkerPromise = loadTesseract().then(function (T) {
    // logger 始终读取全局回调，预热时也可先建好 worker，之后识别照样能上报进度
    return T.createWorker('eng', 1, { logger: function (m) { if (ocrProgressCb) ocrProgressCb(m); } });
  }).then(function (w) {
    // 稀疏文本模式：适合单词表、课件、书页等版面复杂的图片。
    // 注意：不要设置 tessedit_char_whitelist，LSTM 引擎下白名单会把空格和标点一起吞掉，
    // 导致相邻单词粘连成一串（如 clausesandphrases），识别率反而暴跌。
    try {
      w.setParameters({ tessedit_pageseg_mode: '11' });
    } catch (e) {}
    return w;
  }).catch(function (e) { ocrWorkerPromise = null; throw e; });
  return ocrWorkerPromise;
}
/* 后台预热：首次空闲时初始化引擎，用户点识别时无需等待 */
function prewarmOcr() {
  setTimeout(function () {
    getOcrWorker().catch(function () {});
  }, 1200);
}

/* 读取 JPEG 的 EXIF 方向标记（手机横拍/竖拍时记录的角度 1~8） */
function readExifOrientation(file) {
  return new Promise(function (resolve) {
    if (!file || file.type !== 'image/jpeg') { resolve(1); return; }
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var view = new DataView(reader.result), off = 2, len = view.byteLength;
        if (len < 4 || view.getUint16(0) !== 0xFFD8) { resolve(1); return; }
        while (off + 4 < len) {
          if (view.getUint16(off) !== 0xFFE1) { off += 2 + view.getUint16(off + 2); continue; }
          if (view.getUint32(off + 4) !== 0x45786966) { off += 2 + view.getUint16(off + 2); continue; }
          var tiff = off + 10;
          var little = view.getUint16(tiff) === 0x4949;
          if (view.getUint16(tiff + 2, little) !== 42) { resolve(1); return; }
          var ifd = tiff + view.getUint32(tiff + 4, little), n = view.getUint16(ifd, little);
          for (var i = 0; i < n; i++) {
            var p = ifd + 2 + i * 12;
            if (view.getUint16(p, little) === 0x0112) {
              var v = view.getUint16(p + 8, little);
              resolve(v >= 1 && v <= 8 ? v : 1); return;
            }
          }
          resolve(1); return;
        }
        resolve(1);
      } catch (e) { resolve(1); }
    };
    reader.onerror = function () { resolve(1); };
    reader.readAsArrayBuffer(file);
  });
}

/* 按 EXIF 方向 + 额外旋转角绘制图片，可控制最大边长与是否做灰度增强。
   opts.maxEdge 默认 1800（小字更清楚）；opts.enhance=false 时保留彩色（用于预览） */
function prepareImage(file, orientation, extraDeg, opts) {
  orientation = orientation || 1; extraDeg = extraDeg || 0;
  opts = opts || {};
  var maxEdge = opts.maxEdge || 1800;
  var enhance = opts.enhance !== false;
  return new Promise(function (resolve) {
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      try {
        var w = img.width, h = img.height;
        var rot90 = [5, 6, 7, 8].indexOf(orientation) >= 0;
        var ex90 = extraDeg === 90 || extraDeg === 270;
        var swap = rot90 !== ex90;
        // 既能放大低清图，也能缩小手机大图（避免 4000px 原图识别又慢又糊）
        var scale = Math.max(0.3, Math.min(2.5, maxEdge / Math.max(w, h)));
        var c = document.createElement('canvas');
        c.width = Math.round((swap ? h : w) * scale);
        c.height = Math.round((swap ? w : h) * scale);
        var ctx = c.getContext('2d');
        if (enhance) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
        ctx.scale(scale, scale);
        // 应用 EXIF 方向
        switch (orientation) {
          case 2: ctx.transform(-1, 0, 0, 1, w, 0); break;
          case 3: ctx.transform(-1, 0, 0, -1, w, h); break;
          case 4: ctx.transform(1, 0, 0, -1, 0, h); break;
          case 5: ctx.transform(0, 1, 1, 0, 0, 0); break;
          case 6: ctx.transform(0, 1, -1, 0, h, 0); break;
          case 7: ctx.transform(0, -1, -1, 0, h, w); break;
          case 8: ctx.transform(0, -1, 1, 0, 0, w); break;
        }
        // 叠加额外旋转（在已定向坐标系内，尺寸 rw × rh）
        var rw = rot90 ? h : w, rh = rot90 ? w : h;
        if (extraDeg === 90) ctx.transform(0, 1, -1, 0, rh, 0);
        else if (extraDeg === 180) ctx.transform(-1, 0, 0, -1, rw, rh);
        else if (extraDeg === 270) ctx.transform(0, -1, 1, 0, 0, rw);
        ctx.drawImage(img, 0, 0, w, h);
        if (enhance) {
          // 灰度 + 对比度拉伸，让纸面底色变白、字迹更黑
          var d = ctx.getImageData(0, 0, c.width, c.height), data = d.data;
          for (var i = 0; i < data.length; i += 4) {
            var g = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            g = Math.max(0, Math.min(255, (g - 128) * 1.6 + 128));
            data[i] = data[i + 1] = data[i + 2] = g;
          }
          ctx.putImageData(d, 0, 0);
        }
        resolve({ canvas: c, deg: extraDeg, orientation: orientation });
      } catch (e) { resolve({ canvas: file, deg: extraDeg, orientation: orientation }); }
      URL.revokeObjectURL(url);
    };
    img.onerror = function () { resolve({ canvas: file, deg: extraDeg, orientation: orientation }); URL.revokeObjectURL(url); };
    img.src = url;
  });
}

/* 常见功能词，不作为要背的单词 */
var OCR_STOPWORDS = /^(the|a|an|and|or|of|to|in|on|at|by|as|is|are|was|were|be|been|it|its|this|that|these|those|for|with|from|into|than|then|so|if|but|not|no|do|does|did|have|has|had|will|would|can|could|may|might|shall|should|who|whom|whose|which|what|when|where|why|how|all|any|one|two|three|more|most|only|very|also|out|up|down|over|under|about|through|between|each|other|such|own|same|s|t|re|ve|ll|d|m)$/i;

/* 通用英文词频表（OCR_COMMON_LIST，按词频降序）+ 内置考试词库，联合判断"是不是真实英文单词"。
   只靠四六级词库判断会误杀 world / gifted / branches / affairs 这类词库未收录的常见词。 */
var ocrLex = null;
function getOcrLex() {
  if (ocrLex) return ocrLex;
  var rank = {};
  var list = (typeof OCR_COMMON_LIST !== 'undefined' && OCR_COMMON_LIST) ? OCR_COMMON_LIST : [];
  for (var i = 0; i < list.length; i++) {
    var w0 = String(list[i]).toLowerCase();
    if (w0 && rank[w0] === undefined) rank[w0] = i;
  }
  var exam = {};
  function addExam(w) {
    w = String(w || '').toLowerCase().trim();
    if (w && /^[a-z][a-z'-]*$/.test(w) && exam[w] === undefined) exam[w] = 1;
  }
  BUILTIN_BOOKS.forEach(function (b) { b.words.forEach(function (w) { addExam(w.word); }); });
  if (typeof FULL_PACKS !== 'undefined') FULL_PACKS.forEach(function (p) { p.words.forEach(function (w) { addExam(w.word); }); });
  // 拼写纠错候选：只取最高频的 12000 个常用词，按频率从高到低排列，取第一个编辑距离=1的候选
  var corrByLen = {};
  for (var j = 0; j < list.length && j < 12000; j++) {
    var cw = String(list[j]).toLowerCase();
    if (!/^[a-z]{3,}$/.test(cw)) continue;
    var L = cw.length;
    [L - 1, L, L + 1].forEach(function (n) { (corrByLen[n] = corrByLen[n] || []).push(cw); });
  }
  ocrLex = { rank: rank, exam: exam, corrByLen: corrByLen };
  return ocrLex;
}
function editDist(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  var prev = [], cur = [], n = b.length;
  for (var j = 0; j <= n; j++) prev[j] = j;
  for (var i = 1; i <= a.length; i++) {
    cur[0] = i; var rowMin = i;
    for (var j2 = 1; j2 <= n; j2++) {
      var cost = a.charAt(i - 1) === b.charAt(j2 - 1) ? 0 : 1;
      cur[j2] = Math.min(prev[j2] + 1, cur[j2 - 1] + 1, prev[j2 - 1] + cost);
      if (cur[j2] < rowMin) rowMin = cur[j2];
    }
    if (rowMin > max) return max + 1;
    var tmp = prev; prev = cur; cur = tmp;
  }
  return prev[n];
}
function isBasicLexWord(w, lex) { return !!(w && (lex.rank[w] !== undefined || lex.exam[w] !== undefined)); }
/* 判断是否真实英文单词：支持连字符词（tree-like）与常见词形变化（clauses / branches / tied） */
function isLexWord(w, lex) {
  if (!w) return false;
  if (isBasicLexWord(w, lex)) return true;
  if (w.indexOf('-') > 0) {
    var parts = w.split('-'), ok = true;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!p) { ok = false; break; }
      if (!/^\d+$/.test(p) && !isBasicLexWord(p, lex)) { ok = false; break; }
    }
    return ok;
  }
  var bases = [];
  if (/ied$/.test(w)) bases.push(w.slice(0, -3) + 'y');
  if (/ies$/.test(w)) bases.push(w.slice(0, -3) + 'y');
  if (/es$/.test(w)) bases.push(w.slice(0, -2));
  if (/s$/.test(w)) bases.push(w.slice(0, -1));
  if (/ed$/.test(w)) { bases.push(w.slice(0, -2)); bases.push(w.slice(0, -1)); }
  if (/ing$/.test(w)) { bases.push(w.slice(0, -3)); bases.push(w.slice(0, -3) + 'e'); }
  if (/ly$/.test(w)) bases.push(w.slice(0, -2));
  if (/er$/.test(w)) bases.push(w.slice(0, -2));
  if (/est$/.test(w)) bases.push(w.slice(0, -3));
  for (var k = 0; k < bases.length; k++) if (bases[k].length >= 2 && isBasicLexWord(bases[k], lex)) return true;
  return false;
}
/* 清理 OCR 输出的单个 token：去掉首尾标点，去掉所有格 's */
function normalizeOcrToken(raw) {
  var s = String(raw || '').replace(/[\u2019']s$/i, '');
  s = s.replace(/^[^A-Za-z]+/, '').replace(/[^A-Za-z-]+$/, '');
  s = s.replace(/^-+|-+$/g, '');
  return s;
}
/* 常见英文词首辅音组合（用于判断 token 是否像真实英文，过滤 nglis / nce 这类被裁掉开头的碎片） */
function isPlausibleOnset(w) {
  if (/^[aeiouy]/.test(w)) return true;
  if (w.length < 2 || /[aeiouy]/.test(w.charAt(1))) return true;
  var pair = w.slice(0, 2);
  return /^(bl|br|ch|cl|cr|dr|dw|fl|fr|gh|gl|gn|gr|kn|ph|pl|pr|ps|qu|rh|sc|sh|sk|sl|sm|sn|sp|sq|st|sw|th|tr|tw|wh|wr)$/.test(pair);
}
/* 拼写纠错：仅在候选为高频常用词且编辑距离=1 时纠正，避免把正确词改成生僻词 */
function correctOcrWord(w, lex) {
  if (w.length < 4) return null;
  var cands = lex.corrByLen[w.length] || [];
  for (var i = 0; i < cands.length; i++) {
    var c = cands[i];
    if (c !== w && editDist(w, c, 1) <= 1) return c;
  }
  return null;
}
/* 对词首不合法的碎片做更宽松的补救（如 nglis→english，允许编辑距离≤2，仅限最高频 5000 词） */
function correctOcrWordLoose(w, lex) {
  if (w.length < 5) return null;
  var best = null, bestD = 3;
  for (var L = w.length - 2; L <= w.length + 2; L++) {
    var cands = lex.corrByLen[L] || [];
    for (var i = 0; i < cands.length; i++) {
      var c = cands[i];
      if ((lex.rank[c] === undefined ? 1e9 : lex.rank[c]) >= 5000) continue;
      if (Math.abs(c.length - w.length) > 2) continue;
      var d = editDist(w, c, 2);
      if (d < bestD) { bestD = d; best = c; }
    }
  }
  return bestD <= 2 ? best : null;
}

/* 评分一次识别结果：真实单词命中数为主、平均置信度为辅，用于判断图片方向是否正确 */
function scoreOcrResult(res) {
  var lex = getOcrLex();
  var ws = (res && res.data && res.data.words) || [];
  var hits = 0, confSum = 0, n = 0;
  ws.forEach(function (w) {
    var raw = normalizeOcrToken(w.text);
    if (!raw) return;
    var k = raw.toLowerCase();
    if (k.length < 3 || OCR_STOPWORDS.test(k)) return;
    var conf = w.confidence || 0;
    if (conf < 50) return;
    if (isLexWord(k, lex)) hits++;
    confSum += conf; n++;
  });
  var avg = n ? confSum / n : 0;
  return { hits: hits, score: hits * 100 + avg, confidence: avg };
}

/* 从识别结果生成最终词表（保留全部真实英文单词，常见虚词由界面开关决定是否过滤）：
   1) 逐词读取 Tesseract 的词级置信度，低置信度噪声直接丢弃；
   2) 高频词/考试词直接保留原形（保留 world / fewer / years 等正确拼写）；
   3) 不认识的词优先按编辑距离=1 纠正为高频常用词（nglish→english、wunk→trunk）；
   4) 高置信度的专业/生僻词（hypotaxis、adverbials）直接保留。 */
function extractOcrWords(src) {
  var lex = getOcrLex(), items = [];
  if (src && src.data && src.data.words && src.data.words.length) {
    items = src.data.words.map(function (w) { return { text: w.text, confidence: w.confidence || 0 }; });
  } else if (Array.isArray(src)) {
    if (src.length && typeof src[0] === 'object') items = src.map(function (w) { return { text: w.text, confidence: w.confidence || 0 }; });
    else items = src.map(function (t) { return { text: t, confidence: 95 }; });
  } else {
    var text = (src && src.data && src.data.text) || src || '';
    items = (text.match(/[A-Za-z][A-Za-z'-]{1,}/g) || []).map(function (t) { return { text: t, confidence: 95 }; });
  }
  var seen = {}, out = [];
  items.forEach(function (it) {
    var raw = normalizeOcrToken(it.text);
    if (!raw) return;
    var conf = it.confidence || 0;
    if (conf < 45) return;
    var k = raw.toLowerCase();
    if (k.length < 3 || k.length > 24) return;
    if (!/[aeiouy]/.test(k)) return;
    if (/\d/.test(k) || k.indexOf("'") >= 0) return;
    if (k.length === 3) {
      // 三个字母的误识别概率高，只接受高频词或考试词
      var r3 = lex.rank[k];
      if (!((r3 !== undefined && r3 < 8000) || lex.exam[k] !== undefined)) return;
    }
    var final = k;
    if (!isLexWord(k, lex)) {
      var fixed = conf >= 50 ? correctOcrWord(k, lex) : null;
      if (!fixed && conf >= 50 && k.length >= 5) fixed = correctOcrWordLoose(k, lex);
      if (fixed) {
        if (fixed.length < 3 || OCR_STOPWORDS.test(fixed)) return;
        final = fixed;
      } else if (conf >= 82 && k.length >= 4 && isPlausibleOnset(k)) {
        final = k; // 高置信度专业词/生僻词（hypotaxis、adverbials）
      } else return;
    }
    if (seen[final]) return;
    seen[final] = 1; out.push(final);
  });
  return out;
}

var lastOcrAllWords = null;
/* 根据“过滤常见虚词”开关刷新结果文本框 */
function applyOcrFilter() {
  var ta = $('#ocrText');
  if (!ta || !lastOcrAllWords) return;
  var cb = $('#ocrFilterStop');
  var words = (cb && cb.checked)
    ? lastOcrAllWords.filter(function (w) { return !OCR_STOPWORDS.test(w); })
    : lastOcrAllWords.slice();
  ta.value = words.join('\n');
  var st = $('#ocrStatus');
  if (st && st.getAttribute('data-done') === '1') {
    st.textContent = (words.length ? '识别完成 · ' + words.length + ' 词' : '未识别到英文单词，请换张更清晰的图片') + (st.getAttribute('data-rotate') || '');
  }
}

function runOcr() {
  var input = $('#imageInput');
  var file = input && input.files && input.files[0];
  var status = $('#ocrStatus'), btn = $('#ocrBtn');
  var bar = $('#ocrProgress'), barFill = bar ? $('.ocr-progress i', bar) : null;
  if (!file) { toast('请先选择一张图片'); return; }
  if (btn) btn.disabled = true;
  if (status) { status.removeAttribute('data-done'); status.setAttribute('data-stage', '识别中'); status.textContent = '准备图片…'; }
  if (bar) bar.classList.add('show');
  if (barFill) barFill.style.width = '6%';

  var FULL_EDGE = 1800, FAST_EDGE = 900;
  var orientationUsed = 1;

  getOcrWorker(function (m) {
    var st = $('#ocrStatus'), fi = $('#ocrProgress i');
    if (!st || !fi) return;
    if (m.status === 'recognizing text') {
      var pct = Math.round((m.progress || 0) * 100);
      st.textContent = (st.getAttribute('data-stage') || '识别中') + ' ' + pct + '%';
      fi.style.width = (6 + pct * 0.9) + '%';
    } else if (m.status === 'loading language traineddata' || m.status === 'initializing api') {
      st.textContent = '正在初始化识别引擎…';
    }
  }).then(function (worker) {
    function recognizeWithPsm(canvas, psm) {
      // 每次识别前显式指定版面模式，避免复用 worker 时参数残留
      return worker.setParameters({ tessedit_pageseg_mode: psm }).then(function () {
        return worker.recognize(canvas);
      });
    }
    return readExifOrientation(file).then(function (orientation) {
      orientationUsed = orientation;
      if (status) status.textContent = '正在校正图片方向…';
      // 第一步：正立方向做一次完整识别（PSM 11 稀疏文本）
      return prepareImage(file, orientation, 0, { maxEdge: FULL_EDGE }).then(function (prepared) {
        return recognizeWithPsm(prepared.canvas, '11').then(function (res) {
          var r0 = scoreOcrResult(res);
          var best = { res: res, deg: 0, score: r0.score, hits: r0.hits, canvas: prepared.canvas };
          if (r0.hits >= 8) return best;
          // 方向不对：低分辨率快速试探 90/270/180，按词库命中数选最优方向
          var angles = [90, 270, 180], idx = 0;
          function tryNext() {
            if (idx >= angles.length) return Promise.resolve();
            var deg = angles[idx++];
            if (status) status.textContent = '正在校正方向（' + deg + '°）…';
            return prepareImage(file, orientation, deg, { maxEdge: FAST_EDGE }).then(function (p) {
              return recognizeWithPsm(p.canvas, '11');
            }).then(function (res) {
              var r = scoreOcrResult(res);
              if (r.score > best.score) best = { res: res, deg: deg, score: r.score, hits: r.hits, canvas: null };
              if (best.hits >= 5) return;
              return tryNext();
            }).catch(function () { return tryNext(); });
          }
          return tryNext().then(function () { return best; });
        });
      });
    }).then(function (best) {
      // 第二步：确定方向后，用完整分辨率跑两种版面模式（稀疏 + 自动），结果取并集，补回小字/断行
      var canvasPromise = (best.deg === 0 && best.canvas)
        ? Promise.resolve(best.canvas)
        : prepareImage(file, orientationUsed, best.deg, { maxEdge: FULL_EDGE }).then(function (p) { return p.canvas; });
      return canvasPromise.then(function (cv) {
        var p11 = (best.deg === 0 && best.canvas) ? Promise.resolve(best.res) : recognizeWithPsm(cv, '11');
        return p11.then(function (res11) {
          if (status) status.textContent = '正在补全细节…';
          return recognizeWithPsm(cv, '3').then(function (res3) {
            var items = [].concat(
              (res11.data && res11.data.words) || [],
              (res3.data && res3.data.words) || []
            );
            return { items: items, deg: best.deg };
          });
        });
      });
    });
  }).then(function (out) {
    var finalWords = extractOcrWords(out.items);
    lastOcrAllWords = finalWords;
    var ta = $('#ocrText'), wrap = $('#ocrResultWrap');
    if (wrap) wrap.classList.remove('collapsed');
    var rotateNote = out.deg ? ' · 已自动转正 ' + out.deg + '°' : '';
    if (barFill) barFill.style.width = '100%';
    if (status) { status.setAttribute('data-done', '1'); status.setAttribute('data-rotate', rotateNote); }
    var cb = $('#ocrFilterStop');
    if (cb) cb.checked = false;
    if (finalWords.length) {
      applyOcrFilter();
      haptic([10, 30, 10]);
      toast('识别完成' + rotateNote);
      setTimeout(function () { if (wrap && wrap.scrollIntoView) wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 60);
    } else {
      if (ta) ta.value = '';
      if (status) status.textContent = '未识别到英文单词，请换张更清晰的图片';
    }
  }).catch(function (err) {
    if (status) status.textContent = '识别失败：' + (err && err.message ? err.message : '未知错误');
    toast('识别失败，请重试');
  }).finally(function () {
    if (btn) btn.disabled = false;
    if (bar) setTimeout(function () { bar.classList.remove('show'); }, 700);
  });
}

function wordsFormHtml(submitAction, submitLabel) {
  return '' +
  '<div class="segmented"><button class="active" data-action="tab-paste" data-tab="paste">粘贴文本</button>' +
    '<button data-action="tab-upload" data-tab="upload">上传文件</button>' +
    '<button data-action="tab-image" data-tab="image">📷 图片识别</button></div>' +
  '<div id="pane-paste">' +
    '<div class="field"><label>单词内容</label>' +
      '<textarea id="wordsText" placeholder="serendipity|/音标/|n. 释义|例句|例句翻译"></textarea>' +
      '<div class="hint-sm">支持「单词|音标|释义|例句|例句翻译」，也支持「单词,释义」等格式，每行一个。<button class="link-btn" data-action="fill-sample">填入示例</button> · <button class="link-btn" data-action="download-template">下载模板</button></div>' +
    '</div>' +
  '</div>' +
  '<div id="pane-upload" hidden>' +
    '<div class="upload-zone" data-action="pick-file">' + ICONS.upload +
      '<p>点击选择 .txt / .csv 文件</p><small id="fileHint">文件将自动填入文本框，可再编辑</small></div>' +
    '<input type="file" id="fileInput" accept=".txt,.csv,.md,.tsv" hidden />' +
  '</div>' +
  '<div id="pane-image" hidden>' +
    '<div class="upload-zone img-zone" data-action="pick-image">' +
      '<div id="imgPreview" class="img-preview"><span class="img-ph">📷 点击上传单词图片</span></div>' +
      '<small id="imgHint">支持拍摄/截图中的英文单词，自动识别为文本</small></div>' +
    '<input type="file" id="imageInput" accept="image/*" hidden />' +
    '<div class="ocr-bar"><button class="btn primary sm" data-action="run-ocr" id="ocrBtn">识别图片中的单词</button>' +
      '<span class="ocr-status" id="ocrStatus"></span></div>' +
    '<div class="ocr-progress" id="ocrProgress"><i></i></div>' +
    '<div class="ocr-result-wrap collapsed" id="ocrResultWrap"><div class="field"><label>识别结果（可校对修改）</label>' +
      '<textarea id="ocrText" placeholder="识别出的单词会显示在这里，每行一个，可修改后再导入"></textarea>' +
      '<div class="hint-sm">已自动校正拼写，默认保留全部英文单词；<label class="ocr-filter"><input type="checkbox" id="ocrFilterStop" /> 仅保留实词</label></div></div></div>' +
  '</div>' +
  '<div class="modal-actions">' +
    '<button class="btn ghost" data-action="close-modal">取消</button>' +
    '<button class="btn primary" data-action="' + submitAction + '">' + submitLabel + '</button>' +
  '</div>';
}
function getTypedWords() {
  var imgPane = $('#pane-image');
  if (imgPane && !imgPane.hidden) {
    var ocr = ($('#ocrText') || {}).value || '';
    if (ocr.trim()) return parseWordText(ocr);
  }
  var text = ($('#wordsText') || {}).value || '';
  return parseWordText(text);
}
function switchTab(tab, instant) {
  $$('.segmented button').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === tab); });
  var panes = { paste: $('#pane-paste'), upload: $('#pane-upload'), image: $('#pane-image') };
  Object.keys(panes).forEach(function (key) {
    var el = panes[key];
    if (!el) return;
    if (key === tab) {
      el.hidden = false;
      el.classList.remove('pane-in');
      if (!instant) { void el.offsetWidth; el.classList.add('pane-in'); }
    } else {
      el.hidden = true;
      el.classList.remove('pane-in');
    }
  });
  var modal = $('.modal');
  if (modal && !instant) modal.scrollTop = 0;
}
function currentUser() {
  var list = state.users || [];
  for (var i = 0; i < list.length; i++) if (list[i].id === state.activeUserId) return list[i];
  return list[0] || null;
}
function updateUserBadge() {
  var u = currentUser(), el = $('#userAvatar');
  if (el) el.textContent = (u && u.name ? String(u.name).trim().charAt(0) : '我') || '我';
  var btn = $('#userBtn');
  if (btn && u) btn.title = '账号与数据：' + u.name;
}
/* ==================== 个人中心（「我的」页面） ==================== */
var ME_ICONS = {
  stats: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.56-1.03 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09c0 .68.41 1.3 1.03 1.56a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.01c.26.62.88 1.03 1.56 1.03H21a2 2 0 1 1 0 4h-.09c-.68 0-1.3.41-1.56 1.03Z"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c1.6-3.4 4.4-5 7.5-5s5.9 1.6 7.5 5"/></svg>',
  backup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 19h16"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h6"/></svg>'
};
function meRow(action, icon, label, extra) {
  return '<button type="button" class="me-row" data-action="' + action + '">' +
    '<span class="me-ico">' + ME_ICONS[icon] + '</span>' +
    '<span class="me-row-label">' + label + '</span>' +
    (extra || '') +
    '<svg class="me-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>' +
  '</button>';
}
function viewMe() {
  var u = currentUser();
  var name = (u && u.name) ? u.name : '我';
  var initial = String(name).trim().charAt(0) || '我';
  return '<section class="section me-page">' +
    '<div class="me-head glass">' +
      '<div class="me-avatar">' + esc(initial) + '</div>' +
      '<div class="me-info"><h2>' + esc(name) + '</h2><span class="me-badge">当前账号</span></div>' +
    '</div>' +
    '<div class="me-stats glass">' +
      '<div class="me-stat"><div class="n">' + calcStreak() + '</div><div class="l">连续打卡</div></div>' +
      '<div class="me-stat"><div class="n">' + totalMastered() + '</div><div class="l">已掌握</div></div>' +
      '<div class="me-stat"><div class="n">' + totalDue() + '</div><div class="l">待背诵</div></div>' +
    '</div>' +
    '<div class="me-list glass">' +
      meRow('go-stats', 'stats', '学习记录') +
      meRow('open-settings', 'settings', '设置') +
      meRow('go-account', 'user', '账号管理') +
      meRow('go-backup', 'backup', '数据备份') +
      meRow('open-about', 'doc', '声明') +
    '</div>' +
    '<div class="me-ver">词宇 v' + APP_VERSION_NAME + '</div>' +
  '</section>';
}
function viewAccount() {
  var cur = state.activeUserId;
  var rows = (state.users || []).map(function (u) {
    var active = u.id === cur;
    var initial = String(u.name || '我').trim().charAt(0) || '我';
    return '<div class="user-row' + (active ? ' active' : '') + '">' +
      '<span class="user-ava">' + esc(initial) + '</span>' +
      '<span class="user-name">' + esc(u.name) + (active ? '<em>当前账号</em>' : '') + '</span>' +
      (active ? '<span class="user-tag">使用中</span>' :
        '<button class="btn sm" data-action="switch-user" data-id="' + esc(u.id) + '">切换</button>' +
        '<button class="btn sm danger" data-action="delete-user" data-id="' + esc(u.id) + '">删除</button>') +
    '</div>';
  }).join('');
  return '<section class="section">' +
    '<div class="section-head"><div><h2>账号管理</h2><span class="sub">每个账号的单词本、学习进度与设置独立保存</span></div>' +
      '<button class="btn sm" data-action="go-me">← 返回</button></div>' +
    '<div class="glass me-card">' +
      '<div class="user-list">' + rows + '</div>' +
      '<div class="field" style="margin-top:16px"><label>新建账号</label>' +
        '<div class="inline-add"><input id="newUserName" placeholder="输入用户名，例如：小明" maxlength="20" />' +
        '<button class="btn sm primary" data-action="add-user">新建并切换</button></div></div>' +
    '</div>' +
  '</section>';
}
function viewBackup() {
  var appEnv = isAppEnv();
  return '<section class="section">' +
    '<div class="section-head"><div><h2>数据备份</h2><span class="sub">导出或导入当前账号的备份文件</span></div>' +
      '<button class="btn sm" data-action="go-me">← 返回</button></div>' +
    '<div class="glass me-card me-backup">' +
      meRow('export-data', 'backup', '导出当前账号数据', '<span class="me-row-note">JSON 备份文件</span>') +
      meRow('pick-import-data', 'backup', '导入备份恢复', '<span class="me-row-note">选择备份文件</span>') +
      '<input type="file" id="userImportInput" accept=".json,application/json" hidden />' +
    '</div>' +
    (appEnv ? '' : '<div class="me-extra">' +
      '<button class="btn sm" data-action="install-app">安装到桌面</button>' +
      '<a class="btn sm" href="app.html' + esc(location.search || '') + '" style="text-decoration:none">下载 App</a></div>') +
  '</section>';
}
function usersModal() {
  var cur = state.activeUserId;
  var rows = (state.users || []).map(function (u) {
    var active = u.id === cur;
    var initial = String(u.name || '我').trim().charAt(0) || '我';
    return '<div class="user-row' + (active ? ' active' : '') + '">' +
      '<span class="user-ava">' + esc(initial) + '</span>' +
      '<span class="user-name">' + esc(u.name) + (active ? '<em>当前账号</em>' : '') + '</span>' +
      (active ? '<span class="user-tag">使用中</span>' :
        '<button class="btn sm" data-action="switch-user" data-id="' + esc(u.id) + '">切换</button>' +
        '<button class="btn sm danger" data-action="delete-user" data-id="' + esc(u.id) + '">删除</button>') +
    '</div>';
  }).join('');
  var appEnv = isAppEnv();
  var subTxt = appEnv ? '每个账号的单词本、学习进度、词库与设置独立保存；可导出备份换机恢复。'
    : '每个账号的单词本、学习进度、词库与设置独立保存；手机上可在浏览器菜单选择「添加到主屏幕」，像 App 一样使用，也可导出备份换机恢复。';
  openModal(modalHead('账号与数据', subTxt) +
    '<div class="user-list">' + rows + '</div>' +
    '<div class="field" style="margin-top:16px"><label>新建账号</label>' +
      '<div class="inline-add"><input id="newUserName" placeholder="输入用户名，例如：小明" maxlength="20" />' +
      '<button class="btn sm primary" data-action="add-user">新建并切换</button></div></div>' +
    '<div class="data-ops">' +
      (appEnv ? '' :
        '<button class="btn sm primary" data-action="install-app">📲 安装到桌面</button>' +
        '<a class="btn sm" href="app.html' + esc(location.search || '') + '" style="text-decoration:none">📦 下载 App</a>') +
      '<button class="btn sm" data-action="go-stats">📊 学习记录</button>' +
      '<button class="btn sm" data-action="open-settings">⚙ 设置</button>' +
      '<button class="btn sm" data-action="open-about">📄 声明</button>' +
      '<button class="btn sm" data-action="export-data">⬇ 导出当前账号数据</button>' +
      '<button class="btn sm" data-action="pick-import-data">⬆ 导入备份恢复</button>' +
      '<button class="btn sm" data-action="open-version-history">🏷 版本</button>' +
      '<input type="file" id="userImportInput" accept=".json,application/json" hidden />' +
    '</div>' +
    '<div class="modal-actions"><button class="btn primary" data-action="close-modal">完成</button></div>');
  // 底部导航「我的」高亮
  $$('.bn-item').forEach(function (b) {
    b.classList.toggle('active', b.getAttribute('data-page') === 'me');
  });
}
function exportCurrentUserData() {
  var u = currentUser();
  var payload = {
    app: '词宇',
    version: 1,
    exportedAt: new Date().toISOString(),
    user: { name: u ? u.name : '' },
    data: {
      theme: state.theme,
      customBooks: state.customBooks,
      progress: state.progress,
      daily: state.daily,
      appliedPacks: state.appliedPacks,
      selLib: state.selLib,
      voiceMode: state.voiceMode
    }
  };
  downloadText('词宇-' + ((u && u.name) || '用户') + '-数据备份.json', JSON.stringify(payload, null, 2), true);
  toast('已导出当前账号的数据备份');
}
function deleteUserDataKeys(uid) {
  ['custom', 'progress', 'daily', 'fullPacks', 'selLib', 'dictBackfill', 'dictQueue'].forEach(function (k) {
    try { localStorage.removeItem(BASE_KEYS[k] + '::' + uid); } catch (e) {}
  });
}
/* ==================== 版本记录（各版本更新内容陈列） ==================== */
var VERSION_HISTORY = [
  { v: '1.47', code: 53, date: '2026-12-30', notes: [
    '修复左滑手势多指/被打断时卡死：不再只把 tracking 置 false 而留下 active 与 underlay；touchstart 自愈清理残留手势，touchcancel/多指一律滑回并移除 underlay，避免首页与详情页长期并排、点击被锁死',
    '残留的 swipe-underlay 与非当前层强制 pointer-events:none，任何残留层都不能挡住点击；页面层上限仍为 2，动画结束立即只留 1 层',
    '全 App 禁止文字选择与长按系统菜单：CSS 全局 user-select:none / -webkit-user-select:none / -webkit-touch-callout:none，输入框例外；JS 拦截非输入区域的 contextmenu 与 selectstart',
    '其余保持不变：切页 360ms ease-out、底部胶囊 300ms 滑动、按压高光同帧反馈、词数口径、顶栏「词宇」'
  ] },
  { v: '1.46', code: 52, date: '2026-12-30', notes: [
    '重构页面层管理：任意时刻 DOM 最多两层（旧页+新页），动画结束/被打断立即移除旧层；新增全局导航锁（转场中、左滑跟手/收尾中一律禁止跳转），转场期间收到的同视图异步重绘延后执行，避免叠出第三页',
    '左滑返回手势加锁：转场中不再允许启动左滑；只允许从单层开始，取消/完成先移除 underlay 并复位当前层；touchcancel 只滑回不误触发返回；目标页内容改为按视图实时生成，不再使用可能过期的快照',
    '切页保持 360ms ease-out（cubic-bezier(.2,.8,.2,1)），移动层完全不透明纯色背景，旧页原地静止不隐藏不淡出',
    '按压高光修复时有时无：pointerdown 一律先复位旧状态再同步点亮，pointerup/pointercancel 不再依赖 pointerId，增加 touchend/touchcancel 兜底；转场锁定期间仍保留按压视觉反馈（仅禁止跳转）',
    '底部导航胶囊保持 300ms ease-out 平滑滑动与颜色同步渐变；顶栏品牌名统一为「词宇」并全文核对',
    '词数统计口径保持不变'
  ] },
  { v: '1.45', code: 51, date: '2026-12-30', notes: [
    '修复切页中间帧新旧页文字重叠：移动页强制完全不透明纯色底 + 不透明背景渐变（不再使用半透明卡片背景与变量壁纸背景），动画期间 overflow:hidden 与 contain:paint 防止 WebView 滚动内容分层透出下层文字',
    '切页曲线改为 360ms cubic-bezier(.2,.8,.2,1)（标准 ease-out，前快后慢、终点零过冲自然停稳）；去掉转场期间卡片背景/阴影强行替换造成的起止跳变，只保留关模糊',
    '左边缘右滑返回松手后完成或滑回同样使用 360ms 同一曲线，下层目标页保持完全不透明不闪空白',
    '恢复底部导航选中胶囊滑动：切换背诵/词库/我的时胶囊 300ms ease-out 平滑滑到新位置，图标与文字颜色同步渐变；进入详情胶囊随底栏平滑滑出且位置不重置，返回首页平滑滑入不闪烁',
    '保留 v1.44 按压高光 pointerdown 同帧亮起、抬起先撤高光再跳转、快速进出防叠页与词数口径不变'
  ] },
  { v: '1.44', code: 50, date: '2026-12-30', notes: [
    '切页动画时长由 280ms 调整为 360ms，缓动改为 ease-out 曲线 cubic-bezier(.22,.61,.36,1)（前快后慢），进入、返回与左边缘右滑返回全部统一',
    '新页面从右侧滑入覆盖旧页面，移动中的页面层强制使用完全不透明纯色底 + 页面背景，旧页面保持原地静止、内容正常显示；任意一帧都不会出现两页文字透叠或重影',
    '转场期间整页禁点，快速进出连续 5 次不卡死、不残留旧页面；左滑手势松手取消改为 360ms ease-out 平滑滑回，去掉过冲，避免闪空白',
    '按压高光改为 pointerdown 同步添加 pressed 状态并同帧点亮：高光 opacity 直接到 1、无过渡；震动延后到下一帧绘制后执行，避免原生桥接阻塞主线程导致高光延迟',
    '修复高光被零位移 scroll 事件误取消的问题（仅滚动位置实际变化才取消）；滑动列表、手指移出卡片、抬起时立即取消，pointerup 先移除高光再跳转，新页与返回旧页均不残留',
    '移除旧的弹簧物理按压模块，所有可点卡片与按钮统一使用同一套 pressed 反馈；pressed 只改 scale 与高光 opacity/transform，不触碰阴影与背景模糊'
  ] },
  { v: '1.43', code: 49, date: '2026-12-26', notes: [
    '修复切换中间出现空白页：静止层恢复完整显示，进入详情时旧页面保持在下层、新页面用完全不透明背景滑入覆盖；返回时目标页面完整显示在下方、当前页不透明滑出露出它，不再隐藏下层内容',
    '动画启动改为先完成新层内容与背景渲染并摆好起始位置，再用 requestAnimationFrame 在同一帧启动 translateX 动画，消除渲染空档',
    '动画期间整个页面层（含所有子元素）禁用点击并增加点击守卫，防止快速连点重复创建页面层；动画结束后恢复点击',
    '左滑返回手势同样恢复下层完整内容：当前页跟手滑出，松手完成或弹回，取消时滑回原位不空白',
    '按压高光改为 pointerdown 同一帧直接亮起：pressed 状态同步设置、高光 opacity 直接到 1（无淡入过渡），不再等 click 或 :active；pointerup 先移除 pressed 和高光再执行切页，旧页不残留高光',
    '转场仅对移动页面关闭实时模糊与阴影动画，底层页面内容和顶栏/底部导航保持正常'
  ] },
  { v: '1.42', code: 48, date: '2026-12-26', notes: [
    '页面切换结构重做为独立页面层：每个页面是独立的 .page-layer，自带完全不透明背景并独立滚动，切换时不再使用透明快照或临时背景层',
    '进入详情改为新页面从右侧滑入覆盖旧页面；返回改为当前页面向右滑出、露出下方目标页面；仅移动页面做 translateX 平移，全程无 opacity 淡入淡出与 scale 缩放',
    '任意一帧只显示正在移动的那一个页面的文字，静止层仅提供不透明背景，彻底消除新旧两页文字叠层；动画结束立即移除旧层，DOM 中始终只保留一个页面层',
    '底部标签切换（背诵 / 词库 / 我的）改为单页面直接切换，无交叉淡入淡出、无双层文字；底部导航与顶栏固定不动、不参与动画',
    '移除页面容器的全局 opacity 过渡与旧版页面 opacity 动画规则；转场期间仅对移动页面暂停实时模糊、简化阴影与伪元素动画，结束后恢复',
    '沿用 v1.41 的统一按压反馈（pointerdown 立即 0.985 缩放 + 触点径向高光 + 10ms 震动）及此前全部功能'
  ] },
  { v: '1.41', code: 47, date: '2026-12-26', notes: [
    '统一按压反馈改为 pointerdown 立即触发：按下瞬间卡片 scale 0.985，以手指触点为圆心径向高光在 100ms 内淡入，并触发一次 10ms 轻震动，不再等待 click',
    '修复触屏粘滞 hover 导致的高光延迟与残留：触屏设备关闭卡片 hover 上浮与 ::after 高光，删除旧版 450ms 弹跳动画；pointerup / pointercancel / 滑动超过阈值 / 移出卡片 / 滚动时立即复位',
    '所有按钮、卡片、分组、页签、标签统一接入同一套按压反馈，停用各组件自带的 :active 缩放，去掉点击高亮默认效果，仅使用 scale / transform / opacity 合成属性',
    '修复页面切换时新旧两页文字同屏：滑入期间旧页只保留同色不透明背景、不再显示旧页文字，新页完全不透明且仅做 translateX 280ms 位移；任意一帧都不会出现两页文字叠加或重影',
    '转场期间暂停伪元素动画、关闭内容区实时模糊与阴影，旧页快照静止并在滑入结束后立即移除；顶栏与底部导航固定不动、不变色、不被遮罩覆盖；快速连续点进点出与左边缘返回均不残留、不卡死',
    '沿用 v1.40 的五题型独立 DSR/θ 拟合、计划复习 / 随时复习、统一词数与待背口径、在线词典本地优先与异步队列等全部改动'
  ] },
  { v: '1.40', code: 46, date: '2026-12-24', notes: [
    '词宇 v2 第二阶段算法正式上线：五种题型（看词回忆释义 / 听音选词 / 听音默写 / 看义写词 / 语境默写）各自维护独立 DSR 状态、独立 α 校准与独立 SSP-MMC 策略表',
    '五种能力独立拟合 θ：每次能力复习保存状态转移输入，下次同能力真实测验作为前瞻标签；至少 120 条有效样本、按时间顺序留出最近 20% 验证，仅样本外预测损失优于当前参数时才接受新 θ，并对论文默认参数做正则',
    '新增「计划复习」入口：按各能力 nextReview 筛选，一个单词本轮只取最紧迫的一项能力任务；「随时复习」可随时复习全部已学单词（不受到期时间限制）；「开始背诵」保留旧版未掌握整词语义，旧版整词 SRS 继续兼容统计',
    '跨能力迁移更保守：仅同一单词源能力测验后 14 天内的目标结果算配对，每个方向至少 80 组且源成功/失败各至少 35 组，用 95% 置信下界判断正向关联，最大增益 0.10；样本不足时系数为 0，不改写 lastReview、不推迟已到期任务',
    '沿用 v1.3.25 的全部改动：单页不透明转场与旧页静止、转场关闭模糊阴影、统一词数与待背口径及刷新、在线词典本地优先与异步队列等'
  ] },
  { v: '1.3.25', code: 44, date: '2026-12-23', notes: [
    '重做页面转场：只移动新页面（translateX 280ms），旧页面完全静止并在滑入完成后立即移除；禁止 opacity 交叉淡入、scale 缩放与 filter 动画，新页面用不透明背景覆盖旧页，任意一帧不再出现两页文字重叠',
    '转场性能：动画期间关闭内容区所有元素的 backdrop-filter 实时模糊与阴影，卡片改为半透明纯色背景，暂停背景光斑与光泽动画，避免双倍模糊计算掉帧',
    '统一数字口径：单词本词数 = 本内实际总词数；待背 / 开始背诵 = 本内未掌握词数（不含已掌握）；首页待背诵 = 内置待背 + 自建待背；首页自建词数 = 所有自建词本词数之和（按词本累计，同一个词在不同词本分别计数）',
    '界面统一标注「共 X 词 · 待背 Y」：首页卡片、首页统计、词库选择器、详情页标题、开始背诵按钮、分组列表、学习完成页全部使用同一套统计函数',
    '修复删除单个单词、单词行内移动分组后，详情标题总词数、待背数和分组计数不实时刷新的问题'
  ] },
  { v: '1.3.24', code: 43, date: '2026-12-23', notes: [
    '合并发布上一版全部更新：页面转场颜色闪烁与卡顿修复（顶栏/底栏固定、背景恒色、纯位移 280ms、旧页快照复用、转场关模糊）',
    '在线词典补充本地优先：联网前先做词形还原与基于 ECDICT 的拼写纠正；本地能解决的不再联网',
    '新增本地词典缓存：联网结果永久复用，查不到负缓存 30 天，同一单词同设备只查询一次；相似度不足的在线结果只作为候选由用户确认',
    '联网只发送单个英文单词，限制并发 3、单请求 3 秒超时、失败最多重试 2 次且间隔递增；导入不阻塞，未命中词标记「释义待补充」后台补齐并自动更新，离线队列恢复网络后自动继续',
    '版本号升至 1.3.24（versionCode 43），避免合并发布后旧版 1.3.23 / 42 因版本号相同收不到更新推送',
    '浏览器 / 桌面端版本检查改为携带 sharecode 请求版本清单，避免无 Cookie 时被拦截导致静默失败'
  ] },
  { v: '1.3.23', code: 42, date: '2026-12-23', notes: [
    '顶栏与底部导航改为独立固定层，不参与页面转场；「词宇」Logo 与文字颜色全视图统一、转场全程不变，不再重复渲染',
    '背景统一为固定不透明画布，转场页面层使用同色不透明背景层并随页面位移裁切，切换全程背景颜色不变、不露底、不重影',
    '转场改为纯 transform 位移（280ms 先快后慢）：新页右侧滑入、旧页左移 1/4 屏宽，去掉透明度交叉淡入与变暗滤镜',
    '转场性能优化：旧页原地复用为快照不再克隆重建，转场期间关闭内容区实时模糊并简化阴影，消除强制同步布局与布局读取；支持连续快速切换与快速进出不卡死',
    '底部导航高光胶囊与页面转场 280ms 同步，仅位移动画不缩放宽度；修复主题切换时顶栏淡入淡出衔接',
    '在线词典补充改为本地优先：联网前先做词形还原与基于 ECDICT 的拼写纠正，本地能解决的词不再发起网络请求',
    '新增本地词典缓存：联网结果永久复用，查不到的词负缓存 30 天不重复查询，同一单词在同一设备只联网查询一次；相似度不足的在线结果只作为候选由用户确认',
    '联网请求只发送单个英文单词，限制并发 3、单请求 3 秒超时、失败最多自动重试 2 次且间隔递增；隐私声明同步补充说明',
    '导入不再等待联网：本地命中词立即导入，未命中词标记「释义待补充」进入持久队列后台补齐并自动更新；无网络时恢复后自动继续；详情页新增释义状态面板与单词行状态标签'
  ] },
  { v: '1.3.22', code: 41, date: '2026-12-23', notes: [
    '重做页面转场：详情 / 子页面进出改为不透明双页水平滑动（300ms 先快后慢），旧页同步左移 1/4 屏宽并略微变暗，去掉淡入淡出重叠与缩放',
    '支持从屏幕左边缘右滑手势返回：页面跟随手指移动，松手按滑动距离决定返回或弹回',
    '底部导航在进入子页面时平滑滑出隐藏、返回时滑入恢复；主页面切换改为淡入 + 轻微上移（250ms）',
    '详情页「开始背诵」按钮改为黑白规范（浅色黑底白字 / 深色白底黑字），全局主按钮投影改为中性'
  ] },
  { v: '1.3.21', code: 40, date: '2026-12-23', notes: [
    '「管理单词本」等操作与确认弹窗改为 iOS 风格底部弹出菜单：弹性滑入、遮罩渐显并模糊背景、支持下滑拖拽关闭、弹出与关闭带轻微震动',
    '「我的」改为正式页面：头像与账号信息、学习统计卡片、学习记录 / 设置 / 账号管理 / 数据备份 / 声明列表行，账号管理与数据备份为独立子页面，图标统一为黑白线条图标',
    '底部导航切换动画：选中高光胶囊弹性滑动、选中项图标放大、页面淡入滑入过渡、切换轻微震动，并保留各页面的滚动位置'
  ] },
  { v: '1.3.20', code: 39, date: '2026-12-23', notes: [
    '首页 / 词库页视觉升级为 Liquid Glass 黑白灰规范：白到浅灰渐变与灰光斑、半透明毛玻璃卡片（高光描边、顶部光泽、24dp 圆角）',
    '导航精简：顶栏只保留 Logo 与深色模式按钮；底部改为「背诵 / 词库 / 我的」三项，学习记录移入个人中心',
    '首页单词本卡片压缩高度，右上角「···」菜单收纳编辑与删除；词库卡片来源仓库与协议折叠显示',
    '自定义背景下辅助文字自动加深/提亮并加玻璃底；词库分类标签横向滚动右侧渐隐；列表底部留白不被导航遮挡'
  ] },
  { v: '1.3.19', code: 38, date: '2026-12-18', notes: [
    '正式发布本阶段全部改进：设置与声明拆分为独立页面，声明新增作者署名（vs）',
    '背诵 / 复习新增答题反馈动效（认识 / 不认识、答对 / 答错）与每次作答一次震动',
    '新增「看义写词」题型，与听音选词 / 听音默写 / 语境默写按算法轮换搭配',
    '连续 2 次听音题答错弹窗询问是否不便听音频，可选择不再推送听音题'
  ] },
  { v: '1.3.18', code: 37, date: '2026-12-17', notes: [
    '「每组背诵单词数」选择从背诵页移到「设置」中',
    '「设置与声明」拆分为「设置」与「声明」两个独立页面',
    '「声明」新增作者署名（vs）与反馈链接，补充权限/数据说明、版权归属与未成年人提示',
    '背诵 / 复习新增答题反馈动效：认识=卡片轻弹+绿色柔光，不认识=卡片轻晃+红色柔光；听音选词/听音默写/语境默写答对答错也有对应动画，手机每次作答给一次震动',
    '新增「看义写词」题型（看中文释义写出英文单词），与听音选词 / 听音默写 / 语境默写按算法轮换搭配',
    '连续 2 次听音题答错后弹窗询问是否不便听音频：选「是」后不再推送听音题（改用看义写词等文字题型），可在「设置 → 听音题目」重新开启'
  ] },
  { v: '1.3.17', code: 36, date: '2026-12-17', notes: [
    '听音选词 / 听音默写 / 语境默写作答后进入反馈页时自动播放一遍单词读音',
    '反馈页「你输入的是」中的错误输入可点击查看词性、音标与释义；若不是英文单词则提示「无此单词」',
    '修复背诵页卡片横向偏移（宽度溢出）问题，卡片恢复居中',
    '修复 Android App 在默写输入时输入法无法正常弹出的问题'
  ] },
  { v: '1.3.16', code: 35, date: '2026-12-17', notes: [
    '修复没有新词或到期单词时无法继续背诵的问题：开始背诵会自动回退为复习已学单词，「复习」可随时复习全部已学单词（不受到期时间限制）',
    '移除多余的「学新词」按钮（开始背诵已包含新词）',
    '点击单词的半透明悬浮框补充显示中文释义；点击悬浮框内的音标可直接播放单词读音',
    '看词识义单词条翻转时自动播放一遍单词读音'
  ] },
  { v: '1.3.15', code: 34, date: '2026-12-17', notes: [
    '新增「每组背诵单词数」选择按钮：5 / 10 / 15 / 20 / 25 / 30 / 全部，开始背诵时从待背单词中随机抽取所选数量',
    '优化题目推送机制：以 10 个单词为一组，先「看词识义」背完本组，再推送听音选词 / 听音默写',
    '看词识义翻面（不认识 / 选错）页面新增语音播放按钮，可随时听单词发音',
    '背诵与复习时点击单词，展开半透明悬浮框显示词性与音标（看词识义卡片未翻转时不触发）'
  ] },
  { v: '1.3.14', code: 33, date: '2026-12-17', notes: [
    '背诵卡片移除 SSP-MMC+ 记忆模型记录框，界面更简洁',
    '背诵时为单词补全并显示音标（缺失时从本地词典 / 在线词典自动补全）'
  ] },
  { v: '1.3.13', code: 32, date: '2026-12-17', notes: [
    '「语境默写」（根据释义句写出单词）调整为只在复习模式出现，背诵与学新词不再出现该题型'
  ] },
  { v: '1.3.12', code: 31, date: '2026-12-17', notes: [
    '优化点击词本卡片时的转场衔接：旧页面快照不再重播按压动画，按下反馈与推入转场更自然'
  ] },
  { v: '1.3.11', code: 30, date: '2026-12-17', notes: [
    '修复页面推入转场时旧页面快照层级过高、短暂遮挡新页面的问题'
  ] },
  { v: '1.3.10', code: 29, date: '2026-12-17', notes: [
    '页面切换新增推入转场：新页面从右侧滑入 350ms，旧页面同时向左后退 90px 并压暗 25%，返回时反向'
  ] },
  { v: '1.3.9', code: 28, date: '2026-12-17', notes: [
    'OCR 图片预览新增共享元素转场：点击缩略图放大铺满全屏（350ms 缓出，圆角 16px → 0），返回按原路缩回'
  ] },
  { v: '1.3.8', code: 27, date: '2026-12-17', notes: [
    '移除墨水扩散转场与液态玻璃导航栏，恢复简洁风格'
  ] },
  { v: '1.3.6', code: 25, date: '2026-12-17', notes: [
    '新增自定义背景：可上传本地图片作为应用背景，页面自动适配并延伸到状态栏',
    '状态栏色彩跟随自定义背景：按背景顶部取色，明暗自动适配',
    '优化应用图标：水墨图标高清化、对比增强，小尺寸更清晰醒目'
  ] },
  { v: '1.3.5', code: 24, date: '2026-12-17', notes: [
    '修复单词卡片左右光晕被裁切的问题，边缘发光完整连贯',
    '接入弹簧物理按压反馈（参考 react-spring / Motion），点击有自然回弹手感',
    'App 内点击增加轻微触感反馈，按钮反馈更真实'
  ] },
  { v: '1.3.4', code: 23, date: '2026-12-17', notes: [
    '修复背诵页在手机上可轻微左右滑动的问题，完全适配手机端宽度',
    '卡片光晕不再横向溢出，滚动容器增加横向裁剪，左右不再留有多余滚动空间'
  ] },
  { v: '1.3.3', code: 22, date: '2026-12-17', notes: [
    'App 端（已安装的桌面应用 / 安装包）不再显示「安装到桌面」「下载 App」入口',
    '账号与数据页在「导入备份恢复」后新增「版本」入口，陈列各版本更新内容',
    '「检查更新」并入「版本」页，与版本记录一起查看'
  ] },
  { v: '1.3.2', code: 21, date: '2026-12-17', notes: [
    '看词识义改为先点「认识 / 不认识」，无论结果都会翻面显示释义加深记忆，再点「下一题」继续',
    '翻面时增加光晕、景深与正反面层次区分，反馈更清晰',
    '修复暗色主题下主按钮被玻璃底色覆盖的问题'
  ] },
  { v: '1.3.1', code: 20, date: '2026-12-17', notes: [
    '新增「语境默写」背诵方式：给出不含目标单词的释义/语境句，默写对应单词',
    '支持查看中文释义提示，语境句优先在线获取并缓存，离线用例句挖空兜底'
  ] },
  { v: '1.3.0', code: 19, date: '2026-12-17', notes: [
    '接入 KDD 2022 SSP-MMC 与 IEEE TKDE 2023 SSP-MMC-Plus，建立间隔重复规划系统框架',
    '记录本机复习日志，后台校准个人记忆系数并用值迭代重解最优复习间隔策略',
    '学习记录页新增记忆模型面板，反馈页显示稳定性/难度/下次复习天数'
  ] },
  { v: '1.2.1', code: 18, date: '2026-12-16', notes: [
    '修复暗色主题下背诵「认识 / 不认识」按钮过暗的问题',
    '上传单词自动去除行首序号（如「20. fling」），并自动清理历史词本中的序号前缀'
  ] },
  { v: '1.2.0', code: 17, date: '2026-12-16', notes: [
    '背诵页右上角新增「背诵模式」：默认顺序 / 日常频率 / 考试频率',
    '新增防同首字母扎堆的打乱逻辑，可随时开关',
    '新增单词自动词频分类接口：上传单词后后台分类高频/常用/不常用，本地未收录的词联网补全'
  ] },
  { v: '1.1.5', code: 16, date: '2026-12-16', notes: [
    '设置与声明更新：新增免责声明、公开词库与数据来源说明、开源署名'
  ] },
  { v: '1.1.4', code: 15, date: '2026-12-16', notes: [
    '修复主题切换时底部导航栏横向错位/折叠的问题'
  ] },
  { v: '1.1.3', code: 14, date: '2026-12-16', notes: [
    '主题切换改为纯合成层淡出淡入，消除逐帧卡顿'
  ] },
  { v: '1.1.1', code: 12, date: '2026-12-16', notes: [
    '修复 App 内更新检查拿不到线上版本清单的问题，持续接收版本推送',
    '补全安装包 minSdk / targetSdk 声明，修复安装失败'
  ] },
  { v: '1.1.0', code: 11, date: '2026-12-16', notes: [
    '公开词库不再内置词条，仅保留开源词库链接，按需联网下载到本地',
    '优化主题切换过渡，新增初中英语公开词库'
  ] },
  { v: '1.0.9', code: 10, date: '2026-12-15', notes: [
    '修复旧版本收不到更新提醒的问题，设置与声明页新增「检查更新」',
    '第二页公开词库与底部导航体验优化'
  ] },
  { v: '1.0.0 – 1.0.8', code: 9, date: '2026-12-15', notes: [
    '四六级/专四专八词库、自建单词本与分组、多选批量移动',
    '液态玻璃主题与明暗切换、多账号数据隔离与备份恢复',
    '图片 OCR 识别、在线词典补全、听音选词/听音默写与真人发音'
  ] }
];
function versionHistoryModal() {
  var items = VERSION_HISTORY.map(function (it) {
    var isCur = it.v === APP_VERSION_NAME;
    var notes = (it.notes || []).map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('');
    return '<div class="ver-item' + (isCur ? ' current' : '') + '">' +
      '<div class="ver-head">' +
        '<div class="ver-name">v' + esc(it.v) + (isCur ? '<span class="ver-cur">当前版本</span>' : '') + '</div>' +
        '<span class="ver-date">' + esc(it.date || '') + '</span>' +
      '</div>' +
      '<ul class="ver-notes">' + notes + '</ul>' +
    '</div>';
  }).join('');
  openModal(modalHead('版本记录', '当前版本 v' + APP_VERSION_NAME + ' · 各版本更新内容陈列') +
    '<div class="ver-current-box">' +
      '<div><b>当前版本</b><span>v' + esc(APP_VERSION_NAME) + '（versionCode ' + APP_VERSION_CODE + '）</span></div>' +
    '</div>' +
    '<div class="ver-list">' + items + '</div>' +
    '<div class="modal-actions"><button class="btn primary" data-action="close-modal">完成</button></div>');
}
/* ==================== 设置 ==================== */
function settingsModal() {
  var mode = state.voiceMode === 'system' ? 'system' : 'online';
  var gs = getStudyPrefs().groupSize;
  var audioOn = getStudyPrefs().audioQuiz !== false;
  function voiceOpt(m, title, desc) {
    return '<button type="button" class="voice-opt' + (mode === m ? ' selected' : '') + '" data-action="pick-voice" data-mode="' + m + '">' +
      '<span class="vo-radio"></span><span class="vo-text"><b>' + title + '</b><small>' + desc + '</small></span></button>';
  }
  function audioOpt(on, title, desc) {
    return '<button type="button" class="voice-opt' + ((!!on === audioOn) ? ' selected' : '') + '" data-action="pick-audio-quiz" data-on="' + (on ? '1' : '0') + '">' +
      '<span class="vo-radio"></span><span class="vo-text"><b>' + title + '</b><small>' + desc + '</small></span></button>';
  }
  var batchOpts = STUDY_BATCH_OPTIONS.map(function (n) {
    var val = n === 'all' ? 'all' : String(n);
    return '<button type="button" class="batch-size-opt' + (String(gs) === val ? ' selected' : '') + '" data-action="pick-study-batch" data-size="' + val + '">' + (n === 'all' ? '全部' : n + ' 个') + '</button>';
  }).join('');
  openModal(modalHead('设置', '外观与背景、每组背诵单词数、听音题目、发音来源与版本。') +
    '<div class="about-sec"><h3>外观与背景</h3>' +
      '<div class="about-row"><span class="ar-label">自定义背景</span>' +
        '<button class="btn sm" data-action="open-wallpaper">' + (state.wallpaper ? '已设置 · 更换' : '设置') + '</button></div>' +
      '<p class="about-hint">可上传本地图片作为背景，页面会自动适配并延伸到状态栏。</p>' +
    '</div>' +
    '<div class="about-sec"><h3>每组背诵单词数</h3>' +
      '<div class="batch-size-grid">' + batchOpts + '</div>' +
      '<p class="about-hint">开始背诵时从待背单词中随机抽取所选数量；默认 10 个一组，背完一组「看词识义」后再推送听音选词 / 听音默写。' +
      (String(gs) === 'all' ? '当前：全部剩余单词一起背。' : '当前：每组 ' + gs + ' 个单词。') + '</p>' +
    '</div>' +
    '<div class="about-sec"><h3>听音题目</h3><div class="voice-opts">' +
      audioOpt(true, '推送听音题', '正常推送「听音选词」「听音默写」等需要听发音的题目') +
      audioOpt(false, '不推送听音题', '不方便听声音时使用：巩固题改用「看义写词」等文字题型，可随时重新开启') +
    '</div></div>' +
    '<div class="about-sec"><h3>发音来源</h3><div class="voice-opts">' +
      voiceOpt('online', '在线真人发音', '使用有道词典公开音频，音质更自然，需要联网；失败时自动回退到系统语音') +
      voiceOpt('system', '系统语音合成', '使用设备本地语音引擎，不发起发音网络请求，适合离线或注重隐私时使用') +
    '</div></div>' +
    '<div class="about-sec"><h3>版本</h3><p>词宇 v' + APP_VERSION_NAME + ' · 打开时自动检查新版本</p>' +
      '<button class="btn sm" data-action="open-version-history">查看版本记录</button></div>' +
    '<div class="modal-actions"><button class="btn primary" data-action="close-modal">完成</button></div>');
}
/* ==================== 声明 ==================== */
function statementModal() {
  openModal(modalHead('声明', '作者、数据与隐私、开源许可与免责声明。') +
    '<div class="about-sec"><h3>作者</h3>' +
      '<p><b>词宇</b> · 作者：<b>vs</b>（个人独立设计与开发 · 公益免费 · 非商业）</p>' +
      '<p>问题反馈、建议或合作：<button type="button" class="about-link" data-action="open-ext" data-url="https://github.com/xiaoy1314/ciyu">github.com/xiaoy1314/ciyu</button></p>' +
    '</div>' +
    '<div class="about-sec"><h3>数据与隐私</h3>' +
      '<p>单词本、学习进度、账号与所有设置都只保存在本机（浏览器或 App 的本地存储），不会上传到我们的服务器，也没有账号云同步。</p>' +
      '<p>只有在你主动使用联网功能时，页面会直接向第三方发起请求：在线发音（有道词典）、在线词典补充（Free Dictionary API / 有道公开接口）、图片识别（Tesseract.js CDN）、公开词库下载（jsDelivr / GitHub 开源词表文件）、上传单词的在线词频分类（Datamuse 公开词频接口）。这些请求只用于获取学习资源或词频数据，不包含你的单词本内容。</p>' +
      '<p>在线词典补充仅在本地词典（含词形还原与拼写纠正）查不到时触发，每次请求只发送单个英文单词（通过 URL 查询参数或路径传递），不会上传图片、单词本、学习记录或任何账号信息；查询到的释义与音标缓存在本机永久复用，查不到的结果在本机记录 30 天内不重复查询，同一单词在同一设备只联网查询一次；待补充队列也只保存在本机，用于恢复网络后自动继续。</p>' +
      '<p>记忆模型会在本机记录每次复习的间隔、记忆稳定性估计、预测回忆概率与作答结果，仅用于在本机校准记忆模型与重新求解复习策略，不会上传到任何服务器。</p>' +
      '<p>应用不会申请通讯录、定位、麦克风等权限；使用图片识别时仅读取你主动选择的图片，识别在本机完成（识别引擎脚本从公共 CDN 加载）；自定义背景图片仅保存在本机。本机账号的数据可随时在「账号与数据」中导出备份或删除；卸载 App、清理浏览器数据或更换设备后数据可能丢失且无法恢复。</p>' +
    '</div>' +
    '<div class="about-sec"><h3>公开词库与数据来源</h3>' +
      '<p>应用内不内置公开词库词条，仅在词库页提供开源词库链接；你点击下载后才会从 KyleBing/english-vocabulary 开源仓库（BSD-3-Clause）实时拉取词表并保存到本机，下载后可离线使用。</p>' +
    '</div>' +
    '<div class="about-sec"><h3>开源组件与许可</h3><ul class="about-list">' +
      '<li><b>ECDICT</b>（skywind3000）· MIT License —— 离线音标与中文释义数据</li>' +
      '<li><b>english-vocabulary</b>（KyleBing）· BSD-3-Clause —— 公开词库（初中/高中/考研/托福/SAT）开源词表及四六级/专四专八补充词表</li>' +
      '<li><b>FrequencyWords</b>（hermitdave）· MIT License —— OCR 常用词校验与日常频率词频</li>' +
      '<li><b>CETVocabulary / NETEMVocabulary</b>（exam-data）· CC BY-NC-SA 4.0 —— 四六级/考研等公开真题语料词频统计</li>' +
      '<li><b>cet4-sense-freq</b> · CC BY-NC-SA 4.0 —— 2015-2023 四级真题词频统计</li>' +
      '<li><b>Tesseract.js</b> · Apache-2.0 —— 图片文字识别引擎</li>' +
      '<li><b>Liquid Glass 模板</b>（yichen08092025）· MIT License —— 液态玻璃视觉风格</li>' +
      '<li><b>theme-toggle-effect</b>（rudrodip）· 思路参考 —— 主题明暗切换过渡</li>' +
      '<li><b>Datamuse API</b> —— 上传单词的在线词频分类补充</li>' +
      '<li><b>SSP-MMC</b>（Ye, Su &amp; Cao, KDD 2022；maimemo/SSP-MMC）· 代码 MIT License —— DSR 记忆模型（难度 d / 记忆稳定性 h / 回忆概率 R）与随机最短路径最优复习间隔调度</li>' +
      '<li><b>SSP-MMC-Plus</b>（Su, Ye, Nie, Cao &amp; Chen, IEEE TKDE 2023, DOI 10.1109/TKDE.2023.3251721；maimemo/SSP-MMC-Plus）· 代码 MIT License —— 捕捉记忆动态的间隔重复规划框架：记忆预测校准与调度策略优化交替迭代</li>' +
      '<li><b>Capacitor</b> · MIT License —— iOS 原生壳工程</li>' +
      '<li><b>Animate.css</b>（animate-css/animate.css）· 思路参考 —— 答题对错反馈动效关键帧（bounceIn / headShake / pulse），内联改写为本项目风格</li>' +
    '</ul></div>' +
    '<div class="about-sec"><h3>免责声明</h3>' +
      '<p>词宇是一个公益、免费、非商业的个人学习工具，不提供付费服务，也不含广告或诱导消费。</p>' +
      '<p>词库、音标、释义、例句、发音音频与 OCR 识别结果来自开源数据或第三方公开接口，可能存在遗漏、误差或个别错误，仅供学习参考，请以权威词典、教材及老师讲解为准。</p>' +
      '<p>公开词库文件托管在第三方开源仓库与 CDN，其内容、可用性与访问速度由第三方决定；如相关权利人认为内容不当，可联系我们及时调整或移除。</p>' +
      '<p>学习数据仅保存在本机，卸载 App、清理浏览器数据或更换设备后可能丢失，请定期在「账号与数据」中备份导出；因设备故障、误删、清理缓存等造成的数据丢失，本工具不承担责任。</p>' +
      '<p>日常频率与考试频率基于公开词频数据估算，与真实考试或个人使用习惯可能存在偏差，仅供参考，不构成任何考试结果承诺。</p>' +
      '<p>复习间隔、记忆稳定性与难度由 SSP-MMC / SSP-MMC-Plus 记忆模型基于公开研究与你的本机复习记录估算，个体记忆差异、作答状态与日志数量都会影响调度效果，仅供学习规划参考，不保证学习效率或考试成绩。</p>' +
      '<p>本应用为作者个人开发的公益学习作品，与任何考试机构、出版社或词典品牌无关；词库中的词汇、释义、例句等内容版权归原权利人所有，仅供个人学习参考使用。</p>' +
      '<p>如你为未成年人，请在监护人知情并指导下使用本工具。</p>' +
      '<p>使用本工具即表示你已理解并同意以上说明。祝学习顺利。</p>' +
    '</div>' +
    '<div class="modal-actions"><button class="btn primary" data-action="close-modal">完成</button></div>');
}
function createBookModal() {
  loadWordDict();
  openModal(modalHead('新建单词本', '给词本起个名字，再粘贴或上传你的单词。') +
    '<div class="field"><label>单词本名称</label><input id="bookNameInput" placeholder="例如：我的高频词" /></div>' +
    wordsFormHtml('submit-create', '创建单词本'));
}
function importModal() {
  loadWordDict();
  var b = getBook(state.bookId);
  openModal(modalHead('导入单词', '向「' + esc(b ? b.name : '') + '」添加单词。支持粘贴或上传文件。') + wordsFormHtml('submit-import', '导入到词本'));
}
function editBookModal(bookId) {
  var b = getBook(bookId || state.bookId);
  if (!b || b.builtin) return;
  var curColor = b.color || PALETTE[0];
  var colors = PALETTE.map(function (c) {
    return '<button type="button" class="color-dot' + (c.toLowerCase() === curColor.toLowerCase() ? ' active' : '') + '" data-action="pick-color" data-color="' + esc(c) + '" style="background:' + esc(c) + '" aria-label="选择颜色"></button>';
  }).join('');
  openModal(modalHead('编辑单词本', '修改名称、简介或主题色，保存后立即生效。') +
    '<div class="field"><label>单词本名称</label><input id="editBookName" value="' + esc(b.name) + '" /></div>' +
    '<div class="field"><label>简介（可选）</label><input id="editBookDesc" value="' + esc(b.desc || '') + '" placeholder="例如：我的高频错词" /></div>' +
    '<div class="field"><label>主题色</label><div class="color-row">' + colors + '</div><input type="hidden" id="editBookColor" value="' + esc(curColor) + '" /></div>' +
    '<div class="modal-actions"><button class="btn ghost" data-action="close-modal">取消</button>' +
    '<button class="btn primary" data-action="submit-edit-book" data-id="' + esc(b.id) + '">保存</button></div>');
}
function editWordModal(key) {
  var b = getBook(state.bookId);
  if (!b || b.builtin) return;
  var w = b.words.filter(function (x) { return wordKey(x) === key; })[0];
  if (!w) return;
  openModal(modalHead('编辑单词', '修改后立即保存到当前词本。') +
    '<div class="field"><label>单词 *</label><input id="ewWord" value="' + esc(w.word) + '" /></div>' +
    '<div class="field"><label>音标</label><input id="ewPhonetic" value="' + esc(w.phonetic || '') + '" placeholder="例如：/məˈtɪkjələs/" /></div>' +
    '<div class="field"><label>释义 *</label><textarea id="ewMeaning" class="plain-ta">' + esc(w.meaning || '') + '</textarea></div>' +
    '<div class="field"><label>例句</label><input id="ewExample" value="' + esc(w.example || '') + '" /></div>' +
    '<div class="field"><label>例句翻译</label><input id="ewTrans" value="' + esc(w.exampleTranslation || '') + '" /></div>' +
    '<div class="field"><label>所在分组</label><select id="ewGroup">' + groupOptionsHtml(b, w.groupId) + '</select></div>' +
    '<div class="modal-actions"><button class="btn ghost" data-action="close-modal">取消</button>' +
    '<button class="btn primary" data-action="submit-edit-word" data-key="' + esc(key) + '">保存修改</button></div>');
}
function bookMoreModal(bookId) {
  var b = getBook(bookId);
  if (!b || b.builtin) return;
  openSheet(
    '<div class="sheet-title">' + esc(b.name) + '</div>' +
    '<div class="sheet-sub">管理这个单词本</div>' +
    '<div class="sheet-actions">' +
      '<button class="sheet-btn" data-action="edit-book" data-id="' + esc(b.id) + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>' +
        '<span>编辑单词本</span></button>' +
      '<button class="sheet-btn danger" data-action="delete-book" data-id="' + esc(b.id) + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/><path d="M10 11v6M14 11v6"/></svg>' +
        '<span>删除单词本</span></button>' +
    '</div>' +
    '<button class="sheet-btn cancel" data-action="close-modal">取消</button>'
  );
}
function deleteBookModal(bookId) {
  var b = getBook(bookId || state.bookId);
  if (!b || b.builtin) return;
  pendingDeleteBookId = b.id;
  openSheet(
    '<div class="sheet-title">删除单词本</div>' +
    '<div class="sheet-sub">将删除「' + esc(b.name) + '」及其全部单词和学习进度，删除后无法恢复。</div>' +
    '<div class="sheet-actions">' +
      '<button class="sheet-btn danger" data-action="confirm-delete">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/><path d="M10 11v6M14 11v6"/></svg>' +
        '<span>确认删除</span></button>' +
    '</div>' +
    '<button class="sheet-btn cancel" data-action="close-modal">取消</button>'
  );
}
function renameModal() {
  var b = getBook(state.bookId);
  openModal(modalHead('重命名单词本', '修改后会立即保存。') +
    '<div class="field"><label>单词本名称</label><input id="renameInput" value="' + esc(b ? b.name : '') + '" /></div>' +
    '<div class="modal-actions"><button class="btn ghost" data-action="close-modal">取消</button>' +
    '<button class="btn primary" data-action="submit-rename">保存</button></div>');
}
function manageGroupsModal() {
  var b = getBook(state.bookId);
  if (!b) return;
  var rows = (b.groups || []).map(function (g) {
    return '<div class="mg-row" data-gid="' + esc(g.id) + '">' +
      '<input class="mg-name" value="' + esc(g.name) + '" />' +
      '<span class="mg-count">' + wordsInGroup(b, g.id).length + ' 词</span>' +
      '<button class="btn sm" data-action="rename-group" data-gid="' + esc(g.id) + '">保存</button>' +
      '<button class="btn sm danger" data-action="delete-group" data-gid="' + esc(g.id) + '">删除</button></div>';
  }).join('');
  openModal(modalHead('管理分组', '重命名或删除分组；删除后该组单词会移入其它组。') +
    '<div class="mg-list">' + rows + '</div>' +
    '<div class="field" style="margin-top:18px"><label>新建分组</label><input id="newGroupName" placeholder="例如：高频真题词" /></div>' +
    '<div class="modal-actions"><button class="btn ghost" data-action="close-modal">完成</button>' +
    '<button class="btn primary" data-action="add-group">＋ 添加分组</button></div>');
}
function addWordModal() {
  loadWordDict();
  openModal(modalHead('添加单词', '手动添加一个单词到当前词本。') +
    '<div class="field"><label>单词 *</label><input id="awWord" placeholder="例如：meticulous" /></div>' +
    '<div class="field"><label>音标</label><input id="awPhonetic" placeholder="/məˈtɪkjələs/" /></div>' +
    '<div class="field"><label>释义 *</label><input id="awMeaning" placeholder="adj. 一丝不苟的" /></div>' +
    '<div class="field"><label>例句</label><input id="awExample" placeholder="She is meticulous about her work." /></div>' +
    '<div class="field"><label>例句翻译</label><input id="awTrans" placeholder="她对工作一丝不苟。" /></div>' +
    '<div class="modal-actions"><button class="btn ghost" data-action="close-modal">取消</button>' +
    '<button class="btn primary" data-action="submit-add">添加</button></div>');
}

/* ==================== 事件 ==================== */
/* ==================== OCR 图片全屏预览（共享元素转场） ==================== */
var imgViewerState = null;
var imgViewerBusy = false;
var IMG_VIEWER_DURATION = 350;
var IMG_VIEWER_EASE = 'cubic-bezier(0, 0, 0.2, 1)';
var IMG_VIEWER_RADIUS = 16;

function openImageViewer(thumbImg) {
  if (imgViewerBusy || !thumbImg) return;
  var viewer = $('#imgViewer');
  var vimg = $('#imgViewerImg');
  if (!viewer || !vimg) return;
  var r = thumbImg.getBoundingClientRect();
  var vw = window.innerWidth, vh = window.innerHeight;
  var sx = r.width / vw, sy = r.height / vh;
  var tx = r.left + r.width / 2 - vw / 2;
  var ty = r.top + r.height / 2 - vh / 2;

  imgViewerState = { thumbImg: thumbImg };
  imgViewerBusy = true;
  vimg.src = thumbImg.src;
  vimg.style.transition = 'none';
  vimg.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sx + ',' + sy + ')';
  vimg.style.borderRadius = IMG_VIEWER_RADIUS + 'px';
  viewer.hidden = false;
  thumbImg.style.opacity = '0';

  requestAnimationFrame(function () {
    requestAnimationFrame(function () {
      vimg.style.transition = 'transform ' + IMG_VIEWER_DURATION + 'ms ' + IMG_VIEWER_EASE +
        ', border-radius ' + IMG_VIEWER_DURATION + 'ms ' + IMG_VIEWER_EASE;
      vimg.style.transform = 'translate(0px,0px) scale(1,1)';
      vimg.style.borderRadius = '0px';
      setTimeout(function () { imgViewerBusy = false; }, IMG_VIEWER_DURATION + 30);
    });
  });
}

function closeImageViewer() {
  if (imgViewerBusy || !imgViewerState) return;
  var viewer = $('#imgViewer'), vimg = $('#imgViewerImg');
  var thumbImg = imgViewerState.thumbImg;
  if (!viewer || !vimg || !thumbImg) return;
  var r = thumbImg.getBoundingClientRect();
  var vw = window.innerWidth, vh = window.innerHeight;
  var sx = r.width / vw, sy = r.height / vh;
  var tx = r.left + r.width / 2 - vw / 2;
  var ty = r.top + r.height / 2 - vh / 2;

  imgViewerBusy = true;
  vimg.style.transition = 'transform ' + IMG_VIEWER_DURATION + 'ms ' + IMG_VIEWER_EASE +
    ', border-radius ' + IMG_VIEWER_DURATION + 'ms ' + IMG_VIEWER_EASE;
  vimg.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sx + ',' + sy + ')';
  vimg.style.borderRadius = IMG_VIEWER_RADIUS + 'px';

  setTimeout(function () {
    viewer.hidden = true;
    vimg.style.transition = 'none';
    thumbImg.style.opacity = '1';
    imgViewerState = null;
    imgViewerBusy = false;
  }, IMG_VIEWER_DURATION + 30);
}

document.addEventListener('click', function (e) {
  // 转场 / 左滑手势期间全局加锁：任何点击都不触发跳转，避免连点或中途点击叠出第三个页面层
  if (isNavLocked() || (pageHostEl() && pageHostEl().classList.contains('is-transitioning'))) {
    e.preventDefault();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation(); else e.stopPropagation();
    return;
  }
  // 点击背诵/复习中的单词 → 展开「词性 + 音标」半透明悬浮框；看词识义卡片未翻转（单词条）时不触发
  var swEl = e.target && e.target.closest ? e.target.closest('.study-word') : null;
  if (swEl) {
    var fl = swEl.closest('.flashcard');
    if (fl && !fl.classList.contains('flipped')) return;
    e.preventDefault();
    showWordTip(swEl);
    return;
  }
  // 点击反馈页「你输入的是 xxx」中的错误单词 → 查词并显示信息，查不到提示无此单词
  var typedEl = e.target && e.target.closest ? e.target.closest('.typed-word') : null;
  if (typedEl) {
    e.preventDefault();
    showTypedWordTip(typedEl);
    return;
  }
  // 点击悬浮框内的音标 → 自动播放该单词读音
  var wtPhEl = e.target && e.target.closest ? e.target.closest('#wordTip .wt-ph') : null;
  if (wtPhEl) {
    e.preventDefault();
    e.stopPropagation();
    if (wordTipWordText) speak(wordTipWordText);
    if (wordTipTimer) clearTimeout(wordTipTimer);
    wordTipTimer = setTimeout(hideWordTip, 3200);
    return;
  }
  if (e.target && !(e.target.closest && e.target.closest('#wordTip'))) hideWordTip();
  // OCR 缩略图 → 全屏预览（共享元素转场）
  var thumbImg = e.target && e.target.closest ? e.target.closest('#imgPreview img') : null;
  if (thumbImg) { e.preventDefault(); openImageViewer(thumbImg); return; }
  if (e.target && (e.target.id === 'imgViewer' || e.target.id === 'imgViewerImg' || e.target.id === 'imgViewerClose')) {
    closeImageViewer();
    return;
  }
  var t = e.target.closest('[data-action]');
  if (groupPickOpenKey) {
    var inPick = t && /^(open-group-pick|pick-word-group)$/.test(t.getAttribute('data-action') || '');
    if (!inPick) closeGroupPick();
  }
  if (!t) {
    if (e.target.id === 'overlay') closeModal();
    return;
  }
  var a = t.getAttribute('data-action');
  if (a === 'open-group-pick') { openGroupPick(t); return; }
  if (a === 'pick-word-group') { pickWordGroup(t.getAttribute('data-key'), t.getAttribute('data-gid')); return; }
  if (a === 'open-dict-cand') { openDictCandSheet(t.getAttribute('data-key')); return; }
  if (a === 'accept-dict-cand') { acceptDictCandidate(t.getAttribute('data-key')); return; }
  if (a === 'dismiss-dict-cand') { dismissDictCandidate(t.getAttribute('data-key')); return; }
  if (a === 'retry-dict-queue') {
    var rn = retryPendingDictForBook(state.bookId);
    if (navigator.onLine === false) { toast('当前无网络，单词已留在待补充队列，恢复网络后自动继续'); return; }
    kickDictQueue(true);
    if (rn) toast('已重新开始后台补充（' + rn + ' 个单词）');
    return;
  }

  if (a === 'toggle-theme') { toggleTheme(e); return; }
  if (a === 'open-ext') {
    var extUrl = t.getAttribute('data-url') || '';
    if (window.CiyuApp && window.CiyuApp.openExternal) {
      e.preventDefault();
      try { window.CiyuApp.openExternal(extUrl); return; } catch (err) {}
    }
    e.preventDefault();
    if (extUrl) { try { window.open(extUrl, '_blank', 'noopener'); } catch (err2) {} }
    return;
  }
  if (a === 'nav-page' || a === 'go-library') {
    var pg = a === 'go-library' ? 'library' : t.getAttribute('data-page');
    closeModal();
    if (state.view === 'study') stopStudyAudio();
    switchPage(pg);
    return;
  }
  if (a === 'toggle-clue-hint') {
    var ch = $('#clueHint');
    if (ch) {
      var willShow = ch.classList.contains('hidden');
      ch.classList.toggle('hidden', !willShow);
      t.textContent = willShow ? '收起中文释义' : '需要提示？查看中文释义';
    }
    return;
  }
  if (a === 'reset-memory-model') { resetMemoryModel(); return; }
  if (a === 'open-study-order') { studyOrderModal(); return; }
  if (a === 'pick-study-batch') {
    var bs = t.getAttribute('data-size');
    applyStudyBatchSize(bs);
    // 设置弹窗内：重新渲染以刷新选中态与当前值说明
    if ($('.batch-size-grid')) settingsModal();
    return;
  }
  if (a === 'pick-study-order') {
    var po = t.getAttribute('data-order') || 'def';
    closeModal();
    applyStudyOrder(po, getStudyPrefs().shuffle);
    return;
  }
  if (a === 'toggle-study-shuffle') {
    var cp = getStudyPrefs();
    applyStudyOrder(cp.order, !cp.shuffle);
    studyOrderModal();
    return;
  }
  if (a === 'import-public') { importPublicBook(t.getAttribute('data-pid'), false); return; }
  if (a === 'import-public-study') { importPublicBook(t.getAttribute('data-pid'), true); return; }
  if (a === 'study-public') {
    var spid = t.getAttribute('data-pid');
    var spb = state.customBooks.filter(function (b) { return b.id === 'pub_' + spid; })[0];
    if (spb) { state.selLib = spb.id; lsSet(KEYS.selLib, spb.id); startStudy(spb.id, 'due', 'all'); }
    return;
  }
  if (a === 'go-home') { closeModal(); if (state.view === 'study') stopStudyAudio(); state.view = 'home'; render(); return; }
  if (a === 'go-stats') { closeModal(); state.view = 'stats'; render(); return; }
  if (a === 'go-book' || a === 'open-book') {
    var goBook = function () {
      state.bookId = t.getAttribute('data-id');
      state.view = 'detail';
      state.search = '';
      state.selectMode = false;
      state.selectedKeys = {};
      render();
    };
    goBook();
    return;
  }
  if (a === 'create-book') { createBookModal(); return; }
  if (a === 'import-words') { importModal(); return; }
  if (a === 'start-select') { enterSelectMode(); return; }
  if (a === 'exit-select') { exitSelectMode(); return; }
  if (a === 'toggle-select') {
    if (suppressRowClick) { suppressRowClick = false; return; }
    if (!state.selectMode) return;
    toggleSelectKey(t.getAttribute('data-key'), t);
    return;
  }
  if (a === 'move-selected-groups') { moveSelectedModal(); return; }
  if (a === 'pick-move-group') {
    var pgid = t.getAttribute('data-gid');
    if (!pgid) return;
    state.moveTargetGid = pgid;
    $$('.move-group-opt').forEach(function (el) { el.classList.toggle('selected', el === t); });
    var mng = $('#moveNewGroup'); if (mng) mng.value = '';
    return;
  }
  if (a === 'confirm-move-group') {
    var mb = getBook(state.bookId);
    if (!mb || mb.builtin) return;
    var keysToMove = selectedKeysInBook(mb);
    if (!keysToMove.length) { toast('请先选择要分组的单词'); return; }
    var newName = ($('#moveNewGroup') || {}).value.trim();
    var targetGid = state.moveTargetGid;
    var targetName = '';
    if (newName) {
      if (newName.length > 20) newName = newName.slice(0, 20);
      var dup = (mb.groups || []).filter(function (g) { return g.name === newName; })[0];
      if (dup) targetGid = dup.id;
      else {
        targetGid = 'g_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        mb.groups = mb.groups || [];
        mb.groups.push({ id: targetGid, name: newName });
      }
    }
    if (!groupOf(mb, targetGid)) { toast('请选择目标分组'); return; }
    var moved = 0, map = {};
    keysToMove.forEach(function (k) { map[k] = 1; });
    mb.words.forEach(function (w) { if (map[wordKey(w)]) { w.groupId = targetGid; moved++; } });
    lsSet(KEYS.custom, state.customBooks);
    state.selectMode = false;
    state.selectedKeys = {};
    state.moveTargetGid = null;
    closeModal();
    render(true);
    haptic([12, 30, 18]);
    targetName = (groupOf(mb, targetGid) || {}).name || '分组';
    toast('已将 ' + moved + ' 个单词移入「' + targetName + '」');
    return;
  }
  if (a === 'clear-search') {
    state.search = '';
    var csi = $('#searchInput'); if (csi) { csi.value = ''; csi.focus(); }
    renderWordList();
    return;
  }
  if (a === 'install-app') {
    if (deferredInstallPrompt) {
      try { deferredInstallPrompt.prompt(); } catch (err) {}
      deferredInstallPrompt = null;
      return;
    }
    installGuideModal();
    return;
  }
  if (a === 'guide-tab') { installGuideModal(t.getAttribute('data-p')); return; }
  if (a === 'copy-app-link') {
    copyTextSafe('https://a332809cbef0151c7.app.workbuddy.host/?sharecode=C4YAKUYK7I');
    return;
  }
  if (a === 'dismiss-install-tip') {
    e.stopPropagation();
    lsSet('spell_install_dismissed', true);
    render(true);
    return;
  }
  if (a === 'open-version-history') { versionHistoryModal(); return; }
  if (a === 'dismiss-update') {
    lsSet('spell_update_dismissed', Number(t.getAttribute('data-ver')) || 0);
    closeModal();
    toast('已忽略本次更新提醒');
    return;
  }
  if (a === 'do-update') {
    var url = t.getAttribute('data-url') || 'app.html?sharecode=C4YAKUYK7I';
    closeModal();
    if (window.CiyuApp && window.CiyuApp.openExternal) {
      try { window.CiyuApp.openExternal('https://a332809cbef0151c7.app.workbuddy.host/' + url); return; } catch (err) {}
    }
    location.href = url;
    return;
  }
  if (a === 'open-settings') { settingsModal(); return; }
  if (a === 'open-about') { statementModal(); return; }
  if (a === 'audio-ask-no') { closeModal(); toast('好的，继续正常出题'); return; }
  if (a === 'audio-ask-yes') {
    var curPref = getStudyPrefs();
    saveStudyPrefs({ order: curPref.order, shuffle: curPref.shuffle, groupSize: curPref.groupSize, audioQuiz: false });
    var asy = state.studySession;
    if (asy && !asy.done) { asy.audioOff = true; stripAudioFromQueue(asy); }
    closeModal();
    render();
    toast('已关闭听音题目，后续不再推送听音题');
    return;
  }
  if (a === 'pick-audio-quiz') {
    var audioOn2 = t.getAttribute('data-on') === '1';
    var cp2 = getStudyPrefs();
    saveStudyPrefs({ order: cp2.order, shuffle: cp2.shuffle, groupSize: cp2.groupSize, audioQuiz: audioOn2 });
    var asy2 = state.studySession;
    if (asy2 && !asy2.done) { asy2.audioOff = !audioOn2; if (!audioOn2) { stripAudioFromQueue(asy2); render(); } }
    settingsModal();
    toast(audioOn2 ? '已开启听音题目' : '已关闭听音题目，后续不推送听音题');
    return;
  }
  if (a === 'open-wallpaper') { wallpaperModal(); return; }
  if (a === 'pick-wallpaper') { pickWallpaper(); return; }
  if (a === 'clear-wallpaper') { clearWallpaper(); return; }
  if (a === 'pick-voice') {
    var vm = t.getAttribute('data-mode') === 'system' ? 'system' : 'online';
    state.voiceMode = vm;
    lsSet(KEYS.voice, vm);
    $$('.voice-opt').forEach(function (el) { el.classList.toggle('selected', el === t); });
    haptic(10);
    toast(vm === 'system' ? '已切换为系统语音合成' : '已切换为在线真人发音');
    return;
  }
  if (a === 'open-users') { state.view = 'me'; render(); return; }
  if (a === 'go-me') { state.view = 'me'; render(); return; }
  if (a === 'go-account') { state.view = 'account'; render(); return; }
  if (a === 'go-backup') { state.view = 'backup'; render(); return; }
  if (a === 'add-user') {
    var uname = ($('#newUserName') || {}).value.trim();
    if (!uname) { toast('请输入用户名'); return; }
    if ((state.users || []).some(function (u) { return u.name === uname; })) { toast('该用户名已存在'); return; }
    var nu = { id: 'u_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: uname, createdAt: Date.now() };
    state.users.push(nu);
    lsSet(USER_STORE.users, state.users);
    lsSet(USER_STORE.active, nu.id);
    try { sessionStorage.setItem('spell_flash', '已创建并切换到「' + uname + '」'); } catch (e) {}
    location.reload();
    return;
  }
  if (a === 'switch-user') {
    var suid = t.getAttribute('data-id');
    if (!suid || suid === state.activeUserId) return;
    var su = (state.users || []).filter(function (u) { return u.id === suid; })[0];
    lsSet(USER_STORE.active, suid);
    try { sessionStorage.setItem('spell_flash', '已切换到「' + (su ? su.name : '新账号') + '」'); } catch (e) {}
    location.reload();
    return;
  }
  if (a === 'delete-user') {
    var duid = t.getAttribute('data-id');
    if (!duid || duid === state.activeUserId) { toast('当前账号不能删除'); return; }
    state.users = (state.users || []).filter(function (u) { return u.id !== duid; });
    lsSet(USER_STORE.users, state.users);
    deleteUserDataKeys(duid);
    updateUserBadge();
    render(true);
    toast('已删除该账号及其数据');
    return;
  }
  if (a === 'export-data') { exportCurrentUserData(); return; }
  if (a === 'pick-import-data') { var ufi = $('#userImportInput'); if (ufi) ufi.click(); return; }
  if (a === 'rename-book') { renameModal(); return; }
  if (a === 'book-more') { bookMoreModal(t.getAttribute('data-id')); return; }
  if (a === 'edit-book') { editBookModal(t.getAttribute('data-id') || state.bookId); return; }
  if (a === 'pick-color') {
    var cc = t.getAttribute('data-color');
    var ci = $('#editBookColor'); if (ci) ci.value = cc;
    $$('.color-dot').forEach(function (d) { d.classList.toggle('active', d === t); });
    return;
  }
  if (a === 'edit-word') { editWordModal(t.getAttribute('data-key')); return; }
  if (a === 'add-word') { addWordModal(); return; }
  if (a === 'close-modal') { closeModal(); return; }

  if (a === 'select-group') {
    state.groupFilter[state.bookId] = t.getAttribute('data-group');
    render(true); return;
  }
  if (a === 'study-group') {
    startStudy(state.bookId, 'due', t.getAttribute('data-group')); return;
  }
  if (a === 'download-book') { downloadBook(t.getAttribute('data-id') || state.bookId); return; }
  if (a === 'select-lib') { switchLib(t.getAttribute('data-id')); return; }
  if (a === 'load-more') { state.listLimit = (state.listLimit || 100) + 100; renderWordList(); return; }
  if (a === 'download-all') { downloadAll(); return; }
  if (a === 'open-packs') { packsModal(); return; }
  if (a === 'apply-packs') { applyPacks(); return; }
  if (a === 'manage-groups') { manageGroupsModal(); return; }
  if (a === 'rename-group') {
    var gb = getBook(state.bookId);
    var gid = t.getAttribute('data-gid');
    var g = groupOf(gb, gid);
    var row = t.closest('.mg-row');
    var nv = row ? ($('.mg-name', row) || {}).value.trim() : '';
    if (!nv) { toast('分组名不能为空'); return; }
    if (g) { g.name = nv; lsSet(KEYS.custom, state.customBooks); }
    manageGroupsModal(); render(); toast('分组已重命名'); return;
  }
  if (a === 'delete-group') {
    var gb2 = getBook(state.bookId);
    var gid2 = t.getAttribute('data-gid');
    if (!gb2 || !gb2.groups || gb2.groups.length <= 1) { toast('至少保留一个分组'); return; }
    var fallback = gb2.groups.filter(function (x) { return x.id !== gid2; })[0];
    gb2.words.forEach(function (w) { if (w.groupId === gid2) w.groupId = fallback.id; });
    gb2.groups = gb2.groups.filter(function (x) { return x.id !== gid2; });
    if (state.groupFilter[state.bookId] === gid2) state.groupFilter[state.bookId] = 'all';
    lsSet(KEYS.custom, state.customBooks);
    manageGroupsModal(); render(); toast('分组已删除，单词已移入「' + fallback.name + '」'); return;
  }
  if (a === 'add-group') {
    var gb3 = getBook(state.bookId);
    var gn = ($('#newGroupName') || {}).value.trim();
    if (!gn) { toast('请输入分组名称'); return; }
    if (gb3) { gb3.groups.push({ id: uid(), name: gn }); lsSet(KEYS.custom, state.customBooks); }
    manageGroupsModal(); render(); toast('已创建分组「' + gn + '」'); return;
  }

  if (a === 'study') {
    var bookId = t.getAttribute('data-book') || state.bookId;
    startStudy(bookId, t.getAttribute('data-mode') || 'due');
    return;
  }
  if (a === 'close-study') { stopStudyAudio(); state.view = 'detail'; render(); return; }
  if (a === 'flip') { flipCard(); return; }
  if (a === 'speak') { e.stopPropagation(); speak(t.getAttribute('data-word')); return; }
  if (a === 'answer') { answer(t.getAttribute('data-known') === 'true'); return; }
  if (a === 'study-speak') { e.stopPropagation(); var si = currentStudyItem(); if (si) speak(si.w.word); return; }
  if (a === 'study-choice') { answerChoice(t.getAttribute('data-word')); return; }
  if (a === 'study-spell-submit') { submitSpell(false); return; }
  if (a === 'study-spell-reveal') { submitSpell(true); return; }
  if (a === 'study-next') { nextStudyItem(); return; }

  if (a === 'tab-paste' || a === 'tab-upload' || a === 'tab-image') {
    switchTab(a === 'tab-paste' ? 'paste' : a === 'tab-upload' ? 'upload' : 'image'); return;
  }
  if (a === 'pick-image') { var ii = $('#imageInput'); if (ii) ii.click(); return; }
  if (a === 'run-ocr') { runOcr(); return; }
  if (a === 'fill-sample') { var ta = $('#wordsText'); if (ta) ta.value = SAMPLE_TEXT; toast('已填入示例'); return; }
  if (a === 'download-template') {
    var blob = new Blob(['\ufeff' + SAMPLE_TEXT], { type: 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url; link.download = '单词导入模板.txt'; link.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    return;
  }
  if (a === 'pick-file') { var fi = $('#fileInput'); if (fi) fi.click(); return; }

  if (a === 'submit-create') {
    if (t.disabled) return;
    var name = ($('#bookNameInput') || {}).value.trim();
    if (!name) { toast('请输入单词本名称'); return; }
    var words = getTypedWords();
    var oldLabel = t.innerHTML;
    t.disabled = true;
    if (words.length) t.textContent = '正在核对本地词典…';
    var ready = words.length ? loadWordDict() : Promise.resolve();
    ready.then(function () {
      try {
        var stats = words.length ? prepareWordsLocally(words) : { filled: 0, localFilled: 0, fixed: 0, pending: [] };
        var ded = dedupeWordsByKey(words, {});
        words = ded.list;
        words.forEach(function (w) { w.groupId = 'g_default'; });
        var book = { id: uid(), name: name, sub: '自建词库', desc: '我的自定义词库', color: PALETTE[state.customBooks.length % PALETTE.length], words: words, groups: [{ id: 'g_default', name: '默认分组' }], createdAt: Date.now(), builtin: false };
        var pendingCount = queueDictForWords(book.id, words);
        state.customBooks.push(book);
        lsSet(KEYS.custom, state.customBooks);
        if (words.length) scheduleClassify(book.id, words);
        if (pendingCount) { lsSet(KEYS.custom, state.customBooks); kickDictQueue(); }
        closeModal();
        state.bookId = book.id; state.view = 'detail'; state.search = '';
        render();
        var parts = [];
        if (stats.fixed) parts.push('纠正拼写 ' + stats.fixed + ' 个');
        if (stats.localFilled) parts.push('本地补全 ' + stats.localFilled + ' 个');
        if (stats.filled) parts.push('应用缓存释义 ' + stats.filled + ' 个');
        if (pendingCount) parts.push(pendingCount + ' 个释义待补充（后台自动联网补齐）');
        toast('已创建「' + name + '」' + (words.length ? '，导入 ' + words.length + ' 个单词' + (parts.length ? '：' + parts.join('，') : '') : '，可继续导入单词'));
      } catch (err) {
        t.disabled = false; t.innerHTML = oldLabel;
        toast('创建失败，请重试');
      }
    });
    return;
  }
  if (a === 'submit-import') {
    if (t.disabled) return;
    var words2 = getTypedWords();
    if (!words2.length) { toast('没有识别到单词，请检查格式'); return; }
    var b2 = getBook(state.bookId);
    if (!b2) return;
    var targetGroup = getCurrentGroup(b2.id);
    if (targetGroup === 'all') targetGroup = (b2.groups && b2.groups[0] && b2.groups[0].id) || 'g_default';
    var oldLabel2 = t.innerHTML;
    t.disabled = true;
    t.textContent = '正在核对本地词典…';
    loadWordDict().then(function () {
      try {
        var existing = {};
        b2.words.forEach(function (w) { existing[wordKey(w)] = 1; });
        var stats2 = prepareWordsLocally(words2);
        var ded2 = dedupeWordsByKey(words2, existing);
        var fresh = ded2.list;
        fresh.forEach(function (w) { w.groupId = targetGroup; b2.words.push(w); });
        var pendingCount2 = queueDictForWords(b2.id, fresh);
        lsSet(KEYS.custom, state.customBooks);
        if (fresh.length) scheduleClassify(b2.id, fresh);
        if (pendingCount2) { lsSet(KEYS.custom, state.customBooks); kickDictQueue(); }
        closeModal(); render();
        var parts2 = [];
        if (stats2.fixed) parts2.push('纠正拼写 ' + stats2.fixed + ' 个');
        if (stats2.localFilled) parts2.push('本地补全 ' + stats2.localFilled + ' 个');
        if (stats2.filled) parts2.push('应用缓存释义 ' + stats2.filled + ' 个');
        if (pendingCount2) parts2.push(pendingCount2 + ' 个释义待补充（后台自动联网补齐）');
        var skippedCount = words2.length - fresh.length;
        toast('已导入 ' + fresh.length + ' 个单词' + (skippedCount ? '，跳过 ' + skippedCount + ' 个重复' : '') + (fresh.length && parts2.length ? '：' + parts2.join('，') : ''));
      } catch (err) {
        t.disabled = false; t.innerHTML = oldLabel2;
        toast('导入失败，请重试');
      }
    });
    return;
  }
  if (a === 'submit-edit-book') {
    if (t.disabled) return;
    var ebId = t.getAttribute('data-id') || state.bookId;
    var eb = getBook(ebId);
    if (!eb) return;
    var ebName = ($('#editBookName') || {}).value.trim();
    if (!ebName) { toast('名称不能为空'); return; }
    eb.name = ebName;
    eb.desc = ($('#editBookDesc') || {}).value.trim() || '我的自定义词库';
    var ebColor = ($('#editBookColor') || {}).value; if (ebColor) eb.color = ebColor;
    lsSet(KEYS.custom, state.customBooks);
    closeModal();
    if (state.view === 'detail' && state.bookId === eb.id) render(true); else render();
    toast('单词本已更新');
    return;
  }
  if (a === 'submit-edit-word') {
    if (t.disabled) return;
    var ewBook = getBook(state.bookId);
    if (!ewBook || ewBook.builtin) return;
    var oldKey = t.getAttribute('data-key');
    var ew = ewBook.words.filter(function (x) { return wordKey(x) === oldKey; })[0];
    if (!ew) return;
    var ewWord = ($('#ewWord') || {}).value.trim();
    var ewMean = ($('#ewMeaning') || {}).value.trim();
    if (!ewWord || !ewMean) { toast('单词和释义为必填项'); return; }
    var ewNewKey = ewWord.toLowerCase();
    if (ewNewKey !== oldKey && ewBook.words.some(function (x) { return x !== ew && wordKey(x) === ewNewKey; })) { toast('该单词已存在'); return; }
    ew.word = ewWord;
    ew.phonetic = ($('#ewPhonetic') || {}).value.trim();
    ew.meaning = ewMean;
    ew.example = ($('#ewExample') || {}).value.trim();
    ew.exampleTranslation = ($('#ewTrans') || {}).value.trim();
    var ewg = ($('#ewGroup') || {}).value; if (ewg) ew.groupId = ewg;
    if (ewNewKey !== oldKey && state.progress[ewBook.id] && state.progress[ewBook.id][oldKey]) {
      state.progress[ewBook.id][ewNewKey] = state.progress[ewBook.id][oldKey];
      delete state.progress[ewBook.id][oldKey];
      lsSet(KEYS.progress, state.progress);
    }
    if (ewNewKey !== oldKey) removeDictQueueForWord(ewBook.id, oldKey);
    ew.meaning = ewMean;
    if (!isMeaningPlaceholder(ewMean)) {
      delete ew.dictState; delete ew.onlineCand; delete ew.localCorrection;
    } else {
      delete ew.onlineCand;
    }
    loadWordDict().then(function () {
      enrichWordRecord(ew);
      if (needsOnlineEnrich(ew)) {
        var qn = queueDictForWords(ewBook.id, [ew]);
        if (qn) { lsSet(KEYS.custom, state.customBooks); kickDictQueue(); }
      }
      lsSet(KEYS.custom, state.customBooks);
      closeModal(); render(true); toast('已保存修改');
    });
    return;
  }
  if (a === 'submit-rename') {
    var b3 = getBook(state.bookId);
    var newName = ($('#renameInput') || {}).value.trim();
    if (!newName) { toast('名称不能为空'); return; }
    if (b3) { b3.name = newName; lsSet(KEYS.custom, state.customBooks); }
    closeModal(); render(); toast('已重命名');
    return;
  }
  if (a === 'submit-add') {
    if (t.disabled) return;
    var w = ($('#awWord') || {}).value.trim();
    var mean = ($('#awMeaning') || {}).value.trim();
    if (!w || !mean) { toast('单词和释义为必填项'); return; }
    var b4 = getBook(state.bookId);
    if (!b4) return;
    if (b4.words.some(function (x) { return wordKey(x) === w.toLowerCase(); })) { toast('该单词已存在'); return; }
    var ag = getCurrentGroup(b4.id);
    if (ag === 'all') ag = (b4.groups && b4.groups[0] && b4.groups[0].id) || 'g_default';
    t.disabled = true;
    loadWordDict().then(function () {
      var rec = { word: w, phonetic: ($('#awPhonetic') || {}).value.trim(), meaning: mean, example: ($('#awExample') || {}).value.trim(), exampleTranslation: ($('#awTrans') || {}).value.trim(), groupId: ag };
      enrichWordRecord(rec);
      b4.words.push(rec);
      lsSet(KEYS.custom, state.customBooks);
      scheduleClassify(b4.id, [rec]);
      closeModal(); render(); toast('已添加 ' + w);
    });
    return;
  }
  if (a === 'remove-word') {
    deleteWordModal(t.getAttribute('data-key'));
    return;
  }
  if (a === 'confirm-delete-word') {
    var b5 = getBook(state.bookId);
    var key = pendingDeleteWordKey;
    if (!b5 || !key) { closeModal(); return; }
    b5.words = b5.words.filter(function (x) { return wordKey(x) !== key; });
    removeDictQueueForWord(b5.id, key);
    if (state.progress[b5.id] && state.progress[b5.id][key]) {
      delete state.progress[b5.id][key];
      lsSet(KEYS.progress, state.progress);
    }
    pendingDeleteWordKey = null;
    lsSet(KEYS.custom, state.customBooks);
    closeModal();
    refreshDetailKeepListScroll();
    haptic([12, 30, 18]);
    toast('已删除单词');
    return;
  }
  if (a === 'delete-selected-words') {
    deleteSelectedModal();
    return;
  }
  if (a === 'confirm-delete-selected') {
    var bs = getBook(state.bookId);
    var keysToDel = pendingDeleteKeys || [];
    if (!bs || !keysToDel.length) { closeModal(); return; }
    var delMap = {};
    keysToDel.forEach(function (k) { delMap[k] = 1; });
    var before = bs.words.length;
    bs.words = bs.words.filter(function (x) { return !delMap[wordKey(x)]; });
    keysToDel.forEach(function (k) { removeDictQueueForWord(bs.id, k); });
    var removed = before - bs.words.length;
    if (state.progress[bs.id]) {
      keysToDel.forEach(function (k) { if (state.progress[bs.id][k]) delete state.progress[bs.id][k]; });
      lsSet(KEYS.progress, state.progress);
    }
    lsSet(KEYS.custom, state.customBooks);
    pendingDeleteKeys = null;
    state.selectMode = false;
    state.selectedKeys = {};
    closeModal();
    render(true);
    haptic([15, 40, 18]);
    toast('已删除 ' + removed + ' 个单词');
    return;
  }
  if (a === 'delete-book') {
    deleteBookModal(t.getAttribute('data-id') || state.bookId);
    return;
  }
  if (a === 'confirm-delete') {
    var delId = pendingDeleteBookId || state.bookId;
    state.customBooks = state.customBooks.filter(function (b) { return b.id !== delId; });
    removeDictQueueForBook(delId);
    delete state.progress[delId];
    lsSet(KEYS.custom, state.customBooks); lsSet(KEYS.progress, state.progress);
    if (state.selLib === delId) state.selLib = BUILTIN_BOOKS[0].id;
    pendingDeleteBookId = null;
    closeModal();
    if (state.bookId === delId) { state.bookId = null; state.view = 'home'; render(); }
    else render(true);
    toast('单词本已删除');
    return;
  }
});

/* 长按单词行进入多选模式（仅自建单词本） */
var lpTimer = 0, lpStart = null, suppressRowClick = false;
function cancelLongPress() { if (lpTimer) { clearTimeout(lpTimer); lpTimer = 0; } lpStart = null; }
document.addEventListener('pointerdown', function (e) {
  if (state.view !== 'detail' || state.selectMode) return;
  if (e.button != null && e.button !== 0) return;
  var row = e.target.closest ? e.target.closest('.word-row') : null;
  if (!row) return;
  var b = getBook(state.bookId);
  if (!b || b.builtin) return;
  if (e.target.closest('button, select, input, a, textarea')) return;
  var key = row.getAttribute('data-key');
  if (!key) return;
  cancelLongPress();
  lpStart = { x: e.clientX, y: e.clientY };
  lpTimer = setTimeout(function () {
    lpTimer = 0; lpStart = null;
    suppressRowClick = true;
    setTimeout(function () { suppressRowClick = false; }, 700);
    enterSelectMode(key);
    try { if (navigator.vibrate) navigator.vibrate(14); } catch (e2) {}
    toast('已进入多选模式 · 点击单词继续选择');
  }, 480);
}, { passive: true });
document.addEventListener('pointermove', function (e) {
  if (!lpTimer || !lpStart) return;
  if (Math.abs(e.clientX - lpStart.x) > 8 || Math.abs(e.clientY - lpStart.y) > 8) cancelLongPress();
}, { passive: true });
['pointerup', 'pointercancel'].forEach(function (ev) {
  document.addEventListener(ev, cancelLongPress, { passive: true });
});
window.addEventListener('scroll', function () { cancelLongPress(); closeGroupPick(); }, { passive: true, capture: true });
window.addEventListener('resize', function () { closeGroupPick(); });
document.addEventListener('contextmenu', function (e) {
  if (e.target.closest && e.target.closest('.word-row')) e.preventDefault();
});

var searchTimer = 0, searchComposing = false;
function scheduleSearchRender() {
  if (searchComposing) return;
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(function () {
    searchTimer = 0;
    if (state.view === 'detail') renderWordList();
  }, 170);
}
document.addEventListener('input', function (e) {
  if (e.target.id === 'searchInput') {
    state.search = e.target.value;
    state.listLimit = 100;
    scheduleSearchRender();
  }
});
document.addEventListener('compositionstart', function (e) {
  if (e.target && e.target.id === 'searchInput') searchComposing = true;
});
document.addEventListener('compositionend', function (e) {
  if (e.target && e.target.id === 'searchInput') {
    searchComposing = false;
    state.search = e.target.value;
    scheduleSearchRender();
  }
});
document.addEventListener('change', function (e) {
  if (e.target.id === 'selectAllChk') { toggleSelectAll(e.target.checked); return; }
  if (e.target.id === 'ocrFilterStop') { applyOcrFilter(); return; }
  if (e.target.id === 'wallpaperInput') {
    handleWallpaperFile(e.target.files && e.target.files[0]);
    return;
  }
  if (e.target.id === 'userImportInput') {
    var uf = e.target.files && e.target.files[0];
    if (!uf) return;
    var ur = new FileReader();
    ur.onload = function () {
      try {
        var obj = JSON.parse(String(ur.result || '').replace(/^\ufeff/, ''));
        var d = obj && obj.data ? obj.data : obj;
        if (!d || typeof d !== 'object') throw new Error('bad');
        if (Array.isArray(d.customBooks)) lsSet(KEYS.custom, d.customBooks);
        if (d.progress && typeof d.progress === 'object') lsSet(KEYS.progress, d.progress);
        if (d.daily && typeof d.daily === 'object') lsSet(KEYS.daily, d.daily);
        if (d.appliedPacks && typeof d.appliedPacks === 'object') lsSet(KEYS.fullPacks, d.appliedPacks);
        if (typeof d.selLib === 'string') lsSet(KEYS.selLib, d.selLib);
        if (typeof d.voiceMode === 'string') lsSet(KEYS.voice, d.voiceMode);
        if (typeof d.theme === 'string') lsSet(KEYS.theme, d.theme);
        lsSet(KEYS.dictBackfill, 0);
        try { sessionStorage.setItem('spell_flash', '数据已恢复'); } catch (e2) {}
        location.reload();
      } catch (err) { toast('备份文件格式不正确'); }
    };
    ur.readAsText(uf, 'UTF-8');
    return;
  }
  if (e.target.classList && e.target.classList.contains('group-select')) {
    var gb = getBook(state.bookId);
    var wk = e.target.getAttribute('data-group-for');
    if (gb && wk) {
      gb.words.forEach(function (w) { if (wordKey(w) === wk) w.groupId = e.target.value; });
      lsSet(KEYS.custom, state.customBooks);
      haptic(10);
      refreshDetailKeepListScroll();
      var gname = groupOf(gb, e.target.value);
      toast('已移入「' + (gname ? gname.name : '分组') + '」');
    }
    return;
  }
  if (e.target.id === 'fileInput') {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      var ta = $('#wordsText');
      if (ta) ta.value = String(reader.result || '').replace(/^\ufeff/, '');
      switchTab('paste');
      var hint = $('#fileHint');
      if (hint) hint.textContent = '已读取 ' + f.name;
      toast('文件已载入，可检查后导入');
    };
    reader.readAsText(f, 'UTF-8');
  }
  if (e.target.id === 'imageInput') {
    var img = e.target.files && e.target.files[0];
    if (!img) return;
    // 上传即按 EXIF 方向转正预览，并提示已自动校正
    readExifOrientation(img).then(function (orientation) {
      return prepareImage(img, orientation, 0, { maxEdge: 1400, enhance: false }).then(function (prepared) {
        var prev = $('#imgPreview');
        var src = prepared.canvas && prepared.canvas.toDataURL ? prepared.canvas.toDataURL() : '';
        if (prev && src) prev.innerHTML = '<img src="' + src + '" alt="单词图片" />';
        else if (prev) {
          var imgReader2 = new FileReader();
          imgReader2.onload = function () { prev.innerHTML = '<img src="' + String(imgReader2.result) + '" alt="单词图片" />'; };
          imgReader2.readAsDataURL(img);
        }
        var rotated = [5, 6, 7, 8].indexOf(orientation) >= 0;
        var ih = $('#imgHint');
        if (ih) ih.textContent = img.name + (rotated ? ' · 已按拍摄方向自动转正' : '') + ' · 点击识别';
      });
    }).catch(function () {
      var prev2 = $('#imgPreview'), r2 = new FileReader();
      r2.onload = function () { if (prev2) prev2.innerHTML = '<img src="' + String(r2.result) + '" alt="单词图片" />'; };
      r2.readAsDataURL(img);
    });
    var wrap = $('#ocrResultWrap');
    if (wrap) wrap.classList.add('collapsed');
    var ta = $('#ocrText');
    if (ta) ta.value = '';
    var status = $('#ocrStatus');
    if (status) { status.textContent = ''; status.removeAttribute('data-done'); status.removeAttribute('data-rotate'); }
    lastOcrAllWords = null;
  }
});
document.addEventListener('keydown', function (e) {
  if ($('#modalRoot').innerHTML) return;
  if (state.view !== 'study' || !state.studySession || state.studySession.done) return;
  var s = state.studySession;
  var item = s.queue[s.index];
  if (!item) return;
  if ((item.mode === 'spell' || item.mode === 'context' || item.mode === 'meaning') && s.phase === 'question') {
    if (e.target && e.target.id === 'spellInput' && e.key === 'Enter') { e.preventDefault(); submitSpell(false); }
    return; // 默写输入时不拦截空格等按键
  }
  if (s.phase === 'feedback') {
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); nextStudyItem(); }
    else if (e.code === 'ArrowRight') { e.preventDefault(); nextStudyItem(); }
    return;
  }
  if (item.mode === 'card') {
    if (s.phase === 'reveal') {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowRight') { e.preventDefault(); nextStudyItem(); }
      return;
    }
    if (s.phase === 'question') {
      if (e.code === 'ArrowLeft' || e.key === '1') { e.preventDefault(); answer(false); }
      else if (e.code === 'ArrowRight' || e.key === '2') { e.preventDefault(); answer(true); }
    }
    return;
  }
  if (item.mode === 'choice') {
    if (e.code === 'Space') { e.preventDefault(); speak(item.w.word); return; }
    if (/^[1-4]$/.test(e.key)) {
      var opts = item.options || [];
      var idx = parseInt(e.key, 10) - 1;
      if (opts[idx]) { e.preventDefault(); answerChoice(opts[idx]); }
    }
  }
});

/* ==================== 统一按压反馈 ====================
   pointerdown 同步触发：立即添加 pressed（press-fx）状态 + 触点径向高光（opacity 直接到 1，无过渡）+ 10ms 轻震动。
   高光绘制在独立的 fixed 合成层 #pressFxLayer，只改 opacity / transform，不触发目标元素 backdrop-filter、阴影或布局重绘。
   震动放到下一帧绘制之后执行，避免原生桥接/震动调用阻塞主线程导致高光延迟到下一帧甚至更久。
   pointerup / pointercancel / 滑动超过阈值 / 移出卡片 / 真实滚动时才取消；滚动事件只在滚动位置实际变化时取消，避免触摸开始时的零位移 scroll 事件误取消。
   所有按钮、卡片、分组、页签等可点击元素统一走这一套。 ==================== */
function ensurePressFxLayer() {
  if (pressFxLayer && pressFxLayer.parentNode) return;
  pressFxLayer = document.createElement('div');
  pressFxLayer.id = 'pressFxLayer';
  pressFxLayer.setAttribute('aria-hidden', 'true');
  pressFxGlow = document.createElement('div');
  pressFxGlow.className = 'press-glow';
  pressFxLayer.appendChild(pressFxGlow);
  document.body.appendChild(pressFxLayer);
}
function pressFxCancel() {
  var st = pressFxState;
  if (st.el) {
    var el = st.el;
    el.classList.remove('press-fx', 'pressed');
    // 立即恢复：短暂用 reset 类强制 scale 回到 1（覆盖元素自身的过渡，避免松手后慢慢回弹）
    el.classList.add('press-fx-reset');
    if (st.resetTimer) clearTimeout(st.resetTimer);
    st.resetTimer = setTimeout(function () {
      el.classList.remove('press-fx-reset');
      st.resetTimer = 0;
    }, 140);
    st.el = null;
  }
  st.pointerId = null;
  st.rect = null;
  if (pressFxGlow) {
    pressFxGlow.style.transition = 'none';
    pressFxGlow.style.opacity = '0';
    pressFxGlow.style.transform = 'translate3d(-9999px,-9999px,0)';
  }
}
function pressFxStart(e) {
  if (!e) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  // 每次 pointerdown 都重新开始：若上一次状态异常未清（pointerup 丢失等），先强制复位，避免后续点击全部失效
  if (pressFxState.el) pressFxCancel();
  var raw = e.target;
  if (!raw || !raw.closest) return;
  if (raw.closest(PRESS_CANCEL_SELECTOR)) return;
  var t = raw.closest(PRESS_SELECTOR);
  if (!t) return;
  if (t.disabled || t.getAttribute('aria-disabled') === 'true') return;
  if (t.closest('.page-layer:not(.is-active)')) return;
  t.classList.remove('press-fx-reset');
  var r = t.getBoundingClientRect();
  if (!r.width || !r.height) return;
  pressFxState.el = t;
  pressFxState.pointerId = e.pointerId;
  pressFxState.x = e.clientX;
  pressFxState.y = e.clientY;
  pressFxState.rect = r;
  pressFxState.scrollY = window.scrollY || window.pageYOffset || 0;
  var scroller = pageScrollEl();
  pressFxState.scrollTop = scroller ? scroller.scrollTop : 0;
  // 同步添加 pressed 状态：同一帧生效，不等 click / :active
  t.classList.add('press-fx', 'pressed');
  // 径向高光：尺寸/位置直接匹配目标元素，位置用 transform（不动布局）
  ensurePressFxLayer();
  var radius = '';
  if (pressFxRadiusCache) radius = pressFxRadiusCache.get(t) || '';
  pressFxGlow.style.transition = 'none';
  pressFxGlow.style.width = r.width + 'px';
  pressFxGlow.style.height = r.height + 'px';
  pressFxGlow.style.borderRadius = radius || '22px';
  pressFxGlow.style.transform = 'translate3d(' + r.left.toFixed(2) + 'px,' + r.top.toFixed(2) + 'px,0)';
  pressFxGlow.style.setProperty('--gx', (e.clientX - r.left).toFixed(1) + 'px');
  pressFxGlow.style.setProperty('--gy', (e.clientY - r.top).toFixed(1) + 'px');
  pressFxGlow.style.opacity = '1';
  // 圆角首帧先用默认值，下一帧再读取计算样式补精确值，避免 pointerdown 同步 getComputedStyle 阻塞首帧绘制
  if (!radius) {
    requestAnimationFrame(function () {
      if (pressFxState.el !== t || !pressFxGlow) return;
      var rad = '';
      try { rad = getComputedStyle(t).borderRadius || ''; } catch (err) { rad = ''; }
      if (rad) {
        if (pressFxRadiusCache) pressFxRadiusCache.set(t, rad);
        pressFxGlow.style.borderRadius = rad;
      }
    });
  }
  // 轻震动放到下一帧绘制之后：原生桥接调用可能较慢，不能阻塞高光首帧
  if (e.pointerType !== 'mouse') {
    requestAnimationFrame(function () {
      setTimeout(function () { hapticOnce(10); }, 0);
    });
  }
}
function pressFxMove(e) {
  var st = pressFxState;
  if (!st.el || !e) return;
  if (st.pointerId !== null && e.pointerId !== st.pointerId) return;
  var dx = e.clientX - st.x, dy = e.clientY - st.y;
  if (Math.abs(dx) > PRESS_MOVE_LIMIT || Math.abs(dy) > PRESS_MOVE_LIMIT) { pressFxCancel(); return; }
  var r = st.rect;
  if (r && (e.clientX < r.left - 4 || e.clientX > r.right + 4 || e.clientY < r.top - 4 || e.clientY > r.bottom + 4)) {
    pressFxCancel();
  }
}
function pressFxEnd(e) {
  if (!pressFxState.el) return;
  // 抬起/取消一律复位（不依赖 pointerId 一致：部分 WebView 兼容事件 pointerId 会变化，曾导致状态卡住、后续高光时有时无）
  pressFxCancel();
}
/* 长按不弹系统选择菜单 / 不选文字（输入框除外） */
function isEditableTarget(t) {
  if (!t || !t.closest) return false;
  return !!t.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"]');
}
document.addEventListener('contextmenu', function (e) {
  if (!isEditableTarget(e.target)) e.preventDefault();
}, { capture: true, passive: false });
document.addEventListener('selectstart', function (e) {
  if (!isEditableTarget(e.target)) e.preventDefault();
}, { capture: true, passive: false });
document.addEventListener('pointerdown', pressFxStart, { capture: true, passive: true });
document.addEventListener('pointermove', pressFxMove, { capture: true, passive: true });
document.addEventListener('pointerup', pressFxEnd, { capture: true, passive: true });
document.addEventListener('pointercancel', pressFxEnd, { capture: true, passive: true });
// 触摸事件兜底：即使 pointerup 丢失，touchend / touchcancel 也立即熄灭高光
document.addEventListener('touchend', function () { if (pressFxState.el) pressFxCancel(); }, { capture: true, passive: true });
document.addEventListener('touchcancel', function () { if (pressFxState.el) pressFxCancel(); }, { capture: true, passive: true });
document.addEventListener('pointerleave', function (e) {
  if (!pressFxState.el) return;
  if (e.pointerType === 'mouse') pressFxCancel();
}, { capture: true, passive: true });
// 只有滚动位置真的变化才取消高光：触摸开始时部分滚动容器会派发零位移 scroll 事件，不能误杀按压反馈
window.addEventListener('scroll', function (e) {
  if (!pressFxState.el) return;
  var st = pressFxState;
  var y = window.scrollY || window.pageYOffset || 0;
  var scroller = pageScrollEl();
  var top = scroller ? scroller.scrollTop : 0;
  if (Math.abs(y - (st.scrollY || 0)) > 6 || Math.abs(top - (st.scrollTop || 0)) > 6) pressFxCancel();
}, { capture: true, passive: true });
window.addEventListener('blur', function () { if (pressFxState.el) pressFxCancel(); });
document.addEventListener('visibilitychange', function () { if (document.hidden) pressFxCancel(); });
if (document.body) { try { ensurePressFxLayer(); } catch (e) {} }

/* ==================== 手机端视口同步（软键盘弹出时避免弹窗撕裂/跳动） ==================== */
var lastVvh = -1, lastVvt = -1, vvTimer = 0;
var kbOverlaySupported = false, kbInset = 0;
/* 学习页与键盘同步：键盘弹出/收回后平滑调整到键盘上方的可视高度，不逐帧重排 */
var lastStudyH = 0, studySyncTimer = 0;
var studyRaf = 0;
function syncStudyHeight() {
  if (!document.body || !document.body.classList.contains('on-study')) return;
  if (window.innerWidth > 720) return;
  var inner = window.innerHeight;
  var h = inner;
  var vv = window.visualViewport;
  // 直接跟随当前可视高度，键盘每一帧尺寸变化都同步，不再叠加二次动画
  if (vv) h = Math.min(h, Math.round(vv.height + vv.offsetTop));
  if (kbOverlaySupported) h = Math.min(h, inner - kbInset);
  h = Math.max(280, h);
  if (h === lastStudyH) return;
  lastStudyH = h;
  document.documentElement.style.setProperty('--study-h', h + 'px');
}
function scheduleStudySync() {
  if (studyRaf) return;
  studyRaf = requestAnimationFrame(function () { studyRaf = 0; syncStudyHeight(); });
}
/* VirtualKeyboard API（Chromium 94+）：让键盘以浮层方式覆盖内容，页面布局完全不缩放，弹出/收回更顺滑 */
function setupVirtualKeyboard() {
  var vk = navigator.virtualKeyboard;
  if (!vk) return;
  try {
    vk.overlaysContent = true;
    kbOverlaySupported = true;
    document.documentElement.classList.add('vk-overlay');
    if (vk.addEventListener) {
      vk.addEventListener('geometrychange', function () {
        var h = (vk.boundingRect && vk.boundingRect.height) || 0;
        kbInset = Math.max(0, Math.round(h));
        document.documentElement.style.setProperty('--kb-inset', kbInset + 'px');
        document.body.classList.toggle('kb-up', kbInset > 0);
        if (document.body.classList.contains('modal-open')) {
          lastVvh = -1; lastVvt = -1;
          updateViewportVars();
        }
        scheduleStudySync();
        requestAnimationFrame(ensureFocusedVisible);
      });
    }
  } catch (e) {}
}
function isTextControl(el) {
  return !!(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') &&
    !/^(checkbox|radio|file|color|range|hidden|submit|button)$/i.test(el.type || ''));
}
/* 聚焦后确保输入框不会被键盘遮住：只做必要的最小滚动，不引起页面跳动 */
function ensureFocusedVisible() {
  var el = document.activeElement;
  if (!isTextControl(el)) return;
  var modal = el.closest ? el.closest('.modal') : null;
  if (modal) {
    var mr = modal.getBoundingClientRect(), pr = el.getBoundingClientRect();
    var limit = mr.bottom - 80;
    if (pr.bottom > limit) modal.scrollTop += (pr.bottom - limit + 8);
    return;
  }
  var inner = window.innerHeight;
  var h = inner;
  if (window.visualViewport) h = Math.min(h, Math.round(window.visualViewport.height + window.visualViewport.offsetTop));
  if (kbOverlaySupported) h = Math.min(h, inner - kbInset);
  var r = el.getBoundingClientRect();
  var bottomLimit = h - 14;
  if (r.bottom > bottomLimit) {
    var delta = r.bottom - bottomLimit;
    var sc = pageScrollEl();
    if (sc) sc.scrollTop += delta; else window.scrollBy(0, delta);
  }
}
function updateViewportVars() {
  var body = document.body;
  // 只有弹窗打开时才需要跟随可视视口高度；普通页面搜索框聚焦时不写任何样式，避免输入法弹出重排
  if (!body || !body.classList.contains('modal-open')) return;
  var root = document.documentElement;
  var vv = window.visualViewport;
  var inner = window.innerHeight;
  var vh = vv ? Math.round(vv.height) : inner;
  if (kbOverlaySupported) vh = Math.min(vh, inner - kbInset);
  var vt = vv ? Math.round(vv.offsetTop) : 0;
  if (vh !== lastVvh) { root.style.setProperty('--vvh', vh + 'px'); lastVvh = vh; }
  if (vt !== lastVvt) { root.style.setProperty('--vvt', vt + 'px'); lastVvt = vt; }
}
/* 触摸即提前聚焦并禁止浏览器自动滚动（仅 iOS；Android WebView 交给原生点击聚焦 + 壳层 requestFocusFromTouch，避免输入法弹不出） */
var IS_IOS_TOUCH = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
document.addEventListener('touchstart', function (e) {
  if (!IS_IOS_TOUCH) return;
  var el = e.target;
  if (!isTextControl(el) || el.tagName === 'SELECT') return;
  if (document.activeElement === el) return;
  kbScrollLockY = getPageScrollY();
  try { el.focus({ preventScroll: true }); } catch (err) {}
}, { capture: true, passive: true });
document.addEventListener('focusin', function (e) {
  if (!isTextControl(e.target)) return;
  if (kbScrollLockY == null) kbScrollLockY = getPageScrollY();
  if (!kbOverlaySupported) setTimeout(ensureFocusedVisible, 320);
  else requestAnimationFrame(ensureFocusedVisible);
  scheduleStudySync();
});
document.addEventListener('focusout', function () {
  scheduleStudySync();
  setTimeout(function () {
    if (!isTextControl(document.activeElement)) kbScrollLockY = null;
  }, 450);
});
setupVirtualKeyboard();
/* 页面壳层高度：用像素锁定初始可视高度（忽略键盘导致的视口变化），键盘滑入滑出不引起内容重排 */
var pageH = 0, phRaf = 0;
function updatePageHeight(force) {
  if (!force && kbOverlaySupported && kbInset > 0) return;
  var ae = document.activeElement;
  if (!force && window.innerWidth <= 720 && isTextControl(ae)) return; // 键盘可能正在弹出/展开，保持锁定
  var h = window.innerHeight;
  if (h < 200 || h === pageH) return;
  pageH = h;
  document.documentElement.style.setProperty('--page-h', h + 'px');
}
function schedulePageHeight() {
  if (phRaf) return;
  phRaf = requestAnimationFrame(function () { phRaf = 0; updatePageHeight(); });
}
window.addEventListener('resize', function () { schedulePageHeight(); handleKeyboardResize(); });
window.addEventListener('orientationchange', function () { setTimeout(function () { updatePageHeight(true); }, 260); });
document.addEventListener('focusout', function () { setTimeout(schedulePageHeight, 360); });
updatePageHeight(true);
/* 输入法弹出/收起会连续触发几十次 resize，防抖到键盘动画结束再统一更新一次，避免逐帧重排卡顿 */
function syncViewportVars() {
  // 非弹窗场景完全不处理视口事件，键盘弹出动画期间零 JS 调度，避免卡顿
  if (!document.body || !document.body.classList.contains('modal-open')) return;
  if (vvTimer) clearTimeout(vvTimer);
  vvTimer = setTimeout(function () { vvTimer = 0; updateViewportVars(); }, 90);
}
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', function () { syncViewportVars(); scheduleStudySync(); });
  window.visualViewport.addEventListener('scroll', syncViewportVars);
}
window.addEventListener('resize', syncViewportVars);
window.addEventListener('orientationchange', function () { setTimeout(syncViewportVars, 150); });
syncViewportVars();

/* 已有自建词本后台补全本地释义，并把仍缺释义的词加入待补充队列（升级前导入的单词也能自动补齐） */
function backfillExistingBooks() {
  var changed = false, addedPending = 0;
  (state.customBooks || []).forEach(function (b) {
    if (!b || b.builtin) return;
    (b.words || []).forEach(function (w) {
      if (!w || !w.word) return;
      var beforePh = w.phonetic || '', beforeMe = w.meaning || '', beforeState = w.dictState || '';
      enrichWordRecord(w);
      if (w.phonetic !== beforePh || w.meaning !== beforeMe) changed = true;
      if (needsOnlineEnrich(w)) {
        var key = wordKey(w);
        var cache = getOnlineWordCache();
        var ce = cache[key];
        if (ce) {
          if (ce.candidate) {
            if (!w.onlineCand) {
              w.onlineCand = { word: ce.word || key, phonetic: ce.phonetic || '', meaning: ce.meaning || '', example: ce.example || '', score: ce.score || 0 };
              w.dictState = 'candidate'; w.dictAt = Date.now(); changed = true;
            }
          } else {
            applyOnlineInfoToWord(w, ce);
            w.dictState = 'filled'; w.dictAt = Date.now(); delete w.onlineCand;
            changed = true;
          }
        } else if (isNegCached(key)) {
          if (w.dictState !== 'missing') { w.dictState = 'missing'; w.dictAt = Date.now(); changed = true; }
        } else if (!w.onlineCand && w.dictState !== 'candidate') {
          if (w.dictState !== 'pending') { w.dictState = 'pending'; changed = true; }
          enqueueDictWord(b.id, w.word);
          addedPending++;
        }
      } else if (w.dictState === 'pending') {
        w.dictState = 'filled'; w.dictAt = Date.now(); changed = true;
      }
      if ((w.dictState || '') !== beforeState) changed = true;
    });
  });
  if (changed) {
    lsSet(KEYS.custom, state.customBooks);
    var ae = document.activeElement;
    var typing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName);
    if (!document.querySelector('#overlay') && !typing) render(true);
  }
  if (addedPending) kickDictQueue();
}

/* ==================== App 安装提示（PWA） ==================== */
var deferredInstallPrompt = null;
function detectPlatform() {
  var ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/HarmonyOS|OpenHarmony|ArkWeb|HuaweiBrowser/i.test(ua)) return 'harmony';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}
function isStandaloneMode() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
}
/* App 端（安卓 WebView 壳 / 已安装的桌面应用）不再显示“安装到桌面”“下载 App”等网页安装引导 */
function isAppEnv() {
  return !!window.CiyuApp || isStandaloneMode();
}
function isWeChatBrowser() { return /MicroMessenger/i.test(navigator.userAgent || ''); }
function copyTextSafe(txt) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { toast('链接已复制'); }, function () { fallbackCopy(txt); });
      return;
    }
  } catch (e) {}
  fallbackCopy(txt);
}
function fallbackCopy(txt) {
  try {
    var ta = document.createElement('textarea');
    ta.value = txt; ta.style.cssText = 'position:fixed;left:-9999px;top:0;';
    document.body.appendChild(ta); ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    toast('链接已复制');
  } catch (e) { toast('复制失败，请手动复制链接'); }
}
function installGuideSteps(platform) {
  if (platform === 'ios') return [
    '用 iPhone 的 <b>Safari</b> 打开本页面（在微信里请点右上角「…」→「在浏览器打开」）',
    '点击底部中间的 <b>分享</b> 按钮（方框带向上箭头）',
    '向下滑动，点击 <b>添加到主屏幕</b>',
    '点右上角 <b>添加</b>，桌面出现「词宇」水墨图标，点击即可全屏使用'
  ];
  if (platform === 'harmony') return [
    '用鸿蒙系统浏览器 / 华为浏览器打开本页面',
    '点击底部菜单按钮 <b>≡</b>',
    '选择 <b>添加到桌面</b>（或「添加到主屏幕」）并确认',
    '桌面出现「词宇」图标；HarmonyOS 4 及以下也可以下载安卓版 APK 安装'
  ];
  if (platform === 'android') return [
    '用 Chrome / 系统浏览器打开本页面',
    '若底部弹出 <b>安装应用</b>，直接点安装；或点右上角 <b>⋮</b> → <b>安装应用 / 添加到主屏幕</b>',
    '桌面出现「词宇」图标，打开后支持离线使用',
    '也可以到「下载 App」页面下载 APK 安装包'
  ];
  return [
    '在电脑浏览器地址栏右侧点击安装图标，或菜单里选择「安装词宇」',
    '手机端请用系统浏览器打开本页，按对应系统提示添加到桌面'
  ];
}
var guidePlatform = null;
function installGuideModal(platform) {
  guidePlatform = platform || detectPlatform();
  var tabs = [['ios', 'iPhone'], ['harmony', '鸿蒙'], ['android', '安卓']].map(function (t) {
    return '<button type="button" class="guide-tab' + (guidePlatform === t[0] ? ' active' : '') + '" data-action="guide-tab" data-p="' + t[0] + '">' + t[1] + '</button>';
  }).join('');
  var steps = installGuideSteps(guidePlatform).map(function (t, i) {
    return '<li><span class="gs-num">' + (i + 1) + '</span><span class="gs-text">' + t + '</span></li>';
  }).join('');
  var wxTip = isWeChatBrowser() ? '<div class="guide-warn">你正在微信内打开：请先点右上角「…」→ 选择「在浏览器打开」，再按下面步骤添加。</div>' : '';
  openModal(modalHead('安装到桌面', '无需应用商店，几步把词宇放到手机桌面，像 App 一样打开。') +
    wxTip +
    '<div class="guide-tabs">' + tabs + '</div>' +
    '<ol class="guide-steps">' + steps + '</ol>' +
    (deferredInstallPrompt ? '<button class="btn primary guide-one" data-action="install-app">一键安装到桌面</button>' : '') +
    '<div class="guide-actions">' +
      '<button class="btn sm" data-action="copy-app-link">复制网页链接</button>' +
      '<a class="btn sm" href="app.html' + esc(location.search || '') + '" style="text-decoration:none">下载安装包 / 更多方式</a>' +
    '</div>' +
    '<div class="modal-actions"><button class="btn primary" data-action="close-modal">知道了</button></div>');
}
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  deferredInstallPrompt = e;
});
window.addEventListener('appinstalled', function () {
  deferredInstallPrompt = null;
  toast('已安装到桌面，可像 App 一样打开');
});

/* ==================== 版本检查与更新提示 ==================== */
var APP_VERSION_CODE = 53, APP_VERSION_NAME = '1.47';
var UPDATE_MANIFEST_BASE = 'https://a332809cbef0151c7.app.workbuddy.host/';
var UPDATE_SHARE_CODE = 'C4YAKUYK7I';
function showUpdateModal(info) {
  var notes = String(info.notes || '').split('\n').filter(Boolean).map(function (line) {
    return '<p>' + esc(line) + '</p>';
  }).join('');
  openSheet(
    '<div class="sheet-title">发现新版本 v' + esc(info.versionName || '') + '</div>' +
    '<div class="sheet-sub">当前版本 v' + APP_VERSION_NAME + '，是否前往更新？</div>' +
    '<div class="update-notes">' + notes + '</div>' +
    '<div class="sheet-actions">' +
      '<button class="sheet-btn primary" data-action="do-update" data-url="' + esc(info.url || 'app.html?sharecode=C4YAKUYK7I') + '">立即更新</button>' +
    '</div>' +
    '<button class="sheet-btn cancel" data-action="dismiss-update" data-ver="' + esc(info.versionCode) + '">稍后提醒</button>');
}
function checkForUpdate(force) {
  if (!window.fetch || /^file:/.test(location.protocol)) return;
  function handle(info) {
    if (!info || !info.versionCode) { if (force) toast('检查更新失败，请稍后重试'); return; }
    if (info.versionCode <= APP_VERSION_CODE) { if (force) toast('当前已是最新版本 v' + APP_VERSION_NAME); return; }
    if (!force && lsGet('spell_update_dismissed', 0) === info.versionCode) return;
    setTimeout(function () { showUpdateModal(info); }, force ? 0 : 900);
  }
  if (window.CiyuApp) {
    // App 内嵌页面：version.json 是打包在安装包里的旧副本，必须从线上拉取版本清单（script 方式不受跨域限制）。
    try { window.CIYU_LATEST = null; } catch (e) {}
    var oldSc = document.getElementById('ciyuVersionScript');
    if (oldSc && oldSc.parentNode) oldSc.parentNode.removeChild(oldSc);
    var sc = document.createElement('script');
    sc.id = 'ciyuVersionScript';
    sc.src = UPDATE_MANIFEST_BASE + 'version.js?sharecode=' + UPDATE_SHARE_CODE + '&t=' + Date.now();
    var updateFinished = false;
    var updateTimer = setTimeout(function () {
      if (updateFinished) return;
      updateFinished = true;
      if (force) toast('检查更新超时，请检查网络后重试');
    }, 10000);
    sc.onload = function () {
      if (updateFinished) return;
      updateFinished = true;
      clearTimeout(updateTimer);
      handle(window.CIYU_LATEST);
    };
    sc.onerror = function () {
      if (updateFinished) return;
      updateFinished = true;
      clearTimeout(updateTimer);
      if (force) toast('检查更新失败，请检查网络');
    };
    document.head.appendChild(sc);
    return;
  }
  try {
    fetch('version.json?sharecode=' + UPDATE_SHARE_CODE + '&t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      return r.ok ? r.json() : null;
    }).then(handle).catch(function () { if (force) toast('检查更新失败，请检查网络'); });
  } catch (e) {}
}

/* ==================== 启动 ==================== */
try { cleanupNumberedWords(); } catch (e) {}
applySavedPacks();
ensureGroups();
// Android WebView 状态栏高度注入（edge-to-edge 下顶部安全区适配）
(function injectStatusBarHeight() {
  if (window.CiyuApp && window.CiyuApp.getStatusBarHeight) {
    try {
      var sbh = window.CiyuApp.getStatusBarHeight();
      if (sbh > 0) document.documentElement.style.setProperty('--statusbar-h', sbh + 'px');
    } catch (e) {}
  }
})();
applyTheme();
applyWallpaper();
render();
updateUserBadge();
prewarmOcr();
checkForUpdate();
setTimeout(function () { try { backfillWordClasses(); } catch (e) {} }, 2600);
try {
  var __flash = sessionStorage.getItem('spell_flash');
  if (__flash) { sessionStorage.removeItem('spell_flash'); setTimeout(function () { toast(__flash); }, 350); }
} catch (e) {}
setTimeout(function () {
  loadWordDict().then(function () {
    if (wordDictMap && wordDictMap['apple']) {
      try { backfillExistingBooks(); } catch (e) {}
      try { lsSet(KEYS.dictBackfill, 1); } catch (e) {}
      try { kickDictQueue(); } catch (e) {}
    }
  });
}, 1500);
setTimeout(function () {
  try { if (getDictQueue().length) kickDictQueue(); } catch (e) {}
}, 600);

/* ==================== 页面左右滑动切换（背诵页 ↔ 词库页） ==================== */
(function initPageSwipe() {
  var tracking = false, sx = 0, sy = 0;
  function ignoreTarget(t) {
    if (!t || !t.closest) return false;
    if (t.closest('input, textarea, select, .lib-tabs, .bottom-nav, .search-sticky, .modal, .overlay')) return true;
    var el = t;
    while (el && el !== document.body && el !== document.documentElement) {
      try {
        var cs = getComputedStyle(el);
        if (/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 4) return true;
      } catch (e) {}
      el = el.parentElement;
    }
    return false;
  }
  document.addEventListener('touchstart', function (e) {
    if (state.view !== 'home' && state.view !== 'library') { tracking = false; return; }
    if (document.body.classList.contains('modal-open')) { tracking = false; return; }
    if (e.touches.length !== 1) { tracking = false; return; }
    if (ignoreTarget(e.target)) { tracking = false; return; }
    tracking = true;
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (!tracking) return;
    tracking = false;
    if (!e.changedTouches || !e.changedTouches.length) return;
    var dx = e.changedTouches[0].clientX - sx;
    var dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) < 62 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    if (dx < 0 && state.view === 'home') switchPage('library');
    else if (dx > 0 && state.view === 'library') switchPage('home');
  }, { passive: true });
  document.addEventListener('touchcancel', function () { tracking = false; }, { passive: true });
})();
