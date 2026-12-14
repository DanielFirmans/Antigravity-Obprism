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
