package com.agy.util;

import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.util.Log;

import java.io.File;

/**
 * Resolves Storage Access Framework (SAF) tree URIs to real filesystem paths.
 */
public final class DocumentsContractHelper {

    private static final String TAG = "DocumentsContractHelper";

    private DocumentsContractHelper() {
    }

    public static String resolveTreeUriToPath(Context context, Uri treeUri) {
        if (treeUri == null) {
            return null;
        }
        try {
            String documentId = DocumentsContract.getTreeDocumentId(treeUri);
            if (documentId == null) {
                return null;
            }
            String baseStorage = Environment.getExternalStorageDirectory().getAbsolutePath();
            String downloadsPath = Environment.getExternalStoragePublicDirectory(
                    Environment.DIRECTORY_DOWNLOADS).getAbsolutePath();
            String documentsPath = Environment.getExternalStoragePublicDirectory(
                    Environment.DIRECTORY_DOCUMENTS).getAbsolutePath();
            return resolveDocumentId(treeUri.getAuthority(), documentId, baseStorage, downloadsPath, documentsPath);
        } catch (Throwable t) {
            Log.w(TAG, "Error resolving tree uri to path: " + treeUri, t);
            return null;
        }
    }

    /**
     * Resolves a SAF document ID (e.g. primary:..., home:..., raw:..., downloads)
     * into a normalized filesystem path.
     */
    public static String resolveDocumentId(String authority, String documentId,
                                           String baseStorage, String downloadsPath,
                                           String documentsPath) {
        if (documentId == null || documentId.trim().isEmpty()) {
            return null;
        }
        String trimmed = documentId.trim();

        // 1. Direct raw path (e.g. "raw:/storage/emulated/0/Download/foo")
        if (trimmed.startsWith("raw:")) {
            String rawPath = trimmed.substring("raw:".length());
            if (!rawPath.isEmpty()) {
                return new File(rawPath).getAbsolutePath();
            }
        }

        // 2. Downloads provider virtual root ("downloads", "msd:...", numeric ID)
        if ("com.android.providers.downloads.documents".equals(authority)) {
            if ("downloads".equalsIgnoreCase(trimmed)
                    || trimmed.startsWith("msd:")
                    || trimmed.matches("\\d+")) {
                return new File(downloadsPath).getAbsolutePath();
            }
        }
        if ("downloads".equalsIgnoreCase(trimmed)) {
            return new File(downloadsPath).getAbsolutePath();
        }

        // 3. Volume/root-prefixed IDs ("primary:...", "home:...", "<uuid>:...")
        int colonIdx = trimmed.indexOf(':');
        if (colonIdx >= 0) {
            String volume = trimmed.substring(0, colonIdx);
            String subPath = stripLeadingSlashes(trimmed.substring(colonIdx + 1));

            if ("primary".equalsIgnoreCase(volume)) {
                return joinNormalized(baseStorage, subPath);
            }
            if ("home".equalsIgnoreCase(volume)) {
                return joinNormalized(documentsPath, subPath);
            }
            File external = subPath.isEmpty()
                    ? new File("/storage/" + volume)
                    : new File("/storage/" + volume, subPath);
            if (external.exists()) {
                return external.getAbsolutePath();
            }
            return joinNormalized(baseStorage, subPath);
        }

        String cleanDocId = stripLeadingSlashes(trimmed);
        return joinNormalized(baseStorage, cleanDocId);
    }

    private static String stripLeadingSlashes(String value) {
        int i = 0;
        while (i < value.length() && value.charAt(i) == '/') {
            i++;
        }
        return i == 0 ? value : value.substring(i);
    }

    private static String joinNormalized(String base, String subPath) {
        if (subPath == null || subPath.isEmpty()) {
            return new File(base).getAbsolutePath();
        }
        return new File(base, subPath).getAbsolutePath();
    }
}
