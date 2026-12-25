<div align="center">

# 课小助（ClassNote AI · v4.0.0）

**《基于 AI 的校园生活效率工具开发》课程项目完整实现**

采用 **暖纸极简美学（Warm Alabaster + Terracotta）** 打造的面向高校学生的多模态 AI 智能课程表与课前提醒工具，支持 **GitHub Pages 在线体验 + Streamlit Community Cloud + Python FastAPI 本地后端 + 独立原生安卓 APK**。

[![GitHub Pages](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-D97757?style=flat-square&logo=github)](https://romarin-star.github.io/kexiaozhu-ai/)
[![Python](https://img.shields.io/badge/Python-3.10+-3776AB?style=flat-square&logo=python&logoColor=white)](https://www.python.org/)
[![Streamlit](https://img.shields.io/badge/Streamlit-Cloud%20Ready-FF4B4B?style=flat-square&logo=streamlit&logoColor=white)](#方式二streamlit-云端或本地运行)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=flat-square&logo=fastapi&logoColor=white)](#方式三fastapi-本地后端运行)
[![Android APK](https://img.shields.io/badge/Android-v4.0.0%20APK-3DDC84?style=flat-square&logo=android&logoColor=white)](./课小助_v4.0.0.apk)

[🌐 在线体验](https://romarin-star.github.io/kexiaozhu-ai/) · [🎬 演示视频](./课小助_演示视频.mp4) · [📱 下载安卓 APK（v4.0.0）](./课小助_v4.0.0.apk) · [🚀 快速开始](#快速开始) · [🏗️ 技术架构](#技术架构)

</div>

---

## 项目背景与解决痛点

针对大学生日常排课与上课场景中的高频痛点，本项目无需复杂模型训练，通过轻量化架构结合大模型 / 视觉 API 与确定性 HTML 离线解析引擎，在课程周期内完整落地：

1. **早八易忘课与迟到痛点**：传统静态课表缺乏课前主动倒计时与强提醒，早课和临时调课容易错过。
2. **多段单双周与教务导课繁琐**：高校课程常见单双周、非连续多段周次（如 `1-6周, 8-12周`）与全天实训周，手动录入繁琐且容易看错本周课程。
3. **跨教学楼赶课与漏带物品**：相邻节次跨楼衔接紧张，机房/实验课、体育课、外语课必带物品繁杂，缺乏贴合情境的课前清单。

---

## 演示视频与界面预览

> 🌐 **免安装在线体验**：直接打开 **[https://romarin-star.github.io/kexiaozhu-ai/](https://romarin-star.github.io/kexiaozhu-ai/)**（首次打开自动预置完整学期默认课表，可直接体验全部视图与功能）。
>
> 🎬 **完整功能演示视频（1080p 带配音字幕，3 分 06 秒）**：点击查看或下载仓库根目录的 [课小助_演示视频.mp4](./课小助_演示视频.mp4)

| 今日概览 & 课前智能提醒 | 多周次周课表网格 & 精准编辑 |
| :---: | :---: |
| ![今日概览与课前智能提醒](./docs/preview/01_today.jpg) | ![多周次周课表与精准编辑](./docs/preview/02_week.jpg) |

| AI 对话规划 · 今日日程简报 | AI 智能导课（教务文本 + 截图识课） |
| :---: | :---: |
| ![AI对话规划与日程诊断](./docs/preview/03_ai_chat.jpg) | ![AI智能导课](./docs/preview/04_ai_import.jpg) |

---

## 核心特性（v4.0.0）

### 1. 可执行操作的校园 AI Agent（在线大模型 & 免 Key 离线双模式）
- **一句话自动操作课表与倒计时**：支持多轮对话记忆，可直接对 AI 下达指令自动完成——添加/删除考试与 DDL 倒计时（自动跨年推算相对日期并分类）、一句话加课/改教室/删课、设置放假停课与调休补课、切换深色模式/提醒提前时间/语气，并附带执行回执卡片。
- **多渠道 AI 识课 + 100% 离线教务 HTML 解析**：支持 OpenAI 兼容视觉/文本大模型 API 解析截图与最多 20 页 PDF，同时内置确定性三路径 HTML 坐标提取器（正方 `td[id="w-p"]`、通用 2D `rowspan/colspan`、手机端正方「列表」垂直三列表），无 API 也能准确离线导入。

### 2. 面向移动端优化的周课表排版
- **暖纸极简无衬线风格**：支持浅色 / 深色 / 跟随系统模式，8 套莫兰迪柔和配色，支持「周一至五」与「全周」切换。
- **任意非连续周次模型**：以 `weeks: number[]` 精确存储 1–20 周；跨 4 节及以上长课（如全天实训周）上下左右居中排布；本周单课不虚标非本周叠课数；窄格独立教室胶囊自动精简校区前缀；同时间段多课在底部显示高对比 `+N门 / 另有N门` 提示条，点击弹窗切换。
- **1–12 节自定义作息与调休**：内置 `08:00` / `08:30` 两套高校作息预设，支持逐节微调、考试/DDL 倒计时与节假日调休覆盖。

### 3. 主动式课前提醒 & 原生安卓系统级联动
- **标准 `.ics` 导出与 JSON 备份**：一键导出通用日历文件与不含 API Key 的安全 JSON 课表备份。
- **独立安卓安装包（[课小助_v4.0.0.apk](./课小助_v4.0.0.apk)）**：无需 Android Studio / Gradle，通过原生 Java Bridge 实现：
  - **vivo OriginOS 5/6 原子岛 + 状态栏胶囊双协议**（`VivoIslandHelper` 遵循 vivo 官方 `doc/896` 规范，注入 `notification.superx.island` 与 `notification.superx.capsule`）+ **Android 16 原生 Live Updates 实况通知**
  - 桌面 **4×2 可滚动 `ListView` 小组件**（`TodayWidgetProvider` / `TodayWidgetService`）
  - **内置教务登录浏览器**（`EduBrowserOverlay`），登录后一键抓取课表 HTML
  - 未来 14 天后台精准闹钟（`AlarmManager` + 开机自启恢复，闹钟到点自动点亮实况/原子岛）与**系统日历一键同步**
  - 原生 `HttpURLConnection` 异步代理，无跨域直连各大模型 API，并支持 20 页 PDF 渲染

---

## 技术架构

![技术架构与交付成果](./docs/preview/05_architecture.jpg)

| 层级 | 技术选型与职责 |
| --- | --- |
| **交互呈现层** | 原生 HTML5 / CSS3 / ES6 移动端 SPA（`index.html` / `styles.css` / `app.js` / `manifest.json`），适配 GitHub Pages、Streamlit iframe 与 Android WebView |
| **前端离线排课引擎** | 纯前端引擎（`engine.js`），负责 1–20 周精确周次、三路径教务 HTML 解析、冲突检测、`.ics` / JSON 导入导出与首次访问默认课表载入 |
| **Python 运行封装层** | Streamlit 云端封装入口（`streamlit_app.py`）+ FastAPI 本地后端服务（`server.py` / `ai_service.py` / `storage.py`） |
| **原生安卓封装层** | 完整 Java 源码（`android/` 与同步归档 `android_source.zip`），含 `MainActivity`、`TodayWidgetProvider`、`EduBrowserOverlay`、`LiveNotificationHelper`、`CalendarSyncHelper` 等，搭配一键自动化打包脚本（`build_apk.py`） |

---

## AI 模型支持

兼容标准 OpenAI `chat/completions` 接口协议，内置以下服务商一键预设（在 App 内「设置 → AI 服务」填入 API Key 保存验证即可生效）：

| 模型服务商 | 默认对话模型 | 默认视觉识图模型 |
| --- | --- | --- |
| DeepSeek | `deepseek-chat` | `deepseek-chat` |
| 通义千问（阿里云百炼） | `qwen-plus` | `qwen-vl-plus` |
| 智谱 GLM | `glm-4-flash` | `glm-4v-flash` |
| Kimi（月之暗面） | `moonshot-v1-8k` | `moonshot-v1-8k-vision-preview` |
| 硅基流动（SiliconFlow） | `Qwen/Qwen2.5-7B-Instruct` | `Qwen/Qwen2.5-VL-72B-Instruct` |
| 自定义 OpenAI 兼容服务 | 自定义 | 自定义 |

---

## 快速开始

### 方式一：GitHub Pages 直接在线体验（推荐）

直接访问：**https://romarin-star.github.io/kexiaozhu-ai/**

### 方式二：Streamlit 云端或本地运行

可在 **Streamlit Community Cloud** 直接选择本仓库（入口文件 `streamlit_app.py`）一键部署，或本地运行：

```bash
git clone https://github.com/romarin-star/kexiaozhu-ai.git
cd kexiaozhu-ai
pip install -r requirements.txt
streamlit run streamlit_app.py
```

### 方式三：FastAPI 本地后端运行

```bash
pip install -r requirements.txt
python server.py
```

启动后访问 `http://127.0.0.1:8501`；局域网内手机访问 `http://<电脑局域网IP>:8501` 即可全屏体验。

### 方式四：Android 真机安装与重新构建 APK

- 直接下载根目录的 [课小助_v3.9.2.apk](./课小助_v3.9.2.apk) 安装到 Android 手机即可离线独立使用。
- 如需自行从最新源码重新编译 APK，配置好本地 JDK 17 与 Android SDK Build-Tools（通过 `JAVA_HOME` / `ANDROID_HOME` 指定）后运行：

```bash
python build_apk.py
```

---

## 项目目录结构

```text
kexiaozhu-ai/
├── index.html                # 课小助 v3.9.2 前端入口（GitHub Pages 直接运行）
├── styles.css                # 暖纸极简 UI 样式（含浅色/深色主题）
├── engine.js                 # 前端核心排课引擎、三路径 HTML 解析与默认课表
├── app.js                    # 移动端交互层、周课表渲染与导入/备份流程
├── manifest.json             # PWA 应用清单
├── streamlit_app.py          # Streamlit Community Cloud 一键封装入口
├── server.py                 # FastAPI 本地后端入口与 REST API 路由
├── ai_service.py             # 服务端大模型/视觉调用与本地中文智能引擎
├── storage.py                # 服务端课程数据读写、冲突检测与 .ics 导出
├── build_apk.py              # 一键构建独立签名安卓 APK 脚本
├── requirements.txt          # Python 依赖清单（同时支持 Streamlit 与 FastAPI）
├── data/                     # FastAPI 示例课表与默认配置文件
│   ├── schedule.json
│   └── settings.json
├── android/                  # 最新 v3.9.2 原生安卓工程完整源码（已剔除密钥与编译产物）
│   ├── AndroidManifest.xml
│   ├── src/com/classnote/ai/ # MainActivity、桌面小组件、内置教务浏览器、通知/日历联动
│   ├── res/                  # 图标、桌面小组件布局与样式资源
│   └── assets/www/           # 同步后的离线前端资源
├── android_source.zip        # android/ 源码打包归档（已剔除签名密钥与编译产物）
├── docs/preview/             # 界面与系统架构高清预览图（5 张）
├── 课小助_v3.9.2.apk          # 已签名的独立安卓安装包
└── 课小助_演示视频.mp4        # 1080p 配音字幕项目演示视频
```
