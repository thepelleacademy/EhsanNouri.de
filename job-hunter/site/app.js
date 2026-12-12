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
  const STORAGE_FILTERS = "jobhunter.filters.v2";   // v1 had "only new since last visit" on, which hid every job
  const STORAGE_SEEN = "jobhunter.seen";
  const STORAGE_TOKEN = "jobhunter.ghToken";     // fine-grained GitHub token (Actions: write on this repo only)
  const GH_API = "https://api.github.com/repos/thepelleacademy/EhsanNouri.de/actions";
  const WORKFLOW = "job-hunter.yml";         // job ids already shown in an earlier visit (this browser only)   // last used filters (this browser only)
  const FILTER_IDS = ["q", "minScore", "source", "sort", "fLoc", "fExclude", "fState", "fAge", "fUnseen", "fNew", "fEnglish", "fSmall",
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
      fBavaria: "Bavaria only", fUnseen: "Only new since my last visit", allStates: "All states",
      newTag: "NEW", sTitle: "New search (keywords + cities)",
      sHint: "Searches the Arbeitsagentur for these keywords now. Results join the list in about 5–10 minutes.",
      sQueriesPh: "Keywords, comma separated (e.g. Qualitätsingenieur, Konstrukteur Medizintechnik)",
      sCitiesPh: "Cities, comma separated (empty = all of Germany)", sRadius: "Radius km",
      sTokenPh: "GitHub token (once, stays in this browser)", sGo: "Start search",
      sNeed: "Enter at least one keyword and the GitHub token.", sStarted: "Search started — waiting for GitHub…",
      sRunning: "Searching… ({m} min)", sDone: "Done — new results loaded.", sFail: "The search failed on GitHub ({s}).",
      sErr: "GitHub refused the request ({s}). Check the token.", fResearch: "Research / university", research: "Research", capped: "showing the first {n}, narrow the filters",
      lastRun: "Last run", all: "All sources", open: "Open ad", save: "Save", saved: "Saved", applied: "Applied", hide: "Hide",
      jobs: "jobs shown", total: "total in DB", fresh: "new in 3 days", strong: "strong (≥ 75)", at: "at",
      english: "English", startup: "Startup", remote: "Remote", bavaria: "Bavaria", german_required: "German required",
      german_moderate: "German needed", big_company: "Large company", staffing: "Staffing", large: "Large",
      micro: "micro company", small: "small company", medium: "mid-size", young: "young company", unknown: "",
      established: "", old: "",
      loginTitle: "Sign in", loginHint: "Private dashboard. Data is decrypted only in your browser.",
      username: "Username", password: "Password", unlock: "Unlock", unlocking: "Unlocking…",
      wrong: "Wrong username or password.", loadErr: "Could not load the data. Try again later.", lock: "Lock",
      apply: "Apply filters", showAll: "Show all jobs", hiddenBy: "All {n} jobs are hidden by the filters.",
      kTitle: "Search settings: sources and keywords", kRunInfo: "Last hunt {d}: {k} new jobs passed the filter.",
      kEditHint: "Your own keywords are searched on every run (Arbeitsagentur, StepStone, LinkedIn) and count as relevant titles. Hidden words remove matching titles.",
      kMine: "My keywords (comma separated)", kExclude: "Hide titles with these words", kSave: "Save keywords and search now",
      kSaved: "Saved. The hunt runs now; new results load in about 5–10 minutes.", kNeed: "Enter the GitHub token once.",
      kQde: "Search keywords (German)", kQen: "Search keywords (English)", kQaa: "Extra Arbeitsagentur keywords",
      kQss: "StepStone keywords (PC)", kQli: "LinkedIn keywords (PC)", kCities: "Extra city searches",
      kTitleKw: "A title counts as relevant if it contains", kExcl: "Titles removed", kMineList: "My saved keywords",
      kPc: "runs from your PC", kNoData: "No source data yet: it appears after the next hunt.",
      src_arbeitsagentur: "Arbeitsagentur", src_arbeitnow: "Arbeitnow", src_remotive: "Remotive", src_stepstone: "StepStone",
      src_linkedin: "LinkedIn", "src_email-alerts": "XING / Indeed (email alerts)", src_adzuna: "Adzuna", src_ats: "Company career pages",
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
      fBavaria: "فقط بایرن", fUnseen: "فقط آگهی‌های جدید از بازدید قبلی", allStates: "همه‌ی ایالت‌ها",
      newTag: "جدید", sTitle: "جست‌وجوی تازه (کلیدواژه + شهر)",
      sHint: "همین حالا Arbeitsagentur را با این کلیدواژه‌ها می‌گردد. نتیجه حدود ۵ تا ۱۰ دقیقه بعد به لیست اضافه می‌شود.",
      sQueriesPh: "کلیدواژه‌ها، با ویرگول (مثلاً Qualitätsingenieur, Konstrukteur Medizintechnik)",
      sCitiesPh: "شهرها، با ویرگول (خالی = کل آلمان)", sRadius: "شعاع (کیلومتر)",
      sTokenPh: "توکن GitHub (یک بار؛ فقط در همین مرورگر می‌ماند)", sGo: "شروع جست‌وجو",
      sNeed: "حداقل یک کلیدواژه و توکن GitHub را وارد کن.", sStarted: "جست‌وجو شروع شد، منتظر GitHub…",
      sRunning: "در حال جست‌وجو… ({m} دقیقه)", sDone: "تمام شد؛ نتیجه‌های جدید بارگذاری شد.",
      sFail: "جست‌وجو در GitHub خطا داد ({s}).", sErr: "GitHub درخواست را رد کرد ({s}). توکن را چک کن.", fResearch: "پژوهشی / دانشگاه", research: "پژوهشی", capped: "فقط {n} تای اول نشان داده می‌شود، فیلترها را دقیق‌تر کن",
      lastRun: "آخرین اجرا", all: "همه‌ی منابع", open: "باز کردن آگهی", save: "ذخیره", saved: "ذخیره شد", applied: "اقدام کردم", hide: "مخفی",
      jobs: "آگهی نمایش‌داده‌شده", total: "کل در پایگاه", fresh: "جدید در ۳ روز", strong: "قوی (≥ ۷۵)", at: "ساعت",
      english: "انگلیسی", startup: "استارتاپ", remote: "ریموت", bavaria: "بایرن", german_required: "آلمانی لازم است",
      german_moderate: "کمی آلمانی", big_company: "شرکت بزرگ", staffing: "کاریابی", large: "بزرگ",
      micro: "شرکت خیلی کوچک", small: "شرکت کوچک", medium: "شرکت متوسط", young: "شرکت جوان", unknown: "",
      established: "", old: "",
      loginTitle: "ورود", loginHint: "داشبورد خصوصی. داده‌ها فقط داخل مرورگر خودت رمزگشایی می‌شوند.",
      username: "نام کاربری", password: "رمز عبور", unlock: "ورود", unlocking: "در حال بازکردن…",
      wrong: "نام کاربری یا رمز عبور اشتباه است.", loadErr: "داده‌ها بارگذاری نشد. بعداً دوباره امتحان کن.", lock: "قفل کردن",
      apply: "اعمال فیلترها", showAll: "نمایش همه‌ی آگهی‌ها", hiddenBy: "همه‌ی {n} آگهی با این فیلترها مخفی شده‌اند.",
      kTitle: "تنظیمات جست‌وجو: منابع و کلیدواژه‌ها", kRunInfo: "آخرین جست‌وجو {d}: {k} آگهی جدید از فیلتر رد شد.",
      kEditHint: "کلیدواژه‌های خودت در هر اجرا جست‌وجو می‌شوند (Arbeitsagentur، StepStone، LinkedIn) و عنوان‌های شامل آن‌ها مرتبط حساب می‌شوند. کلمه‌های حذف، عنوان‌های شامل آن‌ها را کنار می‌گذارند.",
      kMine: "کلیدواژه‌های من (با ویرگول جدا کن)", kExclude: "عنوان‌هایی که این کلمه‌ها را دارند حذف شوند", kSave: "ذخیره‌ی کلیدواژه‌ها و جست‌وجوی فوری",
      kSaved: "ذخیره شد. جست‌وجو همین حالا اجرا می‌شود؛ نتیجه حدود ۵ تا ۱۰ دقیقه بعد می‌آید.", kNeed: "یک بار توکن GitHub را وارد کن.",
      kQde: "کلیدواژه‌های جست‌وجو (آلمانی)", kQen: "کلیدواژه‌های جست‌وجو (انگلیسی)", kQaa: "کلیدواژه‌های اضافه‌ی Arbeitsagentur",
      kQss: "کلیدواژه‌های StepStone (کامپیوتر خودت)", kQli: "کلیدواژه‌های LinkedIn (کامپیوتر خودت)", kCities: "جست‌وجوی اضافه در اطراف این شهرها",
      kTitleKw: "عنوانی مرتبط است که یکی از این‌ها را داشته باشد", kExcl: "عنوان‌های حذف‌شونده", kMineList: "کلیدواژه‌های ذخیره‌شده‌ی من",
      kPc: "از کامپیوتر خودت اجرا می‌شود", kNoData: "هنوز اطلاعات منابع نیامده؛ بعد از اجرای بعدی نمایش داده می‌شود.",
      src_arbeitsagentur: "Arbeitsagentur", src_arbeitnow: "Arbeitnow", src_remotive: "Remotive", src_stepstone: "StepStone",
      src_linkedin: "LinkedIn", "src_email-alerts": "XING / Indeed (ایمیل Job Alert)", src_adzuna: "Adzuna", src_ats: "سایت کاریابی شرکت‌ها",
    },
  };

  const $ = (id) => document.getElementById(id);
  let lang = safeGet(STORAGE_LANG) || ((navigator.language || "").toLowerCase().startsWith("fa") ? "fa" : "en");
  let data = { jobs: [], generated_at: "" };   // lives in memory only; never persisted
  let marks = loadMarks();
  let creds = null;   // username/password kept in memory only (to decrypt new data after a search), never stored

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
    buildStateOptions();
    renderSettings();
    $("fUnseenLabel").textContent = t("fUnseen") + " (" + data.jobs.filter((j) => j.isNew).length + ")";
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

  function buildStateOptions() {
    const sel = $("fState"), cur = sel.value || sel.dataset.want || "";
    sel.textContent = "";
    const all = el("option", "", t("allStates")); all.value = ""; sel.appendChild(all);
    [...new Set(data.jobs.map((j) => j.region).filter(Boolean))].sort().forEach((s) => {
      const n = data.jobs.filter((j) => j.region === s).length;
      const o = el("option", "", s + " (" + n + ")"); o.value = s; sel.appendChild(o);
    });
    sel.value = cur;
  }

  /* Jobs shown in an earlier visit are remembered, so "only new" hides them next time. */
  function markSeen() {
    let prev = [];
    try { prev = JSON.parse(safeGet(STORAGE_SEEN) || "[]"); } catch (e) { prev = []; }
    const seen = new Set(prev);
    data.jobs.forEach((j) => { j.isNew = !seen.has(j.id); });
    safeSet(STORAGE_SEEN, JSON.stringify(data.jobs.map((j) => j.id)));
  }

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
      if ($("fState").value && j.region !== $("fState").value) return false;
      if ($("fUnseen").checked && !j.isNew) return false;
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

  const AJS_HANDLED = ["drafted", "applied", "interview", "offer", "hired", "rejected", "no_response", "offer_declined", "withdrawn", "skipped", "expired"];
  const AJS_BAD = ["rejected", "no_response", "offer_declined", "withdrawn", "skipped", "expired"];

  function tagFor(flag) {
    const good = ["english", "startup", "remote", "bavaria", "research"], bad = ["german_required", "big_company", "staffing"];
    const label = t(flag);
    if (!label) return null;
    return el("span", "tag " + (good.includes(flag) ? "good" : bad.includes(flag) ? "bad" : "warn"), label);
  }

  function card(j) {
    const m = marks[j.id] || {};
    const ajsDone = j.ajs && AJS_HANDLED.includes(j.ajs.status);   // handled in AI Job Search (tracker)
    const c = el("article", "card" + (j.score >= HOT_SCORE ? " hot" : "") + (m.hidden || m.applied || ajsDone ? " dim" : ""));
    const s = el("div", "score"); s.dataset.v = String(j.score); s.style.setProperty("--p", String(j.score));
    s.style.setProperty("--c", j.score >= HOT_SCORE ? "var(--red)" : j.score >= 60 ? "var(--cyan)" : "var(--blue)");
    c.appendChild(s);

    const body = el("div");
    const h = el("h2"); const a = el("a", "", j.title); a.href = safeUrl(j.url); a.target = "_blank"; a.rel = "noopener noreferrer";
    h.appendChild(a); body.appendChild(h);
    body.appendChild(el("div", "meta", [j.company || "?", [j.location || "?", j.region].filter(Boolean).join(", "), j.source, j.posted_at || j.first_seen].filter(Boolean).join(" · ")));

    const tags = el("div", "tags");
    if (j.isNew) tags.appendChild(el("span", "tag good", t("newTag")));
    j.flags.forEach((f) => { const tg = tagFor(f); if (tg) tags.appendChild(tg); });
    [j.company_size, j.company_age].forEach((v) => { if (v && t(v)) tags.appendChild(el("span", "tag info", "≈ " + t(v))); });
    (j.red_flags || []).forEach((r) => tags.appendChild(el("span", "tag warn", r)));
    if (j.ajs) {   // AI Job Search: tracker status + /rank verdict (pushed daily from the PC)
      const st = j.ajs.status;
      if (st && !["new", "ranked"].includes(st))
        tags.appendChild(el("span", "tag " + (AJS_BAD.includes(st) ? "bad" : "good"), "AJS: " + st.replace(/_/g, " ")));
      if (j.ajs.rank_score != null)
        tags.appendChild(el("span", "tag info", "/rank " + j.ajs.rank_score + (j.ajs.rank_verdict ? " · " + j.ajs.rank_verdict : "")));
    }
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

  /* ---- search settings panel: which sources ran, with which keywords ---- */
  function chipList(title, items) {
    const box = el("div", "klist");
    box.appendChild(el("h3", "", title + " (" + items.length + ")"));
    const tags = el("div", "tags");
    items.forEach((w) => tags.appendChild(el("span", "tag info", w)));
    box.appendChild(tags);
    return box;
  }
  function renderSettings() {
    const s = data.search, src = $("kSources"), lists = $("kLists");
    src.textContent = ""; lists.textContent = "";
    if (!s) { $("kRun").textContent = t("kNoData"); return; }
    $("kRun").textContent = t("kRunInfo").replace("{d}", s.date || "?").replace("{k}", s.kept ?? "?");
    const counts = {}; data.jobs.forEach((j) => { counts[j.source] = (counts[j.source] || 0) + 1; });
    Object.entries(s.sources || {}).forEach(([name, n]) => {
      const pc = name === "stepstone" || name === "linkedin" || name === "email-alerts";
      const b = el("div", "kbox" + (n === 0 ? " off" : n < 0 ? " bad" : ""));
      b.appendChild(el("b", "", t("src_" + name)));
      b.appendChild(el("span", "", (n < 0 ? "error" : n) + (pc ? " · " + t("kPc") : "")));
      src.appendChild(b);
    });
    const q = s.queries || {};
    if ((s.saved || {}).queries && s.saved.queries.length) lists.appendChild(chipList(t("kMineList"), s.saved.queries));
    lists.appendChild(chipList(t("kQde"), q.de || []));
    lists.appendChild(chipList(t("kQen"), q.en || []));
    lists.appendChild(chipList(t("kQaa"), q.arbeitsagentur || []));
    lists.appendChild(chipList(t("kQss"), s.stepstone || []));
    lists.appendChild(chipList(t("kQli"), s.linkedin || []));
    lists.appendChild(chipList(t("kCities"), s.cities || []));
    lists.appendChild(chipList(t("kTitleKw"), s.title_keywords || []));
    lists.appendChild(chipList(t("kExcl"), s.exclude || []));
    if (!$("kQueries").value && !$("kExclude").value) {
      $("kQueries").value = ((s.saved || {}).queries || []).join(", ");
      $("kExclude").value = ((s.saved || {}).exclude || []).join(", ");
    }
  }

  function stat(value, label) { const d = el("div", "stat"); d.appendChild(el("b", "", String(value))); d.appendChild(el("span", "", label)); return d; }

  function render() {
    const rows = filtered();
    const list = $("list"); list.textContent = "";
    rows.slice(0, MAX_CARDS).forEach((j) => list.appendChild(card(j)));
    $("empty").hidden = rows.length > 0;
    $("emptyText").textContent = data.jobs.length ? t("hiddenBy").replace("{n}", data.jobs.length) : t("empty");
    $("emptyReset").hidden = !data.jobs.length;
    $("fApply").classList.remove("pending");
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
    creds = null;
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
        creds = [user, pass];
        markSeen();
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
      if (id === "fState") { $(id).dataset.want = f[id]; return; }
      const n = $(id);
      if (n.type === "checkbox") n.checked = !!f[id]; else n.value = f[id];
    });
    $("minScoreOut").textContent = $("minScore").value;
  }

  /* ---- custom search: starts the GitHub workflow with the typed keywords, then reloads the data ---- */
  const ghHeaders = (token) => ({ Authorization: "Bearer " + token, Accept: "application/vnd.github+json" });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function sStatus(text) { $("sStatus").textContent = text; }

  async function startSearch() {
    const queries = $("sQueries").value.trim(), token = $("sToken").value.trim() || safeGet(STORAGE_TOKEN) || "";
    if (!queries || !token) { sStatus(t("sNeed")); return; }
    safeSet(STORAGE_TOKEN, token);
    $("sToken").value = "";
    $("sGo").disabled = true;
    const started = new Date(Date.now() - 60000).toISOString();
    try {
      const r = await fetch(GH_API + "/workflows/" + WORKFLOW + "/dispatches", {
        method: "POST", headers: ghHeaders(token),
        body: JSON.stringify({ ref: "main", inputs: { queries: queries, cities: $("sCities").value.trim(),
          radius_km: String($("sRadius").value || 50), lookback_days: "30" } }),
      });
      if (r.status !== 204) { sStatus(t("sErr").replace("{s}", r.status)); return; }
      sStatus(t("sStarted"));
      const t0 = Date.now();
      let run = null;
      while (Date.now() - t0 < 40 * 60000) {
        await sleep(20000);
        const q = await fetch(GH_API + "/workflows/" + WORKFLOW + "/runs?event=workflow_dispatch&per_page=5&created=>=" +
          encodeURIComponent(started), { headers: ghHeaders(token) });
        if (!q.ok) continue;
        run = ((await q.json()).workflow_runs || [])[0];
        if (!run) continue;
        sStatus(t("sRunning").replace("{m}", Math.round((Date.now() - t0) / 60000)));
        if (run.status === "completed") break;
      }
      if (!run || run.conclusion !== "success") { sStatus(t("sFail").replace("{s}", run ? run.conclusion : "timeout")); return; }
      await sleep(5000);
      if (creds) { data = await unlock(creds[0], creds[1]); markSeen(); applyLang(); }
      sStatus(t("sDone"));
    } catch (e) {
      sStatus(t("sErr").replace("{s}", e.message || e));
    } finally {
      $("sGo").disabled = false;
    }
  }

  async function saveKeywords() {
    const token = $("kToken").value.trim() || safeGet(STORAGE_TOKEN) || "";
    if (!token) { $("kStatus").textContent = t("kNeed"); return; }
    safeSet(STORAGE_TOKEN, token);
    $("kToken").value = "";
    $("kSave").disabled = true;
    try {
      const r = await fetch(GH_API + "/workflows/" + WORKFLOW + "/dispatches", {
        method: "POST", headers: ghHeaders(token),
        body: JSON.stringify({ ref: "main", inputs: { queries: $("kQueries").value.trim(), exclude: $("kExclude").value.trim(),
          save_queries: "true" } }),
      });
      $("kStatus").textContent = r.status === 204 ? t("kSaved") : t("sErr").replace("{s}", r.status);
    } catch (e) {
      $("kStatus").textContent = t("sErr").replace("{s}", e.message || e);
    } finally {
      $("kSave").disabled = false;
    }
  }

  function applyFilters() { saveFilters(); render(); }

  function init() {
    $("sGo").addEventListener("click", startSearch);
    loadFilters();
    // Filters apply only with the button (or Enter in a text box); a change only lights the button up.
    FILTER_IDS.forEach((id) =>
      $(id).addEventListener("input", () => { $("minScoreOut").textContent = $("minScore").value; $("fApply").classList.add("pending"); }));
    ["q", "fLoc", "fExclude"].forEach((id) => $(id).addEventListener("keydown", (e) => { if (e.key === "Enter") applyFilters(); }));
    $("fApply").addEventListener("click", applyFilters);
    $("kSave").addEventListener("click", saveKeywords);
    $("fReset").addEventListener("click", () => {
      FILTER_IDS.forEach((id) => { const n = $(id); if (n.type === "checkbox") n.checked = false; else n.value = n.defaultValue || ""; });
      $("fUnseen").checked = false; $("minScore").value = "0"; $("sort").value = "score"; $("fAge").value = "0"; $("source").value = ""; $("fState").value = "";
      $("minScoreOut").textContent = "0"; saveFilters(); render();
    });
    $("emptyReset").addEventListener("click", () => $("fReset").click());
    $("langBtn").addEventListener("click", () => { lang = lang === "fa" ? "en" : "fa"; safeSet(STORAGE_LANG, lang); applyLang(); });
    bindLogin();
    applyLang();          // translate the login screen
    $("lUser").focus();
  }
  init();
})();
