package com.agy.ui;

import android.content.Context;
import android.util.Base64;

import com.agy.util.PathSafety;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Manages persistent user-uploaded media for Custom Theme Mod under
 * filesDir/custom_theme_media and exposes bundled defaults under
 * filesDir/web/custom-theme/user_media.
 */
public final class CustomThemeMediaStore {

    private static final long MAX_UPLOAD_BYTES = 100L * 1024L * 1024L;
    private static final int MAX_CHUNKS = 2048;
    private static final String USER_MEDIA_DIR = "custom_theme_media";
    private static final Object LOCK = new Object();

    private CustomThemeMediaStore() {
    }

    public static File getUserMediaDir(Context context) {
        return new File(context.getFilesDir(), USER_MEDIA_DIR);
    }

    public static File getBundledUserMediaDir(Context context) {
        return new File(new File(new File(context.getFilesDir(), "web"), "custom-theme"), "user_media");
    }

    public static String normalizeFileName(String urlOrName) {
        if (urlOrName == null) {
            return "";
        }
        String s = urlOrName.trim();
        if (s.isEmpty()) {
            return "";
        }
        String lower = s.toLowerCase(Locale.US);
        int idx = lower.indexOf("user_media/");
        if (idx >= 0) {
            String after = s.substring(idx + "user_media/".length());
            int q = after.indexOf('?');
            int h = after.indexOf('#');
            int cut = after.length();
            if (q >= 0 && q < cut) cut = q;
            if (h >= 0 && h < cut) cut = h;
            s = after.substring(0, cut);
        }
        s = decodePathSegment(s);
        int slash = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
        String base = slash >= 0 ? s.substring(slash + 1) : s;
        if (base.isEmpty() || ".".equals(base) || "..".equals(base)
                || base.indexOf('\0') >= 0 || base.contains("/") || base.contains("\\")) {
            return "";
        }
        return base;
    }

    public static String decodePathSegment(String raw) {
        if (raw == null) {
            return "";
        }
        try {
            // Preserve literal '+' characters when decoding path segments.
            return URLDecoder.decode(raw.replace("+", "%2B"), "UTF-8");
        } catch (Exception e) {
            return raw;
        }
    }

    public static String encodeUriComponent(String raw) {
        if (raw == null) {
            return "";
        }
        try {
            return URLEncoder.encode(raw, "UTF-8")
                    .replace("+", "%20")
                    .replace("%21", "!")
                    .replace("%27", "'")
                    .replace("%28", "(")
                    .replace("%29", ")")
                    .replace("%7E", "~");
        } catch (Exception e) {
            return raw;
        }
    }

    private static String getMediaKind(String fileName) {
        if (fileName == null) {
            return null;
        }
        int dot = fileName.lastIndexOf('.');
        if (dot < 0 || dot == fileName.length() - 1) {
            return null;
        }
        String ext = fileName.substring(dot + 1).toLowerCase(Locale.US);
        switch (ext) {
            case "webp":
            case "png":
            case "jpg":
            case "jpeg":
            case "gif":
            case "svg":
            case "bmp":
            case "avif":
                return "image";
            case "mp4":
            case "webm":
            case "mov":
            case "m4v":
                return "video";
            case "mp3":
            case "ogg":
            case "wav":
            case "m4a":
            case "aac":
            case "flac":
                return "audio";
            default:
                return null;
        }
    }

    private static String stripMediaTimestamp(String fileName) {
        int us = fileName.indexOf('_');
        if (us >= 10 && us < fileName.length() - 1) {
            boolean allDigits = true;
            for (int i = 0; i < us; i++) {
                char c = fileName.charAt(i);
                if (c < '0' || c > '9') {
                    allDigits = false;
                    break;
                }
            }
            if (allDigits) {
                return fileName.substring(us + 1);
            }
        }
        return fileName;
    }

    private static String sanitizeUploadBase(String rawName) {
        String s = rawName == null ? "" : rawName.replace('\\', '/');
        int slash = s.lastIndexOf('/');
        String tail = slash >= 0 ? s.substring(slash + 1) : s;
        StringBuilder sb = new StringBuilder(tail.length());
        for (int i = 0; i < tail.length(); i++) {
            char c = tail.charAt(i);
            if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z')
                    || (c >= '0' && c <= '9') || c == '.' || c == '_' || c == '-') {
                sb.append(c);
            } else {
                sb.append('_');
            }
        }
        String cleaned = sb.toString();
        while (cleaned.startsWith(".")) {
            cleaned = cleaned.substring(1);
        }
        return cleaned.isEmpty() ? "media.bin" : cleaned;
    }

    private static boolean isValidUploadId(String uploadId) {
        if (uploadId == null || uploadId.isEmpty() || uploadId.length() > 64) {
            return false;
        }
        for (int i = 0; i < uploadId.length(); i++) {
            char c = uploadId.charAt(i);
            boolean ok = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z')
                    || (c >= '0' && c <= '9') || c == '-' || c == '_';
            if (!ok) {
                return false;
            }
        }
        return true;
    }

    private static String md5Hex(File file) throws Exception {
        MessageDigest md = MessageDigest.getInstance("MD5");
        byte[] buf = new byte[64 * 1024];
        try (InputStream is = new FileInputStream(file)) {
            int n;
            while ((n = is.read(buf)) > 0) {
                md.update(buf, 0, n);
            }
        }
        byte[] digest = md.digest();
        char[] hex = "0123456789abcdef".toCharArray();
        char[] out = new char[digest.length * 2];
        for (int i = 0; i < digest.length; i++) {
            int v = digest[i] & 0xff;
            out[i * 2] = hex[v >>> 4];
            out[i * 2 + 1] = hex[v & 0x0f];
        }
        return new String(out);
    }

    private static final class MediaItem {
        final String url;
        final String fileName;
        final String name;
        final String kind;
        final long size;
        final long addedAt;
        final boolean bundled;

        MediaItem(String url, String fileName, String name, String kind, long size, long addedAt, boolean bundled) {
            this.url = url;
            this.fileName = fileName;
            this.name = name;
            this.kind = kind;
            this.size = size;
            this.addedAt = addedAt;
            this.bundled = bundled;
        }

        JSONObject toJson() throws Exception {
            JSONObject obj = new JSONObject();
            obj.put("url", url);
            obj.put("fileName", fileName);
            obj.put("name", name);
            obj.put("kind", kind);
            obj.put("size", size);
            obj.put("addedAt", addedAt);
            return obj;
        }
    }

    private static void scanDirectory(File dir, boolean bundled, Map<String, MediaItem> byHash, Set<String> seenNames) {
        if (dir == null || !dir.isDirectory()) {
            return;
        }
        File[] files = dir.listFiles();
        if (files == null) {
            return;
        }
        for (File f : files) {
            if (!f.isFile() || !f.canRead()) {
                continue;
            }
            String fileName = f.getName();
            if (fileName.startsWith(".upload_") || fileName.endsWith(".tmp")) {
                continue;
            }
            String kind = getMediaKind(fileName);
            if (kind == null) {
                continue;
            }
            if (seenNames.contains(fileName)) {
                continue;
            }
            try {
                String md5 = md5Hex(f);
                long size = f.length();
                long mtime = f.lastModified();
                MediaItem item = new MediaItem(
                        "user_media/" + encodeUriComponent(fileName),
                        fileName,
                        stripMediaTimestamp(fileName),
                        kind,
                        size,
                        mtime,
                        bundled);
                seenNames.add(fileName);
                MediaItem existing = byHash.get(md5);
                if (existing == null || (!bundled && existing.bundled) || (bundled == existing.bundled && item.addedAt > existing.addedAt)) {
                    byHash.put(md5, item);
                }
            } catch (Exception ignored) {
            }
        }
    }

    private static JSONObject buildMediaObject(Context context) throws Exception {
        Map<String, MediaItem> byHash = new HashMap<>();
        Set<String> seenNames = new HashSet<>();
        scanDirectory(getUserMediaDir(context), false, byHash, seenNames);
        scanDirectory(getBundledUserMediaDir(context), true, byHash, seenNames);

        List<MediaItem> images = new ArrayList<>();
        List<MediaItem> videos = new ArrayList<>();
        List<MediaItem> audios = new ArrayList<>();
        for (MediaItem item : byHash.values()) {
            if ("image".equals(item.kind)) {
                images.add(item);
            } else if ("video".equals(item.kind)) {
                videos.add(item);
            } else {
                audios.add(item);
            }
        }
        Comparator<MediaItem> byNewest = new Comparator<MediaItem>() {
            @Override
            public int compare(MediaItem a, MediaItem b) {
                return Long.compare(b.addedAt, a.addedAt);
            }
        };
        Collections.sort(images, byNewest);
        Collections.sort(videos, byNewest);
        Collections.sort(audios, byNewest);

        JSONArray imgArr = new JSONArray();
        for (MediaItem it : images) imgArr.put(it.toJson());
        JSONArray vidArr = new JSONArray();
        for (MediaItem it : videos) vidArr.put(it.toJson());
        JSONArray audArr = new JSONArray();
        for (MediaItem it : audios) audArr.put(it.toJson());

        JSONObject root = new JSONObject();
        root.put("images", imgArr);
        root.put("videos", vidArr);
        root.put("audios", audArr);
        return root;
    }

    public static String listMediaJson(Context context) {
        if (context == null) {
            return "{\"ok\":false,\"error\":\"context unavailable\"}";
        }
        synchronized (LOCK) {
            try {
                JSONObject res = buildMediaObject(context);
                res.put("ok", true);
                return res.toString();
            } catch (Exception e) {
                return errorJson(e.getMessage());
            }
        }
    }

    public static String uploadChunkJson(Context context, String uploadId, int chunkIndex, int totalChunks,
                                         String rawFileName, String base64Chunk) {
        if (context == null) {
            return errorJson("context unavailable");
        }
        if (!isValidUploadId(uploadId)) {
            return errorJson("invalid uploadId");
        }
        if (totalChunks < 1 || totalChunks > MAX_CHUNKS || chunkIndex < 0 || chunkIndex >= totalChunks) {
            return errorJson("invalid chunk index");
        }
        String safeBase = sanitizeUploadBase(rawFileName);
        String kind = getMediaKind(safeBase);
        if (kind == null) {
            return errorJson("unsupported media type");
        }

        byte[] decoded;
        try {
            decoded = base64Chunk == null || base64Chunk.isEmpty()
                    ? new byte[0]
                    : Base64.decode(base64Chunk, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            return errorJson("invalid base64 chunk");
        }

        synchronized (LOCK) {
            File dir = getUserMediaDir(context);
            if (!dir.exists() && !dir.mkdirs()) {
                return errorJson("cannot create user media directory");
            }
            File tmp = new File(dir, ".upload_" + uploadId + ".tmp");
            try {
                if (!PathSafety.isInside(dir, tmp)) {
                    return errorJson("invalid temp path");
                }
                if (chunkIndex == 0 && tmp.exists()) {
                    tmp.delete();
                }
                if (chunkIndex > 0 && !tmp.isFile()) {
                    return errorJson("upload session not found");
                }
                long currentLen = tmp.isFile() ? tmp.length() : 0L;
                if (currentLen + decoded.length > MAX_UPLOAD_BYTES) {
                    tmp.delete();
                    return errorJson("file too large (max 100MB)");
                }
                if (chunkIndex == 0) {
                    // Prune stale unfinished temp files older than 24h.
                    pruneOldTempFiles(dir);
                }
                try (FileOutputStream fos = new FileOutputStream(tmp, chunkIndex > 0)) {
                    if (decoded.length > 0) {
                        fos.write(decoded);
                    }
                }

                if (chunkIndex < totalChunks - 1) {
                    JSONObject progress = new JSONObject();
                    progress.put("ok", true);
                    progress.put("done", false);
                    return progress.toString();
                }

                long totalSize = tmp.length();
                String uploadMd5 = md5Hex(tmp);
                String dupName = findDuplicateFile(dir, totalSize, uploadMd5);
                if (dupName == null) {
                    dupName = findDuplicateFile(getBundledUserMediaDir(context), totalSize, uploadMd5);
                }
                if (dupName != null) {
                    tmp.delete();
                    JSONObject dupResp = new JSONObject();
                    dupResp.put("ok", true);
                    dupResp.put("done", true);
                    dupResp.put("duplicate", true);
                    dupResp.put("url", "user_media/" + encodeUriComponent(dupName));
                    dupResp.put("fileName", dupName);
                    dupResp.put("name", stripMediaTimestamp(dupName));
                    dupResp.put("kind", kind);
                    return dupResp.toString();
                }

                String finalName = System.currentTimeMillis() + "_" + safeBase;
                File dest = new File(dir, finalName);
                while (dest.exists()) {
                    finalName = (System.currentTimeMillis() + 1) + "_" + safeBase;
                    dest = new File(dir, finalName);
                }
                if (!tmp.renameTo(dest)) {
                    try (FileInputStream fis = new FileInputStream(tmp);
                         FileOutputStream fos = new FileOutputStream(dest)) {
                        byte[] buf = new byte[64 * 1024];
                        int n;
                        while ((n = fis.read(buf)) > 0) {
                            fos.write(buf, 0, n);
                        }
                    }
                    tmp.delete();
                }

                JSONObject resp = new JSONObject();
                resp.put("ok", true);
                resp.put("done", true);
                resp.put("duplicate", false);
                resp.put("url", "user_media/" + encodeUriComponent(finalName));
                resp.put("fileName", finalName);
                resp.put("name", stripMediaTimestamp(finalName));
                resp.put("kind", kind);
                return resp.toString();
            } catch (Exception e) {
                tmp.delete();
                return errorJson(e.getMessage());
            }
        }
    }

    public static String deleteMediaJson(Context context, String urlOrName) {
        if (context == null) {
            return errorJson("context unavailable");
        }
        String targetName = normalizeFileName(urlOrName);
        if (targetName.isEmpty()) {
            return errorJson("invalid media target");
        }
        synchronized (LOCK) {
            try {
                File dir = getUserMediaDir(context);
                JSONArray deleted = new JSONArray();
                if (dir.isDirectory()) {
                    File targetFile = new File(dir, targetName);
                    if (PathSafety.isInside(dir, targetFile) && targetFile.isFile()) {
                        long size = targetFile.length();
                        String md5 = md5Hex(targetFile);
                        File[] entries = dir.listFiles();
                        if (entries != null) {
                            for (File candidate : entries) {
                                if (!candidate.isFile()) {
                                    continue;
                                }
                                if (candidate.getCanonicalPath().equals(targetFile.getCanonicalPath())
                                        || (candidate.length() == size && md5Hex(candidate).equals(md5))) {
                                    if (candidate.delete()) {
                                        deleted.put(candidate.getName());
                                    }
                                }
                            }
                        }
                    }
                }
                JSONObject resp = new JSONObject();
                resp.put("ok", true);
                resp.put("deleted", deleted);
                resp.put("media", buildMediaObject(context));
                return resp.toString();
            } catch (Exception e) {
                return errorJson(e.getMessage());
            }
        }
    }

    private static String findDuplicateFile(File dir, long size, String md5) {
        if (dir == null || !dir.isDirectory()) {
            return null;
        }
        File[] files = dir.listFiles();
        if (files == null) {
            return null;
        }
        for (File f : files) {
            if (!f.isFile()) {
                continue;
            }
            String name = f.getName();
            if (name.startsWith(".upload_") || name.endsWith(".tmp")) {
                continue;
            }
            if (f.length() == size) {
                try {
                    if (md5Hex(f).equals(md5)) {
                        return name;
                    }
                } catch (Exception ignored) {
                }
            }
        }
        return null;
    }

    private static void pruneOldTempFiles(File dir) {
        long cutoff = System.currentTimeMillis() - 24L * 60L * 60L * 1000L;
        File[] files = dir.listFiles();
        if (files == null) {
            return;
        }
        for (File f : files) {
            if (f.isFile() && f.getName().startsWith(".upload_") && f.lastModified() < cutoff) {
                f.delete();
            }
        }
    }

    /** Utility exposed for LocalAssetServer range reads. */
    public static byte[] readSlice(File file, long start, int len) throws Exception {
        byte[] out = new byte[len];
        try (RandomAccessFile raf = new RandomAccessFile(file, "r")) {
            raf.seek(start);
            int off = 0;
            while (off < len) {
                int r = raf.read(out, off, len - off);
                if (r <= 0) break;
                off += r;
            }
        }
        return out;
    }

    private static String errorJson(String msg) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("ok", false);
            obj.put("error", msg == null ? "unknown error" : msg);
            return obj.toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"error\":\"error\"}";
        }
    }
}
