package com.agy.bridge;

import android.util.Log;

import java.lang.ref.WeakReference;

import com.agy.ui.MainActivity;
import com.agy.util.SensitiveDataRedactor;

/**
 * Routes UI-ready/error callbacks from JS to the host activity. addJavascriptInterface
 * callbacks land on a WebView thread, so hop to the main thread first.
 */
public final class UiBridge {

    private static final String TAG = "AndroidBridge";

    private volatile WeakReference<MainActivity> activityRef;

    public void setActivity(MainActivity activity) {
        this.activityRef = activity != null ? new WeakReference<MainActivity>(activity) : null;
    }

    public void onUiReady() {
        Log.i(TAG, "onUiReady() received from JavaScript; posting dismissSplash");
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        if (host == null) {
            return;
        }
        host.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                host.dismissSplash();
            }
        });
    }

    public void onUiError(final String errorMessage) {
        final String safeError = SensitiveDataRedactor.redactLine(errorMessage);
        Log.e(TAG, "onUiError() received from JavaScript: " + safeError);
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        if (host == null) {
            return;
        }
        host.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                host.showFatalError(safeError);
            }
        });
    }

    public boolean isDesktopMode() {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        return host != null ? host.isDesktopMode() : false;
    }

    public void setDesktopMode(final boolean enabled) {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        if (host == null) {
            return;
        }
        host.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                host.setDesktopMode(enabled);
            }
        });
    }

    public boolean isUltraDesktopMode() {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        return host != null ? host.isUltraDesktopMode() : false;
    }

    public void setUltraDesktopMode(final boolean enabled) {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        if (host == null) {
            return;
        }
        host.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                host.setUltraDesktopMode(enabled);
            }
        });
    }

    public boolean isUltraDesktopFixedZoom() {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        return host != null ? host.isUltraDesktopFixedZoom() : true;
    }

    public void setUltraDesktopFixedZoom(final boolean fixed) {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        if (host == null) {
            return;
        }
        host.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                host.setUltraDesktopFixedZoom(fixed);
            }
        });
    }

    public int getUltraDesktopLandscapeWidth() {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        return host != null ? host.getUltraDesktopLandscapeWidth() : 1600;
    }

    public void setUltraDesktopLandscapeWidth(final int width) {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        if (host == null) {
            return;
        }
        host.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                host.setUltraDesktopLandscapeWidth(width);
            }
        });
    }

    public boolean isKeepScreenOn() {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        return host != null ? host.isKeepScreenOn() : false;
    }

    public void setKeepScreenOn(final boolean enabled) {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        if (host == null) {
            return;
        }
        host.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                host.setKeepScreenOn(enabled);
            }
        });
    }

    public boolean isFullscreenMode() {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        return host != null ? host.isFullscreenMode() : true;
    }

    public void setFullscreenMode(final boolean enabled) {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        if (host == null) {
            return;
        }
        host.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                host.setFullscreenMode(enabled);
            }
        });
    }

    public String getFullscreenStyle() {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        return host != null ? host.getFullscreenStyle() : com.agy.ui.FullscreenPrefs.STYLE_FULL;
    }

    public void setFullscreenStyle(final String style) {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        if (host == null) {
            return;
        }
        host.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                host.setFullscreenStyle(style);
            }
        });
    }

    public boolean isDoubleBackToExit() {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        return host != null ? host.isDoubleBackToExit() : true;
    }

    public void setDoubleBackToExit(final boolean enabled) {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        if (host == null) {
            return;
        }
        host.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                host.setDoubleBackToExit(enabled);
            }
        });
    }

    public int getFullscreenTopMarginPct() {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        return host != null
                ? host.getFullscreenTopMarginPct()
                : com.agy.ui.FullscreenPrefs.DEFAULT_TOP_SAFE_MARGIN_PCT;
    }

    public void setFullscreenTopMarginPct(final int pct) {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        if (host == null) {
            return;
        }
        host.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                host.setFullscreenTopMarginPct(pct);
            }
        });
    }

    public boolean isLockHorizontal() {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        return host != null ? host.isLockHorizontal() : false;
    }

    public void setLockHorizontal(final boolean enabled) {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        if (host == null) {
            return;
        }
        host.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                host.setLockHorizontal(enabled);
            }
        });
    }

    public String listSavedAccounts() {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        return host != null ? host.listSavedAccountsJson() : "{\"ok\":false,\"error\":\"activity unavailable\"}";
    }

    public String switchAccount(String accountId) {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        return host != null ? host.switchSavedAccount(accountId) : "{\"ok\":false,\"error\":\"activity unavailable\"}";
    }

    public String addNewAccount() {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        return host != null ? host.addNewAccount() : "{\"ok\":false,\"error\":\"activity unavailable\"}";
    }

    public String removeSavedAccount(String accountId) {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        return host != null ? host.removeSavedAccount(accountId) : "{\"ok\":false,\"error\":\"activity unavailable\"}";
    }

    public String updateSavedAccountMeta(String accountId, String label, String plan) {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        return host != null ? host.updateSavedAccountMeta(accountId, label, plan) : "{\"ok\":false,\"error\":\"activity unavailable\"}";
    }

    public String readMcpConfig() {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        return host != null ? host.readMcpConfigJson() : "{\"ok\":false,\"error\":\"activity unavailable\"}";
    }

    public String saveMcpConfig(String rawJson) {
        final MainActivity host = this.activityRef != null ? this.activityRef.get() : null;
        return host != null ? host.saveMcpConfigJson(rawJson) : "{\"ok\":false,\"error\":\"activity unavailable\"}";
    }
}
