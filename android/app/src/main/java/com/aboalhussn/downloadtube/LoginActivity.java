package com.aboalhussn.downloadtube;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Sign-in inside a web view on the site's own page (the app never sees the password). When the site's
 * session cookie appears, the cookies are saved in Netscape format so yt-dlp can use them.
 */
public class LoginActivity extends Activity {
    public static final String EXTRA_SITE = "site"; // "instagram" | "youtube"
    private WebView web;
    private boolean saved = false;
    private String site;

    public static Intent intent(Context ctx, String site) {
        return new Intent(ctx, LoginActivity.class).putExtra(EXTRA_SITE, site);
    }

    static File cookieFile(Context ctx, String site) {
        return "youtube".equals(site) ? Engine.youtubeCookies(ctx) : Engine.cookiesFile(ctx);
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        site = getIntent().getStringExtra(EXTRA_SITE);
        if (site == null) site = "instagram";
        web = new WebView(this);
        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        // Google refuses sign-in in embedded web views that announce themselves; use the plain Chrome agent.
        ws.setUserAgentString(ws.getUserAgentString().replace("; wv", "").replaceAll("Version/[\\d.]+ ", ""));
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView v, String url) { check(); }
        });
        setContentView(web);
        web.loadUrl("youtube".equals(site)
                ? "https://accounts.google.com/ServiceLogin?service=youtube&passive=true&continue=https%3A%2F%2Fm.youtube.com%2F"
                : "https://www.instagram.com/accounts/login/");
    }

    private void check() {
        if (saved) return;
        boolean yt = "youtube".equals(site);
        String host = yt ? "https://www.youtube.com" : "https://www.instagram.com";
        String domain = yt ? ".youtube.com" : ".instagram.com";
        String c = CookieManager.getInstance().getCookie(host);
        if (c == null) return;
        boolean ok = yt ? (c.contains("SAPISID=") || c.contains("__Secure-3PAPISID=")) : c.contains("sessionid=");
        if (!ok) return;
        try {
            StringBuilder sb = new StringBuilder("# Netscape HTTP Cookie File\n");
            long exp = System.currentTimeMillis() / 1000 + 60L * 60 * 24 * 180;
            for (String part : c.split(";")) {
                String p = part.trim();
                int eq = p.indexOf('=');
                if (eq <= 0) continue;
                sb.append(domain).append("\tTRUE\t/\tTRUE\t").append(exp).append('\t')
                  .append(p.substring(0, eq)).append('\t').append(p.substring(eq + 1)).append('\n');
            }
            File f = cookieFile(this, site);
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
