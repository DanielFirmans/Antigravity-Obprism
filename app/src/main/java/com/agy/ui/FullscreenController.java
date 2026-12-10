package com.agy.ui;

import android.app.Activity;
import android.content.Context;
import android.os.Build;
import android.util.DisplayMetrics;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;

/**
 * Manages Fullscreen display modes:
 * 0 (OFF): normal system status & navigation bars,
 * 1 (NAV_HIDDEN): keep top status bar visible while hiding bottom navigation bar,
 * 2 (FULL): game-style Immersive Sticky Fullscreen (both bars hidden + short edges cutout).
 */
public final class FullscreenController {

    private FullscreenController() {
    }

    public static int resolveFallbackStatusBarHeight(Context context) {
        if (context == null) {
            return 0;
        }
        int resId = context.getResources().getIdentifier("status_bar_height", "dimen", "android");
        if (resId > 0) {
            int px = context.getResources().getDimensionPixelSize(resId);
            if (px > 0) {
                return px;
            }
        }
        DisplayMetrics dm = context.getResources().getDisplayMetrics();
        return Math.round(28f * dm.density);
    }

    public static int computeTopSafeMarginPx(Context context, int statusBarHeightPx) {
        int pct = FullscreenPrefs.getTopSafeMarginPct(context);
        if (pct <= 0) {
            return 0;
        }
        int base = statusBarHeightPx > 0 ? statusBarHeightPx : resolveFallbackStatusBarHeight(context);
        return Math.round(base * (pct / 100f));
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
                int mode = FullscreenPrefs.getMode(activity);
                if (mode != FullscreenPrefs.MODE_OFF) {
                    int topPad = 0;
                    if (mode == FullscreenPrefs.MODE_FULL) {
                        int rawStatusTop = insets.getInsetsIgnoringVisibility(
                                WindowInsets.Type.statusBars()).top;
                        topPad = computeTopSafeMarginPx(activity, rawStatusTop);
                    } else if (mode == FullscreenPrefs.MODE_NAV_HIDDEN) {
                        topPad = insets.getInsets(WindowInsets.Type.statusBars()).top;
                    }
                    int imeBottom = insets.getInsets(WindowInsets.Type.ime()).bottom;
                    if (v.getPaddingLeft() != 0 || v.getPaddingTop() != topPad
                            || v.getPaddingRight() != 0 || v.getPaddingBottom() != imeBottom) {
                        v.setPadding(0, topPad, 0, imeBottom);
                    }
                    if (imeWasVisible[0] && imeBottom == 0) {
                        v.post(new Runnable() {
                            @Override
                            public void run() {
                                if (!activity.isFinishing() && !activity.isDestroyed()) {
                                    applyWindow(activity, FullscreenPrefs.getMode(activity));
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
        apply(activity, rootLayout, enabled ? FullscreenPrefs.MODE_FULL : FullscreenPrefs.MODE_OFF);
    }

    public static void apply(Activity activity, View rootLayout, int mode) {
        applyWindow(activity, mode);
        if (rootLayout != null) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
                int topPad = (mode == FullscreenPrefs.MODE_FULL)
                        ? computeTopSafeMarginPx(activity, 0)
                        : 0;
                if (rootLayout.getPaddingLeft() != 0 || rootLayout.getPaddingTop() != topPad
                        || rootLayout.getPaddingRight() != 0 || rootLayout.getPaddingBottom() != 0) {
                    rootLayout.setPadding(0, topPad, 0, 0);
                }
            } else if (mode == FullscreenPrefs.MODE_OFF
                    && (rootLayout.getPaddingLeft() != 0 || rootLayout.getPaddingTop() != 0
                            || rootLayout.getPaddingRight() != 0 || rootLayout.getPaddingBottom() != 0)) {
                rootLayout.setPadding(0, 0, 0, 0);
            }
            rootLayout.requestApplyInsets();
        }
    }

    public static void applyWindow(Activity activity, boolean enabled) {
        applyWindow(activity, enabled ? FullscreenPrefs.MODE_FULL : FullscreenPrefs.MODE_OFF);
    }

    @SuppressWarnings("deprecation")
    public static void applyWindow(Activity activity, int mode) {
        if (activity == null) {
            return;
        }
        Window window = activity.getWindow();
        if (window == null) {
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = window.getAttributes();
            int cutoutMode = (mode == FullscreenPrefs.MODE_FULL)
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT;
            if (lp.layoutInDisplayCutoutMode != cutoutMode) {
                lp.layoutInDisplayCutoutMode = cutoutMode;
                window.setAttributes(lp);
            }
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(mode == FullscreenPrefs.MODE_OFF);
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                if (mode == FullscreenPrefs.MODE_FULL) {
                    controller.setSystemBarsBehavior(
                            WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    controller.hide(WindowInsets.Type.statusBars()
                            | WindowInsets.Type.navigationBars());
                } else if (mode == FullscreenPrefs.MODE_NAV_HIDDEN) {
                    controller.setSystemBarsBehavior(
                            WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    controller.show(WindowInsets.Type.statusBars());
                    controller.hide(WindowInsets.Type.navigationBars());
                } else {
                    controller.show(WindowInsets.Type.statusBars()
                            | WindowInsets.Type.navigationBars());
                }
            }
        } else {
            View decor = window.getDecorView();
            int flags = decor.getSystemUiVisibility();
            int allImmersive = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
            flags &= ~allImmersive;
            if (mode == FullscreenPrefs.MODE_FULL) {
                flags |= allImmersive;
            } else if (mode == FullscreenPrefs.MODE_NAV_HIDDEN) {
                flags |= View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
            }
            decor.setSystemUiVisibility(flags);
        }
    }
}
