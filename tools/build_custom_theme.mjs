#!/usr/bin/env node
/**
 * Compiles antigravity-custom-theme-mod themes.json + engine/{core,studio,boot,reveal}.js
 * into web/src/custom_theme/dist/ for Android WebView consumption.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const CT_ROOT = path.join(PROJECT_ROOT, 'third_party', 'antigravity-custom-theme-mod');
const THEMES_DIR = path.join(CT_ROOT, 'themes');
const ENGINE_DIR = path.join(CT_ROOT, 'engine');
const OUT_DIR = path.join(PROJECT_ROOT, 'web', 'src', 'custom_theme', 'dist');

const ASSET_KEYS = [
  'wallpaper',
  'wallpaperVideo',
  'sticker',
  'cornerSvg',
  'userAvatar',
  'agentAvatar',
];
const THEMES_PLACEHOLDER = '/*__THEMES_PLACEHOLDER__*/{}';
const BOOT_ASSETS_PLACEHOLDER = '/*__BOOT_ASSETS_PLACEHOLDER__*/{}';
const BUILD_VER_PLACEHOLDER = '/*__BUILD_VER_PLACEHOLDER__*/"dev"';
const LAZY_MODULES = ['studio.js', 'boot.js', 'reveal.js'];

function compactJs(src) {
  const out = [];
  for (const line of String(src).split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (
      trimmed === '//' ||
      trimmed.startsWith('// ') ||
      trimmed.startsWith('//=') ||
      trimmed.startsWith('//-')
    ) {
      continue;
    }
    out.push(trimmed);
  }
  return out.join('\n') + '\n';
}

function percentEncodeSvg(svgText) {
  const bytes = Buffer.from(svgText, 'utf8');
  const hex = '0123456789ABCDEF';
  let out = 'data:image/svg+xml,';
  for (const b of bytes) {
    const keep =
      (b >= 0x30 && b <= 0x39) ||
      (b >= 0x41 && b <= 0x5a) ||
      (b >= 0x61 && b <= 0x7a) ||
      b === 0x2d ||
      b === 0x5f ||
      b === 0x2e ||
      b === 0x7e;
    if (keep) {
      out += String.fromCharCode(b);
    } else {
      out += '%' + hex[b >> 4] + hex[b & 0x0f];
    }
  }
  return out;
}

function normalizeRelAsset(trimmed) {
  return trimmed.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
}

function resolveAssetValue(val) {
  if (typeof val !== 'string') return val;
  const trimmed = val.trim();
  if (
    !trimmed ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://')
  ) {
    return trimmed;
  }
  const assetPath = path.isAbsolute(trimmed)
    ? trimmed
    : path.join(THEMES_DIR, trimmed);
  if (!fs.existsSync(assetPath) || !fs.statSync(assetPath).isFile()) {
    throw new Error(`Theme asset not found: ${trimmed} (resolved: ${assetPath})`);
  }
  if (path.extname(assetPath).toLowerCase() === '.svg') {
    return percentEncodeSvg(fs.readFileSync(assetPath, 'utf8'));
  }
  return normalizeRelAsset(trimmed);
}

function buildBootAssets() {
  const candidates = [
    ['starfieldBg', 'assets/starfield-boot-bg.jpg'],
    ['agyColorIcon', 'assets/agy-icon-color.png'],
    ['voice1', 'assets/voice/tawa_voice1.mp3'],
    ['voice2', 'assets/voice/tawa_voice2.mp3'],
    ['voice3', 'assets/voice/tawa_voice3.mp3'],
    ['voice4', 'assets/voice/tawa_voice4.mp3'],
    ['greetingFontVi', 'assets/fonts/mali-500-vi.woff2'],
    ['greetingFontLatinExt', 'assets/fonts/mali-500-latin-ext.woff2'],
    ['greetingFontLatin', 'assets/fonts/mali-500-latin.woff2'],
  ];
  const boot = {};
  for (const [key, rel] of candidates) {
    const full = path.join(THEMES_DIR, rel);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      boot[key] = rel;
    }
  }
  return boot;
}

function sha256Hex(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

function main() {
  const themesJsonPath = path.join(THEMES_DIR, 'themes.json');
  const corePath = path.join(ENGINE_DIR, 'core.js');
  if (!fs.existsSync(themesJsonPath)) {
    throw new Error(`themes.json missing at ${themesJsonPath}`);
  }
  if (!fs.existsSync(corePath)) {
    throw new Error(`engine/core.js missing at ${corePath}`);
  }

  const rawThemes = JSON.parse(fs.readFileSync(themesJsonPath, 'utf8'));
  const resolvedThemes = {};
  for (const [name, cfg] of Object.entries(rawThemes)) {
    const copy = { ...cfg };
    for (const key of ASSET_KEYS) {
      if (copy[key] !== undefined) {
        copy[key] = resolveAssetValue(copy[key]);
      }
    }
    resolvedThemes[name] = copy;
  }

  let coreSrc = fs.readFileSync(corePath, 'utf8');
  if (!coreSrc.includes(THEMES_PLACEHOLDER)) {
    throw new Error(`Placeholder missing in core.js: ${THEMES_PLACEHOLDER}`);
  }
  coreSrc = coreSrc.replace(THEMES_PLACEHOLDER, JSON.stringify(resolvedThemes));
  if (coreSrc.includes(BOOT_ASSETS_PLACEHOLDER)) {
    coreSrc = coreSrc.replace(
      BOOT_ASSETS_PLACEHOLDER,
      JSON.stringify(buildBootAssets())
    );
  }

  const hash = crypto.createHash('sha256');
  const lazyOutputs = {};
  for (const modName of LAZY_MODULES) {
    const srcPath = path.join(ENGINE_DIR, modName);
    if (!fs.existsSync(srcPath)) {
      throw new Error(`Lazy module missing: ${srcPath}`);
    }
    const compacted = compactJs(fs.readFileSync(srcPath, 'utf8'));
    new vm.Script(compacted, { filename: modName });
    hash.update(compacted, 'utf8');
    lazyOutputs[modName] = compacted;
  }

  const preCompact = compactJs(coreSrc);
  hash.update(preCompact, 'utf8');
  const buildVer = hash.digest('hex').slice(0, 8);
  const finalCore = preCompact.includes(BUILD_VER_PLACEHOLDER)
    ? preCompact.replace(BUILD_VER_PLACEHOLDER, JSON.stringify(buildVer))
    : preCompact;
  new vm.Script(finalCore, { filename: 'core.js' });

  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const outputs = { 'core.js': finalCore, ...lazyOutputs };
  const manifestFiles = {};
  for (const [file, code] of Object.entries(outputs)) {
    const outPath = path.join(OUT_DIR, file);
    fs.writeFileSync(outPath, code, 'utf8');
    manifestFiles[file] = {
      bytes: Buffer.byteLength(code, 'utf8'),
      sha256: sha256Hex(code),
    };
    console.log(`[custom-theme] built ${file} (${manifestFiles[file].bytes} bytes)`);
  }

  const manifest = {
    buildVer,
    themes: Object.keys(resolvedThemes),
    files: manifestFiles,
  };
  fs.writeFileSync(
    path.join(OUT_DIR, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
    'utf8'
  );
}

main();
