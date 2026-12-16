package com.aboalhussn.downloadtube;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.util.Log;

import androidx.test.core.app.ActivityScenario;
import androidx.test.core.app.ApplicationProvider;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.uiautomator.By;
import androidx.test.uiautomator.UiDevice;
import androidx.test.uiautomator.UiObject2;
import androidx.test.uiautomator.Until;

import com.yausername.youtubedl_android.YoutubeDL;
import com.yausername.youtubedl_android.YoutubeDLRequest;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.AfterClass;
import org.junit.Assume;
import org.junit.BeforeClass;
import org.junit.FixMethodOrder;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.junit.runners.MethodSorters;

import java.io.File;
import java.io.FileWriter;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.List;
import java.util.Locale;

/**
 * End-to-end download tests. They go through the real app code path:
 * Engine.info (what the download sheet calls) -> DownloaderPlugin.enqueue (what Downloader.start calls)
 * -> DownloadService (foreground service, yt-dlp, ffmpeg) -> Engine.saveToGallery (MediaStore).
 * Then the saved gallery file is checked with MediaStore + MediaMetadataRetriever.
 */
@RunWith(AndroidJUnit4.class)
@FixMethodOrder(MethodSorters.NAME_ASCENDING)
public class DownloadE2ETest {
    static final String TAG = "DT.E2E";
    static final long DL_TIMEOUT = 10 * 60_000L;

    // YouTube: Rick Astley - Never Gonna Give You Up (3:33, has 1080p) / fallback: "Me at the zoo" (19 s)
    static final String YT = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
    private static final String YT_FALLBACK = "https://www.youtube.com/watch?v=jNQXAC9IVRw";
    private static final String[] TIKTOK = {
            "https://www.tiktok.com/@leenabhushan/video/6748451240264420610",
            "https://www.tiktok.com/@hankgreen1/video/7047596209028074758",
    };
    private static final String[] INSTAGRAM = {
            "https://www.instagram.com/reel/Chunk8-jurw/",
            "https://www.instagram.com/reel/CDUMkliABpa/",
    };
    private static final String[] GENERIC = {
            "https://vimeo.com/76979871",
            "https://www.dailymotion.com/video/x5kesuj",
            "https://archive.org/details/BigBuckBunny_124",
    };
    // big enough files so a pause can land mid-download
    private static final String[] PAUSE_SOURCES = {
            "https://archive.org/download/BigBuckBunny_124/Content/big_buck_bunny_720p_surround.mp4",
            "https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/1080/Big_Buck_Bunny_1080_10s_30MB.mp4",
            YT,
    };

    static Context ctx;
    static File results;
    static ActivityScenario<MainActivity> scenario;

    interface Body { String run() throws Exception; }

    /** Shared by both test classes. */
    static void prepare() {
        ctx = ApplicationProvider.getApplicationContext();
        results = new File(ctx.getExternalFilesDir(null), "e2e-results.txt");
    }

    @BeforeClass
    public static void setUp() throws Exception {
        prepare();
        // The real app starts downloads while its activity is on screen; keep it in the foreground.
        try {
            scenario = ActivityScenario.launch(MainActivity.class);
        } catch (Throwable t) {
            record("setup", "INFO", "MainActivity launch failed: " + t);
        }
        // No manual yt-dlp update here: like a fresh install, we rely on the app's own background auto-update
        // (started by App.onCreate -> Engine.init); Engine.info/run wait for it.
        long t0 = System.currentTimeMillis();
        Engine.init(ctx);
        assertTrue("engine init failed: " + Engine.initError(), Engine.isReady());
        record("setup", "INFO", "engine ready in " + (System.currentTimeMillis() - t0) + " ms; auto-update running=" + Engine.isUpdating());
    }

    @Test
    public void a0_engineAutoUpdated() {
        runCase("a0. yt-dlp auto-update on fresh install", () -> {
            long t0 = System.currentTimeMillis();
            Engine.awaitUpdate();
            String v = ytdlpVersion();
            String st = Engine.lastAutoUpdate();
            assertTrue("auto-update did not run/succeed: '" + st + "'", st.startsWith("DONE") || st.startsWith("ALREADY_UP_TO_DATE"));
            assertTrue("still on the bundled yt-dlp " + v, !v.startsWith("2025.11.12"));
            return "auto-update " + st + ", yt-dlp now " + v + " (waited " + (System.currentTimeMillis() - t0) + " ms)";
        });
    }

    static String ytdlpVersion() {
        try {
            YoutubeDLRequest r = new YoutubeDLRequest(new ArrayList<String>());
            r.addOption("--version");
            return YoutubeDL.getInstance().execute(r, null, null).getOut().trim();
        } catch (Throwable t) {
            return "? (" + t.getMessage() + ")";
        }
    }

    @AfterClass
    public static void tearDown() {
        if (scenario != null) try { scenario.close(); } catch (Throwable ignored) { }
    }

    // ------------------------------------------------------------------ cases

    @Test
    public void a_youtube720() {
        runCase("a. YouTube 720p", () -> {
            Pick p = infoFirst(YT, YT_FALLBACK);
            assertTrue("YouTube info has no duration", p.info.optDouble("duration") > 0);
            JSONObject done = download(p, opts("video", 720, 0, null, null, null));
            Media m = verify(done, false);
            assertTrue("no audio track", m.hasAudio);
            boolean has720 = hasQuality(p.info, 720);
            assertTrue("min side " + m.minSide() + " > 720", m.minSide() <= 720);
            if (has720) assertTrue("720p was offered but got " + m.minSide() + "p", m.minSide() >= 648);
            assertDur(p.info.optDouble("duration") * 1000, m.durMs, 3000);
            return p.note + m + " offered=" + qualities(p.info);
        });
    }

    @Test
    public void b_youtubeMp3() {
        runCase("b. YouTube MP3 192k", () -> {
            Pick p = infoFirst(YT, YT_FALLBACK);
            JSONObject done = download(p, opts("audio", 0, 192, null, null, null));
            Media m = verify(done, true);
            assertEquals("audio/mpeg", m.mmrMime);
            assertTrue("bitrate " + m.bitrate + " not ~192k", m.bitrate >= 150_000 && m.bitrate <= 240_000);
            assertDur(p.info.optDouble("duration") * 1000, m.durMs, 3000);
            return p.note + m;
        });
    }

    @Test
    public void c_youtubeTrim() {
        runCase("c. YouTube trim 10-25 s", () -> {
            Pick p = infoFirst(YT, YT_FALLBACK);
            long s = 10, e = 25;
            if (p.info.optDouble("duration") < 26) { s = 2; e = 17; }
            JSONObject done = download(p, opts("video", 360, 0, s, e, null));
            Media m = verify(done, false);
            assertDur((e - s) * 1000, m.durMs, 2000);
            return p.note + "section " + s + "-" + e + " -> " + m;
        });
    }

    @Test
    public void d_youtube360() {
        runCase("d. YouTube 360p", () -> {
            Pick p = infoFirst(YT, YT_FALLBACK);
            JSONObject done = download(p, opts("video", 360, 0, null, null, null));
            Media m = verify(done, false);
            assertTrue("min side " + m.minSide() + " > 360", m.minSide() <= 360);
            assertTrue("no audio track", m.hasAudio);
            return p.note + m;
        });
    }

    @Test
    public void e_tiktokNoWatermark() {
        runCase("e. TikTok no-watermark", () -> {
            Pick p = infoFirst(TIKTOK);
            boolean wm = p.info.optBoolean("watermarkable");
            // the sheet only sends noWatermark when info says the video has a watermarked variant
            JSONObject done = download(p, opts("video", 0, 0, null, null, wm ? Boolean.TRUE : null));
            Media m = verify(done, false);
            return p.note + "watermarkable=" + wm + " " + m;
        });
    }

    @Test
    public void f_instagramReel() {
        runCase("f. Instagram reel (no login)", () -> {
            Pick p = infoFirst(INSTAGRAM);
            JSONObject done = download(p, opts("video", 0, 0, null, null, null));
            Media m = verify(done, false);
            return p.note + m;
        });
    }

    @Test
    public void g_otherPlatform() {
        runCase("g. Other platform", () -> {
            List<String> errs = new ArrayList<>();
            for (String u : GENERIC) {
                try {
                    Pick p = infoFirst(u);
                    JSONObject done = download(p, opts("video", 720, 0, null, null, null));
                    Media m = verify(done, false);
                    return p.note + m + (errs.isEmpty() ? "" : " | earlier: " + errs);
                } catch (Throwable t) {
                    errs.add(u + " => " + short1(t));
                }
            }
            throw new AssertionError("all sources failed: " + errs);
        });
    }

    @Test
    public void h_pauseResume() {
        runCase("h. Pause + resume", () -> {
            List<String> errs = new ArrayList<>();
            for (String u : PAUSE_SOURCES) {
                try {
                    return pauseResume(u);
                } catch (Inconclusive t) {
                    errs.add(u + " => " + t.getMessage());
                } catch (Throwable t) {
                    if (isBlocked(String.valueOf(t.getMessage()))) { errs.add(u + " => " + short1(t)); continue; }
                    throw t;
                }
            }
            throw new AssertionError("no source could be paused mid-download: " + errs);
        });
    }

    @Test
    public void j_recentYoutube1080() { recentCase("j. Recent YouTube 1080p (auto-updated engine)", 1080, null, null); }

    @Test
    public void k_recentYoutube720() { recentCase("k. Recent YouTube 720p (auto-updated engine)", 720, null, null); }

    @Test
    public void l_recentYoutubeTrim() { recentCase("l. Recent YouTube trim 30-45 s @720p (auto-updated engine)", 720, 30L, 45L); }

    static String recentUrl;
    static final String RECENT = "https://www.youtube.com/watch?v=MdibV7KowEs";

    /** A recent upload like the one that failed on the owner's phone (football highlights), found via YouTube search. */
    static String recentYoutube() {
        if (recentUrl != null) return recentUrl;
        // A Carabao Cup highlights upload from this week (found by search on 2026-12-16), then a live search.
        try {
            Engine.info(ctx, RECENT);
            recentUrl = RECENT;
            return recentUrl;
        } catch (Throwable t) {
            Log.w(TAG, "fixed recent video failed: " + short1(t));
        }
        for (String q : new String[]{"ytsearch8:Carabao Cup quarter final extended highlights", "ytsearch8:football highlights"}) {
            try {
                JSONObject r = Engine.info(ctx, q);
                JSONArray es = r.optJSONArray("entries");
                for (int i = 0; es != null && i < es.length(); i++) {
                    JSONObject e = es.optJSONObject(i);
                    double d = e.optDouble("duration", 0);
                    if (d >= 60 && d <= 1200 && e.optString("url").startsWith("http")) {
                        recentUrl = e.optString("url");
                        Log.i(TAG, "recent video: " + recentUrl + " \"" + e.optString("title") + "\" " + d + "s");
                        return recentUrl;
                    }
                }
            } catch (Throwable t) {
                Log.w(TAG, "search failed " + q + ": " + short1(t));
            }
        }
        recentUrl = YT;
        return recentUrl;
    }

    static void recentCase(String name, int height, Long s, Long e) {
        runCase(name, () -> {
            Pick p = infoFirst(recentYoutube());
            JSONObject done = download(p, opts("video", height, 0, s, e, null));
            Media m = verify(done, false);
            assertTrue("no audio track", m.hasAudio);
            if (s != null) assertDur((e - s) * 1000, m.durMs, 2000);
            else assertDur(p.info.optDouble("duration") * 1000, m.durMs, 3000);
            if (hasQuality(p.info, height)) assertTrue(height + "p was offered but got " + m.minSide() + "p", m.minSide() >= height * 0.9 && m.minSide() <= height);
            return p.note + "yt-dlp " + ytdlpVersion() + "; " + m + " offered=" + qualities(p.info);
        });
    }

    /** Smoke test through the real WebView UI: onboarding -> big circle -> paste link -> download -> Downloads tab. */
    @Test
    public void i_uiSmoke() {
        runCase("i. UI smoke (WebView)", () -> {
            final String url = YT_FALLBACK;
            UiDevice dev = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation());
            // put the link on the clipboard like a user who tapped "copy link"; the sheet auto-pastes it
            InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
                ClipboardManager cm = (ClipboardManager) ctx.getSystemService(Context.CLIPBOARD_SERVICE);
                cm.setPrimaryClip(ClipData.newPlainText("link", url));
            });
            Intent launch = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
            assertNotNull("no launch intent", launch);
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(launch);
            assertTrue("app window did not appear", dev.wait(Until.hasObject(By.pkg(ctx.getPackageName()).depth(0)), 20_000));
            dev.waitForIdle();
            long t0 = System.currentTimeMillis();
            Set<String> before = new HashSet<>();
            for (JSONObject o : Store.get(ctx).all()) before.add(o.optString("id"));

            UiObject2 later = null;
            for (int i = 0; i < 4 && later == null; i++) {
                later = find(dev, i == 0 ? 8_000 : 2_000, "بعدين", "Later");
                if (later == null && find(dev, 1_000, "تنزيل فديو", "Download video") != null) break; // already onboarded
                if (later == null) dev.swipe(dev.getDisplayWidth() / 2, dev.getDisplayHeight() * 3 / 4, dev.getDisplayWidth() / 2, dev.getDisplayHeight() / 4, 20);
            }
            if (later != null) { later.click(); dev.waitForIdle(); }
            UiObject2 hero = find(dev, 20_000, "تنزيل فديو", "Download video");
            assertNotNull("big download circle not found. Screen: " + dump(dev), hero);
            hero.click();
            UiObject2 field = dev.wait(Until.findObject(By.clazz("android.widget.EditText")), 15_000);
            assertNotNull("link field not found", field);
            Thread.sleep(1500);
            String txt = String.valueOf(field.getText());
            if (!txt.contains("youtube.com")) { field.click(); field.setText(url); }
            // wait for the info to load and the download button to become enabled
            Pattern dl = Pattern.compile("^(نزّل|Download)( ·.*)?$", Pattern.DOTALL);
            UiObject2 btn = null;
            long tw = System.currentTimeMillis();
            while (System.currentTimeMillis() - tw < 90_000) {
                btn = dev.findObject(By.text(dl).enabled(true));
                if (btn == null) btn = dev.findObject(By.desc(dl).enabled(true));
                if (btn != null && (String.valueOf(btn.getText()) + btn.getContentDescription()).contains("p")) break;
                btn = null;
                Thread.sleep(1000);
            }
            assertNotNull("download button never became enabled (info did not load). Screen: " + dump(dev), btn);
            String label = btn.getText() != null ? btn.getText() : btn.getContentDescription();
            btn.click();
            // the item the UI created
            String id = null;
            long tn = System.currentTimeMillis();
            while (id == null && System.currentTimeMillis() - tn < 20_000) {
                for (JSONObject o : Store.get(ctx).all()) if (!before.contains(o.optString("id"))) id = o.optString("id");
                if (id == null) Thread.sleep(300);
            }
            assertNotNull("pressing the button created no download", id);
            JSONObject fin = waitFor(id, DL_TIMEOUT, "done", "failed");
            assertEquals("UI download failed: " + fin.optString("error"), "done", fin.optString("status"));
            Media m = verify(fin, false);
            UiObject2 tab = find(dev, 5_000, "التنزيلات", "Downloads");
            String inList = "?";
            if (tab != null) {
                tab.click();
                inList = String.valueOf(dev.wait(Until.hasObject(By.textContains(fin.optString("title"))), 10_000));
            }
            return "button=\"" + label + "\" -> " + m + "; shown in Downloads tab=" + inList + " (" + (System.currentTimeMillis() - t0) / 1000 + "s)";
        });
    }

    private static UiObject2 find(UiDevice dev, long timeout, String... labels) {
        long t0 = System.currentTimeMillis();
        do {
            for (String l : labels) {
                UiObject2 o = dev.findObject(By.text(l));
                if (o == null) o = dev.findObject(By.desc(l));
                if (o == null) o = dev.findObject(By.descContains(l));
                if (o == null) o = dev.findObject(By.textContains(l));
                if (o != null) return o;
            }
            SystemClock.sleep(500);
        } while (System.currentTimeMillis() - t0 < timeout);
        return null;
    }

    private static String dump(UiDevice dev) {
        StringBuilder b = new StringBuilder();
        for (UiObject2 o : dev.findObjects(By.depth(0))) { b.append("{").append(o.getApplicationPackage()).append("} "); collect(o, b, 0); }
        return b.length() > 2500 ? b.substring(0, 2500) : b.toString();
    }

    private static void collect(UiObject2 o, StringBuilder b, int depth) {
        if (depth > 25) return;
        String t = o.getText(), d = o.getContentDescription();
        if ((t != null && !t.isEmpty()) || (d != null && !d.isEmpty())) b.append('[').append(t).append('|').append(d).append(o.isEnabled() ? "" : "|disabled").append("] ");
        for (UiObject2 c : o.getChildren()) collect(c, b, depth + 1);
    }

    static final class Inconclusive extends Exception { Inconclusive(String m) { super(m); } }

    private String pauseResume(String url) throws Exception {
        Pick p;
        try { p = infoFirst(url); } catch (Throwable t) { throw new Inconclusive("info: " + short1(t)); }
        JSONObject it = buildItem(p, opts("video", 720, 0, null, null, null));
        String id = DownloaderPlugin.enqueue(ctx, it);
        long t0 = System.currentTimeMillis();
        JSONObject s;
        while (true) {
            s = snap(id);
            String st = s.optString("status");
            if ("done".equals(st)) throw new Inconclusive("finished before it could be paused");
            if ("failed".equals(st)) throw new Inconclusive("failed before pause: " + s.optString("error"));
            if ("running".equals(st) && s.optDouble("progress") >= 2) break;
            if (System.currentTimeMillis() - t0 > 4 * 60_000L) throw new Inconclusive("no progress in 4 min");
            Thread.sleep(200);
        }
        double before = s.optDouble("progress");
        DownloadService.pause(ctx, id);
        JSONObject paused = waitFor(id, 60_000L, "paused", "done", "failed");
        assertEquals("status after pause (error=" + paused.optString("error") + ")", "paused", paused.optString("status"));
        double atPause = paused.optDouble("progress");
        Thread.sleep(3000);
        JSONObject still = snap(id);
        assertEquals("still paused after 3 s", "paused", still.optString("status"));
        assertTrue("progress moved while paused: " + atPause + " -> " + still.optDouble("progress"), still.optDouble("progress") <= atPause + 0.01);
        File tmp = new File(ctx.getCacheDir(), "dl/" + id);
        long partial = dirSize(tmp);
        assertTrue("no partial data kept in " + tmp, partial > 0);

        DownloadService.run(ctx, id); // what DownloaderPlugin.resume does
        double firstAfter = -1;
        long t1 = System.currentTimeMillis();
        JSONObject fin;
        while (true) {
            fin = snap(id);
            String st = fin.optString("status");
            if ("running".equals(st) && fin.optDouble("progress") > 0 && (firstAfter < 0 || fin.optDouble("progress") < firstAfter)
                    && System.currentTimeMillis() - t1 < 20_000) firstAfter = fin.optDouble("progress");
            if ("done".equals(st) || "failed".equals(st)) break;
            if (System.currentTimeMillis() - t1 > DL_TIMEOUT) throw new AssertionError("resume timed out at " + fin);
            Thread.sleep(250);
        }
        assertEquals("status after resume (error=" + fin.optString("error") + ")", "done", fin.optString("status"));
        Media m = verify(fin, false);
        assertTrue("temp folder not cleaned up", !tmp.exists() || dirSize(tmp) == 0);
        boolean single = "generic".equals(p.info.optString("extractor"));
        if (single && firstAfter >= 0) assertTrue("download restarted from " + firstAfter + "% instead of continuing from " + atPause + "%", firstAfter >= atPause - 1);
        return p.note + String.format(Locale.ROOT, "paused at %.1f%% (store %.1f%%), partial=%d B, lowest progress in first 20 s after resume=%.1f%%, final %s",
                before, atPause, partial, firstAfter, m);
    }

    // ------------------------------------------------------------------ helpers

    static final class Pick { String url; JSONObject info; String note; }

    static Pick infoFirst(String... urls) throws Exception {
        List<String> errs = new ArrayList<>();
        for (String u : urls) {
            long t0 = System.currentTimeMillis();
            try {
                JSONObject info = Engine.info(ctx, u);
                Log.i(TAG, "info " + u + " -> " + info.toString().substring(0, Math.min(800, info.toString().length())));
                assertTrue("empty title", !info.optString("title").isEmpty());
                if (info.optString("extractor").contains("youtube") && !info.optBoolean("isPlaylist"))
                    assertTrue("no qualities", info.optJSONArray("qualities") != null && info.optJSONArray("qualities").length() > 0);
                Log.i(TAG, "info " + u + " qualities=" + qualities(info) + " audioBytes=" + info.optLong("audioBytes") + " watermarkable=" + info.optBoolean("watermarkable"));
                Pick p = new Pick();
                p.url = u;
                p.info = info;
                p.note = String.format(Locale.ROOT, "[%s] info ok %dms: \"%s\" %.0fs %s; ", u, System.currentTimeMillis() - t0,
                        trunc(info.optString("title"), 40), info.optDouble("duration"), info.optString("extractor"));
                if (!errs.isEmpty()) p.note += "(fallback after: " + errs + ") ";
                return p;
            } catch (Throwable t) {
                Log.w(TAG, "info failed " + u + ": " + t.getMessage());
                errs.add(u + " => " + short1(t));
            }
        }
        throw new Exception("info failed: " + String.join(" || ", errs));
    }

    static JSONObject opts(String kind, int height, int kbps, Long start, Long end, Boolean noWm) throws Exception {
        JSONObject o = new JSONObject();
        o.put("kind", kind);
        o.put("height", "video".equals(kind) ? height : 0);
        o.put("audioKbps", kbps > 0 ? kbps : 192);
        if (start != null) o.put("start", start);
        if (end != null) o.put("end", end);
        if (noWm != null) o.put("noWatermark", noWm);
        return o;
    }

    /** Same fields the download sheet passes to Downloader.start. */
    static JSONObject buildItem(Pick p, JSONObject o) throws Exception {
        JSONObject it = new JSONObject(o.toString());
        it.put("url", p.info.optString("url", p.url));
        it.put("title", p.info.optString("title"));
        it.put("thumbnail", p.info.optString("thumbnail"));
        it.put("extractor", p.info.optString("extractor"));
        it.put("duration", p.info.optDouble("duration"));
        return it;
    }

    static JSONObject download(Pick p, JSONObject o) throws Exception {
        String id = DownloaderPlugin.enqueue(ctx, buildItem(p, o));
        long t0 = System.currentTimeMillis();
        JSONObject fin = waitFor(id, DL_TIMEOUT, "done", "failed");
        Log.i(TAG, "download " + id + " finished in " + (System.currentTimeMillis() - t0) + " ms: " + fin);
        if (!"done".equals(fin.optString("status"))) throw new Exception("download failed: " + fin.optString("error"));
        return fin;
    }

    static JSONObject snap(String id) throws Exception {
        Store s = Store.get(ctx);
        synchronized (s) {
            JSONObject o = s.find(id);
            if (o == null) throw new AssertionError("item " + id + " vanished from the store");
            return new JSONObject(o.toString());
        }
    }

    static JSONObject waitFor(String id, long timeout, String... statuses) throws Exception {
        long t0 = System.currentTimeMillis();
        JSONObject o;
        while (true) {
            o = snap(id);
            for (String st : statuses) if (st.equals(o.optString("status"))) return o;
            if (System.currentTimeMillis() - t0 > timeout) throw new AssertionError("timeout waiting for " + String.join("/", statuses) + ", last: " + o);
            Thread.sleep(500);
        }
    }

    static final class Media {
        String uri, relPath, name, storeMime, mmrMime;
        long size, readBytes, durMs;
        int w, h, rot, bitrate;
        boolean hasVideo, hasAudio;
        int minSide() { return Math.min(w, h); }
        @Override public String toString() {
            return String.format(Locale.ROOT, "file=%s%s size=%d mime=%s/%s dur=%.1fs %s%s br=%d",
                    relPath, name, size, storeMime, mmrMime, durMs / 1000.0,
                    hasVideo ? (w + "x" + h + (rot != 0 ? " rot" + rot : "")) : "no-video", hasAudio ? " +audio" : " no-audio", bitrate);
        }
    }

    static Media verify(JSONObject done, boolean audio) throws Exception {
        Media m = new Media();
        m.uri = done.optString("fileUri");
        assertTrue("fileUri is not content:// : " + m.uri, m.uri.startsWith("content://"));
        assertEquals("item mime", audio ? "audio/mpeg" : "video/mp4", done.optString("mime"));
        ContentResolver cr = ctx.getContentResolver();
        Uri uri = Uri.parse(m.uri);
        try (Cursor c = cr.query(uri, new String[]{MediaStore.MediaColumns.RELATIVE_PATH, MediaStore.MediaColumns.DISPLAY_NAME,
                MediaStore.MediaColumns.SIZE, MediaStore.MediaColumns.MIME_TYPE, MediaStore.MediaColumns.IS_PENDING}, null, null, null)) {
            assertNotNull("MediaStore query returned null", c);
            assertTrue("no MediaStore row for " + m.uri, c.moveToFirst());
            m.relPath = c.getString(0);
            m.name = c.getString(1);
            m.size = c.getLong(2);
            m.storeMime = c.getString(3);
            assertEquals("still pending", 0, c.getInt(4));
        }
        assertEquals("gallery folder", (audio ? "Music" : "Movies") + "/DownloadTube/", m.relPath);
        try (InputStream in = cr.openInputStream(uri)) {
            byte[] buf = new byte[1 << 16]; int n;
            while ((n = in.read(buf)) > 0) m.readBytes += n;
        }
        assertTrue("empty file", m.readBytes > 0);
        if (m.size <= 0) m.size = m.readBytes;
        assertEquals("MediaStore size vs bytes read", m.size, m.readBytes);
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(ctx, uri);
            m.durMs = parseL(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION));
            m.hasVideo = "yes".equals(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_VIDEO));
            m.hasAudio = "yes".equals(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO));
            m.w = (int) parseL(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH));
            m.h = (int) parseL(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));
            m.rot = (int) parseL(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION));
            m.bitrate = (int) parseL(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_BITRATE));
            m.mmrMime = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_MIMETYPE);
        } finally {
            r.release();
        }
        assertTrue("duration is 0 (" + m + ")", m.durMs > 0);
        if (audio) {
            assertTrue("audio file has no audio track (" + m + ")", m.hasAudio);
            assertTrue("audio file has a video track (" + m + ")", !m.hasVideo);
            assertEquals("MediaStore mime", "audio/mpeg", m.storeMime);
        } else {
            assertTrue("video file has no video track (" + m + ")", m.hasVideo && m.w > 0 && m.h > 0);
            assertTrue("unexpected video mime " + m.storeMime, m.storeMime != null && m.storeMime.startsWith("video/"));
        }
        Log.i(TAG, "verified " + m);
        return m;
    }

    static void assertDur(double wantMs, long gotMs, long tolMs) {
        if (wantMs <= 0) return;
        assertTrue(String.format(Locale.ROOT, "duration %.1fs, expected %.1fs ±%.0fs", gotMs / 1000.0, wantMs / 1000.0, tolMs / 1000.0),
                Math.abs(gotMs - wantMs) <= tolMs);
    }

    static boolean hasQuality(JSONObject info, int h) {
        JSONArray qs = info.optJSONArray("qualities");
        for (int i = 0; qs != null && i < qs.length(); i++) if (qs.optJSONObject(i).optInt("height") == h) return true;
        return false;
    }

    static String qualities(JSONObject info) {
        JSONArray qs = info.optJSONArray("qualities");
        StringBuilder b = new StringBuilder();
        for (int i = 0; qs != null && i < qs.length(); i++) b.append(i > 0 ? "," : "").append(qs.optJSONObject(i).optInt("height"));
        return b.toString();
    }

    static long dirSize(File d) {
        File[] fs = d.listFiles();
        long n = 0;
        if (fs != null) for (File f : fs) n += f.isDirectory() ? dirSize(f) : f.length();
        return n;
    }

    static long parseL(String s) {
        try { return s == null ? 0 : Long.parseLong(s.trim()); } catch (Exception e) { return 0; }
    }

    static String trunc(String s, int n) { return s.length() > n ? s.substring(0, n) + "…" : s; }

    /** First ERROR line (or last line) of a yt-dlp failure, plus a JS-runtime warning if present. */
    static String short1(Throwable t) {
        String m = String.valueOf(t.getMessage());
        String err = null, js = null;
        for (String l : m.split("\n")) {
            String x = l.trim();
            if (err == null && x.startsWith("ERROR:")) err = x;
            if (js == null && x.toLowerCase(Locale.ROOT).contains("javascript runtime")) js = x;
        }
        if (err == null) {
            String[] ls = m.split("\n");
            err = ls[ls.length - 1].trim();
        }
        String out = trunc(err, 400);
        if (js != null) out += " [" + trunc(js, 160) + "]";
        return out;
    }

    static boolean isBlocked(String msg) {
        String m = msg.toLowerCase(Locale.ROOT);
        return m.contains("sign in to confirm") || m.contains("not a bot") || m.contains("login required")
                || m.contains("log in for access") || m.contains("rate-limit") || m.contains("rate limit")
                || m.contains("http error 429") || m.contains("too many requests")
                || m.contains("requested content is not available") || m.contains("use --cookies")
                || m.contains("unable to extract webpage video data") || m.contains("your ip address is blocked")
                || m.contains("blocked it in your country");
    }

    static void runCase(String name, Body b) {
        long t0 = System.currentTimeMillis();
        try {
            String ev = b.run();
            record(name, "PASS", ev + " (" + (System.currentTimeMillis() - t0) / 1000 + "s)");
        } catch (Throwable t) {
            String msg = String.valueOf(t.getMessage());
            Log.e(TAG, name + " failed", t);
            if (isBlocked(msg)) {
                record(name, "BLOCKED BY PLATFORM (CI IP)", short1(t));
                Assume.assumeTrue(name + " blocked by platform: " + short1(t), false);
            }
            record(name, "FAIL", t.getClass().getSimpleName() + ": " + trunc(msg, 1500));
            if (t instanceof RuntimeException) throw (RuntimeException) t;
            if (t instanceof Error) throw (Error) t;
            throw new AssertionError(t);
        }
    }

    static synchronized void record(String name, String verdict, String evidence) {
        String line = "E2E_RESULT | " + name + " | " + verdict + " | " + evidence.replace('\n', ' ');
        Log.i(TAG, line);
        try (FileWriter w = new FileWriter(results, true)) {
            w.write(line + "\n");
        } catch (Exception ignored) { }
    }
}
