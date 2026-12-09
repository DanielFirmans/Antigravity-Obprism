package com.agy.ui;

import android.content.Context;

/** Persists the user's Keep Screen On preference. */
public final class KeepScreenOnPrefs {

    private static final String PREFS = "agy_prefs";
    private static final String KEY_KEEP_SCREEN_ON = "keep_screen_on";

    private KeepScreenOnPrefs() {
    }

    public static boolean isKeepScreenOn(Context context) {
        if (context == null) {
            return false;
        }
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getBoolean(KEY_KEEP_SCREEN_ON, false);
    }

    public static void setKeepScreenOn(Context context, boolean enabled) {
        if (context == null) {
            return;
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit().putBoolean(KEY_KEEP_SCREEN_ON, enabled).apply();
    }
}
