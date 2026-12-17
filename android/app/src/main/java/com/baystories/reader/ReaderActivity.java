package com.baystories.reader;

import android.content.pm.ApplicationInfo;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.webkit.WebViewAssetLoader;

import java.util.Collections;

public final class ReaderActivity extends ComponentActivity {
    private static final String HOST = WebViewAssetLoader.DEFAULT_DOMAIN;
    private static final String ASSETS_PATH = "/assets/";
    private static final String START_URL = "https://" + HOST + ASSETS_PATH + "index.html";

    private WebView reader;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        WebViewAssetLoader.AssetsPathHandler assets = new WebViewAssetLoader.AssetsPathHandler(this);
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler(ASSETS_PATH, path -> {
                    WebResourceResponse response = assets.handle(path);
                    // Older WebViews do not assign a JavaScript MIME type to modules.
                    if (path.endsWith(".mjs")) response.setMimeType("text/javascript");
                    return response;
                })
                .build();

        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
        reader = new WebView(this);
        WebSettings settings = reader.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        reader.addJavascriptInterface(new StorybookHost(), "StorybookAndroid");

        reader.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse response = loader.shouldInterceptRequest(request.getUrl());
                return response != null ? response
                        : new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", Collections.emptyMap(), null);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String path = uri.getPath();
                return !"https".equals(uri.getScheme()) || !HOST.equals(uri.getAuthority())
                        || path == null || !path.startsWith(ASSETS_PATH);
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                releaseReader();
                recreate();
                return true;
            }
        });

        FrameLayout root = new FrameLayout(this);
        root.addView(reader, new FrameLayout.LayoutParams(-1, -1));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view, windowInsets) -> {
                Insets bars = windowInsets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return windowInsets;
            });
        }
        setContentView(root);
        if (savedInstanceState == null || reader.restoreState(savedInstanceState) == null) {
            reader.loadUrl(START_URL);
        }
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (reader == null) {
                    finish();
                    return;
                }
                reader.evaluateJavascript("Boolean(window.__storybookHandleBack?.())", result -> {
                    if ("true".equals(result)) return;
                    if (reader != null && reader.canGoBack()) reader.goBack();
                    else finish();
                });
            }
        });
    }

    @Override
    protected void onPause() {
        if (reader != null) {
            reader.setKeepScreenOn(false);
            reader.evaluateJavascript("window.__storybookPauseAudio?.()", null);
            reader.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (reader != null) reader.onResume();
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        if (reader != null) reader.saveState(state);
        super.onSaveInstanceState(state);
    }

    @Override
    protected void onDestroy() {
        releaseReader();
        super.onDestroy();
    }

    private void releaseReader() {
        if (reader == null) return;
        ((FrameLayout) reader.getParent()).removeView(reader);
        reader.destroy();
        reader = null;
    }

    private final class StorybookHost {
        @JavascriptInterface
        public void setKeepScreenOn(boolean keepOn) {
            runOnUiThread(() -> {
                if (reader != null) reader.setKeepScreenOn(keepOn);
            });
        }
    }
}
