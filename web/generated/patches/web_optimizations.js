(function(){
/**
 * patches/web_optimizations/taps.js - kill the 300ms double-tap delay.
 */
'use strict';

function installTaps(doc) {
  try {
    var style = doc.createElement('style');
    style.setAttribute('data-agy', 'web-optimizations');
    style.textContent =
      'button,a,[role="button"],input,select,textarea{touch-action:manipulation;}';
    (doc.head || doc.documentElement).appendChild(style);
  } catch (e) {}
}

/**
 * patches/web_optimizations/viewport.js - keep --agy-vvh honest while the
 * soft keyboard opens.
 */
function installViewport(global, doc) {
  try {
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', function () {
        var vv = global.visualViewport;
        if (vv && vv.height && doc.documentElement) {
          doc.documentElement.style.setProperty(
            '--agy-vvh', Math.round(vv.height) + 'px');
        }
      }, { passive: true });
    }
  } catch (e) {}
}

/**
 * patches/web_optimizations/gpu.js - GPU-accelerate scroll/animation surfaces
 * and isolate layout for lists.
 */
function installGpu(doc) {
  try {
    if (!doc.querySelector('style[data-agy="gpu-acceleration"]')) {
      var gpu = doc.createElement('style');
      gpu.setAttribute('data-agy', 'gpu-acceleration');
      // Promote ONLY the real scroll containers. Never inline <code>/<pre>:
      // per-element layers explode on Mali and saturate RenderThread.
      gpu.textContent =
        'main, [data-testid="chat-container"], .scrollable {' +
        ' transform: translateZ(0);' +
        ' -webkit-overflow-scrolling: touch; }' +
        '[role="listitem"], .message-row, .artifact-viewer {' +
        ' contain: layout style; }' +
        '*{ -webkit-tap-highlight-color: transparent; }';
      (doc.head || doc.documentElement).appendChild(gpu);
    }
  } catch (e) {}
}

/**
 * patches/web_optimizations/liquid-glass.js - Full-surface Liquid Glass UI
 * overriding body[data-agy-theme] tokens and opaque composer/card rules.
 */
function installLiquidGlass(global, doc) {
  var STORAGE_KEY = 'ag_liquid_glass';
  var CLASS_NAME = 'ag-liquid-glass';

  function isEnabled() {
    try {
      return global.localStorage && global.localStorage.getItem(STORAGE_KEY) === 'true';
    } catch (e) {
      return false;
    }
  }

  function applyClass(enabled) {
    try {
      if (doc.documentElement && doc.documentElement.classList) {
        doc.documentElement.classList.toggle(CLASS_NAME, !!enabled);
      }
    } catch (e) {}
  }

  function setEnabled(enabled) {
    var on = !!enabled;
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, String(on));
      }
    } catch (e) {}
    applyClass(on);
  }

  try {
    if (!doc.querySelector('style[data-agy="liquid-glass"]')) {
      var style = doc.createElement('style');
      style.setAttribute('data-agy', 'liquid-glass');
      style.textContent =
        /* Ambient backdrop (Dark default) */
        'html.ag-liquid-glass,' +
        'html.ag-liquid-glass body,' +
        'html.ag-liquid-glass body[data-agy-theme] {' +
        '  background-color: #060a14 !important;' +
        '  background-image:' +
        '    radial-gradient(115% 78% at 14% 10%, rgba(56, 189, 248, 0.30) 0%, transparent 56%),' +
        '    radial-gradient(95% 75% at 86% 20%, rgba(129, 140, 248, 0.32) 0%, transparent 58%),' +
        '    radial-gradient(105% 85% at 48% 92%, rgba(20, 184, 166, 0.24) 0%, transparent 62%) !important;' +
        '  background-attachment: fixed !important;' +
        '}' +
        /* Ambient backdrop (Light) */
        'html.ag-liquid-glass.light,' +
        'html.ag-liquid-glass body.theme-light,' +
        'html.ag-liquid-glass body[data-agy-theme].vscode-light,' +
        'html.ag-liquid-glass .vscode-light {' +
        '  background-color: #eaf2fc !important;' +
        '  background-image:' +
        '    radial-gradient(115% 78% at 14% 10%, rgba(56, 189, 248, 0.30) 0%, transparent 56%),' +
        '    radial-gradient(95% 75% at 86% 20%, rgba(167, 139, 250, 0.28) 0%, transparent 58%),' +
        '    radial-gradient(105% 85% at 48% 92%, rgba(52, 211, 153, 0.24) 0%, transparent 62%) !important;' +
        '  background-attachment: fixed !important;' +
        '}' +
        /* Translucent Dark theme variables (override body[data-agy-theme]) */
        'html.ag-liquid-glass,' +
        'html.ag-liquid-glass body,' +
        'html.ag-liquid-glass body[data-agy-theme] {' +
        '  --shell: rgba(10, 16, 30, 0.34) !important;' +
        '  --shell-canvas: transparent !important;' +
        '  --background: transparent !important;' +
        '  --color-background: transparent !important;' +
        '  --sidebar: rgba(16, 25, 44, 0.52) !important;' +
        '  --color-sidebar: rgba(16, 25, 44, 0.52) !important;' +
        '  --sidebar-secondary: rgba(24, 36, 62, 0.50) !important;' +
        '  --sidebar-muted: rgba(18, 28, 48, 0.46) !important;' +
        '  --card: rgba(24, 36, 62, 0.44) !important;' +
        '  --color-card: rgba(24, 36, 62, 0.44) !important;' +
        '  --card-border: rgba(255, 255, 255, 0.16) !important;' +
        '  --color-card-border: rgba(255, 255, 255, 0.16) !important;' +
        '  --muted: rgba(22, 33, 56, 0.44) !important;' +
        '  --color-muted: rgba(22, 33, 56, 0.44) !important;' +
        '  --secondary: rgba(38, 54, 88, 0.50) !important;' +
        '  --color-secondary: rgba(38, 54, 88, 0.50) !important;' +
        '  --border: rgba(255, 255, 255, 0.14) !important;' +
        '  --color-border: rgba(255, 255, 255, 0.14) !important;' +
        '  --glass: rgba(22, 34, 58, 0.52) !important;' +
        '  --glass-border: rgba(255, 255, 255, 0.22) !important;' +
        '  --glass-highlight: rgba(255, 255, 255, 0.24) !important;' +
        '  --glass-shadow: 0 18px 44px -12px rgba(0, 0, 0, 0.58), 0 4px 14px -2px rgba(0, 0, 0, 0.36) !important;' +
        '  --onyx-frame: rgba(255, 255, 255, 0.08) !important;' +
        '  --onyx-raised: rgba(24, 36, 62, 0.46) !important;' +
        '  --onyx-well: rgba(255, 255, 255, 0.07) !important;' +
        '  --onyx-key: rgba(255, 255, 255, 0.16) !important;' +
        '  --onyx-selected: rgba(255, 255, 255, 0.14) !important;' +
        '}' +
        /* Translucent Light theme variables */
        'html.ag-liquid-glass.light,' +
        'html.ag-liquid-glass body.theme-light,' +
        'html.ag-liquid-glass body[data-agy-theme].vscode-light,' +
        'html.ag-liquid-glass .vscode-light {' +
        '  --shell: rgba(255, 255, 255, 0.36) !important;' +
        '  --shell-canvas: transparent !important;' +
        '  --background: transparent !important;' +
        '  --color-background: transparent !important;' +
        '  --sidebar: rgba(255, 255, 255, 0.52) !important;' +
        '  --color-sidebar: rgba(255, 255, 255, 0.52) !important;' +
        '  --sidebar-secondary: rgba(246, 250, 255, 0.58) !important;' +
        '  --sidebar-muted: rgba(240, 247, 255, 0.48) !important;' +
        '  --card: rgba(255, 255, 255, 0.50) !important;' +
        '  --color-card: rgba(255, 255, 255, 0.50) !important;' +
        '  --card-border: rgba(255, 255, 255, 0.72) !important;' +
        '  --color-card-border: rgba(255, 255, 255, 0.72) !important;' +
        '  --muted: rgba(248, 252, 255, 0.48) !important;' +
        '  --color-muted: rgba(248, 252, 255, 0.48) !important;' +
        '  --secondary: rgba(228, 238, 252, 0.56) !important;' +
        '  --color-secondary: rgba(228, 238, 252, 0.56) !important;' +
        '  --border: rgba(15, 23, 42, 0.12) !important;' +
        '  --color-border: rgba(15, 23, 42, 0.12) !important;' +
        '  --glass: rgba(255, 255, 255, 0.58) !important;' +
        '  --glass-border: rgba(255, 255, 255, 0.78) !important;' +
        '  --glass-highlight: rgba(255, 255, 255, 0.92) !important;' +
        '  --glass-shadow: 0 16px 38px -12px rgba(15, 23, 42, 0.16), 0 4px 12px -2px rgba(15, 23, 42, 0.08) !important;' +
        '  --onyx-frame: rgba(255, 255, 255, 0.36) !important;' +
        '  --onyx-raised: rgba(255, 255, 255, 0.54) !important;' +
        '  --onyx-well: rgba(255, 255, 255, 0.42) !important;' +
        '  --onyx-key: rgba(255, 255, 255, 0.82) !important;' +
        '  --onyx-selected: rgba(255, 255, 255, 0.72) !important;' +
        '}' +
        /* Unified single-layer Liquid Glass composer container */
        'html.ag-liquid-glass body[data-agy-theme] .surface-composer {' +
        '  background-color: var(--glass) !important;' +
        '  -webkit-backdrop-filter: blur(26px) saturate(1.95) !important;' +
        '  backdrop-filter: blur(26px) saturate(1.95) !important;' +
        '  box-shadow: inset 0 1px 0 var(--glass-highlight), 0 0 0 1px var(--glass-border), var(--glass-shadow) !important;' +
        '}' +
        'html.ag-liquid-glass body[data-agy-theme] .surface-composer > .surface-composer-card,' +
        'html.ag-liquid-glass .surface-composer [contenteditable="true"],' +
        'html.ag-liquid-glass .surface-composer-card .bg-card,' +
        'html.ag-liquid-glass .surface-composer-card .bg-muted,' +
        'html.ag-liquid-glass .surface-composer-card .surface-opaque {' +
        '  background-color: transparent !important;' +
        '  border-color: transparent !important;' +
        '  -webkit-backdrop-filter: none !important;' +
        '  backdrop-filter: none !important;' +
        '  box-shadow: none !important;' +
        '}' +
        'html.ag-liquid-glass body[data-agy-theme] .agy-user-bubble,' +
        'html.ag-liquid-glass body[data-agy-theme] .agy-takeover-card {' +
        '  background-color: var(--glass) !important;' +
        '  -webkit-backdrop-filter: blur(26px) saturate(1.95) !important;' +
        '  backdrop-filter: blur(26px) saturate(1.95) !important;' +
        '  box-shadow: inset 0 1px 0 var(--glass-highlight), 0 0 0 1px var(--glass-border), var(--glass-shadow) !important;' +
        '}' +
        /* Floating glass surfaces */
        'html.ag-liquid-glass .surface-glass,' +
        'html.ag-liquid-glass .agy-overlay,' +
        'html.ag-liquid-glass .agy-fastpick,' +
        'html.ag-liquid-glass body[data-agy-theme] .agy-fastpick.surface-glass,' +
        'html.ag-liquid-glass body[data-agy-theme] .quick-input-widget.surface-glass,' +
        'html.ag-liquid-glass [role="dialog"],' +
        'html.ag-liquid-glass [role="menu"],' +
        'html.ag-liquid-glass [role="listbox"] {' +
        '  -webkit-backdrop-filter: blur(26px) saturate(1.95) !important;' +
        '  backdrop-filter: blur(26px) saturate(1.95) !important;' +
        '  background-color: var(--glass) !important;' +
        '  border-color: var(--glass-border) !important;' +
        '  box-shadow: inset 0 1px 0 var(--glass-highlight), var(--glass-shadow) !important;' +
        '}' +
        /* Settings & Artifact cards */
        'html.ag-liquid-glass .agy-card,' +
        'html.ag-liquid-glass body[data-agy-theme] .agy-card,' +
        'html.ag-liquid-glass .artifact-card,' +
        'html.ag-liquid-glass body[data-agy-theme] .artifact-card {' +
        '  background-color: var(--card) !important;' +
        '  border-color: var(--glass-border) !important;' +
        '  -webkit-backdrop-filter: blur(22px) saturate(1.85) !important;' +
        '  backdrop-filter: blur(22px) saturate(1.85) !important;' +
        '  box-shadow: inset 0 1px 0 var(--glass-highlight), 0 8px 28px -10px rgba(0, 0, 0, 0.35) !important;' +
        '}' +
        /* Toggle groups, active pills & comboboxes */
        'html.ag-liquid-glass body[data-agy-theme] [data-slot="toggle-group"],' +
        'html.ag-liquid-glass body[data-agy-theme] button[role="combobox"],' +
        'html.ag-liquid-glass body[data-agy-theme] .agy-pill,' +
        'html.ag-liquid-glass body[data-agy-theme] .agy-aux-tab {' +
        '  background-color: var(--onyx-well) !important;' +
        '  border-color: var(--glass-border) !important;' +
        '  -webkit-backdrop-filter: blur(14px) saturate(1.7) !important;' +
        '  backdrop-filter: blur(14px) saturate(1.7) !important;' +
        '  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12) !important;' +
        '}' +
        'html.ag-liquid-glass body[data-agy-theme] [data-slot="toggle-group"] > button[data-pressed] {' +
        '  background-color: var(--onyx-key) !important;' +
        '  box-shadow: inset 0 1px 0 var(--glass-highlight), 0 0 0 1px var(--glass-border) !important;' +
        '}' +
        /* Full-surface panels, sidebars, headers, cards & settings */
        'html.ag-liquid-glass .bg-sidebar,' +
        'html.ag-liquid-glass .bg-card,' +
        'html.ag-liquid-glass .bg-muted,' +
        'html.ag-liquid-glass .surface-opaque,' +
        'html.ag-liquid-glass aside,' +
        'html.ag-liquid-glass header,' +
        'html.ag-liquid-glass nav {' +
        '  -webkit-backdrop-filter: blur(20px) saturate(1.75) !important;' +
        '  backdrop-filter: blur(20px) saturate(1.75) !important;' +
        '  box-shadow: inset 0 1px 0 var(--glass-highlight);' +
        '}' +
        /* Keep inline code crisp without per-element backdrop layers */
        'html.ag-liquid-glass code:not(pre code) {' +
        '  -webkit-backdrop-filter: none !important;' +
        '  backdrop-filter: none !important;' +
        '}';
      (doc.head || doc.documentElement).appendChild(style);
    }
  } catch (e) {}

  applyClass(isEnabled());
  global.__agLiquidGlass = {
    isEnabled: isEnabled,
    setEnabled: setEnabled
  };
}

/**
 * patches/web_optimizations/public-api.js - install and expose.
 */
var global = window;

if (global.__AG_WEB_OPTIMIZATIONS__) return;
global.__AG_WEB_OPTIMIZATIONS__ = true;

var doc = global.document;
if (!doc) return;

installTaps(doc);
installViewport(global, doc);
installGpu(doc);
installLiquidGlass(global, doc);

global.__agWebOptimizations = { installed: true };


})();
