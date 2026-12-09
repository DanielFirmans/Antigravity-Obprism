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
