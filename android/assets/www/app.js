/* ==========================================================================
   课小助 v3.0 · 正式版移动端交互层
   ========================================================================== */

const ICONS = {
  sparkle: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3v18"/><path d="M3 12h18"/><path d="m5.6 5.6 12.8 12.8"/><path d="m18.4 5.6-12.8 12.8"/></svg>`,
  bell: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
  clock: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  pin: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`,
  user: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  check: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`,
  plus: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>`,
  download: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
  chevL: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>`,
  chevR: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`,
  send: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19 7-7-7-7"/><path d="M5 12h14"/></svg>`,
  upload: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
  calendar: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/></svg>`,
};

let appState = null;
let viewWeekOverride = null; // 课表页翻阅其他周次时使用，null 表示跟随本周
let activeTab = "today";
let aiMode = "chat";
let isChatSending = false;
let parsedPreview = [];
let parsedSource = "";
let parsedError = "";
let parsedDebugInput = "";
let apiStatusMsg = null; // { ok, text }
let toastTimer = null;

let chatHistory = [
  {
    role: "assistant",
    content: "你好，我是课小助。除了查课与规划自习，我还可以直接帮你执行操作：比如「1月5号操作系统期末考在N2501，帮我加倒计时」「把软件工程教室改成N2402」「1月1日放假停课」或「切换深色模式」。",
    source: "课小助",
    apiError: null,
    actions: [],
  },
];

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderMiniMarkdown(text) {
  const lines = String(text || "").split("\n");
  let html = "";
  let inList = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      if (inList) { html += "</ul>"; inList = false; }
      continue;
    }
    const formatted = esc(line).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    if (line.startsWith("- ") || line.startsWith("• ") || line.startsWith("* ")) {
      if (!inList) { html += "<ul>"; inList = true; }
      html += `<li>${formatted.replace(/^[-•*]\s+/, "")}</li>`;
    } else {
      if (inList) { html += "</ul>"; inList = false; }
      html += `<p>${formatted}</p>`;
    }
  }
  if (inList) html += "</ul>";
  return html;
}

function showToast(title, message, iconHtml = ICONS.check) {
  const banner = document.getElementById("toastBanner");
  document.getElementById("toastIcon").innerHTML = iconHtml;
  document.getElementById("toastTitle").textContent = title;
  document.getElementById("toastMsg").textContent = message;
  banner.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => banner.classList.remove("show"), 3600);
}

function getNativeSystemStatus() {
  if (!window.AndroidBridge?.getSystemStatus) return null;
  try {
    return JSON.parse(window.AndroidBridge.getSystemStatus());
  } catch (_) {
    return null;
  }
}

function syncToSystemCalendar() {
  if (!appState?.courses?.length) {
    showToast("暂无课程可同步", "请先添加或导入课程后再同步至系统日历", ICONS.bell);
    return;
  }
  const events = window.ClassEngine.buildCalendarEventsList();
  if (window.AndroidBridge?.syncToSystemCalendar) {
    const raw = window.AndroidBridge.syncToSystemCalendar(JSON.stringify(events));
    try {
      const res = JSON.parse(raw);
      if (res.ok) {
        showToast("已同步至系统日历", `已写入 ${res.count} 条日程与课前提醒，课前将由系统自动提醒。`, ICONS.check);
      } else {
        showToast(res.needPermission ? "需要日历权限" : "同步失败", res.error || "请稍后重试", ICONS.bell);
      }
    } catch (e) {
      showToast("同步失败", e.message, ICONS.bell);
    }
    return;
  }
  handleExportIcs();
}


function applyTheme(themeMode) {
  const mode = themeMode || "auto";
  document.documentElement.setAttribute("data-theme", mode);
  try {
    const isDark =
      mode === "dark" ||
      (mode === "auto" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", isDark ? "#171715" : "#FAF9F5");
  } catch (_) {}
}

function compressImageFile(file, maxSide = 1600, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("图片读取失败"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(reader.result); // 无法解码时回退原图
      img.onload = () => {
        try {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxSide || h > maxSide) {
            const ratio = Math.min(maxSide / w, maxSide / h);
            w = Math.max(1, Math.round(w * ratio));
            h = Math.max(1, Math.round(h * ratio));
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", quality));
        } catch (_) {
          resolve(reader.result);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}


window.__onNativePdfRendered = async function (payloadStr) {
  try {
    const res = JSON.parse(payloadStr || "{}");
    if (res.cancelled) return;
    if (!res.ok || !Array.isArray(res.images) || !res.images.length) {
      showToast("PDF 解析失败", res.error || "未能渲染 PDF 页面", ICONS.bell);
      return;
    }
    const extraTip = res.pageCount > res.renderedCount ? `（已取前 ${res.renderedCount} 页）` : "";
    showToast("PDF 转图完成", `正在 AI 识别 ${res.renderedCount} 页课表${extraTip}…`, ICONS.sparkle);
    const parsed = await window.ClassEngine.parseImage(res.images);
    parsedPreview = parsed.courses || [];
    parsedSource = parsed.source || "";
    parsedError = parsed.apiError || "";
    parsedDebugInput = parsed.debugInput || "";
    renderAI();
    scrollChatToBottom();
  } catch (err) {
    showToast("PDF 识别失败", err.message || "处理异常", ICONS.bell);
  }
};


async function readHtmlFileWithEncoding(file) {
  const buf = await file.arrayBuffer();
  let text = new TextDecoder("utf-8", { fatal: false }).decode(buf);
  // 若检测到旧版教务系统 GBK/GB18030 编码（UTF-8 出现乱码占位符或声明 charset=gb）则自动切换 GB18030
  const badChars = (text.match(/\uFFFD/g) || []).length;
  if (badChars > 5 || /charset\s*=\s*["']?gb(2312|k|18030)/i.test(text.slice(0, 1200))) {
    try {
      text = new TextDecoder("gb18030", { fatal: false }).decode(buf);
    } catch (_) {}
  }
  return text;
}

function handleExportJsonBackup() {
  try {
    const json = window.ClassEngine.exportBackupJson();
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const fname = `kexiaozhu_backup_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.json`;
    if (window.AndroidBridge?.exportJsonBackup) {
      window.AndroidBridge.exportJsonBackup(fname, json);
      showToast("备份已导出", `已保存到下载目录：${fname}`, ICONS.check);
      return;
    }
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fname;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("备份已下载", "不含 API Key，可安全备份或分享给同学导入", ICONS.check);
  } catch (err) {
    showToast("备份失败", err.message, ICONS.bell);
  }
}

function openExamFormSheet(existingExam = null) {
  const isEdit = Boolean(existingExam && existingExam.id);
  const today = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const defaultDate = isEdit
    ? existingExam.date
    : `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  const curType = isEdit ? (existingExam.type || "考试") : "考试";
  openSheet(
    isEdit ? "考试 / DDL 详情与编辑" : "添加考试 / DDL 倒计时",
    `
      <form id="examForm">
        <div class="field"><label>考试科目 / 事项名称 *</label><input name="title" value="${esc(isEdit ? existingExam.title : "")}" placeholder="例如：操作系统期末考 / 软工实验报告" required /></div>
        <div class="field-grid">
          <div class="field"><label>日期 *</label><input type="date" name="date" value="${esc(defaultDate)}" required /></div>
          <div class="field">
            <label>类型</label>
            <select name="type">
              <option value="考试" ${curType === "考试" ? "selected" : ""}>考试</option>
              <option value="作业DDL" ${curType === "作业DDL" ? "selected" : ""}>作业 DDL</option>
              <option value="答辩" ${curType === "答辩" ? "selected" : ""}>答辩 / 汇报</option>
            </select>
          </div>
        </div>
        <div class="field"><label>时间 / 考场 / 备注（可选）</label><input name="location" value="${esc(isEdit ? (existingExam.location || "") : "")}" placeholder="例如：08:30-10:30 · 安宁校区 N2304 · 闭卷" /></div>
        <button class="primary-btn clay" type="submit">${isEdit ? "保存修改" : "保存倒计时"}</button>
        ${isEdit ? `<button class="danger-btn" id="deleteExamSheetBtn" type="button" style="width:100%;margin-top:8px;">删除该倒计时</button>` : ""}
      </form>
    `
  );
  document.getElementById("examForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      const payload = {
        title: f.title.value,
        date: f.date.value,
        type: f.type.value,
        location: f.location.value,
      };
      const res = isEdit
        ? await window.ClassEngine.updateExam(existingExam.id, payload, viewWeekOverride)
        : await window.ClassEngine.createExam(payload, viewWeekOverride);
      appState = res.state;
      closeSheet();
      renderAll();
      showToast(isEdit ? "已更新倒计时" : "已添加倒计时", f.title.value.trim(), ICONS.check);
    } catch (err) {
      showToast("无法保存", err.message, ICONS.bell);
    }
  });
  if (isEdit) {
    document.getElementById("deleteExamSheetBtn")?.addEventListener("click", async () => {
      const res = await window.ClassEngine.deleteExam(existingExam.id, viewWeekOverride);
      appState = res.state;
      closeSheet();
      renderAll();
      showToast("已删除倒计时", existingExam.title, ICONS.check);
    });
  }
}

function openOverridesSheet() {
  const list = Array.isArray(appState.settings.schedule_overrides) ? appState.settings.schedule_overrides : [];
  const wdNames = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
  const itemsHtml = list.length
    ? list
        .map(
          (o, idx) => `
          <div class="override-item">
            <div>
              <strong>${esc(o.date)}</strong> · ${o.mode === "holiday" ? "放假停课" : `调休按${wdNames[(o.fromWeekday || 1) - 1]}上课`}
              ${o.note ? `<div style="color:var(--ink-muted);font-size:11px;margin-top:2px;">${esc(o.note)}</div>` : ""}
            </div>
            <button class="exam-del-btn" data-ov-del="${idx}" type="button" title="删除">×</button>
          </div>
        `
        )
        .join("")
    : `<div style="font-size:12.5px;color:var(--ink-muted);margin-bottom:12px;">暂无调休或停课记录。遇到“周日补周三的课”或节假日放假时可在此添加。</div>`;

  const today = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const defaultDate = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;

  openSheet(
    "调休与节假日停课",
    `
      <div>${itemsHtml}</div>
      <form id="overrideForm" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border);">
        <div class="field-grid">
          <div class="field"><label>日期 *</label><input type="date" name="date" value="${defaultDate}" required /></div>
          <div class="field">
            <label>类型</label>
            <select name="mode" id="ovModeSel">
              <option value="swap">调休补课</option>
              <option value="holiday">节假日停课</option>
            </select>
          </div>
        </div>
        <div class="field" id="ovWeekdayWrap">
          <label>当天按星期几的课表上课</label>
          <select name="fromWeekday">
            ${wdNames.map((n, i) => `<option value="${i + 1}">${n}</option>`).join("")}
          </select>
        </div>
        <div class="field"><label>备注（可选）</label><input name="note" placeholder="例如：五一调休 / 国庆放假" /></div>
        <button class="primary-btn clay" type="submit">添加规则</button>
      </form>
    `
  );

  const modeSel = document.getElementById("ovModeSel");
  const wdWrap = document.getElementById("ovWeekdayWrap");
  modeSel.addEventListener("change", () => {
    wdWrap.style.display = modeSel.value === "holiday" ? "none" : "block";
  });

  document.querySelectorAll("[data-ov-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const idx = Number(btn.dataset.ovDel);
      const next = list.filter((_, i) => i !== idx);
      await patchSettings({ schedule_overrides: next });
      openOverridesSheet();
    });
  });

  document.getElementById("overrideForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const date = f.date.value;
    const mode = f.mode.value;
    const next = list.filter((x) => x.date !== date);
    next.push({
      date,
      mode,
      fromWeekday: mode === "swap" ? Number(f.fromWeekday.value) : 1,
      note: f.note.value.trim(),
    });
    next.sort((a, b) => a.date.localeCompare(b.date));
    await patchSettings({ schedule_overrides: next });
    showToast("调休规则已保存", `${date} 已生效`, ICONS.check);
    openOverridesSheet();
  });
}

function handleExportIcs() {
  if (!appState?.courses?.length) {
    showToast("暂无课程可导出", "请先添加或导入课程", ICONS.bell);
    return;
  }
  const ics = window.ClassEngine.exportIcs();
  if (window.AndroidBridge?.exportIcs) {
    window.AndroidBridge.exportIcs("classnote_schedule.ics", ics);
    showToast("已生成日历文件", "请在弹窗中选择系统日历完成导入", ICONS.download);
    return;
  }
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "classnote_schedule.ics";
  a.click();
  showToast("已导出日历文件", "打开 .ics 文件即可导入手机日历", ICONS.check);
}

/* ==========================================================================
   状态刷新
   ========================================================================== */
async function fetchState(refreshHeroAi = true) {
  appState = await window.ClassEngine.getState(viewWeekOverride);
  renderAll();
  if (refreshHeroAi && appState.meta.api_ready && appState.focus) {
    window.ClassEngine.fetchAiHeroReminder(appState).then((res) => {
      if (res && appState) {
        appState.ai_reminder = res;
        window.ClassEngine.syncAndroidNative(appState);
        if (activeTab === "today") renderToday();
      }
    });
  }
}

async function patchSettings(updates) {
  const res = await window.ClassEngine.patchSettings(updates, viewWeekOverride);
  appState = res.state;
  renderAll();
  if (appState.meta.api_ready && appState.focus) {
    window.ClassEngine.fetchAiHeroReminder(appState).then((rem) => {
      if (rem && appState) {
        appState.ai_reminder = rem;
        window.ClassEngine.syncAndroidNative(appState);
        if (activeTab === "today") renderToday();
      }
    });
  }
}

setInterval(async () => {
  if (!appState) return;
  const fresh = await window.ClassEngine.getState(viewWeekOverride);
  const prevRem = appState.ai_reminder;
  appState = fresh;
  if (prevRem?.aiGenerated) appState.ai_reminder = prevRem;
  document.getElementById("statusTime").textContent = appState.meta.clock_str;
  if (activeTab === "today") renderToday();
}, 20000);

window.onAndroidResume = function () {
  fetchState(false);
};

/* ==========================================================================
   底部抽屉：1) 作息时间编辑器   2) 添加/编辑课程（含 1-20 周网格点选）
   ========================================================================== */
function openSheet(title, bodyHtml) {
  document.getElementById("sheetTitle").textContent = title;
  document.getElementById("sheetBody").innerHTML = bodyHtml;
  document.getElementById("sheetBackdrop").classList.add("open");
  document.getElementById("bottomSheet").classList.add("open");
}

function closeSheet() {
  document.getElementById("sheetBackdrop").classList.remove("open");
  document.getElementById("bottomSheet").classList.remove("open");
}

function openPeriodTimesSheet() {
  const pt = appState.period_times;
  const rowsHtml = Array.from({ length: 12 }, (_, idx) => {
    const p = String(idx + 1);
    const [s, e] = pt[p] || ["08:00", "08:45"];
    return `
      <div class="period-editor-row">
        <span class="period-editor-label">第 ${p} 节</span>
        <input type="time" name="s_${p}" value="${esc(s)}" required />
        <span style="text-align:center;color:var(--ink-muted);">–</span>
        <input type="time" name="e_${p}" value="${esc(e)}" required />
      </div>
    `;
  }).join("");

  const html = `
    <div class="quick-row" style="margin-top:0;margin-bottom:12px;">
      <button type="button" class="subtle-btn" id="presetStdTime">08:00 常见作息</button>
      <button type="button" class="subtle-btn" id="presetLateTime">08:30 常见作息</button>
    </div>
    <form id="periodTimesForm">
      ${rowsHtml}
      <button type="submit" class="primary-btn clay" style="margin-top:14px;">保存作息时间</button>
    </form>
  `;

  openSheet("编辑作息时间（1–12 节）", html);

  const form = document.getElementById("periodTimesForm");
  const fillMap = (map) => {
    for (let i = 1; i <= 12; i++) {
      const k = String(i);
      form[`s_${k}`].value = map[k][0];
      form[`e_${k}`].value = map[k][1];
    }
  };
  document.getElementById("presetStdTime").addEventListener("click", () => fillMap(window.ClassEngine.DEFAULT_PERIOD_TIMES));
  document.getElementById("presetLateTime").addEventListener("click", () => fillMap(window.ClassEngine.LATE_PERIOD_TIMES));

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const updated = {};
    for (let i = 1; i <= 12; i++) {
      const k = String(i);
      const s = form[`s_${k}`].value;
      const en = form[`e_${k}`].value;
      if (!s || !en || en <= s) {
        showToast("时间有误", `第 ${k} 节的下课时间需晚于上课时间`, ICONS.bell);
        return;
      }
      updated[k] = [s, en];
    }
    await patchSettings({ period_times: updated });
    closeSheet();
    showToast("作息时间已更新", "课表与提醒已同步生效", ICONS.check);
  });
}

function openCourseFormSheet(course = null) {
  const isEdit = Boolean(course);
  const defaultWeeks = isEdit
    ? window.ClassEngine.normalizeWeeks(course)
    : Array.from({ length: 16 }, (_, i) => i + 1);

  const c = course || {
    name: "",
    teacher: "",
    location: "",
    weekday: appState.meta.weekday,
    start_period: 1,
    end_period: 2,
    weeks: defaultWeeks,
    color: "indigo",
    remind: true,
    notes: "",
  };

  let selectedWeeks = new Set(defaultWeeks);

  const weekdayOpts = appState.weekdays
    .map((w, i) => `<option value="${i + 1}" ${Number(c.weekday) === i + 1 ? "selected" : ""}>${w}</option>`)
    .join("");

  const swatches = Object.entries(appState.color_themes)
    .map(([k, v]) => `<button type="button" class="swatch ${c.color === k ? "selected" : ""}" data-color="${k}" title="${v.name}" style="background:${v.border};"></button>`)
    .join("");

  const weekCellsHtml = Array.from({ length: 20 }, (_, i) => {
    const w = i + 1;
    return `<button type="button" class="week-cell-btn ${selectedWeeks.has(w) ? "selected" : ""}" data-wk="${w}">${w}</button>`;
  }).join("");

  const html = `
    <form id="courseForm">
      <div class="field"><label>课程名称</label><input name="name" required placeholder="例如：高等数学（上）" value="${esc(c.name)}" /></div>
      <div class="field-grid">
        <div class="field"><label>上课教室</label><input name="location" placeholder="例如：明德楼 A204" value="${esc(c.location)}" /></div>
        <div class="field"><label>任课教师</label><input name="teacher" placeholder="选填" value="${esc(c.teacher)}" /></div>
      </div>
      <div class="field-grid">
        <div class="field"><label>星期</label><select name="weekday">${weekdayOpts}</select></div>
        <div class="field-grid" style="gap:6px;">
          <div class="field"><label>开始节</label><input type="number" name="start_period" min="1" max="12" value="${c.start_period}" /></div>
          <div class="field"><label>结束节</label><input type="number" name="end_period" min="1" max="12" value="${c.end_period}" /></div>
        </div>
      </div>

      <div class="field">
        <label>上课周次：<strong id="weekSummaryLabel" style="color:var(--clay);">${esc(window.ClassEngine.formatWeeksSummary(Array.from(selectedWeeks)))}</strong></label>
        <div class="week-quick-pills">
          <button type="button" class="mini-pill-btn" data-wpreset="1-16">1–16周</button>
          <button type="button" class="mini-pill-btn" data-wpreset="odd">单周</button>
          <button type="button" class="mini-pill-btn" data-wpreset="even">双周</button>
          <button type="button" class="mini-pill-btn" data-wpreset="1-8">1–8周</button>
          <button type="button" class="mini-pill-btn" data-wpreset="9-16">9–16周</button>
          <button type="button" class="mini-pill-btn" data-wpreset="clear">清空</button>
        </div>
        <div class="week-picker-grid" id="weekPickerGrid">${weekCellsHtml}</div>
      </div>

      <div class="field">
        <label>色系</label>
        <div class="color-swatches" id="swatchRow">${swatches}</div>
        <input type="hidden" name="color" value="${esc(c.color)}" />
      </div>
      <div class="field"><label>课前备忘</label><input name="notes" placeholder="选填，如必带物品或预习要点" value="${esc(c.notes)}" /></div>
      <div class="row-flex" style="margin: 12px 0 4px 0;">
        <span class="row-label">开启课前提醒</span>
        <label class="switch"><input type="checkbox" name="remind" ${c.remind !== false ? "checked" : ""} /><span class="switch-track"></span></label>
      </div>
      <button type="submit" class="primary-btn clay">${isEdit ? "保存修改" : "添加到课表"}</button>
      ${isEdit ? `<button type="button" class="danger-btn" id="deleteCourseBtn" style="margin-top:8px;">删除课程</button>` : ""}
    </form>
  `;

  openSheet(isEdit ? "编辑课程" : "添加课程", html);

  const form = document.getElementById("courseForm");
  const syncWeekUI = () => {
    document.querySelectorAll("#weekPickerGrid .week-cell-btn").forEach((btn) => {
      btn.classList.toggle("selected", selectedWeeks.has(Number(btn.dataset.wk)));
    });
    document.getElementById("weekSummaryLabel").textContent =
      window.ClassEngine.formatWeeksSummary(Array.from(selectedWeeks));
  };

  document.querySelectorAll("#weekPickerGrid .week-cell-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const w = Number(btn.dataset.wk);
      if (selectedWeeks.has(w)) selectedWeeks.delete(w);
      else selectedWeeks.add(w);
      syncWeekUI();
    });
  });

  document.querySelectorAll("[data-wpreset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = btn.dataset.wpreset;
      selectedWeeks.clear();
      if (p === "1-16") for (let i = 1; i <= 16; i++) selectedWeeks.add(i);
      else if (p === "odd") for (let i = 1; i <= 16; i += 2) selectedWeeks.add(i);
      else if (p === "even") for (let i = 2; i <= 16; i += 2) selectedWeeks.add(i);
      else if (p === "1-8") for (let i = 1; i <= 8; i++) selectedWeeks.add(i);
      else if (p === "9-16") for (let i = 9; i <= 16; i++) selectedWeeks.add(i);
      syncWeekUI();
    });
  });

  document.querySelectorAll("#swatchRow .swatch").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#swatchRow .swatch").forEach((b) => b.classList.remove("selected"));
      btn.classList.add("selected");
      form.color.value = btn.dataset.color;
    });
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      name: form.name.value.trim(),
      teacher: form.teacher.value.trim(),
      location: form.location.value.trim(),
      weekday: Number(form.weekday.value),
      start_period: Number(form.start_period.value),
      end_period: Number(form.end_period.value),
      weeks: Array.from(selectedWeeks).sort((a, b) => a - b),
      color: form.color.value,
      notes: form.notes.value.trim(),
      remind: form.remind.checked,
    };
    try {
      const res = isEdit
        ? await window.ClassEngine.updateCourse(c.id, payload, viewWeekOverride)
        : await window.ClassEngine.createCourse(payload, viewWeekOverride);
      appState = res.state;
      closeSheet();
      renderAll();
      showToast(isEdit ? "已保存修改" : "已添加课程", `${payload.name}（${window.ClassEngine.formatWeeksSummary(payload.weeks)}）`, ICONS.check);
    } catch (err) {
      showToast("无法保存", err.message, ICONS.bell);
    }
  });

  if (isEdit) {
    document.getElementById("deleteCourseBtn").addEventListener("click", async () => {
      const res = await window.ClassEngine.deleteCourse(c.id, viewWeekOverride);
      appState = res.state;
      closeSheet();
      renderAll();
      showToast("已删除课程", `已移除《${c.name}》`, ICONS.check);
    });
  }
}

/* ==========================================================================
   Tab 1: 今日
   ========================================================================== */
function renderToday() {
  const { meta, courses, focus, ai_reminder, today_items, color_themes, settings, personas, exams = [] } = appState;
  const el = document.getElementById("view-today");

  // 首次使用的纯净引导空态
  if (!courses.length) {
    el.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="serif-title">${esc(meta.greeting)}</h1>
          <div class="page-subtitle">第 ${meta.current_week} 周 · ${esc(meta.weekday_name)} · ${esc(meta.clock_str)}</div>
        </div>
      </div>
      <div class="empty-card" style="margin-top:16px;">
        <div class="claude-mark">${ICONS.sparkle}</div>
        <div class="empty-title">开始整理你的学期课表</div>
        <div class="empty-sub">支持网页链接直采、粘贴文本、上传截图或 PDF 识别，或手动添加课程。</div>
        <div class="quick-row" style="margin-top:18px;">
          <button class="primary-btn clay" id="emptyImportBtn" type="button" style="margin-top:0;">智能导课</button>
          <button class="subtle-btn" id="emptyAddBtn" type="button">${ICONS.plus} 手动添加</button>
        </div>
      </div>
    `;
    document.getElementById("emptyImportBtn").addEventListener("click", () => {
      aiMode = "import";
      switchTab("ai");
    });
    document.getElementById("emptyAddBtn").addEventListener("click", () => openCourseFormSheet(null));
    return;
  }

  let alertHtml = "";
  if (focus && focus.status.state === "soon" && focus.course.remind !== false) {
    alertHtml = `
      <div class="alert-strip">
        <span class="pulse-dot"></span>
        <div>
          <div class="alert-text-main">距《${esc(focus.course.name)}》开课还有 ${focus.status.diff} 分钟</div>
          <div class="alert-text-sub">${esc(focus.course.location || "请确认上课教室")} · 第 ${focus.course.start_period}-${focus.course.end_period} 节</div>
        </div>
      </div>
    `;
  }

  let heroHtml = "";
  if (focus) {
    const c = focus.course;
    const st = focus.status;
    const dayTag = st.day_offset > 0 ? `${st.day_prefix} ` : "";
    const eyebrow =
      st.state === "ongoing"
        ? "正在上课"
        : st.state === "soon"
        ? "即将开课"
        : st.day_offset > 0
        ? "下节课程"
        : "今日下节课";
    const countdown = st.label.includes("·") ? st.label.split("·")[1].trim() : st.label;
    const itemsHtml = (ai_reminder?.items || [])
      .map((item) => `<span class="check-pill">${ICONS.check}${esc(item)}</span>`)
      .join("");

    heroHtml = `
      <div class="hero-card">
        <div class="hero-eyebrow-row">
          <span class="hero-eyebrow">${ICONS.sparkle} ${eyebrow} · ${dayTag}${st.start_str}–${st.end_str}</span>
          <span class="hero-countdown">${esc(countdown)}</span>
        </div>
        <h2 class="hero-title">${esc(c.name)}</h2>
        <div class="hero-meta">
          ${c.location ? `<span class="meta-item">${ICONS.pin}${esc(c.location)}</span>` : ""}
          ${c.teacher ? `<span class="meta-item">${ICONS.user}${esc(c.teacher)}</span>` : ""}
          <span class="meta-item">${ICONS.clock}第 ${c.start_period}-${c.end_period} 节 · ${esc(window.ClassEngine.formatWeeksSummary(c.weeks))}</span>
        </div>
        <div class="ai-note-box">
          <div class="ai-note-header">
            <span class="ai-brand">${ICONS.sparkle} 课前建议</span>
            <button class="persona-switch-btn" id="cyclePersonaBtn" type="button">${esc(settings.persona)}</button>
          </div>
          <div class="ai-note-text">${esc(ai_reminder?.message || "提前做好课前准备。")}</div>
          <div class="checklist-row">${itemsHtml}</div>
        </div>
        <div class="quick-row">
          <button class="subtle-btn" id="heroAddBtn" type="button">${ICONS.plus} 添加课程</button>
          <button class="subtle-btn" id="heroBriefBtn" type="button">${ICONS.sparkle} 今日规划</button>
        </div>
      </div>
    `;
  } else {
    heroHtml = `
      <div class="hero-card">
        <div class="hero-eyebrow-row">
          <span class="hero-eyebrow">${ICONS.sparkle} 近期无待上课程</span>
        </div>
        <h2 class="hero-title">享受这段自由时光</h2>
        <div class="hero-meta"><span class="meta-item">未来两周内未排课，可在「课表」查看或添加其他周次课程</span></div>
      </div>
    `;
  }

  let timelineHtml = "";
  if (!today_items.length) {
    timelineHtml = `
      <div class="empty-card">
        <div class="empty-title" style="margin-top:0;">今天无课</div>
        <div class="empty-sub">可在「课表」切换周次查看整学期排课</div>
      </div>
    `;
  } else {
    timelineHtml = `<div class="timeline-list">${today_items
      .map(({ course: c, status: st }) => {
        const theme = color_themes[c.color] || color_themes.indigo;
        const badgeText =
          st.state === "soon" ? `${st.diff} 分钟后` : st.state === "ongoing" ? "上课中" : st.state === "finished" ? "已下课" : "待上课";
        return `
          <div class="timeline-item ${st.state === "finished" ? "finished" : ""}" data-course-id="${c.id}">
            <div class="tl-time">
              <span class="tl-start">${st.start_str}</span>
              <span class="tl-end">${st.end_str}</span>
            </div>
            <div class="tl-accent" style="background:${theme.border};"></div>
            <div class="tl-content">
              <div class="tl-top">
                <div class="tl-name">${esc(c.name)}</div>
                <span class="tl-tag ${st.state}">${badgeText}</span>
              </div>
              <div class="tl-meta">
                ${c.location ? `<span>${esc(c.location)}</span>` : ""}
                ${c.teacher ? `<span>${esc(c.teacher)}</span>` : ""}
                <span>第 ${c.start_period}-${c.end_period} 节</span>
                <span>${esc(window.ClassEngine.formatWeeksSummary(c.weeks))}</span>
              </div>
              ${c.notes ? `<div class="tl-note">${esc(c.notes)}</div>` : ""}
            </div>
          </div>
        `;
      })
      .join("")}</div>`;
  }

  const examHtml = exams.length
    ? `<div class="exam-list">${exams
        .map((ex) => {
          const dayTxt = ex.daysLeft === 0 ? "今天" : ex.daysLeft < 0 ? "已结束" : `${ex.daysLeft} 天后`;
          const urgent = ex.daysLeft <= 3 ? "urgent" : "";
          return `
            <div class="exam-item" data-exam-id="${esc(ex.id)}">
              <div class="exam-info">
                <div class="exam-title">${esc(ex.title)}</div>
                <div class="exam-sub">${esc(ex.type || "考试")} · ${esc(ex.date)}${ex.location ? ` · ${esc(ex.location)}` : ""}</div>
              </div>
              <div class="exam-right">
                <span class="exam-days ${urgent}">${dayTxt}</span>
                <button class="exam-del-btn" data-exam-del="${esc(ex.id)}" type="button" title="删除">×</button>
              </div>
            </div>
          `;
        })
        .join("")}</div>`
    : "";

  const overridePillHtml = meta.override_label
    ? `<div class="override-pill">${esc(meta.override_label)}</div>`
    : "";

  el.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="serif-title">${esc(meta.greeting)}</h1>
        <div class="page-subtitle">第 ${meta.current_week} 周 · ${esc(meta.weekday_name)} · ${esc(meta.clock_str)}</div>
        ${overridePillHtml}
      </div>
    </div>
    ${alertHtml}
    ${heroHtml}
    <div class="section-bar">
      <span class="section-heading">考试与 DDL 倒计时${exams.length ? `（${exams.length}）` : ""}</span>
      <div style="display:flex;gap:6px;align-items:center;">
        ${exams.length >= 2 ? `<button class="persona-switch-btn" id="clearExamsBtn" type="button">清空</button>` : ""}
        <button class="persona-switch-btn" id="addExamBtn" type="button">+ 添加</button>
      </div>
    </div>
    ${examHtml || `<div style="font-size:12px;color:var(--ink-muted);margin:0 2px 14px;">暂无考试或截止日期，点击右上角「+ 添加」或直接发给 AI 助手自动录入</div>`}
    <div class="section-bar">
      <span class="section-heading">今日课程（${esc(meta.weekday_name)}）</span>
      <span class="section-meta">${meta.remaining_today} 节待上 / 共 ${meta.total_today} 节</span>
    </div>
    ${timelineHtml}
  `;

  document.getElementById("heroAddBtn")?.addEventListener("click", () => openCourseFormSheet(null));
  document.getElementById("addExamBtn")?.addEventListener("click", () => openExamFormSheet(null));
  document.getElementById("clearExamsBtn")?.addEventListener("click", async () => {
    const res = await window.ClassEngine.clearExams(viewWeekOverride);
    appState = res.state;
    renderAll();
    showToast("已清空倒计时", "可重新添加或粘贴教务考试表给 AI 助手", ICONS.check);
  });
  el.querySelectorAll(".exam-item").forEach((card) => {
    card.addEventListener("click", () => {
      const found = exams.find((x) => x.id === card.dataset.examId);
      if (found) openExamFormSheet(found);
    });
  });
  el.querySelectorAll("[data-exam-del]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const res = await window.ClassEngine.deleteExam(btn.dataset.examDel, viewWeekOverride);
      appState = res.state;
      renderAll();
      showToast("已删除倒计时", "列表已更新", ICONS.check);
    });
  });
  document.getElementById("cyclePersonaBtn")?.addEventListener("click", async () => {
    const idx = personas.indexOf(settings.persona);
    const next = personas[(idx + 1) % personas.length];
    await patchSettings({ persona: next });
    showToast("语气已切换", `当前提醒风格：${next}`, ICONS.sparkle);
  });
  document.getElementById("heroBriefBtn")?.addEventListener("click", () => {
    aiMode = "chat";
    switchTab("ai");
    sendChatMessage("生成今日日程简报");
  });
  el.querySelectorAll(".timeline-item").forEach((card) => {
    card.addEventListener("click", () => {
      const course = appState.courses.find((x) => x.id === card.dataset.courseId);
      if (course) openCourseFormSheet(course);
    });
  });
}

/* ==========================================================================
   Tab 2: 本周课表（支持多周次切换、回本周、非本周课程灰显）
   ========================================================================== */
function renderWeek() {
  const { meta, week_courses, non_week_courses, settings, color_themes, period_times, weekdays } = appState;
  const el = document.getElementById("view-week");
  const showWeekend = Boolean(settings.show_weekend);
  const showNonWeek = settings.show_non_current_week !== false;
  const daysCount = showWeekend ? 7 : 5;
  const isCurrentWeek = meta.view_week === meta.current_week;

  const visibleList = showNonWeek ? [...week_courses, ...non_week_courses] : week_courses;
  let maxPeriod = 10;
  for (const c of visibleList) {
    if (Number(c.end_period) > maxPeriod) maxPeriod = Math.min(12, Number(c.end_period));
  }
  const colTemplate = `26px repeat(${daysCount}, minmax(0, 1fr))`;

  let headHtml = `<div style="font-size:10px;color:var(--ink-muted);text-align:center;">节</div>`;
  for (let d = 1; d <= daysCount; d++) {
    const isTodayCol = isCurrentWeek && d === meta.weekday;
    headHtml += `<div class="day-head ${isTodayCol ? "today" : ""}">${weekdays[d - 1]}</div>`;
  }

  let bodyHtml = "";
  for (let p = 1; p <= maxPeriod; p++) {
    const hm = (period_times[String(p)] || [""])[0];
    bodyHtml += `
      <div class="period-col" data-edit-times="1" style="grid-column:1;grid-row:${p};">
        <span class="period-idx">${p}</span>
        <span class="period-hm">${hm}</span>
      </div>
    `;
    for (let d = 1; d <= daysCount; d++) {
      bodyHtml += `<div class="empty-cell" style="grid-column:${d + 1};grid-row:${p};"></div>`;
    }
  }

  const activeIdSet = new Set(week_courses.map((c) => c.id));
  const occupiedSlots = new Set();

  // 1. 本周课程：仅在同周真实冲突时显示底部叠课条，不再把其他周次的非本周课计入虚标数字
  for (const c of week_courses) {
    const wd = Number(c.weekday);
    if (wd > daysCount) continue;
    const sp = Math.max(1, Number(c.start_period));
    const ep = Math.min(maxPeriod, Number(c.end_period));
    let overlapsRendered = false;
    for (let p = sp; p <= ep; p++) {
      if (occupiedSlots.has(`${wd}-${p}`)) { overlapsRendered = true; break; }
    }
    if (overlapsRendered) continue;
    for (let p = sp; p <= ep; p++) occupiedSlots.add(`${wd}-${p}`);

    const sameWeekPeers = week_courses.filter((x) =>
      Number(x.weekday) === wd &&
      !(Number(x.end_period) < sp || Number(x.start_period) > ep)
    );
    const stackList = sameWeekPeers.length ? sameWeekPeers : [c];
    const extraCount = stackList.length - 1;
    const span = Math.max(1, ep - sp + 1);
    const theme = color_themes[c.color] || color_themes.indigo;
    const stackLabel = daysCount <= 5 ? `另有${extraCount}门` : `+${extraCount}门`;

    const rawLoc = (c.location || "").trim();
    const shortLoc = span >= 4
      ? rawLoc
      : (rawLoc.replace(/^[\u4e00-\u9fa5]{1,6}校区[\s·\-]*/, "").trim() || rawLoc);
    const roomHtml = shortLoc
      ? `<div class="grid-course-room">${esc(shortLoc)}</div>`
      : `<div class="grid-course-loc">${esc(window.ClassEngine.formatWeeksSummary(c.weeks))}</div>`;

    bodyHtml += `
      <div class="grid-course ${span >= 4 ? "tall" : ""} ${extraCount > 0 ? "has-stack" : ""}" data-course-id="${c.id}" data-stack-ids="${stackList.map((x) => x.id).join(",")}" style="
        grid-column:${wd + 1};
        grid-row:${sp} / span ${span};
        background:${theme.bg};
        border-left-color:${theme.border};
        color:${theme.text};
      ">
        <div class="grid-course-name">${esc(c.name)}</div>
        ${roomHtml}
        ${extraCount > 0 ? `<div class="stack-foot">${stackLabel}</div>` : ""}
      </div>
    `;
  }

  // 2. 非本周课程：短课优先渲染（防止全天实训课覆盖常规周），底部清晰显示 +N门 / 另有N门
  if (showNonWeek) {
    const sortedNonWeek = [...non_week_courses].sort(
      (a, b) => (Number(a.end_period) - Number(a.start_period)) - (Number(b.end_period) - Number(b.start_period))
    );
    for (const c of sortedNonWeek) {
      const wd = Number(c.weekday);
      if (wd > daysCount) continue;
      const sp = Math.max(1, Number(c.start_period));
      const ep = Math.min(maxPeriod, Number(c.end_period));
      let overlapsOccupied = false;
      for (let p = sp; p <= ep; p++) {
        if (occupiedSlots.has(`${wd}-${p}`)) { overlapsOccupied = true; break; }
      }
      if (overlapsOccupied) continue;
      for (let p = sp; p <= ep; p++) occupiedSlots.add(`${wd}-${p}`);

      const peers = non_week_courses.filter((x) =>
        Number(x.weekday) === wd &&
        !(Number(x.end_period) < sp || Number(x.start_period) > ep) &&
        (Number(x.end_period) - Number(x.start_period)) < 7
      );
      const stackList = peers.length ? peers : [c];
      const extraCount = stackList.length - 1;
      const span = Math.max(1, ep - sp + 1);
      const stackLabel = daysCount <= 5 ? `另有${extraCount}门` : `+${extraCount}门`;

      bodyHtml += `
        <div class="grid-course non-current ${span >= 4 ? "tall" : ""} ${extraCount > 0 ? "has-stack" : ""}" data-course-id="${c.id}" data-stack-ids="${stackList.map((x) => x.id).join(",")}" style="
          grid-column:${wd + 1};
          grid-row:${sp} / span ${span};
        ">
          <span class="non-current-badge">非本周</span>
          <div class="grid-course-name">${esc(c.name)}</div>
          <div class="grid-course-loc">${esc(window.ClassEngine.formatWeeksSummary(c.weeks))}</div>
          ${extraCount > 0 ? `<div class="stack-foot">${stackLabel}</div>` : ""}
        </div>
      `;
    }
  }

  const weekBadgeHtml = isCurrentWeek
    ? `<span class="week-now-pill" style="cursor:default;">本周</span>`
    : `<button class="week-now-pill" id="backToCurWeekBtn" type="button">回第${meta.current_week}周</button>`;

  el.innerHTML = `
    <div class="week-toolbar">
      <div class="week-switcher">
        <button class="icon-btn" id="prevWeekBtn" type="button" aria-label="上一周">${ICONS.chevL}</button>
        <div class="week-label-wrap">
          <span class="week-label">第 ${meta.view_week} 周</span>
          ${weekBadgeHtml}
        </div>
        <button class="icon-btn" id="nextWeekBtn" type="button" aria-label="下一周">${ICONS.chevR}</button>
      </div>
      <div class="week-actions">
        <button class="icon-btn" id="editPeriodsBtn" type="button" title="修改上课时间">${ICONS.clock}</button>
        <button class="icon-btn primary" id="addCourseBtn" type="button" title="添加课程">${ICONS.plus}</button>
      </div>
    </div>

    <div class="week-subbar">
      <div class="segment-control compact">
        <button class="segment-btn ${!showWeekend ? "active" : ""}" id="segWorkday" type="button">周一至五</button>
        <button class="segment-btn ${showWeekend ? "active" : ""}" id="segAllweek" type="button">全周</button>
      </div>
      <button class="non-week-toggle ${showNonWeek ? "active" : ""}" id="toggleNonWeekBtn" type="button">
        ${showNonWeek ? "隐藏非本周" : "显示非本周"}
      </button>
    </div>

    <div class="week-grid-card">
      <div class="grid-header" style="grid-template-columns:${colTemplate};">${headHtml}</div>
      <div class="grid-body cols-${daysCount}" style="grid-template-columns:${colTemplate};grid-template-rows:repeat(${maxPeriod}, 48px);">${bodyHtml}</div>
    </div>
    <div class="grid-tip">轻点左侧节次可修改作息时间 · 轻点课程可编辑周次与详情</div>
  `;

  document.getElementById("prevWeekBtn").addEventListener("click", () => {
    viewWeekOverride = Math.max(1, meta.view_week - 1);
    fetchState(false);
  });
  document.getElementById("nextWeekBtn").addEventListener("click", () => {
    viewWeekOverride = Math.min(20, meta.view_week + 1);
    fetchState(false);
  });
  document.getElementById("backToCurWeekBtn")?.addEventListener("click", () => {
    viewWeekOverride = null;
    fetchState(false);
  });
  document.getElementById("segWorkday").addEventListener("click", () => { if (showWeekend) patchSettings({ show_weekend: false }); });
  document.getElementById("segAllweek").addEventListener("click", () => { if (!showWeekend) patchSettings({ show_weekend: true }); });
  document.getElementById("toggleNonWeekBtn").addEventListener("click", () => patchSettings({ show_non_current_week: !showNonWeek }));
  document.getElementById("editPeriodsBtn").addEventListener("click", openPeriodTimesSheet);
  document.getElementById("addCourseBtn").addEventListener("click", () => openCourseFormSheet(null));
  el.querySelectorAll("[data-edit-times]").forEach((node) => node.addEventListener("click", openPeriodTimesSheet));
  el.querySelectorAll(".grid-course").forEach((node) => {
    node.addEventListener("click", () => {
      const ids = (node.dataset.stackIds || "").split(",").filter(Boolean);
      const list = ids.map((id) => appState.courses.find((x) => x.id === id)).filter(Boolean);
      if (list.length > 1) {
        const html = `
          <div style="font-size:12.5px;color:var(--ink-muted);margin-bottom:10px;">该时间段共有 ${list.length} 门不同周次的课程，点击任意一门可查看或编辑：</div>
          <div class="preview-list">
            ${list.map((it) => `
              <div class="preview-item" data-pick-cid="${it.id}" style="cursor:pointer;">
                <div class="preview-name">${esc(it.name)} ${activeIdSet.has(it.id) ? `<span style="font-size:11px;color:var(--clay);font-weight:600;">· 本周</span>` : `<span style="font-size:11px;color:var(--ink-muted);">· 非本周</span>`}</div>
                <div class="preview-meta">第 ${it.start_period}-${it.end_period} 节 · ${esc(window.ClassEngine.formatWeeksSummary(it.weeks))}${it.location ? ` · ${esc(it.location)}` : ""}${it.teacher ? ` · ${esc(it.teacher)}` : ""}</div>
              </div>
            `).join("")}
          </div>
        `;
        openSheet("该时段全部课程", html);
        document.querySelectorAll("[data-pick-cid]").forEach((row) => {
          row.addEventListener("click", () => {
            const target = appState.courses.find((x) => x.id === row.dataset.pickCid);
            if (target) openCourseFormSheet(target);
          });
        });
        return;
      }
      const course = appState.courses.find((x) => x.id === node.dataset.courseId);
      if (course) openCourseFormSheet(course);
    });
  });
}

/* ==========================================================================
   Tab 3: 助手（三段式固定布局：顶栏固定 + 中间独立滚动 + 底部输入框固定）
   ========================================================================== */
async function sendChatMessage(question) {
  const q = question.trim();
  if (!q || isChatSending) return;
  isChatSending = true;
  const recentHistory = chatHistory.slice(-8).map((m) => ({ role: m.role, content: m.content }));
  chatHistory.push({ role: "user", content: q });
  renderAI();
  scrollChatToBottom();

  try {
    const res = await window.ClassEngine.chat(q, recentHistory);
    chatHistory.push({
      role: "assistant",
      content: res.answer,
      source: res.source,
      apiError: res.apiError || null,
      actions: Array.isArray(res.actions) ? res.actions : [],
    });
    if (res.stateChanged && res.state) {
      appState = res.state;
      applyTheme(appState.settings.theme);
      renderToday();
      renderWeek();
      renderSettings();
      const okActs = (res.actions || []).filter((a) => a.ok);
      if (okActs.length) {
        showToast("AI 已自动完成操作", okActs.map((a) => a.label).slice(0, 2).join(" · "), ICONS.sparkle);
      }
    }
  } catch (err) {
    chatHistory.push({
      role: "assistant",
      content: "暂时无法完成回复，请检查网络连接或 AI 服务设置。",
      source: "课小助",
      apiError: String(err.message || err),
      actions: [],
    });
  } finally {
    isChatSending = false;
    renderAI();
    scrollChatToBottom();
  }
}

function scrollChatToBottom() {
  const body = document.getElementById("aiScrollBody");
  if (!body) return;
  setTimeout(() => { body.scrollTop = body.scrollHeight; }, 30);
}

function renderAI() {
  const el = document.getElementById("view-ai");
  const { weekdays, meta, settings } = appState;

  const statusText = meta.api_ready ? settings.api_model : "未配置 AI 模型";

  const topFixedHtml = `
    <div class="ai-top-fixed">
      <div class="segment-control">
        <button class="segment-btn ${aiMode === "chat" ? "active" : ""}" id="aiTabChat" type="button">对话规划</button>
        <button class="segment-btn ${aiMode === "import" ? "active" : ""}" id="aiTabImport" type="button">智能导课</button>
      </div>
      <div class="ai-status-row">
        <span class="ai-model-pill">
          <span class="mode-dot ${meta.api_ready ? "clay" : ""}"></span>
          ${esc(statusText)}
        </span>
        <button class="text-link-btn" id="aiConfigApiLink" type="button">${meta.api_ready ? "切换模型" : "配置 AI 服务"}</button>
      </div>
    </div>
  `;

  if (aiMode === "chat") {
    const quickPrompts = [
      "生成今日日程简报",
      "1月5号操作系统期末考在N2501，帮我加倒计时",
      "查一下近期考试和 DDL",
      "帮我规划本周自习时间",
    ];
    const chipsHtml = quickPrompts.map((q) => `<button class="prompt-chip" data-q="${esc(q)}" type="button">${esc(q)}</button>`).join("");

    const threadHtml = chatHistory
      .map((m) => {
        if (m.role === "user") return `<div class="msg-user">${esc(m.content)}</div>`;
        const errBlock = m.apiError ? `<div class="msg-error-box">${esc(m.apiError)}</div>` : "";
        const actionsBlock = Array.isArray(m.actions) && m.actions.length
          ? `<div class="ai-action-list">${m.actions
              .map(
                (a) =>
                  `<div class="ai-action-chip ${a.ok ? "ok" : "warn"}"><span>${a.ok ? "✓" : "!"}</span><div><strong>${esc(a.label)}</strong>${a.detail ? `<span>${esc(a.detail)}</span>` : ""}</div></div>`
              )
              .join("")}</div>`
          : "";
        return `
          <div class="msg-ai">
            <div class="msg-ai-avatar">${ICONS.sparkle}</div>
            <div class="msg-ai-body">
              ${errBlock}
              ${renderMiniMarkdown(m.content)}
              ${actionsBlock}
              <div class="msg-source">${esc(m.source || "课小助")}</div>
            </div>
          </div>
        `;
      })
      .join("");

    const thinkingHtml = isChatSending
      ? `<div class="msg-ai"><div class="msg-ai-avatar">${ICONS.sparkle}</div><div class="msg-ai-body"><p style="color:var(--ink-muted);">正在思考并执行…</p></div></div>`
      : "";

    el.innerHTML = `
      ${topFixedHtml}
      <div class="ai-scroll-body" id="aiScrollBody">
        <div class="ai-hero">
          <div class="claude-mark">${ICONS.sparkle}</div>
          <div class="ai-hero-title">今天想让我帮你做什么？</div>
          <div class="ai-hero-sub">支持自动填考试倒计时、改教室、设调休与日程规划</div>
        </div>
        <div class="prompt-chips">${chipsHtml}</div>
        <div class="chat-thread">${threadHtml}${thinkingHtml}</div>
      </div>
      <div class="composer-dock">
        <form class="composer-box" id="chatComposer">
          <input class="composer-input" id="chatInput" placeholder="例如：1月5号高数期末考在N2304，帮我加倒计时" autocomplete="off" ${isChatSending ? "disabled" : ""} />
          <button class="send-btn" type="submit" aria-label="发送" ${isChatSending ? "disabled" : ""}>${ICONS.send}</button>
        </form>
      </div>
    `;

    el.querySelectorAll(".prompt-chip").forEach((btn) => btn.addEventListener("click", () => sendChatMessage(btn.dataset.q)));
    document.getElementById("chatComposer").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("chatInput");
      const val = input.value;
      input.value = "";
      sendChatMessage(val);
    });
  } else {
    let resultHtml = "";
    if (parsedError && !parsedPreview.length) {
      resultHtml = `<div class="card-panel"><div class="msg-error-box" style="margin-bottom:0;">${esc(parsedError)}</div></div>`;
    } else if (parsedPreview.length) {
      const errBlock = parsedError ? `<div class="msg-error-box">${esc(parsedError)}</div>` : "";
      resultHtml = `
        <div class="card-panel">
          <div class="panel-head">
            <span class="panel-title">识别结果（共 ${parsedPreview.length} 门）${parsedSource ? `<span style="font-size:11px;font-weight:500;color:var(--ink-muted);margin-left:6px;">${esc(parsedSource)}</span>` : ""}</span>
            <div style="display:flex;gap:10px;align-items:center;">
              ${parsedDebugInput ? `<button class="text-link-btn" id="copyDebugHtmlBtn" type="button">复制抓取数据</button>` : ""}
              <button class="text-link-btn" id="clearPreviewBtn" type="button">清空</button>
            </div>
          </div>
          ${errBlock}
          <div class="preview-list">
            ${parsedPreview
              .map(
                (item) => `
                <div class="preview-item">
                  <div class="preview-name">${esc(item.name)}</div>
                  <div class="preview-meta">
                    ${weekdays[item.weekday - 1]} 第 ${item.start_period}-${item.end_period} 节 · ${esc(window.ClassEngine.formatWeeksSummary(item.weeks))}
                    ${item.location ? ` · ${esc(item.location)}` : ""}${item.teacher ? ` · ${esc(item.teacher)}` : ""}
                    ${item.conflict_with ? `<span style="color:var(--danger);"> · 与《${esc(item.conflict_with)}》重叠</span>` : `<span style="color:var(--sage);"> · 可导入</span>`}
                  </div>
                </div>
              `
              )
              .join("")}
          </div>
          <button class="primary-btn clay" id="confirmImportBtn" type="button">确认导入课表</button>
        </div>
      `;
    }

    el.innerHTML = `
      ${topFixedHtml}
      <div class="ai-scroll-body" id="aiScrollBody">
        <div class="card-panel">
          <div class="panel-head">
            <span class="panel-title">文字 / 教务文本解析</span>
          </div>
          <textarea class="editorial-textarea" id="nlpTextarea" placeholder="每行一门课，支持多段与单双周，例如：&#10;周二第3-4节 大学物理 理学楼B202 郑老师 1-4,7-12周&#10;周四第5-6节 概率论 明德楼A305 2-14双周"></textarea>
          <button class="primary-btn" id="parseTextBtn" type="button">${ICONS.sparkle} 解析文字课表</button>
        </div>

        <div class="card-panel">
          <div class="panel-head">
            <span class="panel-title">教务网页登录抓取（HTML）</span>
            <span style="font-size:11px;color:var(--sage);font-weight:600;">支持登录 + API 识别</span>
          </div>
          <div class="field" style="margin-bottom:0;"><input type="url" id="htmlUrlInput" value="${esc(localStorage.getItem("classnote_last_edu_url") || "")}" placeholder="输入学校教务网址，如 https://jwxt.xxx.edu.cn" autocomplete="off" /></div>
          <div style="font-size:12px;color:var(--ink-muted);margin-top:8px;line-height:1.5;">内置浏览器支持扫码/账号登录教务系统；进入课表页后点底部「抓取当前页课表」，自动提取页面与 iframe 表格交由 AI 解析。</div>
          <button class="primary-btn clay" id="openEduBrowserBtn" type="button" style="margin-top:12px;">${ICONS.sparkle} 打开教务网页登录并抓取</button>
          <button class="subtle-btn" id="parseUrlBtn" type="button" style="width:100%;margin-top:8px;justify-content:center;">无需登录的公开链接 · 直接抓取</button>
        </div>

        <div class="card-panel">
          <div class="panel-head">
            <span class="panel-title">课表截图 / PDF 识别</span>
          </div>
          <label class="upload-zone" for="imgFileInput">
            <div class="upload-icon-circle">${ICONS.upload}</div>
            <div class="upload-title">选择课表截图或 PDF 文件</div>
            <div class="upload-sub">支持 PNG / JPG / 多页 PDF（自动分批识别全部页面）· 需配置视觉模型</div>
          </label>
          <input type="file" id="imgFileInput" accept="image/*,.pdf,application/pdf" style="display:none;" />
          <button class="subtle-btn" id="pickPdfBtn" type="button" style="width:100%;margin-top:10px;justify-content:center;">${ICONS.upload} 直接选择 PDF 课表文件</button>
        </div>

        ${resultHtml}
      </div>
    `;

    document.getElementById("parseTextBtn").addEventListener("click", async () => {
      const txt = document.getElementById("nlpTextarea").value.trim();
      if (!txt) {
        showToast("请输入课程文本", "支持多行粘贴，包含星期、节次、教室与周次即可", ICONS.sparkle);
        return;
      }
      const btn = document.getElementById("parseTextBtn");
      btn.disabled = true;
      btn.textContent = "解析中…";
      try {
        const looksLikeUrl = /^https?:\/\/\S+$/i.test(txt);
        const looksLikeHtml = /<(table|tr|td|html|body)\b/i.test(txt);
        const res = looksLikeUrl
          ? await window.ClassEngine.parseUrl(txt)
          : looksLikeHtml
          ? await window.ClassEngine.parseHtml(txt)
          : await window.ClassEngine.parseText(txt);
        parsedPreview = res.courses;
        parsedSource = res.source;
        parsedError = res.apiError || "";
        parsedDebugInput = res.debugInput || "";
        renderAI();
        scrollChatToBottom();
      } catch (err) {
        showToast("解析失败", err.message, ICONS.bell);
        renderAI();
      }
    });

    document.getElementById("openEduBrowserBtn")?.addEventListener("click", () => {
      const urlVal = document.getElementById("htmlUrlInput")?.value.trim() || "";
      if (urlVal) {
        try { localStorage.setItem("classnote_last_edu_url", urlVal); } catch (_) {}
      }
      if (window.AndroidBridge?.openEduBrowser) {
        window.AndroidBridge.openEduBrowser(urlVal);
      } else {
        showToast("请在安卓 App 中使用", "内置教务登录浏览器需要安卓原生 WebView 支持", ICONS.bell);
      }
    });

    document.getElementById("parseUrlBtn")?.addEventListener("click", async () => {
      const urlVal = document.getElementById("htmlUrlInput")?.value.trim() || "";
      if (urlVal) { try { localStorage.setItem("classnote_last_edu_url", urlVal); } catch (_) {} }
      if (!urlVal) {
        showToast("请输入网页链接", "请粘贴可访问的课表网页 URL 后再识别", ICONS.sparkle);
        return;
      }
      const btn = document.getElementById("parseUrlBtn");
      btn.disabled = true;
      btn.textContent = "正在抓取并识别…";
      try {
        const res = await window.ClassEngine.parseUrl(urlVal);
        parsedPreview = res.courses || [];
        parsedSource = res.source || "";
        parsedError = res.apiError || "";
        parsedDebugInput = res.debugInput || "";
        renderAI();
        scrollChatToBottom();
        if (parsedPreview.length) {
          showToast("网页识别完成", `共提取 ${parsedPreview.length} 门课程，请确认后导入`, ICONS.check);
        }
      } catch (err) {
        showToast("网页识别失败", err.message, ICONS.bell);
        renderAI();
      }
    });

    document.getElementById("pickPdfBtn")?.addEventListener("click", () => {
      if (window.AndroidBridge?.pickPdfForImport) {
        window.AndroidBridge.pickPdfForImport();
      } else {
        const inp = document.getElementById("imgFileInput");
        if (inp) {
          inp.setAttribute("accept", ".pdf,application/pdf");
          inp.click();
          setTimeout(() => inp.setAttribute("accept", "image/*,.pdf,application/pdf"), 500);
        }
      }
    });

    document.getElementById("imgFileInput").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name || "");
      if (isPdf) {
        if (window.AndroidBridge?.renderPdfBase64Async) {
          showToast("正在解析 PDF 课表", "正在将 PDF 页面渲染为高清图片…", ICONS.sparkle);
          const reader = new FileReader();
          reader.onload = () => window.AndroidBridge.renderPdfBase64Async(reader.result);
          reader.onerror = () => showToast("读取失败", "无法读取 PDF 文件", ICONS.bell);
          reader.readAsDataURL(file);
        } else {
          showToast("请在安卓 App 中导入 PDF", "安卓客户端内置原生 PDF 渲染引擎，网页预览暂不支持离线 PDF 转图", ICONS.bell);
        }
        return;
      }
      showToast("正在压缩并识别截图", "已自动优化图片体积，正在提取课程信息…", ICONS.sparkle);
      try {
        const compressedDataUrl = await compressImageFile(file, 1600, 0.82);
        const res = await window.ClassEngine.parseImage(compressedDataUrl);
        parsedPreview = res.courses || [];
        parsedSource = res.source || "";
        parsedError = res.apiError || "";
        parsedDebugInput = res.debugInput || "";
        renderAI();
        scrollChatToBottom();
      } catch (err) {
        showToast("识别失败", err.message, ICONS.bell);
      }
    });

    document.getElementById("copyDebugHtmlBtn")?.addEventListener("click", async () => {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(parsedDebugInput);
        } else {
          const ta = document.createElement("textarea");
          ta.value = parsedDebugInput;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        showToast("已复制抓取数据", "可直接粘贴发给我，方便针对你校教务做 100% 精准适配", ICONS.check);
      } catch (_) {
        showToast("复制失败", "请重试", ICONS.bell);
      }
    });

    document.getElementById("clearPreviewBtn")?.addEventListener("click", () => {
      parsedPreview = [];
      parsedError = "";
      parsedDebugInput = "";
      renderAI();
    });

    document.getElementById("confirmImportBtn")?.addEventListener("click", async () => {
      const res = await window.ClassEngine.batchImport(parsedPreview, viewWeekOverride);
      appState = res.state;
      parsedPreview = [];
      parsedError = "";
      renderAll();
      showToast("导入完成", `已添加 ${res.added} 门课程${res.skipped ? `，跳过 ${res.skipped} 门冲突课程` : ""}`, ICONS.check);
    });
  }

  document.getElementById("aiTabChat").addEventListener("click", () => { aiMode = "chat"; renderAI(); scrollChatToBottom(); });
  document.getElementById("aiTabImport").addEventListener("click", () => { aiMode = "import"; renderAI(); });
  document.getElementById("aiConfigApiLink").addEventListener("click", () => switchTab("settings"));
}

/* ==========================================================================
   Tab 4: 设置（纯净正式版，零测试/调试控件）
   ========================================================================== */
function renderSettings() {
  const { settings, api_presets, personas, period_times, meta } = appState;
  const el = document.getElementById("view-settings");
  const sys = getNativeSystemStatus();

  const providerOpts = Object.keys(api_presets).map((p) => `<option value="${esc(p)}" ${settings.api_provider === p ? "selected" : ""}>${esc(p)}</option>`).join("");
  const personaOpts = personas.map((p) => `<option value="${esc(p)}" ${settings.persona === p ? "selected" : ""}>${esc(p)}</option>`).join("");
  const remindOpts = [5, 10, 15, 20, 30].map((m) => `<option value="${m}" ${Number(settings.remind_minutes) === m ? "selected" : ""}>提前 ${m} 分钟</option>`).join("");
  const isUnconfigured = settings.api_provider === "未配置";

  const firstClass = (period_times["1"] || ["08:00", "08:45"]).join("–");
  const fifthClass = (period_times["5"] || ["14:00", "14:45"]).join("–");

  const permRowsHtml = sys
    ? `
      <div class="settings-row">
        <div class="perm-row">
          <div><div class="row-label">通知权限</div><div class="row-sub">允许接收课前提醒</div></div>
          <button class="perm-badge ${sys.notifOk ? "ok" : "need"}" id="permNotifBtn" type="button">${sys.notifOk ? "已开启" : "去开启"}</button>
        </div>
        ${
          sys.supportsPromoted
            ? `<div class="perm-row">
                 <div><div class="row-label">系统实况通知</div><div class="row-sub">在系统状态栏与锁屏展示实时倒计时</div></div>
                 <button class="perm-badge ${sys.promotedOk ? "ok" : "need"}" id="permPromotedBtn" type="button">${sys.promotedOk ? "已开启" : "去开启"}</button>
               </div>`
            : ""
        }
        ${
          sys.isVivo
            ? `<div class="perm-row">
                 <div><div class="row-label">vivo 原子岛协议</div><div class="row-sub">${
                   sys.vivoIslandSupported
                     ? "已接入 OriginOS 原子岛 + 状态栏胶囊"
                     : "已内置官方 superx 协议（未上架白名单前自动走 Android 16 实况/日历联动）"
                 }</div></div>
                 <span class="perm-badge ${sys.vivoIslandSupported ? "ok" : "need"}">${sys.vivoIslandSupported ? "已激活" : "待白名单"}</span>
               </div>`
            : ""
        }
        <div class="perm-row">
          <div><div class="row-label">精准闹钟权限</div><div class="row-sub">保障课前到点准时提醒</div></div>
          <button class="perm-badge ${sys.exactAlarmOk ? "ok" : "need"}" id="permAlarmBtn" type="button">${sys.exactAlarmOk ? "已开启" : "去开启"}</button>
        </div>
        <div class="perm-row">
          <div><div class="row-label">系统日历权限</div><div class="row-sub">写入手机自带日历，自动联动系统原子岛提醒</div></div>
          <button class="perm-badge ${sys.calOk ? "ok" : "need"}" id="permCalBtn" type="button">${sys.calOk ? "已开启" : "去开启"}</button>
        </div>
        <div class="quick-row" style="margin-top:10px;">
          <button class="subtle-btn" id="previewIslandBtn" type="button">${ICONS.bell} 发送实况 / 原子岛预览</button>
        </div>
      </div>
    `
    : "";

  const apiMsgHtml = apiStatusMsg
    ? `<div class="api-status-msg ${apiStatusMsg.ok ? "ok" : "err"}">${esc(apiStatusMsg.text)}</div>`
    : "";

  el.innerHTML = `
    <div class="page-header" style="margin-bottom:10px;">
      <div>
        <h1 class="serif-title">设置</h1>
        <div class="page-subtitle">当前第 ${meta.current_week} 教学周</div>
      </div>
    </div>

    <div class="section-bar" style="margin-top:4px;">
      <span class="section-heading">系统通知与日历联动</span>
    </div>
    <div class="settings-group">
      <div class="settings-row">
        <div class="row-flex">
          <div>
            <div class="row-label">实况倒计时通知</div>
            <div class="row-sub">课前 2 小时与上课中自动在状态栏与锁屏显示</div>
          </div>
          <label class="switch">
            <input type="checkbox" id="setLiveNotif" ${settings.enable_live_notification !== false ? "checked" : ""} />
            <span class="switch-track"></span>
          </label>
        </div>
        <button class="primary-btn clay" id="syncSysCalBtn" type="button" style="margin-top:12px;">${ICONS.calendar} 同步课表至系统日历</button>
      </div>
      ${permRowsHtml}
    </div>

    <div class="section-bar">
      <span class="section-heading">学期与作息时间</span>
    </div>
    <div class="settings-group">
      <div class="settings-row">
        <div class="row-flex">
          <div>
            <div class="row-label">上课作息时间（1–12 节）</div>
            <div class="row-sub">第 1 节 ${esc(firstClass)} · 第 5 节 ${esc(fifthClass)}</div>
          </div>
          <button class="perm-badge need" id="openPeriodsFromSet" type="button">修改</button>
        </div>
      </div>
      <div class="settings-row">
        <div class="field">
          <label>学期第 1 周周一日期（自动推算当前教学周）</label>
          <input type="date" id="setSemStart" value="${esc(settings.semester_start)}" />
        </div>
        <div class="field-grid">
          <div class="field"><label>课前提醒</label><select id="setRemindMin">${remindOpts}</select></div>
          <div class="field"><label>提醒语气</label><select id="setPersona">${personaOpts}</select></div>
        </div>
        <div class="row-flex" style="margin-top:8px;">
          <div><div class="row-label">提醒音效</div><div class="row-sub">课前通知到达时播放提示音</div></div>
          <label class="switch"><input type="checkbox" id="setSound" ${settings.enable_sound !== false ? "checked" : ""} /><span class="switch-track"></span></label>
        </div>
        <button class="primary-btn" id="savePrefBtn" type="button">保存设置</button>
      </div>
    </div>

    <div class="section-bar">
      <span class="section-heading">AI 服务</span>
    </div>
    <div class="settings-group">
      <div class="settings-row">
        <div class="field"><label>模型服务商</label><select id="setProvider">${providerOpts}</select></div>
        <div id="apiFieldsWrap" style="${isUnconfigured ? "display:none;" : ""}">
          <div class="field"><label>接口地址</label><input id="setBaseUrl" value="${esc(settings.api_base_url || "")}" placeholder="https://api.deepseek.com/v1" /></div>
          <div class="field"><label>模型名称</label><input id="setModel" value="${esc(settings.api_model || "")}" placeholder="deepseek-chat" /></div>
          <div class="field"><label>API Key</label><input type="password" id="setApiKey" value="${esc(settings.api_key || "")}" placeholder="sk-..." /></div>
        </div>
        <button class="primary-btn clay" id="saveApiBtn" type="button">${isUnconfigured ? "保存" : "保存并验证"}</button>
        ${apiMsgHtml}
      </div>
    </div>

    <div class="section-bar"><span class="section-heading">外观与调休</span></div>
    <div class="settings-group">
      <div class="settings-row">
        <div class="field" style="margin-bottom:0;">
          <label>深色模式（方案一纯离线风格）</label>
          <select id="setThemeMode">
            <option value="auto" ${(settings.theme || "auto") === "auto" ? "selected" : ""}>跟随系统</option>
            <option value="light" ${settings.theme === "light" ? "selected" : ""}>暖纸浅色</option>
            <option value="dark" ${settings.theme === "dark" ? "selected" : ""}>暖灰深色</option>
          </select>
        </div>
      </div>
      <div class="settings-row">
        <div class="row-flex">
          <div>
            <div class="row-label">调休与节假日停课</div>
            <div class="row-sub">已设置 ${(settings.schedule_overrides || []).length} 条调休/停课规则</div>
          </div>
          <button class="perm-badge need" id="openOverridesBtn" type="button">管理</button>
        </div>
      </div>
    </div>

    <div class="section-bar"><span class="section-heading">课表备份与数据</span></div>
    <div class="quick-row" style="margin-top:0;">
      <button class="subtle-btn" id="exportJsonBtn" type="button">${ICONS.download} 导出 JSON</button>
      <button class="subtle-btn" id="importJsonBtn" type="button">${ICONS.plus} 导入 JSON</button>
    </div>
    <input type="file" id="importJsonInput" accept=".json,application/json" style="display:none;" />
    <div class="quick-row" style="margin-top:8px;">
      <button class="subtle-btn" id="exportIcsSetBtn" type="button">${ICONS.download} 导出 .ics</button>
      <button class="danger-btn" id="clearCoursesBtn" type="button">清空全部课程</button>
    </div>
  `;

  document.getElementById("setLiveNotif").addEventListener("change", (e) => patchSettings({ enable_live_notification: e.target.checked }));
  document.getElementById("syncSysCalBtn").addEventListener("click", syncToSystemCalendar);
  document.getElementById("openPeriodsFromSet").addEventListener("click", openPeriodTimesSheet);
  document.getElementById("exportIcsSetBtn").addEventListener("click", handleExportIcs);
  document.getElementById("setThemeMode")?.addEventListener("change", async (e) => {
    const mode = e.target.value;
    applyTheme(mode);
    await patchSettings({ theme: mode });
    showToast("主题已切换", mode === "dark" ? "暖灰深色模式" : mode === "light" ? "暖纸浅色模式" : "跟随系统外观", ICONS.check);
  });
  document.getElementById("openOverridesBtn")?.addEventListener("click", openOverridesSheet);
  document.getElementById("exportJsonBtn")?.addEventListener("click", handleExportJsonBackup);
  document.getElementById("importJsonBtn")?.addEventListener("click", () => document.getElementById("importJsonInput")?.click());
  document.getElementById("importJsonInput")?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const res = window.ClassEngine.importBackupJson(reader.result);
        appState = res.state;
        applyTheme(appState.settings.theme);
        renderAll();
        showToast("备份已恢复", `已导入 ${res.courseCount} 门课程${res.examCount ? `、${res.examCount} 条倒计时` : ""}`, ICONS.check);
      } catch (err) {
        showToast("导入失败", err.message, ICONS.bell);
      }
    };
    reader.readAsText(file, "utf-8");
  });

  if (sys) {
    document.getElementById("permNotifBtn")?.addEventListener("click", () => window.AndroidBridge.requestNotificationPermission());
    document.getElementById("permPromotedBtn")?.addEventListener("click", () => window.AndroidBridge.requestPromotedNotificationPermission());
    document.getElementById("permAlarmBtn")?.addEventListener("click", () => window.AndroidBridge.requestExactAlarmPermission());
    document.getElementById("permCalBtn")?.addEventListener("click", () => window.AndroidBridge.requestCalendarPermission());
    document.getElementById("previewIslandBtn")?.addEventListener("click", () => {
      if (!window.AndroidBridge?.previewLiveIsland) return;
      const focusCourse = appState?.focus?.course;
      const cName = focusCourse ? focusCourse.name.replace(/[■☆].*$/, "").trim() : "操作系统原理";
      const cSub = focusCourse?.location ? `${focusCourse.location} · 15分钟后开课` : "安宁校区 N2501 · 15分钟后开课";
      try {
        const res = JSON.parse(window.AndroidBridge.previewLiveIsland(cName, cSub, "15分") || "{}");
        if (res.ok) {
          const tip = res.vivoIslandSupported
            ? "已按 vivo 原子岛协议推送，请查看状态栏与锁屏"
            : res.promotable
            ? "已触发 Android 16 原生实况通知（请确认系统实况开关已开启）"
            : "已发送实况倒计时通知（vivo 原子岛白名单生效前将自动展示在通知栏）";
          showToast("实况通知已发出", tip, ICONS.bell);
        } else {
          showToast("发送失败", res.error || "请先开启通知权限", ICONS.bell);
        }
      } catch (err) {
        showToast("发送失败", err.message, ICONS.bell);
      }
    });
  }

  document.getElementById("savePrefBtn").addEventListener("click", async () => {
    viewWeekOverride = null;
    await patchSettings({
      semester_start: document.getElementById("setSemStart").value.trim(),
      remind_minutes: Number(document.getElementById("setRemindMin").value),
      persona: document.getElementById("setPersona").value,
      enable_sound: document.getElementById("setSound").checked,
    });
    showToast("设置已保存", "当前教学周与课前提醒已同步更新", ICONS.check);
  });

  document.getElementById("setProvider").addEventListener("change", (e) => {
    const prov = e.target.value;
    const preset = api_presets[prov] || {};
    const wrap = document.getElementById("apiFieldsWrap");
    const btn = document.getElementById("saveApiBtn");
    if (prov === "未配置") {
      wrap.style.display = "none";
      btn.textContent = "保存";
    } else {
      wrap.style.display = "block";
      btn.textContent = "保存并验证";
      document.getElementById("setBaseUrl").value = preset.base_url || "";
      document.getElementById("setModel").value = preset.model || "";
    }
  });

  document.getElementById("saveApiBtn").addEventListener("click", async () => {
    const formVals = {
      api_provider: document.getElementById("setProvider").value,
      api_base_url: document.getElementById("setBaseUrl")?.value.trim() || "",
      api_model: document.getElementById("setModel")?.value.trim() || "",
      api_key: document.getElementById("setApiKey")?.value.trim() || "",
    };
    const btn = document.getElementById("saveApiBtn");
    btn.disabled = true;
    btn.textContent = formVals.api_provider === "未配置" ? "保存中…" : "正在验证…";
    const res = await window.ClassEngine.verifyAndSaveApi(formVals);
    if (res.ok) {
      appState = res.state;
      apiStatusMsg = { ok: true, text: res.message };
      renderAll();
      showToast("已保存", res.message, ICONS.check);
    } else {
      apiStatusMsg = { ok: false, text: res.error };
      renderSettings();
    }
  });

  document.getElementById("clearCoursesBtn").addEventListener("click", () => {
    openSheet(
      "清空全部课程",
      `
        <p style="font-size:13.5px;color:var(--ink-secondary);line-height:1.6;margin-bottom:16px;">
          此操作将删除本机保存的所有课程记录，且无法撤销。确认要清空吗？
        </p>
        <div class="quick-row" style="margin-top:0;">
          <button type="button" class="subtle-btn" id="cancelClearBtn">取消</button>
          <button type="button" class="danger-btn" id="confirmClearBtn">确认清空</button>
        </div>
      `
    );
    document.getElementById("cancelClearBtn").addEventListener("click", closeSheet);
    document.getElementById("confirmClearBtn").addEventListener("click", async () => {
      const res = await window.ClassEngine.clearCourses();
      appState = res.state;
      closeSheet();
      renderAll();
      showToast("已清空课表", "可随时重新导入或添加课程", ICONS.check);
    });
  });
}

/* ==========================================================================
   导航与初始化
   ========================================================================== */
function switchTab(tab) {
  activeTab = tab;
  document.querySelectorAll(".nav-item").forEach((btn) => btn.classList.toggle("active", btn.dataset.tab === tab));
  document.querySelectorAll(".tab-view").forEach((view) => view.classList.toggle("active", view.id === `view-${tab}`));

  const scroller = document.getElementById("screenScroll");
  if (tab === "ai") {
    scroller.classList.add("ai-locked");
    renderAI();
    if (aiMode === "chat") scrollChatToBottom();
  } else {
    scroller.classList.remove("ai-locked");
    scroller.scrollTop = 0;
  }
}

function renderAll() {
  if (appState?.settings) applyTheme(appState.settings.theme);
  if (!appState) return;
  document.getElementById("statusTime").textContent = appState.meta.clock_str;
  renderToday();
  renderWeek();
  renderAI();
  renderSettings();
}

window.__onNativeWebHtmlCaptured = async function (payloadStr) {
  try {
    const res = JSON.parse(payloadStr || "{}");
    if (!res.ok || !res.html) {
      showToast("抓取未完成", res.error || "未能提取到网页课表内容", ICONS.bell);
      return;
    }
    if (res.url) {
      try { localStorage.setItem("classnote_last_edu_url", res.url); } catch (_) {}
    }
    aiMode = "import";
    if (activeTab !== "ai") switchTab("ai");
    showToast("已抓取教务网页", "正在调用 AI 接口解析课表结构…", ICONS.sparkle);
    const parsed = await window.ClassEngine.parseHtml(res.html);
    parsedPreview = parsed.courses || [];
    parsedSource = parsed.source || "";
    parsedError = parsed.apiError || "";
    parsedDebugInput = parsed.debugInput || "";
    renderAI();
    scrollChatToBottom();
    if (parsedPreview.length) {
      showToast("课表识别完成", `共提取 ${parsedPreview.length} 门课程，请确认后导入`, ICONS.check);
    }
  } catch (err) {
    showToast("网页解析失败", err.message || "处理抓取内容时出错", ICONS.bell);
  }
};

window.handleAndroidBack = function () {
  if (document.getElementById("bottomSheet").classList.contains("open")) {
    closeSheet();
    return true;
  }
  if (activeTab !== "today") {
    switchTab("today");
    return true;
  }
  return false;
};

document.querySelectorAll(".nav-item").forEach((btn) => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));
document.getElementById("sheetBackdrop").addEventListener("click", closeSheet);
document.getElementById("sheetCloseBtn").addEventListener("click", closeSheet);

fetchState(true).catch((err) => showToast("初始化失败", err.message, ICONS.bell));
