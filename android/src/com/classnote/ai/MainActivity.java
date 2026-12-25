package com.classnote.ai;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.zip.GZIPInputStream;
import java.util.regex.Pattern;
import java.util.regex.Matcher;
import java.util.Locale;
import java.nio.charset.Charset;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    public static final String PREFS_NAME = "classnote_native_prefs";
    private static final int REQ_FILE_CHOOSER = 2001;
    private static final int REQ_NOTIF_PERM = 2002;
    private static final int REQ_CALENDAR_PERM = 2003;
    private static final int REQ_PDF_PICKER = 2004;

    private FrameLayout rootContainer;
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private EduBrowserOverlay eduBrowserOverlay;
    private final ExecutorService httpPool = Executors.newCachedThreadPool();

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        int paperColor = Color.parseColor("#FAF9F5");
        try {
            window.setStatusBarColor(paperColor);
            window.setNavigationBarColor(paperColor);
        } catch (Throwable ignored) {}

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Api30InsetsHelper.setupEdgeToEdge(window);
        }

        // 原生安全区容器：自动避让状态栏、居中挖孔、底部手势条和软键盘
        rootContainer = new FrameLayout(this);
        rootContainer.setBackgroundColor(paperColor);

        rootContainer.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                return Api30InsetsHelper.applyContainerInsets(v, insets);
            } else {
                try {
                    v.setPadding(
                            insets.getSystemWindowInsetLeft(),
                            insets.getSystemWindowInsetTop(),
                            insets.getSystemWindowInsetRight(),
                            insets.getSystemWindowInsetBottom()
                    );
                    return insets.consumeSystemWindowInsets();
                } catch (Throwable ignored) {
                    return insets;
                }
            }
        });

        setContentView(rootContainer);

        // 必须在 setContentView 之后配置状态栏/导航栏浅色外观，避免部分 Android 11-14 机型空指针闪退
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            try {
                window.getDecorView().post(() -> Api30InsetsHelper.applyLightSystemBars(window));
            } catch (Throwable ignored) {}
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                window.getDecorView().setSystemUiVisibility(
                        View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
                );
            } catch (Throwable ignored) {}
        }

        try {
            rootContainer.requestApplyInsets();
        } catch (Throwable ignored) {}

        LiveNotificationHelper.ensureChannels(this);

        if (!initWebView(paperColor)) {
            showWebViewFallbackUI();
            return;
        }

        requestNotificationPermissionIfNeeded();
    }

    @SuppressLint("SetJavaScriptEnabled")
    private boolean initWebView(int paperColor) {
        try {
            webView = new WebView(this);
            webView.setBackgroundColor(paperColor);
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            rootContainer.addView(
                    webView,
                    new FrameLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.MATCH_PARENT
                    )
            );

            WebSettings ws = webView.getSettings();
            ws.setJavaScriptEnabled(true);
            ws.setDomStorageEnabled(true);
            ws.setDatabaseEnabled(true);
            ws.setAllowFileAccess(true);
            try {
                ws.setAllowFileAccessFromFileURLs(true);
                ws.setAllowUniversalAccessFromFileURLs(true);
            } catch (Throwable ignored) {}
            ws.setMediaPlaybackRequiresUserGesture(false);
            ws.setUseWideViewPort(false);
            ws.setLoadWithOverviewMode(false);
            ws.setBuiltInZoomControls(false);
            ws.setDisplayZoomControls(false);
            ws.setTextZoom(100);

            webView.addJavascriptInterface(new AndroidBridge(this), "AndroidBridge");
            webView.setWebViewClient(new WebViewClient() {
                @Override
                public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                    try {
                        if (rootContainer != null && view != null) {
                            rootContainer.removeView(view);
                            view.destroy();
                        }
                        webView = null;
                        if (!isFinishing() && !isDestroyed()) {
                            initWebView(paperColor);
                        }
                    } catch (Throwable ignored) {}
                    return true;
                }
            });
            webView.setWebChromeClient(new WebChromeClient() {
                @Override
                public boolean onShowFileChooser(
                        WebView view,
                        ValueCallback<Uri[]> callback,
                        FileChooserParams params
                ) {
                    if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                    filePathCallback = callback;
                    try {
                        startActivityForResult(params.createIntent(), REQ_FILE_CHOOSER);
                        return true;
                    } catch (Exception e) {
                        filePathCallback = null;
                        return false;
                    }
                }
            });

            webView.loadUrl("file:///android_asset/www/index.html");
            return true;
        } catch (Throwable t) {
            webView = null;
            return false;
        }
    }

    private void showWebViewFallbackUI() {
        TextView tv = new TextView(this);
        tv.setText("当前手机的系统 WebView 组件不可用或正在更新，请在应用商店更新 Android System WebView 后重新打开「课小助」。");
        tv.setTextColor(Color.parseColor("#3D3929"));
        tv.setTextSize(15f);
        tv.setGravity(Gravity.CENTER);
        int pad = (int) (24 * getResources().getDisplayMetrics().density);
        tv.setPadding(pad, pad, pad, pad);
        rootContainer.removeAllViews();
        rootContainer.addView(
                tv,
                new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                )
        );
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (rootContainer != null) {
            try {
                rootContainer.requestApplyInsets();
            } catch (Throwable ignored) {}
        }
        if (webView != null) {
            try {
                webView.evaluateJavascript(
                        "(function(){ if(window.onAndroidResume) window.onAndroidResume(); })()", null
                );
            } catch (Throwable ignored) {}
        }
    }

    private void requestNotificationPermissionIfNeeded() {
        try {
            if (Build.VERSION.SDK_INT >= 33) {
                if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF_PERM);
                }
            }
        } catch (Throwable ignored) {}
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE_CHOOSER && filePathCallback != null) {
            try {
                Uri[] results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
                filePathCallback.onReceiveValue(results);
            } catch (Throwable ignored) {
                filePathCallback.onReceiveValue(null);
            }
            filePathCallback = null;
        }
        if (requestCode == REQ_PDF_PICKER) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                renderPdfUriToJs(data.getData());
            } else {
                notifyPdfResult("{\"ok\":false,\"cancelled\":true}");
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (webView != null) {
            try {
                webView.evaluateJavascript(
                        "(function(){ if(window.onAndroidResume) window.onAndroidResume(); })()", null
                );
            } catch (Throwable ignored) {}
        }
    }

    @Override
    public void onBackPressed() {
        if (eduBrowserOverlay != null && eduBrowserOverlay.isShowing()) {
            if (eduBrowserOverlay.handleBackPressed()) return;
        }
        if (webView != null) {
            try {
                webView.evaluateJavascript(
                        "(function(){ return window.handleAndroidBack ? window.handleAndroidBack() : false; })()",
                        val -> {
                            if (!"true".equals(val) && !isFinishing() && !isDestroyed()) {
                                MainActivity.super.onBackPressed();
                            }
                        }
                );
            } catch (Throwable ignored) {
                super.onBackPressed();
            }
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        httpPool.shutdownNow();
        if (eduBrowserOverlay != null) { eduBrowserOverlay.close(); eduBrowserOverlay = null; }
        if (webView != null) {
            try {
                if (rootContainer != null) rootContainer.removeView(webView);
                webView.stopLoading();
                webView.removeJavascriptInterface("AndroidBridge");
                webView.destroy();
            } catch (Throwable ignored) {}
            webView = null;
        }
        super.onDestroy();
    }


    private void notifyWebHtmlCaptured(final String jsonPayload) {
        runOnUiThread(() -> {
            if (webView != null && !isFinishing() && !isDestroyed()) {
                try {
                    webView.evaluateJavascript(
                            "window.__onNativeWebHtmlCaptured && window.__onNativeWebHtmlCaptured("
                                    + JSONObject.quote(jsonPayload) + ");",
                            null
                    );
                } catch (Throwable ignored) {}
            }
        });
    }

    private void notifyPdfResult(final String jsonPayload) {
        runOnUiThread(() -> {
            if (webView != null && !isFinishing() && !isDestroyed()) {
                try {
                    webView.evaluateJavascript(
                            "window.__onNativePdfRendered && window.__onNativePdfRendered("
                                    + JSONObject.quote(jsonPayload) + ");",
                            null
                    );
                } catch (Throwable ignored) {}
            }
        });
    }

    private JSONObject renderPdfFromPfd(ParcelFileDescriptor pfd) throws Exception {
        JSONObject res = new JSONObject();
        JSONArray images = new JSONArray();
        try (PdfRenderer renderer = new PdfRenderer(pfd)) {
            int total = renderer.getPageCount();
            int limit = Math.min(total, 20);
            for (int i = 0; i < limit; i++) {
                try (PdfRenderer.Page page = renderer.openPage(i)) {
                    int pw = Math.max(1, page.getWidth());
                    int ph = Math.max(1, page.getHeight());
                    float scale = Math.min(2.2f, 1400f / Math.max(pw, ph));
                    if (scale < 1.0f) scale = 1.0f;
                    int bw = Math.max(1, Math.round(pw * scale));
                    int bh = Math.max(1, Math.round(ph * scale));
                    Bitmap bmp = Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888);
                    try {
                        Canvas canvas = new Canvas(bmp);
                        canvas.drawColor(Color.WHITE);
                        page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                        ByteArrayOutputStream baos = new ByteArrayOutputStream();
                        bmp.compress(Bitmap.CompressFormat.JPEG, 80, baos);
                        String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                        images.put("data:image/jpeg;base64," + b64);
                    } finally {
                        bmp.recycle();
                    }
                }
            }
            res.put("ok", images.length() > 0);
            res.put("pageCount", total);
            res.put("renderedCount", images.length());
            res.put("images", images);
        }
        return res;
    }

    private void renderPdfUriToJs(final Uri uri) {
        httpPool.execute(() -> {
            try (ParcelFileDescriptor pfd = getContentResolver().openFileDescriptor(uri, "r")) {
                if (pfd == null) {
                    notifyPdfResult("{\"ok\":false,\"error\":\"无法打开所选 PDF 文件\"}");
                    return;
                }
                JSONObject res = renderPdfFromPfd(pfd);
                notifyPdfResult(res.toString());
            } catch (Throwable t) {
                try {
                    JSONObject err = new JSONObject();
                    err.put("ok", false);
                    err.put("error", "PDF 解析失败：" + (t.getMessage() != null ? t.getMessage() : t.getClass().getSimpleName()));
                    notifyPdfResult(err.toString());
                } catch (Throwable ignored) {}
            }
        });
    }

    private void openAppSettingsFallback() {
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.parse("package:" + getPackageName()));
            startActivity(intent);
        } catch (Throwable ignored) {}
    }

    public static void scheduleAlarmInternal(
            Context ctx, int reqCode, long triggerAtMillis, String title, String body
    ) {
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent intent = new Intent(ctx, ReminderReceiver.class);
            intent.putExtra(ReminderReceiver.EXTRA_ID, reqCode);
            intent.putExtra(ReminderReceiver.EXTRA_TITLE, title);
            intent.putExtra(ReminderReceiver.EXTRA_BODY, body);
            PendingIntent pi = PendingIntent.getBroadcast(
                    ctx, reqCode, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
                } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
                } else {
                    am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
                }
            } catch (SecurityException se) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi);
            }
        } catch (Throwable ignored) {}
    }

    public static void cancelPreviousAlarms(Context ctx) {
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            String oldIds = ctx.getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                    .getString("last_alarm_ids_json", "[]");
            JSONArray arr = new JSONArray(oldIds);
            for (int i = 0; i < arr.length(); i++) {
                int reqCode = arr.optInt(i, -1);
                if (reqCode < 0) continue;
                Intent intent = new Intent(ctx, ReminderReceiver.class);
                PendingIntent pi = PendingIntent.getBroadcast(
                        ctx, reqCode, intent, PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
                );
                if (pi != null) {
                    am.cancel(pi);
                    pi.cancel();
                }
            }
        } catch (Throwable ignored) {}
    }

    public static void scheduleAlarmsFromJson(Context ctx, String alarmsJson) {
        try {
            cancelPreviousAlarms(ctx);
            JSONArray arr = new JSONArray(alarmsJson);
            JSONArray scheduledIds = new JSONArray();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject obj = arr.getJSONObject(i);
                int id = obj.optInt("id", 2000 + i);
                long triggerAt = obj.optLong("triggerAt", 0L);
                String title = obj.optString("title", "上课提醒");
                String body = obj.optString("body", "");
                if (triggerAt > System.currentTimeMillis() + 3000L) {
                    scheduleAlarmInternal(ctx, id, triggerAt, title, body);
                    scheduledIds.put(id);
                }
            }
            ctx.getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit()
                    .putString("last_alarm_ids_json", scheduledIds.toString())
                    .apply();
        } catch (Throwable ignored) {}
    }

    public class AndroidBridge {
        private final MainActivity activity;

        AndroidBridge(MainActivity activity) {
            this.activity = activity;
        }

        @JavascriptInterface
        public void httpPostJsonAsync(String reqId, String urlStr, String authBearer, String jsonBody) {
            httpPool.execute(() -> {
                JSONObject respObj = new JSONObject();
                HttpURLConnection conn = null;
                long startNs = System.nanoTime();
                try {
                    URL url = new URL(urlStr);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setRequestMethod("POST");
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(45000);
                    conn.setDoOutput(true);
                    conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                    conn.setRequestProperty("Accept", "application/json");
                    if (authBearer != null && !authBearer.isEmpty()) {
                        conn.setRequestProperty("Authorization", "Bearer " + authBearer);
                    }

                    byte[] payload = jsonBody.getBytes(StandardCharsets.UTF_8);
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(payload);
                    }

                    int code = conn.getResponseCode();
                    InputStream is = (code >= 200 && code < 300) ? conn.getInputStream() : conn.getErrorStream();
                    StringBuilder sb = new StringBuilder();
                    if (is != null) {
                        try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                            String line;
                            while ((line = br.readLine()) != null) sb.append(line).append('\n');
                        }
                    }
                    long ms = (System.nanoTime() - startNs) / 1_000_000L;
                    respObj.put("ok", code >= 200 && code < 300);
                    respObj.put("status", code);
                    respObj.put("ms", ms);
                    respObj.put("body", sb.toString().trim());
                } catch (Throwable t) {
                    try {
                        respObj.put("ok", false);
                        respObj.put("status", 0);
                        respObj.put("error", t.getMessage() != null ? t.getMessage() : t.getClass().getSimpleName());
                    } catch (Throwable ignored) {}
                } finally {
                    if (conn != null) conn.disconnect();
                }

                final String payloadStr = respObj.toString();
                activity.runOnUiThread(() -> {
                    if (webView != null && !activity.isFinishing() && !activity.isDestroyed()) {
                        try {
                            webView.evaluateJavascript(
                                    "window.__onNativeHttpResult && window.__onNativeHttpResult("
                                            + JSONObject.quote(reqId) + "," + JSONObject.quote(payloadStr) + ");",
                                    null
                            );
                        } catch (Throwable ignored) {}
                    }
                });
            });
        }


        @JavascriptInterface
        public void httpGetUrlAsync(String reqId, String urlStr) {
            httpPool.execute(() -> {
                JSONObject respObj = new JSONObject();
                HttpURLConnection conn = null;
                long startNs = System.nanoTime();
                try {
                    String currentUrl = urlStr != null ? urlStr.trim() : "";
                    if (!currentUrl.startsWith("http://") && !currentUrl.startsWith("https://")) {
                        currentUrl = "https://" + currentUrl;
                    }
                    int code = 0;
                    for (int redirects = 0; redirects < 6; redirects++) {
                        URL url = new URL(currentUrl);
                        conn = (HttpURLConnection) url.openConnection();
                        conn.setRequestMethod("GET");
                        conn.setInstanceFollowRedirects(false);
                        conn.setConnectTimeout(15000);
                        conn.setReadTimeout(25000);
                        conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36");
                        conn.setRequestProperty("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8");
                        conn.setRequestProperty("Accept-Language", "zh-CN,zh;q=0.9,en;q=0.8");
                        conn.setRequestProperty("Accept-Encoding", "gzip");
                        code = conn.getResponseCode();
                        if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                            String loc = conn.getHeaderField("Location");
                            conn.disconnect();
                            conn = null;
                            if (loc == null || loc.isEmpty()) break;
                            currentUrl = new URL(url, loc).toString();
                            continue;
                        }
                        break;
                    }
                    if (conn == null) {
                        throw new Exception("重定向次数过多或目标地址无效");
                    }
                    InputStream rawIs = (code >= 200 && code < 300) ? conn.getInputStream() : conn.getErrorStream();
                    String encoding = conn.getContentEncoding();
                    if (rawIs != null && encoding != null && encoding.toLowerCase(Locale.US).contains("gzip")) {
                        rawIs = new GZIPInputStream(rawIs);
                    }
                    ByteArrayOutputStream baos = new ByteArrayOutputStream();
                    if (rawIs != null) {
                        try (InputStream is = rawIs) {
                            byte[] buf = new byte[8192];
                            int n;
                            int total = 0;
                            final int maxBytes = 4 * 1024 * 1024;
                            while ((n = is.read(buf)) != -1) {
                                if (total + n > maxBytes) {
                                    baos.write(buf, 0, maxBytes - total);
                                    break;
                                }
                                baos.write(buf, 0, n);
                                total += n;
                            }
                        }
                    }
                    byte[] bytes = baos.toByteArray();
                    String contentType = conn.getContentType() != null ? conn.getContentType() : "";
                    String charsetName = null;
                    Matcher mCt = Pattern.compile("charset=([A-Za-z0-9_-]+)", Pattern.CASE_INSENSITIVE).matcher(contentType);
                    if (mCt.find()) {
                        charsetName = mCt.group(1);
                    }
                    if (charsetName == null && bytes.length > 0) {
                        int headLen = Math.min(bytes.length, 4096);
                        String head = new String(bytes, 0, headLen, StandardCharsets.ISO_8859_1);
                        Matcher mMeta = Pattern.compile("charset=[\"']?([A-Za-z0-9_-]+)", Pattern.CASE_INSENSITIVE).matcher(head);
                        if (mMeta.find()) {
                            charsetName = mMeta.group(1);
                        }
                    }
                    Charset cs = StandardCharsets.UTF_8;
                    if (charsetName != null && !charsetName.isEmpty()) {
                        String norm = charsetName.trim().toLowerCase(Locale.US);
                        if (norm.equals("gb2312") || norm.equals("gbk") || norm.equals("gb18030")) {
                            try { cs = Charset.forName("GB18030"); } catch (Throwable ignored) {}
                        } else {
                            try { cs = Charset.forName(charsetName.trim()); } catch (Throwable ignored) {}
                        }
                    }
                    String bodyStr = new String(bytes, cs);
                    long ms = (System.nanoTime() - startNs) / 1_000_000L;
                    respObj.put("ok", code >= 200 && code < 300);
                    respObj.put("status", code);
                    respObj.put("ms", ms);
                    respObj.put("finalUrl", currentUrl);
                    respObj.put("contentType", contentType);
                    respObj.put("body", bodyStr);
                } catch (Throwable t) {
                    try {
                        respObj.put("ok", false);
                        respObj.put("status", 0);
                        respObj.put("error", t.getMessage() != null ? t.getMessage() : t.getClass().getSimpleName());
                    } catch (Throwable ignored) {}
                } finally {
                    if (conn != null) conn.disconnect();
                }

                final String payloadStr = respObj.toString();
                activity.runOnUiThread(() -> {
                    if (webView != null && !activity.isFinishing() && !activity.isDestroyed()) {
                        try {
                            webView.evaluateJavascript(
                                    "window.__onNativeHttpResult && window.__onNativeHttpResult("
                                            + JSONObject.quote(reqId) + "," + JSONObject.quote(payloadStr) + ");",
                                    null
                            );
                        } catch (Throwable ignored) {}
                    }
                });
            });
        }

        @JavascriptInterface
        public String getSystemStatus() {
            JSONObject obj = new JSONObject();
            try {
                boolean notifOk = true;
                if (Build.VERSION.SDK_INT >= 33) {
                    notifOk = activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
                }
                boolean calOk = activity.checkSelfPermission(Manifest.permission.WRITE_CALENDAR) == PackageManager.PERMISSION_GRANTED
                        && activity.checkSelfPermission(Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED;
                boolean exactAlarmOk = true;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    AlarmManager am = (AlarmManager) activity.getSystemService(Context.ALARM_SERVICE);
                    exactAlarmOk = am != null && am.canScheduleExactAlarms();
                }
                boolean supportsPromoted = Build.VERSION.SDK_INT >= 36;
                boolean promotedOk = supportsPromoted && Api36LiveUpdateHelper.canPostPromotedNotifications(activity);
                boolean isVivo = VivoIslandHelper.isVivoDevice();
                boolean vivoIslandSupported = VivoIslandHelper.isSupportCustomFun(activity);
                boolean vivoSceneEnabled = VivoIslandHelper.getSceneStatus(activity);

                obj.put("sdkInt", Build.VERSION.SDK_INT);
                obj.put("notifOk", notifOk);
                obj.put("calOk", calOk);
                obj.put("exactAlarmOk", exactAlarmOk);
                obj.put("supportsPromoted", supportsPromoted);
                obj.put("promotedOk", promotedOk);
                obj.put("isVivo", isVivo);
                obj.put("vivoIslandSupported", vivoIslandSupported);
                obj.put("vivoSceneEnabled", vivoSceneEnabled);
            } catch (Throwable ignored) {}
            return obj.toString();
        }

        @JavascriptInterface
        public void requestNotificationPermission() {
            activity.runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= 33 &&
                            activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                        activity.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF_PERM);
                    } else {
                        Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                        intent.putExtra(Settings.EXTRA_APP_PACKAGE, activity.getPackageName());
                        activity.startActivity(intent);
                    }
                } catch (Throwable ignored) {
                    activity.openAppSettingsFallback();
                }
            });
        }

        @JavascriptInterface
        public void requestPromotedNotificationPermission() {
            activity.runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 36 && Api36LiveUpdateHelper.openPromotionSettings(activity)) {
                    return;
                }
                try {
                    Intent fallback = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                    fallback.putExtra(Settings.EXTRA_APP_PACKAGE, activity.getPackageName());
                    activity.startActivity(fallback);
                } catch (Throwable ignored) {
                    activity.openAppSettingsFallback();
                }
            });
        }

        @JavascriptInterface
        public void requestCalendarPermission() {
            activity.runOnUiThread(() -> {
                try {
                    activity.requestPermissions(
                            new String[]{Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR},
                            REQ_CALENDAR_PERM
                    );
                } catch (Throwable ignored) {}
            });
        }

        @JavascriptInterface
        public void requestExactAlarmPermission() {
            activity.runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        Intent intent = new Intent(
                                Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                                Uri.parse("package:" + activity.getPackageName())
                        );
                        activity.startActivity(intent);
                    }
                } catch (Throwable ignored) {
                    activity.openAppSettingsFallback();
                }
            });
        }

        @JavascriptInterface
        public void updateLiveNotification(
                String courseName,
                String subtitle,
                String shortChip,
                long targetEpochMs,
                int progressPct,
                boolean isOngoing
        ) {
            try {
                LiveNotificationHelper.postLiveNotification(
                        activity, courseName, subtitle, shortChip, targetEpochMs, progressPct, isOngoing
                );
            } catch (Throwable ignored) {}
        }

        @JavascriptInterface
        public void cancelLiveNotification() {
            try {
                LiveNotificationHelper.cancelLiveNotification(activity);
            } catch (Throwable ignored) {}
        }

        @JavascriptInterface
        public String previewLiveIsland(String courseName, String subtitle, String shortChip) {
            JSONObject res = new JSONObject();
            try {
                long target = System.currentTimeMillis() + 15 * 60 * 1000L;
                boolean promotable = LiveNotificationHelper.postLiveNotification(
                        activity,
                        (courseName != null && !courseName.isEmpty()) ? courseName : "课小助实况测试",
                        (subtitle != null && !subtitle.isEmpty()) ? subtitle : "N2304 · 15分钟后开课",
                        (shortChip != null && !shortChip.isEmpty()) ? shortChip : "15分",
                        target,
                        75,
                        false
                );
                res.put("ok", true);
                res.put("promotable", promotable);
                res.put("isVivo", VivoIslandHelper.isVivoDevice());
                res.put("vivoIslandSupported", VivoIslandHelper.isSupportCustomFun(activity));
            } catch (Throwable e) {
                try {
                    res.put("ok", false);
                    res.put("error", e.getMessage());
                } catch (Throwable ignored) {}
            }
            return res.toString();
        }

        @JavascriptInterface
        public void syncWeeklyAlarms(String alarmsJson) {
            try {
                activity.getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit()
                        .putString("saved_alarms_json", alarmsJson)
                        .apply();
                scheduleAlarmsFromJson(activity, alarmsJson);
            } catch (Throwable ignored) {}
        }

        @JavascriptInterface
        public String syncToSystemCalendar(String eventsJson) {
            try {
                if (activity.checkSelfPermission(Manifest.permission.WRITE_CALENDAR) != PackageManager.PERMISSION_GRANTED) {
                    activity.runOnUiThread(() -> {
                        try {
                            activity.requestPermissions(
                                    new String[]{Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR},
                                    REQ_CALENDAR_PERM
                            );
                        } catch (Throwable ignored) {}
                    });
                    return "{\"ok\":false,\"needPermission\":true,\"error\":\"请先允许日历权限，授权后再次点击即可同步\"}";
                }
                return CalendarSyncHelper.syncEventsToSystemCalendar(activity, eventsJson).toString();
            } catch (Throwable t) {
                return "{\"ok\":false,\"error\":" + JSONObject.quote(t.getMessage() != null ? t.getMessage() : "同步失败") + "}";
            }
        }


        @JavascriptInterface
        public void openEduBrowser(String initialUrl) {
            activity.runOnUiThread(() -> {
                try {
                    if (activity.eduBrowserOverlay != null) {
                        activity.eduBrowserOverlay.close();
                    }
                    activity.eduBrowserOverlay = new EduBrowserOverlay(
                            activity,
                            activity.rootContainer,
                            payload -> activity.notifyWebHtmlCaptured(payload)
                    );
                    activity.eduBrowserOverlay.show(initialUrl);
                } catch (Throwable t) {
                    activity.notifyWebHtmlCaptured("{\"ok\":false,\"error\":\"无法打开内置教务浏览器\"}");
                }
            });
        }

        @JavascriptInterface
        public void pickPdfForImport() {
            activity.runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("application/pdf");
                    activity.startActivityForResult(intent, REQ_PDF_PICKER);
                } catch (Throwable t) {
                    try {
                        Intent fallback = new Intent(Intent.ACTION_GET_CONTENT);
                        fallback.setType("application/pdf");
                        fallback.addCategory(Intent.CATEGORY_OPENABLE);
                        activity.startActivityForResult(Intent.createChooser(fallback, "选择 PDF 课表"), REQ_PDF_PICKER);
                    } catch (Throwable e) {
                        activity.notifyPdfResult("{\"ok\":false,\"error\":\"无法打开系统文件选择器\"}");
                    }
                }
            });
        }

        @JavascriptInterface
        public void renderPdfBase64Async(String base64DataUrl) {
            httpPool.execute(() -> {
                File tmp = null;
                try {
                    String pure = base64DataUrl != null && base64DataUrl.contains(",")
                            ? base64DataUrl.substring(base64DataUrl.indexOf(',') + 1)
                            : (base64DataUrl != null ? base64DataUrl : "");
                    byte[] pdfBytes = Base64.decode(pure, Base64.DEFAULT);
                    tmp = File.createTempFile("classnote_import_", ".pdf", activity.getCacheDir());
                    try (FileOutputStream fos = new FileOutputStream(tmp)) {
                        fos.write(pdfBytes);
                    }
                    try (ParcelFileDescriptor pfd = ParcelFileDescriptor.open(tmp, ParcelFileDescriptor.MODE_READ_ONLY)) {
                        JSONObject res = activity.renderPdfFromPfd(pfd);
                        activity.notifyPdfResult(res.toString());
                    }
                } catch (Throwable t) {
                    try {
                        JSONObject err = new JSONObject();
                        err.put("ok", false);
                        err.put("error", "PDF 渲染失败：" + (t.getMessage() != null ? t.getMessage() : t.getClass().getSimpleName()));
                        activity.notifyPdfResult(err.toString());
                    } catch (Throwable ignored) {}
                } finally {
                    if (tmp != null) {
                        try { tmp.delete(); } catch (Throwable ignored) {}
                    }
                }
            });
        }

        @JavascriptInterface
        public void syncWidgetData(String widgetJson) {
            try {
                activity.getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit()
                        .putString(TodayWidgetProvider.KEY_WIDGET_JSON, widgetJson)
                        .apply();
                TodayWidgetProvider.refreshAllWidgets(activity);
            } catch (Throwable ignored) {}
        }

        @JavascriptInterface
        public void exportJsonBackup(String filename, String content) {
            try {
                byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
                    values.put(MediaStore.Downloads.MIME_TYPE, "application/json");
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = activity.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri != null) {
                        try (OutputStream out = activity.getContentResolver().openOutputStream(uri)) {
                            if (out != null) out.write(bytes);
                        }
                        activity.runOnUiThread(() -> Toast.makeText(activity, "备份已保存到「下载」目录：" + filename, Toast.LENGTH_LONG).show());
                    }
                } else {
                    File dir = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (dir != null) {
                        File outFile = new File(dir, filename);
                        try (FileOutputStream fos = new FileOutputStream(outFile)) {
                            fos.write(bytes);
                        }
                        activity.runOnUiThread(() -> Toast.makeText(activity, "备份已导出：" + outFile.getAbsolutePath(), Toast.LENGTH_LONG).show());
                    }
                }
            } catch (Throwable e) {
                activity.runOnUiThread(() -> Toast.makeText(activity, "备份失败：" + e.getMessage(), Toast.LENGTH_SHORT).show());
            }
        }

        @JavascriptInterface
        public void exportIcs(String filename, String content) {
            try {
                byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
                    values.put(MediaStore.Downloads.MIME_TYPE, "text/calendar");
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = activity.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri != null) {
                        try (OutputStream out = activity.getContentResolver().openOutputStream(uri)) {
                            if (out != null) out.write(bytes);
                        }
                        Intent viewIntent = new Intent(Intent.ACTION_VIEW);
                        viewIntent.setDataAndType(uri, "text/calendar");
                        viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        activity.runOnUiThread(() -> {
                            try {
                                activity.startActivity(Intent.createChooser(viewIntent, "选择日历导入课表"));
                            } catch (Throwable e) {
                                Toast.makeText(activity, "已保存到「下载」目录：" + filename, Toast.LENGTH_LONG).show();
                            }
                        });
                    }
                } else {
                    File dir = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (dir != null) {
                        File outFile = new File(dir, filename);
                        try (FileOutputStream fos = new FileOutputStream(outFile)) {
                            fos.write(bytes);
                        }
                        activity.runOnUiThread(() -> Toast.makeText(activity, "已导出：" + outFile.getAbsolutePath(), Toast.LENGTH_LONG).show());
                    }
                }
            } catch (Throwable e) {
                activity.runOnUiThread(() -> Toast.makeText(activity, "导出失败：" + e.getMessage(), Toast.LENGTH_SHORT).show());
            }
        }
    }
}
