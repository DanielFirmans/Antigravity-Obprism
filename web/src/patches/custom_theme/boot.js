/* Boot loader for Custom Theme Mod core engine on Android WebView. */
function loadCustomThemeCore() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.__agCustomThemeAndroidLoaded) return Promise.resolve(true);

  ensureCustomThemeAndroidCss();

  if (typeof window.__agCustomThemeLoadCoreOverride === 'function') {
    window.__agCustomThemeAndroidLoaded = true;
    return Promise.resolve(window.__agCustomThemeLoadCoreOverride('./generated/custom-theme/core.js'));
  }

  if (typeof document === 'undefined' || !document.createElement) return Promise.resolve(false);
  return new Promise(function (resolve) {
    var script = document.createElement('script');
    script.src = './generated/custom-theme/core.js';
    script.async = false;
    script.setAttribute('data-agy-custom-theme-core', '1');
    script.onload = function () {
      window.__agCustomThemeAndroidLoaded = true;
      resolve(true);
    };
    script.onerror = function () {
      resolve(false);
    };
    (document.head || document.documentElement || document.body).appendChild(script);
  });
}

if (typeof window !== 'undefined') {
  window.__agCustomThemeAndroid = {
    loadCore: loadCustomThemeCore,
    ensureCss: ensureCustomThemeAndroidCss,
  };
  loadCustomThemeCore();
}
