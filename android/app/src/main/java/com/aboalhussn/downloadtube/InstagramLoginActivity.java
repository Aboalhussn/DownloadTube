package com.aboalhussn.downloadtube;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

/** Lets the user sign in to Instagram in a web view; saves the session cookies for yt-dlp (Netscape format). */
public class InstagramLoginActivity extends Activity {
    private WebView web;
    private boolean saved = false;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView v, String url) { check(); }
        });
        setContentView(web);
        web.loadUrl("https://www.instagram.com/accounts/login/");
    }

    private void check() {
        if (saved) return;
        String c = CookieManager.getInstance().getCookie("https://www.instagram.com");
        if (c == null || !c.contains("sessionid=")) return;
        try {
            StringBuilder sb = new StringBuilder("# Netscape HTTP Cookie File\n");
            long exp = System.currentTimeMillis() / 1000 + 60L * 60 * 24 * 90;
            for (String part : c.split(";")) {
                String p = part.trim();
                int eq = p.indexOf('=');
                if (eq <= 0) continue;
                sb.append(".instagram.com\tTRUE\t/\tTRUE\t").append(exp).append('\t')
                  .append(p.substring(0, eq)).append('\t').append(p.substring(eq + 1)).append('\n');
            }
            File f = Engine.cookiesFile(this);
            //noinspection ResultOfMethodCallIgnored
            f.getParentFile().mkdirs();
            try (FileOutputStream out = new FileOutputStream(f)) { out.write(sb.toString().getBytes(StandardCharsets.UTF_8)); }
            saved = true;
            setResult(RESULT_OK);
            finish();
        } catch (Exception e) {
            setResult(RESULT_CANCELED);
        }
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else { setResult(RESULT_CANCELED); super.onBackPressed(); }
    }
}
