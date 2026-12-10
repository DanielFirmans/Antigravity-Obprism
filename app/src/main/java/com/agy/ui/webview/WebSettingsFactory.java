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
    public static final int DEFAULT_ULTRA_DESKTOP_LANDSCAPE_WIDTH_PX =
            DesktopModePrefs.DEFAULT_ULTRA_DESKTOP_LANDSCAPE_WIDTH;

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

    public static boolean isLandscape(Context context, int widthPx, int heightPx) {
        if (widthPx > 0 && heightPx > 0) {
            return widthPx > heightPx;
        }
        if (context == null) {
            return false;
        }
        android.util.DisplayMetrics dm = context.getResources().getDisplayMetrics();
        return dm.widthPixels > dm.heightPixels;
    }

    public static int computeUltraDesktopViewportWidth(Context context, int widthPx, int heightPx) {
        if (isLandscape(context, widthPx, heightPx)) {
            return DesktopModePrefs.getUltraDesktopLandscapeWidth(context);
        }
        return ULTRA_DESKTOP_WIDTH_PX;
    }

    public static float computeUltraDesktopScale(Context context, WebView view) {
        int widthPx = (view != null && view.getWidth() > 0)
                ? view.getWidth()
                : context.getResources().getDisplayMetrics().widthPixels;
        int heightPx = (view != null && view.getHeight() > 0)
                ? view.getHeight()
                : context.getResources().getDisplayMetrics().heightPixels;
        int viewportWidthPx = computeUltraDesktopViewportWidth(context, widthPx, heightPx);
        return computeUltraDesktopScaleForViewport(context, widthPx, viewportWidthPx);
    }

    public static float computeUltraDesktopScaleForWidthPx(Context context, int widthPx) {
        return computeUltraDesktopScaleForViewport(context, widthPx, ULTRA_DESKTOP_WIDTH_PX);
    }

    public static float computeUltraDesktopScaleForViewport(Context context, int widthPx, int viewportWidthPx) {
        float density = context.getResources().getDisplayMetrics().density;
        float widthDp = (density > 0f && widthPx > 0) ? (widthPx / density) : 390f;
        int targetWidth = viewportWidthPx > 0 ? viewportWidthPx : ULTRA_DESKTOP_WIDTH_PX;
        float scale = widthDp / (float) targetWidth;
        if (scale > 1.0f) {
            return 1.0f;
        }
        if (scale < 0.18f) {
            return 0.18f;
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
