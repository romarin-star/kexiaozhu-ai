/* ==========================================================================
   课小助 v3.0 · 正式版核心引擎
   - 精确多段/离散周次模型 weeks: number[]（支持任意非连续周次组合）
   - 基于真实日期与开学周一自动推算当前教学周与跨周日程
   - 自定义 1-12 节上课/下课作息时间表
   - 原生 Android HttpURLConnection 无跨域直连大模型 API
   - Android 16 原生实况通知 + vivo 原生日历同步 + 后台精准闹钟
   ========================================================================== */

window.ClassEngine = (function () {
  const LS_COURSES = "classnote_courses_v3";
  const LS_SETTINGS = "classnote_settings_v4";
  const LS_EXAMS = "classnote_exams_v1";
  const MAX_WEEK = 20;

  const WEEKDAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

  const DEFAULT_PERIOD_TIMES = {
    "1": ["08:00", "08:45"],
    "2": ["08:55", "09:40"],
    "3": ["10:00", "10:45"],
    "4": ["10:55", "11:40"],
    "5": ["14:00", "14:45"],
    "6": ["14:55", "15:40"],
    "7": ["16:00", "16:45"],
    "8": ["16:55", "17:40"],
    "9": ["19:00", "19:45"],
    "10": ["19:55", "20:40"],
    "11": ["20:50", "21:35"],
    "12": ["21:45", "22:30"],
  };

  const LATE_PERIOD_TIMES = {
    "1": ["08:30", "09:15"],
    "2": ["09:25", "10:10"],
    "3": ["10:30", "11:15"],
    "4": ["11:25", "12:10"],
    "5": ["14:30", "15:15"],
    "6": ["15:25", "16:10"],
    "7": ["16:30", "17:15"],
    "8": ["17:25", "18:10"],
    "9": ["19:30", "20:15"],
    "10": ["20:25", "21:10"],
    "11": ["21:20", "22:05"],
    "12": ["22:15", "23:00"],
  };

  const COLOR_THEMES = {
    indigo: { bg: "#FBF0EB", border: "#D97757", text: "#7C3620", name: "陶土暖橙" },
    mint: { bg: "#EDF5F0", border: "#4F8267", text: "#234734", name: "鼠尾草绿" },
    sky: { bg: "#EEF3F8", border: "#4B6E99", text: "#233C5C", name: "石板灰蓝" },
    violet: { bg: "#F4EFF6", border: "#825B8C", text: "#492D51", name: "烟熏藕紫" },
    peach: { bg: "#FAF3E6", border: "#C28533", text: "#6E4814", name: "暖麦赭黄" },
    teal: { bg: "#F1F4EA", border: "#6C7D47", text: "#3A4520", name: "青苔橄榄" },
    rose: { bg: "#F9EFEF", border: "#B85C65", text: "#6B2A31", name: "干枯玫瑰" },
    amber: { bg: "#F3F1EB", border: "#7A756B", text: "#38352F", name: "暖石雅灰" },
  };

  const API_PRESETS = {
    "未配置": { base_url: "", model: "", vision_model: "" },
    "DeepSeek": { base_url: "https://api.deepseek.com/v1", model: "deepseek-chat", vision_model: "deepseek-chat" },
    "通义千问（阿里云百炼）": { base_url: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-plus", vision_model: "qwen-vl-plus" },
    "智谱 GLM": { base_url: "https://open.bigmodel.cn/api/paas/v4", model: "glm-4-flash", vision_model: "glm-4v-flash" },
    "Kimi（月之暗面）": { base_url: "https://api.moonshot.cn/v1", model: "moonshot-v1-8k", vision_model: "moonshot-v1-8k-vision-preview" },
    "硅基流动（SiliconFlow）": { base_url: "https://api.siliconflow.cn/v1", model: "Qwen/Qwen2.5-7B-Instruct", vision_model: "Qwen/Qwen2.5-VL-72B-Instruct" },
    "自定义服务": { base_url: "https://api.openai.com/v1", model: "gpt-4o-mini", vision_model: "gpt-4o-mini" },
  };

  const PERSONA_PROMPTS = {
    "温和提醒": "语气自然温和，简洁贴心，像靠谱的同学一样提醒上课与必带物品。",
    "简洁干练": "极致精炼、零废话，直接给出时间、地点与必带物品。",
    "严格督学": "认真督促准时出勤与课前准备，简短有力。",
    "轻松幽默": "轻松友好、略带校园日常幽默感，不浮夸。",
  };

  const COLOR_KEYS = Object.keys(COLOR_THEMES);

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function newId() {
    return "c-" + Math.random().toString(36).slice(2, 8);
  }

  function defaultSemesterStart() {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    // 秋季学期默认 9 月第一个周一；春季学期默认 2 月最后一个周一
    const target = m >= 8 || m === 1 ? new Date(m === 1 ? y - 1 : y, 8, 1) : new Date(y, 1, 24);
    const dow = target.getDay() === 0 ? 7 : target.getDay();
    const diffToMonday = dow === 1 ? 0 : 8 - dow;
    target.setDate(target.getDate() + diffToMonday);
    const pad = (n) => String(n).padStart(2, "0");
    return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`;
  }

  const DEFAULT_SETTINGS = {
    semester_start: defaultSemesterStart(),
    remind_minutes: 15,
    persona: "温和提醒",
    enable_sound: true,
    enable_live_notification: true,
    show_weekend: false,
    show_non_current_week: true,
    period_times: clone(DEFAULT_PERIOD_TIMES),
    api_provider: "未配置",
    api_base_url: "",
    api_model: "",
    api_key: "",
    theme: "auto",
    schedule_overrides: [],
  };

  /* ==========================================================================
     周次模型工具（核心：任意非连续、多段、单双周精确数组）
     ========================================================================== */
  function normalizeWeeks(courseOrWeeks) {
    if (Array.isArray(courseOrWeeks)) {
      const set = new Set();
      courseOrWeeks.forEach((n) => {
        const w = Math.round(Number(n));
        if (w >= 1 && w <= MAX_WEEK) set.add(w);
      });
      return Array.from(set).sort((a, b) => a - b);
    }
    if (courseOrWeeks && Array.isArray(courseOrWeeks.weeks) && courseOrWeeks.weeks.length) {
      return normalizeWeeks(courseOrWeeks.weeks);
    }
    const sw = Math.max(1, Math.min(MAX_WEEK, Number(courseOrWeeks?.start_week || 1)));
    const ew = Math.max(sw, Math.min(MAX_WEEK, Number(courseOrWeeks?.end_week || 16)));
    const wt = courseOrWeeks?.week_type || "all";
    const arr = [];
    for (let w = sw; w <= ew; w++) {
      if (wt === "odd" && w % 2 === 0) continue;
      if (wt === "even" && w % 2 !== 0) continue;
      arr.push(w);
    }
    return arr.length ? arr : [1];
  }

  function formatWeeksSummary(weeksInput) {
    const weeks = normalizeWeeks(weeksInput);
    if (!weeks.length) return "未设周次";
    if (weeks.length === 1) return `第 ${weeks[0]} 周`;

    // 检查是否整体为连续单周或连续双周
    const allOdd = weeks.every((w) => w % 2 === 1);
    const allEven = weeks.every((w) => w % 2 === 0);
    const step2 = weeks.length >= 3 && weeks.every((w, i) => i === 0 || w - weeks[i - 1] === 2);
    if (step2 && allOdd) return `${weeks[0]}-${weeks[weeks.length - 1]}周(单)`;
    if (step2 && allEven) return `${weeks[0]}-${weeks[weeks.length - 1]}周(双)`;

    // 合并连续区间，如 [1,2,3,4,7,8,12] -> "1-4, 7-8, 12周"
    const ranges = [];
    let start = weeks[0];
    let prev = weeks[0];
    for (let i = 1; i < weeks.length; i++) {
      if (weeks[i] === prev + 1) {
        prev = weeks[i];
      } else {
        ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
        start = weeks[i];
        prev = weeks[i];
      }
    }
    ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
    return `${ranges.join(", ")}周`;
  }

  /**
   * 解析任意中文课表周次表达：
   * 支持 "1-4, 7-12周"、"第2,5,8周"、"1-16周(单)"、"2-14双周"、"1-4周单, 6-10周"、"第6周"
   */
  function parseWeeksExpression(line) {
    const text = String(line || "");
    const set = new Set();

    // 1. 匹配所有明确带“周”的片段（可能含多段逗号分隔，如 "1-4,7-12周(单)" 或 "第2、5、8周"）
    const exprRegex = /第?\s*((?:\d{1,2}\s*[-~到至]\s*\d{1,2}|\d{1,2})(?:\s*[,，、]\s*(?:\d{1,2}\s*[-~到至]\s*\d{1,2}|\d{1,2}))*)\s*周(?:\s*[（(]?(单|双)周?[）)]?)?/g;
    let m;
    while ((m = exprRegex.exec(text)) !== null) {
      const body = m[1];
      const parity = m[2] || "";
      const parts = body.split(/[,，、]/).map((s) => s.trim()).filter(Boolean);
      for (const part of parts) {
        const rm = part.match(/^(\d{1,2})\s*[-~到至]\s*(\d{1,2})$/);
        if (rm) {
          const a = Math.max(1, Math.min(MAX_WEEK, Number(rm[1])));
          const b = Math.max(a, Math.min(MAX_WEEK, Number(rm[2])));
          for (let w = a; w <= b; w++) {
            if (parity === "单" && w % 2 === 0) continue;
            if (parity === "双" && w % 2 !== 0) continue;
            set.add(w);
          }
        } else {
          const single = Number(part);
          if (single >= 1 && single <= MAX_WEEK) set.add(single);
        }
      }
    }

    // 2. 处理 "1-16单周" / "2-14双周" 写法
    const compactParity = /(\d{1,2})\s*[-~到至]\s*(\d{1,2})\s*(单|双)周/g;
    while ((m = compactParity.exec(text)) !== null) {
      const a = Math.max(1, Math.min(MAX_WEEK, Number(m[1])));
      const b = Math.max(a, Math.min(MAX_WEEK, Number(m[2])));
      const parity = m[3];
      for (let w = a; w <= b; w++) {
        if (parity === "单" && w % 2 === 0) continue;
        if (parity === "双" && w % 2 !== 0) continue;
        set.add(w);
      }
    }

    if (set.size > 0) {
      // 如果整句单独提了单周/双周且只匹配到一个区间未带括号单双，做二次过滤
      const arr = Array.from(set).sort((a, b) => a - b);
      if (/单周/.test(text) && !/双周/.test(text) && arr.every((w, i) => i === 0 || w - arr[i - 1] === 1) && arr.length > 2) {
        return arr.filter((w) => w % 2 === 1);
      }
      if (/双周/.test(text) && !/单周/.test(text) && arr.every((w, i) => i === 0 || w - arr[i - 1] === 1) && arr.length > 2) {
        return arr.filter((w) => w % 2 === 0);
      }
      return arr;
    }

    // 默认 1-16 周
    const fallback = [];
    const wantOdd = /单周/.test(text);
    const wantEven = /双周/.test(text);
    for (let w = 1; w <= 16; w++) {
      if (wantOdd && w % 2 === 0) continue;
      if (wantEven && w % 2 !== 0) continue;
      fallback.push(w);
    }
    return fallback;
  }

  function parseSemesterMonday(semesterStartStr) {
    const parts = String(semesterStartStr || "").split("-").map(Number);
    const d = parts.length === 3 && parts[0] > 2000
      ? new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0)
      : new Date();
    const dow = d.getDay() === 0 ? 7 : d.getDay();
    d.setDate(d.getDate() - (dow - 1));
    d.setHours(0, 0, 0, 0);
    return d;
  }

  /** 根据真实日期与开学第 1 周周一精准计算所属教学周（未截断，方便准确判断学期内外） */
  function getRawWeekForDate(dateObj, semesterStartStr) {
    const base = parseSemesterMonday(semesterStartStr);
    const cur = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate(), 0, 0, 0, 0);
    const diffDays = Math.round((cur.getTime() - base.getTime()) / 86400000);
    return Math.floor(diffDays / 7) + 1;
  }

  function getClampedCurrentWeek(dateObj, semesterStartStr) {
    const raw = getRawWeekForDate(dateObj, semesterStartStr);
    return Math.max(1, Math.min(MAX_WEEK, raw));
  }

  function normalizeCourse(raw, idx = 0) {
    const weeks = normalizeWeeks(raw);
    const sp = Math.max(1, Math.min(12, Number(raw.start_period || 1)));
    const ep = Math.max(sp, Math.min(12, Number(raw.end_period || sp)));
    return {
      id: raw.id || newId(),
      name: String(raw.name || "未命名课程").trim() || "未命名课程",
      teacher: String(raw.teacher || "").trim(),
      location: String(raw.location || "").trim(),
      weekday: Math.max(1, Math.min(7, Number(raw.weekday || 1))),
      start_period: sp,
      end_period: ep,
      weeks,
      color: COLOR_THEMES[raw.color] ? raw.color : COLOR_KEYS[idx % COLOR_KEYS.length],
      remind: raw.remind !== false,
      notes: String(raw.notes || "").trim(),
    };
  }

  /* ==========================================================================
     原生 Android HttpURLConnection 异步代理
     ========================================================================== */
  const pendingHttp = {};
  window.__onNativeHttpResult = function (reqId, payloadStr) {
    const resolver = pendingHttp[reqId];
    if (!resolver) return;
    delete pendingHttp[reqId];
    try {
      resolver(JSON.parse(payloadStr));
    } catch (e) {
      resolver({ ok: false, status: 0, error: "响应解析失败：" + e.message });
    }
  };

  function nativeHttpPostJson(url, apiKey, bodyObj) {
    const jsonBody = JSON.stringify(bodyObj);
    if (window.AndroidBridge?.httpPostJsonAsync) {
      return new Promise((resolve) => {
        const reqId = "req_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
        const timer = setTimeout(() => {
          if (pendingHttp[reqId]) {
            delete pendingHttp[reqId];
            resolve({ ok: false, status: 0, error: "请求超时，请检查网络连接或接口地址" });
          }
        }, 46000);
        pendingHttp[reqId] = (res) => {
          clearTimeout(timer);
          resolve(res);
        };
        window.AndroidBridge.httpPostJsonAsync(reqId, url, apiKey || "", jsonBody);
      });
    }

    const start = performance.now();
    return fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: jsonBody,
    })
      .then(async (resp) => ({
        ok: resp.ok,
        status: resp.status,
        ms: Math.round(performance.now() - start),
        body: await resp.text(),
      }))
      .catch((err) => ({ ok: false, status: 0, error: String(err.message || err) }));
  }


  function nativeHttpGetText(url) {
    if (window.AndroidBridge?.httpGetUrlAsync) {
      return new Promise((resolve) => {
        const reqId = "get_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
        const timer = setTimeout(() => {
          if (pendingHttp[reqId]) {
            delete pendingHttp[reqId];
            resolve({ ok: false, status: 0, error: "网页请求超时，请检查链接是否可访问或网络连接" });
          }
        }, 28000);
        pendingHttp[reqId] = (res) => {
          clearTimeout(timer);
          resolve(res);
        };
        window.AndroidBridge.httpGetUrlAsync(reqId, url);
      });
    }

    const start = performance.now();
    return fetch(url, { method: "GET" })
      .then(async (r) => ({
        ok: r.ok,
        status: r.status,
        ms: Math.round(performance.now() - start),
        finalUrl: r.url || url,
        contentType: r.headers.get("content-type") || "",
        body: await r.text(),
      }))
      .catch((e) => ({ ok: false, status: 0, error: e.message || "网页拉取失败（浏览器可能受跨域限制，请在安卓 App 内使用）" }));
  }

  function normalizeChatEndpoint(baseUrl) {
    let url = String(baseUrl || "").trim().replace(/\/+$/, "");
    if (!url) return "";
    if (/\/chat\/completions$/i.test(url)) return url;
    if (/\/v\d+$/i.test(url) || /\/compatible-mode\/v1$/i.test(url) || /\/paas\/v4$/i.test(url)) {
      return `${url}/chat/completions`;
    }
    return `${url}/v1/chat/completions`;
  }

  /* ==========================================================================
     默认预置课表（仅首次打开且本地无记录时自动载入；清空后保持空态）
     ========================================================================== */
  const DEFAULT_COURSES = [
    {
      id: "c-gteyy1",
      name: "计算机组成原理■ (1-2节)1-12周",
      teacher: "陈智敏",
      location: "安宁校区 N2304",
      weekday: 1,
      start_period: 1,
      end_period: 2,
      weeks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      color: "indigo",
      remind: true,
      notes: "(2026-2027-1)-2113431090-02 · 24计科2班",
    },
    {
      id: "c-9eifgy",
      name: "面向对象程序设计框架技术☆ (1-11节)16周",
      teacher: "陈涛",
      location: "安宁校区 N7612大基机房",
      weekday: 1,
      start_period: 1,
      end_period: 11,
      weeks: [16],
      color: "mint",
      remind: true,
      notes: "(2026-2027-1)-2113331110-03A · 24计科3班",
    },
    {
      id: "c-um1y8k",
      name: "软件工程■ (3-4节)1-14周",
      teacher: "付璐霞",
      location: "安宁校区 N2501",
      weekday: 1,
      start_period: 3,
      end_period: 4,
      weeks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
      color: "sky",
      remind: true,
      notes: "(2026-2027-1)-2113331130-02 · 24计科2班",
    },
    {
      id: "c-mp5t31",
      name: "操作系统原理☆ (5-6节)5-13周",
      teacher: "秦光,陈世琼",
      location: "安宁校区 N7610大基机房",
      weekday: 1,
      start_period: 5,
      end_period: 6,
      weeks: [5, 6, 7, 8, 9, 10, 11, 12, 13],
      color: "violet",
      remind: true,
      notes: "(2026-2027-1)-2113431020-02A · 24计科2班",
    },
    {
      id: "c-ms7yeu",
      name: "Linux 操作系统☆ (7-8节)1-15周",
      teacher: "吉娃阿英",
      location: "安宁校区 N7208大基机房",
      weekday: 1,
      start_period: 7,
      end_period: 8,
      weeks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
      color: "peach",
      remind: true,
      notes: "(2026-2027-1)-2113020050-02 · 24计科2班",
    },
    {
      id: "c-65l0lx",
      name: "编译原理■ (1-2节)1-14周",
      teacher: "傅朝刚",
      location: "安宁校区 N2501",
      weekday: 2,
      start_period: 1,
      end_period: 2,
      weeks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
      color: "teal",
      remind: true,
      notes: "(2026-2027-1)-2113431070-02 · 24计科2班",
    },
    {
      id: "c-u42hba",
      name: "面向对象程序设计框架技术☆ (1-11节)16周",
      teacher: "陈涛",
      location: "安宁校区 N7612大基机房",
      weekday: 2,
      start_period: 1,
      end_period: 11,
      weeks: [16],
      color: "rose",
      remind: true,
      notes: "(2026-2027-1)-2113331110-03A · 24计科3班",
    },
    {
      id: "c-uzp1zh",
      name: "人工智能导论■ (3-4节)1-8周",
      teacher: "黎华",
      location: "安宁校区 N2304",
      weekday: 2,
      start_period: 3,
      end_period: 4,
      weeks: [1, 2, 3, 4, 5, 6, 7, 8],
      color: "amber",
      remind: true,
      notes: "(2026-2027-1)-2113311020-02 · 24计科2班",
    },
    {
      id: "c-hws9pn",
      name: "面向对象程序设计框架技术■ (3-4节)9-14周",
      teacher: "汤强",
      location: "安宁校区 N2401",
      weekday: 2,
      start_period: 3,
      end_period: 4,
      weeks: [9, 10, 11, 12, 13, 14],
      color: "indigo",
      remind: true,
      notes: "(2026-2027-1)-2113331110-03 · 24计科3班",
    },
    {
      id: "c-xqppdj",
      name: "计算机组成原理☆ (5-7节)8-14周",
      teacher: "陈智敏",
      location: "安宁校区 N7208大基机房",
      weekday: 2,
      start_period: 5,
      end_period: 7,
      weeks: [8, 9, 10, 11, 12, 13, 14],
      color: "mint",
      remind: true,
      notes: "(2026-2027-1)-2113431090-02A · 24计科2班",
    },
    {
      id: "c-i7vaoe",
      name: "思政实践课☆ (9-11节)1-12周",
      teacher: "聂京波",
      location: "安宁校区 N7502",
      weekday: 2,
      start_period: 9,
      end_period: 11,
      weeks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      color: "sky",
      remind: true,
      notes: "(2026-2027-1)-2230120010-31 · 24计科1班;24计科2班",
    },
    {
      id: "c-l6ghbo",
      name: "操作系统原理■ (1-2节)1-4周",
      teacher: "秦光",
      location: "安宁校区 N7610大基机房",
      weekday: 3,
      start_period: 1,
      end_period: 2,
      weeks: [1, 2, 3, 4],
      color: "violet",
      remind: true,
      notes: "(2026-2027-1)-2113431020-02 · 24计科2班",
    },
    {
      id: "c-7g20gl",
      name: "操作系统原理☆ (1-2节)5-13周",
      teacher: "秦光,陈世琼",
      location: "安宁校区 N7614大基机房",
      weekday: 3,
      start_period: 1,
      end_period: 2,
      weeks: [5, 6, 7, 8, 9, 10, 11, 12, 13],
      color: "peach",
      remind: true,
      notes: "(2026-2027-1)-2113431020-02A · 24计科2班",
    },
    {
      id: "c-pi0xk9",
      name: "面向对象程序设计框架技术☆ (1-11节)16周",
      teacher: "陈涛",
      location: "安宁校区 N7612大基机房",
      weekday: 3,
      start_period: 1,
      end_period: 11,
      weeks: [16],
      color: "teal",
      remind: true,
      notes: "(2026-2027-1)-2113331110-03A · 24计科3班",
    },
    {
      id: "c-oh9lqq",
      name: "Linux 操作系统☆ (3-4节)1-15周",
      teacher: "吉娃阿英",
      location: "安宁校区 N7208大基机房",
      weekday: 3,
      start_period: 3,
      end_period: 4,
      weeks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
      color: "rose",
      remind: true,
      notes: "(2026-2027-1)-2113020050-02 · 24计科2班",
    },
    {
      id: "c-anukb6",
      name: "编译原理■ (5-6节)1-2周",
      teacher: "傅朝刚",
      location: "安宁校区 N7208大基机房",
      weekday: 3,
      start_period: 5,
      end_period: 6,
      weeks: [1, 2],
      color: "amber",
      remind: true,
      notes: "(2026-2027-1)-2113431070-02 · 24计科2班",
    },
    {
      id: "c-9l2rsf",
      name: "编译原理☆ (5-6节)3-14周",
      teacher: "傅朝刚",
      location: "安宁校区 N7208大基机房",
      weekday: 3,
      start_period: 5,
      end_period: 6,
      weeks: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
      color: "indigo",
      remind: true,
      notes: "(2026-2027-1)-2113431070-02A · 24计科2班",
    },
    {
      id: "c-8hy6hm",
      name: "操作系统原理■ (9-10节)7周",
      teacher: "秦光",
      location: "安宁校区 N2501",
      weekday: 3,
      start_period: 9,
      end_period: 10,
      weeks: [7],
      color: "mint",
      remind: true,
      notes: "(2026-2027-1)-2113431020-02 · 24计科2班",
    },
    {
      id: "c-24m1wy",
      name: "计算机组成原理■ (1-2节)1-12周",
      teacher: "陈智敏",
      location: "安宁校区 N2304",
      weekday: 4,
      start_period: 1,
      end_period: 2,
      weeks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      color: "sky",
      remind: true,
      notes: "(2026-2027-1)-2113431090-02 · 24计科2班",
    },
    {
      id: "c-g3t0v6",
      name: "面向对象程序设计框架技术☆ (1-4节)16周",
      teacher: "陈涛",
      location: "安宁校区 N7612大基机房",
      weekday: 4,
      start_period: 1,
      end_period: 4,
      weeks: [16],
      color: "violet",
      remind: true,
      notes: "(2026-2027-1)-2113331110-03A · 24计科3班",
    },
    {
      id: "c-yxidlq",
      name: "面向对象程序设计框架技术■ (3-4节)9-14周",
      teacher: "汤强",
      location: "安宁校区 N2401",
      weekday: 4,
      start_period: 3,
      end_period: 4,
      weeks: [9, 10, 11, 12, 13, 14],
      color: "peach",
      remind: true,
      notes: "(2026-2027-1)-2113331110-03 · 24计科3班",
    },
    {
      id: "c-scq3ft",
      name: "软件工程■ (1-2节)1-2周",
      teacher: "付璐霞",
      location: "安宁校区 N8214大基机房",
      weekday: 5,
      start_period: 1,
      end_period: 2,
      weeks: [1, 2],
      color: "teal",
      remind: true,
      notes: "(2026-2027-1)-2113331130-02 · 24计科2班",
    },
    {
      id: "c-68rxi9",
      name: "软件工程☆ (1-2节)3-14周",
      teacher: "付璐霞",
      location: "安宁校区 N8214大基机房",
      weekday: 5,
      start_period: 1,
      end_period: 2,
      weeks: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
      color: "rose",
      remind: true,
      notes: "(2026-2027-1)-2113331130-02A · 24计科2班",
    },
    {
      id: "c-pmu7aa",
      name: "面向对象程序设计框架技术☆ (1-11节)16周",
      teacher: "陈涛",
      location: "安宁校区 N7612大基机房",
      weekday: 5,
      start_period: 1,
      end_period: 11,
      weeks: [16],
      color: "amber",
      remind: true,
      notes: "(2026-2027-1)-2113331110-03A · 24计科3班",
    },
    {
      id: "c-9mhdbp",
      name: "操作系统原理■ (3-4节)1-6周,8-12周",
      teacher: "秦光",
      location: "安宁校区 N2501",
      weekday: 5,
      start_period: 3,
      end_period: 4,
      weeks: [1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12],
      color: "indigo",
      remind: true,
      notes: "(2026-2027-1)-2113431020-02 · 24计科2班",
    },
    {
      id: "c-9eyhqb",
      name: "计算机组成原理☆ (5-7节)15周",
      teacher: "陈智敏",
      location: "安宁校区 N7208大基机房",
      weekday: 5,
      start_period: 5,
      end_period: 7,
      weeks: [15],
      color: "mint",
      remind: true,
      notes: "(2026-2027-1)-2113431090-02A · 24计科2班",
    },
    {
      id: "c-aaxvsx",
      name: "形势与政策V■ (9-10节)7周",
      teacher: "莫色阿木",
      location: "安宁校区 N2506",
      weekday: 4,
      start_period: 9,
      end_period: 10,
      weeks: [7],
      color: "sky",
      remind: true,
      notes: "(2026-2027-1)-2230110090-52 · 24计科1班;24计科2班",
    },
    {
      id: "c-ad0ggk",
      name: "形势与政策V■ (9-11节)5-6周",
      teacher: "莫色阿木",
      location: "安宁校区 N2506",
      weekday: 4,
      start_period: 9,
      end_period: 11,
      weeks: [5, 6],
      color: "violet",
      remind: true,
      notes: "(2026-2027-1)-2230110090-52 · 24计科1班;24计科2班",
    },
  ];

  /* ==========================================================================
     本地存储与迁移
     ========================================================================== */
  function loadCourses() {
    try {
      const raw = localStorage.getItem(LS_COURSES);
      if (raw !== null) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr.map((c, i) => normalizeCourse(c, i));
      }
    } catch (_) {}
    const initial = DEFAULT_COURSES.map((c, i) => normalizeCourse(c, i));
    try {
      localStorage.setItem(LS_COURSES, JSON.stringify(initial));
    } catch (_) {}
    return initial;
  }

  function saveCourses(courses) {
    const clean = courses.map((c, i) => normalizeCourse(c, i));
    localStorage.setItem(LS_COURSES, JSON.stringify(clean));
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(LS_SETTINGS);
      if (raw) {
        const parsed = JSON.parse(raw);
        const merged = { ...clone(DEFAULT_SETTINGS), ...parsed };
        merged.period_times = { ...clone(DEFAULT_PERIOD_TIMES), ...(parsed.period_times || {}) };
        return merged;
      }
    } catch (_) {}
    const init = clone(DEFAULT_SETTINGS);
    saveSettings(init);
    return init;
  }

  function saveSettings(settings) {
    localStorage.setItem(LS_SETTINGS, JSON.stringify(settings));
  }

  function courseActiveInWeek(c, week) {
    return normalizeWeeks(c).includes(Number(week));
  }

  function getPeriodPair(periodTimes, periodNum) {
    const k = String(periodNum);
    return (periodTimes && periodTimes[k]) || DEFAULT_PERIOD_TIMES[k] || ["08:00", "08:45"];
  }

  function getCourseTimeRange(c, periodTimes) {
    const sp = Number(c.start_period || 1);
    const ep = Number(c.end_period || sp);
    return [getPeriodPair(periodTimes, sp)[0], getPeriodPair(periodTimes, ep)[1]];
  }

  function getRealNow() {
    const d = new Date();
    const weekday = d.getDay() === 0 ? 7 : d.getDay();
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return {
      date: d,
      weekday,
      clock_str: `${hh}:${mm}`,
      now_ms: d.getTime(),
    };
  }

  function getDayCourses(courses, weekday, week) {
    return courses
      .filter((c) => Number(c.weekday) === Number(weekday) && courseActiveInWeek(c, week))
      .sort((a, b) => Number(a.start_period) - Number(b.start_period));
  }

  function makeDateAtClock(baseDate, dayOffset, clkStr) {
    const [h, m] = String(clkStr).split(":").map(Number);
    return new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + dayOffset, h || 0, m || 0, 0, 0).getTime();
  }

  function getCourseStatus(c, now, remindMinutes, periodTimes, dayOffset = 0) {
    const [start_str, end_str] = getCourseTimeRange(c, periodTimes);
    const startMs = makeDateAtClock(now.date, dayOffset, start_str);
    const endMs = makeDateAtClock(now.date, dayOffset, end_str);
    const durationSec = Math.max(60, Math.round((endMs - startMs) / 1000));

    if (dayOffset === 0 && now.now_ms >= endMs) {
      return {
        state: "finished",
        label: "已下课",
        diff: Math.round((now.now_ms - endMs) / 60000),
        start_str,
        end_str,
        target_ms: endMs,
        duration_sec: durationSec,
        day_offset: 0,
        day_prefix: "",
      };
    }
    if (dayOffset === 0 && now.now_ms >= startMs && now.now_ms < endMs) {
      const remMin = Math.max(1, Math.ceil((endMs - now.now_ms) / 60000));
      return {
        state: "ongoing",
        label: `上课中 · 剩余 ${remMin} 分钟`,
        diff: remMin,
        start_str,
        end_str,
        target_ms: endMs,
        duration_sec: durationSec,
        day_offset: 0,
        day_prefix: "",
      };
    }

    const diffMin = Math.max(1, Math.ceil((startMs - now.now_ms) / 60000));
    if (dayOffset === 0 && diffMin <= remindMinutes) {
      return {
        state: "soon",
        label: `即将上课 · 还有 ${diffMin} 分钟`,
        diff: diffMin,
        start_str,
        end_str,
        target_ms: startMs,
        duration_sec: Math.max(60, remindMinutes * 60),
        day_offset: 0,
        day_prefix: "",
      };
    }

    const dayPrefix = dayOffset === 0 ? "" : dayOffset === 1 ? "明天" : WEEKDAYS[(now.weekday - 1 + dayOffset) % 7];
    const hrs = Math.floor(diffMin / 60);
    const mins = diffMin % 60;
    const desc = dayOffset === 0
      ? (hrs ? `${hrs}小时${mins}分后` : `${mins}分钟后`)
      : `${dayPrefix} ${start_str}`;

    return {
      state: "upcoming",
      label: dayOffset === 0 ? `待上课 · ${desc}` : `下节课程 · ${desc}`,
      diff: diffMin,
      start_str,
      end_str,
      target_ms: startMs,
      duration_sec: Math.max(3600, diffMin * 60),
      day_offset: dayOffset,
      day_prefix: dayPrefix,
    };
  }

  /** 精确周次集合交集冲突检测：允许同时间段不同周次排不同课程 */
  function detectConflicts(courses, cand, excludeId = null) {
    const candWeeks = new Set(normalizeWeeks(cand));
    return courses.filter((ex) => {
      if (excludeId && ex.id === excludeId) return false;
      if (Number(ex.weekday) !== Number(cand.weekday)) return false;
      if (Number(cand.end_period) < Number(ex.start_period) || Number(cand.start_period) > Number(ex.end_period)) return false;
      const exWeeks = normalizeWeeks(ex);
      const overlap = exWeeks.filter((w) => candWeeks.has(w));
      return overlap.length > 0;
    });
  }

  function isApiReady(settings) {
    return (
      settings.api_provider !== "未配置" &&
      Boolean((settings.api_key || "").trim()) &&
      Boolean((settings.api_base_url || "").trim()) &&
      Boolean((settings.api_model || "").trim())
    );
  }

  async function callOpenAICompat(settings, messages, modelOverride = null, temperature = 0.7, maxTokens = null) {
    if (!isApiReady(settings)) return { content: null, error: null, ms: 0 };
    const endpoint = normalizeChatEndpoint(settings.api_base_url);
    const model = (modelOverride || settings.api_model || "").trim();
    const payload = { model, messages, temperature };
    if (maxTokens) payload.max_tokens = maxTokens;

    const res = await nativeHttpPostJson(endpoint, settings.api_key.trim(), payload);
    if (!res.ok) {
      let detail = res.error || "";
      if (!detail && res.body) {
        try {
          const parsed = JSON.parse(res.body);
          detail = parsed?.error?.message || parsed?.message || res.body.slice(0, 160);
        } catch (_) {
          detail = res.body.slice(0, 160);
        }
      }
      return {
        content: null,
        error: `请求失败 (${res.status || "网络异常"}): ${detail || "请检查接口地址、模型名与密钥"}`,
        ms: res.ms || 0,
      };
    }

    try {
      const data = JSON.parse(res.body);
      const content = (data.choices?.[0]?.message?.content || "").trim();
      if (!content) return { content: null, error: "模型返回为空，请检查模型名称是否正确", ms: res.ms || 0 };
      return { content, error: null, ms: res.ms || 0 };
    } catch (_) {
      return { content: null, error: `接口返回格式异常：${String(res.body || "").slice(0, 100)}`, ms: res.ms || 0 };
    }
  }

  async function verifyAndSaveApi(formVals) {
    const nextSettings = { ...loadSettings(), ...formVals };
    if (formVals.api_provider === "未配置") {
      saveSettings({ ...nextSettings, api_base_url: "", api_model: "", api_key: "" });
      heroAiCache = { key: "", data: null };
      const st = buildState();
      syncAndroidNative(st);
      return { ok: true, state: st, message: "已关闭外部 AI 服务" };
    }
    if (!isApiReady(nextSettings)) {
      return { ok: false, error: "请完整填写接口地址、模型名称与 API Key" };
    }
    const { error, ms } = await callOpenAICompat(
      nextSettings,
      [{ role: "user", content: "hi" }],
      null,
      0.1,
      8
    );
    if (error) {
      return { ok: false, error };
    }
    saveSettings(nextSettings);
    heroAiCache = { key: "", data: null };
    const st = buildState();
    syncAndroidNative(st);
    return { ok: true, state: st, message: `AI 服务已就绪（${nextSettings.api_model} · ${ms}ms）` };
  }

  function inferItems(c) {
    const text = `${c.name || ""} ${c.location || ""} ${c.notes || ""}`;
    const items = ["校园卡 / 手机"];
    if (/Python|编程|机房|上机|算法|数据|人工智能|实验|设计|代码/i.test(text)) items.push("电脑与充电器");
    if (/高数|数学|线代|代数|物理|概率|微积分/.test(text)) items.push("教材与草稿本");
    if (/英语|外语|听力/.test(text)) items.push("教材与耳机");
    if (/体育|羽毛球|篮球|足球|网球|体育馆/.test(text)) items.push("运动装备与水杯");
    if (items.length === 1) items.push("课本与水杯");
    return items.slice(0, 3);
  }

  function buildLocalReminder(course, status, settings, prevCourse) {
    const persona = settings.persona || "温和提醒";
    const items = inferItems(course);
    const [start_str] = getCourseTimeRange(course, settings.period_times);
    const b1 = prevCourse ? String(prevCourse.location || "").split(" ")[0] : "";
    const b2 = String(course.location || "").split(" ")[0];
    const crossBuilding = Boolean(b1 && b2 && b1 !== b2 && status.day_offset === 0);

    let extra = "";
    if (crossBuilding) extra = `需换教学楼前往 ${course.location}，建议提前出发。`;
    else if (course.notes) extra = `${course.notes.slice(0, 34)}${course.notes.length > 34 ? "…" : ""}`;

    const diff = status.diff;
    const name = course.name;
    const loc = course.location || "教室";
    const prefix = status.day_offset > 0 ? `${status.day_prefix} ` : "";

    const ongoingMap = {
      "温和提醒": `正在上《${name}》，专注听讲，距下课还有 ${diff} 分钟。`,
      "简洁干练": `进行中：${name} · ${loc} · 剩 ${diff} 分钟。`,
      "严格督学": `《${name}》进行中，保持专注，距下课 ${diff} 分钟。`,
      "轻松幽默": `《${name}》上课中，还有 ${diff} 分钟下课，稳住别走神。`,
    };
    const soonMap = {
      "温和提醒": `还有 ${diff} 分钟上课，请前往 ${loc}。${extra}`,
      "简洁干练": `${diff} 分钟后开课：${name} · ${loc}。${extra}`,
      "严格督学": `距《${name}》仅剩 ${diff} 分钟，请立即前往 ${loc}。${extra}`,
      "轻松幽默": `${diff} 分钟后《${name}》在 ${loc} 开课，快出发吧。${extra}`,
    };
    const upcomingMap = {
      "温和提醒": `下一节是 ${prefix}${start_str} 的《${name}》（${loc}）。${extra}`,
      "简洁干练": `下一节 ${prefix}${start_str}：${name} · ${loc}。${extra}`,
      "严格督学": `下一节《${name}》将于 ${prefix}${start_str} 在 ${loc} 开始，请提前准备。${extra}`,
      "轻松幽默": `下一节是 ${prefix}${start_str} 的《${name}》，记得准时去 ${loc}。${extra}`,
    };
    const pool = status.state === "ongoing" ? ongoingMap : status.state === "soon" ? soonMap : upcomingMap;
    return {
      message: pool[persona] || pool["温和提醒"],
      items,
      aiGenerated: false,
    };
  }

  let heroAiCache = { key: "", data: null };

  async function fetchAiHeroReminder(state) {
    const { focus, settings } = state;
    if (!focus || !isApiReady(settings)) return null;
    const c = focus.course;
    const st = focus.status;
    const key = `${c.id}|${st.state}|${st.start_str}|${settings.persona}|${settings.api_model}`;
    if (heroAiCache.key === key && heroAiCache.data) return heroAiCache.data;

    const prompt = `请用【${settings.persona}】语气（${PERSONA_PROMPTS[settings.persona] || ""}）写一句 42 字以内的课前提醒，直接输出正文，不要标题和引号。\n课程：${c.name}，时间：${st.day_prefix ? st.day_prefix + " " : ""}${st.start_str}-${st.end_str}，地点：${c.location || "未填"}，状态：${st.label}，备注：${c.notes || "无"}。`;
    const { content } = await callOpenAICompat(
      settings,
      [
        { role: "system", content: "你是简洁优雅的校园课表提醒助手“课小助”。" },
        { role: "user", content: prompt },
      ],
      null,
      0.7,
      110
    );
    if (content) {
      const data = { message: content, items: inferItems(c), aiGenerated: true };
      heroAiCache = { key, data };
      return data;
    }
    return null;
  }

  function buildLocalBriefing(dayCourses, wdName, week, periodTimes) {
    if (!dayCourses.length) {
      return `**第 ${week} 周 · ${wdName} 无课**\n\n今天没有排课，适合自主安排学习：\n- **上午**：整理本周课程笔记或完成作业\n- **下午**：安排 2 小时专注自习或适度运动\n- **晚间**：确认明日首节课的时间与教室`;
    }
    const totalPeriods = dayCourses.reduce((acc, c) => acc + (Number(c.end_period) - Number(c.start_period) + 1), 0);
    const hasEarly = dayCourses.some((c) => Number(c.start_period) === 1);
    const hasNight = dayCourses.some((c) => Number(c.start_period) >= 9);
    const moves = [];
    for (let i = 0; i < dayCourses.length - 1; i++) {
      const c1 = dayCourses[i], c2 = dayCourses[i + 1];
      const b1 = String(c1.location || "").split(" ")[0];
      const b2 = String(c2.location || "").split(" ")[0];
      if (b1 && b2 && b1 !== b2 && Number(c2.start_period) - Number(c1.end_period) <= 1) {
        moves.push(`第 ${c1.end_period} 节后从 **${b1}** 前往 **${b2}**`);
      }
    }
    const occ = new Set();
    dayCourses.forEach((c) => {
      for (let p = Number(c.start_period); p <= Number(c.end_period); p++) occ.add(p);
    });
    const free = [];
    if (!occ.has(1) && !occ.has(2)) free.push(`上午 ${getPeriodPair(periodTimes, 1)[0]}-${getPeriodPair(periodTimes, 2)[1]}`);
    if (!occ.has(3) && !occ.has(4)) free.push(`上午 ${getPeriodPair(periodTimes, 3)[0]}-${getPeriodPair(periodTimes, 4)[1]}`);
    if (!occ.has(5) && !occ.has(6)) free.push(`下午 ${getPeriodPair(periodTimes, 5)[0]}-${getPeriodPair(periodTimes, 6)[1]}`);
    if (!occ.has(7) && !occ.has(8)) free.push(`下午 ${getPeriodPair(periodTimes, 7)[0]}-${getPeriodPair(periodTimes, 8)[1]}`);
    if (!occ.has(9) && !occ.has(10)) free.push(`晚间 ${getPeriodPair(periodTimes, 9)[0]}-${getPeriodPair(periodTimes, 10)[1]}`);

    const lines = [
      `**第 ${week} 周 · ${wdName} 日程概览**`,
      `今日共 **${dayCourses.length} 门课**（${totalPeriods} 小节）。`,
      "",
      "**要点提醒**",
    ];
    if (hasEarly) lines.push(`- **首节早课**：${getPeriodPair(periodTimes, 1)[0]} 开课，建议提前 25 分钟出门。`);
    if (moves.length) lines.push(`- **跨楼衔接**：${moves.join("；")}。`);
    if (hasNight) lines.push("- **晚间课程**：今晚有晚课，记得提前用餐。");
    if (!hasEarly && !moves.length && !hasNight) lines.push("- 今日排课节奏较为从容。");
    if (free.length) lines.push("", "**空闲自习窗口**", `- 推荐利用 **${free.slice(0, 2).join(" / ")}** 完成作业或复习。`);
    return lines.join("\n");
  }

  function localParseText(rawText) {
    const wdMap = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7 };
    const lines = rawText.split(/[\n;；]+/).map((s) => s.trim()).filter(Boolean);
    return lines.map((line, idx) => {
      let wd = 1;
      const mWd = line.match(/(?:周|星期)([一二三四五六日天1-7])/);
      if (mWd) wd = /\d/.test(mWd[1]) ? Number(mWd[1]) : (wdMap[mWd[1]] || 1);

      let sp = 1, ep = 2;
      const mP = line.match(/第?(\d{1,2})\s*[-~到至]\s*(\d{1,2})\s*节/);
      if (mP) { sp = Number(mP[1]); ep = Number(mP[2]); }
      else if (/早八|上午1/.test(line)) { sp = 1; ep = 2; }
      else if (/上午/.test(line)) { sp = 3; ep = 4; }
      else if (/下午/.test(line)) { sp = 5; ep = 6; }
      else if (/晚上|晚课/.test(line)) { sp = 9; ep = 10; }

      const weeks = parseWeeksExpression(line);

      let teacher = "";
      const mT = line.match(/([\u4e00-\u9fa5]{1,3})(?:老师|教授|副教授|讲师)/);
      if (mT) teacher = mT[1] + "老师";

      let locSource = line
        .replace(/(?:周|星期)[一二三四五六日天1-7]/g, " ")
        .replace(/第?\d{1,2}\s*[-~到至]\s*\d{1,2}\s*节/g, " ")
        .replace(/第?\s*(?:\d{1,2}\s*[-~到至]\s*\d{1,2}|\d{1,2})(?:\s*[,，、]\s*(?:\d{1,2}\s*[-~到至]\s*\d{1,2}|\d{1,2}))*\s*周(?:\s*[（(]?(?:单|双)周?[）)]?)?/g, " ")
        .replace(/\d{1,2}\s*[-~到至]\s*\d{1,2}\s*(?:单|双)周/g, " ")
        .replace(/上午|下午|晚上|早八|单周|双周/g, " ");

      let location = "";
      const mLoc = locSource.match(/(?:在|地点[:：]?\s*|@)?([\u4e00-\u9fa5]{1,5}(?:教学楼|实验楼|综合楼|楼|馆|中心|空间|机房|实验室)\s*[A-Za-z]?\d{2,4}|教[A-Za-z]?\d{2,4}|[A-Za-z]\d{3})/);
      if (mLoc) location = mLoc[1].trim();

      let name = "";
      const mBook = line.match(/[《「"]([^》」"]+)[》」"]/);
      if (mBook) {
        name = mBook[1].trim();
      } else {
        let cleaned = locSource;
        if (location) cleaned = cleaned.replace(location, " ");
        cleaned = cleaned
          .replace(/[\u4e00-\u9fa5]{1,3}(?:老师|教授|副教授|讲师)/g, " ")
          .replace(/地点[:：]?|课前|在|上/g, " ");
        const tokens = cleaned
          .split(/[\s，,、]+/)
          .map((t) => t.replace(/^[，,。：:()（）@]+|[，,。：:()（）@]+$/g, ""))
          .filter((t) => t.length >= 2);
        name = tokens[0] || `新课程 ${idx + 1}`;
      }

      return normalizeCourse(
        {
          id: newId(),
          name,
          teacher,
          location,
          weekday: wd,
          start_period: sp,
          end_period: ep,
          weeks,
          remind: true,
          notes: "",
        },
        idx
      );
    });
  }

  function getGreeting(clk) {
    const h = Number(String(clk || "08:00").split(":")[0]);
    if (h < 6) return "夜深了";
    if (h < 11) return "早上好";
    if (h < 14) return "中午好";
    if (h < 18) return "下午好";
    return "晚上好";
  }


  function formatDateYmd(dateObj) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${dateObj.getFullYear()}-${pad(dateObj.getMonth() + 1)}-${pad(dateObj.getDate())}`;
  }

  function getEffectiveDayInfo(dateObj, settings) {
    const ymd = formatDateYmd(dateObj);
    const defaultWd = dateObj.getDay() === 0 ? 7 : dateObj.getDay();
    const overrides = Array.isArray(settings?.schedule_overrides) ? settings.schedule_overrides : [];
    const matched = overrides.find((o) => o && o.date === ymd);
    if (!matched) {
      return { ymd, weekday: defaultWd, isHoliday: false, overrideLabel: "" };
    }
    if (matched.mode === "holiday") {
      return {
        ymd,
        weekday: defaultWd,
        isHoliday: true,
        overrideLabel: matched.note ? `停课 · ${matched.note}` : "节假日停课",
      };
    }
    const targetWd = Math.max(1, Math.min(7, Number(matched.fromWeekday || defaultWd)));
    return {
      ymd,
      weekday: targetWd,
      isHoliday: false,
      overrideLabel: matched.note
        ? `调休 · ${matched.note}（按${WEEKDAYS[targetWd - 1]}）`
        : `调休 · 按${WEEKDAYS[targetWd - 1]}上课`,
    };
  }

  function getDayCoursesForDate(courses, dateObj, settings) {
    const info = getEffectiveDayInfo(dateObj, settings);
    if (info.isHoliday) return [];
    const wk = getRawWeekForDate(dateObj, settings.semester_start);
    return getDayCourses(courses, info.weekday, wk);
  }

  function loadExams() {
    try {
      const raw = localStorage.getItem(LS_EXAMS);
      const arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) return [];
      return arr
        .filter((x) => x && x.title && x.date)
        .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    } catch (_) {
      return [];
    }
  }

  function saveExams(exams) {
    try {
      localStorage.setItem(LS_EXAMS, JSON.stringify(exams || []));
    } catch (_) {}
  }

  function computeExamItems(exams, nowDate) {
    const todayStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
    return (exams || [])
      .map((e) => {
        const parts = String(e.date).split("-").map(Number);
        if (parts.length !== 3) return null;
        const targetStart = new Date(parts[0], parts[1] - 1, parts[2]).getTime();
        const daysLeft = Math.round((targetStart - todayStart) / 86400000);
        return { ...e, daysLeft };
      })
      .filter((e) => e && e.daysLeft >= -1)
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }

  function exportBackupJson() {
    const settings = clone(loadSettings());
    delete settings.api_key; // 备份与分享时不导出敏感 API Key
    return JSON.stringify(
      {
        app: "课小助",
        version: "3.1.0",
        exported_at: new Date().toISOString(),
        courses: loadCourses(),
        exams: loadExams(),
        settings,
      },
      null,
      2
    );
  }

  function importBackupJson(rawText) {
    let data;
    try {
      data = JSON.parse(String(rawText || ""));
    } catch (e) {
      throw new Error("备份文件不是有效的 JSON 格式");
    }
    if (!data || !Array.isArray(data.courses)) {
      throw new Error("备份文件缺少 courses 课表数据");
    }
    const normalizedCourses = data.courses.map((c, idx) => normalizeCourse(c, idx));
    saveCourses(normalizedCourses);
    if (Array.isArray(data.exams)) {
      saveExams(data.exams.filter((x) => x && x.title && x.date));
    }
    if (data.settings && typeof data.settings === "object") {
      const cur = loadSettings();
      const merged = { ...cur, ...data.settings };
      if (!data.settings.api_key && cur.api_key) merged.api_key = cur.api_key;
      saveSettings(merged);
    }
    const st = buildState();
    syncAndroidNative(st);
    return {
      ok: true,
      courseCount: normalizedCourses.length,
      examCount: Array.isArray(data.exams) ? data.exams.length : 0,
      state: st,
    };
  }

  function buildState(viewWeekOverride = null) {
    const courses = loadCourses();
    const settings = loadSettings();
    const periodTimes = settings.period_times || clone(DEFAULT_PERIOD_TIMES);
    const now = getRealNow();
    const currentWeek = getClampedCurrentWeek(now.date, settings.semester_start);
    const viewWeek = viewWeekOverride ? Math.max(1, Math.min(MAX_WEEK, Number(viewWeekOverride))) : currentWeek;
    const remindMinutes = Number(settings.remind_minutes || 15);

    const todayOverride = getEffectiveDayInfo(now.date, settings);
    const dayCourses = todayOverride.isHoliday ? [] : getDayCourses(courses, todayOverride.weekday, currentWeek);
    const weekCourses = courses.filter((c) => courseActiveInWeek(c, viewWeek));
    const nonWeekCourses = courses.filter((c) => !courseActiveInWeek(c, viewWeek));

    const today_items = [];
    let focus = null;
    let prevCourse = null;

    dayCourses.forEach((c, idx) => {
      const status = getCourseStatus(c, now, remindMinutes, periodTimes, 0);
      today_items.push({ course: c, status });
      if (!focus && ["ongoing", "soon", "upcoming"].includes(status.state)) {
        focus = { course: c, status };
        prevCourse = idx > 0 ? dayCourses[idx - 1] : null;
      }
    });

    // 今天无待上课时，按真实日期精确推算未来 14 天内下一节课程（自动跨周）
    if (!focus && courses.length) {
      for (let offset = 1; offset <= 14; offset++) {
        const targetDate = new Date(now.date.getFullYear(), now.date.getMonth(), now.date.getDate() + offset);
        const list = getDayCoursesForDate(courses, targetDate, settings);
        if (list.length) {
          const c = list[0];
          const status = getCourseStatus(c, now, remindMinutes, periodTimes, offset);
          focus = { course: c, status };
          break;
        }
      }
    }

    const ai_reminder = focus ? buildLocalReminder(focus.course, focus.status, settings, prevCourse) : null;

    return {
      courses,
      week_courses: weekCourses,
      non_week_courses: nonWeekCourses,
      settings,
      meta: {
        current_week: currentWeek,
        view_week: viewWeek,
        weekday: now.weekday,
        weekday_name: WEEKDAYS[now.weekday - 1],
        clock_str: now.clock_str,
        api_ready: isApiReady(settings),
        greeting: getGreeting(now.clock_str),
        total_today: today_items.length,
        remaining_today: today_items.filter((i) => i.status.state !== "finished").length,
        override_label: todayOverride.overrideLabel,
        is_holiday: todayOverride.isHoliday,
      },
      today_items,
      exams: computeExamItems(loadExams(), now.date),
      focus,
      ai_reminder,
      color_themes: COLOR_THEMES,
      period_times: periodTimes,
      weekdays: WEEKDAYS,
      api_presets: API_PRESETS,
      personas: Object.keys(PERSONA_PROMPTS),
    };
  }

  /* ==========================================================================
     AI Agent 工具执行引擎（支持在线大模型 & 免 Key 本地离线自动操作）
     ========================================================================== */
  function formatYmd(d) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function parseNaturalDateCN(text, refDate = new Date()) {
    const raw = String(text || "");
    const base = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
    const wdMap = { "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "日": 7, "天": 7 };

    // 1. 完整年月日：2027-01-05 / 2027/1/5 / 2027年1月5日
    let m = raw.match(/(20\d{2})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*[日号]?/);
    if (m) {
      const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      if (!Number.isNaN(dt.getTime())) return { ymd: formatYmd(dt), matched: m[0] };
    }

    // 2. 月日：1月5日 / 1月5号 / 01-05 / 1.5
    m = raw.match(/(?:^|[^\d])(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?/);
    if (!m) m = raw.match(/(?:^|[^\d])(\d{1,2})\s*[-/]\s*(\d{1,2})(?!\d)/);
    if (m) {
      const mo = Number(m[1]);
      const da = Number(m[2]);
      if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
        let yr = base.getFullYear();
        let dt = new Date(yr, mo - 1, da);
        // 若该日期比今天早超过 15 天（如 12 月提 1 月考试），自动顺延到下一年
        if (dt.getTime() < base.getTime() - 15 * 86400000) {
          dt = new Date(yr + 1, mo - 1, da);
        }
        return { ymd: formatYmd(dt), matched: m[0].trim() };
      }
    }

    // 3. 相对天数：N天后 / 大后天 / 后天 / 明天 / 今天
    m = raw.match(/(\d{1,2})\s*天后/);
    if (m) {
      const dt = new Date(base.getTime() + Number(m[1]) * 86400000);
      return { ymd: formatYmd(dt), matched: m[0] };
    }
    if (/大后天/.test(raw)) return { ymd: formatYmd(new Date(base.getTime() + 3 * 86400000)), matched: "大后天" };
    if (/后天/.test(raw)) return { ymd: formatYmd(new Date(base.getTime() + 2 * 86400000)), matched: "后天" };
    if (/明天|明日/.test(raw)) return { ymd: formatYmd(new Date(base.getTime() + 1 * 86400000)), matched: "明天" };
    if (/今天|今日/.test(raw)) return { ymd: formatYmd(base), matched: "今天" };

    // 4. 下下周X / 下周X / 这周X / 本周X / 周X
    m = raw.match(/(下下周|下周|这周|本周|星期|周)\s*([一二三四五六日天])/);
    if (m) {
      const prefix = m[1];
      const targetWd = wdMap[m[2]];
      const curWd = base.getDay() === 0 ? 7 : base.getDay();
      let delta = targetWd - curWd;
      if (prefix === "下下周") delta += 14;
      else if (prefix === "下周") delta += 7;
      else if (prefix === "周" || prefix === "星期") {
        if (delta < 0) delta += 7;
      }
      const dt = new Date(base.getTime() + delta * 86400000);
      return { ymd: formatYmd(dt), matched: m[0] };
    }

    return null;
  }

  function inferExamTypeCN(text) {
    if (/作业|DDL|ddl|截止|提交|报告|实验|论文|任务/.test(text)) return "作业DDL";
    if (/答辩|汇报|展示|演讲|pre/i.test(text)) return "答辩";
    return "考试";
  }

  function cleanCourseBaseName(name) {
    return String(name || "")
      .replace(/[■☆◆●▲★].*$/, "")
      .replace(/[（(]\s*\d+[-~]\d+节\s*[）)].*$/, "")
      .trim();
  }

  /**
   * 教务系统考试安排表专用解析器（适配正方/强智等复制的考试信息表）：
   * - 按「2026-2027-1期末考试」或课程代码智能切分记录，避免监考老师/学院列串行
   * - 优先通过 8-12 位课程代码反查已有课表中的准确科目名
   * - 自动提取考试时段 (08:30-10:30)、校区考场教室、座号、开/闭卷信息放入 location
   */
  function parseEduExamTable(rawText, courses, nowDate) {
    const text = String(rawText || "").replace(/\r\n/g, "\n").trim();
    const isEduTable =
      /20\d{2}-20\d{2}-\d/.test(text) ||
      /\b\d{8,12}\b/.test(text) ||
      /(计算与智能学院|学院[\s\t]|监考|考场|座位号|座号|闭卷|开卷)/.test(text);
    if (!isEduTable) return [];

    // 1. 从已有课表建立 课程代码 -> 纯课程名 映射 & 已知课程名列表
    const codeMap = {};
    const knownNames = [];
    for (const c of courses || []) {
      const base = cleanCourseBaseName(c.name);
      if (base && !knownNames.includes(base)) knownNames.push(base);
      const codeMatch = String(c.notes || "").match(/(?:^|[^\d])(\d{8,12})(?:[^\d]|$)/);
      if (codeMatch && base) codeMap[codeMatch[1]] = base;
    }
    knownNames.sort((a, b) => b.length - a.length);

    // 2. 智能切分为单条考试记录
    let chunks = [];
    const termMatches = text.match(/20\d{2}-20\d{2}-\d/g) || [];
    if (termMatches.length >= 2) {
      chunks = text
        .split(/(?=20\d{2}-20\d{2}-\d)/)
        .map((s) => s.replace(/\s+/g, " ").trim())
        .filter((s) => /20\d{2}-20\d{2}-\d/.test(s));
    } else {
      const codeMatches = text.match(/\b\d{8,12}\b/g) || [];
      if (codeMatches.length >= 2) {
        chunks = text
          .split(/(?=\b\d{8,12}\b)/)
          .map((s) => s.replace(/\s+/g, " ").trim())
          .filter((s) => /\b\d{8,12}\b/.test(s));
      } else {
        chunks = text
          .split(/\n+/)
          .map((s) => s.replace(/\s+/g, " ").trim())
          .filter(Boolean);
      }
    }

    const actions = [];
    for (const chunk of chunks) {
      // 跳过纯表头行
      if (/^(考试名称|学年学期|课程代码|课程名称)/.test(chunk) && !/20\d{2}-\d{2}-\d{2}/.test(chunk)) continue;

      const dInfo = parseNaturalDateCN(chunk, nowDate);
      if (!dInfo) continue;

      // 提取考试时间段，例如 (08:30-10:30) 或 08:30-10:30
      const timeMatch = chunk.match(/[（(]?\s*(\d{1,2}:\d{2}\s*[-~至到]\s*\d{1,2}:\d{2})\s*[）)]?/);
      const timeStr = timeMatch ? timeMatch[1].replace(/\s+/g, "") : "";

      // 提取校区与考场教室
      let roomStr = "";
      const campusRoom = chunk.match(/([\u4e00-\u9fa5]{1,6}校区\s*[A-Za-z0-9\u4e00-\u9fa5\-]{2,16})/);
      if (campusRoom) {
        roomStr = campusRoom[1].trim();
      } else {
        const roomOnly = chunk.match(/(?:考场[:：]?|地点[:：]?|教室[:：]?|\s)([A-Z]\d{3,5}[\u4e00-\u9fa5]{0,8}|[\u4e00-\u9fa5]{1,4}(?:教|楼|机房|实验室)\s*[A-Za-z0-9\-]{2,10})/);
        if (roomOnly) roomStr = roomOnly[1].trim();
      }

      // 提取座号 / 考试形式
      const seatMatch = chunk.match(/(?:座位号|座号)[:：]?\s*(\d{1,3})/);
      const modeMatch = chunk.match(/(闭卷|开卷|机试|上机|口试|答辩)/);

      // 提取准确考试科目名
      let subject = "";
      const codeHit = chunk.match(/\b(\d{8,12})\b/);
      if (codeHit && codeMap[codeHit[1]]) {
        subject = codeMap[codeHit[1]];
      }
      if (!subject) {
        for (const kn of knownNames) {
          if (chunk.includes(kn) || chunk.replace(/\s+/g, "").includes(kn.replace(/\s+/g, ""))) {
            subject = kn;
            break;
          }
        }
      }
      if (!subject && codeHit) {
        // 取课程代码之后、日期/时间/校区/学院/纯数字之前的字段作为科目名
        const afterCode = chunk.slice(chunk.indexOf(codeHit[1]) + codeHit[1].length).trim();
        const beforeNoise = afterCode
          .split(/(?:20\d{2}[-/.年]|[\u4e00-\u9fa5]{1,6}校区|\b[A-Z]\d{3,5}\b|\(\d{4}-\d{4}|\d{2}[\u4e00-\u9fa5]{2,5}\d班|[\u4e00-\u9fa5]{2,10}学院)/)[0]
          .replace(/\b\d{1,3}\b/g, " ")
          .replace(/(闭卷|开卷|机试|笔试|考查|考试|必修|选修)/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        if (beforeNoise && beforeNoise.length >= 2) subject = beforeNoise.slice(0, 32);
      }
      if (!subject) {
        // 最后兜底清洗掉学期前缀、日期、时间、学院、人数与教室
        subject = chunk
          .replace(/20\d{2}-20\d{2}-\d[\u4e00-\u9fa5]{0,8}/g, " ")
          .replace(/\b\d{7,12}\b/g, " ")
          .replace(dInfo.matched, " ")
          .replace(/[（(]?\s*\d{1,2}:\d{2}\s*[-~至到]\s*\d{1,2}:\d{2}\s*[）)]?/g, " ")
          .replace(/[\u4e00-\u9fa5]{1,10}学院/g, " ")
          .replace(/[\u4e00-\u9fa5]{1,6}校区\s*[A-Za-z0-9\u4e00-\u9fa5\-]{0,16}/g, " ")
          .replace(/\b\d{1,3}\b/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 32);
      }

      if (!subject) continue;
      const suffix = /期末|期中|补考|缓考|考试|答辩|DDL/.test(subject) ? "" : " 期末考试";
      const locParts = [];
      if (timeStr) locParts.push(timeStr);
      if (roomStr) locParts.push(roomStr);
      if (seatMatch) locParts.push(`座号 ${seatMatch[1]}`);
      if (modeMatch) locParts.push(modeMatch[1]);

      actions.push({
        type: "create_exam",
        title: `${subject}${suffix}`.trim(),
        date: dInfo.ymd,
        exam_type: inferExamTypeCN(chunk),
        location: locParts.join(" · "),
      });
    }

    return actions;
  }

  function executeAiActions(actionList) {
    const results = [];
    let stateChanged = false;
    if (!Array.isArray(actionList) || !actionList.length) {
      return { results, stateChanged };
    }

    for (const act of actionList.slice(0, 12)) {
      if (!act || typeof act !== "object") continue;
      const type = String(act.type || "").trim();

      if (type === "create_exam") {
        const title = String(act.title || "").trim();
        let date = String(act.date || "").trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          const parsedD = parseNaturalDateCN(date || title);
          if (parsedD) date = parsedD.ymd;
        }
        if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          results.push({ ok: false, label: "未能添加倒计时", detail: "缺少明确的事项名称或日期" });
          continue;
        }
        const examType = ["考试", "作业DDL", "答辩"].includes(act.exam_type)
          ? act.exam_type
          : inferExamTypeCN(title + " " + String(act.exam_type || ""));
        const location = String(act.location || "").trim();
        const exams = loadExams();
        const exists = exams.find((x) => x.title === title && x.date === date);
        if (exists) {
          if (location && !exists.location) {
            exists.location = location;
            saveExams(exams);
            stateChanged = true;
            results.push({ ok: true, label: `已更新${examType}倒计时`, detail: `${title} · ${date} · ${location}` });
          } else {
            results.push({ ok: true, label: `已存在相同倒计时`, detail: `${title} · ${date}` });
          }
          continue;
        }
        exams.push({
          id: "ex-" + Math.random().toString(36).slice(2, 8),
          title,
          date,
          location,
          type: examType,
        });
        saveExams(exams);
        stateChanged = true;
        results.push({
          ok: true,
          label: `已添加${examType}倒计时`,
          detail: `${title} · ${date}${location ? ` · ${location}` : ""}`,
        });
        continue;
      }

      if (type === "delete_exam") {
        const id = String(act.id || "").trim();
        const title = String(act.title || "").trim();
        const exams = loadExams();
        const before = exams.length;
        const next = exams.filter((x) => {
          if (id && x.id === id) return false;
          if (title && (x.title === title || x.title.includes(title) || title.includes(x.title))) return false;
          return true;
        });
        if (next.length < before) {
          saveExams(next);
          stateChanged = true;
          results.push({ ok: true, label: "已删除倒计时", detail: `移除 ${before - next.length} 条记录` });
        } else {
          results.push({ ok: false, label: "未找到对应倒计时", detail: title || id || "无匹配项" });
        }
        continue;
      }

      if (type === "clear_exams") {
        const exams = loadExams();
        if (exams.length) {
          saveExams([]);
          stateChanged = true;
          results.push({ ok: true, label: "已清空全部倒计时", detail: `共移除 ${exams.length} 条记录` });
        } else {
          results.push({ ok: true, label: "倒计时列表已为空", detail: "" });
        }
        continue;
      }

      if (type === "create_course") {
        const name = String(act.name || "").trim();
        const weekday = Number(act.weekday);
        const sp = Number(act.start_period);
        const ep = Number(act.end_period || sp);
        if (!name || !(weekday >= 1 && weekday <= 7) || !(sp >= 1 && sp <= 12) || ep < sp) {
          results.push({ ok: false, label: "未能添加课程", detail: name || "星期或节次不完整" });
          continue;
        }
        const weeks = Array.isArray(act.weeks) && act.weeks.length
          ? normalizeWeeks(act.weeks)
          : parseWeeksExpression(String(act.weeks || "1-16周"));
        const courses = loadCourses();
        const item = normalizeCourse(
          {
            id: newId(),
            name,
            teacher: String(act.teacher || "").trim(),
            location: String(act.location || "").trim(),
            weekday,
            start_period: sp,
            end_period: Math.min(12, ep),
            weeks,
            notes: String(act.notes || "").trim(),
          },
          courses.length
        );
        const conflicts = detectConflicts(courses, item);
        if (conflicts.length) {
          results.push({
            ok: false,
            label: `加课冲突：${name}`,
            detail: `与《${conflicts[0].name}》在重叠周次时间冲突`,
          });
          continue;
        }
        courses.push(item);
        saveCourses(courses);
        stateChanged = true;
        results.push({
          ok: true,
          label: `已添加课程：${item.name}`,
          detail: `${WEEKDAYS[item.weekday - 1]} 第${item.start_period}-${item.end_period}节${item.location ? ` · ${item.location}` : ""}`,
        });
        continue;
      }

      if (type === "update_course") {
        const courses = loadCourses();
        const id = String(act.id || "").trim();
        const matchName = String(act.match_name || act.name || "").trim();
        const matchWd = act.match_weekday ? Number(act.match_weekday) : null;
        const targets = courses.filter((c) => {
          if (id) return c.id === id;
          if (!matchName) return false;
          const nameOk = c.name.includes(matchName) || matchName.includes(c.name.replace(/[■☆].*$/, "").trim());
          const wdOk = !matchWd || Number(c.weekday) === matchWd;
          return nameOk && wdOk;
        });
        if (!targets.length) {
          results.push({ ok: false, label: "未找到要修改的课程", detail: matchName || id });
          continue;
        }
        let updatedCount = 0;
        for (const t of targets) {
          const idx = courses.findIndex((c) => c.id === t.id);
          if (idx < 0) continue;
          const nextObj = { ...t };
          if (act.new_name) nextObj.name = String(act.new_name).trim();
          if (act.location !== undefined) nextObj.location = String(act.location).trim();
          if (act.teacher !== undefined) nextObj.teacher = String(act.teacher).trim();
          if (act.notes !== undefined) nextObj.notes = String(act.notes).trim();
          if (act.weekday) nextObj.weekday = Math.max(1, Math.min(7, Number(act.weekday)));
          if (act.start_period) nextObj.start_period = Math.max(1, Math.min(12, Number(act.start_period)));
          if (act.end_period) nextObj.end_period = Math.max(nextObj.start_period, Math.min(12, Number(act.end_period)));
          if (act.weeks) nextObj.weeks = Array.isArray(act.weeks) ? normalizeWeeks(act.weeks) : parseWeeksExpression(String(act.weeks));
          const normalized = normalizeCourse(nextObj, idx);
          if (detectConflicts(courses, normalized, t.id).length) continue;
          courses[idx] = normalized;
          updatedCount++;
        }
        if (updatedCount > 0) {
          saveCourses(courses);
          stateChanged = true;
          results.push({
            ok: true,
            label: `已更新 ${updatedCount} 条课程`,
            detail: `${matchName || targets[0].name}${act.location ? ` → ${act.location}` : ""}`,
          });
        } else {
          results.push({ ok: false, label: "课程更新失败", detail: "新时间与已有课程冲突" });
        }
        continue;
      }

      if (type === "delete_course") {
        const courses = loadCourses();
        const id = String(act.id || "").trim();
        const matchName = String(act.match_name || act.name || "").trim();
        const matchWd = act.weekday ? Number(act.weekday) : null;
        const before = courses.length;
        const next = courses.filter((c) => {
          if (id) return c.id !== id;
          if (!matchName) return true;
          const nameOk = c.name.includes(matchName);
          const wdOk = !matchWd || Number(c.weekday) === matchWd;
          return !(nameOk && wdOk);
        });
        if (next.length < before) {
          saveCourses(next);
          stateChanged = true;
          results.push({ ok: true, label: "已删除课程", detail: `移除 ${before - next.length} 条匹配课程` });
        } else {
          results.push({ ok: false, label: "未找到要删除的课程", detail: matchName || id });
        }
        continue;
      }

      if (type === "add_override") {
        let date = String(act.date || "").trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          const parsedD = parseNaturalDateCN(date);
          if (parsedD) date = parsedD.ymd;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          results.push({ ok: false, label: "未能设置调休/停课", detail: "请提供明确日期" });
          continue;
        }
        const mode = act.mode === "makeup" ? "makeup" : "holiday";
        const fromWeekday = mode === "makeup" ? Math.max(1, Math.min(7, Number(act.fromWeekday || 1))) : undefined;
        const label = String(act.label || (mode === "holiday" ? "放假停课" : `调休按${WEEKDAYS[fromWeekday - 1]}上课`)).trim();
        const settings = loadSettings();
        const list = (settings.schedule_overrides || []).filter((x) => x.date !== date);
        const entry = { date, mode, label };
        if (fromWeekday) entry.fromWeekday = fromWeekday;
        list.push(entry);
        list.sort((a, b) => a.date.localeCompare(b.date));
        saveSettings({ ...settings, schedule_overrides: list });
        stateChanged = true;
        results.push({ ok: true, label: `已添加调休规则`, detail: `${date} · ${label}` });
        continue;
      }

      if (type === "delete_override") {
        const date = String(act.date || "").trim();
        const settings = loadSettings();
        const oldList = settings.schedule_overrides || [];
        const nextList = oldList.filter((x) => x.date !== date);
        if (nextList.length < oldList.length) {
          saveSettings({ ...settings, schedule_overrides: nextList });
          stateChanged = true;
          results.push({ ok: true, label: "已移除调休规则", detail: date });
        } else {
          results.push({ ok: false, label: "未找到该日期调休规则", detail: date });
        }
        continue;
      }

      if (type === "update_settings") {
        const settings = loadSettings();
        const changes = [];
        const next = { ...settings };
        if (act.remind_minutes !== undefined) {
          const rm = Math.max(5, Math.min(60, Number(act.remind_minutes)));
          if (!Number.isNaN(rm)) {
            next.remind_minutes = rm;
            changes.push(`课前提前 ${rm} 分钟提醒`);
          }
        }
        if (act.persona && PERSONA_PROMPTS[act.persona]) {
          next.persona = act.persona;
          changes.push(`语气切换为「${act.persona}」`);
        }
        if (["auto", "light", "dark"].includes(act.theme)) {
          next.theme = act.theme;
          changes.push(`主题切换为${act.theme === "dark" ? "深色" : act.theme === "light" ? "浅色" : "跟随系统"}`);
        }
        if (typeof act.show_weekend === "boolean") {
          next.show_weekend = act.show_weekend;
          changes.push(act.show_weekend ? "开启周末课表" : "隐藏周末课表");
        }
        if (typeof act.enable_live_notification === "boolean") {
          next.enable_live_notification = act.enable_live_notification;
          changes.push(act.enable_live_notification ? "开启实况/原子岛通知" : "关闭实况/原子岛通知");
        }
        if (typeof act.enable_sound === "boolean") {
          next.enable_sound = act.enable_sound;
          changes.push(act.enable_sound ? "开启提醒音效" : "关闭提醒音效");
        }
        if (changes.length) {
          saveSettings(next);
          heroAiCache = { key: "", data: null };
          stateChanged = true;
          results.push({ ok: true, label: "已更新设置", detail: changes.join("、") });
        }
      }
    }

    return { results, stateChanged };
  }

  function tryLocalAiActions(q, courses, exams, settings, nowDate) {
    const actions = [];

    // 0. 清空全部考试/DDL 倒计时
    if (/(清空|全部删|全删|删除全部|删除所有|清除所有).*(倒计时|考试|DDL|ddl)/.test(q) || /(倒计时|考试|DDL|ddl).*(全删|清空|全部删除)/.test(q)) {
      actions.push({ type: "clear_exams" });
      return { actions, reply: "好的，已为你清空全部考试与 DDL 倒计时。" };
    }

    // 1. 删除单条考试/DDL 倒计时
    if (/(删除|删掉|移除|取消|清空).*(倒计时|考试|DDL|ddl|作业|答辩)/.test(q) || /(倒计时|考试|DDL|ddl).*(删掉|删除|移除|取消)/.test(q)) {
      const delKw = q
        .replace(/(请|帮我|给我|把|那个|这条|这个)?(删除|删掉|移除|取消|清空)/g, " ")
        .replace(/(的)?(考试|期末考|期中考|作业|DDL|ddl|答辩|倒计时)/g, " ")
        .replace(/[，,。.！!？?\s]+/g, "")
        .trim();
      const matchedExam = exams.find(
        (ex) =>
          q.includes(ex.title) ||
          (delKw.length >= 2 && (ex.title.includes(delKw) || delKw.includes(ex.title))) ||
          ex.title.split(/\s+/).some((w) => w.length >= 2 && q.includes(w))
      );
      if (matchedExam) {
        actions.push({ type: "delete_exam", id: matchedExam.id, title: matchedExam.title });
        return { actions, reply: `好的，已为你移除「${matchedExam.title}」的倒计时记录。` };
      }
    }

    // 2. 教务系统考试安排表专用解析（自动剔除学期前缀、课程代码、监考教师与学院名）
    const eduExamActs = parseEduExamTable(q, courses, nowDate);
    if (eduExamActs.length) {
      return {
        actions: eduExamActs,
        reply: `已从教务考试表中精准识别出 **${eduExamActs.length} 门** 考试科目与时间地点，并自动写入首页「考试与 DDL 倒计时」（点击任意条目可查看详情或编辑）。`,
      };
    }

    // 3. 自然语言添加一条或多条考试 / DDL / 答辩倒计时
    const hasExamIntent = /(考试|期末|期中|随堂测|测验|DDL|ddl|大作业|作业|实验报告|报告|论文|答辩|汇报|倒计时|截止|提交)/.test(q);
    const isQueryOnly = /^(查|看|有哪|还有哪|列出|最近有什|近期有什|什么时候考|几号考)/.test(q.trim()) && !/(帮我|添加|加入|记|填|设|新增|创建)/.test(q);
    if (hasExamIntent && !isQueryOnly) {
      const segments = q
        .split(/[\n；;]+|(?=[,，]\s*(?:\d{1,2}月|\d{4}-|明天|后天|大后天|下周|本周|这周|周[一二三四五六日天]))/)
        .map((s) => s.trim())
        .filter(Boolean);
      for (const seg of segments) {
        const dInfo = parseNaturalDateCN(seg, nowDate);
        if (!dInfo) continue;
        let loc = "";
        const locMatch = seg.match(/(?:在|地点[:：]?|教室[:：]?|考场[:：]?)([A-Za-z0-9\u4e00-\u9fa5\-]{2,18})/);
        if (locMatch && !/^(帮我|添加|记|填|提交|交|考)/.test(locMatch[1])) {
          loc = locMatch[1].replace(/[，,。.！!？?].*$/, "").trim();
        }
        let title = seg
          .replace(dInfo.matched, " ")
          .replace(/(?:在|地点[:：]?|教室[:：]?|考场[:：]?)[A-Za-z0-9\u4e00-\u9fa5\-]{2,18}/g, " ")
          .replace(/(请|帮我|给我|帮忙|麻烦|自动)?(添加|加入|加上|填入|填写|记上|记一下|记录|设置|新建|新增|创建|加)(一个|个|一条)?(考试|作业|DDL|ddl)?(倒计时)?[:：]?/g, " ")
          .replace(/(帮我|给我|帮忙|麻烦|自动)?(考试|作业|DDL|ddl)?倒计时[:：]?/g, " ")
          .replace(/(上午|下午|晚上|早八|早上|中午|前|之前|截止|要交|需要交|提交|有|考场|地点|提醒我)/g, " ")
          .replace(/[，,。.！!？?：:、]+/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        if (!title) title = inferExamTypeCN(seg) === "作业DDL" ? "课程作业 DDL" : "期末考试";
        actions.push({
          type: "create_exam",
          title: title.slice(0, 28),
          date: dInfo.ymd,
          exam_type: inferExamTypeCN(seg),
          location: loc,
        });
      }
      if (actions.length) {
        return {
          actions,
          reply: `已为你自动识别并写入 **${actions.length} 条** 考试/DDL 倒计时，首页「考试与 DDL 倒计时」区域已实时更新。`,
        };
      }
    }

    // 3. 放假停课 / 调休补课
    const dOverride = parseNaturalDateCN(q, nowDate);
    if (dOverride && /(放假|停课|调休|补课)/.test(q)) {
      const wdMap = { "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "日": 7, "天": 7 };
      const makeupMatch = q.match(/(?:按|上|补|调成)周([一二三四五六日天])/);
      if (makeupMatch) {
        const fw = wdMap[makeupMatch[1]];
        actions.push({
          type: "add_override",
          date: dOverride.ymd,
          mode: "makeup",
          fromWeekday: fw,
          label: `调休按${WEEKDAYS[fw - 1]}上课`,
        });
        return { actions, reply: `已设置 **${dOverride.ymd}** 调休按 **${WEEKDAYS[fw - 1]}** 课表上课。` };
      }
      actions.push({ type: "add_override", date: dOverride.ymd, mode: "holiday", label: "放假停课" });
      return { actions, reply: `已将 **${dOverride.ymd}** 设为放假停课，当日课程与提醒将自动跳过。` };
    }

    // 4. 修改教室（如“把软件工程教室改成 N2402”）
    const roomChange = q.match(/把(.{2,18}?)(?:的)?(?:教室|地点|上课地点)(?:改|换|调)(?:成|为|到)\s*([A-Za-z0-9\u4e00-\u9fa5\-]{2,20})/);
    if (roomChange) {
      const wdMap = { "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "日": 7, "天": 7 };
      let cname = roomChange[1].trim();
      let wd = null;
      const wdHit = cname.match(/周([一二三四五六日天])/);
      if (wdHit) {
        wd = wdMap[wdHit[1]];
        cname = cname.replace(wdHit[0], "").replace(/的$/, "").trim();
      }
      actions.push({ type: "update_course", match_name: cname, match_weekday: wd, location: roomChange[2].trim() });
      return { actions, reply: `已尝试将《${cname}》的上课教室更新为 **${roomChange[2].trim()}**。` };
    }

    // 5. 快捷修改 App 设置
    const settingPatch = { type: "update_settings" };
    let hasSetting = false;
    const minMatch = q.match(/提前\s*(\d{1,2})\s*分钟/);
    if (minMatch) { settingPatch.remind_minutes = Number(minMatch[1]); hasSetting = true; }
    if (/(深色模式|暗黑模式|夜间模式)/.test(q)) { settingPatch.theme = "dark"; hasSetting = true; }
    else if (/(浅色模式|亮色模式|日间模式)/.test(q)) { settingPatch.theme = "light"; hasSetting = true; }
    else if (/跟随系统/.test(q)) { settingPatch.theme = "auto"; hasSetting = true; }
    for (const p of Object.keys(PERSONA_PROMPTS)) {
      if (q.includes(p)) { settingPatch.persona = p; hasSetting = true; break; }
    }
    if (/(开启|打开|显示).*(周末)/.test(q)) { settingPatch.show_weekend = true; hasSetting = true; }
    else if (/(关闭|隐藏).*(周末)/.test(q)) { settingPatch.show_weekend = false; hasSetting = true; }
    if (hasSetting) {
      actions.push(settingPatch);
      return { actions, reply: "已按你的要求更新应用设置。" };
    }

    return null;
  }

  function extractActionsFromLlmReply(rawContent) {
    const text = String(rawContent || "");
    const match = text.match(/<actions>\s*([\s\S]*?)\s*<\/actions>/i);
    if (!match) return { cleanText: text.trim(), actions: [] };
    const cleanText = text.replace(match[0], "").trim();
    let jsonStr = match[1].trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
    try {
      const parsed = JSON.parse(jsonStr);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      return { cleanText, actions: arr };
    } catch (_) {
      return { cleanText, actions: [] };
    }
  }

  async function chat(question, history = []) {
    const courses = loadCourses();
    const exams = loadExams();
    const settings = loadSettings();
    const periodTimes = settings.period_times || DEFAULT_PERIOD_TIMES;
    const now = getRealNow();
    const currentWeek = getClampedCurrentWeek(now.date, settings.semester_start);
    const q = question.trim();
    const dayCourses = getDayCourses(courses, now.weekday, currentWeek);

    if (isApiReady(settings)) {
      const todayYmd = formatYmd(now.date);
      const upcomingCal = [];
      for (let i = 0; i < 14; i++) {
        const d = new Date(now.date.getFullYear(), now.date.getMonth(), now.date.getDate() + i);
        const wd = d.getDay() === 0 ? 7 : d.getDay();
        upcomingCal.push(`${formatYmd(d)}(${WEEKDAYS[wd - 1]})`);
      }
      const scheduleSummary = JSON.stringify(
        courses.map((c) => ({
          id: c.id,
          name: c.name,
          weekday: c.weekday,
          day: WEEKDAYS[c.weekday - 1],
          periods: `${c.start_period}-${c.end_period}节`,
          time: getCourseTimeRange(c, periodTimes).join("-"),
          weeks: formatWeeksSummary(c.weeks),
          activeThisWeek: courseActiveInWeek(c, currentWeek),
          location: c.location,
          teacher: c.teacher,
        }))
      );
      const examsSummary = JSON.stringify(exams);
      const sysPrompt = [
        `你是校园效率 Agent「课小助」，说话风格：${settings.persona}（${PERSONA_PROMPTS[settings.persona] || ""}）。`,
        `当前真实日期：${todayYmd}（第 ${currentWeek} 周 ${WEEKDAYS[now.weekday - 1]} ${now.clock_str}）。`,
        `未来14天日历对照：${upcomingCal.join("、")}。`,
        `你不仅能回答问题，还可以直接操作用户课表与倒计时！当用户要求添加/删除考试或DDL倒计时、加/改/删课程、设置放假停课/调休、或修改提醒/主题/语气/周末显示设置时，请在回复末尾附带一个 <actions>[...]</actions> JSON 数组块（仅放合法 JSON 数组），支持以下动作：`,
        `1. {"type":"create_exam","title":"纯科目名称(如 Linux 操作系统期末考试，严禁包含学期号/课程代码/监考老师/学院名)","date":"YYYY-MM-DD","exam_type":"考试|作业DDL|答辩","location":"时间段+考场+座号(如 08:30-10:30 · 安宁校区 N2304)"}`,
        `2. {"type":"delete_exam","id":"可选","title":"要删除的倒计时名称"} / {"type":"clear_exams"}`,
        `3. {"type":"create_course","name":"课名","weekday":1,"start_period":1,"end_period":2,"weeks":[1,2,3],"location":"","teacher":"","notes":""}`,
        `4. {"type":"update_course","id":"可选","match_name":"原课名关键词","match_weekday":1,"location":"新教室","teacher":"可选"}`,
        `5. {"type":"delete_course","id":"可选","match_name":"课名关键词","weekday":1}`,
        `6. {"type":"add_override","date":"YYYY-MM-DD","mode":"holiday|makeup","fromWeekday":5,"label":"说明"}`,
        `7. {"type":"delete_override","date":"YYYY-MM-DD"}`,
        `8. {"type":"update_settings","remind_minutes":15,"persona":"温和提醒|简洁干练|严格督学|轻松幽默","theme":"auto|light|dark","show_weekend":true}`,
        `若用户只是普通咨询/查询/规划，不要输出 <actions> 块。严禁编造不存在的课程或日期。`,
        `当前课表：${scheduleSummary}`,
        `当前考试与DDL倒计时：${examsSummary}`,
        `当前设置：提醒提前${settings.remind_minutes}分钟、主题${settings.theme}、显示周末=${Boolean(settings.show_weekend)}。`,
      ].join("\n");

      const recentMsgs = Array.isArray(history)
        ? history
            .filter((m) => m && (m.role === "user" || m.role === "assistant") && m.content)
            .slice(-8)
            .map((m) => ({ role: m.role, content: String(m.content).slice(0, 600) }))
        : [];
      const messages = [{ role: "system", content: sysPrompt }, ...recentMsgs, { role: "user", content: q }];

      const { content, error } = await callOpenAICompat(settings, messages);
      if (content) {
        const { cleanText, actions } = extractActionsFromLlmReply(content);
        const exec = executeAiActions(actions);
        let newState = null;
        if (exec.stateChanged) {
          newState = buildState();
          syncAndroidNative(newState);
        }
        return {
          answer: cleanText || (exec.results.length ? "已完成你的操作。" : content),
          source: settings.api_model,
          apiError: null,
          actions: exec.results,
          stateChanged: exec.stateChanged,
          state: newState,
        };
      }
      // API 调用失败时自动降级到本地 Agent
      const localAct = tryLocalAiActions(q, courses, exams, settings, now.date);
      if (localAct) {
        const exec = executeAiActions(localAct.actions);
        const newState = exec.stateChanged ? buildState() : null;
        if (newState) syncAndroidNative(newState);
        return {
          answer: localAct.reply,
          source: "离线智能执行",
          apiError: error,
          actions: exec.results,
          stateChanged: exec.stateChanged,
          state: newState,
        };
      }
      const fallback = buildLocalChatAnswer(q, courses, dayCourses, currentWeek, now.date, settings.semester_start, periodTimes, exams);
      return { answer: fallback, source: "离线规则回复", apiError: error, actions: [], stateChanged: false, state: null };
    }

    // 免 Key 模式：优先识别可执行动作（自动填考试倒计时、调休、改教室、改设置）
    const localAct = tryLocalAiActions(q, courses, exams, settings, now.date);
    if (localAct) {
      const exec = executeAiActions(localAct.actions);
      const newState = exec.stateChanged ? buildState() : null;
      if (newState) syncAndroidNative(newState);
      return {
        answer: localAct.reply,
        source: "课小助 · 本地执行",
        apiError: null,
        actions: exec.results,
        stateChanged: exec.stateChanged,
        state: newState,
      };
    }

    return {
      answer: buildLocalChatAnswer(q, courses, dayCourses, currentWeek, now.date, settings.semester_start, periodTimes, exams),
      source: "课小助",
      apiError: null,
      actions: [],
      stateChanged: false,
      state: null,
    };
  }

  function buildLocalChatAnswer(q, courses, todayList, currentWeek, nowDate, semesterStart, periodTimes, exams = []) {
    if (/(考试|DDL|ddl|倒计时|答辩)/.test(q)) {
      const upcoming = computeExamItems(exams, nowDate);
      if (!upcoming.length) {
        return "当前还没有考试或 DDL 倒计时。你可以直接对我说：**「1月5号操作系统期末考在N2501，帮我加倒计时」**，我会自动帮你填好！";
      }
      return (
        `当前共有 **${upcoming.length} 条** 考试与 DDL 倒计时：\n` +
        upcoming
          .map((ex) => {
            const dTxt = ex.daysLeft === 0 ? "今天" : ex.daysLeft < 0 ? "已结束" : `${ex.daysLeft} 天后`;
            return `- **${ex.title}**（${ex.type || "考试"}）· ${ex.date}（${dTxt}）${ex.location ? ` · ${ex.location}` : ""}`;
          })
          .join("\n")
      );
    }
    if (!courses.length) {
      return "当前还没有课程记录。可以先在「智能导课」粘贴文字/上传截图，或在「课表」手动添加课程。";
    }
    const todayWd = nowDate.getDay() === 0 ? 7 : nowDate.getDay();
    if (/简报|日程诊断|今日规划/.test(q)) {
      return buildLocalBriefing(todayList, WEEKDAYS[todayWd - 1], currentWeek, periodTimes);
    }
    const tmrDate = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + 1);
    const tmrWd = tmrDate.getDay() === 0 ? 7 : tmrDate.getDay();
    const tmrWeek = getRawWeekForDate(tmrDate, semesterStart);
    const tmrList = getDayCourses(courses, tmrWd, tmrWeek);

    if (q.includes("早八") || q.includes("早课")) {
      const early = [];
      for (let wd = 1; wd <= 7; wd++) {
        getDayCourses(courses, wd, currentWeek).forEach((c) => {
          if (Number(c.start_period) === 1) {
            early.push(`- **${WEEKDAYS[wd - 1]} ${getPeriodPair(periodTimes, 1)[0]}**：《${c.name}》 · ${c.location || "未填教室"}`);
          }
        });
      }
      return early.length ? `第 ${currentWeek} 周共有 **${early.length} 节早课**：\n${early.join("\n")}` : `第 ${currentWeek} 周没有第一节早课。`;
    }
    if (q.includes("明天")) {
      return tmrList.length
        ? `明天（第 ${tmrWeek} 周 ${WEEKDAYS[tmrWd - 1]}）共有 **${tmrList.length} 门课**：\n` + tmrList.map((c) => `- **${getCourseTimeRange(c, periodTimes).join("-")}** 《${c.name}》 · ${c.location || "未填教室"}`).join("\n")
        : `明天（第 ${tmrWeek} 周 ${WEEKDAYS[tmrWd - 1]}）全天无课。`;
    }
    if (/今天|今日/.test(q)) {
      return todayList.length
        ? `今天（第 ${currentWeek} 周 ${WEEKDAYS[todayWd - 1]}）共有 **${todayList.length} 门课**：\n` + todayList.map((c) => `- **${getCourseTimeRange(c, periodTimes).join("-")}** 《${c.name}》 · ${c.location || "未填教室"}`).join("\n")
        : "今天全天无课。";
    }
    if (/空闲|自习|复习|规划/.test(q)) {
      const freeDays = [];
      for (let wd = 1; wd <= 5; wd++) {
        const dc = getDayCourses(courses, wd, currentWeek);
        if (dc.length <= 2) freeDays.push(`- **${WEEKDAYS[wd - 1]}**：仅 ${dc.length} 门课，适合安排整块自习`);
      }
      return `第 ${currentWeek} 周推荐自习时段：\n${freeDays.length ? freeDays.join("\n") : "- 本周工作日课程较满，建议利用晚间或周末复习。"}`;
    }

    const matched = courses.filter((c) => {
      const words = q.match(/[\u4e00-\u9fa5A-Za-z]{2,}/g) || [];
      return words.some((w) => c.name.includes(w));
    });
    if (matched.length) {
      return "为你查到以下课程：\n" + matched.map((c) => `- **${WEEKDAYS[c.weekday - 1]} ${getCourseTimeRange(c, periodTimes).join("-")}** 《${c.name}》（${formatWeeksSummary(c.weeks)}）· ${c.location || "未填教室"}`).join("\n");
    }

    const activeCount = courses.filter((c) => courseActiveInWeek(c, currentWeek)).length;
    return `当前为第 ${currentWeek} 周，本周共 **${activeCount} 门课**（总课表 ${courses.length} 门）。在「设置 → AI 服务」配置模型后可进行自由开放问答。`;
  }

  async function parseText(text) {
    const courses = loadCourses();
    const settings = loadSettings();
    let parsed = null;
    let source = "智能解析";
    let apiError = null;

    if (isApiReady(settings)) {
      const { content, error } = await callOpenAICompat(
        settings,
        [
          {
            role: "system",
            content: "你是大学教务课表结构化解析引擎，严格只输出合法 JSON 数组，不要任何额外解释。",
          },
          {
            role: "user",
            content:
              "提取全部课程为 JSON 数组。每项字段：name(字符串), teacher(字符串), location(字符串), weekday(1-7整数), start_period(1-12整数), end_period(1-12整数), weeks(1-20的整数数组，精确展开多段周次或单双周，如'1-4,7-8周'展开为[1,2,3,4,7,8]), notes(简短备注)。\n\n课程文本：\n" +
              text,
          },
        ],
        null,
        0.1
      );
      if (content) {
        try {
          const m = content.match(/\[[\s\S]*\]/);
          const arr = JSON.parse(m ? m[0] : content);
          if (Array.isArray(arr) && arr.length) {
            parsed = arr.map((it, idx) => normalizeCourse(it, idx));
            source = settings.api_model;
          }
        } catch (_) {
          apiError = "模型返回 JSON 解析异常，已使用本地规则解析";
        }
      } else if (error) {
        apiError = error;
      }
    }

    if (!parsed) parsed = localParseText(text);
    parsed.forEach((item) => {
      const conflicts = detectConflicts(courses, item);
      item.conflict_with = conflicts.length ? conflicts[0].name : "";
    });
    return { courses: parsed, source, apiError, debugInput };
  }


  /* ==========================================================================
     教务 HTML / MHTML 网页课表离线直解（支持正方 / 强智 / 青果 / 树维 / 通用表格）
     ========================================================================== */
  function decodeQuotedPrintableUtf8(str) {
    try {
      const cleaned = str.replace(/=\r?\n/g, "");
      const bytes = [];
      for (let i = 0; i < cleaned.length; i++) {
        if (cleaned[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(cleaned.slice(i + 1, i + 3))) {
          bytes.push(parseInt(cleaned.slice(i + 1, i + 3), 16));
          i += 2;
        } else {
          const code = cleaned.charCodeAt(i);
          if (code < 128) bytes.push(code);
          else {
            const encoded = new TextEncoder().encode(cleaned[i]);
            encoded.forEach((b) => bytes.push(b));
          }
        }
      }
      return new TextDecoder("utf-8", { fatal: false }).decode(new Uint8Array(bytes));
    } catch (_) {
      return str;
    }
  }

  function unwrapMhtmlIfNeeded(raw) {
    const text = String(raw || "");
    if (!/MIME-Version:|Content-Type:\s*multipart\/related/i.test(text.slice(0, 1500))) {
      return text;
    }
    const htmlMatch = text.match(/Content-Type:\s*text\/html[\s\S]*?\r?\n\r?\n([\s\S]*?)(?:\r?\n--[A-Za-z0-9_.-]+|$)/i);
    if (!htmlMatch) return text;
    let body = htmlMatch[1];
    if (/Content-Transfer-Encoding:\s*quoted-printable/i.test(htmlMatch[0].slice(0, 300))) {
      body = decodeQuotedPrintableUtf8(body);
    }
    return body;
  }

  function parseWeekdayHeader(text) {
    const t = String(text || "").replace(/\s+/g, "");
    if (!t || t.length > 12) return 0;
    if (/星期一|周一|Monday|\bMon\b|^一$/i.test(t)) return 1;
    if (/星期二|周二|Tuesday|\bTue\b|^二$/i.test(t)) return 2;
    if (/星期三|周三|Wednesday|\bWed\b|^三$/i.test(t)) return 3;
    if (/星期四|周四|Thursday|\bThu\b|^四$/i.test(t)) return 4;
    if (/星期五|周五|Friday|\bFri\b|^五$/i.test(t)) return 5;
    if (/星期六|周六|Saturday|\bSat\b|^六$/i.test(t)) return 6;
    if (/星期日|星期天|周日|周天|Sunday|\bSun\b|^日$/i.test(t)) return 7;
    return 0;
  }

  function parsePeriodRangeFromText(text) {
    const t = String(text || "");
    let m = t.match(/第?\s*(\d{1,2})\s*[-~～至,，、]\s*(\d{1,2})\s*节/);
    if (m) return [Math.max(1, Math.min(12, Number(m[1]))), Math.max(1, Math.min(12, Number(m[2])))];
    m = t.match(/\[\s*0?(\d{1,2})\s*[-~～]\s*0?(\d{1,2})\s*节?\s*\]/);
    if (m) return [Math.max(1, Math.min(12, Number(m[1]))), Math.max(1, Math.min(12, Number(m[2])))];
    m = t.match(/第?\s*(\d{1,2})\s*节/);
    if (m) {
      const p = Math.max(1, Math.min(12, Number(m[1])));
      return [p, p];
    }
    const cnMap = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12 };
    m = t.match(/第([一二三四五六七八九十]{1,2})节/);
    if (m && cnMap[m[1]]) return [cnMap[m[1]], cnMap[m[1]]];
    m = t.match(/^\s*(\d{1,2})\s*[-~～]\s*(\d{1,2})\s*$/);
    if (m) return [Math.max(1, Math.min(12, Number(m[1]))), Math.max(1, Math.min(12, Number(m[2])))];
    m = t.match(/^\s*(\d{1,2})\s*$/);
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) {
      const p = Number(m[1]);
      return [p, p];
    }
    return null;
  }

  function extractCellLines(td) {
    const cloneTd = td.cloneNode(true);
    cloneTd.querySelectorAll("script,style,noscript").forEach((n) => n.remove());
    let html = cloneTd.innerHTML || "";
    html = html
      .replace(/<hr[^>]*>/gi, "\n---SPLIT---\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(div|p|li|tr)>/gi, "\n");
    const tmp = document.createElement("div");
    tmp.innerHTML = html;
    const raw = (tmp.textContent || "").replace(/\u00a0/g, " ");
    return raw
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }

  function splitCellCourseBlocks(lines) {
    const blocks = [];
    let cur = [];
    const flush = () => {
      if (cur.length) blocks.push(cur);
      cur = [];
    };
    for (const line of lines) {
      if (line === "---SPLIT---" || /^[-—_=]{3,}$/.test(line)) {
        flush();
        continue;
      }
      // 强智/正方单元格中同一格多门课常见特征：上一块已经有周次且新行不像教室/教师/周次
      if (
        cur.length >= 2 &&
        cur.some((x) => /周/.test(x)) &&
        !/周|节|教师|老师|教室|地点|校区|学分|教学班|考核|选课|学时|备注|^[A-Za-z]?\d{3,4}$/.test(line) &&
        cur.length >= 3
      ) {
        flush();
      }
      cur.push(line);
    }
    flush();
    return blocks;
  }

  function stripNoisyEduMeta(raw) {
    return String(raw || "")
      .replace(/教学班组成[：:][^|\n]*(?=\s+(?:周数|校区|上课地点|教室|地点|教师|老师|节次)|$|\|)/g, "")
      .replace(/教学班[：:][^|\n]*(?=\s+(?:教学班组成|考核方式|选课备注|课程学时组成|周学时|总学时|学分|周数|校区|上课地点|教室|地点|教师|老师)|$|\|)/g, "")
      .replace(/考核方式[：:][^|\n]*(?=\s+(?:选课备注|课程学时组成|周学时|总学时|学分|周数|校区|上课地点|教室|地点|教师|老师)|$|\|)/g, "")
      .replace(/选课备注[：:][^|\n]*(?=\s+(?:课程学时组成|周学时|总学时|学分|周数|校区|上课地点|教室|地点|教师|老师)|$|\|)/g, "")
      .replace(/课程学时组成[：:][^|\n]*(?=\s+(?:周学时|总学时|学分|周数|校区|上课地点|教室|地点|教师|老师)|$|\|)/g, "")
      .replace(/周学时[：:][^|\n]*(?=\s+(?:总学时|学分|周数|校区|上课地点|教室|地点|教师|老师)|$|\|)/g, "")
      .replace(/总学时[：:][^|\n]*(?=\s+(?:学分|周数|校区|上课地点|教室|地点|教师|老师)|$|\|)/g, "")
      .replace(/学分[：:]\s*[\d.]+/g, "")
      .replace(/\|\s*\|/g, "|")
      .replace(/^\s*\|\s*|\s*\|\s*$/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
  }

  function cleanCourseTitle(raw) {
    return String(raw || "")
      .replace(/^[▲△▼▽■□★☆◆◇●○•·\s]+/, "")
      .replace(/[▲△▼▽■□★☆◆◇●○•·\s]+$/, "")
      .replace(/\{[^}]*周[^}]*\}/g, "")
      .replace(/\([^)]*周[^)]*\)/g, "")
      .replace(/\[[^\]]*节[^\]]*\]/g, "")
      .replace(/周[一二三四五六日天]第?\d+[-,，]\d+节/g, "")
      .replace(/\s+(?:周数|校区|上课地点|教室|地点|教师|授课教师|任课教师|老师|教学班)[：:].*$/, "")
      .replace(/[▲△▼▽■□★☆◆◇●○•·\s]+$/, "")
      .trim();
  }

  function parseCourseBlockInGrid(block, weekday, defaultStart, defaultEnd, idx) {
    const cleanedLines = block.map((s) => stripNoisyEduMeta(s)).filter(Boolean);
    const joined = cleanedLines.join(" ").trim();
    if (!joined || joined.length < 2) return null;
    if (/^(上午|下午|晚上|午休|节次|时间|星期|周一|周二|周三|周四|周五|周六|周日|课表信息|课程信息)$/.test(joined)) return null;

    let sp = defaultStart;
    let ep = defaultEnd;
    // 仅当正文明确包含「X-Y节」或「[X-Y节]」时才覆盖表格定位的节次，避免误抓教学班号或学时数字
    const explicitPeriodMatch =
      joined.match(/(?:第\s*(\d{1,2})\s*[-~～至,，、]\s*(\d{1,2})\s*节|\(\s*(\d{1,2})\s*[-~～]\s*(\d{1,2})\s*节\s*\)|\[\s*0?(\d{1,2})\s*[-~～]\s*0?(\d{1,2})\s*节\s*\])/);
    if (explicitPeriodMatch) {
      const a = Number(explicitPeriodMatch[1] || explicitPeriodMatch[3] || explicitPeriodMatch[5]);
      const b = Number(explicitPeriodMatch[2] || explicitPeriodMatch[4] || explicitPeriodMatch[6]);
      if (a >= 1 && a <= 12 && b >= a && b <= 12) {
        sp = a;
        ep = b;
      }
    }

    const fieldStop = "(?=\\s+(?:周数|校区|上课地点|教室|地点|场地|教师|授课教师|任课教师|老师|教学班|教学班组成|考核方式|选课备注|课程学时组成|周学时|总学时|学分|节次)[：:]|$|\\|)";
    const extractField = (pattern) => {
      const m = joined.match(new RegExp(pattern + "[：:]\\s*([^|\\n]+?)" + fieldStop));
      return m ? m[1].trim() : "";
    };

    const weekField = extractField("周数");
    const campusField = extractField("校区");
    const roomField = extractField("(?:上课地点|教室|地点|场地)");
    const teacherField = extractField("(?:授课教师|任课教师|教师|老师)");

    const weeksSource = weekField ? (weekField.includes("周") ? weekField : weekField + "周") : joined;
    const weeks = /周/.test(weeksSource) ? parseWeeksExpression(weeksSource) : Array.from({ length: 16 }, (_, i) => i + 1);

    let name = "";
    let teacher = teacherField;
    let location = "";
    if (campusField && roomField) {
      location = roomField.includes(campusField) ? roomField : `${campusField} ${roomField}`;
    } else {
      location = roomField || campusField;
    }

    const notesParts = [];

    for (const rawLine of cleanedLines) {
      const line = rawLine.trim();
      if (!line) continue;

      if (!name) {
        // 如果第一行把课名和「周数：...」拼在同一行，先截出前面的课名
        const candidate = cleanCourseTitle(line);
        if (candidate && !/^(周数|校区|上课地点|教室|地点|教师|老师|教学班|考核方式|选课备注|学分)[：:]/.test(line) && !/^\d+[-,]\d+周/.test(candidate)) {
          name = candidate;
          continue;
        }
      }

      // 跳过已被键值解析提取过的纯元数据行
      if (/^(?:周数|校区|上课地点|教室|地点|场地|教师|授课教师|任课教师|老师|教学班|教学班组成|考核方式|选课备注|课程学时组成|周学时|总学时|学分)[：:]/.test(line)) {
        continue;
      }

      if (!location && /(楼|教|室|馆|场|中心|阶梯|机房|实验|校区|[A-Za-z]-?\d{3}|\d{3,4})/.test(line) && !/周数|学时|学分/.test(line)) {
        location = line.replace(/^(?:上课地点|教室|地点|场地)[：:]\s*/, "").trim();
        continue;
      }
      if (!teacher && (/老师|教授|讲师/.test(line) || /^[\u4e00-\u9fa5]{2,4}(?:[,，、][\u4e00-\u9fa5]{2,4})*$/.test(line))) {
        teacher = line;
        continue;
      }
      if (/周|第?\d+[-,，]\d+节|\[\d+-\d+节\]/.test(line)) {
        continue;
      }
      notesParts.push(line);
    }

    if (!name) return null;
    return normalizeCourse(
      {
        name,
        teacher,
        location,
        weekday,
        start_period: sp,
        end_period: Math.max(sp, ep),
        weeks,
        notes: notesParts.slice(0, 2).join(" · "),
      },
      idx
    );
  }

  function extractCellCourseBlocks(td) {
    const blocks = [];
    // 正方新教务同一格多门课通常包在多个 .timetable_con 或 .kbcontent > div 中
    const cons = td.querySelectorAll(".timetable_con, .kbcontent > div");
    if (cons && cons.length > 1) {
      cons.forEach((el) => {
        const lines = extractCellLines(el);
        if (lines.length) blocks.push(lines);
      });
    }
    if (!blocks.length) {
      const lines = extractCellLines(td);
      if (lines.length) {
        const splitBlocks = splitCellCourseBlocks(lines);
        splitBlocks.forEach((b) => {
          if (b.length) blocks.push(b);
        });
      }
    }
    return blocks;
  }

  /**
   * 统一的结构化 HTML 课表坐标提取器（离线本地解析与 AI 解析共用同一套精确坐标算法）：
   * 路径 A：正方新教务 td[id="星期-节次"]
   * 路径 B：通用横向 2D rowspan/colspan 课表矩阵
   * 路径 C：手机端正方「列表」垂直三列表格（星期 | 节次 | 课表信息 + rowspan）
   */
  function extractStructuredRecords(doc) {
    const records = [];
    const seenKeys = new Set();

    const pushRecord = (wd, sp, ep, blocks) => {
      if (!blocks || !blocks.length) return;
      const flatTxt = blocks.map((b) => b.join(" | ")).join(" // ").trim();
      if (!flatTxt || flatTxt.length < 2) return;
      const key = `${wd}-${sp}-${ep}-${flatTxt}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      records.push({ weekday: wd, startPeriod: sp, endPeriod: ep, blocks });
    };

    // 路径 A：正方新教务精确单元格 id="w-p"（限定单一主表，避免混入隐藏重复表）
    let zfCells = [];
    const allTables = Array.from(doc.querySelectorAll("table"));
    for (const tbl of allTables) {
      const cells = Array.from(tbl.querySelectorAll("td[id]")).filter((td) =>
        /^[1-7]-\d{1,2}$/.test((td.id || "").trim())
      );
      if (cells.length > zfCells.length) zfCells = cells;
    }
    if (!zfCells.length) {
      zfCells = Array.from(doc.querySelectorAll("td[id]")).filter((td) =>
        /^[1-7]-\d{1,2}$/.test((td.id || "").trim())
      );
    }
    if (zfCells.length >= 5) {
      zfCells.forEach((td) => {
        const m = td.id.trim().match(/^([1-7])-(\d{1,2})$/);
        if (!m) return;
        const wd = Number(m[1]);
        const sp = Math.max(1, Math.min(12, Number(m[2])));
        const rs = Math.max(1, parseInt(td.getAttribute("rowspan") || "1", 10) || 1);
        const ep = Math.max(sp, Math.min(12, sp + rs - 1));
        const blocks = extractCellCourseBlocks(td);
        pushRecord(wd, sp, ep, blocks);
      });
      if (records.length) return records;
    }

    // 仅遍历顶层非嵌套表格，防止嵌套子表重复展开
    const tables = allTables.filter((t) => !t.parentElement || !t.parentElement.closest("table"));

    // 路径 B：通用横向 2D rowspan/colspan 矩阵展开
    for (const table of tables) {
      const rows = Array.from(table.rows || []);
      if (rows.length < 3) continue;

      const occ = [];
      let headerRowIdx = -1;
      let colToWeekday = {};

      for (let r = 0; r < Math.min(rows.length, 4); r++) {
        const cells = Array.from(rows[r].children).filter((el) => el.tagName === "TD" || el.tagName === "TH");
        if (!occ[r]) occ[r] = [];
        let col = 0;
        const found = {};
        for (const cell of cells) {
          while (occ[r][col]) col++;
          const cs = Math.max(1, parseInt(cell.getAttribute("colspan") || "1", 10) || 1);
          const rs = Math.max(1, parseInt(cell.getAttribute("rowspan") || "1", 10) || 1);
          const wd = parseWeekdayHeader(cell.textContent || "");
          for (let dr = 0; dr < rs; dr++) {
            if (!occ[r + dr]) occ[r + dr] = [];
            for (let dc = 0; dc < cs; dc++) {
              occ[r + dr][col + dc] = true;
              if (wd > 0 && dr === 0) found[col + dc] = wd;
            }
          }
          col += cs;
        }
        if (Object.keys(found).length >= 5) {
          headerRowIdx = r;
          colToWeekday = found;
          break;
        }
      }
      if (headerRowIdx < 0) continue;

      const gridOcc = [];
      let nextPeriod = 1;
      for (let r = 0; r < rows.length; r++) {
        const cells = Array.from(rows[r].children).filter((el) => el.tagName === "TD" || el.tagName === "TH");
        if (!gridOcc[r]) gridOcc[r] = [];
        let col = 0;
        let rowPeriodRange = null;
        const rowCourseCells = [];

        for (const cell of cells) {
          while (gridOcc[r][col]) col++;
          const cs = Math.max(1, parseInt(cell.getAttribute("colspan") || "1", 10) || 1);
          const rs = Math.max(1, parseInt(cell.getAttribute("rowspan") || "1", 10) || 1);
          for (let dr = 0; dr < rs; dr++) {
            if (!gridOcc[r + dr]) gridOcc[r + dr] = [];
            for (let dc = 0; dc < cs; dc++) {
              gridOcc[r + dr][col + dc] = true;
            }
          }

          if (r > headerRowIdx) {
            const wd = colToWeekday[col] || 0;
            if (!wd) {
              const pr = parsePeriodRangeFromText(cell.textContent || "");
              if (pr) rowPeriodRange = pr;
            } else {
              const blocks = extractCellCourseBlocks(cell);
              if (blocks.length) rowCourseCells.push({ wd, rs, blocks });
            }
          }
          col += cs;
        }

        if (r > headerRowIdx) {
          let sp = nextPeriod;
          let baseSpan = 1;
          if (rowPeriodRange) {
            sp = rowPeriodRange[0];
            baseSpan = Math.max(1, rowPeriodRange[1] - rowPeriodRange[0] + 1);
            nextPeriod = Math.min(12, rowPeriodRange[1] + 1);
          } else if (rowCourseCells.length) {
            nextPeriod = Math.min(12, sp + 1);
          }
          rowCourseCells.forEach((rc) => {
            const ep = Math.max(sp, Math.min(12, sp + Math.max(baseSpan, rc.rs) - 1));
            pushRecord(rc.wd, sp, ep, rc.blocks);
          });
        }
      }
      if (records.length) return records;
    }

    // 路径 C：手机端正方新教务「列表」视图（垂直三列表：星期 | 节次 | 课表信息 + rowspan）
    for (const table of tables) {
      const rows = Array.from(table.rows || []);
      if (rows.length < 2) continue;

      let wdCol = -1;
      let periodCol = -1;
      let infoCol = -1;
      let startRow = 0;

      const firstCells = Array.from(rows[0].children).filter((el) => el.tagName === "TD" || el.tagName === "TH");
      firstCells.forEach((cell, idx) => {
        const t = (cell.textContent || "").replace(/\s+/g, "");
        if (/^星期$/.test(t)) wdCol = idx;
        else if (/^节次$/.test(t)) periodCol = idx;
        else if (/(课表信息|课程信息|课程)/.test(t)) infoCol = idx;
      });
      if (wdCol >= 0 && periodCol >= 0 && infoCol >= 0) {
        startRow = 1;
      } else {
        const probeText = rows.slice(0, 8).map((r) => (r.textContent || "")).join(" ");
        if (/星期[一二三四五六日天]/.test(probeText) && /\b\d{1,2}\s*[-~至到]\s*\d{1,2}\b/.test(probeText)) {
          wdCol = 0; periodCol = 1; infoCol = 2; startRow = 0;
        } else {
          continue;
        }
      }

      const gridOcc = [];
      const colVal = [];
      let activeWd = 0;
      let activePr = null;

      for (let r = startRow; r < rows.length; r++) {
        const cells = Array.from(rows[r].children).filter((el) => el.tagName === "TD" || el.tagName === "TH");
        if (!gridOcc[r]) gridOcc[r] = [];
        if (!colVal[r]) colVal[r] = {};
        let col = 0;

        for (const cell of cells) {
          while (gridOcc[r][col]) col++;
          const cs = Math.max(1, parseInt(cell.getAttribute("colspan") || "1", 10) || 1);
          const rs = Math.max(1, parseInt(cell.getAttribute("rowspan") || "1", 10) || 1);
          for (let dr = 0; dr < rs; dr++) {
            if (!gridOcc[r + dr]) gridOcc[r + dr] = [];
            if (!colVal[r + dr]) colVal[r + dr] = {};
            for (let dc = 0; dc < cs; dc++) {
              gridOcc[r + dr][col + dc] = true;
              colVal[r + dr][col + dc] = cell;
            }
          }
          col += cs;
        }

        const wdCell = colVal[r][wdCol];
        if (wdCell) {
          const parsedWd = parseWeekdayHeader(wdCell.textContent || "");
          if (parsedWd > 0) activeWd = parsedWd;
        }
        const prCell = colVal[r][periodCol];
        if (prCell) {
          const parsedPr = parsePeriodRangeFromText(prCell.textContent || "");
          if (parsedPr) activePr = parsedPr;
        }
        const infoCell = colVal[r][infoCol];
        if (activeWd > 0 && activePr && infoCell) {
          const blocks = extractCellCourseBlocks(infoCell);
          pushRecord(activeWd, activePr[0], activePr[1], blocks);
        }
      }
      if (records.length) return records;
    }

    return records;
  }

  function localParseHtmlTables(doc) {
    const records = extractStructuredRecords(doc);
    const results = [];
    const seen = new Set();

    for (const rec of records) {
      for (const block of rec.blocks) {
        const item = parseCourseBlockInGrid(block, rec.weekday, rec.startPeriod, rec.endPeriod, results.length);
        if (item) {
          const key = `${item.name}|${item.weekday}|${item.start_period}|${item.end_period}|${item.weeks.join(",")}|${item.location}`;
          if (!seen.has(key)) {
            seen.add(key);
            results.push(item);
          }
        }
      }
    }
    return results;
  }

  function extractStructuredCellsForAi(doc) {
    const records = extractStructuredRecords(doc);
    return records
      .map((rec) => {
        const txt = rec.blocks
          .map((b) => stripNoisyEduMeta(b.join(" | ")))
          .filter(Boolean)
          .join("\n  [同格另一门] ");
        return `[星期${rec.weekday} | 第${rec.startPeriod}-${rec.endPeriod}节]\n  ${txt}`;
      })
      .join("\n---\n");
  }

  function compactHtmlForAi(doc) {
    const cloneRoot = (doc.body || doc.documentElement).cloneNode(true);
    cloneRoot.querySelectorAll("script,style,noscript,svg,iframe,img,link,meta,input,button,select,nav,footer").forEach((n) => n.remove());
    // 优先提取包含星期或课程信息的 <table>，大幅节省 Token 并保留 rowspan/colspan
    const tables = Array.from(cloneRoot.querySelectorAll("table")).filter((t) => {
      const txt = (t.textContent || "").trim();
      return txt.length > 30 && /(周一|星期一|周二|星期二|第.*节|课程|教室|周)/.test(txt);
    });
    const targetNodes = tables.length ? tables : [cloneRoot];
    const stripAttrs = (el) => {
      if (el.attributes) {
        Array.from(el.attributes).forEach((attr) => {
          const k = attr.name.toLowerCase();
          if (k !== "rowspan" && k !== "colspan" && k !== "id") el.removeAttribute(attr.name);
        });
      }
      Array.from(el.children || []).forEach(stripAttrs);
    };
    targetNodes.forEach(stripAttrs);
    const htmlStr = targetNodes
      .map((n) => n.outerHTML || n.innerHTML || "")
      .join("\n")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/\s{2,}/g, " ")
      .replace(/>\s+</g, "><")
      .trim();
    return htmlStr.slice(0, 28000);
  }

  async function parseHtml(rawHtml) {
    const courses = loadCourses();
    const settings = loadSettings();
    const unwrapped = unwrapMhtmlIfNeeded(rawHtml);
    let parsed = [];
    let source = "HTML 本地解析";
    let apiError = null;
    let debugInput = "";

    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(unwrapped, "text/html");

      // 1. 优先用确定性 2D 网格算法展开每个单元格的精确 (星期, 节次) 坐标，再交给 AI 提取字段与拆解多课/周次
      if (isApiReady(settings)) {
        const structuredCells = extractStructuredCellsForAi(doc);
        const aiInput = structuredCells.length > 20 ? structuredCells.slice(0, 28000) : compactHtmlForAi(doc);
        debugInput = aiInput;
        const isStructured = structuredCells.length > 20;
        if (aiInput.length > 20) {
          const sysPrompt = isStructured
            ? "你是大学教务课表结构化解析专家。输入中的每段 [星期X | 第Y-Z节] 已由程序按教务表格精确算出星期和节次。请严格遵守：1) weekday 必须严格等于标题中的 X（1-7整数，严禁自行改星期）；2) 若正文明确写了节次如(5-7节)或[05-07节]，start_period/end_period 以正文为准，否则使用 Y-Z；3) 课程名去掉前后的装饰符号（如 ▲ ■ ☆ ★ ●）；4) 同一格内若有多门课（或同一门课有不同周次/教室），必须拆成多条独立记录，绝不遗漏；5) weeks 必须是 1-20 升序整数数组，精确展开单双周和多段周次（如 1-6,8-12周）。严格只输出合法 JSON 数组，不要任何解释或 Markdown。字段：name, teacher, location, weekday, start_period, end_period, weeks, notes。"
            : "你是大学教务 HTML 课表解析专家。请根据 HTML 表格结构（注意 id/rowspan/colspan 对应的星期列与节次行）精确提取所有课程，严格只输出 JSON 数组，不要任何解释或 Markdown。每项字段：name(课程名，去掉▲■☆等符号), teacher(教师), location(教室), weekday(1-7整数), start_period(1-12整数), end_period(1-12整数), weeks(1-20的升序整数数组，精确展开单双周、多段周次), notes(备注)。同一格有多门课要拆成多条记录并去重。";
          const { content, error } = await callOpenAICompat(
            settings,
            [
              { role: "system", content: sysPrompt },
              {
                role: "user",
                content: (isStructured ? "请解析以下已定位好星期与节次的教务课表单元格：\n" : "请解析以下教务系统 HTML 课表：\n") + aiInput,
              },
            ],
            null,
            0.1
          );
          if (content) {
            try {
              const m = content.match(/\[[\s\S]*\]/);
              const arr = JSON.parse(m ? m[0] : content);
              if (Array.isArray(arr) && arr.length) {
                parsed = arr.map((it, idx) => normalizeCourse(it, idx));
                source = `HTML + ${settings.api_model}`;
              }
            } catch (_) {
              apiError = "AI 返回 JSON 解析异常，已自动切换本地 HTML 解析";
            }
          } else if (error) {
            apiError = `AI 解析失败（${error}），已自动切换本地 HTML 解析`;
          }
        }
      }

      // 2. 未配置 API 或 AI 解析未返回有效课程时，回退到本地表格解析
      if (!parsed.length) {
        parsed = localParseHtmlTables(doc);
      }

      // 3. 本地表格也未命中时，提取纯文本走本地规则兜底
      if (!parsed.length) {
        doc.querySelectorAll("script,style,noscript,svg").forEach((n) => n.remove());
        const plainText = (doc.body?.innerText || doc.body?.textContent || "")
          .replace(/[ \t]+/g, " ")
          .replace(/\n{3,}/g, "\n\n")
          .trim();
        if (plainText) {
          parsed = localParseText(plainText.slice(0, 12000));
          source = "HTML 纯文本本地解析";
        }
      }
    } catch (e) {
      apiError = "HTML 解析异常：" + e.message;
    }

    if (!parsed.length && !apiError) {
      apiError = "未在 HTML 中识别到课表，请确认保存的是包含完整课表的教务网页，或在「设置 → AI 服务」配置模型后重试。";
    }

    parsed.forEach((item) => {
      const conflicts = detectConflicts(courses, item);
      item.conflict_with = conflicts.length ? conflicts[0].name : "";
    });
    return { courses: parsed, source, apiError };
  }


  async function parseUrl(rawUrl) {
    let url = String(rawUrl || "").trim();
    if (!url) {
      return { courses: [], source: "", apiError: "请输入课表网页链接（URL）" };
    }
    if (!/^https?:\/\//i.test(url)) {
      url = "https://" + url;
    }
    try {
      new URL(url);
    } catch (_) {
      return { courses: [], source: "", apiError: "链接格式不正确，请输入完整的 http:// 或 https:// 网址" };
    }

    const res = await nativeHttpGetText(url);
    if (!res.ok) {
      return {
        courses: [],
        source: "",
        apiError: `网页抓取失败（${res.status || "网络错误"}）：${res.error || "目标网页无法访问或拒绝请求"}`,
      };
    }
    const html = String(res.body || "").trim();
    if (!html) {
      return { courses: [], source: "", apiError: "网页返回内容为空，请确认链接可直接访问" };
    }

    // 检测是否跳到了需要登录的页面且无明显课表表格
    const hasPasswordInput = /<input[^>]+type=["']?password["']?/i.test(html);
    const hasTable = /<table\b/i.test(html);
    const result = await parseHtml(html);
    if (!result.courses.length && hasPasswordInput && !hasTable) {
      result.apiError = "该链接跳转到登录页，无法直接拉取课表。请确认输入的是无需登录的公开课表链接。";
    }
    return result;
  }

  async function parseImage(dataUrlOrList) {
    const courses = loadCourses();
    const settings = loadSettings();
    const urls = Array.isArray(dataUrlOrList) ? dataUrlOrList.filter(Boolean) : [dataUrlOrList].filter(Boolean);

    if (!urls.length) {
      return { courses: [], source: "", apiError: "未读取到有效的图片或 PDF 页面内容。" };
    }

    if (!isApiReady(settings)) {
      return {
        courses: [],
        source: "",
        needApi: true,
        apiError: "截图 / PDF 识课需要视觉大模型支持，请先前往「设置 → AI 服务」配置模型（推荐通义千问 VL、智谱 GLM-4V 或 GPT-4o）。",
      };
    }

    const vModel = API_PRESETS[settings.api_provider]?.vision_model || settings.api_model;
    const batchSize = 3;
    const merged = [];
    const seen = new Set();
    let lastError = null;

    for (let i = 0; i < urls.length; i += batchSize) {
      const batch = urls.slice(i, i + batchSize);
      const startPage = i + 1;
      const endPage = i + batch.length;
      const isMulti = urls.length > 1;
      const userContent = [
        {
          type: "text",
          text: isMulti
            ? `这是大学课程表 PDF 的第 ${startPage}-${endPage} 页（共 ${urls.length} 页）。请提取这几页中的全部课程，严格只输出 JSON 数组，不要任何解释。每项字段：name, teacher, location, weekday(1-7), start_period(1-12), end_period(1-12), weeks(1-20的整数数组，精确展开单双周和多段周次), notes。若当前页没有课程则输出 []。`
            : "这是一张大学课程表（截图或 PDF 导出页）。请识别图中所有课程，严格只输出 JSON 数组，不要任何解释。每项字段：name, teacher, location, weekday(1-7), start_period(1-12), end_period(1-12), weeks(1-20的整数数组，精确展开单双周和多段周次), notes。",
        },
        ...batch.map((u) => ({ type: "image_url", image_url: { url: u } })),
      ];

      const { content, error } = await callOpenAICompat(
        settings,
        [{ role: "user", content: userContent }],
        vModel,
        0.1
      );

      if (error) {
        lastError = `第 ${startPage}-${endPage} 页识别失败：${error}`;
        continue;
      }

      try {
        const m = content.match(/\[[\s\S]*\]/);
        const arr = JSON.parse(m ? m[0] : content);
        if (Array.isArray(arr)) {
          arr.forEach((it) => {
            const norm = normalizeCourse(it, merged.length);
            const sig = `${norm.name}|${norm.weekday}|${norm.start_period}|${norm.end_period}|${norm.weeks.join(",")}|${norm.location}`;
            if (!seen.has(sig)) {
              seen.add(sig);
              merged.push(norm);
            }
          });
        }
      } catch (_) {
        lastError = `第 ${startPage}-${endPage} 页结果解析失败`;
      }
    }

    if (!merged.length) {
      return {
        courses: [],
        source: vModel,
        apiError: lastError || "未在图片或 PDF 中识别到有效课程，请确认所选模型支持图片视觉理解。",
      };
    }

    merged.forEach((item) => {
      const conflicts = detectConflicts(courses, item);
      item.conflict_with = conflicts.length ? conflicts[0].name : "";
    });
    return {
      courses: merged,
      source: urls.length > 1 ? `${vModel} · 共 ${urls.length} 页` : vModel,
      apiError: lastError,
    };
  }

  function buildCalendarEventsList() {
    const courses = loadCourses();
    const settings = loadSettings();
    const periodTimes = settings.period_times || DEFAULT_PERIOD_TIMES;
    const remind = Number(settings.remind_minutes || 15);
    const baseMonday = parseSemesterMonday(settings.semester_start);

    const events = [];
    for (const c of courses) {
      const [sStr, eStr] = getCourseTimeRange(c, periodTimes);
      const [sh, sm] = sStr.split(":").map(Number);
      const [eh, em] = eStr.split(":").map(Number);
      const weeks = normalizeWeeks(c);
      for (const wk of weeks) {
        const dayOffset = (wk - 1) * 7 + (Number(c.weekday) - 1);
        const startDt = new Date(baseMonday.getFullYear(), baseMonday.getMonth(), baseMonday.getDate() + dayOffset, sh, sm, 0);
        const endDt = new Date(baseMonday.getFullYear(), baseMonday.getMonth(), baseMonday.getDate() + dayOffset, eh, em, 0);
        events.push({
          title: c.name,
          location: c.location || "",
          description: `第 ${wk} 周 · 第 ${c.start_period}-${c.end_period} 节${c.teacher ? `\n教师：${c.teacher}` : ""}${c.notes ? `\n备注：${c.notes}` : ""}`,
          startMs: startDt.getTime(),
          endMs: endDt.getTime(),
          remindMinutes: c.remind === false ? 0 : remind,
        });
      }
    }
    // 同步考试与 DDL 倒计时至系统日历（OriginOS 5 系统日历可自动触发官方原子岛提醒）
    const exams = loadExams();
    for (const ex of exams) {
      const parts = String(ex.date || "").split("-").map(Number);
      if (parts.length !== 3) continue;
      let sh = 9, sm = 0, eh = 11, em = 0;
      const tm = String(ex.location || "").match(/(\d{1,2}):(\d{2})\s*[-~至到]\s*(\d{1,2}):(\d{2})/);
      if (tm) {
        sh = Number(tm[1]); sm = Number(tm[2]);
        eh = Number(tm[3]); em = Number(tm[4]);
      }
      const startDt = new Date(parts[0], parts[1] - 1, parts[2], sh, sm, 0);
      const endDt = new Date(parts[0], parts[1] - 1, parts[2], eh, em, 0);
      events.push({
        title: `【${ex.type || "考试"}】${ex.title}`,
        location: ex.location || "",
        description: `课小助 · ${ex.type || "考试"}提醒${ex.location ? `\n详情：${ex.location}` : ""}`,
        startMs: startDt.getTime(),
        endMs: endDt.getTime(),
        remindMinutes: Math.max(30, remind),
      });
    }
    return events;
  }

  function exportIcs() {
    const events = buildCalendarEventsList();
    const pad = (n) => String(n).padStart(2, "0");
    const fmt = (ms) => {
      const d = new Date(ms);
      return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
    };
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//ClassNote//Campus Timetable//CN",
      "X-WR-CALNAME:课小助课程表",
      "X-WR-TIMEZONE:Asia/Shanghai",
    ];
    events.forEach((ev, i) => {
      lines.push(
        "BEGIN:VEVENT",
        `UID:ev-${i}-${ev.startMs}@classnote`,
        `DTSTART;TZID=Asia/Shanghai:${fmt(ev.startMs)}`,
        `DTEND;TZID=Asia/Shanghai:${fmt(ev.endMs)}`,
        `SUMMARY:${ev.title}`,
        `LOCATION:${ev.location}`,
        `DESCRIPTION:${ev.description.replace(/\n/g, "\\n")}`
      );
      if (ev.remindMinutes > 0) {
        lines.push(
          "BEGIN:VALARM",
          "ACTION:DISPLAY",
          `DESCRIPTION:还有${ev.remindMinutes}分钟上课：${ev.title}（${ev.location}）`,
          `TRIGGER:-PT${ev.remindMinutes}M`,
          "END:VALARM"
        );
      }
      lines.push("END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.join("\r\n");
  }

  function syncAndroidNative(state) {
    if (!window.AndroidBridge) return;
    try {
      const { courses, settings, focus, ai_reminder } = state;
      const periodTimes = settings.period_times || DEFAULT_PERIOD_TIMES;
      const remindMin = Number(settings.remind_minutes || 15);

      // 1. 仅在课前 2 小时内或正在上课时更新系统实况通知，避免闲时常驻打扰
      if (
        settings.enable_live_notification !== false &&
        focus &&
        focus.status.day_offset === 0 &&
        (focus.status.state === "ongoing" || focus.status.diff <= 120) &&
        window.AndroidBridge.updateLiveNotification
      ) {
        const c = focus.course;
        const st = focus.status;
        const shortChip = st.diff >= 60 ? `${Math.floor(st.diff / 60)}h${st.diff % 60}m` : `${Math.max(1, st.diff)}分`;
        const sub = `${st.start_str}-${st.end_str} · ${c.location || "未填教室"}${ai_reminder?.message ? ` · ${ai_reminder.message}` : ""}`;
        const pct = st.state === "ongoing" ? 50 : Math.max(10, Math.min(95, Math.round(((120 - st.diff) / 120) * 100)));
        window.AndroidBridge.updateLiveNotification(
          c.name,
          sub,
          shortChip,
          st.target_ms,
          pct,
          st.state === "ongoing"
        );
      } else if (window.AndroidBridge.cancelLiveNotification) {
        window.AndroidBridge.cancelLiveNotification();
      }

      // 2. 精确按每日真实所属教学周同步未来 14 天课前闹钟
      if (window.AndroidBridge.syncWeeklyAlarms) {
        const now = new Date();
        const alarms = [];
        let reqCode = 2000;
        for (let offset = 0; offset < 14; offset++) {
          const targetDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
          getDayCoursesForDate(courses, targetDate, settings).forEach((c) => {
            if (c.remind === false) return;
            const [sStr] = getCourseTimeRange(c, periodTimes);
            const [h, m] = sStr.split(":").map(Number);
            const classMs = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), h, m, 0).getTime();
            const triggerAt = classMs - remindMin * 60 * 1000;
            if (triggerAt > Date.now() + 5000) {
              alarms.push({
                id: reqCode++,
                triggerAt,
                title: `还有 ${remindMin} 分钟上课 · ${c.name}`,
                body: `${c.location || "未填教室"}${c.teacher ? `（${c.teacher}）` : ""}${c.notes ? ` · ${c.notes}` : ""}`,
              });
            }
          });
        }
        window.AndroidBridge.syncWeeklyAlarms(JSON.stringify(alarms.slice(0, 50)));
      }

      // 3. 同步 4x2 可滚动原生桌面小组件数据（全天课程列表，今日无课时自动预告下个上课日）
      if (window.AndroidBridge.syncWidgetData) {
        const meta = state.meta || {};
        const todayItems = state.today_items || [];
        let header = `课小助 · 第${meta.current_week || 1}周 ${meta.weekday_name || ""}`;
        let badge = todayItems.length ? `今日 ${todayItems.length} 节课` : (meta.is_holiday ? "今日停课" : "今日无课");
        let emptyText = meta.override_label ? `${meta.override_label} · 点击查看整周课表` : "今日无课 · 点击打开课小助查看整周课表";
        let items = todayItems.map(({ course: c, status: st }) => {
          const theme = COLOR_THEMES[c.color] || COLOR_THEMES.indigo;
          const tag =
            st.state === "ongoing"
              ? "上课中"
              : st.state === "soon"
              ? `${st.diff}分后`
              : st.state === "finished"
              ? "已下课"
              : "待上课";
          return {
            name: c.name,
            sub: `${st.start_str}-${st.end_str}${c.location ? ` · ${c.location}` : ""} · 第${c.start_period}-${c.end_period}节`,
            tag,
            state: st.state,
            colorHex: theme.border || "#D97757",
          };
        });

        // 今日无课时，自动抓取未来 7 天内最近一个上课日的全部课程作为预告
        if (!items.length && courses.length) {
          const nowDate = new Date();
          for (let offset = 1; offset <= 7; offset++) {
            const targetDate = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + offset);
            const list = getDayCoursesForDate(courses, targetDate, settings);
            if (list.length) {
              const info = getEffectiveDayInfo(targetDate, settings);
              const dayLabel = offset === 1 ? "明日" : WEEKDAYS[info.weekday - 1];
              badge = `${dayLabel}预告 · ${list.length} 节`;
              items = list.map((c) => {
                const theme = COLOR_THEMES[c.color] || COLOR_THEMES.indigo;
                const [sStr, eStr] = getCourseTimeRange(c, periodTimes);
                return {
                  name: c.name,
                  sub: `${sStr}-${eStr}${c.location ? ` · ${c.location}` : ""} · 第${c.start_period}-${c.end_period}节`,
                  tag: dayLabel,
                  state: "upcoming",
                  colorHex: theme.border || "#D97757",
                };
              });
              break;
            }
          }
        }

        window.AndroidBridge.syncWidgetData(JSON.stringify({
          header,
          badge,
          emptyText,
          items,
        }));
      }
    } catch (_) {}
  }

  return {
    MAX_WEEK,
    DEFAULT_PERIOD_TIMES,
    LATE_PERIOD_TIMES,
    normalizeWeeks,
    formatWeeksSummary,
    parseWeeksExpression,
    getRawWeekForDate,
    getClampedCurrentWeek,
    detectConflicts,
    getState: async (viewWeekOverride = null) => {
      const st = buildState(viewWeekOverride);
      syncAndroidNative(st);
      return st;
    },
    createCourse: async (payload, viewWeekOverride = null) => {
      if (!payload.name?.trim()) throw new Error("请填写课程名称");
      const weeks = normalizeWeeks(payload.weeks);
      if (!weeks.length) throw new Error("请至少选择 1 个上课周次");
      if (Number(payload.end_period) < Number(payload.start_period)) throw new Error("结束节次不能小于开始节次");
      const courses = loadCourses();
      const item = normalizeCourse({ ...payload, weeks, id: newId() }, courses.length);
      const conflicts = detectConflicts(courses, item);
      if (conflicts.length) {
        const names = conflicts.map((x) => `${x.name}（${formatWeeksSummary(x.weeks)}）`).join("、");
        throw new Error(`与 ${names} 在重叠周次时间冲突`);
      }
      courses.push(item);
      saveCourses(courses);
      const st = buildState(viewWeekOverride);
      syncAndroidNative(st);
      return { ok: true, state: st };
    },
    updateCourse: async (id, payload, viewWeekOverride = null) => {
      const weeks = normalizeWeeks(payload.weeks);
      if (!weeks.length) throw new Error("请至少选择 1 个上课周次");
      if (Number(payload.end_period) < Number(payload.start_period)) throw new Error("结束节次不能小于开始节次");
      const courses = loadCourses();
      const idx = courses.findIndex((c) => c.id === id);
      if (idx < 0) throw new Error("课程不存在");
      const updated = normalizeCourse({ ...payload, weeks, id }, idx);
      const conflicts = detectConflicts(courses, updated, id);
      if (conflicts.length) {
        const names = conflicts.map((x) => `${x.name}（${formatWeeksSummary(x.weeks)}）`).join("、");
        throw new Error(`与 ${names} 在重叠周次时间冲突`);
      }
      courses[idx] = updated;
      saveCourses(courses);
      const st = buildState(viewWeekOverride);
      syncAndroidNative(st);
      return { ok: true, state: st };
    },
    deleteCourse: async (id, viewWeekOverride = null) => {
      const courses = loadCourses().filter((c) => c.id !== id);
      saveCourses(courses);
      const st = buildState(viewWeekOverride);
      syncAndroidNative(st);
      return { ok: true, state: st };
    },
    batchImport: async (list, viewWeekOverride = null) => {
      const courses = loadCourses();
      let added = 0, skipped = 0;
      for (const raw of list) {
        const item = normalizeCourse({ ...raw, id: newId() }, courses.length);
        if (detectConflicts(courses, item).length) skipped++;
        else { courses.push(item); added++; }
      }
      saveCourses(courses);
      const st = buildState(viewWeekOverride);
      syncAndroidNative(st);
      return { ok: true, added, skipped, state: st };
    },
    clearCourses: async () => {
      saveCourses([]);
      const st = buildState();
      syncAndroidNative(st);
      return { ok: true, state: st };
    },
    patchSettings: async (updates, viewWeekOverride = null) => {
      const settings = { ...loadSettings(), ...updates };
      saveSettings(settings);
      heroAiCache = { key: "", data: null };
      const st = buildState(viewWeekOverride);
      syncAndroidNative(st);
      return { ok: true, state: st };
    },
    verifyAndSaveApi,
    chat,
    parseText,
    parseImage,
    parseHtml,
    parseUrl,
    fetchAiHeroReminder,
    buildCalendarEventsList,
    exportIcs,
    syncAndroidNative,
    exportBackupJson,
    importBackupJson,
    createExam: async (payload, viewWeekOverride = null) => {
      if (!payload?.title?.trim()) throw new Error("请填写考试或 DDL 名称");
      if (!payload?.date) throw new Error("请选择日期");
      const exams = loadExams();
      exams.push({
        id: "ex-" + Math.random().toString(36).slice(2, 8),
        title: payload.title.trim(),
        date: payload.date,
        location: String(payload.location || "").trim(),
        type: payload.type || "考试",
      });
      saveExams(exams);
      const st = buildState(viewWeekOverride);
      syncAndroidNative(st);
      return { ok: true, state: st };
    },
    updateExam: async (id, payload, viewWeekOverride = null) => {
      if (!payload?.title?.trim()) throw new Error("请填写考试或 DDL 名称");
      if (!payload?.date) throw new Error("请选择日期");
      const exams = loadExams();
      const idx = exams.findIndex((x) => x.id === id);
      if (idx < 0) throw new Error("该倒计时记录不存在");
      exams[idx] = {
        ...exams[idx],
        title: payload.title.trim(),
        date: payload.date,
        location: String(payload.location || "").trim(),
        type: payload.type || "考试",
      };
      saveExams(exams);
      const st = buildState(viewWeekOverride);
      syncAndroidNative(st);
      return { ok: true, state: st };
    },
    deleteExam: async (id, viewWeekOverride = null) => {
      const exams = loadExams().filter((x) => x.id !== id);
      saveExams(exams);
      const st = buildState(viewWeekOverride);
      syncAndroidNative(st);
      return { ok: true, state: st };
    },
    clearExams: async (viewWeekOverride = null) => {
      saveExams([]);
      const st = buildState(viewWeekOverride);
      syncAndroidNative(st);
      return { ok: true, state: st };
    },
  };
})();
