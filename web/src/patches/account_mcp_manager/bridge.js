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
