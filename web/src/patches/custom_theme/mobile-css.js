/* Responsive Android Studio modal layout & Obsidian Prism coexistence rules. */
var CT_ANDROID_STYLE_ID = 'ag-custom-theme-android-css';

var CT_ANDROID_CSS = [
  'html[data-agy-custom-theme="1"] .ag-cs-prism-rim-cv,',
  'html[data-agy-custom-theme="1"] .ag-cs-conv-aura-host,',
  'html[data-agy-custom-theme="1"] .ag-cs-ripple-host {',
  '  display: none !important;',
  '}',
  'html[data-agy-custom-theme="1"][data-ag-cs-style] .agy-shell:not(#_):not([data-has-browser-hole="true"]) {',
  '  background-color: transparent !important;',
  '}',
  'html[data-agy-custom-theme="1"][data-ag-cs-style] > body .agy-home:not(#_):not([data-has-browser-hole="true"]),',
  'html[data-agy-custom-theme="1"][data-ag-cs-style] .agy-home:not(#_):not([data-has-browser-hole="true"]),',
  'html[data-agy-custom-theme="1"][data-ag-cs-style] .agy-sheet:not(#_):not([data-has-browser-hole="true"]),',
  'html[data-agy-custom-theme="1"][data-ag-cs-style] [data-ag-cs-home-sheet="1"]:not(#_):not([data-has-browser-hole="true"]) {',
  '  background: transparent !important;',
  '  background-color: transparent !important;',
  '  background-image: none !important;',
  '}',
  'html[data-agy-custom-theme="1"] .agy-home,',
  'html[data-agy-custom-theme="1"] .ag-cs-home-panel {',
  '  background-image: none !important;',
  '}',
  '@media (max-width: 767px) {',
  '  #agy-custom-theme-modal-backdrop {',
  '    padding: calc(10px + env(safe-area-inset-top, 0px)) 10px calc(10px + env(safe-area-inset-bottom, 0px)) 10px !important;',
  '  }',
  '  #agy-custom-theme-modal-dialog {',
  '    width: 100% !important;',
  '    max-width: 100% !important;',
  '    height: 92dvh !important;',
  '    max-height: 92dvh !important;',
  '    border-radius: 14px !important;',
  '  }',
  '  #agy-custom-theme-modal-header {',
  '    padding: 12px 14px !important;',
  '    gap: 8px !important;',
  '  }',
  '  #agy-theme-scroll-container {',
  '    padding: 14px 14px 28px 14px !important;',
  '  }',
  '  #agy-custom-theme-modal-dialog button,',
  '  #agy-custom-theme-modal-dialog input[type="checkbox"] {',
  '    touch-action: manipulation;',
  '  }',
  '  html[data-agy-custom-theme="1"] [role="dialog"] .bg-sidebar {',
  '    background: rgba(12, 10, 22, 0.92) !important;',
  '  }',
  '}',
  '@media (max-width: 520px) {',
  '  #agy-presets-section > div:last-child {',
  '    grid-template-columns: 1fr !important;',
  '  }',
  '}',
].join('\n');

function ensureCustomThemeAndroidCss() {
  if (typeof document === 'undefined' || !document.createElement) return;
  if (document.getElementById && document.getElementById(CT_ANDROID_STYLE_ID)) return;
  var parent = document.head || document.documentElement;
  if (!parent || typeof parent.appendChild !== 'function') return;
  var st = document.createElement('style');
  st.id = CT_ANDROID_STYLE_ID;
  st.setAttribute('data-ag-owned', '1');
  st.textContent = CT_ANDROID_CSS;
  parent.appendChild(st);
}
