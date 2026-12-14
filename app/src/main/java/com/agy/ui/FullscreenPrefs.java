package com.agy.ui;

import android.content.Context;
import android.content.SharedPreferences;

/** Persists the user's Fullscreen Mode style and Double-Back exit guard preferences. */
public final class FullscreenPrefs {

    public static final int MODE_OFF = 0;
    public static final int MODE_NAV_HIDDEN = 1;
    public static final int MODE_FULL = 2;

    public static final String STYLE_OFF = "off";
    public static final String STYLE_NAV_HIDDEN = "nav_hidden";
    public static final String STYLE_FULL = "full";

    public static final int DEFAULT_TOP_SAFE_MARGIN_PCT = 50;

    private static final String PREFS = "agy_prefs";
    private static final String KEY_FULLSCREEN_MODE = "fullscreen_mode";
    private static final String KEY_FULLSCREEN_STYLE = "fullscreen_style";
    private static final String KEY_DOUBLE_BACK_EXIT = "double_back_exit";
    private static final String KEY_TOP_SAFE_MARGIN_PCT = "fullscreen_top_safe_margin_pct";
    private static final String KEY_LOCK_HORIZONTAL = "lock_horizontal";

    private FullscreenPrefs() {
    }

    public static String sanitizeStyle(String style) {
        if (STYLE_OFF.equals(style)) {
            return STYLE_OFF;
        }
        if (STYLE_NAV_HIDDEN.equals(style)) {
            return STYLE_NAV_HIDDEN;
        }
        return STYLE_FULL;
    }

    public static int styleToMode(String style) {
        if (STYLE_OFF.equals(style)) {
            return MODE_OFF;
        }
        if (STYLE_NAV_HIDDEN.equals(style)) {
            return MODE_NAV_HIDDEN;
        }
        return MODE_FULL;
    }

    public static String modeToStyle(int mode) {
        if (mode == MODE_OFF) {
            return STYLE_OFF;
        }
        if (mode == MODE_NAV_HIDDEN) {
            return STYLE_NAV_HIDDEN;
        }
        return STYLE_FULL;
    }

    public static String getStyle(Context context) {
        if (context == null) {
            return STYLE_FULL;
        }
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (prefs.contains(KEY_FULLSCREEN_STYLE)) {
            return sanitizeStyle(prefs.getString(KEY_FULLSCREEN_STYLE, STYLE_FULL));
        }
        return prefs.getBoolean(KEY_FULLSCREEN_MODE, true) ? STYLE_FULL : STYLE_OFF;
    }

    public static int getMode(Context context) {
        return styleToMode(getStyle(context));
    }

    public static void setStyle(Context context, String style) {
        if (context == null) {
            return;
        }
        String clean = sanitizeStyle(style);
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_FULLSCREEN_STYLE, clean)
                .putBoolean(KEY_FULLSCREEN_MODE, !STYLE_OFF.equals(clean))
                .apply();
    }

    public static boolean isFullscreen(Context context) {
        return getMode(context) != MODE_OFF;
    }

    public static void setFullscreen(Context context, boolean enabled) {
        setStyle(context, enabled ? STYLE_FULL : STYLE_OFF);
    }

    public static boolean isDoubleBackToExit(Context context) {
        if (context == null) {
            return true;
        }
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getBoolean(KEY_DOUBLE_BACK_EXIT, true);
    }

    public static void setDoubleBackToExit(Context context, boolean enabled) {
        if (context == null) {
            return;
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_DOUBLE_BACK_EXIT, enabled)
                .apply();
    }

    public static int sanitizeTopSafeMarginPct(int pct) {
        switch (pct) {
            case 0:
            case 35:
            case 50:
            case 75:
            case 100:
                return pct;
            default:
                return DEFAULT_TOP_SAFE_MARGIN_PCT;
        }
    }

    public static int getTopSafeMarginPct(Context context) {
        if (context == null) {
            return DEFAULT_TOP_SAFE_MARGIN_PCT;
        }
        int saved = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getInt(KEY_TOP_SAFE_MARGIN_PCT, DEFAULT_TOP_SAFE_MARGIN_PCT);
        return sanitizeTopSafeMarginPct(saved);
    }

    public static void setTopSafeMarginPct(Context context, int pct) {
        if (context == null) {
            return;
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putInt(KEY_TOP_SAFE_MARGIN_PCT, sanitizeTopSafeMarginPct(pct))
                .apply();
    }

    public static boolean isLockHorizontal(Context context) {
        if (context == null) {
            return false;
        }
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getBoolean(KEY_LOCK_HORIZONTAL, false);
    }

    public static void setLockHorizontal(Context context, boolean enabled) {
        if (context == null) {
            return;
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_LOCK_HORIZONTAL, enabled)
                .apply();
    }
}
