(function(){
/* Native Android bridge adapter for Custom Theme Mod media upload/list/delete. */
if (typeof window !== 'undefined' && !window.__AGY_MEDIA_BASE_URL__) {
  window.__AGY_MEDIA_BASE_URL__ = './custom-theme';
}

var UPLOAD_CHUNK_BYTES = 512 * 1024;

function bytesToBase64(bytes) {
  var chunkSize = 0x8000;
  var parts = [];
  for (var i = 0; i < bytes.length; i += chunkSize) {
    var slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    parts.push(String.fromCharCode.apply(null, slice));
  }
  return btoa(parts.join(''));
}

function getNativeToken() {
  return (typeof window !== 'undefined' && typeof window.__AG_NATIVE_BRIDGE_TOKEN__ === 'string')
    ? window.__AG_NATIVE_BRIDGE_TOKEN__
    : '';
}

function safeParseJson(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function hasNativeMediaBridge() {
  return (
    typeof window !== 'undefined' &&
    window.Android &&
    typeof window.Android.listCustomThemeMedia === 'function' &&
    typeof window.Android.uploadCustomThemeMediaChunk === 'function' &&
    typeof window.Android.deleteCustomThemeMedia === 'function'
  );
}

function makeUploadId() {
  return 'up_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
}

async function listCustomMedia() {
  if (!hasNativeMediaBridge()) return null;
  var res = safeParseJson(window.Android.listCustomThemeMedia(getNativeToken()));
  return res && res.ok ? res : null;
}

async function uploadCustomMedia(file, fallbackName, onProgress) {
  if (!hasNativeMediaBridge() || !file) return null;
  var buf;
  if (typeof file.arrayBuffer === 'function') {
    buf = await file.arrayBuffer();
  } else {
    buf = await new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error('FileReader failed')); };
      reader.readAsArrayBuffer(file);
    });
  }
  var bytes = new Uint8Array(buf || 0);
  var totalChunks = Math.max(1, Math.ceil(bytes.length / UPLOAD_CHUNK_BYTES));
  var uploadId = makeUploadId();
  var fileName = (file && file.name) ? String(file.name) : String(fallbackName || 'media.bin');
  var token = getNativeToken();
  var lastResp = null;

  for (var idx = 0; idx < totalChunks; idx++) {
    var start = idx * UPLOAD_CHUNK_BYTES;
    var end = Math.min(bytes.length, start + UPLOAD_CHUNK_BYTES);
    var b64 = bytesToBase64(bytes.subarray(start, end));
    lastResp = safeParseJson(
      window.Android.uploadCustomThemeMediaChunk(token, uploadId, idx, totalChunks, fileName, b64)
    );
    if (!lastResp || !lastResp.ok) {
      return null;
    }
    if (typeof onProgress === 'function') {
      try {
        onProgress(Math.round(((idx + 1) / totalChunks) * 100));
      } catch (e) {}
    }
  }
  return lastResp && lastResp.url ? lastResp : null;
}

async function removeCustomMedia(url) {
  if (!hasNativeMediaBridge()) return null;
  var res = safeParseJson(window.Android.deleteCustomThemeMedia(getNativeToken(), String(url || '')));
  return res && res.ok ? res : null;
}

if (typeof window !== 'undefined') {
  window.__AGY_ANDROID_MEDIA__ = {
    list: listCustomMedia,
    upload: uploadCustomMedia,
    remove: removeCustomMedia,
  };
}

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

/* Boot loader for Custom Theme Mod core engine on Android WebView. */
function loadCustomThemeCore() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.__agCustomThemeAndroidLoaded) return Promise.resolve(true);

  ensureCustomThemeAndroidCss();

  if (typeof window.__agCustomThemeLoadCoreOverride === 'function') {
    window.__agCustomThemeAndroidLoaded = true;
    return Promise.resolve(window.__agCustomThemeLoadCoreOverride('./generated/custom-theme/core.js'));
  }

  if (typeof document === 'undefined' || !document.createElement) return Promise.resolve(false);
  return new Promise(function (resolve) {
    var script = document.createElement('script');
    script.src = './generated/custom-theme/core.js';
    script.async = false;
    script.setAttribute('data-agy-custom-theme-core', '1');
    script.onload = function () {
      window.__agCustomThemeAndroidLoaded = true;
      resolve(true);
    };
    script.onerror = function () {
      resolve(false);
    };
    (document.head || document.documentElement || document.body).appendChild(script);
  });
}

if (typeof window !== 'undefined') {
  window.__agCustomThemeAndroid = {
    loadCore: loadCustomThemeCore,
    ensureCss: ensureCustomThemeAndroidCss,
  };
  loadCustomThemeCore();
}


})();
