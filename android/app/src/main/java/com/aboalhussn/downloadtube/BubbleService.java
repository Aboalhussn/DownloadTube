package com.aboalhussn.downloadtube;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONObject;

/**
 * The floating bubble over other apps. Tap opens the download sheet; drag it onto the round X at the
 * bottom to close it. It hides itself while DownloadTube is on screen, and the on/off choice is saved,
 * so closing it with the X really turns it off until the user switches it on again.
 */
public class BubbleService extends Service implements Store.Listener {
    private static final int FG_ID = 1002;
    private static final String CH = "bubble";
    private static final String PREFS = "app";
    private static final String K_ON = "bubbleOn";
    private static volatile boolean running = false;
    private static volatile boolean appVisible = false;
    private static BubbleService self;

    private WindowManager wm;
    private BubbleView bubble;
    private CloseTarget close;
    private WindowManager.LayoutParams lp, closeLp;
    private final Handler main = new Handler(Looper.getMainLooper());
    private int sizePx, screenW, screenH;

    public static boolean isRunning() { return running; }

    /** The saved on/off choice (default on once the user allowed overlays). */
    public static boolean isEnabled(Context ctx) {
        return ctx.getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean(K_ON, true);
    }

    public static void setEnabled(Context ctx, boolean on) {
        ctx.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean(K_ON, on).apply();
        if (on) start(ctx); else stop(ctx);
    }

    public static void start(Context ctx) {
        if (!Settings.canDrawOverlays(ctx) || !isEnabled(ctx) || running) return;
        ContextCompat.startForegroundService(ctx, new Intent(ctx, BubbleService.class));
    }

    public static void stop(Context ctx) { ctx.stopService(new Intent(ctx, BubbleService.class)); }

    /** Called by MainActivity: the bubble is not needed while the app itself is open. */
    public static void appVisible(boolean visible) {
        appVisible = visible;
        BubbleService s = self;
        if (s != null) s.main.post(s::applyVisibility);
    }

    private void applyVisibility() {
        if (bubble != null) bubble.setVisibility(appVisible ? View.GONE : View.VISIBLE);
        if (appVisible) showClose(false);
    }

    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        self = this;
        foreground();
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        measureScreen();
        sizePx = dp(60);
        addBubble();
        applyVisibility();
        Store.get(this).addListener(this);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        return START_NOT_STICKY;
    }

    private void measureScreen() {
        DisplayMetrics dm = getResources().getDisplayMetrics();
        screenW = dm.widthPixels;
        screenH = dm.heightPixels;
    }

    private void foreground() {
        if (Build.VERSION.SDK_INT >= 26) {
            android.app.NotificationChannel c = new android.app.NotificationChannel(CH, "Bubble", android.app.NotificationManager.IMPORTANCE_MIN);
            ((android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(c);
        }
        boolean ar = getResources().getConfiguration().getLocales().get(0).getLanguage().equals("ar");
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Notification n = new NotificationCompat.Builder(this, CH)
                .setSmallIcon(R.drawable.ic_stat_download)
                .setContentTitle("DownloadTube")
                .setContentText(ar ? "الفقاعة العائمة شغالة" : "Floating bubble is on")
                .setOngoing(true).setSilent(true).setPriority(NotificationCompat.PRIORITY_MIN)
                .setContentIntent(PendingIntent.getActivity(this, 7, open, PendingIntent.FLAG_IMMUTABLE))
                .build();
        int type = Build.VERSION.SDK_INT >= 34 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE : 0;
        try {
            ServiceCompat.startForeground(this, FG_ID, n, type);
        } catch (Exception e) {
            // Android 12+/15 refuse a foreground start from the background; the bubble comes back next time the app opens
            running = false;
            stopSelf();
        }
    }

    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private int overlayType() {
        return Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE;
    }

    @SuppressLint("ClickableViewAccessibility")
    private void addBubble() {
        bubble = new BubbleView(this);
        bubble.setContentDescription("DownloadTube");
        lp = new WindowManager.LayoutParams(sizePx + dp(8), sizePx + dp(8), overlayType(),
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.START;
        SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
        lp.x = sp.getBoolean("bubbleLeft", false) ? -dp(4) : screenW - sizePx - dp(4);
        lp.y = (int) (screenH * sp.getFloat("bubbleY", 0.38f));

        final float[] down = new float[4];
        final boolean[] moved = {false};
        final boolean[] over = {false};
        bubble.setOnTouchListener((v, e) -> {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    down[0] = e.getRawX(); down[1] = e.getRawY(); down[2] = lp.x; down[3] = lp.y;
                    moved[0] = false; over[0] = false;
                    return true;
                case MotionEvent.ACTION_MOVE: {
                    float dx = e.getRawX() - down[0], dy = e.getRawY() - down[1];
                    if (!moved[0] && Math.hypot(dx, dy) > dp(8)) { moved[0] = true; showClose(true); }
                    if (moved[0]) {
                        boolean o = overClose(e);
                        if (o != over[0]) {
                            over[0] = o;
                            if (close != null) close.setHot(o);
                            if (o) v.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS);
                        }
                        if (o && closeLp != null) {
                            // stick to the centre of the X so the user sees it will close
                            lp.x = screenW / 2 - lp.width / 2;
                            lp.y = screenH - closeCenterFromBottom() - lp.height / 2;
                        } else {
                            lp.x = (int) (down[2] + dx); lp.y = (int) (down[3] + dy);
                        }
                        safeUpdate(bubble, lp);
                    }
                    return true;
                }
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    if (!moved[0]) { if (e.getActionMasked() == MotionEvent.ACTION_UP) openSheet(); return true; }
                    showClose(false);
                    if (over[0]) {
                        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean(K_ON, false).apply();
                        DownloaderPlugin.emitBubbleClosed();
                        stopSelf();
                        return true;
                    }
                    snap();
                    return true;
            }
            return false;
        });
        wm.addView(bubble, lp);
    }

    private int closeCenterFromBottom() { return dp(78) + dp(44); }

    private boolean overClose(MotionEvent e) {
        float cx = screenW / 2f, cy = screenH - closeCenterFromBottom();
        return Math.hypot(e.getRawX() - cx, e.getRawY() - cy) < dp(64);
    }

    private void showClose(boolean show) {
        if (show && close == null) {
            close = new CloseTarget(this);
            closeLp = new WindowManager.LayoutParams(dp(88), dp(88), overlayType(),
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                            | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                    PixelFormat.TRANSLUCENT);
            closeLp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
            closeLp.y = dp(78);
            wm.addView(close, closeLp);
            close.setAlpha(0f);
            close.animate().alpha(1f).setDuration(150).start();
        } else if (!show && close != null) {
            try { wm.removeView(close); } catch (Exception ignored) { }
            close = null;
            closeLp = null;
        }
    }

    private void safeUpdate(View v, WindowManager.LayoutParams p) {
        try { wm.updateViewLayout(v, p); } catch (Exception ignored) { }
    }

    private void snap() {
        boolean left = lp.x + lp.width / 2 < screenW / 2;
        int target = left ? -dp(4) : screenW - sizePx - dp(4);
        lp.y = Math.max(dp(40), Math.min(screenH - sizePx - dp(120), lp.y));
        getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                .putBoolean("bubbleLeft", left).putFloat("bubbleY", lp.y / (float) Math.max(1, screenH)).apply();
        final int start = lp.x;
        final long t0 = System.currentTimeMillis();
        main.post(new Runnable() {
            @Override public void run() {
                float k = Math.min(1f, (System.currentTimeMillis() - t0) / 180f);
                lp.x = (int) (start + (target - start) * (1 - Math.pow(1 - k, 3)));
                safeUpdate(bubble, lp);
                if (k < 1f) main.postDelayed(this, 16);
            }
        });
    }

    /** Rotation: keep the bubble on the same side and at the same relative height, inside the screen. */
    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        float relY = lp.y / (float) Math.max(1, screenH);
        boolean left = lp.x + lp.width / 2 < screenW / 2;
        measureScreen();
        showClose(false);
        lp.y = Math.max(dp(24), Math.min(screenH - sizePx - dp(60), (int) (relY * screenH)));
        lp.x = left ? -dp(4) : screenW - sizePx - dp(4);
        safeUpdate(bubble, lp);
    }

    private void openSheet() {
        Intent i = new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
                .putExtra(MainActivity.EXTRA_FROM_BUBBLE, true);
        startActivity(i);
    }

    @Override
    public void onChanged(JSONObject item) {
        float p = Store.get(this).runningProgress();
        main.post(() -> { if (bubble != null) bubble.setProgress(p); });
    }

    @Override
    public void onDestroy() {
        running = false;
        if (self == this) self = null;
        Store.get(this).removeListener(this);
        try { if (bubble != null) wm.removeView(bubble); } catch (Exception ignored) { }
        showClose(false);
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    /** Logo + a white progress ring while something downloads. */
    static class BubbleView extends View {
        private final Drawable logo;
        private final Paint ring = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint track = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint shadow = new Paint(Paint.ANTI_ALIAS_FLAG);
        private float progress = -1;

        BubbleView(Context c) {
            super(c);
            logo = ContextCompat.getDrawable(c, R.drawable.ic_bubble_logo);
            float d = c.getResources().getDisplayMetrics().density;
            ring.setStyle(Paint.Style.STROKE); ring.setStrokeWidth(3.5f * d); ring.setColor(Color.WHITE); ring.setStrokeCap(Paint.Cap.ROUND);
            track.setStyle(Paint.Style.STROKE); track.setStrokeWidth(3.5f * d); track.setColor(Color.argb(90, 255, 255, 255));
            shadow.setColor(Color.argb(70, 29, 92, 245));
        }

        void setProgress(float p) { progress = p; invalidate(); }

        @Override protected void onDraw(Canvas c) {
            float w = getWidth(), h = getHeight(), pad = getResources().getDisplayMetrics().density * 4;
            c.drawCircle(w / 2, h / 2 + pad / 2, w / 2 - pad / 2, shadow);
            if (logo != null) { logo.setBounds((int) pad, (int) pad, (int) (w - pad), (int) (h - pad)); logo.draw(c); }
            if (progress >= 0) {
                RectF r = new RectF(pad * 1.6f, pad * 1.6f, w - pad * 1.6f, h - pad * 1.6f);
                c.drawOval(r, track);
                c.drawArc(r, -90, 360 * Math.max(0.02f, progress / 100f), false, ring);
            }
        }
    }

    /**
     * Round close target. Everything is drawn inside the view bounds (the view is bigger than the circle),
     * so nothing is cut off at the edges. Turns red and grows when the bubble is over it.
     */
    static class CloseTarget extends View {
        private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint ringP = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint xP = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint shadowP = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final float d;
        private boolean hot = false;
        private float k = 0f; // 0 normal → 1 hot

        CloseTarget(Context c) {
            super(c);
            d = c.getResources().getDisplayMetrics().density;
            ringP.setStyle(Paint.Style.STROKE);
            ringP.setStrokeWidth(2f * d);
            ringP.setColor(Color.argb(230, 255, 255, 255));
            xP.setStyle(Paint.Style.STROKE);
            xP.setStrokeWidth(2.6f * d);
            xP.setStrokeCap(Paint.Cap.ROUND);
            xP.setColor(Color.WHITE);
            shadowP.setColor(Color.argb(60, 0, 0, 0));
            setContentDescription("Close bubble");
        }

        void setHot(boolean h) {
            if (h == hot) return;
            hot = h;
            final float from = k, to = h ? 1f : 0f;
            final long t0 = System.currentTimeMillis();
            post(new Runnable() {
                @Override public void run() {
                    float t = Math.min(1f, (System.currentTimeMillis() - t0) / 140f);
                    k = from + (to - from) * t;
                    invalidate();
                    if (t < 1f) postDelayed(this, 16);
                }
            });
        }

        @Override protected void onDraw(Canvas c) {
            float cx = getWidth() / 2f, cy = getHeight() / 2f;
            float r = (32f + 8f * k) * d; // 64 dp → 80 dp, still inside the 88 dp view
            int a = 209 + (int) (46 * k);
            int rr = (int) (15 + (255 - 15) * k), gg = (int) (27 + (69 - 27) * k), bb = (int) (58 + (58 - 58) * k);
            fill.setColor(Color.argb(a, rr, gg, bb));
            c.drawCircle(cx, cy + 2 * d, r, shadowP);
            c.drawCircle(cx, cy, r, fill);
            if (k < 0.99f) {
                ringP.setAlpha((int) (230 * (1 - k)));
                c.drawCircle(cx, cy, r - ringP.getStrokeWidth() / 2f - 0.5f * d, ringP);
            }
            float s = (9f + 2f * k) * d;
            c.drawLine(cx - s, cy - s, cx + s, cy + s, xP);
            c.drawLine(cx + s, cy - s, cx - s, cy + s, xP);
        }
    }
}
