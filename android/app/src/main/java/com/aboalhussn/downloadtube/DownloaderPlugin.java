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
        BubbleService.setEnabled(ctx, on && can);
        JSObject r = new JSObject();
        r.put("enabled", on && can);
        r.put("needsPermission", on && !can);
        call.resolve(r);
    }

    /** The saved bubble choice (also turned off when the user drags the bubble onto the X). */
    @PluginMethod
    public void bubbleState(PluginCall call) {
        JSObject r = new JSObject();
        r.put("enabled", BubbleService.isEnabled(getContext()) && Settings.canDrawOverlays(getContext()));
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
            r.put("version", Engine.version(getContext()));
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
                String st = Engine.update(getContext());
                JSObject r = new JSObject();
                r.put("status", st.startsWith("ALREADY") ? "ALREADY_UP_TO_DATE" : st.startsWith("DONE") ? "DONE" : st);
                r.put("version", Engine.version(getContext()));
                call.resolve(r);
            } catch (Exception e) {
                call.reject(String.valueOf(e.getMessage()));
            }
        });
    }

    // ---------------- accounts (instagram, youtube) ----------------

    private static String site(PluginCall call) {
        String s = call.getString("site", "instagram");
        return "youtube".equals(s) ? "youtube" : "instagram";
    }

    @PluginMethod
    public void accountStatus(PluginCall call) {
        JSObject r = new JSObject();
        r.put("instagram", Engine.cookiesFile(getContext()).exists());
        r.put("youtube", Engine.youtubeCookies(getContext()).exists());
        call.resolve(r);
    }

    @PluginMethod
    public void accountLogin(PluginCall call) {
        startActivityForResult(call, LoginActivity.intent(getContext(), site(call)), "loginResult");
    }

    @ActivityCallback
    private void loginResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject r = new JSObject();
        r.put("loggedIn", result.getResultCode() == Activity.RESULT_OK && LoginActivity.cookieFile(getContext(), site(call)).exists());
        call.resolve(r);
    }

    @PluginMethod
    public void accountLogout(PluginCall call) {
        String site = site(call);
        //noinspection ResultOfMethodCallIgnored
        LoginActivity.cookieFile(getContext(), site).delete();
        String[] hosts = "youtube".equals(site)
                ? new String[]{"https://www.youtube.com", "https://m.youtube.com", "https://music.youtube.com", "https://accounts.google.com", "https://www.google.com"}
                : new String[]{"https://www.instagram.com"};
        CookieManager cm = CookieManager.getInstance();
        for (String h : hosts) {
            String c = cm.getCookie(h);
            if (c == null) continue;
            String host = Uri.parse(h).getHost();
            for (String part : c.split(";")) {
                int eq = part.indexOf('=');
                if (eq <= 0) continue;
                String name = part.substring(0, eq).trim();
                String dead = name + "=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/" + (name.startsWith("__Secure-") || name.startsWith("__Host-") ? "; Secure" : "");
                cm.setCookie(h, dead);
                if (!name.startsWith("__Host-")) cm.setCookie(h, dead + "; Domain=." + host.replaceFirst("^(www|m|accounts|music)\\.", ""));
            }
        }
        cm.flush();
        call.resolve();
    }

    // ---------------- home feeds + preview ----------------

    @PluginMethod
    public void feed(PluginCall call) {
        String kind = call.getString("kind", "search");
        String q = call.getString("query", "");
        bg.execute(() -> {
            try { call.resolve(toJS(Engine.feed(getContext(), kind, q))); }
            catch (Exception e) { call.reject(DownloadService.cleanError(String.valueOf(e.getMessage()))); }
        });
    }

    @PluginMethod
    public void streamUrl(PluginCall call) {
        String url = call.getString("url", "");
        bg.execute(() -> {
            try {
                JSObject r = new JSObject();
                r.put("url", Engine.streamUrl(getContext(), url));
                call.resolve(r);
            } catch (Exception e) { call.reject(DownloadService.cleanError(String.valueOf(e.getMessage()))); }
        });
    }

    // ---------------- vault ----------------

    /** Moves a finished file out of the gallery into the app's private vault folder (or back). */
    @PluginMethod
    public void vault(PluginCall call) {
        String id = call.getString("id", "");
        boolean in = Boolean.TRUE.equals(call.getBoolean("in", true));
        bg.execute(() -> {
            try {
                Store st = Store.get(getContext());
                JSONObject it = st.find(id);
                if (it == null) throw new Exception("not found");
                boolean audio = "audio".equals(it.optString("kind"));
                String uri = it.optString("fileUri");
                if (in) {
                    if (it.optBoolean("vault", false)) { call.resolve(); return; }
                    String ext = audio ? "mp3" : (it.optString("mime").contains("webm") ? "webm" : "mp4");
                    File dir = new File(getContext().getFilesDir(), "vault");
                    //noinspection ResultOfMethodCallIgnored
                    dir.mkdirs();
                    File dst = new File(dir, id + "." + ext);
                    try (java.io.InputStream is = open(uri); java.io.OutputStream os = new java.io.FileOutputStream(dst)) { Engine.copy(is, os); }
                    if (!deleteMedia(uri)) {
                        //noinspection ResultOfMethodCallIgnored
                        dst.delete();
                        call.reject("VAULT_GALLERY_DELETE");
                        return;
                    }
                    st.update(id, Store.patch("vault", true, "fileUri", Uri.fromFile(dst).toString()), true);
                } else {
                    if (!it.optBoolean("vault", false)) { call.resolve(); return; }
                    File src = new File(Uri.parse(uri).getPath());
                    Engine.Saved saved = Engine.saveToGallery(getContext(), src, it.optString("title", "video"), audio);
                    //noinspection ResultOfMethodCallIgnored
                    src.delete();
                    st.update(id, Store.patch("vault", false, "fileUri", saved.uri), true);
                }
                call.resolve();
            } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
        });
    }

    private java.io.InputStream open(String uri) throws Exception {
        if (uri.startsWith("content://")) return getContext().getContentResolver().openInputStream(Uri.parse(uri));
        return new java.io.FileInputStream(new File(Uri.parse(uri).getPath()));
    }

    private boolean deleteMedia(String uri) {
        try {
            if (uri.startsWith("content://")) return getContext().getContentResolver().delete(Uri.parse(uri), null, null) > 0;
            if (uri.startsWith("file://")) {
                File f = new File(Uri.parse(uri).getPath());
                return f.delete() || !f.exists();
            }
        } catch (Exception ignored) { }
        return false;
    }

    /** Fingerprint / face check for opening the vault. */
    @PluginMethod
    public void biometric(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                androidx.biometric.BiometricManager bm = androidx.biometric.BiometricManager.from(getContext());
                int can = bm.canAuthenticate(androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK);
                if (can != androidx.biometric.BiometricManager.BIOMETRIC_SUCCESS) { JSObject r = new JSObject(); r.put("ok", false); r.put("available", false); call.resolve(r); return; }
                androidx.biometric.BiometricPrompt p = new androidx.biometric.BiometricPrompt(
                        (androidx.fragment.app.FragmentActivity) getActivity(),
                        androidx.core.content.ContextCompat.getMainExecutor(getContext()),
                        new androidx.biometric.BiometricPrompt.AuthenticationCallback() {
                            @Override public void onAuthenticationSucceeded(androidx.biometric.BiometricPrompt.AuthenticationResult result) {
                                JSObject r = new JSObject(); r.put("ok", true); r.put("available", true); call.resolve(r);
                            }
                            @Override public void onAuthenticationError(int code, CharSequence msg) {
                                JSObject r = new JSObject(); r.put("ok", false); r.put("available", true); call.resolve(r);
                            }
                        });
                androidx.biometric.BiometricPrompt.PromptInfo info = new androidx.biometric.BiometricPrompt.PromptInfo.Builder()
                        .setTitle(call.getString("title", "الخزنة"))
                        .setNegativeButtonText(call.getString("cancel", "الرمز"))
                        .setAllowedAuthenticators(androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK)
                        .build();
                p.authenticate(info);
            } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
        });
    }
}
