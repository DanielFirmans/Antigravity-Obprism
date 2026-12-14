#!/usr/bin/env node
/**
 * Compiles Obsidian Prism browser channels into standalone precompiled JS
 * files under web/src/obsidian_prism/dist/ for Android WebView consumption.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const PRISM_ROOT = path.join(PROJECT_ROOT, 'third_party', 'obsidian-prism');
const OUT_DIR = path.join(PROJECT_ROOT, 'web', 'src', 'obsidian_prism', 'dist');

const require = createRequire(import.meta.url);
const cdp = require(path.join(PRISM_ROOT, 'cdp.js'));

const ANDROID_BASE_CONFIG = Object.freeze({
  configVersion: 2,
  language: 'auto',
  themeOverride: 'auto',
  palette: 'obsidian',
  lightPreset: 'crystal',
  darkAura: 'subtle',
  darkAuraStyle: 'prism',
  motionLevel: 'subtle',
  targetFps: '60',
  performanceMode: 'performance',
  cornerStyle: 'balanced',
  accentTone: 'follow',
  ambientIntensity: '100',
  logoInk: 'accent',
  homeLayout: 'classic',
  homeRipple: false,
  homeGlow: false,
  convRipple: 'off',
  composerRestyle: true,
  sidebarRestyle: true,
  smoothCaret: false,
  scrollBottomMotion: 'instant',
  mascot: 'off',
  periodicModelPicker: 'off',
  effortSliderModule: 'auto',
  telemetryModule: 'auto',
  telemetryQuotaMode: 'compact',
  workbenchEnhancer: 'off',
  prismDock: 'on',
  prismDockPinned: false,
  hostPerf: 'on',
  omniModule: 'off',
  sidebarStudio: 'off',
  thoughtTranslate: 'off',
  inlineDiff: 'off',
  projectPartitions: 'off',
  sidePanelVerticalTabs: 'off',
  promptEnhancer: 'off',
  contextGuard: 'off',
  composerDrafts: 'off',
  contextMenu: false,
  autoUpdate: 'off',
  storageGuard: 'off',
  showDownloadableContent: false,
  hiddenDockTabs: 'wallpaper,ai',
  features: {
    wallpaper: false,
    mascot: true,
    ai: false,
  },
});

const CHANNEL_SPECS = [
  {
    id: 'core',
    file: 'ch1-core.js',
    build: () => cdp.buildInjectExpression(ANDROID_BASE_CONFIG, { noDiskCache: true }),
  },
  {
    id: 'prismDock',
    file: 'ch20-prism-dock.js',
    build: () => cdp.buildPrismDockExpression(ANDROID_BASE_CONFIG, { noDiskCache: true }),
  },
  {
    id: 'workbenchEnhancer',
    file: 'ch15-workbench-enhancer.js',
    build: () =>
      cdp.buildWorkbenchEnhancerChannelExpression(
        {
          ...ANDROID_BASE_CONFIG,
          workbenchEnhancer: 'on',
          motionLevel: 'standard',
          scrollBottomMotion: 'smooth',
        },
        { noDiskCache: true }
      ),
  },
  {
    id: 'effortSlider',
    file: 'ch14-effort-slider.js',
    build: () =>
      cdp.buildEffortSliderChannelExpression(
        { ...ANDROID_BASE_CONFIG, effortSliderModule: 'on' },
        { noDiskCache: true }
      ),
  },
  {
    id: 'telemetry',
    file: 'ch13-telemetry.js',
    build: () =>
      cdp.buildTelemetryChannelExpression(
        { ...ANDROID_BASE_CONFIG, telemetryModule: 'on' },
        { noDiskCache: true }
      ),
  },
  {
    id: 'mascot',
    file: 'ch10-mascot.js',
    build: () =>
      cdp.buildMascotChannelExpression(
        {
          ...ANDROID_BASE_CONFIG,
          mascot: 'crab',
          features: { ...ANDROID_BASE_CONFIG.features, mascot: true },
        },
        { noDiskCache: true }
      ),
  },
  {
    id: 'periodicPicker',
    file: 'ch8-periodic-2d.js',
    build: () =>
      cdp.buildPeriodicPickerExpression(
        { ...ANDROID_BASE_CONFIG, periodicModelPicker: 'standard' },
        { noDiskCache: true }
      ),
  },
  {
    id: 'visualAccents',
    file: 'ch21-visual-accents.js',
    build: () =>
      cdp.buildVisualAccentsExpression(
        {
          ...ANDROID_BASE_CONFIG,
          userBubbleStyle: 'prism',
          permissionIconTone: 'duotone',
        },
        { noDiskCache: true }
      ),
  },
  {
    id: 'hostPerf',
    file: 'ch26-host-perf.js',
    build: () => cdp.buildHostPerfChannel(ANDROID_BASE_CONFIG, { noDiskCache: true }),
  },
];

function wrapChannelExpression(channelId, expr) {
  return (
    `/* Obsidian Prism Android Channel: ${channelId} */\n` +
    `${expr}\n`
  );
}

function sha256Hex(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

function main() {
  if (!fs.existsSync(PRISM_ROOT)) {
    throw new Error(`Obsidian Prism checkout missing at ${PRISM_ROOT}`);
  }

  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const manifestChannels = {};
  for (const spec of CHANNEL_SPECS) {
    const rawExpr = spec.build();
    if (typeof rawExpr !== 'string' || !rawExpr.trim()) {
      throw new Error(`Channel "${spec.id}" produced an empty expression`);
    }
    const wrapped = wrapChannelExpression(spec.id, rawExpr);
    // Validate compiled JS syntax before writing to disk.
    new vm.Script(wrapped, { filename: spec.file });

    const outPath = path.join(OUT_DIR, spec.file);
    fs.writeFileSync(outPath, wrapped, 'utf8');

    const bytes = Buffer.byteLength(wrapped, 'utf8');
    manifestChannels[spec.id] = {
      file: spec.file,
      bytes,
      sha256: sha256Hex(wrapped),
    };
    console.log(`[obsidian-prism] built ${spec.file} (${bytes} bytes)`);
  }

  const manifest = {
    version: String(cdp.PLUGIN_VERSION || '1.0.9'),
    generatedAt: new Date().toISOString(),
    defaults: ANDROID_BASE_CONFIG,
    channels: manifestChannels,
  };
  const manifestPath = path.join(OUT_DIR, 'manifest.json');
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`[obsidian-prism] wrote ${path.relative(PROJECT_ROOT, manifestPath)}`);
}

main();
