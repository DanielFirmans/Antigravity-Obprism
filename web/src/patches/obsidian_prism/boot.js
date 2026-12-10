/* Entry point for Obsidian Prism UI integration inside Android WebView. */
function scheduleIdleTask(fn) {
  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(fn, { timeout: 1200 });
  } else if (typeof setTimeout === 'function') {
    setTimeout(fn, 200);
  } else {
    fn();
  }
}

function bootObsidianPrism() {
  if (typeof window === 'undefined') return;
  try {
    if (window.self !== window.top) return;
  } catch (e) {
    return;
  }
  if (window.__agPrismAndroidBooted) return;
  window.__agPrismAndroidBooted = true;

  ensureHostMarkers();
  installThemeToggleShim();
  installBridges();
  mountMobileUi();

  var initialCfg = readConfig();
  syncAgPrismStorage(initialCfg);
  syncAndroidTheme(initialCfg, false);

  window.__agPrismAndroid = {
    version: PRISM_VERSION + '-android',
    getConfig: readConfig,
    patchConfig: function (patch) {
      var next = patchConfig(patch);
      applyConfigLive(next, {
        explicitTheme: Boolean(patch && Object.prototype.hasOwnProperty.call(patch, 'themeOverride') && patch.themeOverride !== 'auto'),
      });
      return next;
    },
    resetConfig: function () {
      var next = resetConfig(true);
      applyConfigLive(next, { explicitTheme: false });
      return next;
    },
    openDock: function (opts) {
      if (window.__agPrismDock && typeof window.__agPrismDock.open === 'function') {
        return window.__agPrismDock.open(opts || {});
      }
      return loadScriptOnce('prismDock').then(function () {
        patchDockShadowCss();
        return window.__agPrismDock && typeof window.__agPrismDock.open === 'function'
          ? window.__agPrismDock.open(opts || {})
          : false;
      });
    },
    toggleDock: toggleMobileDock,
  };

  loadScriptOnce('core').then(function (coreRes) {
    if (!coreRes || !coreRes.ok) return;
    var cfgAfterCore = readConfig();
    applyConfigLive(cfgAfterCore, { skipDynamic: true });

    scheduleIdleTask(function () {
      loadScriptOnce('prismDock').then(function (dockRes) {
        if (dockRes && dockRes.ok) {
          try {
            if (window.__agPrismDock && typeof window.__agPrismDock.sync === 'function') {
              window.__agPrismDock.sync(readConfig());
            }
          } catch (e) {}
          patchDockShadowCss();
        }
        scheduleIdleTask(function () {
          syncDynamicChannels(readConfig());
        });
      });
    });
  });
}

bootObsidianPrism();
