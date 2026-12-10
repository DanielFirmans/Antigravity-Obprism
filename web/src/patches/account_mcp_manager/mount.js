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
