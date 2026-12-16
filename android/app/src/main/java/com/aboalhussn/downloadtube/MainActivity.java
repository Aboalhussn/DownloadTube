package com.aboalhussn.downloadtube;

import android.content.Intent;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    public static final String EXTRA_FROM_BUBBLE = "fromBubble";
    public static final String EXTRA_OPEN_ID = "openId";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(DownloaderPlugin.class);
        super.onCreate(savedInstanceState);
        handle(getIntent());
    }

    @Override
    public void onResume() {
        super.onResume();
        BubbleService.appVisible(true);
        BubbleService.start(this);
    }

    @Override
    public void onPause() {
        BubbleService.appVisible(false);
        super.onPause();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handle(intent);
    }

    private void handle(Intent i) {
        if (i == null) return;
        if (Intent.ACTION_SEND.equals(i.getAction())) {
            String txt = i.getStringExtra(Intent.EXTRA_TEXT);
            if (txt != null) DownloaderPlugin.incoming(firstUrl(txt), "share", null);
            i.setAction(Intent.ACTION_MAIN);
        } else if (i.getBooleanExtra(EXTRA_FROM_BUBBLE, false)) {
            DownloaderPlugin.incoming("", "bubble", null);
            i.removeExtra(EXTRA_FROM_BUBBLE);
        } else if (i.getStringExtra(EXTRA_OPEN_ID) != null) {
            DownloaderPlugin.incoming("", "notification", i.getStringExtra(EXTRA_OPEN_ID));
            i.removeExtra(EXTRA_OPEN_ID);
        }
    }

    static String firstUrl(String txt) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("https?://\\S+").matcher(txt);
        return m.find() ? m.group() : txt.trim();
    }
}
