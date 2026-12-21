package com.classnote.ai;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.provider.Settings;

/**
 * 隔离 Android 16 (API 36+) 实况通知（Live Updates）专属类与方法，
 * 避免 Android 8-15 机型加载 LiveNotificationHelper 或 MainActivity 时发生 VerifyError / NoClassDefFoundError。
 */
final class Api36LiveUpdateHelper {
    private Api36LiveUpdateHelper() {}

    static void applyProgressStyle(
            Notification.Builder builder,
            String shortChip,
            int progressPct,
            int clayColor
    ) {
        int clamped = Math.max(0, Math.min(100, progressPct));
        try {
            Bundle liveExtras = new Bundle();
            liveExtras.putBoolean("android.requestPromotedOngoing", true);
            builder.addExtras(liveExtras);
            if (shortChip != null && !shortChip.isEmpty()) {
                builder.setShortCriticalText(shortChip);
            }
            Notification.ProgressStyle style = new Notification.ProgressStyle()
                    .setProgress(clamped)
                    .addProgressSegment(new Notification.ProgressStyle.Segment(100).setColor(clayColor));
            builder.setStyle(style);
        } catch (Throwable ignored) {
            builder.setProgress(100, clamped, false);
        }
    }

    static boolean hasPromotableCharacteristics(Notification n) {
        try {
            return n != null && n.hasPromotableCharacteristics();
        } catch (Throwable ignored) {
            return false;
        }
    }

    static boolean canPostPromotedNotifications(Context ctx) {
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            return nm != null && nm.canPostPromotedNotifications();
        } catch (Throwable ignored) {
            return false;
        }
    }

    static boolean openPromotionSettings(Activity activity) {
        try {
            Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_PROMOTION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, activity.getPackageName());
            activity.startActivity(intent);
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }
}
