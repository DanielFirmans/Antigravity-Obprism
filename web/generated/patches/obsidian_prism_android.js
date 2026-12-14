(function(){
/* Storage and config normalization for Obsidian Prism on Android. */
var STORAGE_KEY = 'ag_obsidian_prism_config_v1';
var SNAPSHOT_KEY = 'ag_obsidian_prism_snapshots_v1';
var PRISM_RUNTIME_LS_KEY = 'ag-prism:config';
var PRISM_VERSION = '1.0.9';
var ANDROID_PERF_VERSION = 3;
var DOCK_OPTIONAL_TABS = ['wallpaper', 'mascot', 'ai'];
var MAX_SNAPSHOTS = 16;

var LEGACY_PERF_MIGRATION_PATCH = {
  performanceMode: 'performance',
  targetFps: '60',
  motionLevel: 'subtle',
  homeLayout: 'classic',
  homeMode: 'classic',
  homeGlow: false,
  homeRipple: false,
  ripple: 'off',
  convRipple: 'off',
  smoothCaret: false,
  scrollBottomMotion: 'instant',
  workbenchEnhancer: 'off',
  telemetryModule: 'auto',
  pollIntervalMs: 4000,
  androidPerfVersion: ANDROID_PERF_VERSION,
};

var DEFAULT_CFG = {
  configVersion: 2,
  androidPerfVersion: ANDROID_PERF_VERSION,
  language: 'auto',
  lang: 'auto',
  themeOverride: 'auto',
  palette: 'obsidian',
  lightPreset: 'crystal',
  darkAura: 'subtle',
  darkAuraStyle: 'prism',
  motionLevel: 'subtle',
  targetFps: '60',
  performanceMode: 'performance',
  cornerStyle: 'balanced',
  accentTone: 'follow',
  ambientIntensity: '100',
  logoInk: 'accent',
  homeLayout: 'classic',
  homeMode: 'classic',
  homeRipple: false,
  ripple: 'off',
  homeGlow: false,
  convRipple: 'off',
  composerRestyle: true,
  composer: 'on',
  placeholderStyle: 'studio',
  promptStyle: 'studio',
  sidebarRestyle: true,
  sidebar: 'on',
  sidebarCompact: false,
  sidebarNavFold: 'off',
  smoothCaret: false,
  scrollBottomMotion: 'instant',
  codeLigatures: false,
  ignoreReducedMotion: false,
  uiFont: 'default',
  uiFontSize: 'default',
  uiFontCustom: '',
  chatFont: 'default',
  chatFontCustom: '',
  codeFont: 'default',
  codeFontCustom: '',
  terminalFont: 'default',
  terminalFontCustom: '',
  mascot: 'off',
  periodicModelPicker: 'off',
  effortSliderModule: 'auto',
  effortMemory: 'on',
  telemetryModule: 'auto',
  telemetryQuotaMode: 'compact',
  telemetrySpeedCard: false,
  telemetryMetrics: '',
  telemetryCardOrder: '',
  workbenchEnhancer: 'off',
  prismDock: 'on',
  prismDockPinned: false,
  hostPerf: 'on',
  hostLocalization: 'auto',
  batterySaver: 'off',
  strictInputFocus: 'on',
  customCss: 'off',
  themeId: 'classic',
  userBubbleStyle: 'classic',
  permissionIconTone: 'off',
  omniModule: 'off',
  linkTarget: 'builtin',
  sidebarStudio: 'off',
  thoughtTranslate: 'off',
  thoughtTrigger: 'preload',
  thoughtView: 'immersive',
  inlineDiff: 'off',
  projectPartitions: 'off',
  sidePanelVerticalTabs: 'off',
  promptEnhancer: 'off',
  contextGuard: 'off',
  compactThreshold: '80',
  composerDrafts: 'off',
  contextMenu: false,
  autoUpdate: 'off',
  updateChannel: 'stable',
  autoArchiveOnExit: false,
  storageGuard: 'off',
  showDownloadableContent: false,
  pollIntervalMs: 4000,
  hiddenDockTabs: 'wallpaper,ai',
  features: {
    wallpaper: false,
    mascot: true,
    ai: false,
  },
};

var _memStore = {};

function lsRead(key) {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      return localStorage.getItem(key);
    }
  } catch (e) {}
  return Object.prototype.hasOwnProperty.call(_memStore, key) ? _memStore[key] : null;
}

function lsWrite(key, value) {
  _memStore[key] = String(value);
  try {
    if (typeof localStorage !== 'undefined' && localStorage) {
      localStorage.setItem(key, String(value));
    }
  } catch (e) {}
}

function isPlainObj(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function cloneObj(obj) {
  var out = {};
  if (!isPlainObj(obj)) return out;
  var keys = Object.keys(obj);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    var v = obj[k];
    out[k] = isPlainObj(v) ? cloneObj(v) : (Array.isArray(v) ? v.slice() : v);
  }
  return out;
}

function normalizeHiddenTabs(raw) {
  var parts = Array.isArray(raw) ? raw : String(raw || '').split(',');
  var seen = {};
  for (var i = 0; i < parts.length; i++) {
    var tok = String(parts[i] || '').trim();
    if (DOCK_OPTIONAL_TABS.indexOf(tok) >= 0) seen[tok] = true;
  }
  var ordered = [];
  for (var j = 0; j < DOCK_OPTIONAL_TABS.length; j++) {
    if (seen[DOCK_OPTIONAL_TABS[j]]) ordered.push(DOCK_OPTIONAL_TABS[j]);
  }
  return ordered.join(',');
}

function stripMetaKeys(obj) {
  var out = cloneObj(obj);
  delete out.binding;
  delete out.codeHash;
  delete out.__fromFile;
  delete out.__ackEpoch;
  delete out.__uiSlice;
  return out;
}

function reconcileConfig(rawCfg, prevCfg) {
  var base = cloneObj(DEFAULT_CFG);
  var src = stripMetaKeys(rawCfg || {});
  var keys = Object.keys(src);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (k === 'features' && isPlainObj(src.features)) {
      base.features = Object.assign({}, base.features, cloneObj(src.features));
    } else if (src[k] !== undefined) {
      base[k] = src[k];
    }
  }

  if (base.palette === 'claude') base.palette = 'warm';
  if (base.mascot === 'dual') base.mascot = 'crab';
  if (base.performanceMode === 'eco') base.performanceMode = 'performance';
  if (base.performanceMode === 'auto') base.performanceMode = 'balanced';

  var aliasSrc = isPlainObj(prevCfg) ? prevCfg : src;

  if (aliasSrc.language !== undefined && aliasSrc.lang === undefined) base.lang = base.language;
  else if (aliasSrc.lang !== undefined && aliasSrc.language === undefined) base.language = base.lang;

  if (aliasSrc.homeLayout !== undefined && aliasSrc.homeMode === undefined) base.homeMode = base.homeLayout;
  else if (aliasSrc.homeMode !== undefined && aliasSrc.homeLayout === undefined) base.homeLayout = base.homeMode;

  if (aliasSrc.placeholderStyle !== undefined && aliasSrc.promptStyle === undefined) base.promptStyle = base.placeholderStyle;
  else if (aliasSrc.promptStyle !== undefined && aliasSrc.placeholderStyle === undefined) base.placeholderStyle = base.promptStyle;

  var boolPairs = [
    ['homeRipple', 'ripple'],
    ['composerRestyle', 'composer'],
    ['sidebarRestyle', 'sidebar'],
  ];
  for (var b = 0; b < boolPairs.length; b++) {
    var bKey = boolPairs[b][0];
    var sKey = boolPairs[b][1];
    if (aliasSrc[bKey] !== undefined && aliasSrc[sKey] === undefined) {
      var onB = aliasSrc[bKey] !== false && aliasSrc[bKey] !== 'off' && aliasSrc[bKey] !== 'false';
      base[bKey] = onB;
      base[sKey] = onB ? 'on' : 'off';
    } else if (aliasSrc[sKey] !== undefined && aliasSrc[bKey] === undefined) {
      var onS = aliasSrc[sKey] !== false && aliasSrc[sKey] !== 'off' && aliasSrc[sKey] !== 'false';
      base[bKey] = onS;
      base[sKey] = onS ? 'on' : 'off';
    }
  }

  base.hiddenDockTabs = normalizeHiddenTabs(base.hiddenDockTabs);
  if (!isPlainObj(base.features)) base.features = cloneObj(DEFAULT_CFG.features);
  base.features.wallpaper = Boolean(base.features.wallpaper);
  base.features.mascot = base.features.mascot !== false;
  base.features.ai = Boolean(base.features.ai);

  if (base.features.dockWidthPx !== undefined) {
    var w = Math.round(Number(base.features.dockWidthPx));
    if (Number.isFinite(w)) base.features.dockWidthPx = Math.max(380, Math.min(560, w));
    else delete base.features.dockWidthPx;
  }

  // Turning on a mascot preset automatically activates the mascot module & tab.
  if (prevCfg && src.mascot !== undefined && typeof base.mascot === 'string' && base.mascot !== 'off') {
    if (!(isPlainObj(src.features) && src.features.mascot === false)) {
      base.features.mascot = true;
      var curHidden = base.hiddenDockTabs ? base.hiddenDockTabs.split(',') : [];
      var filtered = [];
      for (var h = 0; h < curHidden.length; h++) {
        if (curHidden[h] && curHidden[h] !== 'mascot') filtered.push(curHidden[h]);
      }
      base.hiddenDockTabs = normalizeHiddenTabs(filtered);
    }
  }

  base.androidPerfVersion = Number(base.androidPerfVersion) >= ANDROID_PERF_VERSION
    ? Number(base.androidPerfVersion)
    : ANDROID_PERF_VERSION;

  return base;
}

function readConfig() {
  var raw = lsRead(STORAGE_KEY);
  if (!raw) return reconcileConfig(DEFAULT_CFG, null);
  try {
    var parsed = JSON.parse(raw);
    if (isPlainObj(parsed)) {
      if (!(Number(parsed.androidPerfVersion) >= ANDROID_PERF_VERSION)) {
        var migKeys = Object.keys(LEGACY_PERF_MIGRATION_PATCH);
        for (var i = 0; i < migKeys.length; i++) {
          parsed[migKeys[i]] = LEGACY_PERF_MIGRATION_PATCH[migKeys[i]];
        }
        var migrated = reconcileConfig(parsed, LEGACY_PERF_MIGRATION_PATCH);
        lsWrite(STORAGE_KEY, JSON.stringify(migrated));
        syncAgPrismStorage(migrated);
        return migrated;
      }
      return reconcileConfig(parsed, null);
    }
  } catch (e) {}
  return reconcileConfig(DEFAULT_CFG, null);
}

function syncAgPrismStorage(cfg) {
  lsWrite(PRISM_RUNTIME_LS_KEY, JSON.stringify(cfg));
}

function writeConfig(next) {
  var normalized = reconcileConfig(next, null);
  lsWrite(STORAGE_KEY, JSON.stringify(normalized));
  syncAgPrismStorage(normalized);
  return normalized;
}

function patchConfig(patch) {
  var current = readConfig();
  if (!isPlainObj(patch)) return current;
  var cleanPatch = stripMetaKeys(patch);
  var merged = cloneObj(current);
  var pKeys = Object.keys(cleanPatch);
  for (var i = 0; i < pKeys.length; i++) {
    var k = pKeys[i];
    if (k === 'features' && isPlainObj(cleanPatch.features)) {
      merged.features = Object.assign({}, merged.features, cloneObj(cleanPatch.features));
    } else if (cleanPatch[k] !== undefined) {
      merged[k] = cleanPatch[k];
    }
  }
  var next = reconcileConfig(merged, cleanPatch);
  lsWrite(STORAGE_KEY, JSON.stringify(next));
  syncAgPrismStorage(next);
  return next;
}

function resetConfig(resetWidth) {
  var current = readConfig();
  var next = cloneObj(DEFAULT_CFG);
  if (!resetWidth && isPlainObj(current.features) && current.features.dockWidthPx) {
    next.features.dockWidthPx = current.features.dockWidthPx;
  }
  return writeConfig(next);
}

function readSnapshotsRaw() {
  var raw = lsRead(SNAPSHOT_KEY);
  if (!raw) return [];
  try {
    var arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function writeSnapshotsRaw(list) {
  var trimmed = Array.isArray(list) ? list.slice(0, MAX_SNAPSHOTS) : [];
  lsWrite(SNAPSHOT_KEY, JSON.stringify(trimmed));
}

function listSnapshots() {
  return readSnapshotsRaw();
}

function createSnapshot(reason) {
  var list = readSnapshotsRaw();
  var ts = Date.now();
  var id = 'snap-' + ts + '-' + Math.floor(Math.random() * 10000);
  var snap = {
    id: id,
    reason: typeof reason === 'string' && reason.trim() ? reason.trim() : 'manual',
    timestampMs: ts,
    createdAt: new Date(ts).toISOString(),
    config: readConfig(),
  };
  list.unshift(snap);
  writeSnapshotsRaw(list);
  return snap;
}

function findSnapshot(id) {
  var list = readSnapshotsRaw();
  for (var i = 0; i < list.length; i++) {
    if (list[i] && list[i].id === id) return list[i];
  }
  return null;
}

function diffSnapshot(id) {
  var snap = findSnapshot(id);
  if (!snap || !isPlainObj(snap.config)) return null;
  var cur = readConfig();
  var before = snap.config;
  var changed = [];
  var added = [];
  var removed = [];
  var allKeys = Object.keys(Object.assign({}, cur, before));
  for (var i = 0; i < allKeys.length; i++) {
    var k = allKeys[i];
    var inB = Object.prototype.hasOwnProperty.call(before, k);
    var inC = Object.prototype.hasOwnProperty.call(cur, k);
    if (!inB && inC) {
      added.push({ key: k, value: cur[k] });
    } else if (inB && !inC) {
      removed.push({ key: k, value: before[k] });
    } else if (JSON.stringify(before[k]) !== JSON.stringify(cur[k])) {
      changed.push({ key: k, before: before[k], after: cur[k] });
    }
  }
  return { changed: changed, added: added, removed: removed };
}

function restoreSnapshot(id) {
  var snap = findSnapshot(id);
  if (!snap || !isPlainObj(snap.config)) return null;
  return writeConfig(snap.config);
}

function deleteSnapshot(id) {
  var list = readSnapshotsRaw();
  var next = [];
  for (var i = 0; i < list.length; i++) {
    if (list[i] && list[i].id !== id) next.push(list[i]);
  }
  writeSnapshotsRaw(next);
  return next.length !== list.length;
}

/* Host compatibility markers and Android native theme synchronization. */
var _themeSyncHooked = false;
var _savedHostBodyTheme = null;

function ensureHostTitle() {
  if (typeof document === 'undefined') return;
  try {
    var title = String(document.title || '');
    if (!/\bantigravity\b/i.test(title)) {
      document.title = title ? 'Antigravity \u2014 ' + title : 'Antigravity';
    }
  } catch (e) {}
}

function ensureBodyStandaloneMarker() {
  if (typeof document === 'undefined' || !document.body || !document.body.classList) return;
  try {
    if (!document.body.classList.contains('theme-standalone')) {
      document.body.classList.add('theme-standalone');
    }
  } catch (e) {}
}

function ensureHostMarkers() {
  if (typeof window !== 'undefined') {
    window.__agPrismAgyDockManaged = true;
  }
  if (typeof globalThis !== 'undefined') {
    globalThis.__agPrismAgyDockManaged = true;
  }
  ensureHostTitle();
  ensureBodyStandaloneMarker();
  if (typeof document !== 'undefined' && !document.body && typeof document.addEventListener === 'function') {
    document.addEventListener('DOMContentLoaded', ensureBodyStandaloneMarker, { once: true });
  }
}

function resolveHostBaseTheme() {
  if (typeof document !== 'undefined') {
    var body = document.body;
    if (body && body.classList) {
      if (body.classList.contains('theme-light') || body.classList.contains('light-theme') || body.classList.contains('vscode-light')) return 'light';
      if (body.classList.contains('theme-dark') || body.classList.contains('dark-theme') || body.classList.contains('vscode-dark')) return 'dark';
    }
  }
  if (typeof window !== 'undefined') {
    try {
      if (window.Android && typeof window.Android.getTheme === 'function') {
        var nativeTheme = window.Android.getTheme();
        if (nativeTheme === 'light' || nativeTheme === 'dark') return nativeTheme;
      }
    } catch (e) {}
    if (window.__AG_RESOLVED_THEME__ === 'light' || window.__AG_RESOLVED_THEME__ === 'dark') {
      return window.__AG_RESOLVED_THEME__;
    }
    try {
      if (typeof window.matchMedia === 'function') {
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
    } catch (e) {}
  }
  return 'dark';
}

function resolveEffectiveTheme(cfg) {
  var override = cfg && cfg.themeOverride;
  if (override === 'dark' || override === 'light') return override;
  return resolveHostBaseTheme();
}

function syncAndroidTheme(cfg, explicitUserChange) {
  var override = cfg && cfg.themeOverride;
  var hasExplicitOverride = override === 'dark' || override === 'light';

  if (typeof document !== 'undefined' && document.body && document.body.classList) {
    if (hasExplicitOverride) {
      if (_savedHostBodyTheme === null) {
        if (document.body.classList.contains('theme-light')) _savedHostBodyTheme = 'light';
        else if (document.body.classList.contains('theme-dark')) _savedHostBodyTheme = 'dark';
        else _savedHostBodyTheme = 'none';
      }
    } else if (_savedHostBodyTheme !== null) {
      if (_savedHostBodyTheme === 'light') {
        document.body.classList.add('theme-light');
        document.body.classList.remove('theme-dark');
      } else if (_savedHostBodyTheme === 'dark') {
        document.body.classList.add('theme-dark');
        document.body.classList.remove('theme-light');
      } else {
        document.body.classList.remove('theme-dark');
        document.body.classList.remove('theme-light');
      }
      _savedHostBodyTheme = null;
    }
  }

  var effective = resolveEffectiveTheme(cfg);
  var isDark = effective === 'dark';
  if (typeof document !== 'undefined') {
    var html = document.documentElement;
    if (html && html.classList) {
      if (isDark) {
        html.classList.add('dark');
        html.classList.remove('light');
      } else {
        html.classList.add('light');
        html.classList.remove('dark');
      }
    }
    if (html && html.style) {
      html.style.colorScheme = effective;
    }
    if (hasExplicitOverride && document.body && document.body.classList) {
      if (isDark) {
        document.body.classList.add('theme-dark');
        document.body.classList.remove('theme-light');
      } else {
        document.body.classList.add('theme-light');
        document.body.classList.remove('theme-dark');
      }
    }
  }
  if (typeof window !== 'undefined' && window.Android) {
    try {
      if (explicitUserChange && typeof window.Android.setThemeByUser === 'function') {
        window.Android.setThemeByUser(effective);
      }
      if (typeof window.Android.onVisualThemeChanged === 'function') {
        window.Android.onVisualThemeChanged(effective);
      }
    } catch (e) {}
  }
  return effective;
}

function installThemeToggleShim() {
  if (typeof window === 'undefined') return;
  if (typeof window.__agPrismToggleTheme !== 'function') {
    window.__agPrismToggleTheme = function (targetMode) {
      var cur = readConfig();
      var nextOv = (targetMode === 'dark' || targetMode === 'light' || targetMode === 'auto')
        ? targetMode
        : (resolveEffectiveTheme(cur) === 'dark' ? 'light' : 'dark');
      var nextCfg = patchConfig({ themeOverride: nextOv });
      var effective = syncAndroidTheme(nextCfg, nextOv !== 'auto');
      if (typeof applyConfigLive === 'function') {
        applyConfigLive(nextCfg, { explicitTheme: nextOv !== 'auto', skipThemeSync: true });
      }
      return { ok: true, themeOverride: nextOv, effectiveTheme: effective };
    };
  }
  if (!_themeSyncHooked && typeof window.addEventListener === 'function') {
    _themeSyncHooked = true;
    window.addEventListener('ag-prism-theme-switch', function (ev) {
      var detail = ev && ev.detail ? ev.detail : null;
      var ov = detail && (detail.themeOverride || detail.mode);
      if (ov === 'dark' || ov === 'light' || ov === 'auto') {
        var nextCfg = patchConfig({ themeOverride: ov });
        syncAndroidTheme(nextCfg, ov !== 'auto');
        if (typeof window.__agPrism !== 'undefined' && window.__agPrism && typeof window.__agPrism.refreshConfig === 'function') {
          var effectiveCfg = typeof buildEffectivePrismConfig === 'function' ? buildEffectivePrismConfig(nextCfg) : nextCfg;
          window.__agPrism.refreshConfig(effectiveCfg);
          if (typeof syncAgPrismStorage === 'function') {
            syncAgPrismStorage(nextCfg);
          }
        }
      } else {
        syncAndroidTheme(readConfig(), false);
      }
    });
  }
}

/* Dynamic Obsidian Prism channel loader and live config broadcaster. */
var CHANNEL_URLS = {
  core: './generated/obsidian-prism/ch1-core.js',
  prismDock: './generated/obsidian-prism/ch20-prism-dock.js',
  workbenchEnhancer: './generated/obsidian-prism/ch15-workbench-enhancer.js',
  effortSlider: './generated/obsidian-prism/ch14-effort-slider.js',
  telemetry: './generated/obsidian-prism/ch13-telemetry.js',
  mascot: './generated/obsidian-prism/ch10-mascot.js',
  periodicPicker: './generated/obsidian-prism/ch8-periodic-2d.js',
  visualAccents: './generated/obsidian-prism/ch21-visual-accents.js',
  hostPerf: './generated/obsidian-prism/ch26-host-perf.js',
};

var _channelPromises = {};
var _channelLoaded = {};

function loadScriptOnce(channelId) {
  if (_channelLoaded[channelId]) return Promise.resolve({ ok: true, cached: true });
  if (_channelPromises[channelId]) return _channelPromises[channelId];

  var url = CHANNEL_URLS[channelId];
  if (!url) return Promise.resolve({ ok: false, error: 'unknown_channel' });

  if (typeof window !== 'undefined' && typeof window.__agPrismLoadChannelOverride === 'function') {
    _channelPromises[channelId] = Promise.resolve(window.__agPrismLoadChannelOverride(channelId, url))
      .then(function (res) {
        _channelLoaded[channelId] = true;
        return res || { ok: true };
      })
      .catch(function (err) {
        delete _channelPromises[channelId];
        return { ok: false, error: String(err && err.message ? err.message : err) };
      });
    return _channelPromises[channelId];
  }

  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return Promise.resolve({ ok: false, error: 'no_document' });
  }
  var parent = document.head || document.documentElement || document.body;
  if (!parent || typeof parent.appendChild !== 'function') {
    return Promise.resolve({ ok: false, error: 'no_parent' });
  }

  _channelPromises[channelId] = new Promise(function (resolve) {
    var script = document.createElement('script');
    script.src = url;
    script.async = false;
    script.setAttribute('data-ag-prism-channel', channelId);
    script.onload = function () {
      _channelLoaded[channelId] = true;
      resolve({ ok: true });
    };
    script.onerror = function () {
      delete _channelPromises[channelId];
      resolve({ ok: false, error: 'script_load_failed', url: url });
    };
    parent.appendChild(script);
  });
  return _channelPromises[channelId];
}

function getHiddenSet(cfg) {
  var out = {};
  var parts = String((cfg && cfg.hiddenDockTabs) || '').split(',');
  for (var i = 0; i < parts.length; i++) {
    var tok = parts[i].trim();
    if (tok) out[tok] = true;
  }
  return out;
}

function isMascotEnabled(cfg) {
  var hidden = getHiddenSet(cfg);
  return Boolean(
    cfg &&
    (!cfg.features || cfg.features.mascot !== false) &&
    !hidden.mascot &&
    cfg.mascot !== 'off' &&
    cfg.mascot !== false
  );
}

function isPeriodicPickerEnabled(cfg) {
  return Boolean(cfg && (cfg.periodicModelPicker === 'standard' || cfg.periodicModelPicker === 'keyboard3d'));
}

function isEffortSliderEnabled(cfg) {
  if (!cfg) return true;
  var v = cfg.effortSliderModule !== undefined ? cfg.effortSliderModule : cfg.effortSlider;
  return v !== 'off' && v !== false;
}

function isTelemetryEnabled(cfg) {
  return Boolean(!cfg || (cfg.telemetryModule !== 'off' && cfg.telemetryModule !== false));
}

function isWorkbenchEnhancerEnabled(cfg) {
  if (!cfg) return true;
  if (cfg.workbenchEnhancer === 'off' || cfg.workbenchEnhancer === false) return false;
  return !(
    cfg.sidebarRestyle === false &&
    (cfg.sidebarNavFold === 'off' || cfg.sidebarNavFold === false) &&
    (cfg.scrollBottomMotion === 'instant' || cfg.scrollBottomMotion === 'off') &&
    (cfg.motionLevel === 'off' || cfg.motionLevel === 'subtle' || cfg.motionLevel === 'minimal')
  );
}

function isVisualAccentsEnabled(cfg) {
  if (!cfg) return false;
  return (
    cfg.userBubbleStyle === 'prism' ||
    cfg.userBubbleStyle === 'aura' ||
    cfg.permissionIconTone === 'duotone'
  );
}

function isHostPerfEnabled(cfg) {
  return Boolean(!cfg || (cfg.hostPerf !== 'off' && cfg.hostPerf !== false));
}

function destroyGlobalInstance(names) {
  if (typeof window === 'undefined') return;
  for (var i = 0; i < names.length; i++) {
    var key = names[i];
    try {
      if (window[key] && typeof window[key].destroy === 'function') {
        window[key].destroy();
      }
      if (typeof globalThis !== 'undefined' && globalThis[key] && globalThis[key] !== window[key]) {
        if (typeof globalThis[key].destroy === 'function') globalThis[key].destroy();
      }
    } catch (e) {}
    try {
      delete window[key];
    } catch (e) {
      window[key] = undefined;
    }
    if (typeof globalThis !== 'undefined' && globalThis !== window) {
      try {
        delete globalThis[key];
      } catch (e) {
        globalThis[key] = undefined;
      }
    }
  }
}

function unloadChannelState(channelId) {
  delete _channelLoaded[channelId];
  delete _channelPromises[channelId];
  if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
    try {
      var el = document.querySelector('script[data-ag-prism-channel="' + channelId + '"]');
      if (el && el.parentNode) el.parentNode.removeChild(el);
    } catch (e) {}
  }
}

var DYNAMIC_CHANNELS = [
  {
    id: 'workbenchEnhancer',
    enabled: isWorkbenchEnhancerEnabled,
    globals: ['__agPrismHostEnhancer'],
    onReady: function () {
      try { if (window.__agPrism && typeof window.__agPrism.syncHostEnhancer === 'function') window.__agPrism.syncHostEnhancer(); } catch (e) {}
    },
  },
  {
    id: 'effortSlider',
    enabled: isEffortSliderEnabled,
    globals: ['__agPrismEffortSlider'],
    onReady: function (cfg) {
      try { if (window.__agPrismEffortSlider && typeof window.__agPrismEffortSlider.sync === 'function') window.__agPrismEffortSlider.sync(cfg); } catch (e) {}
    },
  },
  {
    id: 'telemetry',
    enabled: isTelemetryEnabled,
    globals: ['__agPrismTelemetry', '__agCsPulseBridgeInst'],
    onReady: function (cfg) {
      try { if (window.__agPrismTelemetry && typeof window.__agPrismTelemetry.sync === 'function') window.__agPrismTelemetry.sync(cfg); } catch (e) {}
    },
  },
  {
    id: 'visualAccents',
    enabled: isVisualAccentsEnabled,
    globals: ['__agPrismVisualAccents'],
    onReady: function (cfg) {
      try { if (window.__agPrismVisualAccents && typeof window.__agPrismVisualAccents.sync === 'function') window.__agPrismVisualAccents.sync(cfg); } catch (e) {}
    },
  },
  {
    id: 'hostPerf',
    enabled: isHostPerfEnabled,
    globals: ['__agPrismHostPerf', '__agPrismHostMediaReclaim'],
    onReady: function (cfg) {
      try { if (window.__agPrismHostPerf && typeof window.__agPrismHostPerf.sync === 'function') window.__agPrismHostPerf.sync(cfg); } catch (e) {}
    },
  },
  {
    id: 'mascot',
    enabled: isMascotEnabled,
    globals: ['__agDualMascotRig', '__agPrismMascotHop'],
    onReady: function () {
      try { if (window.__agPrism && typeof window.__agPrism.sync === 'function') window.__agPrism.sync(); } catch (e) {}
    },
  },
  {
    id: 'periodicPicker',
    enabled: isPeriodicPickerEnabled,
    globals: ['__agPrismPeriodicPicker', '__agPrismPeriodicStub'],
    onReady: function () {
      try { if (window.__agPrism && typeof window.__agPrism.sync === 'function') window.__agPrism.sync(); } catch (e) {}
    },
  },
];

function syncSingleDynamicChannel(entry, cfg) {
  if (entry.enabled(cfg)) {
    if (window[entry.globals[0]]) {
      entry.onReady(cfg);
    } else {
      loadScriptOnce(entry.id).then(function (res) {
        if (res && res.ok) entry.onReady(readConfig());
      });
    }
  } else {
    destroyGlobalInstance(entry.globals);
    unloadChannelState(entry.id);
  }
}

function syncDynamicChannels(cfg) {
  for (var i = 0; i < DYNAMIC_CHANNELS.length; i++) {
    syncSingleDynamicChannel(DYNAMIC_CHANNELS[i], cfg);
  }
}

function isCustomThemeActive() {
  try {
    return typeof document !== 'undefined' &&
      document.documentElement &&
      document.documentElement.getAttribute('data-agy-custom-theme') === '1';
  } catch (e) {
    return false;
  }
}

function buildEffectivePrismConfig(cfg) {
  if (!cfg || typeof cfg !== 'object' || !isCustomThemeActive()) return cfg;
  // Let Custom Theme Mod own shell, home, sidebar, composer, and bubble styling
  // without mutating persisted Obsidian Prism preferences or disabling telemetry/effort.
  var effective = Object.assign({}, cfg, {
    palette: 'host',
    homeLayout: 'off',
    homeGlow: false,
    homeRipple: false,
    convRipple: 'off',
    composerRestyle: false,
    sidebarRestyle: false,
    userBubbleStyle: 'classic'
  });
  return effective;
}

var _applyingConfigLive = false;

function applyConfigLive(nextCfg, opts) {
  if (typeof window === 'undefined' || _applyingConfigLive) return;
  _applyingConfigLive = true;
  try {
    var cfg = nextCfg || readConfig();
    var effectiveCfg = buildEffectivePrismConfig(cfg);
    try {
      if (window.__agPrism && typeof window.__agPrism.refreshConfig === 'function') {
        window.__agPrism.refreshConfig(effectiveCfg);
      }
      if (window.__agClaudeStyle && window.__agClaudeStyle !== window.__agPrism && typeof window.__agClaudeStyle.refreshConfig === 'function') {
        window.__agClaudeStyle.refreshConfig(effectiveCfg);
      }
    } catch (e) {}
    syncAgPrismStorage(cfg);
    try {
      if (window.__agPrismDock && typeof window.__agPrismDock.sync === 'function') {
        window.__agPrismDock.sync(cfg);
      }
    } catch (e) {}
    if (!(opts && opts.skipThemeSync)) {
      syncAndroidTheme(cfg, Boolean(opts && opts.explicitTheme));
    }
    if (!(opts && opts.skipDynamic)) {
      syncDynamicChannels(cfg);
    }
  } finally {
    _applyingConfigLive = false;
  }
}

/* Local RPC bridge shims replacing desktop CDP/daemon bindings on Android. */
var UNDO_TOKENS = {};
var UNDO_TTL_MS = 60000;
var CORE_MODULES = ['appearance', 'workspace', 'system'];
var STANDALONE_MODULES = ['wallpaper', 'mascot', 'ai'];

var EMBEDDED_MODULES = {
  periodicModelPicker: { key: 'periodicModelPicker', on: 'standard', off: 'off', impact: 'medium', tags: ['host-dom'] },
  effortSlider: { key: 'effortSliderModule', on: 'on', off: 'off', impact: 'light', tags: ['host-dom'] },
  telemetry: { key: 'telemetryModule', on: 'auto', off: 'off', impact: 'medium', tags: ['canvas-gpu', 'host-dom'] },
  customAssets: { key: 'customCss', on: 'on', off: 'off', extraOff: { uiFont: 'default', terminalFont: 'default' }, impact: 'light', tags: ['pure-css'] },
  visualAccents: { key: 'userBubbleStyle', on: 'prism', off: 'classic', extraOff: { permissionIconTone: 'off' }, impact: 'light', tags: ['pure-css'] },
  hostPerf: { key: 'hostPerf', on: 'on', off: 'off', impact: 'light', tags: ['host-dom'] },
};

function isModuleEnabledInCfg(id, cfg) {
  var emb = EMBEDDED_MODULES[id];
  if (emb) {
    var mode = cfg[emb.key] !== undefined ? cfg[emb.key] : DEFAULT_CFG[emb.key];
    if (mode !== emb.off && mode !== false) return true;
    if (emb.extraOff) {
      var eks = Object.keys(emb.extraOff);
      for (var i = 0; i < eks.length; i++) {
        var k = eks[i];
        var v = cfg[k] !== undefined ? cfg[k] : DEFAULT_CFG[k];
        if (v !== undefined && v !== emb.extraOff[k] && v !== false) return true;
      }
    }
    return false;
  }
  var hidden = normalizeHiddenTabs(cfg.hiddenDockTabs).split(',');
  if (hidden.indexOf(id) >= 0) return false;
  if (id === 'mascot') return !cfg.features || cfg.features.mascot !== false;
  if (id === 'ai') return Boolean(cfg.features && cfg.features.ai !== false);
  if (id === 'wallpaper') return Boolean(cfg.features && cfg.features.wallpaper !== false);
  return true;
}

function buildModulesCatalog(cfg) {
  var list = [];
  var ids = ['wallpaper', 'mascot', 'ai', 'periodicModelPicker', 'effortSlider', 'telemetry', 'customAssets', 'visualAccents', 'hostPerf'];
  for (var i = 0; i < ids.length; i++) {
    var id = ids[i];
    var emb = EMBEDDED_MODULES[id];
    var enabled = isModuleEnabledInCfg(id, cfg);
    list.push({
      id: id,
      group: emb ? 'embedded' : 'standalone',
      category: emb ? 'tools' : 'visual',
      enabled: enabled,
      impactLevel: emb ? emb.impact : (id === 'wallpaper' ? 'high-gpu' : 'medium'),
      tags: emb ? emb.tags.slice() : [id === 'ai' ? 'pure-css' : 'canvas-gpu'],
      suspendedLabelKey: enabled ? '' : 'searchDisabledModule',
      attachedDlcs: [],
      cacheSizeBytes: 0,
      cacheFiles: 0,
      androidSupported: id !== 'wallpaper' && id !== 'ai',
    });
  }
  return list;
}

function buildModuleOverhead(cfg) {
  var catalog = buildModulesCatalog(cfg);
  var mods = [
    { id: 'appearance', tier: 'core', removable: false, enabled: true, channels: [], totalBudgetBytes: 0, hostDependencies: [] },
    { id: 'workspace', tier: 'core', removable: false, enabled: true, channels: [], totalBudgetBytes: 0, hostDependencies: [] },
    { id: 'system', tier: 'core', removable: false, enabled: true, channels: [], totalBudgetBytes: 0, hostDependencies: [] },
  ];
  for (var i = 0; i < catalog.length; i++) {
    var item = catalog[i];
    if (STANDALONE_MODULES.indexOf(item.id) >= 0) {
      mods.push({
        id: item.id,
        tier: 'optional',
        removable: true,
        enabled: item.enabled,
        channels: [],
        totalBudgetBytes: 0,
        hostDependencies: [],
      });
    }
  }
  return {
    ok: true,
    coreModules: CORE_MODULES.slice(),
    optionalModules: STANDALONE_MODULES.slice(),
    modules: mods,
  };
}

function saveUndoRecord(moduleId, prevCfg) {
  var now = Date.now();
  var existingKeys = Object.keys(UNDO_TOKENS);
  for (var i = 0; i < existingKeys.length; i++) {
    if (UNDO_TOKENS[existingKeys[i]].expiresAt <= now) {
      delete UNDO_TOKENS[existingKeys[i]];
    }
  }
  var token = 'undo-' + now + '-' + Math.floor(Math.random() * 10000);
  UNDO_TOKENS[token] = {
    moduleId: moduleId,
    prevCfg: cloneObj(prevCfg),
    expiresAt: now + UNDO_TTL_MS,
  };
  return token;
}

function extractPatchObject(rawObj) {
  if (!isPlainObj(rawObj)) return {};
  if (isPlainObj(rawObj.entries)) return rawObj.entries;
  if (isPlainObj(rawObj.patch)) return rawObj.patch;
  if (isPlainObj(rawObj.config)) return rawObj.config;
  if (typeof rawObj.key === 'string' && rawObj.key) {
    var single = {};
    single[rawObj.key] = rawObj.value;
    return single;
  }
  return {};
}

function findNativeSettingsButton() {
  if (typeof document === 'undefined') return null;
  var ignored = '#ag-cs-settings-sec, [data-ag-prism-ui], [data-testid="ag-prism-dock-host"]';
  var selectors = [
    '[data-testid="settings-button"]',
    '[data-testid="open-settings-button"]',
    '[data-testid="open-settings"]',
    'button[aria-label*="settings" i]',
    '[role="button"][aria-label*="settings" i]',
    'button[title*="settings" i]',
  ];
  for (var i = 0; i < selectors.length; i++) {
    try {
      var list = document.querySelectorAll(selectors[i]);
      for (var j = 0; j < list.length; j++) {
        var el = list[j];
        if (!el || el.disabled || el.hidden) continue;
        if (typeof el.closest === 'function' && el.closest(ignored)) continue;
        if (typeof el.click === 'function') return el;
      }
    } catch (e) {}
  }
  return null;
}

function handleOpenNativeSettings(wantAppearance) {
  var btn = findNativeSettingsButton();
  if (!btn) {
    return { ok: false, fallbackToNative: true, reason: 'trigger_missing' };
  }
  try {
    btn.click();
    if (wantAppearance && typeof setTimeout === 'function') {
      setTimeout(function () {
        try {
          var appTab = document.querySelector(
            '[data-testid="settings-nav-item-Appearance"], [role="dialog"] [data-testid*="appearance" i], [role="dialog"] button[aria-label*="appearance" i]'
          );
          if (appTab && typeof appTab.click === 'function') appTab.click();
        } catch (e) {}
      }, 60);
    }
    return { ok: true, openedSettings: true, navigated: true };
  } catch (e) {
    return { ok: false, fallbackToNative: true, error: String(e && e.message ? e.message : e) };
  }
}

function handleModuleDisable(moduleId) {
  var id = String(moduleId || '').trim();
  if (!id) return { ok: false, code: 'INVALID_MODULE', error: 'Module id required' };
  if (CORE_MODULES.indexOf(id) >= 0) return { ok: false, code: 'PROTECTED_MODULE', error: 'Protected core module' };

  var prevCfg = readConfig();
  var patch = {};
  var emb = EMBEDDED_MODULES[id];
  if (emb) {
    patch[emb.key] = emb.off;
    if (emb.extraOff) {
      var eks = Object.keys(emb.extraOff);
      for (var i = 0; i < eks.length; i++) patch[eks[i]] = emb.extraOff[eks[i]];
    }
  } else if (id === 'mascot') {
    patch.mascot = 'off';
    patch.features = Object.assign({}, prevCfg.features, { mascot: false });
    var hM = normalizeHiddenTabs(prevCfg.hiddenDockTabs);
    patch.hiddenDockTabs = normalizeHiddenTabs(hM ? hM.split(',').concat(['mascot']) : ['mascot']);
  } else if (id === 'wallpaper' || id === 'ai') {
    patch.features = Object.assign({}, prevCfg.features);
    patch.features[id] = false;
    var hO = normalizeHiddenTabs(prevCfg.hiddenDockTabs);
    patch.hiddenDockTabs = normalizeHiddenTabs(hO ? hO.split(',').concat([id]) : [id]);
  } else {
    return { ok: false, code: 'UNKNOWN_MODULE', error: 'Unknown module: ' + id };
  }

  var undoToken = saveUndoRecord(id, prevCfg);
  var nextCfg = patchConfig(patch);
  applyConfigLive(nextCfg, { explicitTheme: false });
  return {
    ok: true,
    moduleId: id,
    config: nextCfg,
    undoToken: undoToken,
    cacheSizeBytes: 0,
    cacheFiles: 0,
  };
}

function handleModuleEnable(moduleId) {
  var id = String(moduleId || '').trim();
  if (!id) return { ok: false, code: 'INVALID_MODULE', error: 'Module id required' };
  if (id === 'wallpaper' || id === 'ai') {
    return {
      ok: false,
      code: 'unsupported_on_android',
      error: 'Desktop sidecar required for ' + id + ' module on Android',
    };
  }
  var prevCfg = readConfig();
  var patch = {};
  var emb = EMBEDDED_MODULES[id];
  if (emb) {
    patch[emb.key] = emb.on;
  } else if (id === 'mascot') {
    patch.mascot = prevCfg.mascot && prevCfg.mascot !== 'off' ? prevCfg.mascot : 'crab';
    patch.features = Object.assign({}, prevCfg.features, { mascot: true });
    var curH = normalizeHiddenTabs(prevCfg.hiddenDockTabs).split(',');
    var kept = [];
    for (var i = 0; i < curH.length; i++) {
      if (curH[i] && curH[i] !== 'mascot') kept.push(curH[i]);
    }
    patch.hiddenDockTabs = normalizeHiddenTabs(kept);
  } else {
    return { ok: false, code: 'UNKNOWN_MODULE', error: 'Unknown module: ' + id };
  }

  var nextCfg = patchConfig(patch);
  applyConfigLive(nextCfg, { explicitTheme: false });
  return { ok: true, moduleId: id, config: nextCfg };
}

function handleModuleUndo(undoToken) {
  var rec = undoToken ? UNDO_TOKENS[undoToken] : null;
  if (!rec || rec.expiresAt <= Date.now()) {
    return { ok: false, code: 'INVALID_UNDO_TOKEN', error: 'Undo token invalid or expired' };
  }
  delete UNDO_TOKENS[undoToken];
  var nextCfg = writeConfig(rec.prevCfg);
  applyConfigLive(nextCfg, { explicitTheme: false });
  return { ok: true, moduleId: rec.moduleId, enabled: true, config: nextCfg };
}

function handleDockAction(action, payload) {
  var act = String(action || '').trim();
  var p = isPlainObj(payload) ? payload : {};
  var cur = readConfig();

  switch (act) {
    case 'get-state':
    case 'config-get':
    case 'get-config':
    case 'dock-init':
      return { ok: true, config: cur, version: PRISM_VERSION };

    case 'config-patch': {
      var patchObj = extractPatchObject(p);
      var appliedKeys = Object.keys(patchObj);
      if (appliedKeys.length === 0) {
        return { ok: false, code: 'empty_config_patch', appliedKeys: [], rejectedKeys: [] };
      }
      var nextCfg = patchConfig(patchObj);
      applyConfigLive(nextCfg, {
        explicitTheme: Object.prototype.hasOwnProperty.call(patchObj, 'themeOverride') && patchObj.themeOverride !== 'auto',
      });
      return { ok: true, config: nextCfg, appliedKeys: appliedKeys, rejectedKeys: [] };
    }

    case 'config-reset':
    case 'config-reset-preferences': {
      createSnapshot('before-reset');
      var resetCfg = resetConfig(act === 'config-reset');
      applyConfigLive(resetCfg, { explicitTheme: false });
      return { ok: true, config: resetCfg };
    }

    case 'config-export': {
      var jsonText = JSON.stringify(cur, null, 2);
      return {
        ok: true,
        version: 1,
        exportedAt: new Date().toISOString(),
        writeFile: false,
        exportedPath: null,
        exportedDir: null,
        fileName: 'obsidian-prism-config.json',
        json: jsonText,
        config: cur,
      };
    }

    case 'config-import': {
      var raw = p.config !== undefined ? p.config : (p.data !== undefined ? p.data : p.entries);
      if (typeof p.json === 'string' || typeof raw === 'string') {
        try {
          raw = JSON.parse(typeof raw === 'string' ? raw : p.json);
        } catch (e) {
          return { ok: false, code: 'invalid_config_json', error: 'Invalid JSON' };
        }
      }
      if (isPlainObj(raw) && isPlainObj(raw.config)) raw = raw.config;
      if (!isPlainObj(raw)) return { ok: false, code: 'invalid_config', error: 'Invalid config object' };
      var impKeys = Object.keys(raw);
      if (impKeys.length === 0) return { ok: false, code: 'empty_config_patch', appliedKeys: [], rejectedKeys: [] };
      var imported = patchConfig(raw);
      applyConfigLive(imported, { explicitTheme: false });
      return { ok: true, config: imported, appliedKeys: impKeys, rejectedKeys: [] };
    }

    case 'dock-set-width': {
      var rawW = Number(p.widthPx !== undefined ? p.widthPx : (p.dockWidthPx !== undefined ? p.dockWidthPx : p.width));
      var widthPx = Number.isFinite(rawW) ? Math.max(380, Math.min(560, Math.round(rawW))) : 400;
      var updated = patchConfig({ features: Object.assign({}, cur.features, { dockWidthPx: widthPx }) });
      applyConfigLive(updated, { skipDynamic: true, skipThemeSync: true });
      return { ok: true, dockWidthPx: widthPx, config: updated };
    }

    case 'module-list':
    case 'modules-catalog':
      return { ok: true, modules: buildModulesCatalog(cur) };

    case 'module-overhead':
      return buildModuleOverhead(cur);

    case 'module-disable':
      return handleModuleDisable(p.moduleId !== undefined ? p.moduleId : p.id);

    case 'module-enable':
      return handleModuleEnable(p.moduleId !== undefined ? p.moduleId : p.id);

    case 'module-undo':
      return handleModuleUndo(p.undoToken);

    case 'snapshot-list':
      return { ok: true, snapshots: listSnapshots() };

    case 'snapshot-create': {
      var snap = createSnapshot(p.reason);
      return { ok: true, id: snap.id, snapshot: snap };
    }

    case 'snapshot-diff':
    case 'snapshot-preview': {
      var diff = diffSnapshot(p.id);
      if (!diff) return { ok: false, code: 'snapshot_not_found' };
      return { ok: true, diff: diff };
    }

    case 'snapshot-restore': {
      var restored = restoreSnapshot(p.id);
      if (!restored) return { ok: false, code: 'snapshot_not_found' };
      applyConfigLive(restored, { explicitTheme: false });
      return { ok: true, id: p.id, config: restored };
    }

    case 'snapshot-delete':
      return { ok: deleteSnapshot(p.id) };

    case 'host-bridge-probe': {
      var settingsBtn = findNativeSettingsButton();
      return {
        ok: true,
        showThinking: { supported: false, reason: 'android_webview' },
        openNativeSettings: { supported: Boolean(settingsBtn) },
        androidHost: true,
      };
    }

    case 'host-bridge-open-settings':
      return handleOpenNativeSettings(false);

    case 'host-bridge-open-appearance':
      return handleOpenNativeSettings(true);

    case 'dlc-state':
    case 'dlc-list':
      return { ok: true, showDownloadableContent: false, packs: [], installed: [] };

    case 'dlc-theme-manifest':
      return {
        ok: true,
        manifest: {
          id: 'classic',
          name: 'Classic Obsidian',
          capabilities: { palette: 1, lightPreset: 1, darkAura: 1, accentTone: 1, cornerStyle: 1, logoInk: 1 },
        },
      };

    case 'llm-list-profiles':
    case 'llm-state':
      return {
        ok: true,
        profiles: [],
        bindings: {
          thought: { mode: 'off', profileId: '', modelOverride: '' },
          suggester: { enabled: false, profileId: '', modelOverride: '' },
          promptEnhancer: { enabled: false, profileId: '', modelOverride: '' },
        },
      };

    case 'proxy-get':
      return { ok: true, proxyMode: 'auto', customProxyUrl: '' };

    case 'thought-prefs-get':
      return { ok: true, mode: 'off', trigger: 'preload', view: 'immersive' };

    case 'thought-cache-stats':
    case 'suggester-prefs-get':
      return { ok: true, cacheCount: 0, ttlMinutes: 60 };

    case 'storage-status':
      return { ok: true, totalMb: 0, mainCount: 0, subagentCount: 0, subagentMb: 0 };

    case 'custom-css-status':
      return { ok: true, hasCustomCss: false, active: false };

    case 'update-status':
      return { ok: true, hasUpdate: false, updateAvailable: false, upToDate: true, managedByAgyDock: true };

    default:
      return { ok: true, unsupportedOnAndroid: true, action: act };
  }
}

function resolveLater(resolveFn, id, payload) {
  if (typeof resolveFn !== 'function' || id === undefined || id === null) return;
  Promise.resolve().then(function () {
    try { resolveFn(id, payload); } catch (e) {}
  });
}

function installBridges() {
  if (typeof window === 'undefined') return;

  var settingHandler = function (rawPayload) {
    var parsed = null;
    try {
      parsed = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
    } catch (e) {
      return Promise.resolve({ ok: false, error: 'invalid_json' });
    }
    if (parsed && typeof parsed.action === 'string' && parsed.action.indexOf('request-') === 0) {
      if (
        parsed.action === 'request-periodic-picker' &&
        typeof isPeriodicPickerEnabled === 'function' &&
        isPeriodicPickerEnabled(readConfig())
      ) {
        Promise.resolve().then(function () {
          loadScriptOnce('periodicPicker');
        });
      }
      var reqRes = { ok: true, ignored: true, action: parsed.action };
      if (parsed.id !== undefined) {
        resolveLater(window.__agPrismSettingResolve, parsed.id, reqRes);
      }
      return Promise.resolve(reqRes);
    }
    var patchObj = extractPatchObject(parsed);
    var patchKeys = Object.keys(patchObj);
    var nextCfg;
    if (patchKeys.length > 0) {
      nextCfg = patchConfig(patchObj);
      var explicitTheme = Object.prototype.hasOwnProperty.call(patchObj, 'themeOverride') && patchObj.themeOverride !== 'auto';
      applyConfigLive(nextCfg, { explicitTheme: explicitTheme });
    } else {
      nextCfg = readConfig();
    }

    var res = {
      ok: true,
      epoch: Number(parsed && parsed.clientEpoch) || 1,
      config: nextCfg,
    };
    if (parsed && parsed.id !== undefined) {
      resolveLater(window.__agPrismSettingResolve, parsed.id, res);
    }
    return Promise.resolve(res);
  };

  window.__agPrismSetting = settingHandler;
  window.__agClaudeStyleSetting = settingHandler;

  window.__agPrismDockCall = function (rawPayload) {
    var parsed = null;
    try {
      parsed = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
    } catch (e) {
      return Promise.resolve({ ok: false, error: 'invalid_json' });
    }
    var action = parsed && typeof parsed.action === 'string' ? parsed.action : '';
    var payload = isPlainObj(parsed && parsed.payload) ? parsed.payload : parsed;
    var res = handleDockAction(action, payload);
    if (parsed && parsed.id !== undefined) {
      var resolveDock = typeof window.__agPrismDockResolve === 'function'
        ? window.__agPrismDockResolve
        : (window.__agPrismDockBridge && typeof window.__agPrismDockBridge.resolve === 'function'
            ? window.__agPrismDockBridge.resolve
            : null);
      resolveLater(resolveDock, parsed.id, res);
    }
    return Promise.resolve(res);
  };

  window.__agPrismWallpaperCall = function (rawPayload) {
    var parsed = null;
    try { parsed = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload; } catch (e) {}
    var res = {
      ok: true,
      enabled: false,
      slots: { dark: {}, light: {} },
      mediaPresets: {},
      config: { enabled: false },
    };
    if (parsed && parsed.id !== undefined) {
      resolveLater(window.__agPrismWallpaperResolve, parsed.id, res);
    }
    return Promise.resolve(res);
  };

  window.__agPrismRepoCall = function (rawPayload) {
    var parsed = null;
    try { parsed = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload; } catch (e) {}
    var res = {
      ok: true,
      managedByAgyDock: true,
      hasUpdate: false,
      updateAvailable: false,
      totalMb: 0,
      mainCount: 0,
      subagentCount: 0,
      subagentMb: 0,
      batches: [],
      detailText: 'Android WebView runtime (storage managed natively by Antigravity for Android)',
    };
    if (parsed && parsed.id !== undefined) {
      resolveLater(window.__agPrismRepoResolve, parsed.id, res);
    }
    return Promise.resolve(res);
  };
}

/* Mobile viewport CSS and Prism Dock / bottom-sheet drawer overrides. */
var MOBILE_STYLE_ID = 'ag-prism-android-mobile-css';
var DOCK_SHADOW_STYLE_ID = 'ag-prism-dock-mobile-override';
var _dockObserver = null;
var _hostAttrObserver = null;

var MOBILE_CSS = [
  '[data-testid="bottom-sheet"].aux-drawer-popup {',
  '  border-bottom-left-radius: 0 !important;',
  '  border-bottom-right-radius: 0 !important;',
  '}',
  '[data-testid="bottom-sheet"] [data-testid="model-selector-panel"],',
  '[data-testid="bottom-sheet"] [data-testid="model-selector-panel"].ces-ag-panel-enhanced {',
  '  width: 100% !important;',
  '  min-width: 0 !important;',
  '  max-width: 100% !important;',
  '  max-height: 76dvh !important;',
  '}',
  '[data-testid="bottom-sheet"] [data-testid="model-selector-panel"] > div:last-child {',
  '  flex-shrink: 0 !important;',
  '}',
  'html[data-ag-cs-style][data-ag-cs-perf-mode="performance"] .ag-cs-prism-rim-cv,',
  'html[data-ag-cs-style][data-ag-cs-perf-mode="performance"] .ag-cs-conv-aura-host,',
  'html[data-ag-cs-style][data-ag-cs-perf-mode="performance"] .ag-cs-ripple-host {',
  '  display: none !important;',
  '}',
  'html[data-ag-cs-style][data-ag-cs-perf-mode="performance"] :is(.surface-composer-card, [data-testid="agent-input-box"], [data-testid="model-selector-panel"], .ces-ag-panel-enhanced, [data-testid="side-question-panel"], .ag-cs-ctx-menu) {',
  '  backdrop-filter: none !important;',
  '  -webkit-backdrop-filter: none !important;',
  '}',
  'html[data-ag-cs-style][data-ag-cs-perf-mode="performance"]:not([data-ag-cs-home="off"]):not([data-ag-cs-palette="host"]):not([data-agy-custom-theme="1"]) .agy-home {',
  '  background-image: radial-gradient(88% 42% at 50% 96%, rgba(56, 189, 248, 0.13) 0%, rgba(129, 140, 248, 0.07) 46%, transparent 78%) !important;',
  '}',
  'html[data-ag-cs-style][data-ag-cs-perf-mode="performance"][data-ag-cs-theme="light"]:not([data-ag-cs-home="off"]):not([data-ag-cs-palette="host"]):not([data-agy-custom-theme="1"]) .agy-home {',
  '  background-image: radial-gradient(88% 42% at 50% 96%, rgba(37, 99, 235, 0.08) 0%, rgba(124, 58, 237, 0.04) 46%, transparent 78%) !important;',
  '}',
].join('\n');

var DOCK_MOBILE_SHADOW_CSS = [
  '.prism-dock {',
  '  backdrop-filter: none !important;',
  '  -webkit-backdrop-filter: none !important;',
  '}',
  '@media (max-width: 767px) {',
  '  .prism-dock {',
  '    width: min(100vw, 420px) !important;',
  '    max-width: 100vw !important;',
  '    right: 0 !important;',
  '    top: env(safe-area-inset-top, 0px) !important;',
  '    height: calc(var(--agy-vvh, 100dvh) - env(safe-area-inset-top, 0px)) !important;',
  '    border-top-left-radius: 14px;',
  '    padding-bottom: env(safe-area-inset-bottom, 0px);',
  '  }',
  '  .dock-main {',
  '    -webkit-overflow-scrolling: touch;',
  '    padding-bottom: calc(26px + env(safe-area-inset-bottom, 0px));',
  '  }',
  '  .dock-resize-handle,',
  '  .head-btn[data-dock-action="pin"] {',
  '    display: none !important;',
  '  }',
  '  .dock-btn, .dock-seg-btn, .prism-seg-btn, .rail-btn, .head-btn {',
  '    min-height: 36px;',
  '  }',
  '}',
].join('\n');

function ensureMobileStyle() {
  if (typeof document === 'undefined' || !document.createElement) return;
  if (document.getElementById && document.getElementById(MOBILE_STYLE_ID)) return;
  var parent = document.head || document.documentElement;
  if (!parent || typeof parent.appendChild !== 'function') return;
  var st = document.createElement('style');
  st.id = MOBILE_STYLE_ID;
  st.setAttribute('data-ag-owned', '1');
  st.textContent = MOBILE_CSS;
  parent.appendChild(st);
}

function toggleMobileDock() {
  if (typeof window === 'undefined') return false;
  var dock = window.__agPrismDock;
  if (!dock) {
    loadScriptOnce('prismDock').then(function () {
      patchDockShadowCss();
      if (window.__agPrismDock && typeof window.__agPrismDock.open === 'function') {
        window.__agPrismDock.open();
      }
    });
    return true;
  }
  var isNarrow = Number(window.innerWidth || 0) > 0 && window.innerWidth < 768;
  if (isNarrow && typeof dock.setPinned === 'function') {
    var st = typeof dock.getState === 'function' ? dock.getState() : null;
    if (st && st.pinned) {
      dock.setPinned(false, { persist: false });
    }
  }
  if (typeof dock.toggle === 'function') {
    return dock.toggle();
  }
  return false;
}

function syncDockOpenState(host) {
  if (typeof document === 'undefined' || !document.documentElement || !host) return;
  var isOpen = host.getAttribute && host.getAttribute('data-dock-open') === '1';
  if (isOpen) {
    document.documentElement.setAttribute('data-ag-prism-dock-open', '1');
  } else {
    document.documentElement.removeAttribute('data-ag-prism-dock-open');
  }
}

function patchDockShadowCss() {
  if (typeof document === 'undefined' || !document.querySelector) return false;
  var host = document.querySelector('[data-testid="ag-prism-dock-host"]');
  if (!host) return false;

  syncDockOpenState(host);
  if (!_hostAttrObserver && typeof MutationObserver === 'function') {
    _hostAttrObserver = new MutationObserver(function () {
      syncDockOpenState(host);
    });
    _hostAttrObserver.observe(host, { attributes: true, attributeFilter: ['data-dock-open'] });
  }

  var root = host.shadowRoot || host;
  if (root && typeof root.querySelector === 'function' && !root.querySelector('#' + DOCK_SHADOW_STYLE_ID)) {
    var st = document.createElement('style');
    st.id = DOCK_SHADOW_STYLE_ID;
    st.textContent = DOCK_MOBILE_SHADOW_CSS;
    root.appendChild(st);
  }
  return true;
}

function mountMobileUi() {
  ensureMobileStyle();
  if (typeof document === 'undefined') return;
  if (!patchDockShadowCss() && typeof MutationObserver === 'function' && document.documentElement) {
    if (_dockObserver) _dockObserver.disconnect();
    _dockObserver = new MutationObserver(function () {
      if (patchDockShadowCss() && _dockObserver) {
        _dockObserver.disconnect();
        _dockObserver = null;
      }
    });
    _dockObserver.observe(document.documentElement, { childList: true, subtree: true });
  }
}

/* Entry point for Obsidian Prism UI integration inside Android WebView. */
function scheduleIdleTask(fn) {
  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(fn, { timeout: 1200 });
  } else if (typeof setTimeout === 'function') {
    setTimeout(fn, 200);
  } else {
    fn();
  }
}

var _customThemeYieldHooked = false;
var _lastCustomThemeAttr = null;

function readCustomThemeAttr() {
  try {
    return typeof document !== 'undefined' && document.documentElement
      ? document.documentElement.getAttribute('data-agy-custom-theme')
      : null;
  } catch (e) {
    return null;
  }
}

function handleCustomThemeStateChange() {
  var curAttr = readCustomThemeAttr();
  if (curAttr === _lastCustomThemeAttr) return;
  _lastCustomThemeAttr = curAttr;
  if (typeof applyConfigLive === 'function') {
    applyConfigLive(readConfig(), { explicitTheme: false, skipThemeSync: true, skipDynamic: true });
  }
}

function installCustomThemeYieldHook() {
  if (_customThemeYieldHooked || typeof window === 'undefined') return;
  _customThemeYieldHooked = true;
  _lastCustomThemeAttr = readCustomThemeAttr();

  if (typeof window.addEventListener === 'function') {
    window.addEventListener('agy-custom-theme-toggle', handleCustomThemeStateChange);
  }
  if (typeof MutationObserver === 'function' && typeof document !== 'undefined' && document.documentElement) {
    try {
      var obs = new MutationObserver(handleCustomThemeStateChange);
      obs.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-agy-custom-theme'],
      });
    } catch (e) {}
  }
}

function bootObsidianPrism() {
  if (typeof window === 'undefined') return;
  try {
    if (window.self !== window.top) return;
  } catch (e) {
    return;
  }
  if (window.__agPrismAndroidBooted) return;
  window.__agPrismAndroidBooted = true;

  ensureHostMarkers();
  installThemeToggleShim();
  installBridges();
  mountMobileUi();

  var initialCfg = readConfig();
  syncAgPrismStorage(initialCfg);
  syncAndroidTheme(initialCfg, false);

  window.__agPrismAndroid = {
    version: PRISM_VERSION + '-android',
    getConfig: readConfig,
    patchConfig: function (patch) {
      var next = patchConfig(patch);
      applyConfigLive(next, {
        explicitTheme: Boolean(patch && Object.prototype.hasOwnProperty.call(patch, 'themeOverride') && patch.themeOverride !== 'auto'),
      });
      return next;
    },
    resetConfig: function () {
      var next = resetConfig(true);
      applyConfigLive(next, { explicitTheme: false });
      return next;
    },
    openDock: function (opts) {
      if (window.__agPrismDock && typeof window.__agPrismDock.open === 'function') {
        return window.__agPrismDock.open(opts || {});
      }
      return loadScriptOnce('prismDock').then(function () {
        patchDockShadowCss();
        return window.__agPrismDock && typeof window.__agPrismDock.open === 'function'
          ? window.__agPrismDock.open(opts || {})
          : false;
      });
    },
    toggleDock: toggleMobileDock,
  };

  installCustomThemeYieldHook();

  loadScriptOnce('core').then(function (coreRes) {
    if (!coreRes || !coreRes.ok) return;
    var cfgAfterCore = readConfig();
    applyConfigLive(cfgAfterCore, { skipDynamic: true });

    scheduleIdleTask(function () {
      loadScriptOnce('prismDock').then(function (dockRes) {
        if (dockRes && dockRes.ok) {
          try {
            if (window.__agPrismDock && typeof window.__agPrismDock.sync === 'function') {
              window.__agPrismDock.sync(readConfig());
            }
          } catch (e) {}
          patchDockShadowCss();
        }
        scheduleIdleTask(function () {
          syncDynamicChannels(readConfig());
        });
      });
    });
  });
}

bootObsidianPrism();


})();
