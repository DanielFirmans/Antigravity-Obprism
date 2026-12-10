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
