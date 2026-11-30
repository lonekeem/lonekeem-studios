package com.lonekeemstudios.app;

import android.content.pm.ActivityInfo;
import android.os.Build;
import android.os.Bundle;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {
    private void forceLandscape() {
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
    }

    /** Android WebView defaults to requiring a user gesture for media. That
     *  blocked muted logo-ident autoplay and, in some WebViews, delayed
     *  WebAudio until a later tap. Safe: we still unlock AudioContext from
     *  the first gesture in JS. */
    private void allowMediaAutoplay() {
        try {
            if (getBridge() == null) return;
            WebView webView = getBridge().getWebView();
            if (webView == null) return;
            WebSettings s = webView.getSettings();
            s.setMediaPlaybackRequiresUserGesture(false);
        } catch (Exception e) { /* ignore */ }
    }

    // v1.9.140: if the WebView renderer process dies (OOM / GPU crash), Android
    // otherwise finishes the Activity and the player is kicked to the Home screen.
    // Handle it and recreate the Activity so they land back on the menu.
    private void recoverRendererDeath() {
        try {
            if (getBridge() == null) return;
            getBridge().setWebViewClient(new BridgeWebViewClient(getBridge()) {
                @Override
                public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                    try {
                        runOnUiThread(() -> {
                            try { MainActivity.this.recreate(); } catch (Exception e) { /* ignore */ }
                        });
                    } catch (Exception e) { /* ignore */ }
                    return true;
                }
            });
        } catch (Exception e) { /* ignore */ }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // v1.9.109/v1.9.110: force landscape before the splash and WebView
        forceLandscape();
        super.onCreate(savedInstanceState);
        allowMediaAutoplay();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) recoverRendererDeath();
    }

    @Override
    public void onResume() {
        forceLandscape();
        super.onResume();
        allowMediaAutoplay();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) forceLandscape();
    }
}
