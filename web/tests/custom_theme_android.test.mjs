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
const ADAPTER_PATH = path.join(GEN_DIR, 'patches', 'custom_theme_android.js');
const CORE_PATH = path.join(GEN_DIR, 'custom-theme', 'core.js');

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
  };
}

function createSandbox() {
  const timeouts = new Set();
  const intervals = new Set();
  const rafs = new Set();
  const observers = new Set();

  function makeEl(tag) {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    const classes = new Set();
    let idVal = '';
    let textVal = '';

    const el = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      nodeName: String(tag).toUpperCase(),
      parentNode: null,
      parentElement: null,
      childNodes: children,
      dataset: {},
      style: {
        _props: new Map(),
        cssText: '',
        setProperty(k, v) { this._props.set(String(k), String(v)); },
        getPropertyValue(k) { return this._props.get(String(k)) || ''; },
        removeProperty(k) { this._props.delete(String(k)); },
      },
      classList: {
        add(...cs) { cs.forEach((c) => c && classes.add(c)); attrs.set('class', [...classes].join(' ')); },
        remove(...cs) { cs.forEach((c) => classes.delete(c)); attrs.set('class', [...classes].join(' ')); },
        contains(c) { return classes.has(c); },
        toggle(c, force) {
          const next = force === undefined ? !classes.has(c) : Boolean(force);
          if (next) classes.add(c); else classes.delete(c);
          attrs.set('class', [...classes].join(' '));
          return next;
        },
      },
      get id() { return idVal; },
      set id(v) { idVal = String(v || ''); attrs.set('id', idVal); },
      get className() { return [...classes].join(' '); },
      set className(v) {
        classes.clear();
        String(v || '').split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
        attrs.set('class', [...classes].join(' '));
      },
      get children() { return children.filter((c) => c.nodeType === 1); },
      get firstChild() { return children[0] || null; },
      get firstElementChild() { return children.find((c) => c.nodeType === 1) || null; },
      get nextSibling() {
        if (!el.parentNode) return null;
        const sibs = el.parentNode.childNodes;
        const idx = sibs.indexOf(el);
        return idx >= 0 ? (sibs[idx + 1] || null) : null;
      },
      get isConnected() {
        let p = el;
        while (p) {
          if (p === doc.documentElement) return true;
          p = p.parentNode;
        }
        return false;
      },
      get textContent() {
        return textVal + children.map((c) => c.textContent || '').join('');
      },
      set textContent(v) {
        textVal = String(v ?? '');
        children.length = 0;
      },
      get innerHTML() {
        return textVal;
      },
      set innerHTML(v) {
        textVal = String(v ?? '');
        children.length = 0;
        // Materialize sidebar power pill + media tags needed for lifecycle assertions.
        if (textVal.includes('id="agy-sidebar-power-pill"')) {
          const span = makeEl('span');
          span.id = 'agy-sidebar-power-pill';
          span.setAttribute('aria-checked', textVal.includes('aria-checked="true"') ? 'true' : 'false');
          span.textContent = textVal.includes('>ON<') ? 'ON' : 'OFF';
          el.appendChild(span);
        }
        if (textVal.includes('id="agy-live-bg-video"')) {
          const wrap = makeEl('div');
          wrap.id = 'agy-live-media-wrap';
          const vid = makeEl('video');
          vid.id = 'agy-live-bg-video';
          vid.loop = false;
          vid.muted = false;
          vid.defaultMuted = false;
          vid.volume = 1;
          vid.playsInline = false;
          vid.duration = 60;
          vid.currentTime = 0;
          vid.paused = true;
          vid.ended = false;
          vid.playCount = 0;
          vid.pause = () => {
            vid.paused = true;
          };
          vid.load = () => {};
          vid.play = () => {
            vid.paused = false;
            vid.ended = false;
            vid.playCount += 1;
            return Promise.resolve();
          };
          const img = makeEl('img');
          img.id = 'agy-live-bg-img';
          const scrim = makeEl('div');
          scrim.id = 'agy-live-scrim';
          wrap.appendChild(vid);
          wrap.appendChild(img);
          wrap.appendChild(scrim);
          const canvas = makeEl('canvas');
          canvas.id = 'agy-sketch-reveal-canvas';
          el.appendChild(wrap);
          el.appendChild(canvas);
        }
      },
      setAttribute(k, v) {
        const key = String(k);
        attrs.set(key, String(v));
        if (key === 'id') idVal = String(v);
        if (key === 'class') el.className = String(v);
      },
      getAttribute(k) {
        const key = String(k);
        if (key === 'id' && idVal) return idVal;
        return attrs.has(key) ? attrs.get(key) : null;
      },
      hasAttribute(k) {
        return attrs.has(String(k));
      },
      removeAttribute(k) {
        attrs.delete(String(k));
        if (k === 'id') idVal = '';
      },
      appendChild(c) {
        if (!c) return c;
        if (c.parentNode) c.parentNode.removeChild(c);
        c.parentNode = el;
        c.parentElement = el;
        children.push(c);
        return c;
      },
      insertBefore(c, ref) {
        if (!ref) return el.appendChild(c);
        const idx = children.indexOf(ref);
        if (idx < 0) return el.appendChild(c);
        if (c.parentNode) c.parentNode.removeChild(c);
        c.parentNode = el;
        c.parentElement = el;
        children.splice(idx, 0, c);
        return c;
      },
      removeChild(c) {
        const idx = children.indexOf(c);
        if (idx >= 0) {
          children.splice(idx, 1);
          c.parentNode = null;
          c.parentElement = null;
        }
        return c;
      },
      remove() {
        el.parentNode?.removeChild(el);
      },
      querySelector(sel) {
        return el.querySelectorAll(sel)[0] || null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (root) => {
          for (const ch of root.childNodes) {
            if (ch.nodeType === 1) {
              if (matchesSimple(ch, sel)) out.push(ch);
              walk(ch);
            }
          }
        };
        walk(el);
        return out;
      },
      closest(sel) {
        let cur = el;
        while (cur) {
          if (matchesSimple(cur, sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      getBoundingClientRect() { return { top: 0, left: 0, width: 390, height: 844, right: 390, bottom: 844 }; },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, new Set());
        listeners.get(ev).add(fn);
      },
      removeEventListener(ev, fn) { listeners.get(ev)?.delete(fn); },
      dispatchEvent(ev) {
        for (const fn of listeners.get(ev.type) || []) fn.call(el, ev);
      },
      click() {
        el.dispatchEvent({ type: 'click', target: el, preventDefault() {}, stopPropagation() {} });
      },
    };
    return el;
  }

  function matchesSimple(el, selList) {
    for (const raw of String(selList || '').split(',')) {
      const s = raw.trim();
      if (!s) continue;
      if (/^[a-zA-Z0-9_-]+$/.test(s) && el.tagName === s.toUpperCase()) return true;
      if (s.startsWith('#') && el.id === s.slice(1)) return true;
      if (s.startsWith('.') && el.classList.contains(s.slice(1))) return true;
      const attrM = s.match(/^\[([^\]=]+)(?:="([^"]*)")?\]$/);
      if (attrM) {
        if (!el.hasAttribute(attrM[1])) continue;
        if (attrM[2] !== undefined && el.getAttribute(attrM[1]) !== attrM[2]) continue;
        return true;
      }
    }
    return false;
  }

  const docListeners = new Map();
  const doc = {
    hidden: false,
    readyState: 'complete',
    documentElement: makeEl('html'),
    head: makeEl('head'),
    body: makeEl('body'),
    createElement(t) { return makeEl(t); },
    getElementById(id) { return doc.documentElement.querySelector('#' + id); },
    querySelector(sel) { return doc.documentElement.querySelector(sel); },
    querySelectorAll(sel) { return doc.documentElement.querySelectorAll(sel); },
    addEventListener(ev, fn) {
      if (!docListeners.has(ev)) docListeners.set(ev, new Set());
      docListeners.get(ev).add(fn);
    },
    removeEventListener(ev, fn) {
      docListeners.get(ev)?.delete(fn);
    },
    dispatchEvent(ev) {
      if (!ev || !ev.type) return true;
      for (const fn of docListeners.get(ev.type) || []) fn.call(doc, ev);
      return true;
    },
  };
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  // Build minimal host shell + sidebar navigation DOM matching core UI anchors.
  const shell = makeEl('div');
  shell.className = 'agy-shell';
  const nav = makeEl('div');
  nav.setAttribute('data-testid', 'sidebar-navigation-items');
  const navBtn = makeEl('button');
  const pluginsSpan = makeEl('span');
  pluginsSpan.textContent = 'Plugins';
  navBtn.appendChild(pluginsSpan);
  nav.appendChild(navBtn);
  shell.appendChild(nav);
  doc.body.appendChild(shell);

  const localStorage = createStorage();
  const androidCalls = [];

  class MockAbortController {
    constructor() { this.signal = { aborted: false }; }
    abort() { this.signal.aborted = true; }
  }

  const winListeners = new Map();
  class MockCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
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
    Map,
    Set,
    Promise,
    Uint8Array,
    URL: { createObjectURL: (b) => b, revokeObjectURL() {} },
    Blob,
    AbortController: MockAbortController,
    btoa: (str) => Buffer.from(str, 'binary').toString('base64'),
    atob: (b64) => Buffer.from(b64, 'base64').toString('binary'),
    performance: globalThis.performance,
    innerWidth: 390,
    innerHeight: 844,
    location: { href: 'https://127.0.0.1:45157/' },
    document: doc,
    localStorage,
    MutationObserver: class {
      constructor() { observers.add(this); }
      observe() {}
      disconnect() { observers.delete(this); }
    },
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    Image: class {},
    CustomEvent: MockCustomEvent,
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1', objectPosition: '50% 50%' }),
    addEventListener(ev, fn) {
      if (!winListeners.has(ev)) winListeners.set(ev, new Set());
      winListeners.get(ev).add(fn);
    },
    removeEventListener(ev, fn) {
      winListeners.get(ev)?.delete(fn);
    },
    dispatchEvent(ev) {
      if (!ev || !ev.type) return true;
      for (const fn of winListeners.get(ev.type) || []) fn.call(sandbox, ev);
      return true;
    },
    setTimeout(fn, ms, ...args) {
      const id = setTimeout(() => { timeouts.delete(id); fn(...args); }, ms);
      id.unref?.();
      timeouts.add(id);
      return id;
    },
    clearTimeout(id) { timeouts.delete(id); clearTimeout(id); },
    setInterval(fn, ms, ...args) {
      const id = setInterval(() => fn(...args), ms);
      id.unref?.();
      intervals.add(id);
      return id;
    },
    clearInterval(id) { intervals.delete(id); clearInterval(id); },
    requestAnimationFrame(fn) {
      const id = setTimeout(() => { rafs.delete(id); fn(performance.now()); }, 0);
      id.unref?.();
      rafs.add(id);
      return id;
    },
    cancelAnimationFrame(id) { rafs.delete(id); clearTimeout(id); },
    __AG_NATIVE_BRIDGE_TOKEN__: 'tok-test-123',
    Android: {
      listCustomThemeMedia(token) {
        androidCalls.push({ fn: 'list', token });
        return JSON.stringify({ ok: true, images: [], videos: [], audios: [] });
      },
      uploadCustomThemeMediaChunk(token, uploadId, idx, total, name, b64) {
        androidCalls.push({ fn: 'upload', token, uploadId, idx, total, name, b64Len: b64.length });
        const done = idx === total - 1;
        return JSON.stringify({
          ok: true,
          done,
          duplicate: false,
          url: done ? `user_media/1796900000000_${name}` : undefined,
          fileName: done ? `1796900000000_${name}` : undefined,
          name,
          kind: 'video',
        });
      },
      deleteCustomThemeMedia(token, url) {
        androidCalls.push({ fn: 'remove', token, url });
        return JSON.stringify({ ok: true, deleted: [url], media: { images: [], videos: [], audios: [] } });
      },
    },
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  sandbox.__agCustomThemeLoadCoreOverride = () => {
    const coreCode = fs.readFileSync(CORE_PATH, 'utf8');
    vm.runInContext(coreCode, ctx, { filename: CORE_PATH });
    return true;
  };

  function cleanup() {
    for (const id of timeouts) clearTimeout(id);
    for (const id of intervals) clearInterval(id);
    for (const id of rafs) clearTimeout(id);
  }

  return { sandbox, ctx, doc, localStorage, androidCalls, cleanup };
}

test('custom_theme_android: defaults to OFF, toggles ON/OFF cleanly, and chunks native uploads', async (t) => {
  const { sandbox, doc, localStorage, androidCalls, cleanup } = createSandbox();
  t.after(cleanup);

  const toggleEvents = [];
  sandbox.addEventListener('agy-custom-theme-toggle', (ev) => {
    toggleEvents.push(Boolean(ev && ev.detail && ev.detail.enabled));
  });

  const adapterCode = fs.readFileSync(ADAPTER_PATH, 'utf8');
  vm.runInContext(adapterCode, sandbox, { filename: ADAPTER_PATH });
  await new Promise((r) => setTimeout(r, 30));

  // 1. Default state on fresh install MUST be OFF
  assert.equal(sandbox.__AGY_MEDIA_BASE_URL__, './custom-theme');
  const coexistCss = doc.getElementById('ag-custom-theme-android-css');
  assert.ok(coexistCss, 'responsive/coexistence CSS must be injected');
  assert.match(coexistCss.textContent, /html\[data-agy-custom-theme="1"\]\[data-ag-cs-style\] > body \.agy-home:not\(#_\)/);
  assert.equal(doc.documentElement.hasAttribute('data-agy-custom-theme'), false, 'must not activate Custom Theme by default');
  assert.equal(doc.getElementById('antigravity-custom-theme-active'), null, 'must not inject active theme styles when OFF');
  assert.equal(doc.getElementById('agy-live-bg-layer'), null, 'must not mount video/wallpaper layer when OFF');

  const pill = doc.getElementById('agy-sidebar-power-pill');
  assert.ok(pill, 'sidebar Custom theme toggle pill must mount even when OFF');
  assert.equal(pill.textContent, 'OFF');
  assert.equal(pill.getAttribute('aria-checked'), 'false');

  // 2. Toggling pill ON activates Custom Theme & marks root attribute for Prism coexistence
  pill.click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(localStorage.getItem('agy_theme_enabled_v3'), 'true');
  assert.equal(doc.documentElement.getAttribute('data-agy-custom-theme'), '1');
  const activeStyleEl = doc.getElementById('antigravity-custom-theme-active');
  assert.ok(activeStyleEl, 'active theme CSS must inject when ON');
  assert.match(activeStyleEl.textContent, /html\[data-agy-custom-theme="1"\] \.agy-shell:not\(#_\)/);
  assert.match(activeStyleEl.textContent, /html\[data-agy-custom-theme="1"\] > body \.agy-home:not\(#_\)/);
  assert.match(activeStyleEl.textContent, /html\[data-agy-custom-theme="1"\] \.surface-composer-card:not\(#_\)/);
  assert.ok(doc.getElementById('agy-live-bg-layer'), 'live background layer must mount when ON');
  assert.equal(pill.textContent, 'ON');
  assert.equal(pill.getAttribute('aria-checked'), 'true');
  assert.deepEqual(toggleEvents, [true]);

  // 2b. Live Video plays with audio by default, loops cleanly before/on EOS, and resumes on host-resume
  sandbox.__AGY_INTERNAL__.applyTheme({
    themeEnabled: true,
    themeName: 'Furina Live',
    wpMode: 'video',
    wpEnabled: true,
  });
  await new Promise((r) => setTimeout(r, 30));
  const bgVid = doc.getElementById('agy-live-bg-video');
  assert.ok(bgVid, '#agy-live-bg-video must mount in video mode');
  assert.equal(bgVid.loop, true);
  assert.equal(bgVid.muted, false);
  assert.equal(bgVid.volume, 0.7);
  assert.equal(bgVid.playCount >= 1, true);

  // Near-end timeupdate wraps cleanly before MediaCodec EOS stall
  bgVid.duration = 60;
  bgVid.currentTime = 59.85;
  bgVid.dispatchEvent({ type: 'timeupdate', target: bgVid });
  assert.equal(bgVid.currentTime, 0, 'timeupdate near EOS must seek back to 0');

  // After debounce window, ended event must also seek to 0 and resume play()
  await new Promise((r) => setTimeout(r, 520));
  bgVid.currentTime = 60;
  bgVid.ended = true;
  bgVid.paused = true;
  const playsBeforeEnd = bgVid.playCount;
  bgVid.dispatchEvent({ type: 'ended', target: bgVid });
  assert.equal(bgVid.currentTime, 0, 'ended event must seek back to 0');
  assert.equal(bgVid.paused, false);
  assert.equal(bgVid.playCount > playsBeforeEnd, true);

  // Host resume wakes paused video back up
  bgVid.paused = true;
  const playsBeforeResume = bgVid.playCount;
  sandbox.dispatchEvent(new sandbox.CustomEvent('agy:host-resume'));
  assert.equal(bgVid.paused, false);
  assert.equal(bgVid.playCount > playsBeforeResume, true);

  // Video audio toggle & volume slider state updates video element live
  sandbox.__AGY_INTERNAL__.applyTheme({ videoSound: false });
  assert.equal(bgVid.muted, true);
  sandbox.__AGY_INTERNAL__.applyTheme({ videoSound: true, videoVol: 40 });
  assert.equal(bgVid.muted, false);
  assert.equal(bgVid.volume, 0.4);

  // 3. Toggling pill back OFF cleans up completely
  pill.click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(localStorage.getItem('agy_theme_enabled_v3'), 'false');
  assert.equal(doc.documentElement.hasAttribute('data-agy-custom-theme'), false);
  assert.equal(doc.getElementById('antigravity-custom-theme-active'), null);
  assert.equal(doc.getElementById('agy-live-bg-layer'), null);
  assert.equal(pill.textContent, 'OFF');
  assert.deepEqual(toggleEvents, [true, false]);

  // 3b. Studio inline Live Video / Static Image preset tabs & bundled themes check
  const studioPath = path.join(GEN_DIR, 'custom-theme', 'studio.js');
  const themesPath = path.resolve(WEB_DIR, '..', 'third_party/antigravity-custom-theme-mod/themes/themes.json');
  const studioSrc = fs.readFileSync(studioPath, 'utf8');
  const themesObj = JSON.parse(fs.readFileSync(themesPath, 'utf8'));
  const liveVideoKeys = Object.keys(themesObj).filter((k) => Boolean(themesObj[k]?.wallpaperVideo));
  const staticImageKeys = Object.keys(themesObj).filter((k) => !themesObj[k]?.wallpaperVideo);
  assert.equal(liveVideoKeys.includes('Furina Live'), true);
  assert.equal(liveVideoKeys.includes('Gemini-chan Live'), true);
  assert.equal(staticImageKeys.length >= 2, true);
  assert.match(studioSrc, /id="agy-presets-tab-image"/);
  assert.match(studioSrc, /id="agy-presets-tab-video"/);
  assert.match(studioSrc, /id="agy-video-sound-toggle"/);
  assert.match(studioSrc, /id="agy-video-vol-slider"/);
  assert.match(studioSrc, /Live Video \(\$\{videoCount\}\)/);
  assert.match(studioSrc, /Static Image \(\$\{imageCount\}\)/);
  assert.match(studioSrc, /switchWallpaperMode\('video'\)/);

  // 4. Native media bridge chunks large binaries >512KB with __AG_NATIVE_BRIDGE_TOKEN__
  const bigBytes = new Uint8Array(600 * 1024);
  bigBytes.fill(0x41);
  const fakeFile = {
    name: 'test_clip.mp4',
    arrayBuffer: async () => bigBytes.buffer,
  };
  const upRes = await sandbox.__AGY_ANDROID_MEDIA__.upload(fakeFile, 'fallback.mp4');
  assert.equal(upRes.ok, true);
  assert.match(upRes.url, /^user_media\/\d+_test_clip\.mp4$/);
  const uploadCalls = androidCalls.filter((c) => c.fn === 'upload');
  assert.equal(uploadCalls.length, 2, '600KB file must split into two 512KB/88KB chunks');
  assert.equal(uploadCalls[0].token, 'tok-test-123');
  assert.equal(uploadCalls[0].idx, 0);
  assert.equal(uploadCalls[1].idx, 1);

  await sandbox.__AGY_ANDROID_MEDIA__.list();
  await sandbox.__AGY_ANDROID_MEDIA__.remove(upRes.url);
  assert.equal(androidCalls.some((c) => c.fn === 'list' && c.token === 'tok-test-123'), true);
  assert.equal(androidCalls.some((c) => c.fn === 'remove' && c.token === 'tok-test-123'), true);
});
