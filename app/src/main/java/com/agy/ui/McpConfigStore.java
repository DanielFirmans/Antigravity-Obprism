package com.agy.ui;

import android.content.Context;
import android.util.Log;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;

/**
 * Atomic JSON reader/writer for {@code <filesDir>/.gemini/config/mcp_config.json}
 * used by the Custom MCP Server manager in the Web UI.
 */
public final class McpConfigStore {

    private static final String TAG = "McpConfigStore";
    private static final int MAX_CONFIG_BYTES = 1048576;
    private static final Object LOCK = new Object();

    private McpConfigStore() {
    }

    public static File configFile(Context context) {
        if (context == null) {
            return null;
        }
        return new File(new File(new File(context.getFilesDir(), ".gemini"), "config"),
                "mcp_config.json");
    }

    public static String readConfigJson(Context context) {
        if (context == null) {
            return errorJson("Context unavailable");
        }
        synchronized (LOCK) {
            File file = configFile(context);
            if (file == null) {
                return errorJson("Config path unavailable");
            }
            try {
                String raw = readFileUtf8(file, MAX_CONFIG_BYTES);
                JSONObject obj;
                if (raw == null || raw.trim().isEmpty()) {
                    obj = new JSONObject();
                    obj.put("mcpServers", new JSONObject());
                } else {
                    obj = new JSONObject(raw.trim());
                    if (!obj.has("mcpServers") || obj.isNull("mcpServers")) {
                        obj.put("mcpServers", new JSONObject());
                    } else if (obj.optJSONObject("mcpServers") == null) {
                        return errorJson("Invalid mcp_config.json: \"mcpServers\" must be an object");
                    }
                }
                JSONObject res = new JSONObject();
                res.put("ok", true);
                res.put("path", file.getAbsolutePath());
                res.put("config", obj);
                res.put("raw", obj.toString(2));
                return res.toString();
            } catch (Exception e) {
                Log.w(TAG, "readConfigJson failed", e);
                return errorJson("Failed to parse mcp_config.json: " + e.getMessage());
            }
        }
    }

    public static String saveConfigJson(Context context, String rawJson) {
        if (context == null) {
            return errorJson("Context unavailable");
        }
        if (rawJson == null || rawJson.trim().isEmpty()) {
            return errorJson("MCP JSON configuration cannot be empty");
        }
        synchronized (LOCK) {
            File file = configFile(context);
            if (file == null) {
                return errorJson("Config path unavailable");
            }
            try {
                JSONObject obj = new JSONObject(rawJson.trim());
                if (!obj.has("mcpServers") || obj.isNull("mcpServers")) {
                    obj.put("mcpServers", new JSONObject());
                }
                JSONObject servers = obj.optJSONObject("mcpServers");
                if (servers == null) {
                    return errorJson("\"mcpServers\" must be a JSON object");
                }
                Iterator<String> keys = servers.keys();
                while (keys.hasNext()) {
                    String key = keys.next();
                    if (key == null || key.trim().isEmpty()) {
                        return errorJson("Server names under \"mcpServers\" cannot be empty");
                    }
                    if (servers.optJSONObject(key) == null) {
                        return errorJson("MCP server \"" + key + "\" entry must be a JSON object");
                    }
                }
                String formatted = obj.toString(2) + "\n";
                if (!writeAtomic(file, formatted)) {
                    return errorJson("Failed to write mcp_config.json");
                }
                JSONObject res = new JSONObject();
                res.put("ok", true);
                res.put("path", file.getAbsolutePath());
                return res.toString();
            } catch (Exception e) {
                Log.w(TAG, "saveConfigJson failed", e);
                return errorJson("Invalid JSON: " + e.getMessage());
            }
        }
    }

    private static boolean writeAtomic(File target, String content) {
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
            Log.w(TAG, "writeAtomic failed", e);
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
