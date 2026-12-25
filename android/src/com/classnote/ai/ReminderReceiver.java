package com.classnote.ai;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;

public class ReminderReceiver extends BroadcastReceiver {
    public static final String EXTRA_ID = "notif_id";
    public static final String EXTRA_TITLE = "notif_title";
    public static final String EXTRA_BODY = "notif_body";

    public static void showAlertNotification(Context ctx, int id, String title, String body) {
        try {
            LiveNotificationHelper.ensureChannels(ctx);
            if (Build.VERSION.SDK_INT >= 33
                    && ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                return;
            }
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            Intent openIntent = new Intent(ctx, MainActivity.class);
            openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent contentIntent = PendingIntent.getActivity(
                    ctx, id, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            Notification.Builder builder = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
                    ? new Notification.Builder(ctx, LiveNotificationHelper.CHANNEL_ALERT)
                    : new Notification.Builder(ctx);

            builder.setSmallIcon(R.drawable.ic_stat_spark)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setStyle(new Notification.BigTextStyle().bigText(body))
                    .setColor(Color.parseColor("#D97757"))
                    .setCategory(Notification.CATEGORY_REMINDER)
                    .setVisibility(Notification.VISIBILITY_PUBLIC)
                    .setAutoCancel(true)
                    .setContentIntent(contentIntent);

            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                builder.setPriority(Notification.PRIORITY_HIGH);
                builder.setDefaults(Notification.DEFAULT_ALL);
            }

            nm.notify(id, builder.build());
        } catch (Throwable ignored) {}

        try {
            Vibrator vib = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
            if (vib != null && vib.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vib.vibrate(VibrationEffect.createWaveform(new long[]{0, 140, 80, 180}, -1));
                } else {
                    vib.vibrate(240);
                }
            }
        } catch (Throwable ignored) {}
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        int id = intent.getIntExtra(EXTRA_ID, (int) (System.currentTimeMillis() % 100000));
        String title = intent.getStringExtra(EXTRA_TITLE);
        String body = intent.getStringExtra(EXTRA_BODY);
        if (title == null) title = "上课提醒";
        if (body == null) body = "课程即将开始，请做好准备。";
        showAlertNotification(context, id, title, body);

        // 闹钟到达时同步点亮 vivo 原子岛 / Android 16 实况倒计时胶囊
        try {
            String courseName = title.contains("·") ? title.substring(title.indexOf("·") + 1).trim() : title;
            long targetMs = System.currentTimeMillis() + 15 * 60 * 1000L;
            LiveNotificationHelper.postLiveNotification(context, courseName, body, "即将上课", targetMs, 85, false);
        } catch (Throwable ignored) {}
    }
}
