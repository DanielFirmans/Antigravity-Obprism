# Third-Party Notices

This project includes third-party software components under the terms of their respective licenses.

---

## Obsidian Prism (`third_party/obsidian-prism`)

- **Upstream Repository:** <https://github.com/RMvdesi/obsidian-prism>
- **Author:** RMvdesi
- **Version:** `1.0.9`
- **Pinned Commit:** `f7568cea57672d0d51dcee96d4f2e52b4a87601e`
- **License:** `GPL-3.0-only` (full license text in [`third_party/obsidian-prism/LICENSE`](third_party/obsidian-prism/LICENSE))

### Android Integration Summary

Obsidian Prism's browser UI channels are precompiled offline by [`tools/build_obsidian_prism.mjs`](tools/build_obsidian_prism.mjs) into `web/src/obsidian_prism/dist/` and packaged into `web/generated/obsidian-prism/` for Android WebView execution (without Node.js daemon/CDP sidecars):

- `ch1-core.js` — Core optical theme/spring choreography engine
- `ch8-periodic-2d.js` — 2D periodic model picker (loaded on demand)
- `ch10-mascot.js` — Companion mascot rig (loaded on demand)
- `ch13-telemetry.js` — Telemetry vial overlay
- `ch14-effort-slider.js` — Reasoning effort slider
- `ch15-workbench-enhancer.js` — Sidebar and host workbench styling/motion enhancer
- `ch20-prism-dock.js` — Floating Prism Dock settings & customization UI
- `ch21-visual-accents.js` — User bubble / permission tone visual accents (loaded on demand)
- `ch26-host-perf.js` — Host performance & media reclaim guards
- `manifest.json` — Channel byte-size and SHA-256 build manifest

Browser-side Android WebView integration logic (`localStorage` config & snapshots, `window.Android` theme synchronization, local RPC bridge shims, and the mobile floating trigger/drawer CSS) resides in [`web/src/patches/obsidian_prism/`](web/src/patches/obsidian_prism/).
