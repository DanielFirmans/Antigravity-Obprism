package com.agy.ui.webview;

import android.util.Log;

import com.agy.bridge.AndroidBridge;
import com.agy.theme.ThemeManager;

import org.json.JSONObject;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Injects the boot config and the startup_ready script ahead of the app UI. */
public final class AppHtmlInjector {

    private static final String TAG = "WebViewHost";

    /** Web layer generates the ready signal under generated/patches. */
    private static final String READY_SCRIPT = "./generated/patches/startup_ready.js";
    private static final Pattern VIEWPORT_META_PATTERN =
            Pattern.compile("(?i)<meta\\s+name=\"viewport\"[^>]*>");
    private static final String ULTRA_DESKTOP_STYLE =
            "<style id=\"ag-ultra-desktop-css\">html.ag-ultra-desktop{"
                    + "-webkit-text-size-adjust:100%!important;"
                    + "text-size-adjust:100%!important;}</style>";
    private static final String CSP = "default-src 'self' https: data: blob:; "
            + "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; "
            + "style-src 'self' 'unsafe-inline' https:; "
            + "img-src 'self' https: http://localhost:* http://127.0.0.1:* data: blob:; "
            + "media-src 'self' https: http://localhost:* http://127.0.0.1:* data: blob:; "
            + "font-src 'self' https: data:; "
            + "connect-src 'self' https: wss: http://localhost:* http://127.0.0.1:* ws://localhost:* ws://127.0.0.1:*; "
            + "frame-src https: http://localhost:* http://127.0.0.1:* data: blob:; "
            + "worker-src 'self' blob:; object-src 'none'; base-uri 'self'";

    private AppHtmlInjector() {
    }

    public static String buildUltraDesktopViewportContent(boolean fixedZoom, float fixedScale) {
        return buildUltraDesktopViewportContent(fixedZoom, fixedScale, WebSettingsFactory.ULTRA_DESKTOP_WIDTH_PX);
    }

    public static String buildUltraDesktopViewportContent(boolean fixedZoom, float fixedScale,
                                                          int viewportWidthPx) {
        int width = viewportWidthPx > 0 ? viewportWidthPx : WebSettingsFactory.ULTRA_DESKTOP_WIDTH_PX;
        String scaleStr = String.format(Locale.US, "%.4f", fixedScale);
        if (fixedZoom) {
            return "width=" + width
                    + ", initial-scale=" + scaleStr
                    + ", minimum-scale=" + scaleStr
                    + ", maximum-scale=" + scaleStr
                    + ", user-scalable=no, viewport-fit=cover, interactive-widget=resizes-content";
        }
        return "width=" + width
                + ", initial-scale=" + scaleStr
                + ", viewport-fit=cover, interactive-widget=resizes-content";
    }

    public static String inject(String html, AndroidBridge bridge, ThemeManager theme) {
        boolean ultraDesktop = bridge != null && bridge.isUltraDesktopMode();
        return inject(html, bridge, theme, ultraDesktop);
    }

    public static String inject(String html, AndroidBridge bridge, ThemeManager theme,
                                boolean ultraDesktop) {
        boolean fixedZoom = bridge != null && bridge.isUltraDesktopFixedZoom();
        int width = WebSettingsFactory.ULTRA_DESKTOP_WIDTH_PX;
        return inject(html, bridge, theme, ultraDesktop, fixedZoom, 0.3611f, width);
    }

    public static String inject(String html, AndroidBridge bridge, ThemeManager theme,
                                boolean ultraDesktop, boolean fixedZoom, float fixedScale) {
        return inject(html, bridge, theme, ultraDesktop, fixedZoom, fixedScale,
                WebSettingsFactory.ULTRA_DESKTOP_WIDTH_PX);
    }

    public static String inject(String html, AndroidBridge bridge, ThemeManager theme,
                                boolean ultraDesktop, boolean fixedZoom, float fixedScale,
                                int viewportWidthPx) {
        boolean needViewportMetaInBoot = false;
        int targetWidth = viewportWidthPx > 0 ? viewportWidthPx : WebSettingsFactory.ULTRA_DESKTOP_WIDTH_PX;
        String viewportMeta = ultraDesktop
                ? "<meta name=\"viewport\" content=\""
                        + buildUltraDesktopViewportContent(fixedZoom, fixedScale, targetWidth) + "\" />"
                : "";
        if (ultraDesktop) {
            Matcher m = VIEWPORT_META_PATTERN.matcher(html);
            if (m.find()) {
                html = m.replaceFirst(Matcher.quoteReplacement(viewportMeta));
            } else {
                needViewportMetaInBoot = true;
            }
        }
        String boot;
        try {
            JSONObject config = new JSONObject(bridge.getConfig());
            JSONObject endpoints = new JSONObject();
            String base = bridge.getEngineBaseUrl();
            endpoints.put("core", base);
            endpoints.put("core_http", base);
            endpoints.put("enginePort", bridge.getEnginePort());
            boot = (needViewportMetaInBoot ? viewportMeta : "")
                    + "<meta http-equiv=\"Content-Security-Policy\" content=\"" + CSP + "\">"
                    + "<script>(function(){"
                    + "window.__APP_CONFIG__=" + config.toString() + ";"
                    + "window.__AG_ENDPOINTS__=" + endpoints.toString() + ";"
                    + "window.__AG_CSRF__=" + JSONObject.quote(bridge.getCsrfToken()) + ";"
                    + "window.__AG_HOST_THEME__="
                    + JSONObject.quote(theme != null && theme.mode() == com.agy.theme.ThemeColors.MODE_DARK ? "dark"
                            : (theme != null && theme.mode() == com.agy.theme.ThemeColors.MODE_LIGHT ? "light" : "system")) + ";"
                    + "window.__AG_RESOLVED_THEME__="
                    + JSONObject.quote(theme != null ? theme.getTheme() : "light") + ";"
                    + "window.__AG_NATIVE_BRIDGE_TOKEN__="
                    + JSONObject.quote(bridge.getBlobBridgeToken()) + ";"
                    + "window.__AG_ULTRA_DESKTOP__=" + (ultraDesktop ? "true" : "false") + ";"
                    + "window.__AG_ULTRA_DESKTOP_FIXED_ZOOM__="
                    + (ultraDesktop && fixedZoom ? "true" : "false") + ";"
                    + "window.__AG_ULTRA_DESKTOP_WIDTH__=" + targetWidth + ";"
                    + (ultraDesktop ? "document.documentElement.classList.add('ag-ultra-desktop');" : "")
                    + "window.AndroidBridge=window.Android;"
                    + "window.dialog={showOpenDialog:function(){return new Promise(function(resolve){window.__onDirectoryPicked=function(path){resolve(path);};if(window.Android&&typeof window.Android.openDirectoryPicker==='function'){window.Android.openDirectoryPicker();}else{resolve(null);}});}};"
                    + "})();</script>"
                    + (ultraDesktop ? ULTRA_DESKTOP_STYLE : "")
                    // Signals first paint back to native (AndroidBridge.onUiReady)
                    // so the splash is dismissed on real content, not a timer.
                    + "<script src=\"" + READY_SCRIPT + "\"></script>";
        } catch (Exception e) {
            Log.w(TAG, "config injection failed", e);
            return html;
        }
        int head = html.indexOf("<head>");
        if (head >= 0) {
            int at = head + "<head>".length();
            return html.substring(0, at) + "\n" + boot + html.substring(at);
        }
        return boot + html;
    }
}
