(function(){
/**
 * patches/account_mcp_manager/bridge.js
 * Native bridge helpers (token-gated) + ConnectRPC MCP refresh & plan sync.
 */
if (typeof window !== 'undefined' && window.__AG_ACCOUNT_MCP_MANAGER__) {
  return;
}
if (typeof window !== 'undefined') {
  window.__AG_ACCOUNT_MCP_MANAGER__ = true;
}

var _cachedAccountsState = null;

function nativeToken() {
  if (typeof window === 'undefined') return '';
  return String(window.__AG_NATIVE_BRIDGE_TOKEN__ || '');
}

function parseJsonResponse(raw, fallbackErr) {
  if (raw && typeof raw === 'object') return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      return JSON.parse(raw);
    } catch (e) {
      return { ok: false, error: 'Invalid response JSON: ' + (e && e.message ? e.message : String(e)) };
    }
  }
  return { ok: false, error: fallbackErr || 'Empty response from native bridge' };
}

function androidBridge() {
  return (typeof window !== 'undefined' && window.Android) ? window.Android : null;
}

function listAccounts() {
  var ab = androidBridge();
  if (!ab || typeof ab.listSavedAccounts !== 'function') {
    return { ok: false, signedIn: false, activeId: '', activeEmail: '', accounts: [], error: 'Account bridge unavailable' };
  }
  try {
    var parsed = parseJsonResponse(ab.listSavedAccounts(nativeToken()), 'Failed to load accounts');
    if (parsed && parsed.ok) {
      _cachedAccountsState = parsed;
    }
    return parsed;
  } catch (e) {
    return { ok: false, signedIn: false, activeId: '', activeEmail: '', accounts: [], error: String(e && e.message || e) };
  }
}

function switchAccount(accountId) {
  var ab = androidBridge();
  if (!ab || typeof ab.switchAccount !== 'function') {
    return { ok: false, error: 'Account bridge unavailable' };
  }
  try {
    return parseJsonResponse(ab.switchAccount(nativeToken(), String(accountId || '')), 'Failed to switch account');
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

function addNewAccount() {
  var ab = androidBridge();
  if (!ab || typeof ab.addNewAccount !== 'function') {
    return { ok: false, error: 'Account bridge unavailable' };
  }
  try {
    return parseJsonResponse(ab.addNewAccount(nativeToken()), 'Failed to prepare new account sign-in');
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

function removeSavedAccount(accountId) {
  var ab = androidBridge();
  if (!ab || typeof ab.removeSavedAccount !== 'function') {
    return { ok: false, error: 'Account bridge unavailable' };
  }
  try {
    return parseJsonResponse(ab.removeSavedAccount(nativeToken(), String(accountId || '')), 'Failed to remove account');
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

function updateAccountMeta(accountId, label, plan) {
  var ab = androidBridge();
  if (!ab || typeof ab.updateSavedAccountMeta !== 'function') {
    return { ok: false, error: 'Account bridge unavailable' };
  }
  try {
    return parseJsonResponse(
      ab.updateSavedAccountMeta(
        nativeToken(),
        accountId === null || accountId === undefined ? '' : String(accountId),
        label === undefined ? null : label,
        plan === undefined ? null : plan
      ),
      'Failed to update account info'
    );
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

function readMcpConfig() {
  var ab = androidBridge();
  if (!ab || typeof ab.readMcpConfig !== 'function') {
    return { ok: false, error: 'MCP bridge unavailable' };
  }
  try {
    return parseJsonResponse(ab.readMcpConfig(nativeToken()), 'Failed to read MCP config');
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

function saveMcpConfig(rawJson) {
  var ab = androidBridge();
  if (!ab || typeof ab.saveMcpConfig !== 'function') {
    return { ok: false, error: 'MCP bridge unavailable' };
  }
  try {
    return parseJsonResponse(ab.saveMcpConfig(nativeToken(), String(rawJson || '')), 'Failed to save MCP config');
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

function refreshMcpServers(serverName) {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return Promise.resolve({ ok: false, error: 'fetch unavailable' });
  }
  var payload = serverName ? { shallow: false, serverName: String(serverName) } : { shallow: false };
  return window.fetch('/exa.language_server_pb.LanguageServerService/RefreshMcpServers', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Connect-Protocol-Version': '1',
    },
    body: JSON.stringify(payload),
  }).then(function (res) {
    if (typeof document !== 'undefined' && typeof setTimeout === 'function') {
      setTimeout(function () {
        try {
          var refreshBtn = document.querySelector('button[aria-label="Refresh MCP servers"]');
          if (refreshBtn && typeof refreshBtn.click === 'function') {
            refreshBtn.click();
          }
        } catch (e) {}
      }, 150);
    }
    if (res && res.ok) {
      return { ok: true };
    }
    return { ok: false, error: 'RefreshMcpServers returned HTTP ' + (res ? res.status : 'unknown') };
  }).catch(function (err) {
    return { ok: false, error: String(err && err.message || err) };
  });
}

function syncActivePlanFromServer() {
  var state = listAccounts();
  if (!state || !state.ok || !state.signedIn) {
    return Promise.resolve(null);
  }
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return Promise.resolve(null);
  }
  return window.fetch('/exa.language_server_pb.LanguageServerService/GetUserStatus', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Connect-Protocol-Version': '1',
    },
    body: '{}',
  }).then(function (res) {
    if (!res || !res.ok || typeof res.json !== 'function') return null;
    return res.json();
  }).then(function (data) {
    var tier = data && data.userStatus && data.userStatus.userTier;
    var planName = tier && String(tier.description || tier.name || '').trim();
    if (planName) {
      updateAccountMeta('', null, planName);
      return planName;
    }
    return null;
  }).catch(function () {
    return null;
  });
}

/**
 * patches/account_mcp_manager/styles.js
 * Clean dark/light styles (zero backdrop-filter) for Multi-Account Switcher & Custom MCP dialogs.
 */
var EXT_STYLE_ID = 'ag-ext-manager-css';

var EXT_MANAGER_CSS = [
  ':root {',
  '  --ag-ext-bg: var(--card, var(--background, #141414));',
  '  --ag-ext-surface: var(--muted, rgba(255, 255, 255, 0.03));',
  '  --ag-ext-surface-2: var(--secondary, #272727);',
  '  --ag-ext-border: var(--border, rgba(255, 255, 255, 0.12));',
  '  --ag-ext-fg: var(--foreground, #e5e7eb);',
  '  --ag-ext-muted: var(--muted-foreground, #9ca3af);',
  '  --ag-ext-accent: var(--primary, #60a5fa);',
  '  --ag-ext-accent-fg: var(--primary-foreground, #ffffff);',
  '  --ag-ext-success: #22c55e;',
  '  --ag-ext-danger: #ef4444;',
  '  --ag-ext-input-bg: var(--background, #101010);',
  '}',
  'html.light, .theme-light {',
  '  --ag-ext-bg: var(--card, #ffffff);',
  '  --ag-ext-surface: var(--muted, #f5f5f5);',
  '  --ag-ext-surface-2: var(--secondary, #ececec);',
  '  --ag-ext-border: var(--border, rgba(15, 23, 42, 0.14));',
  '  --ag-ext-fg: var(--foreground, #111827);',
  '  --ag-ext-muted: var(--muted-foreground, #6b7280);',
  '  --ag-ext-accent: var(--primary, #2563eb);',
  '  --ag-ext-accent-fg: var(--primary-foreground, #ffffff);',
  '  --ag-ext-success: #16a34a;',
  '  --ag-ext-danger: #dc2626;',
  '  --ag-ext-input-bg: var(--background, #ffffff);',
  '}',
  '.ag-ext-header-btn {',
  '  position: relative;',
  '  display: inline-flex;',
  '  align-items: center;',
  '  justify-content: center;',
  '  width: 28px;',
  '  height: 28px;',
  '  padding: 0;',
  '  border-radius: 7px;',
  '  border: 0;',
  '  background: transparent;',
  '  color: var(--ag-ext-muted);',
  '  cursor: pointer;',
  '  flex-shrink: 0;',
  '  transition: background-color 120ms ease, color 120ms ease;',
  '}',
  '.ag-ext-header-btn:hover {',
  '  background: var(--ag-ext-surface-2);',
  '  color: var(--ag-ext-fg);',
  '}',
  '.ag-ext-badge {',
  '  position: absolute;',
  '  top: 0px;',
  '  right: 0px;',
  '  display: inline-flex;',
  '  align-items: center;',
  '  justify-content: center;',
  '  min-width: 14px;',
  '  height: 14px;',
  '  padding: 0 3.5px;',
  '  border-radius: 999px;',
  '  background: var(--ag-ext-accent);',
  '  color: var(--ag-ext-accent-fg);',
  '  font-size: 9.5px;',
  '  font-weight: 700;',
  '  line-height: 1;',
  '  pointer-events: none;',
  '}',
  '.ag-ext-signin-pill {',
  '  position: fixed;',
  '  left: 50%;',
  '  bottom: max(18px, env(safe-area-inset-bottom, 18px));',
  '  transform: translateX(-50%);',
  '  z-index: 2147482000;',
  '  display: inline-flex;',
  '  align-items: center;',
  '  gap: 8px;',
  '  padding: 9px 16px;',
  '  border-radius: 999px;',
  '  border: 1px solid var(--ag-ext-border);',
  '  background: var(--ag-ext-bg);',
  '  color: var(--ag-ext-fg);',
  '  font-family: inherit;',
  '  font-size: 13px;',
  '  font-weight: 500;',
  '  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);',
  '  cursor: pointer;',
  '}',
  '.ag-ext-backdrop {',
  '  position: fixed;',
  '  inset: 0;',
  '  z-index: 2147483000;',
  '  display: flex;',
  '  align-items: center;',
  '  justify-content: center;',
  '  padding: 12px;',
  '  background: rgba(0, 0, 0, 0.62);',
  '}',
  '.ag-ext-modal {',
  '  width: min(560px, calc(100vw - 24px));',
  '  max-height: 84dvh;',
  '  display: flex;',
  '  flex-direction: column;',
  '  overflow: hidden;',
  '  border-radius: 14px;',
  '  border: 1px solid var(--ag-ext-border);',
  '  background: var(--ag-ext-bg);',
  '  color: var(--ag-ext-fg);',
  '  font-family: inherit;',
  '  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);',
  '}',
  '.ag-ext-modal-header {',
  '  display: flex;',
  '  align-items: center;',
  '  justify-content: space-between;',
  '  gap: 12px;',
  '  padding: 14px 16px;',
  '  border-bottom: 1px solid var(--ag-ext-border);',
  '  flex-shrink: 0;',
  '}',
  '.ag-ext-modal-title {',
  '  font-size: 15px;',
  '  font-weight: 600;',
  '  margin: 0;',
  '}',
  '.ag-ext-modal-sub {',
  '  font-size: 12px;',
  '  color: var(--ag-ext-muted);',
  '  margin: 2px 0 0;',
  '}',
  '.ag-ext-modal-body {',
  '  padding: 14px 16px;',
  '  overflow-y: auto;',
  '  -webkit-overflow-scrolling: touch;',
  '  display: flex;',
  '  flex-direction: column;',
  '  gap: 12px;',
  '}',
  '.ag-ext-modal-footer {',
  '  display: flex;',
  '  align-items: center;',
  '  justify-content: space-between;',
  '  gap: 8px;',
  '  flex-wrap: wrap;',
  '  padding: 12px 16px;',
  '  border-top: 1px solid var(--ag-ext-border);',
  '  background: var(--ag-ext-surface);',
  '  flex-shrink: 0;',
  '}',
  '.ag-ext-card {',
  '  border: 1px solid var(--ag-ext-border);',
  '  background: var(--ag-ext-surface);',
  '  border-radius: 10px;',
  '  padding: 11px 12px;',
  '  display: flex;',
  '  flex-direction: column;',
  '  gap: 8px;',
  '}',
  '.ag-ext-row {',
  '  display: flex;',
  '  align-items: center;',
  '  justify-content: space-between;',
  '  gap: 10px;',
  '  flex-wrap: wrap;',
  '}',
  '.ag-ext-row-nowrap {',
  '  display: flex;',
  '  align-items: center;',
  '  justify-content: space-between;',
  '  gap: 10px;',
  '  flex-wrap: nowrap;',
  '}',
  '.ag-ext-meta {',
  '  min-width: 0;',
  '  flex: 1 1 auto;',
  '}',
  '.ag-ext-email {',
  '  font-size: 13.5px;',
  '  font-weight: 600;',
  '  word-break: break-word;',
  '}',
  '.ag-ext-sub {',
  '  font-size: 12px;',
  '  color: var(--ag-ext-muted);',
  '  overflow-wrap: anywhere;',
  '  word-break: normal;',
  '  margin-top: 2px;',
  '}',
  '.ag-ext-pills {',
  '  display: inline-flex;',
  '  align-items: center;',
  '  gap: 6px;',
  '  flex-wrap: wrap;',
  '  margin-top: 4px;',
  '}',
  '.ag-ext-pill {',
  '  display: inline-flex;',
  '  align-items: center;',
  '  padding: 2px 7px;',
  '  border-radius: 999px;',
  '  font-size: 11px;',
  '  font-weight: 600;',
  '  background: var(--ag-ext-surface-2);',
  '  border: 1px solid var(--ag-ext-border);',
  '  color: var(--ag-ext-fg);',
  '}',
  '.ag-ext-pill[data-kind="active"] {',
  '  background: rgba(34, 197, 94, 0.16);',
  '  border-color: rgba(34, 197, 94, 0.45);',
  '  color: var(--ag-ext-success);',
  '}',
  '.ag-ext-pill[data-kind="plan"] {',
  '  background: rgba(59, 130, 246, 0.16);',
  '  border-color: rgba(59, 130, 246, 0.45);',
  '  color: var(--ag-ext-accent);',
  '}',
  '.ag-ext-actions {',
  '  display: inline-flex;',
  '  align-items: center;',
  '  gap: 6px;',
  '  flex-wrap: wrap;',
  '}',
  '.ag-ext-btn {',
  '  display: inline-flex;',
  '  align-items: center;',
  '  justify-content: center;',
  '  gap: 5px;',
  '  min-height: 32px;',
  '  padding: 5px 11px;',
  '  border-radius: 8px;',
  '  border: 1px solid var(--ag-ext-border);',
  '  background: var(--ag-ext-surface-2);',
  '  color: var(--ag-ext-fg);',
  '  font-size: 12.5px;',
  '  font-weight: 500;',
  '  cursor: pointer;',
  '  white-space: nowrap;',
  '}',
  '.ag-ext-btn:disabled { opacity: 0.55; cursor: not-allowed; }',
  '.ag-ext-btn-primary {',
  '  background: var(--ag-ext-accent);',
  '  border-color: var(--ag-ext-accent);',
  '  color: var(--ag-ext-accent-fg);',
  '}',
  '.ag-ext-btn-danger {',
  '  background: rgba(239, 68, 68, 0.14);',
  '  border-color: rgba(239, 68, 68, 0.4);',
  '  color: var(--ag-ext-danger);',
  '}',
  '.ag-ext-menu-trigger {',
  '  display: inline-flex;',
  '  align-items: center;',
  '  justify-content: center;',
  '  width: 32px;',
  '  height: 32px;',
  '  flex-shrink: 0;',
  '  border-radius: 8px;',
  '  border: 1px solid var(--ag-ext-border);',
  '  background: var(--ag-ext-surface-2);',
  '  color: var(--ag-ext-fg);',
  '  cursor: pointer;',
  '  padding: 0;',
  '}',
  '.ag-ext-menu-trigger:hover { background: var(--ag-ext-surface); }',
  '.ag-ext-menu-trigger:disabled { opacity: 0.55; cursor: not-allowed; }',
  '.ag-ext-popover {',
  '  position: fixed;',
  '  z-index: 2147483500;',
  '  min-width: 162px;',
  '  padding: 5px;',
  '  border-radius: 10px;',
  '  border: 1px solid var(--ag-ext-border);',
  '  background: var(--ag-ext-bg);',
  '  color: var(--ag-ext-fg);',
  '  font-family: inherit;',
  '  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.48);',
  '  display: flex;',
  '  flex-direction: column;',
  '  gap: 2px;',
  '}',
  '.ag-ext-menu-item {',
  '  display: flex;',
  '  align-items: center;',
  '  justify-content: flex-start;',
  '  gap: 8px;',
  '  width: 100%;',
  '  padding: 8px 10px;',
  '  border: 0;',
  '  border-radius: 7px;',
  '  background: transparent;',
  '  color: var(--ag-ext-fg);',
  '  font-size: 13px;',
  '  font-weight: 500;',
  '  text-align: left;',
  '  cursor: pointer;',
  '  white-space: nowrap;',
  '}',
  '.ag-ext-menu-item:hover { background: var(--ag-ext-surface-2); }',
  '.ag-ext-menu-item:disabled { opacity: 0.55; cursor: not-allowed; }',
  '.ag-ext-menu-item[data-kind="primary"] { color: var(--ag-ext-accent); font-weight: 600; }',
  '.ag-ext-menu-item[data-kind="danger"] { color: var(--ag-ext-danger); }',
  '.ag-ext-menu-item[data-kind="danger-confirm"] {',
  '  background: rgba(239, 68, 68, 0.18);',
  '  color: var(--ag-ext-danger);',
  '  font-weight: 600;',
  '}',
  '.ag-ext-tabs {',
  '  display: flex;',
  '  gap: 6px;',
  '  border-bottom: 1px solid var(--ag-ext-border);',
  '  padding-bottom: 8px;',
  '}',
  '.ag-ext-tab {',
  '  padding: 6px 12px;',
  '  border-radius: 8px;',
  '  border: 1px solid transparent;',
  '  background: transparent;',
  '  color: var(--ag-ext-muted);',
  '  font-size: 12.5px;',
  '  font-weight: 600;',
  '  cursor: pointer;',
  '}',
  '.ag-ext-tab[data-active="1"] {',
  '  background: var(--ag-ext-surface-2);',
  '  border-color: var(--ag-ext-border);',
  '  color: var(--ag-ext-fg);',
  '}',
  '.ag-ext-field {',
  '  display: flex;',
  '  flex-direction: column;',
  '  gap: 4px;',
  '}',
  '.ag-ext-label {',
  '  font-size: 12px;',
  '  font-weight: 600;',
  '  color: var(--ag-ext-fg);',
  '}',
  '.ag-ext-input, .ag-ext-textarea {',
  '  width: 100%;',
  '  box-sizing: border-box;',
  '  padding: 8px 10px;',
  '  border-radius: 8px;',
  '  border: 1px solid var(--ag-ext-border);',
  '  background: var(--ag-ext-input-bg);',
  '  color: var(--ag-ext-fg);',
  '  font-size: 13px;',
  '  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;',
  '}',
  '.ag-ext-textarea { min-height: 76px; resize: vertical; }',
  '.ag-ext-chips { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 2px; }',
  '.ag-ext-chip {',
  '  padding: 3px 8px;',
  '  border-radius: 6px;',
  '  border: 1px solid var(--ag-ext-border);',
  '  background: var(--ag-ext-surface-2);',
  '  color: var(--ag-ext-fg);',
  '  font-size: 11.5px;',
  '  cursor: pointer;',
  '}',
  '.ag-ext-banner {',
  '  padding: 9px 11px;',
  '  border-radius: 8px;',
  '  font-size: 12.5px;',
  '  border: 1px solid var(--ag-ext-border);',
  '  background: var(--ag-ext-surface-2);',
  '}',
  '.ag-ext-banner[data-kind="error"] {',
  '  border-color: rgba(239, 68, 68, 0.5);',
  '  background: rgba(239, 68, 68, 0.14);',
  '  color: var(--ag-ext-danger);',
  '}',
  '.ag-ext-banner[data-kind="success"] {',
  '  border-color: rgba(34, 197, 94, 0.45);',
  '  background: rgba(34, 197, 94, 0.14);',
  '  color: var(--ag-ext-success);',
  '}',
].join('\n');

function ensureStyles() {
  if (typeof document === 'undefined' || !document.createElement) return;
  if (document.getElementById && document.getElementById(EXT_STYLE_ID)) return;
  var parent = document.head || document.documentElement;
  if (!parent || typeof parent.appendChild !== 'function') return;
  var st = document.createElement('style');
  st.id = EXT_STYLE_ID;
  st.setAttribute('data-ag-owned', '1');
  st.textContent = EXT_MANAGER_CSS;
  parent.appendChild(st);
}

/**
 * patches/account_mcp_manager/accounts-modal.js
 * Fast Multi-Account Sign-In & Pro Account Switcher modal.
 */
var ACCOUNTS_BACKDROP_ID = 'ag-ext-accounts-backdrop';
var POPOVER_ID = 'ag-ext-popover-menu';
var _mountRefreshHook = null;
var _popoverCleanup = null;
var _popoverAnchor = null;

function domEl(tag, attrs, children) {
  var node = document.createElement(tag);
  if (attrs) {
    var keys = Object.keys(attrs);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var v = attrs[k];
      if (v === undefined || v === null) continue;
      if (k === 'className') {
        node.className = String(v);
      } else if (k === 'textContent') {
        node.textContent = String(v);
      } else if (k === 'disabled' || k === 'checked' || k === 'readOnly' || k === 'selected' || k === 'hidden') {
        var boolVal = Boolean(v);
        node[k] = boolVal;
        if (boolVal) {
          node.setAttribute(k.toLowerCase(), '');
        } else if (typeof node.removeAttribute === 'function') {
          node.removeAttribute(k.toLowerCase());
        }
      } else if (k === 'value') {
        node.value = String(v);
      } else if (k.indexOf('on') === 0 && typeof v === 'function') {
        node.addEventListener(k.slice(2).toLowerCase(), v);
      } else {
        node.setAttribute(k, String(v));
      }
    }
  }
  if (children) {
    for (var j = 0; j < children.length; j++) {
      var c = children[j];
      if (c === undefined || c === null) continue;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
  }
  return node;
}

function clearChildren(node) {
  while (node && node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

function makeDotsIcon() {
  var svgNs = 'http://www.w3.org/2000/svg';
  var svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'currentColor');
  svg.setAttribute('aria-hidden', 'true');
  var ys = [5, 12, 19];
  for (var i = 0; i < ys.length; i++) {
    var dot = document.createElementNS(svgNs, 'circle');
    dot.setAttribute('cx', '12');
    dot.setAttribute('cy', String(ys[i]));
    dot.setAttribute('r', '1.8');
    svg.appendChild(dot);
  }
  return svg;
}

function closeActionMenu() {
  if (_popoverCleanup) {
    try {
      _popoverCleanup();
    } catch (e) {}
    _popoverCleanup = null;
  }
  _popoverAnchor = null;
  if (typeof document === 'undefined') return;
  var existing = document.getElementById(POPOVER_ID);
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }
}

function positionActionMenu(menuEl, anchorEl) {
  if (!menuEl || !anchorEl || typeof anchorEl.getBoundingClientRect !== 'function') {
    return;
  }
  var rect = anchorEl.getBoundingClientRect();
  var vw = (typeof window !== 'undefined' && window.innerWidth) ||
    (document.documentElement && document.documentElement.clientWidth) || 360;
  var vh = (typeof window !== 'undefined' && window.innerHeight) ||
    (document.documentElement && document.documentElement.clientHeight) || 640;
  var menuRect = typeof menuEl.getBoundingClientRect === 'function'
    ? menuEl.getBoundingClientRect()
    : { width: 162, height: 112 };
  var menuW = menuRect.width || 162;
  var menuH = menuRect.height || 112;
  var left = rect.right - menuW;
  if (left < 8) left = 8;
  if (left + menuW > vw - 8) left = Math.max(8, vw - menuW - 8);
  var top = rect.bottom + 6;
  if (top + menuH > vh - 12 && rect.top - menuH - 6 >= 8) {
    top = rect.top - menuH - 6;
  } else if (top + menuH > vh - 12) {
    top = Math.max(8, vh - menuH - 12);
  }
  menuEl.style.left = Math.round(left) + 'px';
  menuEl.style.top = Math.round(top) + 'px';
}

function buildMenuItemButton(item) {
  var confirmed = false;
  var btn = domEl('button', {
    type: 'button',
    className: 'ag-ext-menu-item',
    role: 'menuitem',
    'data-kind': item.kind || '',
    'data-testid': item.testId || '',
    disabled: Boolean(item.disabled),
    textContent: item.label,
    onClick: function (ev) {
      if (ev && typeof ev.stopPropagation === 'function') {
        ev.stopPropagation();
      }
      if (item.confirmLabel && !confirmed) {
        confirmed = true;
        btn.textContent = item.confirmLabel;
        btn.setAttribute('data-kind', 'danger-confirm');
        return;
      }
      closeActionMenu();
      if (typeof item.onClick === 'function') {
        item.onClick();
      }
    },
  });
  return btn;
}

function openActionMenu(anchorEl, items, scrollContainer) {
  if (_popoverAnchor === anchorEl) {
    closeActionMenu();
    return;
  }
  closeActionMenu();
  if (!anchorEl || typeof document === 'undefined' || !document.body) return;
  _popoverAnchor = anchorEl;
  var menu = domEl('div', {
    id: POPOVER_ID,
    className: 'ag-ext-popover',
    'data-testid': 'ag-ext-popover-menu',
    role: 'menu',
  });
  for (var i = 0; i < items.length; i++) {
    menu.appendChild(buildMenuItemButton(items[i]));
  }
  document.body.appendChild(menu);
  positionActionMenu(menu, anchorEl);

  var onOutside = function (ev) {
    var target = ev && ev.target;
    if (menu && target && ((typeof menu.contains === 'function' && menu.contains(target)) || target === menu)) {
      return;
    }
    if (anchorEl && target && ((typeof anchorEl.contains === 'function' && anchorEl.contains(target)) || target === anchorEl)) {
      return;
    }
    closeActionMenu();
  };
  var onKey = function (ev) {
    if (ev && ev.key === 'Escape') {
      closeActionMenu();
    }
  };
  var onViewportChange = function () {
    closeActionMenu();
  };
  if (typeof document.addEventListener === 'function') {
    document.addEventListener('mousedown', onOutside, true);
    document.addEventListener('click', onOutside, true);
    document.addEventListener('keydown', onKey, true);
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', onViewportChange);
  }
  if (scrollContainer && typeof scrollContainer.addEventListener === 'function') {
    scrollContainer.addEventListener('scroll', onViewportChange);
  }
  _popoverCleanup = function () {
    if (typeof document.removeEventListener === 'function') {
      document.removeEventListener('mousedown', onOutside, true);
      document.removeEventListener('click', onOutside, true);
      document.removeEventListener('keydown', onKey, true);
    }
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('resize', onViewportChange);
    }
    if (scrollContainer && typeof scrollContainer.removeEventListener === 'function') {
      scrollContainer.removeEventListener('scroll', onViewportChange);
    }
  };
}

function closeAccountsModal() {
  closeActionMenu();
  if (typeof document === 'undefined') return;
  var existing = document.getElementById(ACCOUNTS_BACKDROP_ID);
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }
}

function openAccountsModal(mode) {
  if (typeof document === 'undefined' || !document.body) return;
  ensureStyles();
  closeAccountsModal();

  var bannerMsg = mode === 'add-confirm'
    ? 'Tap "+ Add Google Account" below to save your active session and sign into another Google account.'
    : '';
  var bannerKind = 'info';
  var busy = false;
  var editingId = null;

  var backdrop = domEl('div', {
    id: ACCOUNTS_BACKDROP_ID,
    className: 'ag-ext-backdrop',
    'data-testid': 'ag-ext-accounts-modal',
    onClick: function (ev) {
      if (!busy && ev && ev.target === backdrop) {
        closeAccountsModal();
      }
    },
  });

  var modal = domEl('div', { className: 'ag-ext-modal' });
  var body = domEl('div', { className: 'ag-ext-modal-body' });
  var footer = domEl('div', { className: 'ag-ext-modal-footer' });

  var header = domEl('div', { className: 'ag-ext-modal-header' }, [
    domEl('div', null, [
      domEl('h3', { className: 'ag-ext-modal-title', textContent: 'Google Accounts' }),
      domEl('p', {
        className: 'ag-ext-modal-sub',
        textContent: 'Switch quickly between saved Pro accounts without revoking sessions.',
      }),
    ]),
    domEl('button', {
      type: 'button',
      className: 'ag-ext-btn',
      textContent: 'Close',
      onClick: function () {
        if (!busy) closeAccountsModal();
      },
    }),
  ]);

  modal.appendChild(header);
  modal.appendChild(body);
  modal.appendChild(footer);
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);

  function renderAccountCard(acc) {
    var isEditing = editingId === acc.id;

    var pills = [
      acc.active ? domEl('span', { className: 'ag-ext-pill', 'data-kind': 'active', textContent: 'Active' }) : null,
      acc.plan ? domEl('span', { className: 'ag-ext-pill', 'data-kind': 'plan', textContent: acc.plan }) : null,
      acc.label ? domEl('span', { className: 'ag-ext-pill', textContent: acc.label }) : null,
    ];

    var metaCol = domEl('div', { className: 'ag-ext-meta' }, [
      domEl('div', { className: 'ag-ext-email', textContent: acc.email || acc.id }),
      domEl('div', { className: 'ag-ext-pills' }, pills),
    ]);

    var menuBtn = domEl('button', {
      type: 'button',
      className: 'ag-ext-menu-trigger',
      'data-testid': 'ag-ext-account-menu-btn',
      'data-account-id': acc.id,
      'aria-label': 'Account actions',
      disabled: busy,
      onClick: function (ev) {
        if (ev && typeof ev.stopPropagation === 'function') {
          ev.stopPropagation();
        }
        var items = [];
        if (!acc.active) {
          items.push({
            label: 'Switch',
            kind: 'primary',
            testId: 'ag-ext-switch-btn',
            disabled: busy,
            onClick: function () {
              busy = true;
              bannerMsg = 'Switching to ' + (acc.email || 'selected account') + ' and restarting core...';
              bannerKind = 'success';
              render();
              var res = switchAccount(acc.id);
              if (!res || !res.ok) {
                busy = false;
                bannerMsg = (res && res.error) || 'Failed to switch account.';
                bannerKind = 'error';
                render();
              } else if (typeof _mountRefreshHook === 'function') {
                _mountRefreshHook();
              }
            },
          });
        }
        items.push({
          label: 'Label',
          testId: 'ag-ext-rename-btn',
          disabled: busy,
          onClick: function () {
            editingId = isEditing ? null : acc.id;
            render();
          },
        });
        if (!acc.active) {
          items.push({
            label: 'Remove',
            confirmLabel: 'Confirm Remove',
            kind: 'danger',
            testId: 'ag-ext-remove-btn',
            disabled: busy,
            onClick: function () {
              var res = removeSavedAccount(acc.id);
              if (res && res.ok) {
                bannerMsg = 'Removed saved account ' + (acc.email || '');
                bannerKind = 'success';
                if (typeof _mountRefreshHook === 'function') _mountRefreshHook();
              } else {
                bannerMsg = (res && res.error) || 'Failed to remove account.';
                bannerKind = 'error';
              }
              render();
            },
          });
        }
        openActionMenu(menuBtn, items, body);
      },
    }, [makeDotsIcon()]);

    var cardChildren = [
      domEl('div', { className: 'ag-ext-row-nowrap' }, [
        metaCol,
        menuBtn,
      ]),
    ];

    if (isEditing) {
      var labelInput = domEl('input', {
        type: 'text',
        className: 'ag-ext-input',
        value: acc.label || '',
        placeholder: 'Optional label (e.g. Pro #1, Work)',
        maxlength: '40',
      });
      cardChildren.push(domEl('div', { className: 'ag-ext-row' }, [
        labelInput,
        domEl('div', { className: 'ag-ext-actions' }, [
          domEl('button', {
            type: 'button',
            className: 'ag-ext-btn',
            textContent: 'Cancel',
            onClick: function () {
              editingId = null;
              render();
            },
          }),
          domEl('button', {
            type: 'button',
            className: 'ag-ext-btn ag-ext-btn-primary',
            textContent: 'Save Label',
            onClick: function () {
              var res = updateAccountMeta(acc.id, labelInput.value, null);
              editingId = null;
              if (res && res.ok) {
                bannerMsg = 'Updated label.';
                bannerKind = 'success';
              } else {
                bannerMsg = (res && res.error) || 'Could not update label.';
                bannerKind = 'error';
              }
              render();
            },
          }),
        ]),
      ]));
    }

    body.appendChild(domEl('div', { className: 'ag-ext-card' }, cardChildren));
  }

  function render() {
    closeActionMenu();
    clearChildren(body);
    clearChildren(footer);

    var state = listAccounts();
    if (!state.ok && !bannerMsg) {
      bannerMsg = state.error || 'Could not load saved accounts.';
      bannerKind = 'error';
    }

    if (bannerMsg) {
      body.appendChild(domEl('div', {
        className: 'ag-ext-banner',
        'data-kind': bannerKind,
        textContent: bannerMsg,
      }));
    }

    var accounts = Array.isArray(state.accounts) ? state.accounts : [];
    if (accounts.length === 0) {
      body.appendChild(domEl('div', { className: 'ag-ext-card' }, [
        domEl('div', {
          className: 'ag-ext-email',
          textContent: state.signedIn ? (state.activeEmail || 'Signed in') : 'No saved accounts yet',
        }),
        domEl('div', {
          className: 'ag-ext-sub',
          textContent: 'Sign in with your Google accounts using "+ Add Google Account" below to keep multiple Pro sessions ready for fast switching.',
        }),
      ]));
    } else {
      for (var i = 0; i < accounts.length; i++) {
        renderAccountCard(accounts[i]);
      }
    }

    footer.appendChild(domEl('button', {
      type: 'button',
      className: 'ag-ext-btn ag-ext-btn-primary',
      'data-testid': 'ag-ext-add-account-btn',
      disabled: busy,
      textContent: '+ Add Google Account',
      onClick: function () {
        busy = true;
        bannerMsg = 'Saving current account to vault and opening Google Sign-In...';
        bannerKind = 'success';
        render();
        var res = addNewAccount();
        if (!res || !res.ok) {
          busy = false;
          bannerMsg = (res && res.error) || 'Failed to start new account sign-in.';
          bannerKind = 'error';
          render();
        } else if (typeof _mountRefreshHook === 'function') {
          _mountRefreshHook();
        }
      },
    }));

    footer.appendChild(domEl('span', {
      className: 'ag-ext-sub',
      textContent: accounts.length + ' saved account' + (accounts.length === 1 ? '' : 's'),
    }));
  }

  render();
}

/**
 * patches/account_mcp_manager/mcp-modal.js
 * Custom MCP Server Manager modal (Local stdio, Remote serverUrl + headers, Raw mcp_config.json).
 */
var MCP_BACKDROP_ID = 'ag-ext-mcp-backdrop';

function splitCommandArgs(str) {
  var trimmed = String(str || '').trim();
  if (!trimmed) return [];
  if (trimmed.charAt(0) === '[' && trimmed.charAt(trimmed.length - 1) === ']') {
    try {
      var parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map(function (item) { return String(item); });
      }
    } catch (e) {}
  }
  var lines = trimmed.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
  if (lines.length > 1) {
    return lines;
  }
  var out = [];
  var cur = '';
  var quote = null;
  for (var i = 0; i < trimmed.length; i++) {
    var ch = trimmed.charAt(i);
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else if (ch === '\\' && i + 1 < trimmed.length && (trimmed.charAt(i + 1) === quote || trimmed.charAt(i + 1) === '\\')) {
        i++;
        cur += trimmed.charAt(i);
      } else {
        cur += ch;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (cur.length > 0) {
        out.push(cur);
        cur = '';
      }
    } else {
      cur += ch;
    }
  }
  if (cur.length > 0) out.push(cur);
  return out;
}

function parseKeyValueLines(str, colonPreferred) {
  var obj = {};
  var lines = String(str || '').split(/\r?\n/);
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (!line || line.charAt(0) === '#') continue;
    var sepIdx = -1;
    if (colonPreferred) {
      sepIdx = line.indexOf(':');
      if (sepIdx === -1) sepIdx = line.indexOf('=');
    } else {
      sepIdx = line.indexOf('=');
    }
    if (sepIdx <= 0) {
      return {
        error: 'Invalid line #' + (i + 1) + ' ("' + line + '"). Expected ' + (colonPreferred ? 'Header: Value' : 'KEY=VALUE') + '.',
      };
    }
    var k = line.slice(0, sepIdx).trim();
    var v = line.slice(sepIdx + 1).trim();
    if (!k) {
      return { error: 'Empty key on line #' + (i + 1) };
    }
    obj[k] = v;
  }
  return { obj: obj };
}

function formatKeyValueLines(obj, sep) {
  if (!obj || typeof obj !== 'object') return '';
  var keys = Object.keys(obj);
  var out = [];
  for (var i = 0; i < keys.length; i++) {
    out.push(keys[i] + sep + String(obj[keys[i]]));
  }
  return out.join('\n');
}

function closeMcpModal() {
  closeActionMenu();
  if (typeof document === 'undefined') return;
  var existing = document.getElementById(MCP_BACKDROP_ID);
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }
}

function openMcpModal(initialTab) {
  if (typeof document === 'undefined' || !document.body) return;
  ensureStyles();
  closeMcpModal();

  var activeTab = (initialTab === 'remote' || initialTab === 'raw') ? initialTab : 'local';
  var bannerMsg = '';
  var bannerKind = 'info';
  var busy = false;
  var editingOriginalName = null;

  var localState = { name: '', command: 'npx', args: '', env: '' };
  var remoteState = { name: '', url: '', headers: '' };
  var rawDraft = '';

  var readRes = readMcpConfig();
  var configData = (readRes && readRes.ok && readRes.config && typeof readRes.config === 'object')
    ? readRes.config
    : { mcpServers: {} };
  if (!configData.mcpServers || typeof configData.mcpServers !== 'object') {
    configData.mcpServers = {};
  }
  var configPath = (readRes && readRes.path) || '~/.gemini/config/mcp_config.json';
  rawDraft = JSON.stringify(configData, null, 2);
  if (readRes && !readRes.ok) {
    bannerMsg = readRes.error || 'Could not load mcp_config.json';
    bannerKind = 'error';
  }

  var backdrop = domEl('div', {
    id: MCP_BACKDROP_ID,
    className: 'ag-ext-backdrop',
    'data-testid': 'ag-ext-mcp-modal',
    onClick: function (ev) {
      if (!busy && ev && ev.target === backdrop) {
        closeMcpModal();
      }
    },
  });

  var modal = domEl('div', { className: 'ag-ext-modal' });
  var body = domEl('div', { className: 'ag-ext-modal-body' });
  var footer = domEl('div', { className: 'ag-ext-modal-footer' });

  var header = domEl('div', { className: 'ag-ext-modal-header' }, [
    domEl('div', null, [
      domEl('h3', { className: 'ag-ext-modal-title', textContent: 'Custom MCP Servers' }),
      domEl('p', {
        className: 'ag-ext-modal-sub',
        textContent: 'Configure local stdio, remote HTTP/SSE, or raw mcp_config.json.',
      }),
    ]),
    domEl('button', {
      type: 'button',
      className: 'ag-ext-btn',
      textContent: 'Close',
      onClick: function () {
        if (!busy) closeMcpModal();
      },
    }),
  ]);

  modal.appendChild(header);
  modal.appendChild(body);
  modal.appendChild(footer);
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);

  function reloadFromDisk() {
    var latest = readMcpConfig();
    if (latest && latest.ok && latest.config) {
      configData = latest.config;
      if (!configData.mcpServers || typeof configData.mcpServers !== 'object') {
        configData.mcpServers = {};
      }
      if (latest.path) configPath = latest.path;
      rawDraft = JSON.stringify(configData, null, 2);
    }
  }

  function persistConfig(nextConfig, serverName) {
    busy = true;
    bannerMsg = 'Saving mcp_config.json and refreshing MCP servers...';
    bannerKind = 'info';
    render();

    var saveRes = saveMcpConfig(JSON.stringify(nextConfig, null, 2));
    if (!saveRes || !saveRes.ok) {
      busy = false;
      bannerMsg = (saveRes && saveRes.error) || 'Failed to save mcp_config.json';
      bannerKind = 'error';
      render();
      return;
    }

    reloadFromDisk();
    refreshMcpServers(serverName).then(function (refRes) {
      busy = false;
      if (refRes && refRes.ok) {
        bannerMsg = serverName
          ? 'Saved "' + serverName + '" and refreshed MCP servers.'
          : 'Saved mcp_config.json and refreshed MCP servers.';
        bannerKind = 'success';
      } else {
        bannerMsg = 'Saved to disk, but live MCP refresh reported: ' + ((refRes && refRes.error) || 'not ready');
        bannerKind = 'success';
      }
      render();
    });
  }

  function populateEdit(serverName, entry) {
    editingOriginalName = serverName;
    if (entry && entry.serverUrl) {
      activeTab = 'remote';
      remoteState = {
        name: serverName,
        url: String(entry.serverUrl || ''),
        headers: formatKeyValueLines(entry.headers, ': '),
      };
    } else {
      activeTab = 'local';
      var args = Array.isArray(entry && entry.args) ? entry.args : [];
      localState = {
        name: serverName,
        command: String((entry && entry.command) || ''),
        args: args.length > 1 ? args.join('\n') : args.join(' '),
        env: formatKeyValueLines(entry && entry.env, '='),
      };
    }
    bannerMsg = 'Editing "' + serverName + '". Save to update.';
    bannerKind = 'info';
    render();
  }

  function renderServerRow(servers, name, listWrap) {
    var entry = servers[name] || {};
    var isRemote = Boolean(entry.serverUrl);
    var isDisabled = Boolean(entry.disabled);
    var preview = isRemote
      ? String(entry.serverUrl || '')
      : [entry.command || ''].concat(Array.isArray(entry.args) ? entry.args : []).join(' ').trim();

    var menuBtn = domEl('button', {
      type: 'button',
      className: 'ag-ext-menu-trigger',
      'data-testid': 'ag-ext-mcp-menu-btn',
      'data-server-name': name,
      'aria-label': 'Server actions',
      disabled: busy,
      onClick: function (ev) {
        if (ev && typeof ev.stopPropagation === 'function') {
          ev.stopPropagation();
        }
        var items = [
          {
            label: isDisabled ? 'Enable' : 'Disable',
            testId: 'ag-ext-mcp-toggle',
            disabled: busy,
            onClick: function () {
              var cloned = JSON.parse(JSON.stringify(configData));
              if (cloned.mcpServers && cloned.mcpServers[name]) {
                if (isDisabled) delete cloned.mcpServers[name].disabled;
                else cloned.mcpServers[name].disabled = true;
                persistConfig(cloned, name);
              }
            },
          },
          {
            label: 'Edit',
            testId: 'ag-ext-mcp-edit',
            disabled: busy,
            onClick: function () {
              populateEdit(name, entry);
            },
          },
          {
            label: 'Delete',
            confirmLabel: 'Confirm Delete',
            kind: 'danger',
            testId: 'ag-ext-mcp-delete',
            disabled: busy,
            onClick: function () {
              var cloned = JSON.parse(JSON.stringify(configData));
              if (cloned.mcpServers) delete cloned.mcpServers[name];
              if (editingOriginalName === name) editingOriginalName = null;
              persistConfig(cloned, name);
            },
          },
        ];
        openActionMenu(menuBtn, items, body);
      },
    }, [makeDotsIcon()]);

    var row = domEl('div', {
      className: 'ag-ext-row-nowrap',
      style: 'padding-top:6px;border-top:1px solid var(--ag-ext-border);',
    }, [
      domEl('div', { className: 'ag-ext-meta' }, [
        domEl('div', { className: 'ag-ext-email', textContent: name }),
        domEl('div', { className: 'ag-ext-pills' }, [
          domEl('span', { className: 'ag-ext-pill', textContent: isRemote ? 'Remote' : 'Local' }),
          isDisabled ? domEl('span', { className: 'ag-ext-pill', textContent: 'Disabled' }) : null,
        ]),
        preview ? domEl('div', { className: 'ag-ext-sub', textContent: preview }) : null,
      ]),
      menuBtn,
    ]);
    listWrap.appendChild(row);
  }

  function renderServerList() {
    var servers = (configData && configData.mcpServers) || {};
    var names = Object.keys(servers);
    if (names.length === 0) return;

    var listWrap = domEl('div', { className: 'ag-ext-card' }, [
      domEl('div', { className: 'ag-ext-label', textContent: 'Configured Custom Servers (' + names.length + ')' }),
    ]);

    for (var i = 0; i < names.length; i++) {
      renderServerRow(servers, names[i], listWrap);
    }
    body.appendChild(listWrap);
  }

  function render() {
    closeActionMenu();
    clearChildren(body);
    clearChildren(footer);

    body.appendChild(domEl('div', { className: 'ag-ext-tabs' }, [
      domEl('button', {
        type: 'button',
        className: 'ag-ext-tab',
        'data-active': activeTab === 'local' ? '1' : '0',
        'data-testid': 'ag-ext-mcp-tab-local',
        textContent: 'Local (stdio)',
        onClick: function () { activeTab = 'local'; render(); },
      }),
      domEl('button', {
        type: 'button',
        className: 'ag-ext-tab',
        'data-active': activeTab === 'remote' ? '1' : '0',
        'data-testid': 'ag-ext-mcp-tab-remote',
        textContent: 'Remote (URL)',
        onClick: function () { activeTab = 'remote'; render(); },
      }),
      domEl('button', {
        type: 'button',
        className: 'ag-ext-tab',
        'data-active': activeTab === 'raw' ? '1' : '0',
        'data-testid': 'ag-ext-mcp-tab-raw',
        textContent: 'Raw JSON',
        onClick: function () { activeTab = 'raw'; render(); },
      }),
    ]));

    if (bannerMsg) {
      body.appendChild(domEl('div', {
        className: 'ag-ext-banner',
        'data-kind': bannerKind,
        textContent: bannerMsg,
      }));
    }

    if (activeTab !== 'raw') {
      renderServerList();
    }

    if (activeTab === 'local') {
      var nameIn = domEl('input', {
        type: 'text',
        className: 'ag-ext-input',
        'data-testid': 'ag-ext-mcp-name',
        placeholder: 'e.g. filesystem',
        value: localState.name,
        onInput: function () { localState.name = nameIn.value; },
      });
      var cmdIn = domEl('input', {
        type: 'text',
        className: 'ag-ext-input',
        'data-testid': 'ag-ext-mcp-cmd',
        placeholder: 'e.g. npx',
        value: localState.command,
        onInput: function () { localState.command = cmdIn.value; },
      });
      var argsIn = domEl('textarea', {
        className: 'ag-ext-textarea',
        'data-testid': 'ag-ext-mcp-args',
        placeholder: '-y @modelcontextprotocol/server-filesystem /storage/emulated/0\n(or one argument per line)',
        value: localState.args,
        onInput: function () { localState.args = argsIn.value; },
      });
      argsIn.value = localState.args;
      var envIn = domEl('textarea', {
        className: 'ag-ext-textarea',
        'data-testid': 'ag-ext-mcp-env',
        placeholder: 'API_KEY=your_value\nANOTHER_VAR=value',
        value: localState.env,
        onInput: function () { localState.env = envIn.value; },
      });
      envIn.value = localState.env;

      var cmdChips = ['npx', 'node', 'python', 'uvx'].map(function (c) {
        return domEl('button', {
          type: 'button',
          className: 'ag-ext-chip',
          textContent: c,
          onClick: function () {
            localState.command = c;
            cmdIn.value = c;
          },
        });
      });

      body.appendChild(domEl('div', { className: 'ag-ext-card' }, [
        domEl('div', { className: 'ag-ext-field' }, [
          domEl('label', { className: 'ag-ext-label', textContent: 'Server Name' }),
          nameIn,
        ]),
        domEl('div', { className: 'ag-ext-field' }, [
          domEl('label', { className: 'ag-ext-label', textContent: 'Command' }),
          cmdIn,
          domEl('div', { className: 'ag-ext-chips' }, cmdChips),
        ]),
        domEl('div', { className: 'ag-ext-field' }, [
          domEl('label', { className: 'ag-ext-label', textContent: 'Arguments' }),
          argsIn,
        ]),
        domEl('div', { className: 'ag-ext-field' }, [
          domEl('label', { className: 'ag-ext-label', textContent: 'Environment Variables (optional)' }),
          envIn,
        ]),
      ]));

      footer.appendChild(domEl('button', {
        type: 'button',
        className: 'ag-ext-btn ag-ext-btn-primary',
        'data-testid': 'ag-ext-mcp-save-local',
        disabled: busy,
        textContent: 'Save & Connect',
        onClick: function () {
          localState.name = String(nameIn.value || '');
          localState.command = String(cmdIn.value || '');
          localState.args = String(argsIn.value || '');
          localState.env = String(envIn.value || '');
          var sName = localState.name.trim();
          var sCmd = localState.command.trim();
          if (!sName) {
            bannerMsg = 'Server Name is required.';
            bannerKind = 'error';
            render();
            return;
          }
          if (!sCmd) {
            bannerMsg = 'Command is required for Local MCP servers.';
            bannerKind = 'error';
            render();
            return;
          }
          var envParsed = parseKeyValueLines(envIn.value, false);
          if (envParsed.error) {
            bannerMsg = envParsed.error;
            bannerKind = 'error';
            render();
            return;
          }
          var next = JSON.parse(JSON.stringify(configData));
          if (!next.mcpServers || typeof next.mcpServers !== 'object') next.mcpServers = {};
          var preserved = (editingOriginalName && next.mcpServers[editingOriginalName]) || next.mcpServers[sName] || {};
          if (editingOriginalName && editingOriginalName !== sName) {
            delete next.mcpServers[editingOriginalName];
          }
          var entry = { command: sCmd };
          var parsedArgs = splitCommandArgs(argsIn.value);
          if (parsedArgs.length > 0) entry.args = parsedArgs;
          if (Object.keys(envParsed.obj).length > 0) entry.env = envParsed.obj;
          if (Array.isArray(preserved.disabledTools) && preserved.disabledTools.length > 0) {
            entry.disabledTools = preserved.disabledTools;
          }
          if (preserved.disabled) entry.disabled = true;
          next.mcpServers[sName] = entry;
          editingOriginalName = sName;
          persistConfig(next, sName);
        },
      }));
    } else if (activeTab === 'remote') {
      var rNameIn = domEl('input', {
        type: 'text',
        className: 'ag-ext-input',
        'data-testid': 'ag-ext-mcp-remote-name',
        placeholder: 'e.g. context7',
        value: remoteState.name,
        onInput: function () { remoteState.name = rNameIn.value; },
      });
      var rUrlIn = domEl('input', {
        type: 'url',
        className: 'ag-ext-input',
        'data-testid': 'ag-ext-mcp-url',
        placeholder: 'https://mcp.example.com/mcp',
        value: remoteState.url,
        onInput: function () { remoteState.url = rUrlIn.value; },
      });
      var rHeadIn = domEl('textarea', {
        className: 'ag-ext-textarea',
        'data-testid': 'ag-ext-mcp-headers',
        placeholder: 'Authorization: Bearer your_token\nX-Custom-Header: value',
        value: remoteState.headers,
        onInput: function () { remoteState.headers = rHeadIn.value; },
      });
      rHeadIn.value = remoteState.headers;

      body.appendChild(domEl('div', { className: 'ag-ext-card' }, [
        domEl('div', { className: 'ag-ext-field' }, [
          domEl('label', { className: 'ag-ext-label', textContent: 'Server Name' }),
          rNameIn,
        ]),
        domEl('div', { className: 'ag-ext-field' }, [
          domEl('label', { className: 'ag-ext-label', textContent: 'Server URL (HTTP / SSE)' }),
          rUrlIn,
        ]),
        domEl('div', { className: 'ag-ext-field' }, [
          domEl('label', { className: 'ag-ext-label', textContent: 'HTTP Headers (optional)' }),
          rHeadIn,
        ]),
      ]));

      footer.appendChild(domEl('button', {
        type: 'button',
        className: 'ag-ext-btn ag-ext-btn-primary',
        'data-testid': 'ag-ext-mcp-save-remote',
        disabled: busy,
        textContent: 'Save & Connect',
        onClick: function () {
          remoteState.name = String(rNameIn.value || '');
          remoteState.url = String(rUrlIn.value || '');
          remoteState.headers = String(rHeadIn.value || '');
          var sName = remoteState.name.trim();
          var sUrl = remoteState.url.trim();
          if (!sName) {
            bannerMsg = 'Server Name is required.';
            bannerKind = 'error';
            render();
            return;
          }
          if (!/^https?:\/\/\S+/i.test(sUrl)) {
            bannerMsg = 'Server URL must start with http:// or https://';
            bannerKind = 'error';
            render();
            return;
          }
          var headParsed = parseKeyValueLines(rHeadIn.value, true);
          if (headParsed.error) {
            bannerMsg = headParsed.error;
            bannerKind = 'error';
            render();
            return;
          }
          var next = JSON.parse(JSON.stringify(configData));
          if (!next.mcpServers || typeof next.mcpServers !== 'object') next.mcpServers = {};
          var preserved = (editingOriginalName && next.mcpServers[editingOriginalName]) || next.mcpServers[sName] || {};
          if (editingOriginalName && editingOriginalName !== sName) {
            delete next.mcpServers[editingOriginalName];
          }
          var entry = { serverUrl: sUrl };
          if (Object.keys(headParsed.obj).length > 0) entry.headers = headParsed.obj;
          if (Array.isArray(preserved.disabledTools) && preserved.disabledTools.length > 0) {
            entry.disabledTools = preserved.disabledTools;
          }
          if (preserved.disabled) entry.disabled = true;
          next.mcpServers[sName] = entry;
          editingOriginalName = sName;
          persistConfig(next, sName);
        },
      }));
    } else {
      var rawBox = domEl('textarea', {
        className: 'ag-ext-textarea',
        'data-testid': 'ag-ext-mcp-raw',
        style: 'min-height: 220px;',
        value: rawDraft,
        onInput: function () { rawDraft = rawBox.value; },
      });
      rawBox.value = rawDraft;

      body.appendChild(domEl('div', { className: 'ag-ext-sub', textContent: 'File: ' + configPath }));
      body.appendChild(rawBox);

      footer.appendChild(domEl('div', { className: 'ag-ext-actions' }, [
        domEl('button', {
          type: 'button',
          className: 'ag-ext-btn',
          disabled: busy,
          textContent: 'Format JSON',
          onClick: function () {
            rawDraft = rawBox.value;
            try {
              var parsed = JSON.parse(rawBox.value);
              rawDraft = JSON.stringify(parsed, null, 2);
              rawBox.value = rawDraft;
              bannerMsg = '';
              render();
            } catch (e) {
              bannerMsg = 'Invalid JSON: ' + (e && e.message ? e.message : String(e));
              bannerKind = 'error';
              render();
            }
          },
        }),
        domEl('button', {
          type: 'button',
          className: 'ag-ext-btn ag-ext-btn-primary',
          'data-testid': 'ag-ext-mcp-save-raw',
          disabled: busy,
          textContent: 'Save & Refresh MCP',
          onClick: function () {
            rawDraft = rawBox.value;
            try {
              var parsed = JSON.parse(rawBox.value);
              if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                bannerMsg = 'Root JSON value must be an object.';
                bannerKind = 'error';
                render();
                return;
              }
              if (!parsed.mcpServers) parsed.mcpServers = {};
              rawDraft = JSON.stringify(parsed, null, 2);
              persistConfig(parsed, '');
            } catch (e) {
              bannerMsg = 'Invalid JSON: ' + (e && e.message ? e.message : String(e));
              bannerKind = 'error';
              render();
            }
          },
        }),
      ]));
    }

    footer.appendChild(domEl('span', {
      className: 'ag-ext-sub',
      textContent: Object.keys((configData && configData.mcpServers) || {}).length + ' server(s)',
    }));
  }

  render();
}

/**
 * patches/account_mcp_manager/mount.js
 * Mounts Account Switcher & Custom MCP controls cleanly into Antigravity Web UI.
 */
var HEADER_BTN_ID = 'ag-ext-account-btn';
var SIGNIN_PILL_ID = 'ag-ext-signin-pill';
var SETTINGS_ROW_ID = 'ag-ext-account-settings-row';
var CUSTOM_MCP_BTN_ID = 'ag-ext-custom-mcp-btn';
var ADD_MCP_BANNER_ID = 'ag-ext-add-mcp-banner';

var NATIVE_BTN_SECONDARY = 'agy-button agy-button-sm inline-flex items-center justify-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5 whitespace-nowrap shrink-0';
var NATIVE_BTN_PRIMARY = 'agy-button agy-button-sm inline-flex items-center justify-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-7 text-base rounded-md gap-1.5 px-2.5 whitespace-nowrap shrink-0';

var _mountTimer = null;
var _observer = null;
var _lastPollAt = 0;

function makeAccountIcon() {
  var svgNs = 'http://www.w3.org/2000/svg';
  var svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('width', '15');
  svg.setAttribute('height', '15');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.85');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  var p1 = document.createElementNS(svgNs, 'path');
  p1.setAttribute('d', 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2');
  var c1 = document.createElementNS(svgNs, 'circle');
  c1.setAttribute('cx', '9');
  c1.setAttribute('cy', '7');
  c1.setAttribute('r', '4');
  var p2 = document.createElementNS(svgNs, 'path');
  p2.setAttribute('d', 'M19 8v6');
  var p3 = document.createElementNS(svgNs, 'path');
  p3.setAttribute('d', 'M22 11h-6');
  svg.appendChild(p1);
  svg.appendChild(c1);
  svg.appendChild(p2);
  svg.appendChild(p3);
  return svg;
}

function getLatestAccountsState(force) {
  var now = Date.now();
  if (force || !_cachedAccountsState || now - _lastPollAt > 2000) {
    _lastPollAt = now;
    return listAccounts();
  }
  return _cachedAccountsState;
}

function mountHeaderButton(state) {
  if (typeof document === 'undefined' || !document.querySelector) return;
  var anchor = document.querySelector('#ag-prism-theme-toggle, [data-testid="ag-prism-dock-trigger"]');
  if (!anchor || !anchor.parentNode) return;

  var count = (state && Array.isArray(state.accounts)) ? state.accounts.length : 0;
  var btn = document.getElementById(HEADER_BTN_ID);
  if (!btn) {
    btn = domEl('button', {
      id: HEADER_BTN_ID,
      type: 'button',
      className: 'ag-ext-header-btn',
      'data-testid': 'ag-ext-header-account-btn',
      title: 'Switch or add Google account',
      'aria-label': 'Switch Google account',
      onClick: function () {
        openAccountsModal();
      },
    }, [
      makeAccountIcon(),
      domEl('span', { className: 'ag-ext-badge', style: count > 0 ? '' : 'display:none', textContent: String(count) }),
    ]);
    anchor.parentNode.insertBefore(btn, anchor);
  } else {
    var badge = btn.querySelector('.ag-ext-badge');
    if (badge) {
      badge.textContent = String(count);
      badge.style.display = count > 0 ? '' : 'none';
    }
  }
}

function mountSignInPill(state) {
  if (typeof document === 'undefined' || !document.body) return;
  var count = (state && Array.isArray(state.accounts)) ? state.accounts.length : 0;
  var show = Boolean(state && state.ok && !state.signedIn && count > 0);
  var existing = document.getElementById(SIGNIN_PILL_ID);
  if (!show) {
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    return;
  }
  var labelText = 'Saved Accounts (' + count + ') \u2014 Switch Back';
  if (!existing) {
    existing = domEl('button', {
      id: SIGNIN_PILL_ID,
      type: 'button',
      className: 'ag-ext-signin-pill',
      'data-testid': 'ag-ext-signin-pill',
      textContent: labelText,
      onClick: function () {
        openAccountsModal();
      },
    });
    document.body.appendChild(existing);
  } else if (existing.textContent !== labelText) {
    existing.textContent = labelText;
  }
}

function mountSettingsAccountRow(state) {
  if (typeof document === 'undefined' || !document.querySelectorAll) return;
  var count = (state && Array.isArray(state.accounts)) ? state.accounts.length : 0;
  var subText = 'Switch between saved Google accounts (' + count + ' saved).';
  var existingRow = document.getElementById(SETTINGS_ROW_ID);
  if (existingRow) {
    var subEl = existingRow.querySelector('.ag-ext-settings-desc');
    if (subEl && subEl.textContent !== subText) subEl.textContent = subText;
    return;
  }

  var buttons = document.querySelectorAll('button');
  var anchorParent = null;
  for (var i = 0; i < buttons.length; i++) {
    var b = buttons[i];
    var txt = String(b.textContent || '').trim();
    if (txt !== 'Sign Out' && txt !== 'Sign In' && txt !== 'Signing Out...') {
      continue;
    }
    var borderBox = null;
    var foundSettingsAccount = false;
    var cur = b.parentElement;
    for (var depth = 0; depth < 8 && cur && cur !== document.body && cur !== document.documentElement && cur.id !== 'root'; depth++) {
      var cls = String(cur.className || '');
      if (!borderBox && cls.indexOf('border') !== -1) {
        borderBox = cur;
      }
      if (String(cur.textContent || '').indexOf('Manage your plan, credentials') !== -1) {
        foundSettingsAccount = true;
        break;
      }
      cur = cur.parentElement;
    }
    if (foundSettingsAccount) {
      anchorParent = borderBox || b.parentElement;
      break;
    }
  }
  if (!anchorParent || !anchorParent.parentNode) return;

  var row = domEl('div', {
    id: SETTINGS_ROW_ID,
    className: 'py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center',
    'data-testid': 'ag-ext-account-settings-row',
  }, [
    domEl('div', { className: 'min-w-0 flex-1 flex flex-col gap-0.5' }, [
      domEl('div', { className: 'flex min-w-0 items-center gap-1.5' }, [
        domEl('span', { className: 'min-w-0', textContent: 'Multi-Account Sign-In' }),
      ]),
      domEl('span', {
        className: 'text-sm text-muted-foreground ag-ext-settings-desc',
        textContent: subText,
      }),
    ]),
    domEl('button', {
      type: 'button',
      className: NATIVE_BTN_SECONDARY,
      'data-testid': 'ag-ext-settings-manage-btn',
      textContent: 'Manage',
      onClick: function () {
        openAccountsModal();
      },
    }),
  ]);

  anchorParent.appendChild(row);
}

function mountCustomMcpButtons() {
  if (typeof document === 'undefined' || !document.querySelector) return;

  var addMcpBtn = document.querySelector('[data-testid="add-mcp-button"]');
  if (addMcpBtn && addMcpBtn.parentNode && !document.getElementById(CUSTOM_MCP_BTN_ID)) {
    var customBtn = domEl('button', {
      id: CUSTOM_MCP_BTN_ID,
      type: 'button',
      className: NATIVE_BTN_SECONDARY,
      'data-testid': 'custom-mcp-button',
      textContent: '+ Custom MCP',
      onClick: function () {
        openMcpModal('local');
      },
    });
    if (addMcpBtn.nextSibling) {
      addMcpBtn.parentNode.insertBefore(customBtn, addMcpBtn.nextSibling);
    } else {
      addMcpBtn.parentNode.appendChild(customBtn);
    }
  }

  var addMcpScreen = document.querySelector('[data-testid="add-mcp-screen"]');
  if (addMcpScreen && !document.getElementById(ADD_MCP_BANNER_ID)) {
    var banner = domEl('div', {
      id: ADD_MCP_BANNER_ID,
      className: 'p-3 border-b border-border bg-transparent flex items-center justify-between gap-3 flex-wrap',
      'data-testid': 'add-custom-mcp-banner',
    }, [
      domEl('span', {
        className: 'text-sm text-muted-foreground',
        textContent: 'Configure custom local stdio, remote serverUrl, or raw mcp_config.json.',
      }),
      domEl('button', {
        type: 'button',
        className: NATIVE_BTN_PRIMARY,
        'data-testid': 'add-custom-mcp-banner-button',
        textContent: '+ Custom MCP',
        onClick: function () {
          openMcpModal('local');
        },
      }),
    ]);
    var firstChild = addMcpScreen.firstElementChild;
    if (firstChild && firstChild.nextSibling) {
      addMcpScreen.insertBefore(banner, firstChild.nextSibling);
    } else {
      addMcpScreen.appendChild(banner);
    }
  }
}

function mountAll(forceRefreshAccounts) {
  ensureStyles();
  var state = getLatestAccountsState(Boolean(forceRefreshAccounts));
  mountHeaderButton(state);
  mountSignInPill(state);
  mountSettingsAccountRow(state);
  mountCustomMcpButtons();
}

function scheduleMount() {
  if (_mountTimer) return;
  _mountTimer = setTimeout(function () {
    _mountTimer = null;
    mountAll(false);
  }, 60);
}

_mountRefreshHook = function () {
  mountAll(true);
};

if (typeof window !== 'undefined') {
  window.__agAccountManager = {
    open: openAccountsModal,
    list: listAccounts,
    switchAccount: switchAccount,
    addNewAccount: addNewAccount,
    refreshUi: function () { mountAll(true); },
  };
  window.__agMcpManager = {
    open: openMcpModal,
    read: readMcpConfig,
    save: saveMcpConfig,
    refresh: refreshMcpServers,
  };
}

function bootAccountMcpManager() {
  mountAll(true);
  if (typeof MutationObserver === 'function' && typeof document !== 'undefined' && document.documentElement) {
    if (_observer) _observer.disconnect();
    _observer = new MutationObserver(scheduleMount);
    _observer.observe(document.documentElement, { childList: true, subtree: true });
  }
  if (typeof setTimeout === 'function') {
    setTimeout(function () { mountAll(true); }, 350);
    setTimeout(function () {
      syncActivePlanFromServer().then(function () {
        mountAll(true);
      });
    }, 1800);
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading' && typeof document.addEventListener === 'function') {
    document.addEventListener('DOMContentLoaded', bootAccountMcpManager, { once: true });
  } else {
    bootAccountMcpManager();
  }
}


})();
