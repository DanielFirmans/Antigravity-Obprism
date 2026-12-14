import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_DIR = path.resolve(__dirname, '..');
const GEN_DIR = path.join(WEB_DIR, 'generated');
const ADAPTER_PATH = path.join(GEN_DIR, 'patches', 'obsidian_prism_android.js');

function createStorage() {
  const map = new Map();
  return {
    getItem(k) {
      const key = String(k);
      return map.has(key) ? map.get(key) : null;
    },
    setItem(k, v) {
      map.set(String(k), String(v));
    },
    removeItem(k) {
      map.delete(String(k));
    },
    clear() {
      map.clear();
    },
    key(i) {
      return Array.from(map.keys())[i] ?? null;
    },
    get length() {
      return map.size;
    },
  };
}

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
  for (const attrMatch of rest.matchAll(/\[([^\]=~*^$|]+)(?:([*^$~|]?=)(?:"([^"]*)"|'([^']*)'|([^\]]*)))?(?:\s+[iIsS])?\]/g)) {
    const attrName = attrMatch[1].trim();
    const op = attrMatch[2] || '';
    const expected = attrMatch[3] ?? attrMatch[4] ?? attrMatch[5];
    if (!node.hasAttribute(attrName)) return false;
    if (op) {
      const actual = String(node.getAttribute(attrName) || '');
      const caseInsensitive = /\s+i\]$/i.test(attrMatch[0]);
      const a = caseInsensitive ? actual.toLowerCase() : actual;
      const b = caseInsensitive ? String(expected || '').toLowerCase() : String(expected || '');
      if (op === '=' && a !== b) return false;
      if (op === '*=' && !a.includes(b)) return false;
      if (op === '^=' && !a.startsWith(b)) return false;
      if (op === '$=' && !a.endsWith(b)) return false;
      if (op === '~=' && !a.split(/\s+/).includes(b)) return false;
    }
  }
  return true;
}

function matchCompound(node, sel) {
  let clean = String(sel || '').trim();
  const notMatches = [...clean.matchAll(/:not\(([^)]+)\)/g)];
  clean = clean.replace(/:not\(([^)]+)\)/g, '').replace(/:(?:hover|focus|focus-visible|active|first-child|last-child|disabled|checked)/g, '').trim();
  if (clean && !matchSimpleSelector(node, clean)) return false;
  for (const m of notMatches) {
    if (matchCompound(node, m[1])) return false;
  }
  return Boolean(clean || notMatches.length);
}

function matchesSelector(node, selList) {
  if (!node || node.nodeType !== 1) return false;
  for (const raw of splitTopLevelSelectors(selList)) {
    const parts = raw.replace(/\s*>\s*/g, ' > ').trim().split(/\s+/);
    let idx = parts.length - 1;
    let cur = node;
    let directChild = false;
    let matched = true;
    while (idx >= 0) {
      const token = parts[idx];
      if (token === '>') {
        directChild = true;
        idx--;
        continue;
      }
      if (idx === parts.length - 1) {
        if (!matchCompound(cur, token)) {
          matched = false;
          break;
        }
        cur = cur.parentElement;
      } else if (directChild) {
        if (!cur || !matchCompound(cur, token)) {
          matched = false;
          break;
        }
        cur = cur.parentElement;
        directChild = false;
      } else {
        while (cur && !matchCompound(cur, token)) {
          cur = cur.parentElement;
        }
        if (!cur) {
          matched = false;
          break;
        }
        cur = cur.parentElement;
      }
      idx--;
    }
    if (matched) return true;
  }
  return false;
}

function createDomSandbox() {
  const timeouts = new Set();
  const intervals = new Set();
  const rafs = new Set();
  const idles = new Set();
  const observers = new Set();
  let observerQueued = false;
  const pendingRecords = [];

  function scheduleObserverFlush() {
    if (observerQueued) return;
    observerQueued = true;
    queueMicrotask(() => {
      observerQueued = false;
      const batch = pendingRecords.splice(0, pendingRecords.length);
      for (const rec of batch) {
        for (const obs of Array.from(observers)) {
          obs._deliver(rec);
        }
      }
    });
  }

  function emitMutation(target, record) {
    pendingRecords.push({ ...record, target });
    scheduleObserverFlush();
  }

  class MockMutationObserver {
    constructor(cb) {
      this._cb = cb;
      this._targets = [];
      this._queue = [];
    }
    observe(target, opts = {}) {
      if (!target) return;
      observers.add(this);
      this._targets.push({ target, opts });
    }
    disconnect() {
      observers.delete(this);
      this._targets = [];
      this._queue = [];
    }
    takeRecords() {
      return this._queue.splice(0, this._queue.length);
    }
    _deliver(rec) {
      for (const reg of this._targets) {
        const isSelf = rec.target === reg.target;
        let isDescendant = false;
        let p = rec.target;
        while (p && !isSelf) {
          if (p === reg.target) {
            isDescendant = true;
            break;
          }
          p = p.parentNode;
        }
        if (!isSelf && !(reg.opts.subtree && isDescendant)) continue;
        if (rec.type === 'attributes') {
          if (!reg.opts.attributes) continue;
          if (Array.isArray(reg.opts.attributeFilter) && !reg.opts.attributeFilter.includes(rec.attributeName)) continue;
        }
        if (rec.type === 'childList' && !reg.opts.childList) continue;
        try {
          this._cb([rec], this);
        } catch {}
        break;
      }
    }
  }

  const windowListeners = new Map();
  const docListeners = new Map();

  function addEv(map, ev, fn) {
    if (!map.has(ev)) map.set(ev, new Set());
    map.get(ev).add(fn);
  }
  function remEv(map, ev, fn) {
    map.get(ev)?.delete(fn);
  }
  function dispEv(map, target, ev) {
    const eObj = typeof ev === 'string' ? { type: ev, target, preventDefault() {}, stopPropagation() {} } : ev;
    if (!eObj.target) eObj.target = target;
    if (typeof eObj.preventDefault !== 'function') eObj.preventDefault = () => {};
    if (typeof eObj.stopPropagation !== 'function') eObj.stopPropagation = () => {};
    for (const fn of Array.from(map.get(eObj.type) || [])) {
      fn.call(target, eObj);
    }
    return true;
  }

  const doc = {
    title: 'Antigravity — Jetski Web',
    readyState: 'complete',
    visibilityState: 'visible',
    hidden: false,
    documentElement: null,
    head: null,
    body: null,
    activeElement: null,
    defaultView: null,
    createElement(tag) {
      return makeElement(tag, 1);
    },
    createElementNS(_ns, tag) {
      return makeElement(tag, 1);
    },
    createTextNode(text) {
      return {
        nodeType: 3,
        nodeName: '#text',
        textContent: String(text ?? ''),
        parentNode: null,
        parentElement: null,
        ownerDocument: doc,
        remove() {
          this.parentNode?.removeChild(this);
        },
      };
    },
    createComment(text) {
      return { nodeType: 8, nodeName: '#comment', textContent: String(text ?? ''), parentNode: null, ownerDocument: doc };
    },
    createDocumentFragment() {
      return makeElement('#fragment', 11);
    },
    getElementById(id) {
      return doc.documentElement.querySelector('#' + id);
    },
    querySelector(sel) {
      if (matchesSelector(doc.documentElement, sel)) return doc.documentElement;
      return doc.documentElement.querySelector(sel);
    },
    querySelectorAll(sel) {
      const out = [];
      if (matchesSelector(doc.documentElement, sel)) out.push(doc.documentElement);
      out.push(...doc.documentElement.querySelectorAll(sel));
      return out;
    },
    addEventListener(ev, fn) {
      addEv(docListeners, ev, fn);
    },
    removeEventListener(ev, fn) {
      remEv(docListeners, ev, fn);
    },
    dispatchEvent(ev) {
      return dispEv(docListeners, doc, ev);
    },
  };

  function makeStyle() {
    const props = new Map();
    let cssTextVal = '';
    const base = {
      setProperty(k, v) {
        props.set(String(k), String(v ?? ''));
      },
      getPropertyValue(k) {
        return props.get(String(k)) || '';
      },
      removeProperty(k) {
        props.delete(String(k));
      },
      get cssText() {
        return cssTextVal;
      },
      set cssText(v) {
        cssTextVal = String(v ?? '');
      },
    };
    return new Proxy(base, {
      get(target, prop) {
        if (prop in target) return target[prop];
        return props.get(String(prop)) || '';
      },
      set(target, prop, val) {
        if (prop === 'cssText') {
          target.cssText = val;
          return true;
        }
        props.set(String(prop), String(val ?? ''));
        return true;
      },
    });
  }

  function makeElement(tag, nodeType = 1, hostRef = null) {
    const attrs = new Map();
    const listeners = new Map();
    let idVal = '';
    let classVal = '';
    let textVal = '';
    let shadowRootVal = null;

    const el = {
      nodeType,
      nodeName: nodeType === 11 ? '#document-fragment' : String(tag).toUpperCase(),
      tagName: nodeType === 11 ? '#document-fragment' : String(tag).toUpperCase(),
      ownerDocument: doc,
      parentNode: null,
      parentElement: null,
      childNodes: [],
      style: makeStyle(),
      hidden: false,
      disabled: false,
      checked: false,
      selected: false,
      value: '',
      type: '',
      placeholder: '',
      title: '',
      tabIndex: 0,
      scrollTop: 0,
      scrollLeft: 0,
      offsetTop: 0,
      offsetLeft: 0,
      offsetWidth: 390,
      offsetHeight: 40,
      clientWidth: 390,
      clientHeight: 844,
      host: hostRef,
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
        emitMutation(el, { type: 'attributes', attributeName: 'class' });
      },
      classList: {
        _tokens() {
          return classVal.split(/\s+/).filter(Boolean);
        },
        _save(arr) {
          classVal = arr.join(' ');
          if (classVal) attrs.set('class', classVal);
          else attrs.delete('class');
          emitMutation(el, { type: 'attributes', attributeName: 'class' });
        },
        add(...cls) {
          const cur = this._tokens();
          for (const c of cls) {
            if (c && !cur.includes(c)) cur.push(c);
          }
          this._save(cur);
        },
        remove(...cls) {
          const rm = new Set(cls);
          this._save(this._tokens().filter((c) => !rm.has(c)));
        },
        contains(c) {
          return this._tokens().includes(c);
        },
        toggle(c, force) {
          const has = this.contains(c);
          const next = force === undefined ? !has : Boolean(force);
          if (next) this.add(c);
          else this.remove(c);
          return next;
        },
        [Symbol.iterator]() {
          return this._tokens()[Symbol.iterator]();
        },
      },
      dataset: new Proxy(
        {},
        {
          get(_t, k) {
            const attr = 'data-' + String(k).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
            return attrs.get(attr);
          },
          set(_t, k, v) {
            const attr = 'data-' + String(k).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
            el.setAttribute(attr, String(v));
            return true;
          },
        }
      ),
      get children() {
        return el.childNodes.filter((n) => n.nodeType === 1);
      },
      get firstChild() {
        return el.childNodes[0] || null;
      },
      get lastChild() {
        return el.childNodes[el.childNodes.length - 1] || null;
      },
      get firstElementChild() {
        return el.children[0] || null;
      },
      get lastElementChild() {
        const ch = el.children;
        return ch[ch.length - 1] || null;
      },
      get nextElementSibling() {
        if (!el.parentNode) return null;
        const sibs = el.parentNode.children;
        const idx = sibs.indexOf(el);
        return idx >= 0 ? sibs[idx + 1] || null : null;
      },
      get previousElementSibling() {
        if (!el.parentNode) return null;
        const sibs = el.parentNode.children;
        const idx = sibs.indexOf(el);
        return idx > 0 ? sibs[idx - 1] || null : null;
      },
      get isConnected() {
        let p = el;
        while (p) {
          if (p === doc.documentElement) return true;
          p = p.parentNode || p.host || null;
        }
        return false;
      },
      get textContent() {
        if (el.childNodes.length === 0) return textVal;
        return textVal + el.childNodes.map((c) => c.textContent || '').join('');
      },
      set textContent(v) {
        textVal = String(v ?? '');
        for (const c of el.childNodes) {
          c.parentNode = null;
          c.parentElement = null;
        }
        el.childNodes.length = 0;
      },
      get innerHTML() {
        return el.textContent;
      },
      set innerHTML(v) {
        el.textContent = '';
        if (typeof v === 'string' && v.length === 0) return;
        textVal = String(v ?? '');
      },
      get shadowRoot() {
        return shadowRootVal;
      },
      attachShadow(opts) {
        if (shadowRootVal) return shadowRootVal;
        shadowRootVal = makeElement('#shadow-root', 11, el);
        shadowRootVal.mode = opts?.mode || 'open';
        return shadowRootVal;
      },
      setAttribute(k, v) {
        const name = String(k);
        const val = String(v);
        attrs.set(name, val);
        if (name === 'id') idVal = val;
        else if (name === 'class') classVal = val;
        else if (name === 'hidden') el.hidden = true;
        else if (name === 'disabled') el.disabled = true;
        else if (name === 'value') el.value = val;
        emitMutation(el, { type: 'attributes', attributeName: name });
      },
      getAttribute(k) {
        const name = String(k);
        if (name === 'id' && idVal) return idVal;
        if (name === 'class' && classVal) return classVal;
        return attrs.has(name) ? attrs.get(name) : null;
      },
      hasAttribute(k) {
        const name = String(k);
        if (name === 'id' && idVal) return true;
        if (name === 'class' && classVal) return true;
        return attrs.has(name);
      },
      removeAttribute(k) {
        const name = String(k);
        attrs.delete(name);
        if (name === 'id') idVal = '';
        else if (name === 'class') classVal = '';
        else if (name === 'hidden') el.hidden = false;
        else if (name === 'disabled') el.disabled = false;
        emitMutation(el, { type: 'attributes', attributeName: name });
      },
      toggleAttribute(k, force) {
        const on = force === undefined ? !el.hasAttribute(k) : Boolean(force);
        if (on) el.setAttribute(k, '');
        else el.removeAttribute(k);
        return on;
      },
      appendChild(child) {
        if (!child) return child;
        if (child.nodeType === 11) {
          const items = child.childNodes.slice();
          for (const item of items) el.appendChild(item);
          return child;
        }
        if (child.parentNode) child.parentNode.removeChild(child);
        child.parentNode = el;
        child.parentElement = nodeType === 1 ? el : null;
        el.childNodes.push(child);
        emitMutation(el, { type: 'childList', addedNodes: [child], removedNodes: [] });
        return child;
      },
      insertBefore(child, ref) {
        if (!ref) return el.appendChild(child);
        if (child.parentNode) child.parentNode.removeChild(child);
        const idx = el.childNodes.indexOf(ref);
        if (idx < 0) return el.appendChild(child);
        child.parentNode = el;
        child.parentElement = nodeType === 1 ? el : null;
        el.childNodes.splice(idx, 0, child);
        emitMutation(el, { type: 'childList', addedNodes: [child], removedNodes: [] });
        return child;
      },
      removeChild(child) {
        const idx = el.childNodes.indexOf(child);
        if (idx >= 0) {
          el.childNodes.splice(idx, 1);
          child.parentNode = null;
          child.parentElement = null;
          emitMutation(el, { type: 'childList', addedNodes: [], removedNodes: [child] });
        }
        return child;
      },
      append(...nodes) {
        for (const n of nodes) {
          el.appendChild(typeof n === 'string' ? doc.createTextNode(n) : n);
        }
      },
      replaceChildren(...nodes) {
        const removed = el.childNodes.slice();
        for (const c of removed) {
          c.parentNode = null;
          c.parentElement = null;
        }
        el.childNodes.length = 0;
        if (removed.length) {
          emitMutation(el, { type: 'childList', addedNodes: [], removedNodes: removed });
        }
        el.append(...nodes);
      },
      remove() {
        if (el.parentNode) el.parentNode.removeChild(el);
      },
      contains(other) {
        let cur = other;
        while (cur) {
          if (cur === el) return true;
          cur = cur.parentNode;
        }
        return false;
      },
      matches(sel) {
        return matchesSelector(el, sel);
      },
      closest(sel) {
        let cur = el;
        while (cur) {
          if (cur.nodeType === 1 && matchesSelector(cur, sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelector(sel) {
        return el.querySelectorAll(sel)[0] || null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (root) => {
          for (const child of root.childNodes || []) {
            if (child.nodeType === 1) {
              if (matchesSelector(child, sel)) out.push(child);
              walk(child);
            }
          }
        };
        walk(el);
        return out;
      },
      addEventListener(ev, fn) {
        addEv(listeners, ev, fn);
      },
      removeEventListener(ev, fn) {
        remEv(listeners, ev, fn);
      },
      dispatchEvent(ev) {
        return dispEv(listeners, el, ev);
      },
      click() {
        if (el.disabled) return;
        dispEv(listeners, el, { type: 'click', target: el, preventDefault() {}, stopPropagation() {} });
      },
      focus() {
        doc.activeElement = el;
      },
      blur() {
        if (doc.activeElement === el) doc.activeElement = doc.body;
      },
      scrollTo() {},
      scrollIntoView() {},
      setPointerCapture() {},
      releasePointerCapture() {},
      getBoundingClientRect() {
        return { top: 0, left: 0, right: 390, bottom: 40, width: 390, height: 40, x: 0, y: 0 };
      },
      getClientRects() {
        return [];
      },
    };
    return el;
  }

  doc.documentElement = makeElement('html', 1);
  doc.head = makeElement('head', 1);
  doc.body = makeElement('body', 1);
  doc.body.classList.add('theme-dark');
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);
  doc.activeElement = doc.body;

  // Minimal Antigravity host DOM anchors for Core / Telemetry / EffortSlider / Dock.
  const conv = makeElement('div', 1);
  conv.className = 'conversation-view';
  const inputBox = makeElement('div', 1);
  inputBox.className = 'agent-input-box';
  const settingsBtn = makeElement('button', 1);
  settingsBtn.setAttribute('data-testid', 'settings-button');
  const modelBtn = makeElement('button', 1);
  modelBtn.setAttribute('data-testid', 'model-selector-trigger');
  const scrollView = makeElement('div', 1);
  scrollView.className = 'autoscroll-viewport';
  inputBox.appendChild(settingsBtn);
  inputBox.appendChild(modelBtn);
  conv.appendChild(inputBox);
  conv.appendChild(scrollView);
  doc.body.appendChild(conv);

  const localStorage = createStorage();
  const sessionStorage = createStorage();
  const androidCalls = {
    setThemeByUser: [],
    onVisualThemeChanged: [],
  };

  class MockEvent {
    constructor(type, init = {}) {
      this.type = type;
      Object.assign(this, init);
    }
    preventDefault() {}
    stopPropagation() {}
  }

  class MockCustomEvent extends MockEvent {
    constructor(type, init = {}) {
      super(type, init);
      this.detail = init.detail ?? null;
    }
  }

  const sandbox = {
    console,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    Date,
    RegExp,
    Error,
    TypeError,
    RangeError,
    SyntaxError,
    Map,
    Set,
    WeakMap,
    WeakSet,
    Promise,
    Proxy,
    Reflect,
    Symbol,
    URL,
    URLSearchParams,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    encodeURI,
    decodeURI,
    atob,
    btoa,
    queueMicrotask,
    structuredClone,
    performance: globalThis.performance,
    innerWidth: 390,
    innerHeight: 844,
    devicePixelRatio: 2,
    location: {
      href: 'https://127.0.0.1:45157/',
      origin: 'https://127.0.0.1:45157',
      protocol: 'https:',
      host: '127.0.0.1:45157',
      hostname: '127.0.0.1',
      port: '45157',
      pathname: '/',
      search: '',
      hash: '',
    },
    navigator: {
      language: 'en-US',
      languages: ['en-US', 'en'],
      userAgent: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36',
    },
    document: doc,
    localStorage,
    sessionStorage,
    MutationObserver: MockMutationObserver,
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    IntersectionObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    Event: MockEvent,
    CustomEvent: MockCustomEvent,
    PointerEvent: MockEvent,
    KeyboardEvent: MockEvent,
    MouseEvent: MockEvent,
    CSS: {
      escape: (s) => String(s).replace(/[^\w-]/g, (c) => '\\' + c),
      supports: () => true,
    },
    matchMedia: (q) => ({
      matches: /prefers-color-scheme:\s*dark/i.test(String(q)),
      media: String(q),
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
    }),
    getComputedStyle: () => ({
      getPropertyValue: () => '',
      display: 'block',
      visibility: 'visible',
      opacity: '1',
      position: 'static',
      color: 'rgb(226, 232, 240)',
      backgroundColor: 'rgb(15, 23, 42)',
      overflowY: 'auto',
    }),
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
    setInterval(fn, ms, ...args) {
      const id = setInterval(() => fn(...args), ms);
      id.unref?.();
      intervals.add(id);
      return id;
    },
    clearInterval(id) {
      intervals.delete(id);
      clearInterval(id);
    },
    requestAnimationFrame(fn) {
      const id = setTimeout(() => {
        rafs.delete(id);
        fn(performance.now());
      }, 0);
      id.unref?.();
      rafs.add(id);
      return id;
    },
    cancelAnimationFrame(id) {
      rafs.delete(id);
      clearTimeout(id);
    },
    requestIdleCallback(fn) {
      const id = setTimeout(() => {
        idles.delete(id);
        fn({ didTimeout: false, timeRemaining: () => 50 });
      }, 0);
      id.unref?.();
      idles.add(id);
      return id;
    },
    cancelIdleCallback(id) {
      idles.delete(id);
      clearTimeout(id);
    },
    addEventListener(ev, fn) {
      addEv(windowListeners, ev, fn);
    },
    removeEventListener(ev, fn) {
      remEv(windowListeners, ev, fn);
    },
    dispatchEvent(ev) {
      return dispEv(windowListeners, sandbox, ev);
    },
    Android: {
      getTheme() {
        return 'dark';
      },
      isDesktopMode() {
        return false;
      },
      setThemeByUser(t) {
        androidCalls.setThemeByUser.push(t);
        return true;
      },
      onVisualThemeChanged(t) {
        androidCalls.onVisualThemeChanged.push(t);
      },
    },
    __AG_RESOLVED_THEME__: 'dark',
  };

  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.top = sandbox;
  sandbox.globalThis = sandbox;
  doc.defaultView = sandbox;

  const loadedChannels = [];
  const ctx = vm.createContext(sandbox);

  sandbox.__agPrismLoadChannelOverride = async (channelId, url) => {
    const rel = String(url).replace(/^\.\/generated\//, '');
    const filePath = path.join(GEN_DIR, rel);
    const code = fs.readFileSync(filePath, 'utf8');
    const el = doc.createElement('script');
    el.setAttribute('data-ag-prism-channel', channelId);
    el.setAttribute('src', url);
    doc.head.appendChild(el);
    vm.runInContext(code, ctx, { filename: filePath });
    loadedChannels.push(channelId);
    return { ok: true };
  };

  function cleanup() {
    try { sandbox.__agPrism?.destroy?.(); } catch {}
    try { sandbox.__agPrismDock?.destroy?.(); } catch {}
    try { sandbox.__agPrismTelemetry?.destroy?.(); } catch {}
    try { sandbox.__agPrismEffortSlider?.destroy?.(); } catch {}
    try { sandbox.__agPrismHostEnhancer?.destroy?.(); } catch {}
    try { sandbox.__agPrismHostPerf?.destroy?.(); } catch {}
    for (const id of timeouts) clearTimeout(id);
    for (const id of intervals) clearInterval(id);
    for (const id of rafs) clearTimeout(id);
    for (const id of idles) clearTimeout(id);
    timeouts.clear();
    intervals.clear();
    rafs.clear();
    idles.clear();
    for (const obs of Array.from(observers)) obs.disconnect();
  }

  return { sandbox, ctx, doc, localStorage, androidCalls, loadedChannels, cleanup };
}

async function flushMicrotasksAndTimers(ms = 40) {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((r) => setTimeout(r, ms));
  await Promise.resolve();
  await Promise.resolve();
}

test('obsidian_prism_android: boots, syncs config/themes/snapshots/modules, and toggles mobile FAB drawer', async (t) => {
  const { sandbox, doc, localStorage, androidCalls, loadedChannels, cleanup } = createDomSandbox();
  t.after(cleanup);

  const adapterCode = fs.readFileSync(ADAPTER_PATH, 'utf8');
  vm.runInContext(adapterCode, sandbox, { filename: ADAPTER_PATH });
  await flushMicrotasksAndTimers(120);
  await flushMicrotasksAndTimers(120);

  // 1. Boot assertions
  assert.equal(sandbox.__agPrismAndroidBooted, true);
  assert.ok(loadedChannels.includes('core'), 'core channel should load during boot');
  assert.ok(loadedChannels.includes('prismDock'), 'prismDock channel should load during idle boot');
  assert.ok(doc.documentElement.hasAttribute('data-ag-prism'), 'data-ag-prism root attribute must be set');
  assert.ok(doc.getElementById('ag-prism-css'), '#ag-prism-css style element must be injected');
  assert.equal(typeof sandbox.__agPrism, 'object');
  assert.equal(typeof sandbox.__agPrismDock, 'object');
  assert.equal(typeof sandbox.__agPrismDockCall, 'function');
  assert.equal(typeof sandbox.__agPrismAndroid, 'object');
  assert.equal(doc.body.classList.contains('theme-standalone'), true);

  // 2. config-get RPC assertions (mobile performance defaults + lightweight Context Vial ON)
  const getRes = await sandbox.__agPrismDockCall(JSON.stringify({ id: 1, action: 'config-get', payload: {} }));
  assert.equal(getRes.ok, true);
  assert.equal(getRes.config.palette, 'obsidian');
  assert.equal(getRes.config.androidPerfVersion, 3);
  assert.equal(getRes.config.performanceMode, 'performance');
  assert.equal(getRes.config.targetFps, '60');
  assert.equal(getRes.config.motionLevel, 'subtle');
  assert.equal(getRes.config.homeLayout, 'classic');
  assert.equal(getRes.config.homeMode, 'classic');
  assert.equal(getRes.config.homeGlow, false);
  assert.equal(getRes.config.smoothCaret, false);
  assert.equal(getRes.config.scrollBottomMotion, 'instant');
  assert.equal(getRes.config.workbenchEnhancer, 'off');
  assert.equal(getRes.config.telemetryModule, 'auto');
  assert.equal(getRes.config.pollIntervalMs, 4000);
  assert.equal(getRes.config.hostPerf, 'on');
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-home'), 'classic');
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-perf-mode'), 'performance');
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-motion'), 'subtle');
  assert.equal(getRes.config.mascot, 'off');
  assert.equal(getRes.config.periodicModelPicker, 'off');

  // 3. config-patch persistence + Android native theme sync
  const patchRes = await sandbox.__agPrismDockCall(
    JSON.stringify({
      id: 2,
      action: 'config-patch',
      payload: { entries: { palette: 'warm', themeOverride: 'light' } },
    })
  );
  assert.equal(patchRes.ok, true);
  assert.equal(patchRes.config.palette, 'warm');
  assert.equal(patchRes.config.themeOverride, 'light');

  const stored = JSON.parse(localStorage.getItem('ag_obsidian_prism_config_v1'));
  assert.equal(stored.palette, 'warm');
  assert.equal(stored.themeOverride, 'light');
  assert.equal(sandbox.__agPrism.getState().cfg.palette, 'warm');
  assert.equal(doc.documentElement.classList.contains('light'), true);
  assert.equal(androidCalls.setThemeByUser.at(-1), 'light');
  assert.equal(androidCalls.onVisualThemeChanged.at(-1), 'light');

  // 4. Switching themeOverride back to 'auto' restores host dark theme
  const autoRes = await sandbox.__agPrismDockCall(
    JSON.stringify({
      id: 3,
      action: 'config-patch',
      payload: { entries: { themeOverride: 'auto' } },
    })
  );
  assert.equal(autoRes.ok, true);
  assert.equal(autoRes.config.themeOverride, 'auto');
  assert.equal(doc.documentElement.classList.contains('dark'), true);
  assert.equal(doc.documentElement.classList.contains('light'), false);
  assert.equal(doc.body.classList.contains('theme-dark'), true);
  assert.equal(androidCalls.onVisualThemeChanged.at(-1), 'dark');

  // 5. Snapshot lifecycle (create -> list -> patch -> restore)
  const snapCreate = await sandbox.__agPrismDockCall(
    JSON.stringify({ id: 4, action: 'snapshot-create', payload: { reason: 'unit-test' } })
  );
  assert.equal(snapCreate.ok, true);
  assert.ok(snapCreate.id);

  const snapList = await sandbox.__agPrismDockCall(
    JSON.stringify({ id: 5, action: 'snapshot-list', payload: {} })
  );
  assert.equal(snapList.ok, true);
  assert.ok(snapList.snapshots.some((s) => s.id === snapCreate.id));

  await sandbox.__agPrismDockCall(
    JSON.stringify({ id: 6, action: 'config-patch', payload: { entries: { palette: 'host' } } })
  );
  assert.equal(sandbox.__agPrism.getState().cfg.palette, 'host');

  const snapRestore = await sandbox.__agPrismDockCall(
    JSON.stringify({ id: 7, action: 'snapshot-restore', payload: { id: snapCreate.id } })
  );
  assert.equal(snapRestore.ok, true);
  assert.equal(snapRestore.config.palette, 'warm');
  assert.equal(sandbox.__agPrism.getState().cfg.palette, 'warm');

  // 6. Idle channel gating + module disable/undo/enable + config-reset
  await flushMicrotasksAndTimers(60);
  assert.equal(loadedChannels.includes('telemetry'), true, 'telemetry channel (Context Vial) should load by default');
  assert.equal(loadedChannels.includes('workbenchEnhancer'), false, 'workbenchEnhancer channel must not load by default');
  assert.equal(loadedChannels.includes('hostPerf'), true, 'hostPerf channel should load by default');

  const telCountBefore = loadedChannels.filter((c) => c === 'telemetry').length;
  const modDisable = await sandbox.__agPrismDockCall(
    JSON.stringify({ id: 8, action: 'module-disable', payload: { moduleId: 'telemetry' } })
  );
  assert.equal(modDisable.ok, true);
  assert.equal(modDisable.config.telemetryModule, 'off');
  assert.ok(modDisable.undoToken);
  assert.equal(sandbox.__agPrismTelemetry, undefined);

  const modUndo = await sandbox.__agPrismDockCall(
    JSON.stringify({ id: 9, action: 'module-undo', payload: { undoToken: modDisable.undoToken } })
  );
  assert.equal(modUndo.ok, true);
  await flushMicrotasksAndTimers(40);
  const telCountAfter = loadedChannels.filter((c) => c === 'telemetry').length;
  assert.ok(telCountAfter > telCountBefore, 'telemetry channel must reload after module-undo');

  const modDisableAgain = await sandbox.__agPrismDockCall(
    JSON.stringify({ id: 80, action: 'module-disable', payload: { moduleId: 'telemetry' } })
  );
  assert.equal(modDisableAgain.ok, true);
  assert.equal(modDisableAgain.config.telemetryModule, 'off');

  const modEnable = await sandbox.__agPrismDockCall(
    JSON.stringify({ id: 81, action: 'module-enable', payload: { moduleId: 'telemetry' } })
  );
  assert.equal(modEnable.ok, true);
  assert.equal(modEnable.config.telemetryModule, 'auto');
  await flushMicrotasksAndTimers(40);
  assert.ok(loadedChannels.filter((c) => c === 'telemetry').length > telCountAfter);

  const resetRes = await sandbox.__agPrismDockCall(
    JSON.stringify({ id: 10, action: 'config-reset', payload: {} })
  );
  assert.equal(resetRes.ok, true);
  assert.equal(resetRes.config.palette, 'obsidian');
  assert.equal(resetRes.config.performanceMode, 'performance');
  assert.equal(resetRes.config.motionLevel, 'subtle');
  assert.equal(resetRes.config.targetFps, '60');
  assert.equal(resetRes.config.telemetryModule, 'auto');
  assert.equal(resetRes.config.pollIntervalMs, 4000);
  assert.equal(resetRes.config.workbenchEnhancer, 'off');

  // 7. No redundant floating FAB + Dock toggle & shadow CSS injection
  const fab = doc.getElementById('ag-prism-android-fab');
  assert.equal(fab, null, 'floating FAB must not be mounted when native header trigger exists');

  sandbox.__agPrismAndroid.toggleDock();
  await flushMicrotasksAndTimers(30);
  const dockHost = doc.querySelector('[data-testid="ag-prism-dock-host"]');
  assert.ok(dockHost, 'ag-prism-dock-host should mount when toggleDock opens Dock');
  assert.equal(dockHost.getAttribute('data-dock-open'), '1');
  assert.equal(doc.documentElement.getAttribute('data-ag-prism-dock-open'), '1');

  const shadowOrHost = dockHost.shadowRoot || dockHost;
  assert.ok(
    shadowOrHost.querySelector('#ag-prism-dock-mobile-override'),
    '#ag-prism-dock-mobile-override style must be injected into Dock shadow root'
  );

  sandbox.__agPrismAndroid.toggleDock();
  await flushMicrotasksAndTimers(30);
  assert.equal(dockHost.getAttribute('data-dock-open'), '0');
  assert.equal(doc.documentElement.hasAttribute('data-ag-prism-dock-open'), false);
});

test('obsidian_prism_android: ignores request-settings-panel without refreshConfig loop and styles mobile bottom sheet', async (t) => {
  const { sandbox, doc, cleanup } = createDomSandbox();
  t.after(cleanup);

  const adapterCode = fs.readFileSync(ADAPTER_PATH, 'utf8');
  vm.runInContext(adapterCode, sandbox, { filename: ADAPTER_PATH });
  await flushMicrotasksAndTimers(120);
  await flushMicrotasksAndTimers(120);

  let refreshCount = 0;
  const origRefresh = sandbox.__agPrism.refreshConfig;
  sandbox.__agPrism.refreshConfig = function () {
    refreshCount += 1;
    return origRefresh.apply(this, arguments);
  };

  // Mount simulated mobile Settings bottom-sheet (EK + Rcc + jNb).
  const sheet = doc.createElement('div');
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('data-testid', 'bottom-sheet');
  sheet.className = 'aux-drawer-popup';

  const heading = doc.createElement('h2');
  heading.textContent = 'Settings';
  const navGeneral = doc.createElement('button');
  navGeneral.setAttribute('data-testid', 'settings-nav-item-General');
  navGeneral.textContent = 'General';
  const navAppearance = doc.createElement('button');
  navAppearance.setAttribute('data-testid', 'settings-nav-item-Appearance');
  navAppearance.textContent = 'Appearance';
  sheet.appendChild(heading);
  sheet.appendChild(navGeneral);
  sheet.appendChild(navAppearance);
  doc.body.appendChild(sheet);

  await flushMicrotasksAndTimers(80);
  assert.equal(refreshCount, 0, 'opening Settings dialog must not trigger refreshConfig loop');

  const reqRes = await sandbox.__agPrismSetting(JSON.stringify({ id: 99, action: 'request-settings-panel' }));
  assert.equal(reqRes.ok, true);
  assert.equal(reqRes.ignored, true);
  assert.equal(reqRes.action, 'request-settings-panel');
  assert.equal(refreshCount, 0, 'request-settings-panel action must not call refreshConfig');

  const emptyRes = await sandbox.__agPrismSetting(JSON.stringify({ id: 100 }));
  assert.equal(emptyRes.ok, true);
  assert.equal(refreshCount, 0, 'empty setting payload must not call refreshConfig');

  const mobileStyle = doc.getElementById('ag-prism-android-mobile-css');
  assert.ok(mobileStyle, '#ag-prism-android-mobile-css must be present');
  assert.match(mobileStyle.textContent, /\[data-testid="bottom-sheet"\]\s+\[data-testid="model-selector-panel"\]/);
  assert.match(mobileStyle.textContent, /max-height:\s*76dvh\s*!important/);
  assert.match(mobileStyle.textContent, /width:\s*100%\s*!important/);
  assert.match(mobileStyle.textContent, /flex-shrink:\s*0\s*!important/);

  // Switching homeLayout between classic (default) and studio updates root attribute cleanly.
  const studioRes = await sandbox.__agPrismDockCall(
    JSON.stringify({ id: 101, action: 'config-patch', payload: { entries: { homeLayout: 'studio' } } })
  );
  assert.equal(studioRes.ok, true);
  assert.equal(studioRes.config.homeLayout, 'studio');
  assert.equal(studioRes.config.homeMode, 'studio');
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-home'), 'studio');
});

test('obsidian_prism_android: migrates legacy v1 desktop-heavy localStorage config once while preserving user preferences', async (t) => {
  const { sandbox, doc, localStorage, loadedChannels, cleanup } = createDomSandbox();
  t.after(cleanup);

  localStorage.setItem(
    'ag_obsidian_prism_config_v1',
    JSON.stringify({
      palette: 'warm',
      accentTone: 'cobalt',
      performanceMode: 'balanced',
      motionLevel: 'standard',
      targetFps: '180',
      homeLayout: 'studio',
      homeGlow: true,
      smoothCaret: true,
      workbenchEnhancer: 'on',
      telemetryModule: 'auto',
    })
  );

  const adapterCode = fs.readFileSync(ADAPTER_PATH, 'utf8');
  vm.runInContext(adapterCode, sandbox, { filename: ADAPTER_PATH });
  await flushMicrotasksAndTimers(120);
  await flushMicrotasksAndTimers(120);

  const cfg = sandbox.__agPrismAndroid.getConfig();
  assert.equal(cfg.androidPerfVersion, 3);
  assert.equal(cfg.performanceMode, 'performance');
  assert.equal(cfg.motionLevel, 'subtle');
  assert.equal(cfg.targetFps, '60');
  assert.equal(cfg.homeLayout, 'classic');
  assert.equal(cfg.homeMode, 'classic');
  assert.equal(cfg.homeGlow, false);
  assert.equal(cfg.smoothCaret, false);
  assert.equal(cfg.workbenchEnhancer, 'off');
  assert.equal(cfg.telemetryModule, 'auto');
  assert.equal(cfg.pollIntervalMs, 4000);
  assert.equal(cfg.palette, 'warm', 'user palette choice must be preserved during migration');
  assert.equal(cfg.accentTone, 'cobalt', 'user accentTone choice must be preserved during migration');

  assert.equal(loadedChannels.includes('telemetry'), true);
  assert.equal(loadedChannels.includes('workbenchEnhancer'), false);
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-perf-mode'), 'performance');
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-motion'), 'subtle');

  const mobileStyle = doc.getElementById('ag-prism-android-mobile-css');
  assert.ok(mobileStyle, '#ag-prism-android-mobile-css must exist');
  assert.match(mobileStyle.textContent, /\.ag-cs-conv-aura-host/);
  assert.match(mobileStyle.textContent, /\[data-ag-cs-perf-mode="performance"\][^\n]*data-agy-custom-theme[^\n]*\.agy-home/);

  // Subsequent manual user customization must not be overwritten by migration.
  const userRes = await sandbox.__agPrismDockCall(
    JSON.stringify({ id: 201, action: 'config-patch', payload: { entries: { motionLevel: 'standard' } } })
  );
  assert.equal(userRes.ok, true);
  const afterCfg = sandbox.__agPrismAndroid.getConfig();
  assert.equal(afterCfg.motionLevel, 'standard');
  assert.equal(afterCfg.androidPerfVersion, 3);
});

test('obsidian_prism_android: yields visual shell/home styling when Custom Theme is ON and restores cleanly when OFF', async (t) => {
  const { sandbox, doc, localStorage, loadedChannels, cleanup } = createDomSandbox();
  t.after(cleanup);

  const adapterCode = fs.readFileSync(ADAPTER_PATH, 'utf8');
  vm.runInContext(adapterCode, sandbox, { filename: ADAPTER_PATH });
  await flushMicrotasksAndTimers(120);
  await flushMicrotasksAndTimers(120);

  // Baseline: Custom Theme is OFF -> Obsidian Prism owns visual theme + telemetry is active.
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-palette'), 'obsidian');
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-home'), 'classic');
  assert.equal(sandbox.__agPrismAndroid.getConfig().palette, 'obsidian');
  assert.equal(sandbox.__agPrismAndroid.getConfig().telemetryModule, 'auto');
  assert.equal(loadedChannels.includes('telemetry'), true);

  // Custom Theme turns ON -> sets data-agy-custom-theme="1" & dispatches toggle event.
  doc.documentElement.setAttribute('data-agy-custom-theme', '1');
  sandbox.dispatchEvent(new sandbox.CustomEvent('agy-custom-theme-toggle', { detail: { enabled: true } }));
  await flushMicrotasksAndTimers(60);

  // Visual palette & home layout yield to host while persisted config & Context Vial remain untouched.
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-palette'), 'host');
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-home'), 'off');
  assert.equal(sandbox.__agPrismAndroid.getConfig().palette, 'obsidian');
  assert.equal(JSON.parse(localStorage.getItem('ag-prism:config')).palette, 'obsidian');
  assert.equal(localStorage.getItem('ag_obsidian_prism_config_v1'), null);
  assert.equal(sandbox.__agPrismAndroid.getConfig().telemetryModule, 'auto');

  // Theme switch event while Custom Theme is ON must keep yielding visuals to Custom Theme.
  sandbox.dispatchEvent(new sandbox.CustomEvent('ag-prism-theme-switch', { detail: { mode: 'dark' } }));
  await flushMicrotasksAndTimers(40);
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-palette'), 'host');
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-home'), 'off');
  assert.equal(JSON.parse(localStorage.getItem('ag_obsidian_prism_config_v1')).palette, 'obsidian');
  assert.equal(JSON.parse(localStorage.getItem('ag-prism:config')).palette, 'obsidian');

  // Custom Theme turns back OFF -> Obsidian Prism visuals restore immediately.
  doc.documentElement.removeAttribute('data-agy-custom-theme');
  sandbox.dispatchEvent(new sandbox.CustomEvent('agy-custom-theme-toggle', { detail: { enabled: false } }));
  await flushMicrotasksAndTimers(60);

  assert.equal(doc.documentElement.getAttribute('data-ag-cs-palette'), 'obsidian');
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-home'), 'classic');
  assert.equal(sandbox.__agPrismAndroid.getConfig().telemetryModule, 'auto');
});
