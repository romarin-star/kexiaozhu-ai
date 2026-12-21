package com.classnote.ai;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;

import org.json.JSONObject;

/**
 * 原生 4x2 可滚动桌面课表小组件（方案一暖纸无衬线风格）
 */
public class TodayWidgetProvider extends AppWidgetProvider {
    public static final String KEY_WIDGET_JSON = "saved_widget_json";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        if (appWidgetIds == null) return;
        for (int widgetId : appWidgetIds) {
            updateSingleWidget(context, appWidgetManager, widgetId);
        }
        try {
            appWidgetManager.notifyAppWidgetViewDataChanged(appWidgetIds, R.id.widget_list);
        } catch (Throwable ignored) {}
    }

    public static void refreshAllWidgets(Context ctx) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
            if (mgr == null) return;
            ComponentName cn = new ComponentName(ctx, TodayWidgetProvider.class);
            int[] ids = mgr.getAppWidgetIds(cn);
            if (ids != null && ids.length > 0) {
                for (int id : ids) {
                    updateSingleWidget(ctx, mgr, id);
                }
                mgr.notifyAppWidgetViewDataChanged(ids, R.id.widget_list);
            }
        } catch (Throwable ignored) {}
    }

    private static void updateSingleWidget(Context ctx, AppWidgetManager mgr, int widgetId) {
        try {
            RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_today);

            // 绑定可滚动 ListView 服务
            Intent svcIntent = new Intent(ctx, TodayWidgetService.class);
            svcIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
            svcIntent.setData(Uri.parse(svcIntent.toUri(Intent.URI_INTENT_SCHEME)));
            views.setRemoteAdapter(R.id.widget_list, svcIntent);
            views.setEmptyView(R.id.widget_list, R.id.widget_empty);

            // 点击顶栏或任意课程行打开课小助
            Intent openIntent = new Intent(ctx, MainActivity.class);
            openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent headerPi = PendingIntent.getActivity(
                    ctx,
                    3001,
                    openIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            views.setOnClickPendingIntent(R.id.widget_header_bar, headerPi);
            views.setOnClickPendingIntent(R.id.widget_empty, headerPi);

            PendingIntent itemTemplatePi = PendingIntent.getActivity(
                    ctx,
                    3002,
                    openIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            views.setPendingIntentTemplate(R.id.widget_list, itemTemplatePi);

            SharedPreferences sp = ctx.getSharedPreferences(MainActivity.PREFS_NAME, Context.MODE_PRIVATE);
            String raw = sp.getString(KEY_WIDGET_JSON, "");
            if (raw != null && !raw.isEmpty()) {
                JSONObject obj = new JSONObject(raw);
                views.setTextViewText(R.id.widget_header, obj.optString("header", "课小助 · 今日课表"));
                views.setTextViewText(R.id.widget_badge, obj.optString("badge", "点击打开"));
                views.setTextViewText(R.id.widget_empty, obj.optString("emptyText", "今日无课 · 点击打开课小助查看整周课表"));
            }

            mgr.updateAppWidget(widgetId, views);
        } catch (Throwable ignored) {}
    }
}
