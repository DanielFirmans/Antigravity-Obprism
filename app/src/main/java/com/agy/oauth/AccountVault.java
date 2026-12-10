package com.agy.oauth;

import android.content.Context;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Stores snapshots of signed-in Google OAuth tokens under
 * <filesDir>/.gemini/agy-accounts/ so multiple accounts can be switched cleanly
 * without revoking refresh tokens on Google's servers.
 *
 * Raw tokens stay strictly in app-private storage; JS callers only receive
 * non-secret account metadata ({@code id, email, label, plan, active, updatedAt}).
 */
public final class AccountVault {

    private static final String TAG = "AccountVault";
    private static final String VAULT_DIR_NAME = "agy-accounts";
    private static final String INDEX_FILE_NAME = "index.json";
    private static final int MAX_TOKEN_BYTES = 131072;
    private static final int MAX_INDEX_BYTES = 524288;
    private static final Pattern VALID_ID = Pattern.compile("^[a-f0-9]{16}$");
    private static final Object LOCK = new Object();

    private AccountVault() {
    }

    private static final class TokenInfo {
        final String id;
        final String email;
        final String raw;

        TokenInfo(String id, String email, String raw) {
            this.id = id;
            this.email = email;
            this.raw = raw;
        }
    }

    public static File vaultDir(Context context) {
        if (context == null) {
            return null;
        }
        return new File(new File(context.getFilesDir(), OAuthConstants.TOKEN_DIR), VAULT_DIR_NAME);
    }

    private static File indexFile(Context context) {
        File dir = vaultDir(context);
        return dir != null ? new File(dir, INDEX_FILE_NAME) : null;
    }

    private static File snapshotFile(Context context, String accountId) {
        if (accountId == null || !VALID_ID.matcher(accountId).matches()) {
            return null;
        }
        File dir = vaultDir(context);
        return dir != null ? new File(dir, accountId + ".json") : null;
    }

    /** Back up the active core token (with latest refreshed credentials) into the vault. */
    public static void syncActiveAccount(Context context) {
        if (context == null) {
            return;
        }
        synchronized (LOCK) {
            syncActiveAccountLocked(context);
        }
    }

    /** Safe non-secret account list + current signed-in status for JS UI. */
    public static String listAccountsJson(Context context) {
        if (context == null) {
            return errorJson("Context unavailable");
        }
        synchronized (LOCK) {
            try {
                String activeId = syncActiveAccountLocked(context);
                JSONArray index = readIndexLocked(context);
                List<JSONObject> validEntries = new ArrayList<>();
                String activeEmail = "";
                for (int i = 0; i < index.length(); i++) {
                    JSONObject item = index.optJSONObject(i);
                    if (item == null) {
                        continue;
                    }
                    String id = item.optString("id", "").trim();
                    if (!VALID_ID.matcher(id).matches()) {
                        continue;
                    }
                    File snap = snapshotFile(context, id);
                    if (snap == null || !snap.isFile() || snap.length() == 0) {
                        continue;
                    }
                    String snapRaw = readFileUtf8(snap, MAX_TOKEN_BYTES);
                    if (extractValidTokenInfo(snapRaw) == null) {
                        continue;
                    }
                    boolean isActive = id.equals(activeId);
                    String email = item.optString("email", "");
                    if (isActive) {
                        activeEmail = email;
                    }
                    JSONObject safe = new JSONObject();
                    safe.put("id", id);
                    safe.put("email", email);
                    safe.put("label", item.optString("label", ""));
                    safe.put("plan", item.optString("plan", ""));
                    safe.put("active", isActive);
                    safe.put("updatedAt", item.optLong("updatedAt", 0L));
                    validEntries.add(safe);
                }

                Collections.sort(validEntries, new Comparator<JSONObject>() {
                    @Override
                    public int compare(JSONObject a, JSONObject b) {
                        boolean aa = a.optBoolean("active", false);
                        boolean bb = b.optBoolean("active", false);
                        if (aa != bb) {
                            return aa ? -1 : 1;
                        }
                        long ta = a.optLong("updatedAt", 0L);
                        long tb = b.optLong("updatedAt", 0L);
                        return Long.compare(tb, ta);
                    }
                });

                JSONArray arr = new JSONArray();
                for (JSONObject entry : validEntries) {
                    arr.put(entry);
                }
                JSONObject res = new JSONObject();
                res.put("ok", true);
                res.put("signedIn", !activeId.isEmpty());
                res.put("activeId", activeId);
                res.put("activeEmail", activeEmail);
                res.put("accounts", arr);
                return res.toString();
            } catch (Exception e) {
                Log.w(TAG, "listAccountsJson failed", e);
                return errorJson("Failed to list saved accounts: " + e.getMessage());
            }
        }
    }

    /** Back up current account and install the target account's token snapshot. */
    public static String switchAccount(Context context, String accountId) {
        if (context == null) {
            return errorJson("Context unavailable");
        }
        String targetId = accountId != null ? accountId.trim().toLowerCase(Locale.US) : "";
        if (!VALID_ID.matcher(targetId).matches()) {
            return errorJson("Invalid account ID");
        }
        synchronized (LOCK) {
            try {
                syncActiveAccountLocked(context);
                File snap = snapshotFile(context, targetId);
                if (snap == null || !snap.isFile()) {
                    return errorJson("Saved account not found");
                }
                String snapRaw = readFileUtf8(snap, MAX_TOKEN_BYTES);
                TokenInfo info = extractValidTokenInfo(snapRaw);
                if (info == null) {
                    return errorJson("Saved account token is invalid or empty");
                }
                File activeFile = OAuthTokenStore.tokenFile(context);
                if (activeFile == null) {
                    return errorJson("Active token path unavailable");
                }
                if (!writeAtomic(activeFile, snapRaw)) {
                    return errorJson("Failed to write active token file");
                }
                upsertIndexLocked(context, targetId, info.email, null, null);
                JSONObject res = new JSONObject();
                res.put("ok", true);
                res.put("accountId", targetId);
                res.put("email", info.email);
                res.put("restarting", true);
                return res.toString();
            } catch (Exception e) {
                Log.w(TAG, "switchAccount failed", e);
                return errorJson("Failed to switch account: " + e.getMessage());
            }
        }
    }

    /** Back up current active token and clear the active token file so user can add another account. */
    public static String prepareAddAccount(Context context) {
        if (context == null) {
            return errorJson("Context unavailable");
        }
        synchronized (LOCK) {
            try {
                syncActiveAccountLocked(context);
                File activeFile = OAuthTokenStore.tokenFile(context);
                if (activeFile != null && activeFile.exists()) {
                    if (!activeFile.delete()) {
                        writeAtomic(activeFile, "{\"token\":null}\n");
                    }
                }
                JSONObject res = new JSONObject();
                res.put("ok", true);
                res.put("restarting", true);
                return res.toString();
            } catch (Exception e) {
                Log.w(TAG, "prepareAddAccount failed", e);
                return errorJson("Failed to prepare sign-in for new account: " + e.getMessage());
            }
        }
    }

    /** Remove an inactive saved account snapshot from the vault. */
    public static String removeAccount(Context context, String accountId) {
        if (context == null) {
            return errorJson("Context unavailable");
        }
        String targetId = accountId != null ? accountId.trim().toLowerCase(Locale.US) : "";
        if (!VALID_ID.matcher(targetId).matches()) {
            return errorJson("Invalid account ID");
        }
        synchronized (LOCK) {
            try {
                String activeId = syncActiveAccountLocked(context);
                if (targetId.equals(activeId)) {
                    return errorJson("Switch to another account before removing the active one.");
                }
                File snap = snapshotFile(context, targetId);
                if (snap != null && snap.exists() && !snap.delete()) {
                    return errorJson("Failed to delete account snapshot");
                }
                JSONArray index = readIndexLocked(context);
                JSONArray next = new JSONArray();
                for (int i = 0; i < index.length(); i++) {
                    JSONObject item = index.optJSONObject(i);
                    if (item != null && !targetId.equals(item.optString("id", ""))) {
                        next.put(item);
                    }
                }
                writeIndexLocked(context, next);
                JSONObject res = new JSONObject();
                res.put("ok", true);
                return res.toString();
            } catch (Exception e) {
                Log.w(TAG, "removeAccount failed", e);
                return errorJson("Failed to remove account: " + e.getMessage());
            }
        }
    }

    /** Update optional user-defined label and/or resolved tier plan for a saved account. */
    public static String updateAccountMeta(Context context, String accountId, String label, String plan) {
        if (context == null) {
            return errorJson("Context unavailable");
        }
        synchronized (LOCK) {
            try {
                String activeId = syncActiveAccountLocked(context);
                String targetId = (accountId == null || accountId.trim().isEmpty())
                        ? activeId
                        : accountId.trim().toLowerCase(Locale.US);
                if (!VALID_ID.matcher(targetId).matches()) {
                    return errorJson("No matching saved account");
                }
                String cleanLabel = null;
                if (label != null) {
                    cleanLabel = label.trim();
                    if (cleanLabel.length() > 40) {
                        cleanLabel = cleanLabel.substring(0, 40);
                    }
                }
                String cleanPlan = null;
                if (plan != null && !plan.trim().isEmpty()) {
                    cleanPlan = plan.trim();
                    if (cleanPlan.length() > 60) {
                        cleanPlan = cleanPlan.substring(0, 60);
                    }
                }
                upsertIndexLocked(context, targetId, null, cleanLabel, cleanPlan);
                JSONObject res = new JSONObject();
                res.put("ok", true);
                return res.toString();
            } catch (Exception e) {
                Log.w(TAG, "updateAccountMeta failed", e);
                return errorJson("Failed to update account metadata: " + e.getMessage());
            }
        }
    }

    private static String syncActiveAccountLocked(Context context) {
        try {
            File activeFile = OAuthTokenStore.tokenFile(context);
            if (activeFile == null || !activeFile.isFile() || activeFile.length() == 0) {
                return "";
            }
            String raw = readFileUtf8(activeFile, MAX_TOKEN_BYTES);
            TokenInfo info = extractValidTokenInfo(raw);
            if (info == null) {
                return "";
            }
            File snap = snapshotFile(context, info.id);
            if (snap != null) {
                writeAtomic(snap, raw);
            }
            upsertIndexLocked(context, info.id, info.email, null, null);
            return info.id;
        } catch (Exception e) {
            Log.w(TAG, "syncActiveAccountLocked failed", e);
            return "";
        }
    }

    private static TokenInfo extractValidTokenInfo(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        if (trimmed.isEmpty() || trimmed.charAt(0) != '{') {
            return null;
        }
        try {
            JSONObject obj = new JSONObject(trimmed);
            if (!obj.has("token") || obj.isNull("token")) {
                return null;
            }
            JSONObject tok = obj.optJSONObject("token");
            if (tok == null) {
                return null;
            }
            String accessToken = tok.optString("access_token", "").trim();
            String refreshToken = tok.optString("refresh_token", "").trim();
            if (accessToken.isEmpty() && refreshToken.isEmpty()) {
                return null;
            }
            String email = obj.optString("id_token_email", "").trim();
            String id;
            if (!email.isEmpty()) {
                id = sha256Hex(email.toLowerCase(Locale.US)).substring(0, 16);
            } else {
                String seed = !refreshToken.isEmpty() ? refreshToken : accessToken;
                id = sha256Hex(seed).substring(0, 16);
                email = "Google Account (" + id.substring(0, 6) + ")";
            }
            return new TokenInfo(id, email, raw);
        } catch (Exception e) {
            return null;
        }
    }

    private static JSONArray readIndexLocked(Context context) {
        File file = indexFile(context);
        if (file == null || !file.isFile() || file.length() == 0) {
            return new JSONArray();
        }
        try {
            String raw = readFileUtf8(file, MAX_INDEX_BYTES);
            if (raw == null || raw.trim().isEmpty()) {
                return new JSONArray();
            }
            return new JSONArray(raw.trim());
        } catch (Exception e) {
            Log.w(TAG, "corrupt account index; resetting", e);
            return new JSONArray();
        }
    }

    private static void writeIndexLocked(Context context, JSONArray array) throws Exception {
        File file = indexFile(context);
        if (file == null) {
            return;
        }
        writeAtomic(file, array.toString(2) + "\n");
    }

    private static void upsertIndexLocked(Context context, String id, String email,
                                          String label, String plan) throws Exception {
        if (!VALID_ID.matcher(id).matches()) {
            return;
        }
        JSONArray index = readIndexLocked(context);
        JSONObject found = null;
        for (int i = 0; i < index.length(); i++) {
            JSONObject item = index.optJSONObject(i);
            if (item != null && id.equals(item.optString("id", ""))) {
                found = item;
                break;
            }
        }
        if (found == null) {
            if (email == null || email.isEmpty()) {
                return;
            }
            found = new JSONObject();
            found.put("id", id);
            found.put("email", email);
            found.put("label", label != null ? label : "");
            found.put("plan", plan != null ? plan : "");
            index.put(found);
        } else {
            if (email != null && !email.isEmpty()) {
                found.put("email", email);
            }
            if (label != null) {
                found.put("label", label);
            }
            if (plan != null && !plan.isEmpty()) {
                found.put("plan", plan);
            }
        }
        found.put("updatedAt", System.currentTimeMillis());
        writeIndexLocked(context, index);
    }

    private static boolean writeAtomic(File target, String content) {
        if (target == null || content == null) {
            return false;
        }
        File parent = target.getParentFile();
        if (parent != null && !parent.exists() && !parent.mkdirs()) {
            return false;
        }
        File tmp = new File(parent, target.getName() + ".tmp");
        try {
            try (FileOutputStream fos = new FileOutputStream(tmp)) {
                fos.write(content.getBytes(StandardCharsets.UTF_8));
                fos.getFD().sync();
            }
            restrictPermissions(tmp);
            if (tmp.renameTo(target)) {
                restrictPermissions(target);
                return true;
            }
            try (FileOutputStream fos = new FileOutputStream(target)) {
                fos.write(content.getBytes(StandardCharsets.UTF_8));
                fos.getFD().sync();
            }
            restrictPermissions(target);
            tmp.delete();
            return true;
        } catch (Exception e) {
            Log.w(TAG, "writeAtomic failed for " + target.getName(), e);
            tmp.delete();
            return false;
        }
    }

    private static void restrictPermissions(File file) {
        try {
            file.setReadable(false, false);
            file.setReadable(true, true);
            file.setWritable(false, false);
            file.setWritable(true, true);
        } catch (Exception ignored) {
        }
    }

    private static String readFileUtf8(File file, int maxBytes) {
        if (file == null || !file.isFile()) {
            return null;
        }
        try (FileInputStream fis = new FileInputStream(file)) {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int total = 0;
            int n;
            while ((n = fis.read(buf)) > 0) {
                int take = Math.min(n, maxBytes - total);
                if (take <= 0) {
                    break;
                }
                bos.write(buf, 0, take);
                total += take;
            }
            return new String(bos.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return null;
        }
    }

    private static String sha256Hex(String input) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
        char[] hex = "0123456789abcdef".toCharArray();
        char[] out = new char[digest.length * 2];
        for (int i = 0; i < digest.length; i++) {
            int v = digest[i] & 0xff;
            out[i * 2] = hex[v >>> 4];
            out[i * 2 + 1] = hex[v & 0x0f];
        }
        return new String(out);
    }

    private static String errorJson(String message) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("ok", false);
            obj.put("error", message != null ? message : "Unknown error");
            return obj.toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"error\":\"Unknown error\"}";
        }
    }
}
