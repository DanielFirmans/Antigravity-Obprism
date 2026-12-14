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
