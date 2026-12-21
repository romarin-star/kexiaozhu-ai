package com.classnote.ai;

import android.annotation.SuppressLint;
import android.app.AlertDialog;
import android.content.Context;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.CookieManager;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;
import org.json.JSONTokener;

public class EduBrowserOverlay {

    public interface CaptureCallback {
        void onHtmlCaptured(String jsonPayload);
    }

    private static final String MOBILE_UA =
            "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
    private static final String DESKTOP_UA =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

    private static final String EXTRACT_DOM_JS =
            "(function(){"
            + "function collectDoc(doc, depth){"
            + "  if(!doc || depth > 4) return '';"
            + "  var parts = [];"
            + "  try{"
            + "    var tables = doc.querySelectorAll('table');"
            + "    if(tables && tables.length){"
            + "      for(var i=0;i<tables.length;i++){ if(!tables[i].parentElement || !tables[i].parentElement.closest('table')) parts.push(tables[i].outerHTML); }"
            + "    } else if(doc.body){"
            + "      parts.push(doc.body.innerHTML);"
            + "    }"
            + "  }catch(e){}"
            + "  try{"
            + "    var frames = doc.querySelectorAll('iframe, frame');"
            + "    for(var j=0;j<frames.length;j++){"
            + "      try{"
            + "        var fdoc = frames[j].contentDocument || (frames[j].contentWindow && frames[j].contentWindow.document);"
            + "        if(fdoc){"
            + "          var sub = collectDoc(fdoc, depth + 1);"
            + "          if(sub) parts.push('<!-- iframe:' + (frames[j].id || frames[j].name || j) + ' -->\\n' + sub);"
            + "        }"
            + "      }catch(fe){}"
            + "    }"
            + "  }catch(e){}"
            + "  return parts.join('\\n');"
            + "}"
            + "var html = collectDoc(document, 0);"
            + "if(!html || html.length < 40){"
            + "  html = document.documentElement ? document.documentElement.outerHTML : '';"
            + "}"
            + "if(html.length > 400000) html = html.slice(0, 400000);"
            + "return JSON.stringify({ok:true, url:location.href || '', title:document.title || '', html:html});"
            + "})()";

    private final MainActivity activity;
    private final FrameLayout rootContainer;
    private final CaptureCallback callback;

    private LinearLayout overlayRoot;
    private WebView eduWebView;
    private EditText urlInput;
    private ProgressBar progressBar;
    private TextView uaToggleBtn;
    private TextView captureBtn;
    private boolean desktopMode = false;

    public EduBrowserOverlay(MainActivity activity, FrameLayout rootContainer, CaptureCallback callback) {
        this.activity = activity;
        this.rootContainer = rootContainer;
        this.callback = callback;
    }

    public boolean isShowing() {
        return overlayRoot != null;
    }

    public boolean handleBackPressed() {
        if (overlayRoot == null) return false;
        if (eduWebView != null && eduWebView.canGoBack()) {
            eduWebView.goBack();
            return true;
        }
        close();
        return true;
    }

    private int dp(int v) {
        return Math.round(v * activity.getResources().getDisplayMetrics().density);
    }

    private GradientDrawable pillBg(int fillColor, int strokeColor, int radiusDp) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fillColor);
        d.setCornerRadius(dp(radiusDp));
        if (strokeColor != 0) {
            d.setStroke(dp(1), strokeColor);
        }
        return d;
    }

    @SuppressLint("SetJavaScriptEnabled")
    public void show(String initialUrl) {
        if (overlayRoot != null) {
            close();
        }

        final int bgPaper = Color.parseColor("#FAF9F5");
        final int bgSurface = Color.parseColor("#F1EFE8");
        final int borderCol = Color.parseColor("#E5E1D8");
        final int inkPrimary = Color.parseColor("#2A2723");
        final int inkMuted = Color.parseColor("#6E695F");
        final int clay = Color.parseColor("#D97757");

        overlayRoot = new LinearLayout(activity);
        overlayRoot.setOrientation(LinearLayout.VERTICAL);
        overlayRoot.setBackgroundColor(bgPaper);
        overlayRoot.setClickable(true);
        overlayRoot.setFocusable(true);

        // 1. 顶部地址栏
        LinearLayout topBar = new LinearLayout(activity);
        topBar.setOrientation(LinearLayout.HORIZONTAL);
        topBar.setGravity(Gravity.CENTER_VERTICAL);
        topBar.setBackgroundColor(bgPaper);
        topBar.setPadding(dp(8), dp(8), dp(8), dp(8));

        TextView closeBtn = new TextView(activity);
        closeBtn.setText("✕");
        closeBtn.setTextColor(inkPrimary);
        closeBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        closeBtn.setGravity(Gravity.CENTER);
        closeBtn.setPadding(dp(10), dp(6), dp(10), dp(6));
        closeBtn.setOnClickListener(v -> close());

        TextView backBtn = new TextView(activity);
        backBtn.setText("←");
        backBtn.setTextColor(inkPrimary);
        backBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        backBtn.setGravity(Gravity.CENTER);
        backBtn.setPadding(dp(8), dp(6), dp(10), dp(6));
        backBtn.setOnClickListener(v -> {
            if (eduWebView != null && eduWebView.canGoBack()) {
                eduWebView.goBack();
            }
        });

        urlInput = new EditText(activity);
        urlInput.setSingleLine(true);
        urlInput.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        urlInput.setImeOptions(EditorInfo.IME_ACTION_GO);
        urlInput.setHint("输入学校教务系统网址…");
        urlInput.setHintTextColor(inkMuted);
        urlInput.setTextColor(inkPrimary);
        urlInput.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        urlInput.setBackground(pillBg(bgSurface, borderCol, 10));
        urlInput.setPadding(dp(12), dp(8), dp(12), dp(8));
        LinearLayout.LayoutParams urlLp = new LinearLayout.LayoutParams(0, dp(38), 1f);
        urlLp.setMargins(dp(4), 0, dp(6), 0);
        urlInput.setLayoutParams(urlLp);

        TextView goBtn = new TextView(activity);
        goBtn.setText("前往");
        goBtn.setTextColor(inkPrimary);
        goBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        goBtn.setGravity(Gravity.CENTER);
        goBtn.setBackground(pillBg(bgSurface, borderCol, 10));
        goBtn.setPadding(dp(12), dp(8), dp(12), dp(8));

        Runnable navigateAction = () -> {
            String raw = urlInput.getText().toString().trim();
            if (raw.isEmpty()) {
                Toast.makeText(activity, "请输入教务系统网址", Toast.LENGTH_SHORT).show();
                return;
            }
            if (!raw.startsWith("http://") && !raw.startsWith("https://")) {
                raw = "https://" + raw;
            }
            hideKeyboard(urlInput);
            if (eduWebView != null) {
                eduWebView.loadUrl(raw);
            }
        };

        goBtn.setOnClickListener(v -> navigateAction.run());
        urlInput.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_GO || actionId == EditorInfo.IME_ACTION_DONE) {
                navigateAction.run();
                return true;
            }
            return false;
        });

        topBar.addView(closeBtn);
        topBar.addView(backBtn);
        topBar.addView(urlInput);
        topBar.addView(goBtn);
        overlayRoot.addView(topBar, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        // 2. 进度条 + 分割线
        progressBar = new ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        progressBar.setProgress(0);
        progressBar.setVisibility(View.GONE);
        overlayRoot.addView(progressBar, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(3)));

        View topDivider = new View(activity);
        topDivider.setBackgroundColor(borderCol);
        overlayRoot.addView(topDivider, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(1)));

        // 3. 中间真实 WebView
        eduWebView = new WebView(activity);
        eduWebView.setBackgroundColor(Color.WHITE);
        WebSettings ws = eduWebView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setUseWideViewPort(true);
        ws.setLoadWithOverviewMode(true);
        ws.setSupportZoom(true);
        ws.setBuiltInZoomControls(true);
        ws.setDisplayZoomControls(false);
        ws.setJavaScriptCanOpenWindowsAutomatically(true);
        ws.setUserAgentString(MOBILE_UA);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        }
        try {
            CookieManager cm = CookieManager.getInstance();
            cm.setAcceptCookie(true);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                cm.setAcceptThirdPartyCookies(eduWebView, true);
            }
        } catch (Throwable ignored) {}

        eduWebView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request != null ? request.getUrl() : null;
                String scheme = uri != null ? uri.getScheme() : null;
                if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
                    return false;
                }
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                if (urlInput != null && url != null && !url.startsWith("about:")) {
                    urlInput.setText(url);
                }
                if (progressBar != null) {
                    progressBar.setVisibility(View.VISIBLE);
                    progressBar.setProgress(15);
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (urlInput != null && url != null && !url.startsWith("about:")) {
                    urlInput.setText(url);
                }
                if (progressBar != null) {
                    progressBar.setVisibility(View.GONE);
                }
            }
        });

        eduWebView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (progressBar != null) {
                    if (newProgress >= 100) {
                        progressBar.setVisibility(View.GONE);
                    } else {
                        progressBar.setVisibility(View.VISIBLE);
                        progressBar.setProgress(newProgress);
                    }
                }
            }

            @Override
            public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(activity)
                        .setMessage(message)
                        .setPositiveButton("确定", (d, w) -> result.confirm())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(activity)
                        .setMessage(message)
                        .setPositiveButton("确定", (d, w) -> result.confirm())
                        .setNegativeButton("取消", (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel())
                        .show();
                return true;
            }
        });

        overlayRoot.addView(eduWebView, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        // 4. 底部操作栏（提示 + 桌面版切换 + 一键抓取按钮）
        View botDivider = new View(activity);
        botDivider.setBackgroundColor(borderCol);
        overlayRoot.addView(botDivider, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(1)));

        LinearLayout bottomDock = new LinearLayout(activity);
        bottomDock.setOrientation(LinearLayout.VERTICAL);
        bottomDock.setBackgroundColor(bgPaper);
        bottomDock.setPadding(dp(12), dp(8), dp(12), dp(12));

        TextView tipTv = new TextView(activity);
        tipTv.setText("请在上方登录教务系统并打开「个人课表」页面，再点击下方按钮抓取");
        tipTv.setTextColor(inkMuted);
        tipTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        tipTv.setPadding(dp(2), 0, dp(2), dp(8));
        bottomDock.addView(tipTv);

        LinearLayout btnRow = new LinearLayout(activity);
        btnRow.setOrientation(LinearLayout.HORIZONTAL);
        btnRow.setGravity(Gravity.CENTER_VERTICAL);

        uaToggleBtn = new TextView(activity);
        uaToggleBtn.setText("切电脑版");
        uaToggleBtn.setTextColor(inkPrimary);
        uaToggleBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        uaToggleBtn.setGravity(Gravity.CENTER);
        uaToggleBtn.setBackground(pillBg(bgSurface, borderCol, 12));
        uaToggleBtn.setPadding(dp(14), dp(11), dp(14), dp(11));
        uaToggleBtn.setOnClickListener(v -> {
            desktopMode = !desktopMode;
            uaToggleBtn.setText(desktopMode ? "切手机版" : "切电脑版");
            if (eduWebView != null) {
                eduWebView.getSettings().setUserAgentString(desktopMode ? DESKTOP_UA : MOBILE_UA);
                eduWebView.reload();
                Toast.makeText(activity, desktopMode ? "已切换为电脑版标识并刷新" : "已切换为手机版标识并刷新", Toast.LENGTH_SHORT).show();
            }
        });

        captureBtn = new TextView(activity);
        captureBtn.setText("抓取当前页课表");
        captureBtn.setTextColor(Color.WHITE);
        captureBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14.5f);
        captureBtn.setGravity(Gravity.CENTER);
        captureBtn.setBackground(pillBg(clay, 0, 12));
        captureBtn.setPadding(dp(16), dp(11), dp(16), dp(11));
        LinearLayout.LayoutParams capLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        capLp.setMargins(dp(10), 0, 0, 0);
        captureBtn.setLayoutParams(capLp);
        captureBtn.setOnClickListener(v -> captureCurrentPage());

        btnRow.addView(uaToggleBtn);
        btnRow.addView(captureBtn);
        bottomDock.addView(btnRow);

        overlayRoot.addView(bottomDock, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        rootContainer.addView(overlayRoot, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        String startUrl = initialUrl != null ? initialUrl.trim() : "";
        if (!startUrl.isEmpty()) {
            if (!startUrl.startsWith("http://") && !startUrl.startsWith("https://")) {
                startUrl = "https://" + startUrl;
            }
            urlInput.setText(startUrl);
            eduWebView.loadUrl(startUrl);
        } else {
            urlInput.requestFocus();
        }
    }

    private void captureCurrentPage() {
        if (eduWebView == null) return;
        if (captureBtn != null) {
            captureBtn.setEnabled(false);
            captureBtn.setText("正在提取页面课表…");
        }
        eduWebView.evaluateJavascript(EXTRACT_DOM_JS, rawVal -> {
            String payloadJson;
            try {
                Object parsed = new JSONTokener(rawVal != null ? rawVal : "null").nextValue();
                if (parsed instanceof String && !((String) parsed).isEmpty()) {
                    payloadJson = (String) parsed;
                } else {
                    JSONObject err = new JSONObject();
                    err.put("ok", false);
                    err.put("error", "未能提取到网页 HTML，请确认课表页面已完全加载");
                    payloadJson = err.toString();
                }
            } catch (Throwable t) {
                payloadJson = "{\"ok\":false,\"error\":\"页面内容提取异常，请重试\"}";
            }
            close();
            if (callback != null) {
                callback.onHtmlCaptured(payloadJson);
            }
        });
    }

    private void hideKeyboard(View v) {
        try {
            InputMethodManager imm = (InputMethodManager) activity.getSystemService(Context.INPUT_METHOD_SERVICE);
            if (imm != null) imm.hideSoftInputFromWindow(v.getWindowToken(), 0);
        } catch (Throwable ignored) {}
    }

    public void close() {
        if (eduWebView != null) {
            try {
                eduWebView.stopLoading();
                eduWebView.loadUrl("about:blank");
                eduWebView.destroy();
            } catch (Throwable ignored) {}
            eduWebView = null;
        }
        if (overlayRoot != null && rootContainer != null) {
            try {
                rootContainer.removeView(overlayRoot);
            } catch (Throwable ignored) {}
            overlayRoot = null;
        }
    }
}
