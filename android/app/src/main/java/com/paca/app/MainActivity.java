package com.paca.app;

import android.os.Bundle;
import android.graphics.Color;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView.setWebContentsDebuggingEnabled(true);
        WebView webView = getBridge().getWebView();
        webView.setBackgroundColor(Color.WHITE);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                view.evaluateJavascript(
                    "document.documentElement.style.background='#f4f6f5';"+
                    "document.body.style.background='#f4f6f5';"+
                    "document.body.insertAdjacentHTML('afterbegin','<div id=\"paca-native-debug\" style=\"position:fixed;z-index:2147483647;bottom:8px;left:8px;right:8px;padding:8px;background:#107C41;color:white;text-align:center;font-family:sans-serif\">PACA carregado no Android</div>')",
                    null
                );
            }
        });
        webView.post(() -> webView.loadUrl("https://paca-two.vercel.app/mobile"));
    }
}
