package com.paca.app;

import android.os.Bundle;
import android.graphics.Color;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebSettings;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView.setWebContentsDebuggingEnabled(true);
        WebView webView = getBridge().getWebView();
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        webView.setBackgroundColor(Color.WHITE);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                view.evaluateJavascript(
                    "document.documentElement.style.background='#f4f6f5';"+
                    "document.body.style.background='#f4f6f5';"+
                    "document.body.insertAdjacentHTML('afterbegin','<div id=\"paca-load-check\" style=\"position:fixed;z-index:2147483647;bottom:12px;left:12px;right:12px;padding:10px;border-radius:8px;background:#107C41;color:white;text-align:center;font-family:sans-serif\">PACA Mobile carregado</div>')",
                    null
                );
            }

            @Override
            public void onReceivedError(WebView view, android.webkit.WebResourceRequest request, android.webkit.WebResourceError error) {
                if (request.isForMainFrame()) {
                    view.loadUrl("data:text/html,<html><body style='margin:0;background:#f4f6f5;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center;padding:24px'><div><h2>PACA indisponível</h2><p>Verifique a ligação à internet e abra novamente.</p></div></body></html>");
                }
            }
        });
        webView.post(() -> webView.loadUrl("https://paca-two.vercel.app/mobile?v=android-final"));
    }
}
