package com.classnote.ai;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.graphics.Color;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.Bundle;
import java.lang.reflect.Method;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * vivo OriginOS 原子通知 / 原子岛（OriginOS 5/6）与状态栏胶囊适配工具。
 * 严格遵循 vivo 开放平台《原子通知技术规范》（doc/896）：
 * - 同时注入 notification.superx.island（原子岛）与 notification.superx.capsule（兼容外屏与旧版胶囊）
 * - 自动维护 operation 生命周期（0=创建, 1=更新, 2=结束）与 changedRecord 单调递增序号
 * - 设置 showNotify=true，未进入 vivo 应用商店白名单时自动优雅降级为系统通知 / Android 16 实况通知
 */
final class VivoIslandHelper {
    static final String SCENE_MEETING = "METTING"; // vivo 官方文档定义的会议日程场景字面量
    static final String CANCEL_TAG = "VIVO_SUPERX_TAG";

    private static final AtomicBoolean IS_ACTIVE = new AtomicBoolean(false);
    private static final AtomicInteger CHANGE_SEQ = new AtomicInteger(0);

    private VivoIslandHelper() {}

    static boolean isVivoDevice() {
        String m = Build.MANUFACTURER != null ? Build.MANUFACTURER.toLowerCase(Locale.ROOT) : "";
        String b = Build.BRAND != null ? Build.BRAND.toLowerCase(Locale.ROOT) : "";
        return m.contains("vivo") || b.contains("vivo") || m.contains("iqoo") || b.contains("iqoo");
    }

    /** 反射查询 vivo 系统当前包名+场景是否已获得原子岛/原子通知支持 */
    static boolean isSupportCustomFun(Context ctx) {
        if (!isVivoDevice() || ctx == null) return false;
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return false;
            Method method = NotificationManager.class.getDeclaredMethod("isSupportCustomFun", String.class, String.class);
            method.setAccessible(true);
            Object ret = method.invoke(nm, ctx.getPackageName(), SCENE_MEETING);
            return ret instanceof Boolean && (Boolean) ret;
        } catch (Throwable ignored) {
            return false;
        }
    }

    /** 反射查询用户在 vivo 系统设置中是否开启了该场景的原子通知开关 */
    static boolean getSceneStatus(Context ctx) {
        if (!isVivoDevice() || ctx == null) return false;
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return false;
            Method method = NotificationManager.class.getDeclaredMethod("getSceneStatus", String.class, String.class);
            method.setAccessible(true);
            Object ret = method.invoke(nm, ctx.getPackageName(), SCENE_MEETING);
            return ret instanceof Boolean && (Boolean) ret;
        } catch (Throwable ignored) {
            return false;
        }
    }

    static void applySuperxExtras(
            Context ctx,
            Notification.Builder builder,
            PendingIntent clickIntent,
            String courseName,
            String subtitle,
            String shortChip,
            int progressPct,
            boolean isOngoingClass,
            int accentColor
    ) {
        if (ctx == null || builder == null) return;
        try {
            int operation = IS_ACTIVE.getAndSet(true) ? 1 : 0; // 0:创建, 1:更新
            int seq = CHANGE_SEQ.incrementAndGet();
            int clampedPct = Math.max(0, Math.min(100, progressPct));

            String safeName = (courseName != null && !courseName.trim().isEmpty()) ? courseName.trim() : "课程提醒";
            String safeSub = (subtitle != null && !subtitle.trim().isEmpty()) ? subtitle.trim() : "请做好上课准备";
            String chipStr = (shortChip != null && !shortChip.trim().isEmpty())
                    ? shortChip.trim()
                    : (isOngoingClass ? "上课中" : "即将上课");
            String title = (isOngoingClass ? "上课中 · " : "即将上课 · ") + safeName;
            String shortLeft = safeName.length() > 7 ? safeName.substring(0, 7) + "…" : safeName;

            Icon sparkIcon = Icon.createWithResource(ctx, R.drawable.ic_stat_spark);
            Icon appIcon = Icon.createWithResource(ctx, R.mipmap.ic_launcher);

            Bundle superx = new Bundle();
            superx.putInt("notification.superx.operation", operation);
            superx.putBoolean("notification.superx.showNotify", true);
            superx.putInt("notification.superx.template", 4); // 基础模板（支持胶囊文本/进度副区）
            superx.putString("notification.superx.scene", SCENE_MEETING);
            superx.putParcelable("notification.superx.clickResp", clickIntent);
            superx.putInt("notification.superx.changedRecord", seq);
            superx.putInt("notification.superx.newNode", isOngoingClass ? 2 : 1);
            superx.putInt("notification.superx.displays", 0x111); // 通知 + 锁屏 + 状态栏
            superx.putBoolean("notification.superx.sound", false);
            superx.putBoolean("notification.superx.dismissWhenKill", false);

            // 1. 基础信息区（大卡 / 通知中心）
            Bundle baseInfos = new Bundle();
            baseInfos.putParcelable("notification.superx.baseInfos.icon", appIcon);
            baseInfos.putCharSequence("notification.superx.baseInfos.title", title);
            baseInfos.putCharSequence("notification.superx.baseInfos.content", safeSub);
            baseInfos.putInt("notification.superx.baseInfos.subInfo", 2); // 2: 胶囊文本
            baseInfos.putString("notification.superx.baseInfos.subText", chipStr);
            baseInfos.putInt("notification.superx.baseInfos.subTextColor", Color.WHITE);
            baseInfos.putInt("notification.superx.baseInfos.subCapsuleBgColor", accentColor);
            baseInfos.putParcelable("notification.superx.baseInfos.subInfoClickResp", clickIntent);
            superx.putBundle("notification.superx.baseInfos", baseInfos);

            // 2. 扩展信息区（template=4 时预留基础 Bundle）
            Bundle infos = new Bundle();
            infos.putInt("notification.superx.infos.progress", clampedPct);
            infos.putInt("notification.superx.infos.progressColor", accentColor);
            superx.putBundle("notification.superx.infos", infos);

            // 3. 小卡 & Origin 锁屏信息
            Bundle shortInfos = new Bundle();
            shortInfos.putParcelable("notification.superx.shortInfos.icon", sparkIcon);
            shortInfos.putParcelable("notification.superx.shortInfos.image", appIcon);
            shortInfos.putParcelable("notification.superx.shortInfos.imageClickResp", clickIntent);
            shortInfos.putParcelable("notification.superx.shortInfos.OriginBImage", appIcon);
            shortInfos.putString("notification.superx.shortInfos.describeShort", safeSub);
            shortInfos.putString("notification.superx.shortInfos.coreInfoShort", safeName + " · " + chipStr);
            superx.putBundle("notification.superx.shortInfos", shortInfos);

            // 4. 状态栏胶囊模板（兼容 Flip 外屏与非岛机型，官方要求同时携带）
            Bundle capsule = new Bundle();
            capsule.putInt("notification.superx.capsule.state", 1);
            capsule.putParcelable("notification.superx.capsule.icon", sparkIcon);
            capsule.putString("notification.superx.capsule.content", chipStr);
            capsule.putInt("notification.superx.capsule.contentColor", Color.WHITE);
            capsule.putInt("notification.superx.capsule.bgColor", accentColor);
            capsule.putParcelable("notification.superx.capsule.clickResp", clickIntent);
            superx.putBundle("notification.superx.capsule", capsule);

            // 5. OriginOS 5/6 原子岛（左岛：图标+课名；右岛：陶土橙倒计时胶囊）
            Bundle leftInfo = new Bundle();
            leftInfo.putParcelable("island.superx.leftInfo.icon", sparkIcon);
            leftInfo.putCharSequence("island.superx.leftInfo.content", shortLeft);

            Bundle rightInfo = new Bundle();
            rightInfo.putCharSequence("island.superx.rightInfo.capsuleContent", chipStr);
            rightInfo.putInt("island.superx.rightInfo.capsuleBgColor", accentColor);
            rightInfo.putParcelable("island.superx.rightInfo.clickResp", clickIntent);

            Bundle island = new Bundle();
            island.putInt("island.superx.leftTemplate", 1);   // 1: 图片+文本
            island.putBundle("island.superx.leftInfo", leftInfo);
            island.putInt("island.superx.rightTemplate", 6);  // 6: 胶囊文本
            island.putBundle("island.superx.rightInfo", rightInfo);
            island.putInt("island.superx.islandClick", 0);    // 0: 点击展开原子大卡
            island.putParcelable("island.superx.clickResp", clickIntent);
            island.putInt("island.superx.template", 4);
            island.putBundle("island.superx.baseInfos", new Bundle(baseInfos));
            island.putBundle("island.superx.infos", new Bundle(infos));
            superx.putBundle("notification.superx.island", island);

            builder.addExtras(superx);
        } catch (Throwable ignored) {}
    }

    static void cancelIsland(Context ctx, int notificationId) {
        boolean wasActive = IS_ACTIVE.getAndSet(false);
        if (ctx == null) return;
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (wasActive && isVivoDevice()) {
                // 按官方文档 3.3：发送 operation=2 结束通知，并以 VIVO_SUPERX_TAG 清理
                Bundle endBundle = new Bundle();
                endBundle.putInt("notification.superx.operation", 2);
                endBundle.putBoolean("notification.superx.showNotify", false);
                endBundle.putString("notification.superx.scene", SCENE_MEETING);
                endBundle.putInt("notification.superx.changedRecord", CHANGE_SEQ.incrementAndGet());
                Notification.Builder b = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
                        ? new Notification.Builder(ctx, LiveNotificationHelper.CHANNEL_LIVE)
                        : new Notification.Builder(ctx);
                b.setSmallIcon(R.drawable.ic_stat_spark)
                        .setContentTitle("课程提醒已结束")
                        .addExtras(endBundle);
                nm.notify(notificationId, b.build());
            }
            nm.cancel(CANCEL_TAG, notificationId);
            nm.cancel(notificationId);
        } catch (Throwable ignored) {}
    }
}
