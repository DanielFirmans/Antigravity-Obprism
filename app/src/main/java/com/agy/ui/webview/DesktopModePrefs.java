package com.agy.ui.webview;

import android.content.Context;

/** Persists the user's desktop mode preference. */
public final class DesktopModePrefs {

    private static final String PREFS = "agy_prefs";
    private static final String KEY_DESKTOP_MODE = "desktop_mode";
    private static final String KEY_ULTRA_DESKTOP_MODE = "ultra_desktop_mode";
    private static final String KEY_ULTRA_DESKTOP_FIXED_ZOOM = "ultra_desktop_fixed_zoom";

    private DesktopModePrefs() {
    }

    public static boolean isDesktopMode(Context context) {
        if (context == null) {
            return false;
        }
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getBoolean(KEY_DESKTOP_MODE, false);
    }

    public static void setDesktopMode(Context context, boolean enabled) {
        if (context == null) {
            return;
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit().putBoolean(KEY_DESKTOP_MODE, enabled).apply();
    }

    public static boolean isUltraDesktopMode(Context context) {
        if (context == null) {
            return false;
        }
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getBoolean(KEY_ULTRA_DESKTOP_MODE, false);
    }

    public static void setUltraDesktopMode(Context context, boolean enabled) {
        if (context == null) {
            return;
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit().putBoolean(KEY_ULTRA_DESKTOP_MODE, enabled).apply();
    }

    public static boolean isUltraDesktopFixedZoom(Context context) {
        if (context == null) {
            return true;
        }
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getBoolean(KEY_ULTRA_DESKTOP_FIXED_ZOOM, true);
    }

    public static void setUltraDesktopFixedZoom(Context context, boolean fixed) {
        if (context == null) {
            return;
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit().putBoolean(KEY_ULTRA_DESKTOP_FIXED_ZOOM, fixed).apply();
    }
}
