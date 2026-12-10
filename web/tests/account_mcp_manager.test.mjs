import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_DIR = path.resolve(__dirname, '..');
const BUNDLE_PATH = path.join(WEB_DIR, 'generated', 'patches', 'account_mcp_manager.js');
const BRIDGE_TOKEN = 'test_native_token_0123456789abcdef';

function splitTopLevelSelectors(selList) {
  return String(selList || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function matchSimpleSelector(node, simple) {
  if (!node || node.nodeType !== 1) return false;
  let rest = String(simple || '').trim();
  if (!rest || rest === '*') return Boolean(rest);
  const tagMatch = rest.match(/^[a-zA-Z0-9_-]+/);
  if (tagMatch) {
    if (node.tagName !== tagMatch[0].toUpperCase()) return false;
    rest = rest.slice(tagMatch[0].length);
  }
  for (const idMatch of rest.matchAll(/#([a-zA-Z0-9_-]+)/g)) {
    if (node.id !== idMatch[1]) return false;
  }
  for (const clsMatch of rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
    if (!node.classList.contains(clsMatch[1])) return false;
  }
  for (const attrMatch of rest.matchAll(/\[([^\]=~*^$|]+)(?:([*^$~|]?=)(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g)) {
    const attrName = attrMatch[1].trim();
    const op = attrMatch[2] || '';
    const expected = attrMatch[3] ?? attrMatch[4] ?? attrMatch[5];
    if (!node.hasAttribute(attrName)) return false;
    if (op) {
      const actual = String(node.getAttribute(attrName) || '');
      if (op === '=' && actual !== String(expected || '')) return false;
      if (op === '*=' && !actual.includes(String(expected || ''))) return false;
    }
  }
  return true;
}

function matchesSelector(node, selList) {
  if (!node || node.nodeType !== 1) return false;
  for (const raw of splitTopLevelSelectors(selList)) {
    const parts = raw.trim().split(/\s+/);
    let idx = parts.length - 1;
    let cur = node;
    let ok = true;
    while (idx >= 0) {
      if (idx === parts.length - 1) {
        if (!matchSimpleSelector(cur, parts[idx])) {
          ok = false;
          break;
        }
        cur = cur.parentElement;
      } else {
        while (cur && !matchSimpleSelector(cur, parts[idx])) {
          cur = cur.parentElement;
        }
        if (!cur) {
          ok = false;
          break;
        }
        cur = cur.parentElement;
      }
      idx--;
    }
    if (ok) return true;
  }
  return false;
}

function createSandbox({ signedIn = true } = {}) {
  const timeouts = new Set();
  const fetchCalls = [];
  const bridgeCalls = {
    switchAccount: [],
    addNewAccount: [],
    removeSavedAccount: [],
    updateSavedAccountMeta: [],
    saveMcpConfig: [],
  };

  let accountsState = {
    ok: true,
    signedIn,
    activeId: signedIn ? '1111111111111111' : '',
    activeEmail: signedIn ? 'pro1@gmail.com' : '',
    accounts: [
      { id: '1111111111111111', email: 'pro1@gmail.com', label: '', plan: 'Google AI Pro', active: signedIn, updatedAt: 200 },
      { id: '2222222222222222', email: 'pro2@gmail.com', label: 'Backup Pro', plan: 'Google AI Pro', active: false, updatedAt: 100 },
    ],
  };

  let mcpConfig = { mcpServers: {} };

  const doc = {
    readyState: 'complete',
    documentElement: null,
    head: null,
    body: null,
    createElement(tag) {
      return makeElement(tag, 1);
    },
    createElementNS(_ns, tag) {
      return makeElement(tag, 1);
    },
    createTextNode(text) {
      return {
        nodeType: 3,
        textContent: String(text ?? ''),
        parentNode: null,
        parentElement: null,
        remove() {
          this.parentNode?.removeChild(this);
        },
      };
    },
    getElementById(id) {
      return doc.documentElement.querySelector('#' + id);
    },
    querySelector(sel) {
      return doc.documentElement.querySelector(sel);
    },
    querySelectorAll(sel) {
      return doc.documentElement.querySelectorAll(sel);
    },
    addEventListener() {},
    removeEventListener() {},
  };

  function makeElement(tag, nodeType = 1) {
    const attrs = new Map();
    const listeners = new Map();
    let idVal = '';
    let classVal = '';
    let textVal = '';
    let valueVal = '';

    const el = {
      nodeType,
      tagName: String(tag).toUpperCase(),
      nodeName: String(tag).toUpperCase(),
      parentNode: null,
      parentElement: null,
      childNodes: [],
      disabled: false,
      style: { display: '' },
      get id() {
        return idVal;
      },
      set id(v) {
        idVal = String(v ?? '');
        attrs.set('id', idVal);
      },
      get className() {
        return classVal;
      },
      set className(v) {
        classVal = String(v ?? '');
        attrs.set('class', classVal);
      },
      get value() {
        return valueVal;
      },
      set value(v) {
        valueVal = String(v ?? '');
        attrs.set('value', valueVal);
      },
      classList: {
        contains(c) {
          return classVal.split(/\s+/).filter(Boolean).includes(c);
        },
      },
      get children() {
        return el.childNodes.filter((n) => n.nodeType === 1);
      },
      get firstChild() {
        return el.childNodes[0] || null;
      },
      get firstElementChild() {
        return el.children[0] || null;
      },
      get nextSibling() {
        if (!el.parentNode) return null;
        const i = el.parentNode.childNodes.indexOf(el);
        return i >= 0 ? el.parentNode.childNodes[i + 1] || null : null;
      },
      get previousSibling() {
        if (!el.parentNode) return null;
        const i = el.parentNode.childNodes.indexOf(el);
        return i > 0 ? el.parentNode.childNodes[i - 1] || null : null;
      },
      get nextElementSibling() {
        if (!el.parentNode) return null;
        const ch = el.parentNode.children;
        const i = ch.indexOf(el);
        return i >= 0 ? ch[i + 1] || null : null;
      },
      get textContent() {
        if (el.childNodes.length === 0) return textVal;
        return textVal + el.childNodes.map((c) => c.textContent || '').join('');
      },
      set textContent(v) {
        textVal = String(v ?? '');
        el.childNodes.length = 0;
      },
      setAttribute(k, v) {
        const name = String(k);
        const val = String(v);
        attrs.set(name, val);
        if (name === 'id') idVal = val;
        else if (name === 'class') classVal = val;
        else if (name === 'value') valueVal = val;
        else if (name === 'disabled') el.disabled = true;
      },
      removeAttribute(k) {
        const name = String(k);
        attrs.delete(name);
        if (name === 'disabled') el.disabled = false;
      },
      getAttribute(k) {
        if (k === 'id' && idVal) return idVal;
        if (k === 'class' && classVal) return classVal;
        return attrs.has(k) ? attrs.get(k) : null;
      },
      hasAttribute(k) {
        if (k === 'id' && idVal) return true;
        if (k === 'class' && classVal) return true;
        return attrs.has(k);
      },
      appendChild(child) {
        if (child.parentNode) child.parentNode.removeChild(child);
        child.parentNode = el;
        child.parentElement = el;
        el.childNodes.push(child);
        return child;
      },
      insertBefore(child, ref) {
        if (!ref) return el.appendChild(child);
        if (child.parentNode) child.parentNode.removeChild(child);
        const idx = el.childNodes.indexOf(ref);
        if (idx < 0) return el.appendChild(child);
        child.parentNode = el;
        child.parentElement = el;
        el.childNodes.splice(idx, 0, child);
        return child;
      },
      removeChild(child) {
        const idx = el.childNodes.indexOf(child);
        if (idx >= 0) {
          el.childNodes.splice(idx, 1);
          child.parentNode = null;
          child.parentElement = null;
        }
        return child;
      },
      querySelector(sel) {
        return el.querySelectorAll(sel)[0] || null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (root) => {
          for (const ch of root.childNodes || []) {
            if (ch.nodeType === 1) {
              if (matchesSelector(ch, sel)) out.push(ch);
              walk(ch);
            }
          }
        };
        walk(el);
        return out;
      },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, new Set());
        listeners.get(ev).add(fn);
      },
      removeEventListener(ev, fn) {
        listeners.get(ev)?.delete(fn);
      },
      contains(target) {
        let cur = target;
        while (cur) {
          if (cur === el) return true;
          cur = cur.parentNode;
        }
        return false;
      },
      getBoundingClientRect() {
        return { left: 260, right: 332, top: 200, bottom: 232, width: 72, height: 32 };
      },
      dispatchEvent(ev) {
        const eObj = typeof ev === 'string' ? { type: ev, target: el, preventDefault() {}, stopPropagation() {} } : ev;
        for (const fn of Array.from(listeners.get(eObj.type) || [])) {
          fn.call(el, eObj);
        }
      },
      click() {
        if (!el.disabled) el.dispatchEvent('click');
      },
    };
    return el;
  }

  doc.documentElement = makeElement('html');
  doc.head = makeElement('head');
  doc.body = makeElement('body');
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  // Header container with Obsidian Prism trigger
  const headerBar = makeElement('div');
  const dockTrigger = makeElement('button');
  dockTrigger.setAttribute('data-testid', 'ag-prism-dock-trigger');
  headerBar.appendChild(dockTrigger);
  doc.body.appendChild(headerBar);

  // Installed MCP section header buttons
  const mcpHeader = makeElement('div');
  const addMcpBtn = makeElement('button');
  addMcpBtn.setAttribute('data-testid', 'add-mcp-button');
  addMcpBtn.textContent = 'Add MCP';
  mcpHeader.appendChild(addMcpBtn);
  doc.body.appendChild(mcpHeader);

  // Add MCP Store screen
  const addMcpScreen = makeElement('div');
  addMcpScreen.setAttribute('data-testid', 'add-mcp-screen');
  const searchBar = makeElement('div');
  addMcpScreen.appendChild(searchBar);
  doc.body.appendChild(addMcpScreen);

  // Welcome screen (must NOT receive Settings Account row)
  const welcomeCard = makeElement('div');
  welcomeCard.className = 'border rounded';
  const welcomeBtn = makeElement('button');
  welcomeBtn.textContent = 'Sign In';
  welcomeCard.appendChild(welcomeBtn);
  doc.body.appendChild(welcomeCard);

  class MockMutationObserver {
    observe() {}
    disconnect() {}
  }

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Boolean,
    Promise,
    Set,
    RegExp,
    document: doc,
    MutationObserver: MockMutationObserver,
    __AG_NATIVE_BRIDGE_TOKEN__: BRIDGE_TOKEN,
    innerWidth: 360,
    innerHeight: 740,
    addEventListener() {},
    removeEventListener() {},
    setTimeout(fn, ms, ...args) {
      const id = setTimeout(() => {
        timeouts.delete(id);
        fn(...args);
      }, ms);
      id.unref?.();
      timeouts.add(id);
      return id;
    },
    clearTimeout(id) {
      timeouts.delete(id);
      clearTimeout(id);
    },
    async fetch(url, opts) {
      fetchCalls.push({ url, opts });
      if (String(url).includes('GetUserStatus')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ userStatus: { userTier: { description: 'Google AI Pro' } } }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    },
    Android: {
      listSavedAccounts(tok) {
        if (tok !== BRIDGE_TOKEN) return JSON.stringify({ ok: false, error: 'unauthorized' });
        return JSON.stringify(accountsState);
      },
      switchAccount(tok, id) {
        if (tok !== BRIDGE_TOKEN) return JSON.stringify({ ok: false, error: 'unauthorized' });
        bridgeCalls.switchAccount.push(id);
        return JSON.stringify({ ok: true, accountId: id, restarting: true });
      },
      addNewAccount(tok) {
        if (tok !== BRIDGE_TOKEN) return JSON.stringify({ ok: false, error: 'unauthorized' });
        bridgeCalls.addNewAccount.push(true);
        return JSON.stringify({ ok: true, restarting: true });
      },
      removeSavedAccount(tok, id) {
        if (tok !== BRIDGE_TOKEN) return JSON.stringify({ ok: false, error: 'unauthorized' });
        bridgeCalls.removeSavedAccount.push(id);
        accountsState.accounts = accountsState.accounts.filter((a) => a.id !== id);
        return JSON.stringify({ ok: true });
      },
      updateSavedAccountMeta(tok, id, label, plan) {
        if (tok !== BRIDGE_TOKEN) return JSON.stringify({ ok: false, error: 'unauthorized' });
        bridgeCalls.updateSavedAccountMeta.push({ id, label, plan });
        const acc = accountsState.accounts.find((a) => a.id === id);
        if (acc && label !== null) acc.label = label;
        if (acc && plan) acc.plan = plan;
        return JSON.stringify({ ok: true });
      },
      readMcpConfig(tok) {
        if (tok !== BRIDGE_TOKEN) return JSON.stringify({ ok: false, error: 'unauthorized' });
        return JSON.stringify({
          ok: true,
          path: '/data/user/0/com.agy/files/.gemini/config/mcp_config.json',
          config: mcpConfig,
          raw: JSON.stringify(mcpConfig, null, 2),
        });
      },
      saveMcpConfig(tok, raw) {
        if (tok !== BRIDGE_TOKEN) return JSON.stringify({ ok: false, error: 'unauthorized' });
        bridgeCalls.saveMcpConfig.push(raw);
        mcpConfig = JSON.parse(raw);
        return JSON.stringify({ ok: true });
      },
    },
  };

  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  const code = fs.readFileSync(BUNDLE_PATH, 'utf8');
  vm.runInContext(code, ctx, { filename: BUNDLE_PATH });

  function cleanup() {
    for (const id of Array.from(timeouts)) {
      clearTimeout(id);
      timeouts.delete(id);
    }
  }

  return {
    sandbox,
    doc,
    welcomeCard,
    mcpHeader,
    addMcpScreen,
    bridgeCalls,
    fetchCalls,
    getMcpConfig: () => mcpConfig,
    setSignedIn(val) {
      accountsState.signedIn = val;
    },
    cleanup,
  };
}

test('account_mcp_manager: mounts header switcher, guards welcome screen, switches/adds/labels accounts', async () => {
  const env = createSandbox({ signedIn: true });
  try {
    const headerBtn = env.doc.querySelector('[data-testid="ag-ext-header-account-btn"]');
    assert.ok(headerBtn, 'header switcher button should mount next to prism dock trigger');
    assert.equal(headerBtn.nextSibling?.getAttribute('data-testid'), 'ag-prism-dock-trigger');

    // Welcome screen must NOT receive Settings Account row
    assert.equal(env.doc.querySelector('[data-testid="ag-ext-account-settings-row"]'), null);

    // Mount genuine Settings -> Account section and re-run refresh
    const settingsRoot = env.doc.createElement('div');
    settingsRoot.textContent = 'Manage your plan, credentials, and general preferences.';
    const card = env.doc.createElement('div');
    card.className = 'border rounded p-4';
    const signOutBtn = env.doc.createElement('button');
    signOutBtn.textContent = 'Sign Out';
    card.appendChild(signOutBtn);
    settingsRoot.appendChild(card);
    env.doc.body.appendChild(settingsRoot);

    env.sandbox.__agAccountManager.refreshUi();
    const settingsRow = card.querySelector('[data-testid="ag-ext-account-settings-row"]');
    assert.ok(settingsRow);
    assert.ok(settingsRow.classList.contains('py-2'), 'Settings Account row must match native py-2 padding');
    assert.ok(settingsRow.classList.contains('px-3'), 'Settings Account row must match native px-3 padding');
    const manageBtn = settingsRow.querySelector('[data-testid="ag-ext-settings-manage-btn"]');
    assert.ok(manageBtn);
    assert.equal(manageBtn.textContent, 'Manage');
    assert.ok(manageBtn.classList.contains('agy-button'), 'Manage button must use native .agy-button class');
    assert.equal(settingsRow.querySelector('[data-testid="ag-ext-settings-add-btn"]'), null);
    assert.equal(env.welcomeCard.querySelector('[data-testid="ag-ext-account-settings-row"]'), null);

    // Open Accounts modal via native Manage button and interact
    manageBtn.click();
    const modal = env.doc.querySelector('[data-testid="ag-ext-accounts-modal"]');
    assert.ok(modal);

    const assertEnabled = (btn, label) => {
      assert.ok(btn, `${label} button should exist`);
      assert.equal(btn.disabled, false, `${label} disabled property must be false`);
      assert.equal(btn.hasAttribute('disabled'), false, `${label} must NOT carry HTML disabled attribute`);
    };

    const addBtnInitial = modal.querySelector('[data-testid="ag-ext-add-account-btn"]');
    assertEnabled(addBtnInitial, '+ Add Google Account');

    const menuBtns = modal.querySelectorAll('[data-testid="ag-ext-account-menu-btn"]');
    assert.equal(menuBtns.length, 2, 'both active and backup cards must show the 3-dot menu button');
    assertEnabled(menuBtns[0], 'Active card menu (⋮)');
    assertEnabled(menuBtns[1], 'Backup card menu (⋮)');

    // Clicking card body outside ⋮ must NOT trigger accidental switchAccount
    const backupCard = menuBtns[1].parentElement.parentElement;
    backupCard.click();
    assert.deepEqual(env.bridgeCalls.switchAccount, []);

    // Active card ⋮ menu shows Label only
    menuBtns[0].click();
    let popover = env.doc.querySelector('[data-testid="ag-ext-popover-menu"]');
    assert.ok(popover, 'clicking active ⋮ should open floating popover menu');
    assertEnabled(popover.querySelector('[data-testid="ag-ext-rename-btn"]'), 'Active menu Label');
    assert.equal(popover.querySelector('[data-testid="ag-ext-switch-btn"]'), null);
    assert.equal(popover.querySelector('[data-testid="ag-ext-remove-btn"]'), null);

    // Backup card ⋮ menu shows Switch, Label, Remove
    menuBtns[1].click();
    popover = env.doc.querySelector('[data-testid="ag-ext-popover-menu"]');
    assert.ok(popover, 'clicking backup ⋮ should open floating popover menu');
    assertEnabled(popover.querySelector('[data-testid="ag-ext-switch-btn"]'), 'Switch');
    const backupRenameBtn = popover.querySelector('[data-testid="ag-ext-rename-btn"]');
    assertEnabled(backupRenameBtn, 'Backup Label');
    assertEnabled(popover.querySelector('[data-testid="ag-ext-remove-btn"]'), 'Remove');

    // Rename backup account via ⋮ -> Label -> inline input + Cancel / Save Label
    backupRenameBtn.click();
    assert.equal(env.doc.querySelector('[data-testid="ag-ext-popover-menu"]'), null, 'menu should close after choosing Label');
    const labelInput = modal.querySelector('input');
    labelInput.value = 'Work Pro';
    assert.ok(modal.querySelectorAll('button').find((b) => b.textContent === 'Cancel'));
    modal.querySelectorAll('button').find((b) => b.textContent === 'Save Label').click();
    assert.equal(env.bridgeCalls.updateSavedAccountMeta.at(-1).label, 'Work Pro');

    // Re-open backup card ⋮ menu -> test 2-step Remove confirm -> then Switch
    modal.querySelectorAll('[data-testid="ag-ext-account-menu-btn"]')[1].click();
    popover = env.doc.querySelector('[data-testid="ag-ext-popover-menu"]');
    const removeBtn = popover.querySelector('[data-testid="ag-ext-remove-btn"]');
    removeBtn.click();
    assert.equal(removeBtn.textContent, 'Confirm Remove');
    assert.equal(env.bridgeCalls.removeSavedAccount.length, 0, 'first Remove tap must only arm confirmation');

    popover.querySelector('[data-testid="ag-ext-switch-btn"]').click();
    assert.equal(env.doc.querySelector('[data-testid="ag-ext-popover-menu"]'), null, 'menu should close after Switch');
    assert.deepEqual(env.bridgeCalls.switchAccount, ['2222222222222222']);

    // Re-open in add-confirm mode and trigger Add Google Account
    env.sandbox.__agAccountManager.open('add-confirm');
    env.doc.querySelector('[data-testid="ag-ext-add-account-btn"]').click();
    assert.equal(env.bridgeCalls.addNewAccount.length, 1);

    // Signed-out state with saved accounts shows bottom pill
    env.setSignedIn(false);
    env.sandbox.__agAccountManager.refreshUi();
    const pill = env.doc.querySelector('[data-testid="ag-ext-signin-pill"]');
    assert.ok(pill);
    assert.match(pill.textContent, /Saved Accounts \(2\)/);
  } finally {
    env.cleanup();
  }
});

test('account_mcp_manager: custom MCP mounts buttons, saves Local stdio, Remote URL, and Raw JSON + refreshes LS', async () => {
  const env = createSandbox({ signedIn: true });
  try {
    const customBtn = env.doc.querySelector('[data-testid="custom-mcp-button"]');
    assert.ok(customBtn, '+ Custom MCP button should mount next to Add MCP button');
    assert.ok(customBtn.classList.contains('agy-button'), '+ Custom MCP must use native .agy-button class');
    assert.ok(customBtn.classList.contains('bg-secondary'), '+ Custom MCP must use native bg-secondary variant');
    assert.equal(customBtn.previousSibling?.getAttribute('data-testid'), 'add-mcp-button');

    const banner = env.doc.querySelector('[data-testid="add-custom-mcp-banner"]');
    assert.ok(banner, '+ Custom MCP banner should mount inside add-mcp-screen');

    customBtn.click();
    const modal = env.doc.querySelector('[data-testid="ag-ext-mcp-modal"]');
    assert.ok(modal);

    // 1. Add Local stdio server
    const saveLocalBtn = modal.querySelector('[data-testid="ag-ext-mcp-save-local"]');
    assert.equal(saveLocalBtn.disabled, false);
    assert.equal(saveLocalBtn.hasAttribute('disabled'), false);
    modal.querySelector('[data-testid="ag-ext-mcp-name"]').value = 'filesystem';
    modal.querySelector('[data-testid="ag-ext-mcp-cmd"]').value = 'npx';
    modal.querySelector('[data-testid="ag-ext-mcp-args"]').value = '-y @modelcontextprotocol/server-filesystem "/storage/emulated/0/My Docs"';
    modal.querySelector('[data-testid="ag-ext-mcp-env"]').value = 'API_KEY=secret=val\nNODE_ENV=production';
    saveLocalBtn.click();

    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(env.getMcpConfig().mcpServers.filesystem, {
      command: 'npx',
      args: ['-y', '@modelcontextprotocol/server-filesystem', '/storage/emulated/0/My Docs'],
      env: { API_KEY: 'secret=val', NODE_ENV: 'production' },
    });
    assert.ok(
      env.fetchCalls.some((c) => c.url.includes('RefreshMcpServers')),
      'must call RefreshMcpServers RPC after saving config'
    );

    // 1b. Verify 3-dot (⋮) menu on configured server row
    const mcpMenuBtn = modal.querySelector('[data-testid="ag-ext-mcp-menu-btn"]');
    assert.ok(mcpMenuBtn, 'MCP server row must render 3-dot menu trigger');
    assert.equal(mcpMenuBtn.disabled, false);
    assert.equal(mcpMenuBtn.hasAttribute('disabled'), false);
    mcpMenuBtn.click();
    const mcpPopover = env.doc.querySelector('[data-testid="ag-ext-popover-menu"]');
    assert.ok(mcpPopover, 'clicking MCP ⋮ should open floating popover menu');
    assert.equal(mcpPopover.querySelector('[data-testid="ag-ext-mcp-toggle"]').textContent, 'Disable');
    const mcpDelBtn = mcpPopover.querySelector('[data-testid="ag-ext-mcp-delete"]');
    mcpDelBtn.click();
    assert.equal(mcpDelBtn.textContent, 'Confirm Delete');
    assert.equal(env.bridgeCalls.saveMcpConfig.length, 1, 'first Delete tap must only arm confirmation');
    mcpPopover.querySelector('[data-testid="ag-ext-mcp-edit"]').click();
    assert.equal(env.doc.querySelector('[data-testid="ag-ext-popover-menu"]'), null);
    assert.equal(modal.querySelector('[data-testid="ag-ext-mcp-name"]').value, 'filesystem');

    // 2. Add Remote HTTP/SSE server
    modal.querySelector('[data-testid="ag-ext-mcp-tab-remote"]').click();
    const saveRemoteBtn = modal.querySelector('[data-testid="ag-ext-mcp-save-remote"]');
    assert.equal(saveRemoteBtn.disabled, false);
    assert.equal(saveRemoteBtn.hasAttribute('disabled'), false);
    modal.querySelector('[data-testid="ag-ext-mcp-remote-name"]').value = 'context7';
    modal.querySelector('[data-testid="ag-ext-mcp-url"]').value = 'https://mcp.context7.com/mcp';
    modal.querySelector('[data-testid="ag-ext-mcp-headers"]').value = 'Authorization: Bearer tok_123';
    saveRemoteBtn.click();

    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(env.getMcpConfig().mcpServers.context7, {
      serverUrl: 'https://mcp.context7.com/mcp',
      headers: { Authorization: 'Bearer tok_123' },
    });

    // 3. Raw JSON validation & save
    modal.querySelector('[data-testid="ag-ext-mcp-tab-raw"]').click();
    const saveRawBtn = modal.querySelector('[data-testid="ag-ext-mcp-save-raw"]');
    assert.equal(saveRawBtn.disabled, false);
    assert.equal(saveRawBtn.hasAttribute('disabled'), false);
    modal.querySelector('[data-testid="ag-ext-mcp-raw"]').value = '{not valid json';
    saveRawBtn.click();
    assert.equal(env.bridgeCalls.saveMcpConfig.length, 2, 'invalid raw JSON must not call saveMcpConfig');

    modal.querySelector('[data-testid="ag-ext-mcp-raw"]').value = JSON.stringify({
      mcpServers: {
        custom_py: { command: 'python', args: ['-m', 'my_mcp'] },
      },
    });
    modal.querySelector('[data-testid="ag-ext-mcp-save-raw"]').click();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(env.bridgeCalls.saveMcpConfig.length, 3);
    assert.deepEqual(env.getMcpConfig().mcpServers.custom_py, { command: 'python', args: ['-m', 'my_mcp'] });
  } finally {
    env.cleanup();
  }
});
