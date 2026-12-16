package com.aboalhussn.downloadtube;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

import com.yausername.youtubedl_android.YoutubeDL;

import org.json.JSONObject;

import java.io.File;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/** Runs downloads in the background with a progress notification, then saves them to the gallery. */
public class DownloadService extends Service {
    private static final String TAG = "DT.Service";
    public static final String ACTION_RUN = "run";
    public static final String ACTION_PAUSE = "pause";
    public static final String ACTION_CANCEL = "cancel";
    public static final String EXTRA_ID = "id";
    static final String CH_PROGRESS = "downloads";
    static final String CH_DONE = "done";
    private static final int FG_ID = 1001;

    private final ExecutorService pool = Executors.newFixedThreadPool(2);
    private final Map<String, Future<?>> jobs = new ConcurrentHashMap<>();
    private final Map<String, String> stopReason = new ConcurrentHashMap<>();
    private final Map<String, Long> lastTick = new ConcurrentHashMap<>();
    private NotificationManager nm;
    private Store store;

    public static void run(Context ctx, String id) { send(ctx, ACTION_RUN, id); }
    public static void pause(Context ctx, String id) { send(ctx, ACTION_PAUSE, id); }
    public static void cancel(Context ctx, String id) { send(ctx, ACTION_CANCEL, id); }

    private static void send(Context ctx, String action, String id) {
        Intent i = new Intent(ctx, DownloadService.class).setAction(action).putExtra(EXTRA_ID, id);
        if (ACTION_RUN.equals(action)) ContextCompat.startForegroundService(ctx, i);
        else ctx.startService(i);
    }

    @Override
    public void onCreate() {
        super.onCreate();
        nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        store = Store.get(this);
        channels(this);
    }

    static void channels(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager m = (NotificationManager) ctx.getSystemService(NOTIFICATION_SERVICE);
        boolean ar = ctx.getResources().getConfiguration().getLocales().get(0).getLanguage().equals("ar");
        NotificationChannel p = new NotificationChannel(CH_PROGRESS, ar ? "التنزيلات الجارية" : "Running downloads", NotificationManager.IMPORTANCE_LOW);
        NotificationChannel d = new NotificationChannel(CH_DONE, ar ? "التنزيلات المكتملة" : "Finished downloads", NotificationManager.IMPORTANCE_DEFAULT);
        m.createNotificationChannel(p);
        m.createNotificationChannel(d);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        goForeground();
        if (intent == null) { stopIfIdle(); return START_NOT_STICKY; }
        String id = intent.getStringExtra(EXTRA_ID);
        String action = intent.getAction();
        if (id == null) { stopIfIdle(); return START_NOT_STICKY; }
        if (ACTION_RUN.equals(action)) start(id);
        else if (ACTION_PAUSE.equals(action)) stop(id, "paused");
        else if (ACTION_CANCEL.equals(action)) stop(id, "canceled");
        return START_NOT_STICKY;
    }

    private void goForeground() {
        Notification n = new NotificationCompat.Builder(this, CH_PROGRESS)
                .setSmallIcon(R.drawable.ic_stat_download)
                .setContentTitle("DownloadTube")
                .setContentText(isAr() ? "دنزّل…" : "Downloading…")
                .setOngoing(true).setSilent(true)
                .setContentIntent(openApp(null))
                .build();
        int type = Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC : 0;
        ServiceCompat.startForeground(this, FG_ID, n, type);
    }

    private boolean isAr() {
        return getResources().getConfiguration().getLocales().get(0).getLanguage().equals("ar");
    }

    private PendingIntent openApp(String openId) {
        Intent i = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (openId != null) i.putExtra(MainActivity.EXTRA_OPEN_ID, openId);
        int code = openId == null ? 0 : openId.hashCode();
        return PendingIntent.getActivity(this, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private void start(String id) {
        if (jobs.containsKey(id)) return;
        JSONObject it = store.find(id);
        if (it == null) { stopIfIdle(); return; }
        stopReason.remove(id);
        store.update(id, Store.patch("status", "queued", "error", ""), true);
        jobs.put(id, pool.submit(() -> work(id)));
    }

    private void stop(String id, String reason) {
        stopReason.put(id, reason);
        YoutubeDL.getInstance().destroyProcessById(id);
        Future<?> f = jobs.get(id);
        if (f == null) finishStop(id, reason); // not running: apply immediately
        else if (!f.isDone() && f.cancel(false)) { jobs.remove(id); finishStop(id, reason); stopIfIdle(); }
    }

    private void finishStop(String id, String reason) {
        nm.cancel(id.hashCode());
        if ("canceled".equals(reason)) {
            Engine.deleteDir(tmpDir(id));
            JSONObject it = store.find(id);
            store.remove(id);
            if (it != null) {
                try { it.put("status", "failed"); it.put("error", "canceled"); } catch (Exception ignored) { }
                DownloaderPlugin.emitChanged(it);
            }
        } else {
            store.update(id, Store.patch("status", "paused", "speed", ""), true);
        }
        stopIfIdle();
    }

    private File tmpDir(String id) {
        File d = new File(getCacheDir(), "dl/" + id);
        //noinspection ResultOfMethodCallIgnored
        d.mkdirs();
        return d;
    }

    private void work(String id) {
        JSONObject it = store.find(id);
        if (it == null) { jobs.remove(id); stopIfIdle(); return; }
        String title = it.optString("title", "video");
        boolean audio = "audio".equals(it.optString("kind"));
        File dir = tmpDir(id);
        store.update(id, Store.patch("status", "running"), true);
        notifyProgress(id, title, 0, "");
        try {
            Engine.run(this, id, it, dir, (pct, eta, total, speed) -> {
                long now = System.currentTimeMillis();
                Long last = lastTick.get(id);
                if (last != null && now - last < 400 && pct < 100) return;
                lastTick.put(id, now);
                JSONObject p = Store.patch("progress", Math.max(0, Math.min(100, pct)), "eta", eta > 0 ? eta + "s" : "", "speed", speed);
                try {
                    if (total > 0) { p.put("totalBytes", total); p.put("doneBytes", (long) (total * pct / 100.0)); }
                } catch (Exception ignored) { }
                store.update(id, p, false);
                notifyProgress(id, title, (int) pct, speed);
            });
            File out = Engine.output(dir, audio);
            if (out == null) throw new Exception(isAr() ? "ما لقينا الملف بعد التنزيل" : "No output file was produced");
            store.update(id, Store.patch("progress", 100, "speed", isAr() ? "دنحفظ بالاستوديو…" : "Saving to gallery…"), false);
            Engine.Saved saved = Engine.saveToGallery(this, out, title, audio);
            Engine.deleteDir(dir);
            store.update(id, Store.patch("status", "done", "progress", 100, "fileUri", saved.uri, "mime", saved.mime,
                    "totalBytes", saved.size, "doneBytes", saved.size, "speed", "", "eta", ""), true);
            notifyDone(id, title, true, null);
        } catch (YoutubeDL.CanceledException | InterruptedException e) {
            String why = stopReason.get(id);
            jobs.remove(id);
            finishStop(id, why == null ? "paused" : why);
            return;
        } catch (Exception e) {
            String why = stopReason.get(id);
            if (why != null) { jobs.remove(id); finishStop(id, why); return; }
            logLong(TAG, "download failed " + id + " " + it.optString("url") + " " + e.getClass().getName(), String.valueOf(e.getMessage()));
            String msg = cleanError(String.valueOf(e.getMessage()));
            store.update(id, Store.patch("status", "failed", "error", msg, "speed", ""), true);
            notifyDone(id, title, false, msg);
        }
        jobs.remove(id);
        lastTick.remove(id);
        stopIfIdle();
    }

    private static final java.util.regex.Pattern FFMPEG_CODE = java.util.regex.Pattern.compile("ffmpeg exited with code (-?\\d+)", java.util.regex.Pattern.CASE_INSENSITIVE);
    private static final java.util.regex.Pattern FFMPEG_MAIN = java.util.regex.Pattern.compile(
            "(server returned|http error|forbidden|invalid data|conversion failed|error while (decoding|encoding|processing)|no such file)", java.util.regex.Pattern.CASE_INSENSITIVE);
    private static final java.util.regex.Pattern FFMPEG_DETAIL = java.util.regex.Pattern.compile(
            "(server returned|http error|error opening|invalid data|conversion failed|error while|no such file|"
                    + "could not|unable to|not supported|forbidden|failed to|error number|timed out|connection)", java.util.regex.Pattern.CASE_INSENSITIVE);

    /** Turns yt-dlp's stderr into one line for the user; for ffmpeg failures keeps ffmpeg's own reason. */
    static String cleanError(String m) {
        String[] lines = m.split("\n");
        String err = null;
        int at = -1;
        for (int i = lines.length - 1; i >= 0; i--) {
            String l = lines[i].trim();
            if (l.startsWith("ERROR:")) { err = l.substring(6).trim(); at = i; break; }
        }
        if (err == null) {
            String last = "";
            for (int i = lines.length - 1; i >= 0 && last.isEmpty(); i--) last = lines[i].trim();
            err = last.isEmpty() ? m.trim() : last;
            at = lines.length;
        }
        java.util.regex.Matcher fc = FFMPEG_CODE.matcher(err);
        if (fc.find()) {
            String detail = null;
            for (java.util.regex.Pattern p : new java.util.regex.Pattern[]{FFMPEG_MAIN, FFMPEG_DETAIL}) {
                for (int i = at - 1; i >= 0 && detail == null; i--) {
                    String l = lines[i].trim();
                    if (l.isEmpty() || l.startsWith("[download]") || l.startsWith("WARNING:") || l.startsWith("frame=") || l.startsWith("size=")) continue;
                    if (p.matcher(l).find()) detail = l.replaceAll("^\\[[^\\]]*@ ?0x[0-9a-f]+\\] ?", "");
                }
            }
            String code = fc.group(1);
            String hint = "8".equals(code) ? "HTTP 403 Forbidden" : "-5".equals(code) || "251".equals(code) ? "I/O error" : null;
            if (detail != null) err = err + ": " + detail;
            else if (hint != null) err = err + " (" + hint + ")";
        }
        return err.length() > 300 ? err.substring(0, 300) : err;
    }

    /** Logcat cuts lines at ~4 KB; log long yt-dlp output in pieces so nothing is lost. */
    static void logLong(String tag, String head, String msg) {
        Log.e(tag, head);
        if (msg == null) return;
        for (int i = 0; i < msg.length(); i += 3000) Log.e(tag, msg.substring(i, Math.min(msg.length(), i + 3000)));
    }

    private void notifyProgress(String id, String title, int pct, String speed) {
        Notification n = new NotificationCompat.Builder(this, CH_PROGRESS)
                .setSmallIcon(R.drawable.ic_stat_download)
                .setContentTitle(title)
                .setContentText(pct + "%" + (speed.isEmpty() ? "" : " · " + speed))
                .setProgress(100, pct, pct <= 0)
                .setOngoing(true).setSilent(true).setOnlyAlertOnce(true)
                .setContentIntent(openApp(null))
                .build();
        nm.notify(id.hashCode(), n);
    }

    private void notifyDone(String id, String title, boolean ok, String err) {
        nm.cancel(id.hashCode());
        Notification n = new NotificationCompat.Builder(this, CH_DONE)
                .setSmallIcon(R.drawable.ic_stat_download)
                .setContentTitle(ok ? (isAr() ? "خلص التنزيل" : "Download finished") : (isAr() ? "فشل التنزيل" : "Download failed"))
                .setContentText(ok ? title : (title + " · " + err))
                .setAutoCancel(true)
                .setContentIntent(openApp(ok ? id : null))
                .build();
        nm.notify(("done" + id).hashCode(), n);
    }

    private void stopIfIdle() {
        if (jobs.isEmpty()) {
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
            stopSelf();
        }
    }

    /**
     * Android 15+: a dataSync foreground service may run 6 h per day; after that the system calls this and
     * crashes the app if the service keeps running. Pause everything (resumable later) and stop.
     */
    @Override
    public void onTimeout(int startId, int fgsType) {
        Log.w(TAG, "foreground time limit reached, pausing downloads");
        for (String id : new java.util.ArrayList<>(jobs.keySet())) stop(id, "paused");
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public void onDestroy() {
        pool.shutdownNow();
        super.onDestroy();
    }
}
