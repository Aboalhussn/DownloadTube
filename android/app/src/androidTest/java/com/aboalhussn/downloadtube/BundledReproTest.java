package com.aboalhussn.downloadtube;

import static org.junit.Assert.assertTrue;

import androidx.test.ext.junit.runners.AndroidJUnit4;

import org.json.JSONObject;
import org.junit.BeforeClass;
import org.junit.FixMethodOrder;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.junit.runners.MethodSorters;

import java.io.File;

/**
 * Reproduces the owner's phone: a fresh install that still runs the yt-dlp bundled in the APK
 * (the CI script creates files/no-auto-update before this class runs, which the debug build honours).
 * Results are recorded as "R*" rows and never fail the job: they document the old behaviour.
 */
@RunWith(AndroidJUnit4.class)
@FixMethodOrder(MethodSorters.NAME_ASCENDING)
public class BundledReproTest {

    @BeforeClass
    public static void setUp() {
        DownloadE2ETest.prepare();
        Engine.init(DownloadE2ETest.ctx);
        boolean flag = new File(DownloadE2ETest.ctx.getFilesDir(), "no-auto-update").exists();
        DownloadE2ETest.record("repro setup", "INFO", "no-auto-update flag=" + flag + ", updating=" + Engine.isUpdating()
                + ", yt-dlp " + DownloadE2ETest.ytdlpVersion());
    }

    @Test public void r1_recent1080() { run("R1. bundled yt-dlp: recent YouTube 1080p", 1080, null, null); }
    @Test public void r2_recent720() { run("R2. bundled yt-dlp: recent YouTube 720p", 720, null, null); }
    @Test public void r3_recentTrim() { run("R3. bundled yt-dlp: recent YouTube trim 30-45 s", 720, 30L, 45L); }

    private static void run(String name, int h, Long s, Long e) {
        try {
            DownloadE2ETest.recentCase(name, h, s, e);
        } catch (Throwable ignored) {
            // recorded by runCase; this class only documents behaviour
        }
    }
}
