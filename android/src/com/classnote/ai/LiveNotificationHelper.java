package com.classnote.ai;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

/**
 * 原生课前提醒通知渠道管理。
 */
public class LiveNotificationHelper {
    public static final String CHANNEL_ALERT = "classnote_alert_high";

    public static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            NotificationChannel alert = new NotificationChannel(
                    CHANNEL_ALERT,
                    "课前提醒",
                    NotificationManager.IMPORTANCE_HIGH
            );
            alert.setDescription("上课前高优先级提醒通知与提示音");
            alert.enableVibration(true);
            alert.setVibrationPattern(new long[]{0, 180, 100, 220});
            alert.enableLights(true);
            alert.setLightColor(Color.parseColor("#D97757"));
            alert.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            try {
                Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                if (soundUri != null) {
                    AudioAttributes attrs = new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build();
                    alert.setSound(soundUri, attrs);
                }
            } catch (Throwable ignored) {}
            nm.createNotificationChannel(alert);
        } catch (Throwable ignored) {}
    }
}
