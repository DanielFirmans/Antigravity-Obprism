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
