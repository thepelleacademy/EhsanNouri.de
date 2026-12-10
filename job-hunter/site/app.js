/* Job Hunter UI. Job data comes from third-party ads → NEVER use innerHTML with it (XSS). DOM APIs only.
   Data is AES-GCM encrypted in data/jobs.enc.json and only decrypted after the login form (crypto.js). */
(function () {
  "use strict";

  // ---- named settings (edit freely) ----
  const DATA_URL = "data/jobs.enc.json";
  const HOT_SCORE = 75;          // red glow + top badge
  const NEW_DAYS = 3;
  const MAX_CARDS = 500;         // render at most this many cards (thousands of DOM nodes make the page slow)            // "New" filter window
  const STORAGE_KEY = "jobhunter.v1";   // saved/hidden marks (per browser, never contains credentials)
  const STORAGE_LANG = "jobhunter.lang";
  const STORAGE_FILTERS = "jobhunter.filters";   // last used filters (this browser only)
  const FILTER_IDS = ["q", "minScore", "source", "sort", "fLoc", "fExclude", "fAge", "fNew", "fEnglish", "fSmall",
    "fRemote", "fResearch", "fNoGerman", "fNoStaffing", "fNoBig", "fBavaria", "fSaved", "fHidden"];
  const BAVARIA = ["bayern", "bavaria", "münchen", "munich", "nürnberg", "nuremberg", "augsburg", "regensburg",
    "ingolstadt", "würzburg", "fürth", "erlangen", "bamberg", "bayreuth", "landshut", "passau", "deggendorf",
    "straubing", "rosenheim", "kempten", "aschaffenburg", "schweinfurt", "neu-ulm", "amberg", "weiden",
    "dingolfing", "freising", "erding", "garching", "ottobrunn", "unterschleißheim", "oberpfaffenhofen", "gilching"];

  const I18N = {
    en: {
      title: "Job Hunter", search: "Search title, company, city…", minScore: "Min score",
      sortScore: "Best match", sortNew: "Newest", fNew: "New (3 days)", fEnglish: "English",
      fSmall: "Small / startup", fRemote: "Remote", fSaved: "Saved", fHidden: "Show hidden/applied",
      empty: "No jobs match these filters.", foot: "Scores are estimates. Company size/age is guessed by AI from the ad text — always verify.",
      sortPosted: "Recently posted", locPh: "Cities, comma separated",
      exclPh: "Hide words in title", ageAny: "Any date", age1: "Last 24 h", age3: "Last 3 days",
      age7: "Last 7 days", age14: "Last 14 days", age30: "Last 30 days", reset: "Reset filters",
      fNoGerman: "No fluent German required", fNoStaffing: "Hide staffing agencies", fNoBig: "Hide large companies",
      fBavaria: "Bavaria only", fResearch: "Research / university", research: "Research", capped: "showing the first {n}, narrow the filters",
      lastRun: "Last run", all: "All sources", open: "Open ad", save: "Save", saved: "Saved", applied: "Applied", hide: "Hide",
      jobs: "jobs shown", total: "total in DB", fresh: "new in 3 days", strong: "strong (≥ 75)", at: "at",
      english: "English", startup: "Startup", remote: "Remote", bavaria: "Bavaria", german_required: "German required",
      german_moderate: "German needed", big_company: "Large company", staffing: "Staffing", large: "Large",
      micro: "micro company", small: "small company", medium: "mid-size", young: "young company", unknown: "",
      established: "", old: "",
      loginTitle: "Sign in", loginHint: "Private dashboard. Data is decrypted only in your browser.",
      username: "Username", password: "Password", unlock: "Unlock", unlocking: "Unlocking…",
      wrong: "Wrong username or password.", loadErr: "Could not load the data. Try again later.", lock: "Lock",
    },
    fa: {
      title: "شکارچی شغل", search: "جست‌وجو در عنوان، شرکت، شهر…", minScore: "حداقل امتیاز",
      sortScore: "بهترین تطابق", sortNew: "جدیدترین", fNew: "جدید (۳ روز)", fEnglish: "انگلیسی",
      fSmall: "کوچک / استارتاپ", fRemote: "ریموت", fSaved: "ذخیره‌شده", fHidden: "نمایش مخفی/اقدام‌شده",
      empty: "هیچ آگهی‌ای با این فیلترها پیدا نشد.", foot: "امتیازها تخمینی‌اند. اندازه و سن شرکت را هوش مصنوعی از متن آگهی حدس می‌زند؛ حتماً خودت چک کن.",
      sortPosted: "تازه‌ترین انتشار", locPh: "شهرها، با ویرگول جدا کن",
      exclPh: "کلمه‌های حذف از عنوان", ageAny: "همه‌ی تاریخ‌ها", age1: "۲۴ ساعت اخیر",
      age3: "۳ روز اخیر", age7: "۷ روز اخیر", age14: "۱۴ روز اخیر", age30: "۳۰ روز اخیر", reset: "پاک کردن فیلترها",
      fNoGerman: "بدون نیاز به آلمانی روان", fNoStaffing: "بدون شرکت‌های کاریابی", fNoBig: "بدون شرکت‌های بزرگ",
      fBavaria: "فقط بایرن", fResearch: "پژوهشی / دانشگاه", research: "پژوهشی", capped: "فقط {n} تای اول نشان داده می‌شود، فیلترها را دقیق‌تر کن",
      lastRun: "آخرین اجرا", all: "همه‌ی منابع", open: "باز کردن آگهی", save: "ذخیره", saved: "ذخیره شد", applied: "اقدام کردم", hide: "مخفی",
      jobs: "آگهی نمایش‌داده‌شده", total: "کل در پایگاه", fresh: "جدید در ۳ روز", strong: "قوی (≥ ۷۵)", at: "ساعت",
      english: "انگلیسی", startup: "استارتاپ", remote: "ریموت", bavaria: "بایرن", german_required: "آلمانی لازم است",
      german_moderate: "کمی آلمانی", big_company: "شرکت بزرگ", staffing: "کاریابی", large: "بزرگ",
      micro: "شرکت خیلی کوچک", small: "شرکت کوچک", medium: "شرکت متوسط", young: "شرکت جوان", unknown: "",
      established: "", old: "",
      loginTitle: "ورود", loginHint: "داشبورد خصوصی. داده‌ها فقط داخل مرورگر خودت رمزگشایی می‌شوند.",
      username: "نام کاربری", password: "رمز عبور", unlock: "ورود", unlocking: "در حال بازکردن…",
      wrong: "نام کاربری یا رمز عبور اشتباه است.", loadErr: "داده‌ها بارگذاری نشد. بعداً دوباره امتحان کن.", lock: "قفل کردن",
    },
  };

  const $ = (id) => document.getElementById(id);
  let lang = safeGet(STORAGE_LANG) || ((navigator.language || "").toLowerCase().startsWith("fa") ? "fa" : "en");
  let data = { jobs: [], generated_at: "" };   // lives in memory only; never persisted
  let marks = loadMarks();

  function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  function loadMarks() { try { return JSON.parse(safeGet(STORAGE_KEY) || "{}"); } catch (e) { return {}; } }
  function saveMarks() { safeSet(STORAGE_KEY, JSON.stringify(marks)); }
  const t = (k) => {
    const d = I18N[lang];
    if (d && k in d) return d[k];
    return k in I18N.en ? I18N.en[k] : k;
  };

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function safeUrl(u) { return /^https?:\/\//i.test(u || "") ? u : "#"; }
  function daysAgo(iso) {
    if (!iso) return 999;
    const d = new Date(iso + "T00:00:00Z");
    return Math.floor((Date.now() - d.getTime()) / 86400000);
  }
  const isSmall = (j) => j.flags.includes("startup") || ["micro", "small"].includes(j.company_size) || ["startup", "young"].includes(j.company_age);

  function applyLang() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "fa" ? "rtl" : "ltr";
    $("langBtn").textContent = lang === "fa" ? "EN" : "FA";
    document.querySelectorAll("[data-i18n]").forEach((n) => { n.textContent = t(n.dataset.i18n); });
    document.querySelectorAll("[data-i18n-ph]").forEach((n) => { n.placeholder = t(n.dataset.i18nPh); });
    buildSourceOptions();
    render();
  }

  function buildSourceOptions() {
    const sel = $("source"), cur = sel.value;
    sel.textContent = "";
    const all = el("option", "", t("all")); all.value = ""; sel.appendChild(all);
    [...new Set(data.jobs.map((j) => j.source))].sort().forEach((s) => { const o = el("option", "", s); o.value = s; sel.appendChild(o); });
    sel.value = cur;
  }

  const words = (id) => $(id).value.split(",").map((w) => w.trim().toLowerCase()).filter(Boolean);
  const isBavaria = (j) => j.flags.includes("bavaria") || BAVARIA.some((c) => (j.location || "").toLowerCase().includes(c));
  const needsGerman = (j) => j.flags.includes("german_required") || j.german === "fluent";

  function filtered() {
    const q = $("q").value.trim().toLowerCase();
    const min = +$("minScore").value;
    const src = $("source").value;
    const locs = words("fLoc"), excl = words("fExclude");
    const maxAge = +$("fAge").value;
    return data.jobs.filter((j) => {
      const m = marks[j.id] || {};
      const title = (j.title || "").toLowerCase(), loc = (j.location || "").toLowerCase();
      if (j.score < min) return false;
      if (src && j.source !== src) return false;
      if (q && !q.split(/\s+/).every((w) => (title + " " + j.company + " " + loc).toLowerCase().includes(w))) return false;
      if (locs.length && !locs.some((l) => loc.includes(l))) return false;
      if (excl.length && excl.some((w) => title.includes(w))) return false;
      if (maxAge && daysAgo(j.posted_at || j.first_seen) > maxAge) return false;
      if ($("fResearch").checked && !j.flags.includes("research")) return false;
      if ($("fNoGerman").checked && needsGerman(j)) return false;
      if ($("fNoStaffing").checked && j.flags.includes("staffing")) return false;
      if ($("fNoBig").checked && (j.flags.includes("big_company") || j.flags.includes("large") || j.company_size === "large")) return false;
      if ($("fBavaria").checked && !isBavaria(j)) return false;
      if ($("fNew").checked && daysAgo(j.first_seen) > NEW_DAYS) return false;
      if ($("fEnglish").checked && !j.flags.includes("english")) return false;
      if ($("fSmall").checked && !isSmall(j)) return false;
      if ($("fRemote").checked && !j.remote) return false;
      if ($("fSaved").checked && !m.saved) return false;
      if (!$("fHidden").checked && (m.hidden || m.applied)) return false;
      return true;
    }).sort($("sort").value === "new"
      ? (a, b) => (b.first_seen || "").localeCompare(a.first_seen || "") || b.score - a.score
      : $("sort").value === "posted"
        ? (a, b) => (b.posted_at || "").localeCompare(a.posted_at || "") || b.score - a.score
        : (a, b) => b.score - a.score);
  }

  function tagFor(flag) {
    const good = ["english", "startup", "remote", "bavaria", "research"], bad = ["german_required", "big_company", "staffing"];
    const label = t(flag);
    if (!label) return null;
    return el("span", "tag " + (good.includes(flag) ? "good" : bad.includes(flag) ? "bad" : "warn"), label);
  }

  function card(j) {
    const m = marks[j.id] || {};
    const c = el("article", "card" + (j.score >= HOT_SCORE ? " hot" : "") + (m.hidden || m.applied ? " dim" : ""));
    const s = el("div", "score"); s.dataset.v = String(j.score); s.style.setProperty("--p", String(j.score));
    s.style.setProperty("--c", j.score >= HOT_SCORE ? "var(--red)" : j.score >= 60 ? "var(--cyan)" : "var(--blue)");
    c.appendChild(s);

    const body = el("div");
    const h = el("h2"); const a = el("a", "", j.title); a.href = safeUrl(j.url); a.target = "_blank"; a.rel = "noopener noreferrer";
    h.appendChild(a); body.appendChild(h);
    body.appendChild(el("div", "meta", [j.company || "?", j.location || "?", j.source, j.first_seen].filter(Boolean).join(" · ")));

    const tags = el("div", "tags");
    j.flags.forEach((f) => { const tg = tagFor(f); if (tg) tags.appendChild(tg); });
    [j.company_size, j.company_age].forEach((v) => { if (v && t(v)) tags.appendChild(el("span", "tag info", "≈ " + t(v))); });
    (j.red_flags || []).forEach((r) => tags.appendChild(el("span", "tag warn", r)));
    if (tags.childNodes.length) body.appendChild(tags);

    const reason = lang === "fa" ? (j.reason_fa || j.reason) : (j.reason || j.reason_fa);
    if (reason) body.appendChild(el("p", "reason" + (lang === "fa" ? " fa" : ""), reason));

    const act = el("div", "actions");
    const open = el("a", "btn primary", t("open")); open.href = safeUrl(j.url); open.target = "_blank"; open.rel = "noopener noreferrer";
    act.appendChild(open);
    [["saved", m.saved, "save"], ["applied", m.applied, "applied"], ["hidden", m.hidden, "hide"]].forEach(([key, on, label]) => {
      const b = el("button", "btn" + (on ? " on" : ""), key === "saved" && on ? t("saved") : t(label));
      b.type = "button";
      b.addEventListener("click", () => {
        marks[j.id] = Object.assign({}, marks[j.id], { [key]: !on }); saveMarks(); render();
      });
      act.appendChild(b);
    });
    body.appendChild(act);
    c.appendChild(body);
    return c;
  }

  function stat(value, label) { const d = el("div", "stat"); d.appendChild(el("b", "", String(value))); d.appendChild(el("span", "", label)); return d; }

  function render() {
    const rows = filtered();
    const list = $("list"); list.textContent = "";
    rows.slice(0, MAX_CARDS).forEach((j) => list.appendChild(card(j)));
    $("empty").hidden = rows.length > 0;
    $("count").textContent = rows.length + " " + t("jobs") + (rows.length > MAX_CARDS ? " · " + t("capped").replace("{n}", MAX_CARDS) : "");
    const stats = $("stats"); stats.textContent = "";
    stats.appendChild(stat(data.jobs.length, t("total")));
    stats.appendChild(stat(data.jobs.filter((j) => daysAgo(j.first_seen) <= NEW_DAYS).length, t("fresh")));
    stats.appendChild(stat(data.jobs.filter((j) => j.score >= HOT_SCORE).length, t("strong")));
    stats.appendChild(stat(rows.length, t("jobs")));
    if (data.generated_at) {
      const d = new Date(data.generated_at);
      $("lastRun").textContent = t("lastRun") + ": " + d.toLocaleString(lang === "fa" ? "fa-IR" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
    }
  }

  /* ---- login ---- */
  async function unlock(username, password) {
    const r = await fetch(DATA_URL, { cache: "no-store" });
    if (!r.ok) throw new Error("load:" + r.status);
    const blob = await r.json();
    // AES-GCM authentication fails for a wrong password, so a wrong attempt rejects with OperationError.
    const payload = await window.JobCrypto.decryptBlob(blob, username, password);
    payload.jobs = (payload.jobs || []).map((j) => Object.assign({ flags: [], red_flags: [] }, j));
    return payload;
  }

  function showError(text) {
    const e = $("loginErr");
    e.textContent = text;
    e.hidden = false;
  }

  function showApp() {
    $("login").hidden = true;
    $("app").hidden = false;
    applyLang();
  }

  function showLogin() {
    data = { jobs: [], generated_at: "" };
    $("app").hidden = true;
    $("login").hidden = false;
    $("lPass").value = "";
    $("loginErr").hidden = true;
    $("lastRun").textContent = "";
    applyLang();
    $("lUser").focus();
  }

  function bindLogin() {
    $("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const user = $("lUser").value.trim();
      const pass = $("lPass").value;
      const btn = $("lBtn");
      btn.disabled = true;
      btn.textContent = t("unlocking");
      $("loginErr").hidden = true;
      try {
        data = await unlock(user, pass);
        $("lPass").value = "";
        showApp();
      } catch (err) {
        const wrong = err && err.name === "OperationError";
        showError(wrong ? t("wrong") : t("loadErr"));
        $("lPass").select();
      } finally {
        btn.disabled = false;
        btn.textContent = t("unlock");
      }
    });
    $("lockBtn").addEventListener("click", showLogin);
  }

  function saveFilters() {
    const f = {};
    FILTER_IDS.forEach((id) => { const n = $(id); f[id] = n.type === "checkbox" ? n.checked : n.value; });
    safeSet(STORAGE_FILTERS, JSON.stringify(f));
  }
  function loadFilters() {
    let f = {};
    try { f = JSON.parse(safeGet(STORAGE_FILTERS) || "{}"); } catch (e) { f = {}; }
    FILTER_IDS.forEach((id) => {
      if (!(id in f) || id === "source") return;     // source options are built after login
      const n = $(id);
      if (n.type === "checkbox") n.checked = !!f[id]; else n.value = f[id];
    });
    $("minScoreOut").textContent = $("minScore").value;
  }

  function init() {
    loadFilters();
    FILTER_IDS.forEach((id) =>
      $(id).addEventListener("input", () => { $("minScoreOut").textContent = $("minScore").value; saveFilters(); render(); }));
    $("fReset").addEventListener("click", () => {
      FILTER_IDS.forEach((id) => { const n = $(id); if (n.type === "checkbox") n.checked = false; else n.value = n.defaultValue || ""; });
      $("minScore").value = "30"; $("sort").value = "score"; $("fAge").value = "0"; $("source").value = "";
      $("minScoreOut").textContent = "30"; saveFilters(); render();
    });
    $("langBtn").addEventListener("click", () => { lang = lang === "fa" ? "en" : "fa"; safeSet(STORAGE_LANG, lang); applyLang(); });
    bindLogin();
    applyLang();          // translate the login screen
    $("lUser").focus();
  }
  init();
})();
