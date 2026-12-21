package com.classnote.ai;

import android.graphics.Insets;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;

/**
 * 隔离 Android 11 (API 30+) WindowInsetsController 与 Insets API，
 * 避免低版本设备加载 MainActivity 时触发类验证异常。
 */
final class Api30InsetsHelper {
    private Api30InsetsHelper() {}

    static void setupEdgeToEdge(Window window) {
        try {
            window.setDecorFitsSystemWindows(false);
        } catch (Throwable ignored) {}
    }

    static void applyLightSystemBars(Window window) {
        try {
            WindowInsetsController ctrl = window.getInsetsController();
            if (ctrl != null) {
                ctrl.setSystemBarsAppearance(
                        WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                                | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
                        WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                                | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                );
            }
        } catch (Throwable ignored) {}
    }

    static WindowInsets applyContainerInsets(View v, WindowInsets insets) {
        try {
            Insets bars = insets.getInsets(
                    WindowInsets.Type.systemBars()
                            | WindowInsets.Type.displayCutout()
                            | WindowInsets.Type.ime()
            );
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsets.CONSUMED;
        } catch (Throwable ignored) {
            return insets;
        }
    }
}
