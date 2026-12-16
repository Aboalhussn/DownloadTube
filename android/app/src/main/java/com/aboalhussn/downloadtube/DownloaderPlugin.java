package com.aboalhussn.downloadtube;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.CookieManager;

import androidx.activity.result.ActivityResult;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.yausername.youtubedl_android.YoutubeDL;

import org.json.JSONObject;

import java.io.File;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(
        name = "Downloader",
        permissions = {
                @Permission(alias = "notifications", strings = {Manifest.permission.POST_NOTIFICATIONS}),
                @Permission(alias = "storage", strings = {Manifest.permission.WRITE_EXTERNAL_STORAGE})
        }
)
public class DownloaderPlugin extends Plugin implements Store.Listener {
    private static DownloaderPlugin instance;
    private static JSObject pendingIncoming;
    private final ExecutorService bg = Executors.newCachedThreadPool();

    @Override
    public void load() {
        instance = this;
        Store.get(getContext()).addListener(this);
        bg.execute(() -> Engine.init(getContext()));
    }

    @Override
    protected void handleOnDestroy() {
        Store.get(getContext()).removeListener(this);
        if (instance == this) instance = null;
    }

    @Override
    public void onChanged(JSONObject item) {
        notifyListeners("changed", toJS(item));
    }

    static void emitChanged(JSONObject item) {
        DownloaderPlugin p = instance;
        if (p != null) p.notifyListeners("changed", toJS(item));
    }

    static void emitBubbleClosed() {
        DownloaderPlugin p = instance;
        if (p != null) p.notifyListeners("bubbleClosed", new JSObject());
    }

    /** Called by MainActivity for shared links, bubble taps and notification taps. */
    static void incoming(String url, String source, String openId) {
        JSObject o = new JSObject();
        o.put("url", url == null ? "" : url);
        o.put("source", source);
        if (openId != null) o.put("openId", openId);
        DownloaderPlugin p = instance;
        if (p != null && p.hasListeners("incoming")) p.notifyListeners("incoming", o);
        else pendingIncoming = o;
    }

    private static JSObject toJS(JSONObject o) {
        try { return new JSObject(o.toString()); } catch (Exception e) { return new JSObject(); }
    }

    // ---------------- info + downloads ----------------

    @PluginMethod
    public void getInfo(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || url.isEmpty()) { call.reject("no url"); return; }
        bg.execute(() -> {
            try {
                call.resolve(toJS(Engine.info(getContext(), url)));
            } catch (Exception e) {
                call.reject(DownloadService.cleanError(String.valueOf(e.getMessage())));
            }
        });
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29 && getPermissionState("storage") != PermissionState.GRANTED) {
            requestPermissionForAlias("storage", call, "storageThenStart");
            return;
        }
        doStart(call);
    }

    @PermissionCallback
    private void storageThenStart(PluginCall call) {
        if (getPermissionState("storage") != PermissionState.GRANTED) { call.reject("storage permission denied"); return; }
        doStart(call);
    }

    private void doStart(PluginCall call) {
        try {
            String id = enqueue(getContext(), new JSONObject(call.getData().toString()));
            JSObject r = new JSObject();
            r.put("id", id);
            call.resolve(r);
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()));
        }
    }

    /** Adds a new download item to the store and starts the download service. Returns the item id. */
    public static String enqueue(Context ctx, JSONObject it) throws Exception {
        String id = UUID.randomUUID().toString().substring(0, 12);
        it.put("id", id);
        it.put("status", "queued");
        it.put("progress", 0);
        it.put("speed", "");
        it.put("eta", "");
        it.put("totalBytes", 0);
        it.put("doneBytes", 0);
        it.put("fileUri", "");
        it.put("mime", "audio".equals(it.optString("kind")) ? "audio/mpeg" : "video/mp4");
        it.put("error", "");
        it.put("createdAt", System.currentTimeMillis());
        Store.get(ctx).add(it);
        DownloadService.run(ctx, id);
        return id;
    }

    @PluginMethod
    public void pause(PluginCall call) { DownloadService.pause(getContext(), call.getString("id")); call.resolve(); }

    @PluginMethod
    public void resume(PluginCall call) { DownloadService.run(getContext(), call.getString("id")); call.resolve(); }

    @PluginMethod
    public void cancel(PluginCall call) { DownloadService.cancel(getContext(), call.getString("id")); call.resolve(); }

    @PluginMethod
    public void remove(PluginCall call) {
        String id = call.getString("id");
        boolean del = Boolean.TRUE.equals(call.getBoolean("deleteFile", true));
        JSONObject it = Store.get(getContext()).find(id);
        if (it != null && del) {
            String uri = it.optString("fileUri");
            try {
                if (uri.startsWith("content://")) getContext().getContentResolver().delete(Uri.parse(uri), null, null);
                else if (uri.startsWith("file://")) //noinspection ResultOfMethodCallIgnored
                    new File(Uri.parse(uri).getPath()).delete();
            } catch (Exception ignored) { }
        }
        Store.get(getContext()).remove(id);
        call.resolve();
    }

    @PluginMethod
    public void list(PluginCall call) {
        List<JSONObject> all = Store.get(getContext()).all();
        JSArray arr = new JSArray();
        for (JSONObject o : all) arr.put(toJS(o));
        JSObject r = new JSObject();
        r.put("items", arr);
        call.resolve(r);
    }

    private Uri shareUri(JSONObject it) {
        String uri = it.optString("fileUri");
        if (uri.startsWith("file://")) {
            return FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", new File(Uri.parse(uri).getPath()));
        }
        return Uri.parse(uri);
    }

    @PluginMethod
    public void share(PluginCall call) {
        JSONObject it = Store.get(getContext()).find(call.getString("id", ""));
        if (it == null || it.optString("fileUri").isEmpty()) { call.reject("not found"); return; }
        Intent send = new Intent(Intent.ACTION_SEND)
                .setType(it.optString("mime", "video/mp4"))
                .putExtra(Intent.EXTRA_STREAM, shareUri(it))
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        getActivity().startActivity(Intent.createChooser(send, it.optString("title")));
        call.resolve();
    }

    @PluginMethod
    public void openInGallery(PluginCall call) {
        JSONObject it = Store.get(getContext()).find(call.getString("id", ""));
        if (it == null || it.optString("fileUri").isEmpty()) { call.reject("not found"); return; }
        Intent view = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(shareUri(it), it.optString("mime", "video/mp4"))
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try { getActivity().startActivity(view); call.resolve(); } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    @PluginMethod
    public void consumeIncoming(PluginCall call) {
        JSObject r = new JSObject();
        if (pendingIncoming != null) { r.put("incoming", pendingIncoming); pendingIncoming = null; }
        call.resolve(r);
    }

    // ---------------- bubble + permissions ----------------

    @PluginMethod
    public void setBubble(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        Context ctx = getContext();
        boolean can = Settings.canDrawOverlays(ctx);
        if (on && can) { if (!BubbleService.isRunning()) BubbleService.start(ctx); }
        else BubbleService.stop(ctx);
        JSObject r = new JSObject();
        r.put("enabled", on && can);
        r.put("needsPermission", on && !can);
        call.resolve(r);
    }

    private JSObject perms() {
        JSObject r = new JSObject();
        r.put("overlay", Settings.canDrawOverlays(getContext()));
        r.put("notifications", NotificationManagerCompat.from(getContext()).areNotificationsEnabled()
                && (Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED));
        return r;
    }

    @PluginMethod
    public void permissions(PluginCall call) { call.resolve(perms()); }

    @PluginMethod
    public void requestOverlay(PluginCall call) {
        if (Settings.canDrawOverlays(getContext())) { call.resolve(perms()); return; }
        Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getContext().getPackageName()));
        startActivityForResult(call, i, "overlayResult");
    }

    @ActivityCallback
    private void overlayResult(PluginCall call, ActivityResult result) {
        if (call != null) call.resolve(perms());
    }

    @PluginMethod
    public void requestNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notifResult");
        } else if (!NotificationManagerCompat.from(getContext()).areNotificationsEnabled()) {
            Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
            startActivityForResult(call, i, "notifSettingsResult");
        } else call.resolve(perms());
    }

    @PermissionCallback
    private void notifResult(PluginCall call) { call.resolve(perms()); }

    @ActivityCallback
    private void notifSettingsResult(PluginCall call, ActivityResult result) { if (call != null) call.resolve(perms()); }

    // ---------------- engine ----------------

    @PluginMethod
    public void engineVersion(PluginCall call) {
        bg.execute(() -> {
            Engine.init(getContext());
            JSObject r = new JSObject();
            String v = YoutubeDL.getInstance().versionName(getContext());
            if (v == null) v = YoutubeDL.getInstance().version(getContext());
            r.put("version", v == null ? "" : v);
            r.put("ready", Engine.isReady());
            call.resolve(r);
        });
    }

    @PluginMethod
    public void updateEngine(PluginCall call) {
        bg.execute(() -> {
            try {
                Engine.init(getContext());
                Engine.awaitUpdate();
                YoutubeDL.UpdateStatus st = YoutubeDL.getInstance().updateYoutubeDL(getContext(), YoutubeDL.UpdateChannel._STABLE);
                Engine.markUpdated(getContext());
                JSObject r = new JSObject();
                r.put("status", st == null ? "UNKNOWN" : st.name());
                String v = YoutubeDL.getInstance().versionName(getContext());
                r.put("version", v == null ? "" : v);
                call.resolve(r);
            } catch (Exception e) {
                call.reject(String.valueOf(e.getMessage()));
            }
        });
    }

    // ---------------- instagram ----------------

    @PluginMethod
    public void instagramStatus(PluginCall call) {
        JSObject r = new JSObject();
        r.put("loggedIn", Engine.cookiesFile(getContext()).exists());
        call.resolve(r);
    }

    @PluginMethod
    public void instagramLogin(PluginCall call) {
        startActivityForResult(call, new Intent(getContext(), InstagramLoginActivity.class), "instaResult");
    }

    @ActivityCallback
    private void instaResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject r = new JSObject();
        r.put("loggedIn", result.getResultCode() == Activity.RESULT_OK && Engine.cookiesFile(getContext()).exists());
        call.resolve(r);
    }

    @PluginMethod
    public void instagramLogout(PluginCall call) {
        //noinspection ResultOfMethodCallIgnored
        Engine.cookiesFile(getContext()).delete();
        CookieManager.getInstance().removeAllCookies(null);
        call.resolve();
    }
}
