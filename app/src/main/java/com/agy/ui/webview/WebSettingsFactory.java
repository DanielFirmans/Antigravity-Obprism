package com.agy.ui.webview;

import android.content.Context;
import android.os.Build;
import android.util.Log;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebView;

import com.agy.runtime.RuntimeConfig;

/** Applies the full WebView settings profile (desktop UA, file access, TLS). */
public final class WebSettingsFactory {

    private static final String TAG = "WebViewHost";

    public static final int ULTRA_DESKTOP_WIDTH_PX = 1080;

    public static final String DESKTOP_UA =
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
                    + "Chrome/130.0.0.0 Safari/537.36 Antigravity/" + RuntimeConfig.CORE_VERSION;

    private WebSettingsFactory() {
    }

    private static String defaultUserAgent = null;

    public static void configure(WebView view) {
        WebSettings settings = view.getSettings();
        if (defaultUserAgent == null) {
            defaultUserAgent = settings.getUserAgentString();
        }
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setSupportMultipleWindows(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setMediaPlaybackRequiresUserGesture(false);

        boolean desktop = DesktopModePrefs.isDesktopMode(view.getContext());
        boolean ultraDesktop = DesktopModePrefs.isUltraDesktopMode(view.getContext());
        boolean ultraFixedZoom = DesktopModePrefs.isUltraDesktopFixedZoom(view.getContext());
        applyViewportMode(view, desktop, ultraDesktop, ultraFixedZoom);

        // The app document uses its pinned HTTPS loopback origin; file:// access
        // and HTTP mixed content are not needed and expand the bridge attack surface.
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true); // Needed for content:// file-picker results.
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            CookieManager cookieManager = CookieManager.getInstance();
            cookieManager.setAcceptCookie(true);
            cookieManager.setAcceptThirdPartyCookies(view, true);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }
        // Offscreen preraster: keeps tiles GPU-ready off the main thread (API 23+).
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                settings.setOffscreenPreRaster(true);
            } catch (Exception e) {
                Log.w(TAG, "setOffscreenPreRaster failed", e);
            }
        }
    }

    public static float computeUltraDesktopScale(Context context, WebView view) {
        int widthPx = (view != null && view.getWidth() > 0)
                ? view.getWidth()
                : context.getResources().getDisplayMetrics().widthPixels;
        return computeUltraDesktopScaleForWidthPx(context, widthPx);
    }

    public static float computeUltraDesktopScaleForWidthPx(Context context, int widthPx) {
        float density = context.getResources().getDisplayMetrics().density;
        float widthDp = (density > 0f && widthPx > 0) ? (widthPx / density) : 390f;
        float scale = widthDp / (float) ULTRA_DESKTOP_WIDTH_PX;
        if (scale > 1.0f) {
            return 1.0f;
        }
        if (scale < 0.25f) {
            return 0.25f;
        }
        return scale;
    }

    public static void applyDesktopMode(WebView view, boolean desktop) {
        applyViewportMode(view, desktop, DesktopModePrefs.isUltraDesktopMode(view.getContext()));
    }

    public static void applyViewportMode(WebView view, boolean desktop, boolean ultraDesktop) {
        applyViewportMode(view, desktop, ultraDesktop,
                DesktopModePrefs.isUltraDesktopFixedZoom(view.getContext()));
    }

    public static void applyViewportMode(WebView view, boolean desktop, boolean ultraDesktop,
                                         boolean ultraFixedZoom) {
        WebSettings settings = view.getSettings();
        if (defaultUserAgent == null) {
            defaultUserAgent = settings.getUserAgentString();
        }
        boolean effectiveDesktop = desktop || ultraDesktop;
        boolean lockZoom = ultraDesktop && ultraFixedZoom;
        settings.setUserAgentString(effectiveDesktop ? DESKTOP_UA : defaultUserAgent);
        settings.setUseWideViewPort(effectiveDesktop);
        settings.setLoadWithOverviewMode(effectiveDesktop);
        settings.setSupportZoom(!lockZoom);
        settings.setBuiltInZoomControls(!lockZoom);
        settings.setDisplayZoomControls(false);
        settings.setLayoutAlgorithm(WebSettings.LayoutAlgorithm.NORMAL);
        settings.setTextZoom(100);
        view.setInitialScale(0);
    }
}
