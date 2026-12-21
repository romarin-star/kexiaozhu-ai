package com.classnote.ai;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * 4x2 可滚动桌面小组件列表数据服务
 */
public class TodayWidgetService extends RemoteViewsService {
    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new CourseListFactory(getApplicationContext());
    }

    private static class CourseRow {
        String name;
        String sub;
        String tag;
        String state;
        String colorHex;
    }

    private static class CourseListFactory implements RemoteViewsFactory {
        private final Context ctx;
        private final List<CourseRow> items = new ArrayList<>();

        CourseListFactory(Context ctx) {
            this.ctx = ctx;
        }

        @Override
        public void onCreate() {}

        @Override
        public void onDataSetChanged() {
            items.clear();
            try {
                SharedPreferences sp = ctx.getSharedPreferences(MainActivity.PREFS_NAME, Context.MODE_PRIVATE);
                String raw = sp.getString(TodayWidgetProvider.KEY_WIDGET_JSON, "");
                if (raw == null || raw.isEmpty()) return;
                JSONObject obj = new JSONObject(raw);
                JSONArray arr = obj.optJSONArray("items");
                if (arr != null) {
                    for (int i = 0; i < arr.length(); i++) {
                        JSONObject it = arr.optJSONObject(i);
                        if (it == null) continue;
                        CourseRow row = new CourseRow();
                        row.name = it.optString("name", "未命名课程");
                        row.sub = it.optString("sub", "");
                        row.tag = it.optString("tag", "");
                        row.state = it.optString("state", "upcoming");
                        row.colorHex = it.optString("colorHex", "#D97757");
                        items.add(row);
                    }
                }
            } catch (Throwable ignored) {}
        }

        @Override
        public void onDestroy() {
            items.clear();
        }

        @Override
        public int getCount() {
            return items.size();
        }

        @Override
        public RemoteViews getViewAt(int position) {
            RemoteViews rv = new RemoteViews(ctx.getPackageName(), R.layout.widget_course_item);
            if (position < 0 || position >= items.size()) return rv;

            CourseRow row = items.get(position);
            boolean finished = "finished".equals(row.state);
            boolean active = "ongoing".equals(row.state) || "soon".equals(row.state);

            rv.setTextViewText(R.id.widget_item_name, row.name);
            rv.setTextViewText(R.id.widget_item_sub, row.sub);
            rv.setTextViewText(R.id.widget_item_tag, row.tag);

            int nameColor = Color.parseColor(finished ? "#9A958B" : "#141413");
            int subColor = Color.parseColor(finished ? "#B0ACA2" : "#6E695F");
            int tagColor = Color.parseColor(finished ? "#A8A39A" : (active ? "#D97757" : "#4F8267"));
            int barColor;
            try {
                barColor = finished ? Color.parseColor("#CFCBC2") : Color.parseColor(row.colorHex);
            } catch (Throwable t) {
                barColor = Color.parseColor("#D97757");
            }

            rv.setTextColor(R.id.widget_item_name, nameColor);
            rv.setTextColor(R.id.widget_item_sub, subColor);
            rv.setTextColor(R.id.widget_item_tag, tagColor);
            rv.setInt(R.id.widget_item_bar, "setBackgroundColor", barColor);

            Intent fillIntent = new Intent();
            rv.setOnClickFillInIntent(R.id.widget_item_root, fillIntent);
            return rv;
        }

        @Override
        public RemoteViews getLoadingView() {
            return null;
        }

        @Override
        public int getViewTypeCount() {
            return 1;
        }

        @Override
        public long getItemId(int position) {
            return position;
        }

        @Override
        public boolean hasStableIds() {
            return false;
        }
    }
}
