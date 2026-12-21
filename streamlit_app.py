"""课小助（ClassNote AI）Streamlit 在线体验入口"""
from pathlib import Path
import streamlit as st
import streamlit.components.v1 as components

st.set_page_config(
    page_title="课小助 · AI 智能课程表",
    page_icon="📅",
    layout="wide",
    initial_sidebar_state="collapsed",
)

ROOT = Path(__file__).parent

with st.sidebar:
    st.title("课小助（ClassNote AI）")
    st.caption("基于 AI 的校园生活效率工具 · v3.9.2")
    st.markdown(
        """
        **核心功能**
        - 智能导入：支持教务 HTML（含正方表格/列表视图）、截图、多页 PDF、纯文本
        - 离线 + AI 双模式：未配置 API 亦可离线精确解析正方教务网页
        - 移动端周课表：长课居中、独立教室胶囊、底部叠课弹窗
        - Android 端支持：4×2 可滚动桌面小组件、内置教务浏览器、系统日历同步
        """
    )

html = (ROOT / "index.html").read_text(encoding="utf-8")
css = (ROOT / "styles.css").read_text(encoding="utf-8")
engine_js = (ROOT / "engine.js").read_text(encoding="utf-8")
app_js = (ROOT / "app.js").read_text(encoding="utf-8")

# Inline local assets so Streamlit iframe renders cleanly without external asset paths
bundled = (
    html.replace('<link rel="stylesheet" href="./styles.css" />', f"<style>\n{css}\n</style>")
    .replace('<link rel="stylesheet" href="./styles.css">', f"<style>\n{css}\n</style>")
    .replace('<link rel="stylesheet" href="styles.css" />', f"<style>\n{css}\n</style>")
    .replace('<link rel="stylesheet" href="styles.css">', f"<style>\n{css}\n</style>")
    .replace('<script src="./engine.js"></script>', f"<script>\n{engine_js}\n</script>")
    .replace('<script src="engine.js"></script>', f"<script>\n{engine_js}\n</script>")
    .replace('<script src="./app.js"></script>', f"<script>\n{app_js}\n</script>")
    .replace('<script src="app.js"></script>', f"<script>\n{app_js}\n</script>")
)

st.markdown(
    "<style>.block-container{padding:0.5rem 1rem 0 1rem;}</style>",
    unsafe_allow_html=True,
)
components.html(bundled, height=840, scrolling=True)
