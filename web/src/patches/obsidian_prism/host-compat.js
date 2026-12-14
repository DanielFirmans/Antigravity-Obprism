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
