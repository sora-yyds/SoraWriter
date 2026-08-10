package io.sorawriter.android.validation;

import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewAssetLoader;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.ByteBuffer;
import java.nio.CharBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.CharsetDecoder;
import java.nio.charset.CharsetEncoder;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@SuppressWarnings("deprecation")
public final class MainActivity extends Activity {
    private static final int REQUEST_OPEN_DOCUMENT = 2001;
    private static final int REQUEST_CREATE_DOCUMENT = 2002;
    private static final int MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;
    private static final int MAX_SNAPSHOT_BYTES = 5 * 1024 * 1024;
    private static final String ASSET_URL = "https://appassets.androidplatform.net/assets/editor/index.html";

    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();
    private WebView webView;
    private WebViewAssetLoader assetLoader;
    private PendingSave pendingSave;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        configureWebView(webView);
        setContentView(webView);
        webView.loadUrl(ASSET_URL);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_OPEN_DOCUMENT) {
            if (resultCode != RESULT_OK || data == null || data.getData() == null) {
                sendEmptyCallback("receiveSaveCancelled");
                return;
            }
            Uri uri = data.getData();
            retainPermission(uri, data.getFlags());
            ioExecutor.execute(() -> readDocument(uri));
            return;
        }
        if (requestCode == REQUEST_CREATE_DOCUMENT) {
            PendingSave save = pendingSave;
            pendingSave = null;
            if (resultCode != RESULT_OK || data == null || data.getData() == null || save == null) {
                sendEmptyCallback("receiveSaveCancelled");
                return;
            }
            Uri uri = data.getData();
            retainPermission(uri, data.getFlags());
            ioExecutor.execute(() -> writeDocument(uri, save));
        }
    }

    @Override
    public void onBackPressed() {
        runScript("window.soraAndroid && window.soraAndroid.requestBack();");
    }

    @Override
    protected void onPause() {
        // Flush the web editor's recovery snapshot before a picker, rotation, or background eviction.
        runScript("window.dispatchEvent(new PageTransitionEvent('pagehide'));");
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.removeJavascriptInterface("SoraNative");
            webView.destroy();
        }
        ioExecutor.shutdownNow();
        super.onDestroy();
    }

    private void configureWebView(WebView target) {
        WebSettings settings = target.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setBlockNetworkLoads(true);
        settings.setDomStorageEnabled(false);
        settings.setDatabaseEnabled(false);
        settings.setGeolocationEnabled(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSafeBrowsingEnabled(true);
        assetLoader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
            .build();
        target.addJavascriptInterface(new AndroidBridge(), "SoraNative");
        target.setWebViewClient(new WebViewClient() {
            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assetLoader == null ? null : assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return true;
            }
        });
    }

    private void retainPermission(Uri uri, int resultFlags) {
        int permissionFlags = resultFlags
            & (Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        try {
            getContentResolver().takePersistableUriPermission(uri, permissionFlags);
        } catch (SecurityException ignored) {
            // Some document providers grant session-only access; the current operation can still proceed.
        }
    }

    private void readDocument(Uri uri) {
        try (InputStream input = getContentResolver().openInputStream(uri)) {
            if (input == null) throw new IOException("系统文档提供器未返回可读取内容。");
            byte[] bytes = readLimited(input, MAX_DOCUMENT_BYTES);
            boolean hasUtf8Bom = bytes.length >= 3
                && (bytes[0] & 0xff) == 0xef
                && (bytes[1] & 0xff) == 0xbb
                && (bytes[2] & 0xff) == 0xbf;
            String sourceText;
            try {
                sourceText = decodeUtf8Strict(bytes, hasUtf8Bom);
            } catch (CharacterCodingException error) {
                throw new IOException("文档不是有效的 UTF-8；为避免损坏，Android 技术验证外壳未打开它。", error);
            }
            JSONObject payload = baseFilePayload(uri, hasUtf8Bom);
            payload.put("sourceText", sourceText);
            sendJsonCallback("receiveOpen", payload);
        } catch (Exception error) {
            sendError("open", error);
        }
    }

    private void writeDocument(Uri uri, PendingSave save) {
        if (!"content".equalsIgnoreCase(uri.getScheme())) {
            sendError("save", new IOException("仅允许写入系统授权的 content URI。"));
            return;
        }
        byte[] sourceBytes;
        try {
            sourceBytes = encodeUtf8Strict(save.sourceText);
        } catch (CharacterCodingException error) {
            sendError("save", new IOException("文档包含无法无损保存的 Unicode 字符；原文未写入。", error));
            return;
        }
        if (sourceBytes.length > MAX_DOCUMENT_BYTES) {
            sendError("save", new IOException("文档超过 Android 技术验证的 4 MB 上限。"));
            return;
        }
        try {
            ParcelFileDescriptor descriptor = openWritableDescriptor(uri);
            if (descriptor == null) throw new IOException("系统文档提供器未返回可写入目标。");
            try (ParcelFileDescriptor.AutoCloseOutputStream output = new ParcelFileDescriptor.AutoCloseOutputStream(descriptor)) {
                if (save.hasUtf8Bom) output.write(new byte[] {(byte) 0xef, (byte) 0xbb, (byte) 0xbf});
                output.write(sourceBytes);
                output.flush();
                output.getFD().sync();
            }
            sendJsonCallback("receiveSave", baseFilePayload(uri, save.hasUtf8Bom));
        } catch (Exception error) {
            sendError("save", error);
        }
    }

    private ParcelFileDescriptor openWritableDescriptor(Uri uri) throws FileNotFoundException {
        try {
            return getContentResolver().openFileDescriptor(uri, "rwt");
        } catch (FileNotFoundException error) {
            // A few providers support truncating writes but not the stronger read/write/truncate mode.
            return getContentResolver().openFileDescriptor(uri, "wt");
        }
    }

    private JSONObject baseFilePayload(Uri uri, boolean hasUtf8Bom) throws JSONException {
        JSONObject payload = new JSONObject();
        payload.put("uri", uri.toString());
        payload.put("displayName", queryDisplayName(uri));
        payload.put("hasUtf8Bom", hasUtf8Bom);
        payload.put("modifiedTimeMs", System.currentTimeMillis());
        return payload;
    }

    private String queryDisplayName(Uri uri) {
        try (Cursor cursor = getContentResolver().query(uri, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int column = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (column >= 0) {
                    String value = cursor.getString(column);
                    if (value != null && !value.isBlank()) return value;
                }
            }
        } catch (RuntimeException ignored) {
            // A provider may omit display metadata; the URI remains the stable identity.
        }
        String segment = uri.getLastPathSegment();
        return segment == null || segment.isBlank() ? "未命名.md" : segment;
    }

    private static byte[] readLimited(InputStream input, int limit) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        byte[] buffer = new byte[16 * 1024];
        int total = 0;
        int read;
        while ((read = input.read(buffer)) != -1) {
            total += read;
            if (total > limit) throw new IOException("文档超过 Android 技术验证的 4 MB 上限。");
            output.write(buffer, 0, read);
        }
        return output.toByteArray();
    }

    private static String decodeUtf8Strict(byte[] bytes, boolean hasUtf8Bom) throws CharacterCodingException {
        int offset = hasUtf8Bom ? 3 : 0;
        CharsetDecoder decoder = StandardCharsets.UTF_8.newDecoder()
            .onMalformedInput(CodingErrorAction.REPORT)
            .onUnmappableCharacter(CodingErrorAction.REPORT);
        return decoder.decode(ByteBuffer.wrap(bytes, offset, bytes.length - offset)).toString();
    }

    private static byte[] encodeUtf8Strict(String value) throws CharacterCodingException {
        CharsetEncoder encoder = StandardCharsets.UTF_8.newEncoder()
            .onMalformedInput(CodingErrorAction.REPORT)
            .onUnmappableCharacter(CodingErrorAction.REPORT);
        ByteBuffer encoded = encoder.encode(CharBuffer.wrap(value));
        byte[] bytes = new byte[encoded.remaining()];
        encoded.get(bytes);
        return bytes;
    }

    private File snapshotFile() {
        return new File(getFilesDir(), "recovery/mobile-snapshot-v1.json");
    }

    private void saveSnapshotFile(String snapshotJson) throws IOException {
        byte[] bytes = snapshotJson.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > MAX_SNAPSHOT_BYTES) throw new IOException("恢复快照超过 5 MB 上限。");
        File destination = snapshotFile();
        File directory = destination.getParentFile();
        if (directory == null || (!directory.exists() && !directory.mkdirs())) {
            throw new IOException("无法创建应用私有恢复目录。");
        }
        File temporary = File.createTempFile("mobile-snapshot-", ".tmp", directory);
        try {
            try (FileOutputStream output = new FileOutputStream(temporary)) {
                output.write(bytes);
                output.flush();
                output.getFD().sync();
            }
            try {
                Files.move(
                    temporary.toPath(),
                    destination.toPath(),
                    StandardCopyOption.ATOMIC_MOVE,
                    StandardCopyOption.REPLACE_EXISTING
                );
            } catch (AtomicMoveNotSupportedException error) {
                Files.move(temporary.toPath(), destination.toPath(), StandardCopyOption.REPLACE_EXISTING);
            }
        } finally {
            if (temporary.exists()) temporary.delete();
        }
    }

    private String loadSnapshotFile() throws IOException {
        File source = snapshotFile();
        if (!source.isFile()) return "";
        if (source.length() > MAX_SNAPSHOT_BYTES) throw new IOException("恢复快照超过 5 MB 上限。");
        try (FileInputStream input = new FileInputStream(source)) {
            return new String(readLimited(input, MAX_SNAPSHOT_BYTES), StandardCharsets.UTF_8);
        }
    }

    private void sendError(String operation, Exception error) {
        try {
            JSONObject payload = new JSONObject();
            payload.put("operation", operation);
            payload.put("message", error.getMessage() == null ? error.getClass().getSimpleName() : error.getMessage());
            sendJsonCallback("receiveError", payload);
        } catch (JSONException ignored) {
            sendEmptyCallback("receiveSaveCancelled");
        }
    }

    private void sendJsonCallback(String method, JSONObject payload) {
        String argument = JSONObject.quote(payload.toString());
        runScript("window.soraAndroid && window.soraAndroid." + method + "(" + argument + ");");
    }

    private void sendEmptyCallback(String method) {
        runScript("window.soraAndroid && window.soraAndroid." + method + "();");
    }

    private void runScript(String script) {
        runOnUiThread(() -> {
            if (webView != null) webView.evaluateJavascript(script, null);
        });
    }

    private static final class PendingSave {
        private final String sourceText;
        private final boolean hasUtf8Bom;

        private PendingSave(String sourceText, boolean hasUtf8Bom) {
            this.sourceText = sourceText;
            this.hasUtf8Bom = hasUtf8Bom;
        }
    }

    public final class AndroidBridge {
        @JavascriptInterface
        public void openDocument() {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("text/*");
                intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[] {
                    "text/markdown",
                    "text/plain",
                    "application/octet-stream",
                });
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                startActivityForResult(intent, REQUEST_OPEN_DOCUMENT);
            });
        }

        @JavascriptInterface
        public void saveDocument(String sourceText, String documentUri, String suggestedName, boolean hasUtf8Bom) {
            PendingSave save = new PendingSave(sourceText == null ? "" : sourceText, hasUtf8Bom);
            if (documentUri != null && !documentUri.isBlank()) {
                Uri uri = Uri.parse(documentUri);
                ioExecutor.execute(() -> writeDocument(uri, save));
                return;
            }
            pendingSave = save;
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("text/markdown");
                intent.putExtra(Intent.EXTRA_TITLE, safeSuggestedName(suggestedName));
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                startActivityForResult(intent, REQUEST_CREATE_DOCUMENT);
            });
        }

        @JavascriptInterface
        public void saveSnapshot(String snapshotJson) {
            ioExecutor.execute(() -> {
                try {
                    saveSnapshotFile(snapshotJson == null ? "" : snapshotJson);
                } catch (Exception error) {
                    sendError("snapshot", error);
                }
            });
        }

        @JavascriptInterface
        public String loadSnapshot() {
            try {
                return loadSnapshotFile();
            } catch (Exception error) {
                sendError("snapshot", error);
                return "";
            }
        }

        @JavascriptInterface
        public void clearSnapshot() {
            ioExecutor.execute(() -> {
                File snapshot = snapshotFile();
                if (snapshot.exists() && !snapshot.delete()) {
                    sendError("snapshot", new IOException("无法删除已完成的恢复快照。"));
                }
            });
        }

        @JavascriptInterface
        public void finishApp() {
            runOnUiThread(MainActivity.this::finish);
        }

        private String safeSuggestedName(String value) {
            if (value == null || value.isBlank()) return "未命名.md";
            String cleaned = value.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
            if (cleaned.isEmpty()) return "未命名.md";
            return cleaned.toLowerCase().endsWith(".md") || cleaned.toLowerCase().endsWith(".markdown")
                ? cleaned
                : cleaned + ".md";
        }
    }
}
