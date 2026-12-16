package com.aboalhussn.downloadtube;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Log;

import com.yausername.ffmpeg.FFmpeg;
import com.yausername.youtubedl_android.YoutubeDL;
import com.yausername.youtubedl_android.YoutubeDLRequest;
import com.yausername.youtubedl_android.YoutubeDLResponse;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Locale;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import kotlin.Unit;
import kotlin.jvm.functions.Function3;

/** Wraps yt-dlp (youtubedl-android): reading video info, building the command, saving to the gallery. */
public final class Engine {
    private static final String TAG = "DT.Engine";
    private static volatile boolean ready = false;
    private static volatile String initError = null;
    private static final Object LOCK = new Object();
    private static final int[] STD = {2160, 1440, 1080, 720, 480, 360, 240};

    private Engine() {}

    /** Unpacks Python, yt-dlp and ffmpeg on first run. Safe to call many times. */
    public static void init(Context ctx) {
        synchronized (LOCK) {
            if (ready) { maybeAutoUpdate(ctx.getApplicationContext()); return; }
            try {
                YoutubeDL.getInstance().init(ctx.getApplicationContext());
                FFmpeg.getInstance().init(ctx.getApplicationContext());
                ready = true;
                initError = null;
            } catch (Exception e) {
                initError = String.valueOf(e.getMessage());
                Log.e(TAG, "init failed", e);
            }
        }
        if (ready) maybeAutoUpdate(ctx.getApplicationContext());
    }

    // ---------------- keeping yt-dlp fresh ----------------
    // Sites (YouTube above all) change often; the yt-dlp bundled in the APK goes stale within weeks and then
    // downloads fail (e.g. ffmpeg "exited with code 8" = HTTP 403). So the app updates yt-dlp by itself
    // once a day in the background, and info/downloads wait for a running update before they start.

    private static final long UPDATE_EVERY_MS = 24L * 60 * 60 * 1000;
    private static final long UPDATE_WAIT_MS = 120_000L;
    private static final String PREFS = "engine";
    private static final String K_CHECKED = "ytdlpCheckedAt";
    private static volatile Thread updater;
    private static volatile String lastUpdate = "";
    private static volatile long lastAttempt = 0;

    private static void maybeAutoUpdate(Context app) {
        synchronized (LOCK) {
            if (updater != null && updater.isAlive()) return;
            if (System.currentTimeMillis() - lastAttempt < 60 * 60 * 1000L) return; // failed recently (offline?)
            long last = app.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong(K_CHECKED, 0);
            if (System.currentTimeMillis() - last < UPDATE_EVERY_MS) return;
            // lets the e2e tests reproduce a fresh install that still runs the bundled yt-dlp (debug builds only)
            boolean debuggable = (app.getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0;
            if (debuggable && new File(app.getFilesDir(), "no-auto-update").exists()) return;
            Thread t = new Thread(() -> {
                try {
                    lastUpdate = update(app);
                    Log.i(TAG, "yt-dlp auto-update: " + lastUpdate);
                } catch (Throwable e) {
                    // never block downloads: try again on the next start
                    lastUpdate = "failed: " + e.getMessage();
                    Log.w(TAG, "yt-dlp auto-update failed", e);
                }
            }, "ytdlp-update");
            updater = t;
            lastAttempt = System.currentTimeMillis();
            t.start();
        }
    }

    /**
     * Updates yt-dlp. The library's updater asks api.github.com, which allows only 60 requests/hour per IP
     * (shared by everyone behind the same carrier NAT); when that fails we fetch the release straight from
     * github.com/yt-dlp/yt-dlp/releases/latest/download, which has no such limit.
     */
    static String update(Context ctx) throws Exception {
        Context app = ctx.getApplicationContext();
        String first;
        try {
            YoutubeDL.UpdateStatus st = YoutubeDL.getInstance().updateYoutubeDL(app, YoutubeDL.UpdateChannel._STABLE);
            markUpdated(app);
            return String.valueOf(st);
        } catch (Throwable e) {
            Throwable c = e.getCause() != null ? e.getCause() : e;
            first = c.getClass().getSimpleName() + ": " + c.getMessage();
            Log.w(TAG, "library update failed, using direct download: " + first);
        }
        String r = directUpdate(app);
        markUpdated(app);
        return r + " (direct; api: " + first + ")";
    }

    private static final String K_DIRECT_TAG = "ytdlpDirectTag";

    /** Installed yt-dlp version (release tags are dates, so the larger string is the newer one). */
    public static String version(Context ctx) {
        String a = ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(K_DIRECT_TAG, "");
        String b = YoutubeDL.getInstance().version(ctx.getApplicationContext());
        if (b == null) b = "";
        String v = a.compareTo(b) >= 0 ? a : b;
        return v.isEmpty() ? "bundled" : v;
    }

    private static String directUpdate(Context app) throws Exception {
        // 1) which tag is latest? github.com answers with a redirect to /releases/tag/<tag>
        java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL("https://github.com/yt-dlp/yt-dlp/releases/latest").openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(15000);
        c.setReadTimeout(15000);
        int code = c.getResponseCode();
        String loc = c.getHeaderField("Location");
        c.disconnect();
        if (loc == null || !loc.contains("/tag/")) throw new Exception("no latest tag (HTTP " + code + ")");
        String tag = loc.substring(loc.lastIndexOf("/tag/") + 5).trim();
        android.content.SharedPreferences sp = app.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String installed = firstNonEmpty(sp.getString(K_DIRECT_TAG, ""), YoutubeDL.getInstance().version(app));
        File bin = new File(new File(new File(app.getNoBackupFilesDir(), YoutubeDL.baseName), YoutubeDL.ytdlpDirName), YoutubeDL.ytdlpBin);
        if (tag.equals(installed) && bin.exists()) return "ALREADY_UP_TO_DATE " + tag;
        // 2) download it next to the current binary, check it, then swap atomically
        File tmp = new File(bin.getParentFile(), "yt-dlp.download");
        java.net.HttpURLConnection d = (java.net.HttpURLConnection) new java.net.URL(
                "https://github.com/yt-dlp/yt-dlp/releases/download/" + tag + "/yt-dlp").openConnection();
        d.setConnectTimeout(15000);
        d.setReadTimeout(30000);
        try (InputStream in = d.getInputStream(); OutputStream out = new FileOutputStream(tmp)) {
            copy(in, out);
        } finally {
            d.disconnect();
        }
        byte[] head = new byte[2];
        try (InputStream in = new FileInputStream(tmp)) { if (in.read(head) != 2) head = new byte[2]; }
        if (tmp.length() < 1_000_000 || head[0] != '#' || head[1] != '!') {
            //noinspection ResultOfMethodCallIgnored
            tmp.delete();
            throw new Exception("downloaded yt-dlp looks wrong (" + tmp.length() + " bytes)");
        }
        if (!tmp.renameTo(bin)) throw new Exception("could not replace yt-dlp");
        sp.edit().putString(K_DIRECT_TAG, tag).apply();
        return "DONE " + tag;
    }

    /** Remembers that yt-dlp was just updated (also used by the manual "update engine" button). */
    static void markUpdated(Context ctx) {
        ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong(K_CHECKED, System.currentTimeMillis()).apply();
    }

    /** Result of the last automatic update in this process ("" if none ran). */
    public static String lastAutoUpdate() { return lastUpdate; }

    public static boolean isUpdating() { Thread t = updater; return t != null && t.isAlive(); }

    /** Waits (bounded) for a running background update so the next yt-dlp call uses the new version. */
    static void awaitUpdate() {
        Thread t = updater;
        if (t == null || !t.isAlive() || t == Thread.currentThread()) return;
        try { t.join(UPDATE_WAIT_MS); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    public static boolean isReady() { return ready; }
    public static String initError() { return initError; }

    static File cookiesFile(Context ctx) { return new File(ctx.getFilesDir(), "cookies/instagram.txt"); }
    static File youtubeCookies(Context ctx) { return new File(ctx.getFilesDir(), "cookies/youtube.txt"); }

    private static void addCookies(Context ctx, YoutubeDLRequest req, String url) {
        File c = cookiesFile(ctx);
        if (c.exists() && url.toLowerCase(Locale.ROOT).contains("instagram.")) req.addOption("--cookies", c.getAbsolutePath());
    }

    /**
     * Lists videos for the Home screen: the user's YouTube recommendations, subscriptions, watch later,
     * liked music (with the YouTube sign-in cookies), or a YouTube / YouTube Music search.
     */
    public static JSONObject feed(Context ctx, String kind, String query) throws Exception {
        init(ctx);
        if (!ready) throw new Exception("engine not ready: " + initError);
        awaitUpdate();
        String q = query == null ? "" : query.trim();
        String target;
        boolean needLogin = false;
        switch (kind) {
            case "rec": target = ":ytrec"; needLogin = true; break;
            case "subs": target = ":ytsubs"; needLogin = true; break;
            case "wl": target = ":ytwatchlater"; needLogin = true; break;
            case "liked": target = "https://music.youtube.com/playlist?list=LM"; needLogin = true; break;
            case "music": target = "https://music.youtube.com/search?q=" + java.net.URLEncoder.encode(q.isEmpty() ? "اغاني عراقية" : q, "UTF-8") + "#songs"; break;
            default: target = "ytsearch25:" + (q.isEmpty() ? "ترند" : q);
        }
        File yc = youtubeCookies(ctx);
        if (needLogin && !yc.exists()) throw new Exception("LOGIN_REQUIRED");
        YoutubeDLRequest req = new YoutubeDLRequest(target);
        req.addOption("-J");
        req.addOption("--flat-playlist");
        req.addOption("--playlist-end", "30");
        req.addOption("--no-warnings");
        if (yc.exists()) req.addOption("--cookies", yc.getAbsolutePath());
        YoutubeDLResponse res = YoutubeDL.getInstance().execute(req, null, null);
        JSONObject j = new JSONObject(res.getOut());
        JSONArray es = j.optJSONArray("entries");
        JSONArray out = new JSONArray();
        for (int i = 0; es != null && i < es.length(); i++) {
            JSONObject e = es.optJSONObject(i);
            if (e == null) continue;
            String id = e.optString("id");
            String url = firstNonEmpty(e.optString("url"), e.optString("webpage_url"));
            if (!url.startsWith("http") && !id.isEmpty()) url = "https://www.youtube.com/watch?v=" + id;
            if (url.isEmpty()) continue;
            JSONObject x = new JSONObject();
            x.put("id", id);
            x.put("url", url);
            x.put("title", firstNonEmpty(e.optString("title"), id));
            x.put("channel", firstNonEmpty(e.optString("channel"), e.optString("uploader"), e.optString("artist")));
            x.put("duration", e.optDouble("duration", 0));
            x.put("views", e.optLong("view_count", 0));
            String th = bestThumb(e);
            if (th.isEmpty() && !id.isEmpty() && url.contains("youtube")) th = "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg";
            x.put("thumbnail", th);
            out.put(x);
        }
        JSONObject r = new JSONObject();
        r.put("items", out);
        return r;
    }

    /** A direct, playable stream (mp4 with sound, up to 720p) for watching before downloading. */
    public static String streamUrl(Context ctx, String url) throws Exception {
        init(ctx);
        if (!ready) throw new Exception("engine not ready: " + initError);
        awaitUpdate();
        YoutubeDLRequest req = new YoutubeDLRequest(url);
        req.addOption("-g");
        req.addOption("--no-playlist");
        req.addOption("--no-warnings");
        req.addOption("-f", "b[ext=mp4][height<=720][vcodec!=none][acodec!=none]/b[height<=720][vcodec!=none][acodec!=none]/b");
        addCookies(ctx, req, url);
        YoutubeDLResponse res = YoutubeDL.getInstance().execute(req, null, null);
        for (String line : res.getOut().split("\n")) {
            String l = line.trim();
            if (l.startsWith("http")) return l;
        }
        throw new Exception("no stream");
    }

    /** Runs `yt-dlp -J --flat-playlist` and turns the result into what the sheet needs. */
    public static JSONObject info(Context ctx, String url) throws Exception {
        init(ctx);
        if (!ready) throw new Exception("engine not ready: " + initError);
        awaitUpdate();
        YoutubeDLRequest req = new YoutubeDLRequest(url);
        req.addOption("-J");
        req.addOption("--flat-playlist");
        req.addOption("--no-warnings");
        addCookies(ctx, req, url);
        YoutubeDLResponse res = YoutubeDL.getInstance().execute(req, null, null);
        JSONObject j = new JSONObject(res.getOut());

        JSONObject o = new JSONObject();
        o.put("url", url);
        o.put("title", firstNonEmpty(j.optString("title"), j.optString("fulltitle"), j.optString("id")));
        o.put("uploader", firstNonEmpty(j.optString("uploader"), j.optString("channel"), j.optString("uploader_id")));
        o.put("duration", j.optDouble("duration", 0));
        o.put("thumbnail", bestThumb(j));
        String extractor = firstNonEmpty(j.optString("extractor_key"), j.optString("extractor"), "generic").toLowerCase(Locale.ROOT);
        o.put("extractor", extractor);

        boolean playlist = "playlist".equals(j.optString("_type")) && j.has("entries");
        o.put("isPlaylist", playlist);
        JSONArray entries = new JSONArray();
        if (playlist) {
            JSONArray es = j.optJSONArray("entries");
            for (int i = 0; es != null && i < es.length(); i++) {
                JSONObject e = es.optJSONObject(i);
                if (e == null) continue;
                String eu = firstNonEmpty(e.optString("url"), e.optString("webpage_url"));
                if (!eu.startsWith("http") && extractor.contains("youtube")) eu = "https://www.youtube.com/watch?v=" + e.optString("id");
                JSONObject x = new JSONObject();
                x.put("id", e.optString("id", String.valueOf(i)));
                x.put("title", firstNonEmpty(e.optString("title"), "#" + (i + 1)));
                x.put("url", eu);
                x.put("duration", e.optDouble("duration", 0));
                entries.put(x);
            }
        }
        o.put("entries", entries);

        // qualities: smallest side of the frame (so vertical 1080x1920 counts as 1080p)
        TreeMap<Integer, Long> best = new TreeMap<>();
        long audioBytes = 0;
        boolean watermark = false;
        JSONArray fmts = j.optJSONArray("formats");
        for (int i = 0; fmts != null && i < fmts.length(); i++) {
            JSONObject f = fmts.optJSONObject(i);
            if (f == null) continue;
            long size = f.optLong("filesize", 0);
            if (size <= 0) size = f.optLong("filesize_approx", 0);
            String note = f.optString("format_note", "") + " " + f.optString("format", "");
            if (note.toLowerCase(Locale.ROOT).contains("watermark")) watermark = true;
            String vc = f.optString("vcodec", "none");
            int w = f.optInt("width", 0), h = f.optInt("height", 0);
            if (!"none".equals(vc) && h > 0) {
                int side = w > 0 ? Math.min(w, h) : h;
                int bucket = 0;
                for (int s : STD) if (side >= s * 0.9) { bucket = s; break; }
                if (bucket == 0) bucket = side;
                Long cur = best.get(bucket);
                if (cur == null || size > cur) best.put(bucket, size);
            } else if ("none".equals(vc) && !"none".equals(f.optString("acodec", "none"))) {
                if (size > audioBytes) audioBytes = size;
            }
        }
        JSONArray qs = new JSONArray();
        for (Integer k : best.descendingKeySet()) {
            JSONObject q = new JSONObject();
            q.put("height", k);
            q.put("bytes", best.get(k));
            qs.put(q);
        }
        o.put("qualities", qs);
        o.put("audioBytes", audioBytes);
        o.put("watermarkable", extractor.contains("tiktok") && watermark);
        return o;
    }

    static String bestThumb(JSONObject j) {
        String t = j.optString("thumbnail", "");
        if (!t.isEmpty()) return t;
        JSONArray ts = j.optJSONArray("thumbnails");
        if (ts != null && ts.length() > 0) {
            JSONObject last = ts.optJSONObject(ts.length() - 1);
            if (last != null) return last.optString("url", "");
        }
        return "";
    }

    static String firstNonEmpty(String... xs) {
        for (String x : xs) if (x != null && !x.isEmpty() && !"null".equals(x)) return x;
        return "";
    }

    /** Builds the yt-dlp request for one download item into its own temp folder. */
    public static YoutubeDLRequest request(Context ctx, JSONObject it, File dir) {
        String url = it.optString("url");
        YoutubeDLRequest req = new YoutubeDLRequest(url);
        req.addOption("--no-playlist");
        req.addOption("--no-mtime");
        req.addOption("--newline");
        req.addOption("--continue");
        req.addOption("-o", new File(dir, "%(id)s.%(ext)s").getAbsolutePath());
        addCookies(ctx, req, url);

        boolean audio = "audio".equals(it.optString("kind"));
        if (audio) {
            req.addOption("-f", "ba/b");
            req.addOption("-x");
            req.addOption("--audio-format", "mp3");
            req.addOption("--audio-quality", it.optInt("audioKbps", 192) + "K");
            // write artist / title / cover into the MP3 so music players don't show "Unknown artist"
            req.addCommands(java.util.Arrays.asList(
                    "--parse-metadata", "%(artist,creator,uploader,channel)s:%(meta_artist)s",
                    "--parse-metadata", "%(track,title)s:%(meta_title)s",
                    "--replace-in-metadata", "meta_artist", " - Topic$", "",
                    "--embed-metadata",
                    "--embed-thumbnail", "--convert-thumbnails", "jpg",
                    // YouTube thumbnails are 16:9; crop the centre to a square like a real album cover
                    "--ppa", "EmbedThumbnail+FFmpeg_o:-c:v mjpeg -vf crop=\"'if(gt(ih,iw),iw,ih)':'if(gt(iw,ih),ih,iw)'\""));
        } else {
            int h = it.optInt("height", 0);
            boolean noWm = it.optBoolean("noWatermark", false);
            String f = noWm
                    ? "bv*[format_note!*=watermark]+ba/b[format_note!*=watermark]/bv*+ba/b"
                    : "bv*+ba/b";
            req.addOption("-f", f);
            req.addOption("-S", (h > 0 ? "res:" + h + "," : "") + "vcodec:h264,acodec:m4a");
            req.addOption("--merge-output-format", "mp4");
        }
        if (it.has("start") && it.has("end") && !it.isNull("start") && !it.isNull("end")) {
            long s = it.optLong("start"), e = it.optLong("end");
            if (e > s) {
                req.addOption("--download-sections", "*" + s + "-" + e);
                req.addOption("--force-keyframes-at-cuts");
            }
        }
        return req;
    }

    private static final Pattern TOTAL = Pattern.compile("of\\s+~?\\s*([\\d.]+)\\s*([KMG]i?B)");
    private static final Pattern SPEED = Pattern.compile("at\\s+([\\d.]+\\s*[KMG]i?B/s)");

    public interface Progress { void on(float pct, long etaSec, long totalBytes, String speed); }

    /** Runs a download; throws YoutubeDL.CanceledException when stopped by pause/cancel. */
    public static void run(Context ctx, String id, JSONObject it, File dir, Progress p) throws Exception {
        init(ctx);
        if (!ready) throw new Exception("engine not ready: " + initError);
        awaitUpdate();
        YoutubeDLRequest req = request(ctx, it, dir);
        Function3<Float, Long, String, Unit> cb = (pct, eta, line) -> {
            long total = 0; String speed = "";
            if (line != null) {
                Matcher m = TOTAL.matcher(line);
                if (m.find()) total = toBytes(m.group(1), m.group(2));
                Matcher s = SPEED.matcher(line);
                if (s.find()) speed = s.group(1).replace("iB", "B");
            }
            p.on(pct == null ? 0 : pct, eta == null ? 0 : eta, total, speed);
            return Unit.INSTANCE;
        };
        YoutubeDL.getInstance().execute(req, id, cb);
    }

    static long toBytes(String num, String unit) {
        double v = Double.parseDouble(num);
        switch (unit.charAt(0)) {
            case 'K': return (long) (v * 1024);
            case 'M': return (long) (v * 1024 * 1024);
            case 'G': return (long) (v * 1024 * 1024 * 1024);
            default: return (long) v;
        }
    }

    /** Picks the finished media file in a temp folder. */
    public static File output(File dir, boolean audio) {
        File[] fs = dir.listFiles();
        File pick = null;
        if (fs == null) return null;
        for (File f : fs) {
            String n = f.getName().toLowerCase(Locale.ROOT);
            if (n.endsWith(".part") || n.endsWith(".ytdl") || n.contains(".temp") || n.endsWith(".json") || n.endsWith(".jpg") || n.endsWith(".webp")) continue;
            if (audio && !n.endsWith(".mp3")) continue;
            if (pick == null || f.length() > pick.length()) pick = f;
        }
        return pick;
    }

    public static final class Saved { public String uri; public String mime; public long size; }

    /** Copies a finished file into the gallery: Movies/DownloadTube or Music/DownloadTube. */
    public static Saved saveToGallery(Context ctx, File src, String title, boolean audio) throws Exception {
        String ext = src.getName().substring(src.getName().lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        String mime = audio ? "audio/mpeg" : ("webm".equals(ext) ? "video/webm" : "video/mp4");
        String name = safeName(title) + "." + ext;
        Saved out = new Saved();
        out.mime = mime;
        out.size = src.length();
        if (Build.VERSION.SDK_INT >= 29) {
            ContentResolver cr = ctx.getContentResolver();
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            cv.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            cv.put(MediaStore.MediaColumns.RELATIVE_PATH, (audio ? Environment.DIRECTORY_MUSIC : Environment.DIRECTORY_MOVIES) + "/DownloadTube");
            cv.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri coll = audio
                    ? MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                    : MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            Uri uri = cr.insert(coll, cv);
            if (uri == null) throw new Exception("could not create gallery entry");
            try (InputStream in = new FileInputStream(src); OutputStream os = cr.openOutputStream(uri)) {
                if (os == null) throw new Exception("could not open gallery entry");
                copy(in, os);
            }
            cv.clear();
            cv.put(MediaStore.MediaColumns.IS_PENDING, 0);
            cr.update(uri, cv, null, null);
            out.uri = uri.toString();
        } else {
            File base = Environment.getExternalStoragePublicDirectory(audio ? Environment.DIRECTORY_MUSIC : Environment.DIRECTORY_MOVIES);
            File dir = new File(base, "DownloadTube");
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
            File dst = new File(dir, name);
            int n = 1;
            while (dst.exists()) dst = new File(dir, safeName(title) + " (" + (n++) + ")." + ext);
            try (InputStream in = new FileInputStream(src); OutputStream os = new FileOutputStream(dst)) { copy(in, os); }
            MediaScannerConnection.scanFile(ctx, new String[]{dst.getAbsolutePath()}, new String[]{mime}, null);
            out.uri = Uri.fromFile(dst).toString();
        }
        return out;
    }

    static String safeName(String t) {
        String s = t == null ? "video" : t.replaceAll("[\\\\/:*?\"<>|\\n\\r\\t]", " ").trim();
        if (s.length() > 80) s = s.substring(0, 80).trim();
        return s.isEmpty() ? "video" : s;
    }

    static void copy(InputStream in, OutputStream out) throws java.io.IOException {
        byte[] buf = new byte[1 << 16]; int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
    }

    static void deleteDir(File d) {
        if (d == null || !d.exists()) return;
        File[] fs = d.listFiles();
        if (fs != null) for (File f : fs) { if (f.isDirectory()) deleteDir(f); else //noinspection ResultOfMethodCallIgnored
            f.delete(); }
        //noinspection ResultOfMethodCallIgnored
        d.delete();
    }
}
