package com.agy.ui;

import android.app.Activity;
import android.os.Build;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;

/**
 * Manages game-style Immersive Sticky Fullscreen:
 * hides status + navigation bars with 2-swipe gesture guard,
 * extends into display cutouts on API 28+, and handles IME bottom padding cleanly.
 */
public final class FullscreenController {

    private FullscreenController() {
    }

    public static void attachInsetsListener(final Activity activity, final View rootLayout) {
        if (activity == null || rootLayout == null) {
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            return;
        }
        final boolean[] imeWasVisible = new boolean[]{false};
        rootLayout.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                if (FullscreenPrefs.isFullscreen(activity)) {
                    int imeBottom = insets.getInsets(WindowInsets.Type.ime()).bottom;
                    if (v.getPaddingLeft() != 0 || v.getPaddingTop() != 0
                            || v.getPaddingRight() != 0 || v.getPaddingBottom() != imeBottom) {
                        v.setPadding(0, 0, 0, imeBottom);
                    }
                    if (imeWasVisible[0] && imeBottom == 0) {
                        v.post(new Runnable() {
                            @Override
                            public void run() {
                                if (!activity.isFinishing() && !activity.isDestroyed()) {
                                    applyWindow(activity, FullscreenPrefs.isFullscreen(activity));
                                }
                            }
                        });
                    }
                    imeWasVisible[0] = (imeBottom > 0);
                    return WindowInsets.CONSUMED;
                }
                if (v.getPaddingLeft() != 0 || v.getPaddingTop() != 0
                        || v.getPaddingRight() != 0 || v.getPaddingBottom() != 0) {
                    v.setPadding(0, 0, 0, 0);
                }
                imeWasVisible[0] = false;
                return v.onApplyWindowInsets(insets);
            }
        });
    }

    public static void apply(Activity activity, View rootLayout, boolean enabled) {
        applyWindow(activity, enabled);
        if (rootLayout != null) {
            if (!enabled && (rootLayout.getPaddingLeft() != 0 || rootLayout.getPaddingTop() != 0
                    || rootLayout.getPaddingRight() != 0 || rootLayout.getPaddingBottom() != 0)) {
                rootLayout.setPadding(0, 0, 0, 0);
            }
            rootLayout.requestApplyInsets();
        }
    }

    @SuppressWarnings("deprecation")
    public static void applyWindow(Activity activity, boolean enabled) {
        if (activity == null) {
            return;
        }
        Window window = activity.getWindow();
        if (window == null) {
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = window.getAttributes();
            int cutoutMode = enabled
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT;
            if (lp.layoutInDisplayCutoutMode != cutoutMode) {
                lp.layoutInDisplayCutoutMode = cutoutMode;
                window.setAttributes(lp);
            }
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(!enabled);
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                if (enabled) {
                    controller.setSystemBarsBehavior(
                            WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    controller.hide(WindowInsets.Type.statusBars()
                            | WindowInsets.Type.navigationBars());
                } else {
                    controller.show(WindowInsets.Type.statusBars()
                            | WindowInsets.Type.navigationBars());
                }
            }
        } else {
            View decor = window.getDecorView();
            int flags = decor.getSystemUiVisibility();
            int immersiveMask = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
            if (enabled) {
                flags |= immersiveMask;
            } else {
                flags &= ~immersiveMask;
            }
            decor.setSystemUiVisibility(flags);
        }
    }
}
