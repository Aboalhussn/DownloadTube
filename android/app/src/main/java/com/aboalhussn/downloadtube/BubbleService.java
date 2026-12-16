package com.aboalhussn.downloadtube;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONObject;

/** The floating bubble that stays over other apps. Tap opens the download sheet; drag to the X closes it. */
public class BubbleService extends Service implements Store.Listener {
    private static final int FG_ID = 1002;
    private static final String CH = "bubble";
    private static volatile boolean running = false;

    private WindowManager wm;
    private BubbleView bubble;
    private View closeTarget;
    private WindowManager.LayoutParams lp, closeLp;
    private final Handler main = new Handler(Looper.getMainLooper());
    private int sizePx, screenW, screenH;

    public static boolean isRunning() { return running; }

    public static void start(Context ctx) {
        if (!Settings.canDrawOverlays(ctx)) return;
        ContextCompat.startForegroundService(ctx, new Intent(ctx, BubbleService.class));
    }

    public static void stop(Context ctx) { ctx.stopService(new Intent(ctx, BubbleService.class)); }

    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        foreground();
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        DisplayMetrics dm = getResources().getDisplayMetrics();
        screenW = dm.widthPixels; screenH = dm.heightPixels;
        sizePx = dp(60);
        addBubble();
        Store.get(this).addListener(this);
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
        ServiceCompat.startForeground(this, FG_ID, n, type);
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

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
        lp.x = screenW - sizePx + dp(4);
        lp.y = screenH / 3;

        final float[] down = new float[4];
        final boolean[] moved = {false};
        bubble.setOnTouchListener((v, e) -> {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    down[0] = e.getRawX(); down[1] = e.getRawY(); down[2] = lp.x; down[3] = lp.y;
                    moved[0] = false;
                    return true;
                case MotionEvent.ACTION_MOVE:
                    float dx = e.getRawX() - down[0], dy = e.getRawY() - down[1];
                    if (!moved[0] && Math.hypot(dx, dy) > dp(8)) { moved[0] = true; showClose(true); }
                    if (moved[0]) {
                        lp.x = (int) (down[2] + dx); lp.y = (int) (down[3] + dy);
                        wm.updateViewLayout(bubble, lp);
                        if (closeTarget != null) closeTarget.setScaleX(overClose(e) ? 1.25f : 1f);
                        if (closeTarget != null) closeTarget.setScaleY(overClose(e) ? 1.25f : 1f);
                    }
                    return true;
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    if (!moved[0]) { openSheet(); return true; }
                    boolean close = overClose(e);
                    showClose(false);
                    if (close) { DownloaderPlugin.emitBubbleClosed(); stopSelf(); return true; }
                    snap();
                    return true;
            }
            return false;
        });
        wm.addView(bubble, lp);
    }

    private boolean overClose(MotionEvent e) {
        float cx = screenW / 2f, cy = screenH - dp(110);
        return Math.hypot(e.getRawX() - cx, e.getRawY() - cy) < dp(70);
    }

    private void showClose(boolean show) {
        if (show && closeTarget == null) {
            FrameLayout f = new FrameLayout(this);
            GradientDrawable ring = new GradientDrawable();
            ring.setShape(GradientDrawable.OVAL);
            ring.setColor(Color.argb(150, 7, 15, 36));
            ring.setStroke(dp(2), Color.WHITE, dp(6), dp(4));
            f.setBackground(ring);
            ImageView x = new ImageView(this);
            x.setImageResource(R.drawable.ic_close_white);
            int pad = dp(16);
            x.setPadding(pad, pad, pad, pad);
            f.addView(x, new FrameLayout.LayoutParams(-1, -1));
            closeLp = new WindowManager.LayoutParams(dp(64), dp(64), overlayType(),
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE, PixelFormat.TRANSLUCENT);
            closeLp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
            closeLp.y = dp(78);
            closeTarget = f;
            wm.addView(closeTarget, closeLp);
        } else if (!show && closeTarget != null) {
            try { wm.removeView(closeTarget); } catch (Exception ignored) { }
            closeTarget = null;
        }
    }

    private void snap() {
        int target = (lp.x + sizePx / 2 < screenW / 2) ? -dp(4) : screenW - sizePx + dp(4);
        lp.y = Math.max(dp(40), Math.min(screenH - sizePx - dp(80), lp.y));
        final int start = lp.x;
        final long t0 = System.currentTimeMillis();
        main.post(new Runnable() {
            @Override public void run() {
                float k = Math.min(1f, (System.currentTimeMillis() - t0) / 180f);
                lp.x = (int) (start + (target - start) * (1 - Math.pow(1 - k, 3)));
                try { wm.updateViewLayout(bubble, lp); } catch (Exception ignored) { return; }
                if (k < 1f) main.postDelayed(this, 16);
            }
        });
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
}
