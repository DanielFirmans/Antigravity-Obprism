package com.agy.bridge;

import android.content.Context;
import android.webkit.JavascriptInterface;

import com.agy.runtime.RuntimeManager;
import com.agy.shell.ShizukuBridge;
import com.agy.theme.ThemeManager;
import com.agy.ui.CustomThemeMediaStore;
import com.agy.ui.MainActivity;

import java.lang.ref.WeakReference;
import java.nio.charset.Charset;
import java.security.MessageDigest;
import java.security.SecureRandom;

/**
 * Minimal, low-privilege JavaScript bridge for the app UI. It is visible to
 * embedded frames, so shell, notification, and arbitrary URL capabilities must
 * not be exposed here. Native-only getters below are intentionally unannotated.
 */
public final class AndroidBridge {

    private final UiBridge ui = new UiBridge();
    private final ThemeBridge themeBridge;
    private final EngineBridge engine;
    private final EngineConfigJson config;
    private final Context appContext;
    private final String blobBridgeToken = createBlobBridgeToken();
    private volatile WeakReference<MainActivity> activityRef;

    public AndroidBridge(Context context, RuntimeManager runtime,
                         ShizukuBridge shizuku, ThemeManager theme) {
        this.appContext = context.getApplicationContext();
        this.themeBridge = new ThemeBridge(theme);
        this.engine = new EngineBridge(runtime);
        this.config = new EngineConfigJson(appContext, runtime, engine, shizuku, themeBridge);
    }

    /** Host activity, used to dismiss the native splash once the UI has painted. */
    public void setActivity(MainActivity activity) {
        this.activityRef = activity != null ? new WeakReference<MainActivity>(activity) : null;
        ui.setActivity(activity);
    }

    @JavascriptInterface
    public void onUiReady(String token) {
        if (matchesNativeBridgeToken(token)) {
            ui.onUiReady();
        }
    }

    @JavascriptInterface
    public void openDirectoryPicker() {
        final MainActivity act = activityRef != null ? activityRef.get() : MainActivity.activeActivity;
        if (act != null) {
            act.runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    act.launchDirectoryPicker();
                }
            });
        }
    }

    @JavascriptInterface
    public void onUiError(String token, final String errorMessage) {
        if (matchesNativeBridgeToken(token)) {
            ui.onUiError(errorMessage);
        }
    }

    @JavascriptInterface
    public boolean setTheme(String mode) {
        return themeBridge.setTheme(mode);
    }

    @JavascriptInterface
    public boolean setThemeByUser(final String mode) {
        return themeBridge.setThemeByUser(mode);
    }

    @JavascriptInterface
    public void onVisualThemeChanged(String visual) {
        themeBridge.onVisualThemeChanged(visual);
    }

    @JavascriptInterface
    public String getTheme() {
        return themeBridge.getTheme();
    }

    @JavascriptInterface
    public boolean isDesktopMode() {
        return ui.isDesktopMode();
    }

    @JavascriptInterface
    public void setDesktopMode(boolean enabled) {
        ui.setDesktopMode(enabled);
    }

    @JavascriptInterface
    public boolean isUltraDesktopMode() {
        return ui.isUltraDesktopMode();
    }

    @JavascriptInterface
    public void setUltraDesktopMode(boolean enabled) {
        ui.setUltraDesktopMode(enabled);
    }

    @JavascriptInterface
    public boolean isUltraDesktopFixedZoom() {
        return ui.isUltraDesktopFixedZoom();
    }

    @JavascriptInterface
    public void setUltraDesktopFixedZoom(boolean fixed) {
        ui.setUltraDesktopFixedZoom(fixed);
    }

    @JavascriptInterface
    public int getUltraDesktopLandscapeWidth() {
        return ui.getUltraDesktopLandscapeWidth();
    }

    @JavascriptInterface
    public void setUltraDesktopLandscapeWidth(int width) {
        ui.setUltraDesktopLandscapeWidth(width);
    }

    @JavascriptInterface
    public boolean isKeepScreenOn() {
        return ui.isKeepScreenOn();
    }

    @JavascriptInterface
    public void setKeepScreenOn(boolean enabled) {
        ui.setKeepScreenOn(enabled);
    }

    @JavascriptInterface
    public boolean isFullscreenMode() {
        return ui.isFullscreenMode();
    }

    @JavascriptInterface
    public void setFullscreenMode(boolean enabled) {
        ui.setFullscreenMode(enabled);
    }

    @JavascriptInterface
    public String getFullscreenStyle() {
        return ui.getFullscreenStyle();
    }

    @JavascriptInterface
    public void setFullscreenStyle(String style) {
        ui.setFullscreenStyle(style);
    }

    @JavascriptInterface
    public boolean isDoubleBackToExit() {
        return ui.isDoubleBackToExit();
    }

    @JavascriptInterface
    public void setDoubleBackToExit(boolean enabled) {
        ui.setDoubleBackToExit(enabled);
    }

    @JavascriptInterface
    public int getFullscreenTopMarginPct() {
        return ui.getFullscreenTopMarginPct();
    }

    @JavascriptInterface
    public void setFullscreenTopMarginPct(int pct) {
        ui.setFullscreenTopMarginPct(pct);
    }

    @JavascriptInterface
    public boolean isLockHorizontal() {
        return ui.isLockHorizontal();
    }

    @JavascriptInterface
    public void setLockHorizontal(boolean enabled) {
        ui.setLockHorizontal(enabled);
    }

    @JavascriptInterface
    public String listCustomThemeMedia(String token) {
        if (!matchesNativeBridgeToken(token)) {
            return "{\"ok\":false,\"error\":\"unauthorized\"}";
        }
        return CustomThemeMediaStore.listMediaJson(appContext);
    }

    @JavascriptInterface
    public String uploadCustomThemeMediaChunk(String token, String uploadId, int chunkIndex,
                                              int totalChunks, String fileName, String base64Chunk) {
        if (!matchesNativeBridgeToken(token)) {
            return "{\"ok\":false,\"error\":\"unauthorized\"}";
        }
        return CustomThemeMediaStore.uploadChunkJson(
                appContext, uploadId, chunkIndex, totalChunks, fileName, base64Chunk);
    }

    @JavascriptInterface
    public String deleteCustomThemeMedia(String token, String urlOrName) {
        if (!matchesNativeBridgeToken(token)) {
            return "{\"ok\":false,\"error\":\"unauthorized\"}";
        }
        return CustomThemeMediaStore.deleteMediaJson(appContext, urlOrName);
    }

    @JavascriptInterface
    public String listSavedAccounts(String token) {
        if (!matchesNativeBridgeToken(token)) {
            return "{\"ok\":false,\"error\":\"unauthorized\"}";
        }
        return ui.listSavedAccounts();
    }

    @JavascriptInterface
    public String switchAccount(String token, String accountId) {
        if (!matchesNativeBridgeToken(token)) {
            return "{\"ok\":false,\"error\":\"unauthorized\"}";
        }
        return ui.switchAccount(accountId);
    }

    @JavascriptInterface
    public String addNewAccount(String token) {
        if (!matchesNativeBridgeToken(token)) {
            return "{\"ok\":false,\"error\":\"unauthorized\"}";
        }
        return ui.addNewAccount();
    }

    @JavascriptInterface
    public String removeSavedAccount(String token, String accountId) {
        if (!matchesNativeBridgeToken(token)) {
            return "{\"ok\":false,\"error\":\"unauthorized\"}";
        }
        return ui.removeSavedAccount(accountId);
    }

    @JavascriptInterface
    public String updateSavedAccountMeta(String token, String accountId, String label, String plan) {
        if (!matchesNativeBridgeToken(token)) {
            return "{\"ok\":false,\"error\":\"unauthorized\"}";
        }
        return ui.updateSavedAccountMeta(accountId, label, plan);
    }

    @JavascriptInterface
    public String readMcpConfig(String token) {
        if (!matchesNativeBridgeToken(token)) {
            return "{\"ok\":false,\"error\":\"unauthorized\"}";
        }
        return ui.readMcpConfig();
    }

    @JavascriptInterface
    public String saveMcpConfig(String token, String rawJson) {
        if (!matchesNativeBridgeToken(token)) {
            return "{\"ok\":false,\"error\":\"unauthorized\"}";
        }
        return ui.saveMcpConfig(rawJson);
    }

    // Native-only helpers used while preparing the trusted app document.
    public boolean isEngineReady() {
        return engine.isReady();
    }

    public int getEnginePort() {
        return engine.getPort();
    }

    public String getEngineBaseUrl() {
        return engine.getBaseUrl();
    }

    public String getCsrfToken() {
        return engine.getCsrfToken();
    }

    public String getConfig() {
        return config.get();
    }

    /** Native-only token inserted into the trusted top-level document. */
    public String getBlobBridgeToken() {
        return blobBridgeToken;
    }

    /** Saves a downloaded blob only for scripts holding the top-level document token. */
    @JavascriptInterface
    public void saveBlob(String token, String base64Data, String filename, String mimeType) {
        if (!matchesNativeBridgeToken(token)) {
            return;
        }
        final MainActivity act = activityRef != null ? activityRef.get() : MainActivity.activeActivity;
        if (act != null) {
            com.agy.ui.download.FileDownloader.handleBlobData(
                    act, base64Data, filename, mimeType);
        }
    }

    private boolean matchesNativeBridgeToken(String candidate) {
        if (candidate == null) {
            return false;
        }
        try {
            byte[] expected = blobBridgeToken.getBytes(Charset.forName("UTF-8"));
            byte[] actual = candidate.getBytes(Charset.forName("UTF-8"));
            return MessageDigest.isEqual(expected, actual);
        } catch (Exception ignored) {
            return false;
        }
    }

    private static String createBlobBridgeToken() {
        byte[] random = new byte[32];
        new SecureRandom().nextBytes(random);
        char[] hex = "0123456789abcdef".toCharArray();
        char[] encoded = new char[random.length * 2];
        for (int i = 0; i < random.length; i++) {
            int value = random[i] & 0xff;
            encoded[i * 2] = hex[value >>> 4];
            encoded[i * 2 + 1] = hex[value & 0x0f];
        }
        return new String(encoded);
    }
}
