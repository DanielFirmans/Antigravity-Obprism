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
