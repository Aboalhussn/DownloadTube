package com.aboalhussn.downloadtube;

import android.app.Application;

public class App extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        DownloadService.channels(this);
        // unpack python + yt-dlp + ffmpeg in the background so the first download is quick
        new Thread(() -> Engine.init(this), "engine-init").start();
    }
}
