package com.agy.ui;

import android.content.Context;

/** Persists the user's Immersive Fullscreen Mode preference (default enabled). */
public final class FullscreenPrefs {

    private static final String PREFS = "agy_prefs";
    private static final String KEY_FULLSCREEN_MODE = "fullscreen_mode";

    private FullscreenPrefs() {
    }

    public static boolean isFullscreen(Context context) {
        if (context == null) {
            return true;
        }
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getBoolean(KEY_FULLSCREEN_MODE, true);
    }

    public static void setFullscreen(Context context, boolean enabled) {
        if (context == null) {
            return;
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit().putBoolean(KEY_FULLSCREEN_MODE, enabled).apply();
    }
}
