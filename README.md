# 课小助（ClassNote AI · v3.9.2）

> 《基于 AI 的校园生活效率工具开发》课程项目 —— 面向高校学生的多模态 AI 智能课程表与课前提醒工具。

## 在线体验与部署

- **GitHub Pages 在线体验**：`https://romarin-star.github.io/kexiaozu/`
- **Streamlit Community Cloud 部署**：仓库根目录已提供 `streamlit_app.py` 与 `requirements.txt`，可在 Streamlit Cloud 直接选择本仓库一键部署。
- **Android 真机安装**：可直接下载仓库中的 `kexiaozhu_v3.9.2_apk.zip（解压即得 课小助_v3.9.2.apk）` 安装体验（支持桌面 4×2 可滚动小组件、内置教务登录浏览器、20 页 PDF 渲染与系统日历同步）。

## 核心特性

1. **多渠道 AI 识课 + 100% 离线教务 HTML 解析**
   - 支持 OpenAI 兼容视觉/文本大模型 API（通义千问 VL、智谱 GLM-4V、GPT-4o 等）解析截图、多页 PDF（最多 20 页分批识别）与文本通知。
   - 内置确定性三路径 HTML 坐标提取器（正方 `td[id="w-p"]`、通用横向 2D `rowspan/colspan`、手机端正方「列表」垂直三列表），无 API 也能准确离线导入并自动清洗教学班、学分等冗余字段。
2. **面向移动端优化的周课表排版**
   - 暖纸极简无衬线风格，支持浅色 / 深色 / 跟随系统模式。
   - 跨 4 节及以上长课（如全天实训周）上下左右居中排布；本周单课不虚标非本周叠课数；窄格独立教室胶囊自动精简校区前缀；同时间段多课在底部显示高对比 `+N门 / 另有N门` 提示条，点击弹窗切换。
3. **主动式课前提醒**
   - 原生 4×2 可滚动 `ListView` 桌面小组件、课前通知提醒与系统日历一键同步。

## 本地运行（Streamlit）

```bash
pip install -r requirements.txt
streamlit run streamlit_app.py
```

## 目录说明

- `index.html` / `styles.css` / `engine.js` / `app.js` / `manifest.json`：课小助 v3.9.2 前端核心代码（可直接通过 GitHub Pages 运行）
- `streamlit_app.py` / `requirements.txt`：Python Streamlit 封装入口
- `android_source.zip`：Android 原生工程源码（已剔除签名密钥与编译产物）
- `kexiaozhu_v3.9.2_apk.zip（解压即得 课小助_v3.9.2.apk）`：已签名的 Android 安装包
