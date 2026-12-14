package com.agy.ui.webview;

import android.content.Context;
import android.net.Uri;
import android.util.Log;
import android.webkit.WebResourceResponse;

import com.agy.ui.CustomThemeMediaStore;
import com.agy.util.MimeTypes;
import com.agy.util.PathSafety;
import com.agy.util.TrustedCoreOrigin;

import java.io.BufferedInputStream;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Serves our extracted web assets from filesDir/web and user custom theme media
 * from filesDir/custom_theme_media for loopback requests with HTTP Range (206) support.
 */
public final class LocalAssetServer {

    private static final String TAG = "WebViewHost";
    private static final String CUSTOM_USER_MEDIA_PREFIX = "/custom-theme/user_media/";

    public WebResourceResponse intercept(Context context, Uri uri, String method, int enginePort) {
        return intercept(context, uri, method, null, enginePort);
    }

    public WebResourceResponse intercept(Context context, Uri uri, String method,
                                         Map<String, String> requestHeaders, int enginePort) {
        if (uri == null || (!"GET".equalsIgnoreCase(method) && !"HEAD".equalsIgnoreCase(method))) {
            return null;
        }
        if (!TrustedCoreOrigin.matches(uri, enginePort)) {
            return null;
        }
        String path = uri.getPath();
        if (path == null || path.isEmpty() || "/".equals(path)) {
            return null;
        }
        // Do not intercept RPC or streaming API endpoints
        if (path.startsWith("/exa.") || path.startsWith("/jetski.") || path.contains("Service")
                || path.contains("connect-websocket")) {
            return null;
        }

        boolean isHead = "HEAD".equalsIgnoreCase(method);
        File target = null;
        boolean isUserMedia = false;

        if (path.startsWith(CUSTOM_USER_MEDIA_PREFIX)) {
            String rawTail = path.substring(CUSTOM_USER_MEDIA_PREFIX.length());
            String fileName = CustomThemeMediaStore.normalizeFileName(rawTail);
            if (!fileName.isEmpty()) {
                File userDir = CustomThemeMediaStore.getUserMediaDir(context);
                File candidate = new File(userDir, fileName);
                try {
                    if (PathSafety.isInside(userDir, candidate) && candidate.isFile() && candidate.canRead()) {
                        target = candidate;
                        isUserMedia = true;
                    }
                } catch (Exception ignored) {
                }
            }
        }

        if (target == null) {
            String relPath = path.startsWith("/") ? path.substring(1) : path;
            File webDir = new File(context.getFilesDir(), "web");
            File candidate = new File(webDir, relPath);
            try {
                if (PathSafety.isInside(webDir, candidate) && candidate.isFile() && candidate.canRead()) {
                    target = candidate;
                }
            } catch (Exception e) {
                return null;
            }
        }

        if (target != null && target.isFile() && target.canRead()) {
            try {
                return serveFile(target, requestHeaders, isHead, isUserMedia);
            } catch (Exception e) {
                Log.w(TAG, "intercept failed for " + path, e);
            }
        }
        return null;
    }

    private static WebResourceResponse serveFile(File target, Map<String, String> requestHeaders,
                                                 boolean isHead, boolean isUserMedia) throws IOException {
        long fileSize = target.length();
        String mime = MimeTypes.getMimeType(target.getName());
        String encoding = MimeTypes.isTextMime(mime) ? "UTF-8" : null;
        String cacheControl = isUserMedia
                ? "no-cache"
                : "public, max-age=31536000, immutable";

        String rangeHeader = findHeaderIgnoreCase(requestHeaders, "Range");
        if (rangeHeader != null && rangeHeader.trim().toLowerCase(Locale.US).startsWith("bytes=")) {
            long[] range = parseByteRange(rangeHeader.trim().substring("bytes=".length()), fileSize);
            if (range == null) {
                Map<String, String> errHeaders = new HashMap<>();
                errHeaders.put("Access-Control-Allow-Origin", "*");
                errHeaders.put("Content-Range", "bytes */" + fileSize);
                errHeaders.put("Content-Length", "0");
                return new WebResourceResponse(
                        "text/plain", "UTF-8", 416, "Range Not Satisfiable",
                        errHeaders, new ByteArrayInputStream(new byte[0]));
            }
            long start = range[0];
            long end = range[1];
            long len = (end - start) + 1L;
            Map<String, String> headers = new HashMap<>();
            headers.put("Access-Control-Allow-Origin", "*");
            headers.put("Accept-Ranges", "bytes");
            headers.put("Cache-Control", cacheControl);
            headers.put("Content-Range", "bytes " + start + "-" + end + "/" + fileSize);
            headers.put("Content-Length", String.valueOf(len));
            InputStream body = isHead
                    ? new ByteArrayInputStream(new byte[0])
                    : new BufferedInputStream(new BoundedFileInputStream(target, start, len), 64 * 1024);
            return new WebResourceResponse(mime, encoding, 206, "Partial Content", headers, body);
        }

        Map<String, String> headers = new HashMap<>();
        headers.put("Access-Control-Allow-Origin", "*");
        headers.put("Accept-Ranges", "bytes");
        headers.put("Cache-Control", cacheControl);
        headers.put("Content-Length", String.valueOf(fileSize));
        InputStream body = isHead
                ? new ByteArrayInputStream(new byte[0])
                : new BufferedInputStream(new FileInputStream(target), 64 * 1024);
        return new WebResourceResponse(mime, encoding, 200, "OK", headers, body);
    }

    private static String findHeaderIgnoreCase(Map<String, String> headers, String name) {
        if (headers == null || headers.isEmpty()) {
            return null;
        }
        String direct = headers.get(name);
        if (direct != null) {
            return direct;
        }
        for (Map.Entry<String, String> entry : headers.entrySet()) {
            if (entry.getKey() != null && entry.getKey().equalsIgnoreCase(name)) {
                return entry.getValue();
            }
        }
        return null;
    }

    /** Parses a single HTTP bytes range spec ("start-end", "start-", or "-suffix"). */
    private static long[] parseByteRange(String spec, long fileSize) {
        if (fileSize <= 0 || spec == null) {
            return null;
        }
        int comma = spec.indexOf(',');
        String first = (comma >= 0 ? spec.substring(0, comma) : spec).trim();
        int dash = first.indexOf('-');
        if (dash < 0) {
            return null;
        }
        String startStr = first.substring(0, dash).trim();
        String endStr = first.substring(dash + 1).trim();
        try {
            if (startStr.isEmpty()) {
                long suffix = Long.parseLong(endStr);
                if (suffix <= 0) {
                    return null;
                }
                long start = Math.max(0L, fileSize - suffix);
                return new long[]{start, fileSize - 1L};
            }
            long start = Long.parseLong(startStr);
            if (start < 0 || start >= fileSize) {
                return null;
            }
            long end = endStr.isEmpty() ? (fileSize - 1L) : Long.parseLong(endStr);
            if (end < start) {
                return null;
            }
            if (end >= fileSize) {
                end = fileSize - 1L;
            }
            return new long[]{start, end};
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /** File-backed stream bounded to [start, start + len) without closing issues in WebView. */
    private static final class BoundedFileInputStream extends InputStream {
        private final RandomAccessFile raf;
        private long remaining;

        BoundedFileInputStream(File file, long start, long len) throws IOException {
            this.raf = new RandomAccessFile(file, "r");
            try {
                this.raf.seek(start);
                this.remaining = len;
            } catch (IOException e) {
                this.raf.close();
                throw e;
            }
        }

        @Override
        public int read() throws IOException {
            if (remaining <= 0) {
                return -1;
            }
            int b = raf.read();
            if (b >= 0) {
                remaining--;
            }
            return b;
        }

        @Override
        public int read(byte[] b, int off, int len) throws IOException {
            if (remaining <= 0) {
                return -1;
            }
            int want = (int) Math.min(len, remaining);
            int n = raf.read(b, off, want);
            if (n > 0) {
                remaining -= n;
            }
            return n;
        }

        @Override
        public long skip(long n) throws IOException {
            if (n <= 0 || remaining <= 0) {
                return 0;
            }
            long step = Math.min(n, remaining);
            raf.seek(raf.getFilePointer() + step);
            remaining -= step;
            return step;
        }

        @Override
        public void close() throws IOException {
            raf.close();
        }
    }
}
