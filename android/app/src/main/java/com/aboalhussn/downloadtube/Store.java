package com.aboalhussn.downloadtube;

import android.content.Context;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.io.ByteArrayOutputStream;
import java.io.FileInputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/** Keeps the list of downloads (as JSON) on disk and tells listeners about changes. */
public final class Store {
    public interface Listener { void onChanged(JSONObject item); }

    private static final String TAG = "DT.Store";
    private static Store instance;
    private final File file;
    private final List<JSONObject> items = new ArrayList<>();
    private final List<Listener> listeners = new CopyOnWriteArrayList<>();

    private Store(Context ctx) {
        file = new File(ctx.getFilesDir(), "downloads.json");
        load();
    }

    public static synchronized Store get(Context ctx) {
        if (instance == null) instance = new Store(ctx.getApplicationContext());
        return instance;
    }

    private void load() {
        try {
            if (!file.exists()) return;
            String txt = readAll(file);
            JSONArray arr = new JSONArray(txt);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                String st = o.optString("status");
                // anything that was running when the app died is resumable, not running
                if ("running".equals(st) || "queued".equals(st)) o.put("status", "paused");
                items.add(o);
            }
        } catch (Exception e) {
            Log.w(TAG, "load", e);
        }
    }

    static String readAll(File f) throws java.io.IOException {
        try (InputStream in = new FileInputStream(f); ByteArrayOutputStream bo = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192]; int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
            return new String(bo.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private synchronized void save() {
        try {
            JSONArray arr = new JSONArray();
            for (JSONObject o : items) arr.put(o);
            File tmp = new File(file.getPath() + ".tmp");
            try (FileOutputStream out = new FileOutputStream(tmp)) {
                out.write(arr.toString().getBytes(StandardCharsets.UTF_8));
            }
            //noinspection ResultOfMethodCallIgnored
            tmp.renameTo(file);
        } catch (Exception e) {
            Log.w(TAG, "save", e);
        }
    }

    public synchronized List<JSONObject> all() {
        return new ArrayList<>(items);
    }

    public synchronized JSONObject find(String id) {
        for (JSONObject o : items) if (id.equals(o.optString("id"))) return o;
        return null;
    }

    public void add(JSONObject item) {
        synchronized (this) { items.add(0, item); }
        save();
        fire(item);
    }

    /** Updates fields of an item; persist=false for frequent progress ticks. */
    public void update(String id, JSONObject patch, boolean persist) {
        JSONObject o;
        synchronized (this) {
            o = find(id);
            if (o == null) return;
            try {
                JSONArray names = patch.names();
                if (names != null) for (int i = 0; i < names.length(); i++) {
                    String k = names.getString(i);
                    o.put(k, patch.get(k));
                }
            } catch (JSONException ignored) { }
        }
        if (persist) save();
        fire(o);
    }

    public void remove(String id) {
        synchronized (this) {
            JSONObject o = find(id);
            if (o != null) items.remove(o);
        }
        save();
        try {
            JSONObject gone = new JSONObject();
            gone.put("id", id); gone.put("status", "failed"); gone.put("error", "canceled");
            fire(gone);
        } catch (JSONException ignored) { }
    }

    public synchronized int activeCount() {
        int n = 0;
        for (JSONObject o : items) {
            String st = o.optString("status");
            if ("running".equals(st) || "queued".equals(st)) n++;
        }
        return n;
    }

    /** Average progress of running items, or -1 when nothing runs. */
    public synchronized float runningProgress() {
        float sum = 0; int n = 0;
        for (JSONObject o : items) {
            if ("running".equals(o.optString("status"))) { sum += (float) o.optDouble("progress", 0); n++; }
        }
        return n == 0 ? -1 : sum / n;
    }

    public void addListener(Listener l) { listeners.add(l); }
    public void removeListener(Listener l) { listeners.remove(l); }

    private void fire(JSONObject o) {
        JSONObject copy;
        try { copy = new JSONObject(o.toString()); } catch (JSONException e) { copy = o; }
        for (Listener l : listeners) {
            try { l.onChanged(copy); } catch (Exception e) { Log.w(TAG, "listener", e); }
        }
    }

    public static JSONObject patch(Object... kv) {
        JSONObject p = new JSONObject();
        try {
            for (int i = 0; i + 1 < kv.length; i += 2) p.put((String) kv[i], kv[i + 1]);
        } catch (JSONException ignored) { }
        return p;
    }
}
