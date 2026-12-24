package com.flame1down.android;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

public final class GameActivity extends Activity {
    private static final int PAPER = Color.rgb(238, 234, 224);

    private Uri server;
    private FrameLayout stage;
    private LinearLayout overlay;
    private ProgressBar progress;
    private TextView message;
    private Button retry;
    private WebView game;
    private boolean failed;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        server = Uri.parse(getString(R.string.game_server));
        stage = new FrameLayout(this);
        stage.setBackgroundColor(PAPER);
        setContentView(stage);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            stage.setOnApplyWindowInsetsListener((view, insets) -> {
                int types = WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                        | WindowInsets.Type.ime();
                android.graphics.Insets edges = insets.getInsets(types);
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                return insets;
            });
            stage.requestApplyInsets();
        }

        overlay = new LinearLayout(this);
        overlay.setOrientation(LinearLayout.VERTICAL);
        overlay.setGravity(Gravity.CENTER);
        overlay.setPadding(dp(24), dp(24), dp(24), dp(24));
        overlay.setBackgroundColor(PAPER);
        overlay.setClickable(true);

        TextView title = new TextView(this);
        title.setText(R.string.game_name);
        title.setTextSize(25);
        title.setGravity(Gravity.CENTER);
        overlay.addView(title);

        progress = new ProgressBar(this);
        LinearLayout.LayoutParams progressSize = new LinearLayout.LayoutParams(dp(36), dp(36));
        progressSize.topMargin = dp(20);
        overlay.addView(progress, progressSize);

        message = new TextView(this);
        message.setGravity(Gravity.CENTER);
        message.setPadding(0, dp(16), 0, dp(12));
        overlay.addView(message);
        retry = new Button(this);
        retry.setText(R.string.retry);
        retry.setOnClickListener(v -> connect());
        overlay.addView(retry);
        stage.addView(overlay, new FrameLayout.LayoutParams(-1, -1));

        connect();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void connect() {
        failed = false;
        progress.setVisibility(View.VISIBLE);
        message.setText(R.string.connecting);
        retry.setVisibility(View.GONE);
        overlay.setVisibility(View.VISIBLE);
        if (game == null) createGame();
        game.loadUrl(server.toString());
    }

    private void createGame() {
        game = new WebView(this);
        game.setBackgroundColor(PAPER);
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        game.setWebChromeClient(new WebChromeClient());
        game.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri destination = request.getUrl();
                if (sameServer(destination)) return false;
                if (request.isForMainFrame() && request.hasGesture()
                        && ("http".equals(destination.getScheme())
                        || "https".equals(destination.getScheme()))) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, destination));
                    } catch (ActivityNotFoundException e) {
                        new AlertDialog.Builder(GameActivity.this)
                                .setMessage(R.string.no_browser)
                                .setPositiveButton(android.R.string.ok, null).show();
                    }
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (!failed && sameServer(Uri.parse(url))) overlay.setVisibility(View.GONE);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showConnectionError();
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse error) {
                if (request.isForMainFrame()) showConnectionError();
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                stage.removeView(view);
                view.destroy();
                game = null;
                showConnectionError();
                return true;
            }
        });
        stage.addView(game, 0, new FrameLayout.LayoutParams(-1, -1));
    }

    private boolean sameServer(Uri uri) {
        return server.getScheme().equalsIgnoreCase(uri.getScheme())
                && server.getHost().equalsIgnoreCase(uri.getHost())
                && port(server) == port(uri);
    }

    private static int port(Uri url) {
        if (url.getPort() != -1) return url.getPort();
        return "https".equalsIgnoreCase(url.getScheme()) ? 443 : 80;
    }

    private void showConnectionError() {
        failed = true;
        progress.setVisibility(View.GONE);
        message.setText(R.string.connection_failed);
        retry.setVisibility(View.VISIBLE);
        overlay.setVisibility(View.VISIBLE);
    }

    @Override
    public void onBackPressed() {
        if (game != null && !failed && game.canGoBack()) {
            game.goBack();
            return;
        }
        new AlertDialog.Builder(this)
                .setMessage(R.string.exit_game)
                .setNegativeButton(android.R.string.cancel, null)
                .setPositiveButton(android.R.string.ok, (dialog, button) -> finish())
                .show();
    }

    @Override
    protected void onPause() {
        if (game != null) {
            game.evaluateJavascript("(document.getElementById('landscape-game')?.contentWindow || window).CLOUD?.flush()", null);
            game.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (game != null) game.onResume();
    }

    @Override
    protected void onDestroy() {
        if (game != null) {
            stage.removeView(game);
            game.destroy();
            game = null;
        }
        super.onDestroy();
    }
}
