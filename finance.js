/* ==========================================================================
   finance.js — متحكم لوحة «نظرة عامة مالية» لتسوق الآن
   يعتمد حصراً على بيانات Supabase الحقيقية (feedback / stores / RPC)
   ========================================================================== */
import {
  supabase, auth, db, doc, getDoc, collection, getDocs, onAuthStateChanged, signOut,
  GoogleAuthProvider, signInWithPopup, FIN_DEMO
} from "./finance-backend.js?v=2";
import * as C from "./finance-core.js?v=1";

/* ---------------------------------------------------------------- */
/*  ثوابت المالك (نفس قواعد admin.html)                              */
/* ---------------------------------------------------------------- */
const OWNER_EMAILS = ["abdoalk73@gmail.com", "abdoalk73@hotmail.com", "abdoalk73@outlook.com"];
const OWNER_UIDS = ["zoSxkP0PGPWx37J6GMQiOjVgiMC3", "NrYY8We8VDgBiEk98bbxvkyfq2N2"];
const CANONICAL_OWNER_UID = "NrYY8We8VDgBiEk98bbxvkyfq2N2";
const FEEDBACK_TYPES = ["restaurant_order", "wallet_transaction", "user_wallet", "store_settlement", "wallet"];
const PAGE_STEP = 40;

const VIEW_TITLES = {
  overview: ["نظرة عامة مالية", "ملخص حي لحركة الأموال في تسوق الآن"],
  restaurants: ["المطاعم والتسويات", "مستحقات المطاعم وإغلاق الحسابات"],
  wallet: ["المحافظ والسجل", "إيداع وخصم يدوي، أرصدة المحافظ، والسجل المالي الكامل"],
  cards: ["كروت الشحن", "توليد وإدارة كروت الشحن"],
  security: ["الأمان والصلاحيات", "هوية المالك، قواعد الحماية، والعمليات الحساسة"]
};

/* ---------------------------------------------------------------- */
/*  الحالة                                                           */
/* ---------------------------------------------------------------- */
const S = {
  user: null,
  role: null, // "owner" | "admin"
  feedback: [],
  cards: [],
  stores: [],
  model: null,
  range: null,
  days: 14,
  view: "overview",
  ledgerLimit: PAGE_STEP,
  cardFilter: "all",
  ordersFilter: "all",
  depTarget: null,
  settleStoreId: null,
  loadedAt: 0,
  loading: false
};

/* ---------------------------------------------------------------- */
/*  أدوات مساعدة                                                     */
/* ---------------------------------------------------------------- */
const $ = (id) => document.getElementById(id);
const setHTML = (id, html) => { const el = $(id); if (el) el.innerHTML = html; };
function esc(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function mp(n) { return C.formatMoney(n); }
function num(n) { return C.formatInt(n); }
let toastTimer = null;
function toast(msg, kind = "info") {
  const el = $("finToast");
  if (!el) return;
  el.textContent = msg;
  el.className = "finToast show " + kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = "finToast " + kind; }, 3200);
}
function emptyHTML(text, neutral = false) {
  return `<div class="finEmpty"><div class="finEmptyIcon${neutral ? " neutral" : ""}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l4 4L19 6"/></svg></div><div>${esc(text)}</div></div>`;
}
function emptyRow(cols, text) {
  return `<tbody><tr class="emptyRow"><td colspan="${cols}">${emptyHTML(text, true)}</td></tr></tbody>`;
}
function initial(txt) {
  const t = String(txt || "").trim();
  return t ? t[0].toUpperCase() : "م";
}

/* ---------------------------------------------------------------- */
/*  البوابة: تحقق المالك                                             */
/* ---------------------------------------------------------------- */
function rpcUid() {
  const uid = S.user && S.user.uid;
  return OWNER_UIDS.includes(uid) ? uid : CANONICAL_OWNER_UID;
}
function isOwnerEmail(user) {
  const email = String((user && user.email) || "").toLowerCase();
  if (!email) return false;
  if (email.startsWith("wa_") || email.endsWith("@tasawuq.ly")) return false;
  return OWNER_EMAILS.includes(email) || email.includes("abdoalk73") || email.includes("abdoalk");
}
function isBlockedIdentity(user) {
  const email = String((user && user.email) || "").toLowerCase();
  return email.startsWith("wa_") || email.endsWith("@tasawuq.ly");
}
function digits(t) { return String(t || "").replace(/[^0-9]/g, ""); }

/** يحدد دور المستخدم: "owner" مالك، "admin" مشرف مضاف في قائمة admins، أو null (مرفوض) */
async function resolveRole(user) {
  if (!user) return null;
  if (isBlockedIdentity(user)) return null;
  if (isOwnerEmail(user) || OWNER_UIDS.includes(user.uid)) return "owner";

  const email = String(user.email || "").toLowerCase().trim();
  const phone = digits(user.phoneNumber || user.phone || "");
  const phoneLast8 = phone.length >= 8 ? phone.slice(-8) : "";

  // 1) مطابقة مباشرة بمعرّف المشرف (بريد أو هاتف)
  for (const id of [email, phone].filter(Boolean)) {
    try {
      const snap = await getDoc(doc(db, "admins", id));
      if (snap && snap.exists && snap.exists()) return "admin";
    } catch (e) {}
  }

  // 2) فحص قائمة المشرفين كاملة (بالبريد أو بآخر 8 أرقام من الهاتف)
  let adminRows = [];
  try {
    const snap = await getDocs(collection(db, "admins"));
    adminRows = (snap && snap.docs ? snap.docs : []).map(d => ({ id: d.id, ...(d.data() || {}) }));
  } catch (e) { adminRows = []; }

  const rowMatches = (row, ph8) => {
    const dId = String(row.id || "").toLowerCase();
    const dEm = String(row.email || "").toLowerCase();
    const dPh = digits(row.phone || row.phoneLast8 || row.id || "");
    if (email && (dId === email || dEm === email)) return true;
    if (ph8 && dPh.length >= 8 && dPh.endsWith(ph8)) return true;
    return false;
  };
  if (adminRows.some(r => rowMatches(r, phoneLast8))) return "admin";

  // 3) حساب Google بلا هاتف مرتبط: نجيب هاتف الحساب من جدول profiles ونطابقه مع المشرفين
  try {
    const filters = [];
    if (user.uid) filters.push(`id.eq.${user.uid}`);
    if (email) filters.push(`email.eq.${email}`);
    if (filters.length) {
      const { data } = await supabase.from("profiles").select("id,phone,email").or(filters.join(",")).limit(3);
      const profPhone8 = (data || []).map(p => digits(p.phone)).filter(d => d.length >= 8).map(d => d.slice(-8));
      if (profPhone8.length && adminRows.some(r => profPhone8.some(p8 => rowMatches(r, p8)))) return "admin";
    }
  } catch (e) {}

  return null;
}
function gateLoading() {
  setHTML("finGateBody", `
    <div class="finGateMark">ت</div>
    <div class="finSpinner"></div>
    <p style="margin-top:14px">جاري التحقق من الجلسة...</p>`);
}
function gateLogin(message) {
  setHTML("finGateBody", `
    <div class="finGateMark">ت</div>
    <h2>لوحة المالية — تسوق الآن</h2>
    <p>${esc(message || "هذه اللوحة مخصصة لمالك الموقع والمشرفين المعتمدين. سجّل الدخول بحساب Google المعتمد.")}</p>
    <button type="button" class="finGoogleBtn" id="finLoginBtn">
      <svg viewBox="0 0 24 24" width="18" height="18"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.2 21.3 7.3 24 12 24Z"/><path fill="#FBBC05" d="M5.3 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3V6.6H1.3C.5 8.2 0 10 0 12s.5 3.8 1.3 5.4l4-3.1Z"/><path fill="#EA4335" d="M12 4.7c1.8 0 3.3.6 4.6 1.8l3.4-3.4C18 1.2 15.2 0 12 0 7.3 0 3.2 2.7 1.3 6.6l4 3.1c.9-2.9 3.6-5 6.7-5Z"/></svg>
      تسجيل الدخول بحساب Google
    </button>`);
  const btn = $("finLoginBtn");
  if (btn) btn.addEventListener("click", async () => {
    btn.disabled = true;
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (e) {
      btn.disabled = false;
      toast("تعذر تسجيل الدخول: " + (e && e.message ? e.message : "حاول مرة أخرى"), "err");
    }
  });
}
function gateDenied(user) {
  setHTML("finGateBody", `
    <div class="finDeniedIcon"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 8v5"/><path d="M12 16.5v.5"/><circle cx="12" cy="12" r="9"/></svg></div>
    <h2>لا تملك صلاحية الدخول</h2>
    <p>الحساب <b dir="ltr">${esc(user && user.email)}</b> غير مصرح له بالدخول إلى لوحة المالية.<br>هذه اللوحة لمالك الموقع والمشرفين المضافين من لوحة الأدمن فقط.</p>
    <button type="button" class="finGoogleBtn" id="finDeniedOut">تسجيل الخروج</button>`);
  const b = $("finDeniedOut");
  if (b) b.addEventListener("click", () => { signOut(auth).catch(() => {}); });
}
function showGate() {
  const app = $("finApp"), gate = $("finGate");
  if (app) app.setAttribute("aria-hidden", "true");
  if (gate) gate.classList.remove("hidden");
}
function hideGate() {
  const gate = $("finGate");
  if (gate) gate.classList.add("hidden");
}

/* ---------------------------------------------------------------- */
/*  جلب البيانات الحقيقية                                            */
/* ---------------------------------------------------------------- */
async function fetchFeedbackAll() {
  const { data, error } = await supabase.from("feedback")
    .select("*").in("type", FEEDBACK_TYPES)
    .order("created_at", { ascending: false }).limit(1500);
  if (error) throw new Error("feedback: " + (error.message || error));
  return data || [];
}
async function fetchStores() {
  const { data, error } = await supabase.from("stores").select("*").limit(500);
  if (error) return [];
  return data || [];
}
async function fetchCards() {
  try {
    const { data, error } = await supabase.rpc("admin_get_cards", { p_admin_uid: rpcUid(), p_limit: 1000 });
    if (error) throw error;
    if (data && data.ok && Array.isArray(data.cards)) {
      return data.cards.map(r => {
        const p = C.parseJson(r.message, {}) || {};
        return { ...p, _rowId: r._rowId, _created: r._created };
      });
    }
  } catch (e) { console.warn("admin_get_cards:", e); }
  return [];
}

async function loadData(opts = {}) {
  if (S.loading) return;
  S.loading = true;
  const rb = $("finRefreshBtn");
  if (rb) rb.classList.add("spinning");
  try {
    const [fb, st, cd] = await Promise.all([fetchFeedbackAll(), fetchStores(), fetchCards()]);
    S.feedback = fb; S.stores = st; S.cards = cd;
    S.loadedAt = Date.now();
    rebuild();
    renderAll();
    if (!opts.silent) toast("تم تحديث البيانات", "ok");
  } catch (e) {
    console.error(e);
    toast("تعذر تحميل البيانات: " + (e.message || e) + " — تأكد من الاتصال ثم أعد المحاولة", "err");
    if (!S.model && $("finSub")) $("finSub").textContent = "تعذر التحميل — اضغط تحديث";
  } finally {
    S.loading = false;
    if (rb) rb.classList.remove("spinning");
  }
}

function rebuild() {
  const now = Date.now();
  S.model = C.buildModel({ feedbackRows: S.feedback, cards: S.cards, stores: S.stores, now });
  S.range = C.computeRange(S.model, S.days, now);
}

/* ---------------------------------------------------------------- */
/*  الرسم العام                                                      */
/* ---------------------------------------------------------------- */
function renderAll() {
  if (!S.model) return;
  renderChrome();
  renderKpis();
  renderChart();
  renderAlerts();
  renderRecon();
  renderRecent();
  renderOverviewStores();
  renderRestaurants();
  renderWalletView();
  renderCardsView();
  renderSecurity();
}

function renderChrome() {
  if (!S.model) return;
  const m = S.model, email = (S.user && S.user.email) || "—";
  const txt = $("finSub");
  if (txt) txt.textContent = `آخر تحديث ${C.formatDateTime(S.loadedAt)} · ${num(m.orders.length)} طلب · ${num(m.txs.length)} حركة`;
  ["sideEmail", "secEmail"].forEach(id => { const el = $(id); if (el) el.textContent = email; });
  ["sideAvatar", "secAvatar"].forEach(id => { const el = $(id); if (el) el.textContent = initial(email); });
  const lu = $("lastUpdatedTxt"); if (lu) lu.textContent = C.formatDateTime(S.loadedAt);
  const roleTxt = S.role === "admin" ? "مشرف معتمد — صلاحية الإدارة المالية" : "مالك الموقع — صلاحية كاملة";
  ["sideRole", "secRole"].forEach(id => { const el = $(id); if (el) el.textContent = roleTxt; });
  const br = $("navBadgeRest");
  if (br) { br.textContent = String(m.pendingStores.length); br.classList.toggle("hidden", m.pendingStores.length === 0); }
  const stat = C.buildCardStats(m.cards);
  const bc = $("navBadgeCards");
  if (bc) { bc.textContent = String(stat.unused); bc.classList.toggle("hidden", stat.unused === 0); }
}

function deltaHTML(cur, prev) {
  const c = Number(cur || 0), p = Number(prev || 0);
  if (p <= 0 && c <= 0) return `<span class="delta flat">— بدون تغيير</span>`;
  if (p <= 0) return `<span class="delta up">▲ جديد</span>`;
  const pct = ((c - p) / p) * 100;
  if (Math.abs(pct) < 0.05) return `<span class="delta flat">— 0%</span>`;
  return pct > 0
    ? `<span class="delta up">▲ ${pct.toFixed(1)}%</span>`
    : `<span class="delta down">▼ ${Math.abs(pct).toFixed(1)}%</span>`;
}

const ICONS = {
  sales: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5"/><path d="M4 19h16"/><path d="M8 15l3.5-4 3 2.5L19 8"/></svg>`,
  store: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10l1.5-6h13L20 10"/><path d="M5 10v9h14v-9"/><path d="M9 19v-5h6v5"/></svg>`,
  pct: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/><path d="M19 5L5 19"/></svg>`,
  wallet: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H18a2 2 0 0 1 2 2v1"/><path d="M3 7.5V17a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2"/><path d="M21 11h-5a2 2 0 0 0 0 4h5v-4Z"/></svg>`
};

function renderKpis() {
  const m = S.model, r = S.range;
  setHTML("finKpis", `
    <article class="kpi" style="--kpi-accent:#0ea5e9;--kpi-soft:#e6f6fe">
      <div class="kpiTop"><span class="kpiLabel">مبيعات آخر ${r.days} يوم</span><span class="kpiIcon">${ICONS.sales}</span></div>
      <div class="kpiValue">${mp(r.salesTotal)}</div>
      <div class="kpiFoot">${deltaHTML(r.salesTotal, r.prevSalesTotal)}<span>مقارنة بالفترة السابقة (${mp(r.prevSalesTotal)})</span></div>
    </article>
    <article class="kpi" style="--kpi-accent:#f59e0b;--kpi-soft:#fff5e3">
      <div class="kpiTop"><span class="kpiLabel">مستحقات مطاعم غير مسوّاة</span><span class="kpiIcon">${ICONS.store}</span></div>
      <div class="kpiValue">${mp(m.pendingNetTotal)}</div>
      <div class="kpiFoot"><span>${num(m.pendingStores.length)} مطعم · إجمالي المبيعات ${mp(m.pendingGrossTotal)}</span></div>
    </article>
    <article class="kpi" style="--kpi-accent:#10b981;--kpi-soft:#e7f8f0">
      <div class="kpiTop"><span class="kpiLabel">عمولات المنصة</span><span class="kpiIcon">${ICONS.pct}</span></div>
      <div class="kpiValue">${mp(m.commissionTotal)}</div>
      <div class="kpiFoot"><span>مستحقة ${mp(m.commissionPending)} · محصّلة ${mp(m.commissionSettled)}</span></div>
    </article>
    <article class="kpi" style="--kpi-accent:#0b2a43;--kpi-soft:#e9eff5">
      <div class="kpiTop"><span class="kpiLabel">إجمالي أرصدة المحافظ</span><span class="kpiIcon">${ICONS.wallet}</span></div>
      <div class="kpiValue">${mp(m.walletTotal)}</div>
      <div class="kpiFoot"><span>${num(m.walletActiveCount)} محفظة نشطة من ${num(m.wallets.length)}${m.walletNegative.length ? ` · <b style="color:#b91c1c">${num(m.walletNegative.length)} سالبة</b>` : ""}</span></div>
    </article>`);
}

function shortDay(ts, dense) {
  try {
    if (dense) return new Date(ts).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit" });
    return new Date(ts).toLocaleDateString("ar-LY", { day: "numeric", month: "numeric" });
  } catch (e) { return ""; }
}

function renderChart() {
  const r = S.range, box = $("salesChart");
  if (!box) return;
  const dense = r.days > 20;
  const max = r.maxDay || 0;
  box.classList.toggle("is-dense", dense);
  box.innerHTML = r.series.map(d => {
    const h = max > 0 ? Math.max(d.total > 0 ? 4 : 2, Math.round((d.total / max) * 100)) : 2;
    const wd = C.weekdayShort(d.start);
    const label = dense ? shortDay(d.start, true) : `${wd} ${shortDay(d.start, false)}`;
    const tip = `${C.formatDate(d.start)}<br><b>${mp(d.total)}</b> · ${num(d.count)} طلب${d.wallet ? `<br>منها محفظة ${mp(d.wallet)}` : ""}`;
    return `<div class="finBarCol${d.isToday ? " today" : ""}" tabindex="0" aria-label="${esc(C.formatDate(d.start))}: ${esc(mp(d.total))}">
      <div class="finBarTrack">
        <div class="finBar${d.total > 0 ? "" : " zero"}" style="height:${h}%">
          ${d.total > 0 && !dense ? `<span class="finBarVal">${C.formatCompact(d.total)}</span>` : ""}
          <span class="finBarTip">${tip}</span>
        </div>
      </div>
      <div class="finBarLabel">${esc(d.isToday ? "اليوم" : label)}</div>
    </div>`;
  }).join("");
  const sub = $("chartSub");
  if (sub) sub.textContent = `آخر ${r.days} يوم · ${num(r.salesCount)} طلب مبيع · متوسط الطلب ${mp(r.avgOrder)}`;
  const chip = $("chartTodayChip");
  if (chip) chip.textContent = `اليوم: ${mp(r.todaySales)} (${num(r.todayCount)} طلب)`;
}

function alertIcon(level) {
  if (level === "danger") return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 8v5"/><path d="M12 16.5v.5"/><circle cx="12" cy="12" r="9"/></svg>`;
  if (level === "warn") return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4l9 16H3L12 4Z"/><path d="M12 10v4"/><path d="M12 17v.5"/></svg>`;
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8v.5"/></svg>`;
}

function renderAlerts() {
  const r = S.range, list = r.alerts || [];
  const cnt = $("alertsCount");
  if (cnt) { cnt.textContent = String(list.length); cnt.classList.toggle("zero", list.length === 0); }
  const sub = $("alertsSub");
  if (sub) sub.textContent = `فحص تلقائي لسلامة الدفتر خلال آخر ${r.days} يوم`;
  if (!list.length) {
    setHTML("alertsList", emptyHTML("كل الفحوصات سليمة — لا توجد فروقات في الدفتر خلال هذه الفترة"));
    return;
  }
  setHTML("alertsList", list.slice(0, 5).map(a => `
    <button type="button" class="finAlert ${a.level}" data-view="${esc(a.view)}">
      <span class="finAlertIcon">${alertIcon(a.level)}</span>
      <span class="finAlertBody">
        <span class="finAlertTitle">${esc(a.title)}</span>
        <span class="finAlertDesc">${esc(a.desc)}</span>
      </span>
      <span class="finAlertAmt">${mp(a.amount)}</span>
    </button>`).join(""));
}

function renderRecon() {
  const r = S.range;
  const pill = $("reconPill");
  if (pill) {
    pill.className = "finPill " + (r.reconOverall.ok ? "ok" : "warn");
    pill.textContent = r.reconOverall.ok ? "متطابق بالكامل" : `${num(r.reconOverall.count)} فرق يحتاج مراجعة`;
  }
  const sub = $("reconSub");
  if (sub) sub.textContent = r.reconOverall.ok
    ? `الطلبات بالمحفظة والاسترجاعات والكروت والتحويلات متطابقة خلال آخر ${r.days} يوم`
    : `فرق إجمالي ${mp(r.reconOverall.diffAbs)} خلال آخر ${r.days} يوم`;
  const statusText = { ok: "متطابق", warn: "فرق", info: "للعلم" };
  setHTML("reconList", (r.reconciliation || []).map(x => `
    <div class="finReconRow">
      <div class="finReconMain">
        <div class="finReconLabel">${esc(x.label)}</div>
        <div class="finReconSub">${esc(x.sub)}</div>
      </div>
      <div class="finReconVal"><span>${esc(x.aLabel)}</span><b>${mp(x.aValue)}</b></div>
      <div class="finReconVal"><span>${esc(x.bLabel)}</span><b>${mp(x.bValue)}</b></div>
      <div class="finReconDiff">
        <span class="finPill ${esc(x.status)}">${statusText[x.status] || x.status}</span>
        <small>${x.status === "info" ? "بدون طرف مقابل" : `الفرق ${mp(x.diff)}`}</small>
      </div>
    </div>`).join(""));
}

function txSign(t) {
  const meta = C.TX_TYPES[t.txType];
  return meta ? meta.sign : (Number(t.amount || 0) < 0 ? -1 : 1);
}
function txAmountHTML(t) {
  const amt = Math.abs(Number(t.amount || 0));
  const sign = txSign(t);
  return `<span class="finTxAmt ${sign > 0 ? "plus" : "minus"}">${sign > 0 ? "+" : "−"}${mp(amt)}</span>`;
}
function txTitle(t) { return C.txLabel(t.txType); }
function txReason(t) { return String(t.reason || (t.meta && t.meta.note) || "—"); }

function renderRecent() {
  const txs = (S.model.txs || []).slice(0, 6);
  if (!txs.length) { setHTML("recentTxList", emptyHTML("لا توجد حركات مالية مسجلة بعد", true)); return; }
  setHTML("recentTxList", txs.map(t => `
    <div class="finTxRow">
      <span class="finTxIcon tone-${esc(C.txTone(t.txType))}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg></span>
      <div class="finTxMain">
        <div class="finTxTitle">${esc(txTitle(t))} — ${esc(t._uName || t.userName || "عضو")}</div>
        <div class="finTxMeta">${esc(txReason(t))} · ${esc(C.formatTimeAgo(t._created, S.model.now))}</div>
      </div>
      ${txAmountHTML(t)}
    </div>`).join(""));
}

function renderOverviewStores() {
  const tbl = $("overviewStoresTable");
  if (!tbl) return;
  const list = S.model.storeList || [];
  const head = `<thead><tr><th>المطعم</th><th>مبيعات المحفظة</th><th>الطلبات</th><th>غير مسوّى</th><th>الصافي المستحق</th><th>آخر تسوية</th></tr></thead>`;
  if (!list.length) { tbl.innerHTML = head + emptyRow(6, "لا توجد مبيعات طلبات بالمحفظة بعد"); return; }
  tbl.innerHTML = head + `<tbody>${list.map(st => `
    <tr>
      <td><div class="finCellMain">${esc(st.storeName)}</div><div class="finCellSub">${esc(st.storePhone || "—")}</div></td>
      <td class="num">${mp(st.revenueAll)}</td>
      <td class="num">${num(st.countAll)}</td>
      <td class="num">${st.remainingGross > 0 ? mp(st.remainingGross) : `<span class="finPill ok">مسوّى</span>`}</td>
      <td class="num">${st.remainingNet > 0 ? mp(st.remainingNet) : "—"}</td>
      <td>${st.lastSettledAt ? esc(C.formatDate(st.lastSettledAt)) : "—"}</td>
    </tr>`).join("")}</tbody>`;
}

/* ---------------------------------------------------------------- */
/*  المطاعم والتسويات                                                */
/* ---------------------------------------------------------------- */
function miniHTML(label, value, sub, cls) {
  return `<div class="finMini"><div class="finMiniLabel">${esc(label)}</div><div class="finMiniValue ${cls || ""}">${value}</div><div class="finMiniSub">${sub || ""}</div></div>`;
}

function renderRestaurants() {
  const m = S.model;
  const totalCount = m.storeList.reduce((s, x) => s + x.countAll, 0);
  setHTML("restStats",
    miniHTML("مبيعات الطلبات بالمحفظة", mp(m.walletSalesAll), `${num(totalCount)} طلب في ${num(m.storeList.length)} مطعم`) +
    miniHTML("غير مسوّى (إجمالي)", mp(m.pendingGrossTotal), `${num(m.pendingStores.length)} مطعم بانتظار الإغلاق`) +
    miniHTML("الصافي المستحق للمطاعم", mp(m.pendingNetTotal), `عمولة مستحقة ${mp(m.commissionPending)} · محصّلة ${mp(m.commissionSettled)}`));

  const tbl = $("storesTable");
  if (tbl) {
    const head = `<thead><tr><th>المطعم</th><th>غير مسوّى</th><th>طلبات</th><th>النسبة</th><th>العمولة</th><th>الصافي</th><th>إجراءات</th></tr></thead>`;
    if (!m.storeList.length) tbl.innerHTML = head + emptyRow(7, "لا توجد مبيعات بالمحفظة بعد");
    else tbl.innerHTML = head + `<tbody>${m.storeList.map(st => {
      const hasSettle = st.remainingGross > 0;
      const hasHist = (st.settlements || []).length > 0;
      return `<tr>
        <td><div class="finCellMain">${esc(st.storeName)}</div><div class="finCellSub">${esc(st.storePhone || "—")} · إجمالي ${mp(st.revenueAll)}</div></td>
        <td class="num">${hasSettle ? mp(st.remainingGross) : `<span class="finPill ok">لا يوجد</span>`}</td>
        <td class="num">${num(st.remainingCount)}</td>
        <td class="num">${st.rate}%</td>
        <td class="num">${mp(st.remainingCommission)}</td>
        <td class="num">${mp(st.remainingNet)}</td>
        <td><div class="finTableActions">
          <button type="button" class="finBtn finBtnPrimary finBtnSm" data-settle="${esc(st.storeId)}" ${hasSettle ? "" : "disabled"}>إغلاق حساب</button>
          <button type="button" class="finBtn finBtnGhost finBtnSm" data-history="${esc(st.storeId)}" ${hasHist ? "" : "disabled"}>السجل (${(st.settlements || []).length})</button>
        </div></td>
      </tr>`;
    }).join("")}</tbody>`;
  }
  renderOrdersTable();
}

function renderOrdersTable() {
  const tbl = $("ordersTable");
  if (!tbl) return;
  const filter = S.ordersFilter;
  let list = (S.model.orders || []).slice().sort((a, b) => b._created - a._created);
  if (filter !== "all") list = list.filter(o => String(o.status || "").toLowerCase() === filter);
  const total = list.length;
  list = list.slice(0, 25);
  const sub = $("ordersSub");
  if (sub) sub.textContent = `عرض ${num(list.length)} من ${num(total)} طلب`;
  const head = `<thead><tr><th>الطلب</th><th>المطعم</th><th>المبلغ</th><th>الدفع</th><th>الحالة</th><th>التاريخ</th></tr></thead>`;
  if (!list.length) { tbl.innerHTML = head + emptyRow(6, "لا توجد طلبات مطابقة"); return; }
  const stPill = (o) => {
    const s = String(o.status || "").toLowerCase();
    if (o.isRefunded) return `<span class="finPill info">مسترجع</span>`;
    if (s === "cancelled") return `<span class="finPill muted">ملغي</span>`;
    if (s === "rejected") return `<span class="finPill danger">مرفوض</span>`;
    if (s === "pending") return `<span class="finPill warn">قيد التنفيذ</span>`;
    if (o.isPaid) return `<span class="finPill ok">مكتمل</span>`;
    return `<span class="finPill muted">${esc(s || "—")}</span>`;
  };
  tbl.innerHTML = head + `<tbody>${list.map(o => {
    const items = Array.isArray(o.items) ? o.items.length : 0;
    return `<tr>
      <td><div class="finCellMain">#${esc(o.orderNo || "—")}</div><div class="finCellSub">${items ? `${num(items)} عنصر` : ""}</div></td>
      <td><div class="finCellMain">${esc(o.storeName || "مطعم")}</div></td>
      <td class="num">${mp(o.totalPrice)}</td>
      <td>${o.paymentMethod === "wallet" ? `<span class="finPill info">محفظة</span>` : `<span class="finPill muted">${esc(o.paymentMethod === "cash" ? "نقداً" : (o.paymentMethod || "—"))}</span>`}</td>
      <td>${stPill(o)}</td>
      <td><div class="finCellSub">${esc(C.formatDateTime(o._created))}</div></td>
    </tr>`;
  }).join("")}</tbody>`;
}

/* ---------- نافذة إغلاق حساب المطعم ---------- */
function storeById(id) { return (S.model.storeList || []).find(x => x.storeId === id) || null; }

function openSettle(storeId) {
  const st = storeById(storeId);
  if (!st) return;
  if (!(st.remainingGross > 0)) { toast("لا توجد مبيعات متبقية غير مغلقة لهذا المطعم", "info"); return; }
  S.settleStoreId = storeId;
  const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  set("settleTitle", "إغلاق حساب: " + st.storeName);
  set("settleGross", mp(st.remainingGross));
  set("settleCount", num(st.remainingCount));
  set("settleLastOrder", st.lastOrderNo || "—");
  const rate = $("settleRate"); if (rate) rate.value = String(st.rate);
  const period = $("settlePeriod"); if (period) period.value = "manual";
  const note = $("settleNote"); if (note) note.value = "";
  updateSettlePreview();
  const m = $("settleModal"); if (m) m.classList.remove("hidden");
}
function settleValues() {
  const st = storeById(S.settleStoreId);
  if (!st) return null;
  const gross = C.round2(st.remainingGross);
  const rateRaw = Number($("settleRate") ? $("settleRate").value : st.rate);
  const rate = Math.max(0, Math.min(100, isFinite(rateRaw) ? rateRaw : 0));
  const commission = C.round2(gross * rate / 100);
  const net = C.round2(gross - commission);
  return { st, gross, rate, commission, net };
}
function updateSettlePreview() {
  const v = settleValues(), box = $("settlePreview");
  if (!v || !box) return;
  box.innerHTML = `
    <div class="row"><span>إجمالي المبيعات غير المغلقة</span><b>${mp(v.gross)}</b></div>
    <div class="row"><span>عمولة المنصة (${v.rate}%)</span><b>− ${mp(v.commission)}</b></div>
    <div class="row total"><span>الصافي المستحق للمطعم</span><b>${mp(v.net)}</b></div>`;
}
function closeSettle() {
  const m = $("settleModal"); if (m) m.classList.add("hidden");
  S.settleStoreId = null;
}
async function confirmSettle() {
  const v = settleValues();
  if (!v) return;
  if (!(v.gross > 0)) { toast("لا توجد مبيعات متبقية للإغلاق", "info"); return; }
  const ok = window.confirm(`تأكيد إغلاق حساب «${v.st.storeName}»؟\n\nالإجمالي: ${mp(v.gross)}\nالعمولة (${v.rate}%): ${mp(v.commission)}\nالصافي للمطعم: ${mp(v.net)}\n\nسيتم تسجيل الإغلاق في السجل المالي ولا يمكن التراجع عنه.`);
  if (!ok) return;
  const btn = $("settleConfirm");
  if (btn) btn.disabled = true;
  try {
    const now = Date.now();
    const periodType = ($("settlePeriod") && $("settlePeriod").value) || "manual";
    const note = (($("settleNote") && $("settleNote").value) || "").trim();
    const payload = {
      storeId: v.st.storeId, storeName: v.st.storeName, periodType, rate: v.rate,
      gross: v.gross, commission: v.commission, netPayout: v.net,
      orderCount: v.st.remainingCount || 0, lastOrderNo: v.st.lastOrderNo || "",
      note, closedAt: now, closedBy: (S.user && S.user.email) || "admin"
    };
    const row = {
      id: "settlement_" + v.st.storeId + "_" + now,
      type: "store_settlement", uid: v.st.storeId,
      user_name: v.st.storeName || "مطعم", user_phone: v.st.storePhone || "",
      message: JSON.stringify(payload), created_at: now, updated_at: now
    };
    const { error } = await supabase.from("feedback").insert([row]);
    if (error) throw new Error(error.message || String(error));
    closeSettle();
    toast(`تم إغلاق حساب ${v.st.storeName} — الصافي ${mp(v.net)}`, "ok");
    await loadData({ silent: true });
  } catch (e) {
    toast("تعذر إغلاق الحساب: " + (e.message || e), "err");
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ---------- نافذة سجل الإغلاقات ---------- */
function openHistory(storeId) {
  const st = storeById(storeId);
  const list = $("historyList"), title = $("historyTitle"), modal = $("historyModal");
  if (!modal) return;
  if (title) title.textContent = "سجل إغلاقات: " + ((st && st.storeName) || "المطعم");
  const arr = (st && st.settlements) || [];
  if (list) {
    list.innerHTML = arr.length ? arr.map(x => `
      <div class="finHistItem">
        <div class="top">
          <span>${esc(C.formatDateTime(x.closedAt))}</span>
          <span class="net">${mp(x.netPayout)}</span>
        </div>
        <div>إجمالي ${mp(x.gross)} · عمولة ${mp(x.commission)} (${esc(x.rate)}%) · ${num(x.orderCount || 0)} طلب${x.lastOrderNo ? ` · آخر طلب #${esc(x.lastOrderNo)}` : ""}</div>
        ${x.note ? `<div>ملاحظة: ${esc(x.note)}</div>` : ""}
        <div style="font-size:11px;color:#7b93ab">الفترة: ${esc(x.periodType || "manual")} · بواسطة: ${esc(x.closedBy || "admin")}</div>
      </div>`).join("") : emptyHTML("لا توجد إغلاقات سابقة لهذا المطعم", true);
  }
  modal.classList.remove("hidden");
}
function closeHistory() { const m = $("historyModal"); if (m) m.classList.add("hidden"); }

/* ---------------------------------------------------------------- */
/*  المحافظ والسجل                                                   */
/* ---------------------------------------------------------------- */
function walletBalanceFor(uid, phone) {
  const ws = S.model.wallets || [];
  const clean = String(uid || "");
  let w = ws.find(x => x.uid === clean);
  if (!w && phone) {
    const d = String(phone).replace(/[^0-9]/g, "").slice(-9);
    if (d.length >= 8) w = ws.find(x => String(x.phone || "").replace(/[^0-9]/g, "").slice(-9) === d);
  }
  return w || null;
}
function canonicalUid(uid, phone, email) {
  const raw = String(uid || "");
  const ph = String(phone || "").replace(/[^0-9]/g, "");
  if (OWNER_UIDS.includes(raw) || ph.includes("928476784") || /abdoalk/i.test(String(email || ""))) return CANONICAL_OWNER_UID;
  return raw;
}

function renderWalletView() {
  const m = S.model;
  setHTML("walletStats",
    miniHTML("إجمالي أرصدة المحافظ", mp(m.walletTotal), `${num(m.walletActiveCount)} محفظة نشطة من ${num(m.wallets.length)}`) +
    miniHTML("محافظ برصيد سالب", num(m.walletNegative.length), m.walletNegative.length ? `إجمالي ${mp(m.walletNegative.reduce((s, w) => s + Number(w.balance || 0), 0))}` : "لا توجد — كل الأرصدة سليمة", m.walletNegative.length ? "finAmtMinus" : "") +
    miniHTML("إجمالي الحركات المالية", num(m.txs.length), "في السجل المالي الكامل"));

  const tbl = $("walletsTable");
  if (tbl) {
    const head = `<thead><tr><th>العضو</th><th>الهاتف</th><th>الرصيد</th><th>آخر تحديث</th></tr></thead>`;
    const list = (m.wallets || []).slice(0, 12);
    if (!list.length) tbl.innerHTML = head + emptyRow(4, "لا توجد محافظ مسجلة بعد");
    else tbl.innerHTML = head + `<tbody>${list.map(w => `
      <tr>
        <td><div class="finCellMain">${esc(w.name || "عضو")}</div><div class="finCellSub finCode">${esc(C.maskUid(w.uid))}</div></td>
        <td class="num" dir="ltr">${esc(w.phone || "—")}</td>
        <td class="num ${Number(w.balance) < 0 ? "finAmtMinus" : ""}">${mp(w.balance)}</td>
        <td><div class="finCellSub">${esc(C.formatTimeAgo(w.updatedAt, m.now))}</div></td>
      </tr>`).join("")}</tbody>`;
  }
  renderDepTargetBox();
  renderLedger();
}

function renderLedger() {
  const m = S.model;
  if (!m) return;
  const type = ($("ledgerTypeFilter") && $("ledgerTypeFilter").value) || "all";
  const q = ($("ledgerSearch") && $("ledgerSearch").value) || "";
  const all = C.filterLedger(m.txs, { type, q });
  const stats = C.ledgerStats(all);
  const shown = all.slice(0, S.ledgerLimit);
  const sub = $("ledgerSub");
  if (sub) sub.textContent = `عرض ${num(shown.length)} من ${num(all.length)} حركة${(type !== "all" || q) ? ` (بعد الفلترة من أصل ${num(m.txs.length)})` : ""}`;
  setHTML("ledgerStats", `
    <span class="finStatChip sky">عدد الحركات <b>${num(stats.count)}</b></span>
    <span class="finStatChip green">شحن الكروت <b>${mp(stats.recharges)}</b></span>
    <span class="finStatChip">دفع الطلبات <b>${mp(stats.orders)}</b></span>
    <span class="finStatChip green">الاسترجاعات <b>${mp(stats.refunds)}</b></span>
    <span class="finStatChip">تحويل وارد <b>${mp(stats.transfersIn)}</b></span>
    <span class="finStatChip">تحويل صادر <b>${mp(stats.transfersOut)}</b></span>
    <span class="finStatChip green">إيداع يدوي <b>${mp(stats.manualCredits)}</b></span>
    <span class="finStatChip red">خصم يدوي <b>${mp(stats.manualDebits)}</b></span>`);
  const tbl = $("ledgerTable");
  if (tbl) {
    const head = `<thead><tr><th>العملية</th><th>العضو</th><th>السبب / التفاصيل</th><th>المبلغ</th><th>الرصيد بعد</th><th>التاريخ</th></tr></thead>`;
    if (!shown.length) tbl.innerHTML = head + emptyRow(6, "لا توجد حركات مطابقة للفلترة");
    else tbl.innerHTML = head + `<tbody>${shown.map(t => {
      const sign = txSign(t);
      const amt = Math.abs(Number(t.amount || 0));
      const balAfter = t.balanceAfter != null ? Number(t.balanceAfter) : null;
      return `<tr>
        <td><span class="finPill ${sign > 0 ? "ok" : "muted"}">${esc(txTitle(t))}</span></td>
        <td><div class="finCellMain">${esc(t._uName || t.userName || "—")}</div><div class="finCellSub" dir="ltr">${esc(t._uPhone || t.userPhone || "")}</div></td>
        <td><div class="finCellSub" style="font-size:12px;color:#2f4b66">${esc(txReason(t))}</div><div class="finCellSub finCode">${esc(t.txId || "")}</div></td>
        <td class="num ${sign > 0 ? "finAmtPlus" : "finAmtMinus"}">${sign > 0 ? "+" : "−"}${mp(amt)}</td>
        <td class="num">${balAfter == null ? "—" : mp(balAfter)}</td>
        <td><div class="finCellSub">${esc(C.formatDateTime(t._created))}</div></td>
      </tr>`;
    }).join("")}</tbody>`;
  }
  const more = $("ledgerMoreBtn");
  if (more) {
    more.classList.toggle("hidden", all.length <= S.ledgerLimit);
    more.textContent = `عرض المزيد (${num(Math.min(PAGE_STEP, Math.max(0, all.length - S.ledgerLimit)))} حركة إضافية)`;
  }
}

/* ---------- بحث العضو ---------- */
function renderDepTargetBox() {
  const box = $("depUserBox");
  if (!box) return;
  const t = S.depTarget;
  if (!t) { box.className = "finLookupBox hidden"; box.innerHTML = ""; return; }
  const uid = canonicalUid(t.id, t.phone, t.email);
  const w = walletBalanceFor(uid, t.phone);
  const bal = w ? Number(w.balance || 0) : null;
  box.className = "finLookupBox ok";
  box.innerHTML = `
    <div style="font-weight:800;color:#166534;margin-bottom:2px">العضو المحدد</div>
    <div class="finUserGrid">
      <div class="finUserCell"><span>الاسم</span><b>${esc(t.name || "بدون اسم")}</b></div>
      <div class="finUserCell"><span>الهاتف</span><b dir="ltr">${esc(t.phone || "—")}</b></div>
      <div class="finUserCell"><span>اسم المستخدم</span><b dir="ltr">${esc(t.username ? "@" + String(t.username).replace(/^@/, "") : "—")}</b></div>
      <div class="finUserCell"><span>رقم العضوية</span><b>${esc(t.member_no != null ? t.member_no : "—")}</b></div>
      <div class="finUserCell bal"><span>الرصيد الحالي في المحفظة</span><b>${bal == null ? "لا توجد محفظة بعد" : mp(bal)}</b></div>
    </div>`;
}

async function lookupUser() {
  const q = (($("depQuery") && $("depQuery").value) || "").trim();
  const box = $("depUserBox");
  S.depTarget = null;
  if (!q) { toast("اكتب رقم الهاتف أو اسم المستخدم أو الاسم أولاً", "info"); return; }
  if (box) { box.className = "finLookupBox info"; box.innerHTML = "جاري البحث..."; }
  const clean = q.replace(/^[@#]/, "").replace(/[,()%*\\]/g, " ").trim();
  const digits = clean.replace(/[^0-9]/g, "");
  const filters = [];
  if (digits.length >= 3) {
    filters.push(`phone.ilike.%${digits}%`);
    // تقبل الرقم المحلي أيضاً (0918... يطابق 218918...)
    const noZero = digits.replace(/^0+/, "");
    if (noZero !== digits && noZero.length >= 6) filters.push(`phone.ilike.%${noZero}%`);
  }
  const safeTxt = clean.replace(/[^\p{L}\p{N} _.-]/gu, "").trim();
  if (safeTxt) filters.push(`username.ilike.%${safeTxt}%`, `name.ilike.%${safeTxt}%`);
  if (/^\d{1,7}$/.test(clean)) filters.push(`member_no.eq.${parseInt(clean, 10)}`);
  try {
    let rows = [];
    if (filters.length) {
      const { data, error } = await supabase.from("profiles")
        .select("id,name,username,phone,email,member_no").or(filters.join(",")).limit(10);
      if (error) throw error;
      rows = data || [];
    }
    if (!rows.length && /^[A-Za-z0-9_-]{16,}$/.test(q)) {
      const { data } = await supabase.from("profiles").select("id,name,username,phone,email,member_no").eq("id", q).limit(3);
      rows = data || [];
    }
    if (!rows.length) {
      if (box) { box.className = "finLookupBox warn"; box.innerHTML = "لم يُعثر على أي عضو مطابق. جرّب رقم الهاتف كاملاً أو اسم المستخدم."; }
      return;
    }
    if (rows.length === 1) { S.depTarget = rows[0]; renderDepTargetBox(); return; }
    if (box) {
      box.className = "finLookupBox info";
      box.innerHTML = `<div style="font-weight:800;color:#0c4a6e">أكثر من عضو مطابق — اختر العضو الصحيح:</div>
        <div class="finPickList">${rows.map((u, i) => `
          <button type="button" class="finPickItem" data-pick="${i}">
            <span><b>${esc(u.name || "بدون اسم")}</b> · <span dir="ltr">${esc(u.phone || "—")}</span></span>
            <span style="font-size:11px;color:#6b7f96" dir="ltr">${esc(u.username ? "@" + String(u.username).replace(/^@/, "") : "")}</span>
          </button>`).join("")}</div>`;
      box.querySelectorAll("[data-pick]").forEach(btn => btn.addEventListener("click", () => {
        const u = rows[Number(btn.getAttribute("data-pick"))];
        if (u) { S.depTarget = u; renderDepTargetBox(); }
      }));
    }
  } catch (e) {
    if (box) { box.className = "finLookupBox err"; box.innerHTML = "خطأ في البحث: " + esc(e.message || e); }
  }
}

async function executeDeposit() {
  const t = S.depTarget;
  if (!t) { toast("ابحث عن العضو واختره أولاً", "info"); return; }
  const amt = Number(($("depAmount") && $("depAmount").value) || 0);
  const type = ($("depType") && $("depType").value) === "debit" ? "debit" : "credit";
  const note = (($("depNote") && $("depNote").value) || "").trim();
  if (!isFinite(amt) || amt < 0.5) { toast("أدخل مبلغاً صحيحاً (0.5 د.ل على الأقل)", "err"); return; }
  if (amt > 100000) { toast("المبلغ كبير جداً — راجع القيمة المدخلة", "err"); return; }
  const targetUid = canonicalUid(t.id, t.phone, t.email);
  if (!targetUid) { toast("تعذر تحديد معرف العضو", "err"); return; }
  const label = type === "credit" ? `إيداع +${mp(amt)}` : `خصم −${mp(amt)}`;
  const ok = window.confirm(`تأكيد ${label} لحساب «${t.name || t.phone || targetUid}»؟\n${note ? "السبب: " + note : ""}\n\nستُسجَّل العملية في السجل المالي فوراً.`);
  if (!ok) return;
  const btn = $("depSubmitBtn");
  if (btn) { btn.disabled = true; btn.textContent = "جاري التنفيذ..."; }
  try {
    const finalNote = note || (type === "credit" ? "إيداع يدوي من لوحة المالية" : "خصم يدوي من لوحة المالية");
    const { data, error } = await supabase.rpc("admin_deposit_wallet", {
      p_admin_uid: rpcUid(), p_target_uid: targetUid, p_amount: amt, p_type: type,
      p_note: finalNote, p_user_name: t.name || "مستخدم", p_user_phone: t.phone || ""
    });
    if (error) throw new Error(error.message || String(error));
    if (data && data.ok === false) throw new Error(data.error || "فشل تنفيذ العملية");
    toast(`تم بنجاح — الرصيد الجديد: ${mp(Number((data && data.balance) || 0))}`, "ok");
    const a = $("depAmount"); if (a) a.value = "";
    const n = $("depNote"); if (n) n.value = "";
    await loadData({ silent: true });
  } catch (e) {
    toast("تعذر تنفيذ العملية: " + (e.message || e), "err");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "تنفيذ العملية وتحديث الرصيد"; }
  }
}

/* ---------------------------------------------------------------- */
/*  كروت الشحن                                                       */
/* ---------------------------------------------------------------- */
function renderCardsView() {
  const stat = C.buildCardStats(S.model.cards);
  setHTML("cardStats",
    miniHTML("إجمالي الكروت", num(stat.total), `بقيمة ${mp(stat.totalValue)}`) +
    miniHTML("صالحة للاستخدام", num(stat.unused), `بقيمة ${mp(stat.unusedValue)}`, stat.unused ? "finAmtPlus" : "") +
    miniHTML("مستخدمة", num(stat.used), `بقيمة ${mp(stat.usedValue)}`) +
    miniHTML("ملغاة", num(stat.cancelled), `بقيمة ${mp(stat.cancelledValue)}`));

  const q = String(($("cardsSearch") && $("cardsSearch").value) || "").trim().toLowerCase();
  const filter = S.cardFilter;
  let list = S.model.cards.slice();
  if (filter !== "all") list = list.filter(c => C.cardStatus(c) === filter);
  if (q) list = list.filter(c => [c.code, c.usedByName, c.usedByPhone, c.batchId].join(" ").toLowerCase().includes(q));
  const sub = $("cardsSub");
  if (sub) sub.textContent = `عرض ${num(list.length)} من ${num(S.model.cards.length)} كارت`;
  const tbl = $("cardsTable");
  const head = `<thead><tr><th>الكود</th><th>الفئة</th><th>الحالة</th><th>المستخدم</th><th>التاريخ</th><th></th></tr></thead>`;
  if (tbl) {
    if (!list.length) tbl.innerHTML = head + emptyRow(6, S.model.cards.length ? "لا توجد كروت مطابقة" : "لم يتم توليد أي كروت بعد");
    else tbl.innerHTML = head + `<tbody>${list.slice(0, 300).map(c => {
      const st = C.cardStatus(c);
      const statusPill = st === "cancelled" ? `<span class="finPill muted">ملغي</span>`
        : st === "used" ? `<span class="finPill danger">مستخدم</span>`
        : `<span class="finPill ok">صالحة</span>`;
      const who = st === "used" ? `<div class="finCellMain">${esc(c.usedByName || "زبون")}</div><div class="finCellSub" dir="ltr">${esc(c.usedByPhone || "")}</div>`
        : st === "cancelled" ? `<div class="finCellSub">مسحوب من الإدارة</div>` : `<div class="finCellSub">—</div>`;
      const when = st === "used" ? c.usedAt : c.createdAt;
      return `<tr>
        <td><span class="finCode">${esc(c.code)}</span><div class="finCellSub">${esc(c.batchId || "")}</div></td>
        <td class="num">${mp(c.amount)}</td>
        <td>${statusPill}</td>
        <td>${who}</td>
        <td><div class="finCellSub">${esc(C.formatDateTime(when))}</div></td>
        <td>${st === "unused" ? `<button type="button" class="finBtn finBtnDanger finBtnSm" data-cancel-card="${esc(c.code)}">إلغاء</button>` : ""}</td>
      </tr>`;
    }).join("")}</tbody>`;
  }
  const note = $("cardsNote");
  if (note) note.textContent = stat.unused > 0
    ? `يوجد ${num(stat.unused)} كارت صالح بقيمة ${mp(stat.unusedValue)}. إلغاء أي كارت يمنعه نهائياً من الاستخدام ولا يُرجع قيمته.`
    : "كل الكروت المولّدة مستخدمة أو ملغاة حالياً. يمكنك توليد دفعة جديدة من النموذج أعلاه.";
}

async function generateCards() {
  const sel = $("genDenom");
  const raw = sel ? sel.value : "20";
  const denom = raw === "custom" ? Number(($("genCustomDenom") && $("genCustomDenom").value) || 0) : Number(raw);
  const count = Math.floor(Number(($("genCount") && $("genCount").value) || 0));
  if (!isFinite(denom) || denom < 1 || denom > 5000) { toast("فئة الكارت يجب أن تكون بين 1 و 5000 د.ل", "err"); return; }
  if (!isFinite(count) || count < 1 || count > 500) { toast("عدد الكروت يجب أن يكون بين 1 و 500", "err"); return; }
  const ok = window.confirm(`توليد ${num(count)} كارت فئة ${mp(denom)} (إجمالي ${mp(denom * count)})؟\n\nستُحفظ الكروت في قاعدة البيانات فوراً وتصبح صالحة للشحن.`);
  if (!ok) return;
  const labelRaw = String(($("genLabel") && $("genLabel").value) || "").trim().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s+/g, "-").slice(0, 30);
  const btn = $("genCardsBtn");
  if (btn) { btn.disabled = true; btn.textContent = "جاري التوليد..."; }
  try {
    const batchId = "batch_" + Date.now() + (labelRaw ? "_" + labelRaw : "");
    const { data, error } = await supabase.rpc("admin_generate_cards", {
      p_admin_uid: rpcUid(), p_count: count, p_denom: denom, p_batch_id: batchId
    });
    if (error) throw new Error(error.message || String(error));
    if (!data || data.ok === false) throw new Error((data && data.error) || "فشل توليد الكروت");
    const codes = Array.isArray(data.codes) ? data.codes : [];
    const out = $("genOutput"), outText = $("genOutputText"), outTitle = $("genOutputTitle");
    if (out) out.classList.remove("hidden");
    if (outTitle) outTitle.textContent = `تم توليد ${num(codes.length)} كارت فئة ${mp(denom)} — دفعة ${labelRaw || batchId}`;
    S.lastGen = { batchId, denom, codes: codes.slice() };
    if (outText) outText.value = codes.map((c, i) => `${i + 1}. ${c} (${denom} د.ل)`).join("\n");
    toast(`تم توليد وحفظ ${num(codes.length)} كارت بنجاح`, "ok");
    await loadData({ silent: true });
  } catch (e) {
    toast("تعذر توليد الكروت: " + (e.message || e), "err");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "توليد وحفظ الكروت"; }
  }
}

async function cancelCard(code) {
  if (!code) return;
  const ok = window.confirm(`إلغاء الكارت (${code}) نهائياً ومنع استخدامه؟\n\nلا يمكن التراجع عن هذه العملية.`);
  if (!ok) return;
  try {
    const { data, error } = await supabase.rpc("redeem_wallet_card", { p_code: code, p_uid: C.CANCELLED_CARD_UID });
    if (error) throw new Error(error.message || String(error));
    if (data && data.ok === false) throw new Error(data.error || "فشل إلغاء الكارت");
    toast("تم إلغاء الكارت بنجاح", "ok");
    await loadData({ silent: true });
  } catch (e) {
    toast("تعذر إلغاء الكارت: " + (e.message || e), "err");
  }
}

/* ---------------------------------------------------------------- */
/*  الأمان والصلاحيات                                                */
/* ---------------------------------------------------------------- */
function renderSecurity() {
  const m = S.model;
  const list = (m.txs || []).filter(t => t.txType === "admin_credit" || t.txType === "admin_debit").slice(0, 40);
  const tbl = $("sensitiveTable");
  if (!tbl) return;
  const head = `<thead><tr><th>العملية</th><th>العضو</th><th>السبب</th><th>المبلغ</th><th>الرصيد بعد</th><th>التاريخ</th></tr></thead>`;
  if (!list.length) { tbl.innerHTML = head + emptyRow(6, "لا توجد عمليات إيداع أو خصم يدوي مسجلة"); return; }
  tbl.innerHTML = head + `<tbody>${list.map(t => {
    const sign = txSign(t), amt = Math.abs(Number(t.amount || 0));
    return `<tr>
      <td><span class="finPill ${sign > 0 ? "ok" : "danger"}">${esc(txTitle(t))}</span></td>
      <td><div class="finCellMain">${esc(t._uName || t.userName || "—")}</div><div class="finCellSub" dir="ltr">${esc(t._uPhone || t.userPhone || "")}</div></td>
      <td><div class="finCellSub" style="font-size:12px;color:#2f4b66">${esc(txReason(t))}</div></td>
      <td class="num ${sign > 0 ? "finAmtPlus" : "finAmtMinus"}">${sign > 0 ? "+" : "−"}${mp(amt)}</td>
      <td class="num">${t.balanceAfter != null ? mp(t.balanceAfter) : "—"}</td>
      <td><div class="finCellSub">${esc(C.formatDateTime(t._created))}</div></td>
    </tr>`;
  }).join("")}</tbody>`;
}

/* ---------------------------------------------------------------- */
/*  التنقل بين الأقسام                                               */
/* ---------------------------------------------------------------- */
function closeSide() {
  const side = $("finSide"), scrim = $("finScrim");
  if (side) side.classList.remove("open");
  if (scrim) scrim.classList.remove("show");
}
function openSide() {
  const side = $("finSide"), scrim = $("finScrim");
  if (side) side.classList.add("open");
  if (scrim) scrim.classList.add("show");
}
function setView(view) {
  if (!VIEW_TITLES[view]) view = "overview";
  S.view = view;
  document.querySelectorAll(".finView").forEach(sec => sec.classList.toggle("hidden", sec.id !== "view-" + view));
  document.querySelectorAll(".finNavBtn[data-view]").forEach(btn => btn.classList.toggle("active", btn.getAttribute("data-view") === view));
  const t = VIEW_TITLES[view];
  const title = $("finTitle"); if (title) title.textContent = t[0];
  document.body.setAttribute("data-view", view);
  closeSide();
  try { history.replaceState(null, "", "#" + view); } catch (e) {}
}

/* ---------------------------------------------------------------- */
/*  الربط بالأحداث                                                   */
/* ---------------------------------------------------------------- */
function bindEvents() {
  document.querySelectorAll(".finNavBtn[data-view]").forEach(btn => btn.addEventListener("click", () => setView(btn.getAttribute("data-view"))));

  const burger = $("finBurger"); if (burger) burger.addEventListener("click", openSide);
  const scrim = $("finScrim"); if (scrim) scrim.addEventListener("click", closeSide);

  const range = $("finRange");
  if (range) range.addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-days]");
    if (!b) return;
    const d = parseInt(b.getAttribute("data-days"), 10) || 14;
    if (d === S.days) return;
    S.days = d;
    range.querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b));
    if (S.model) {
      S.range = C.computeRange(S.model, S.days, S.model.now);
      renderKpis(); renderChart(); renderAlerts(); renderRecon();
    }
  });

  ["finRefreshBtn", "sideRefreshBtn"].forEach(id => { const b = $(id); if (b) b.addEventListener("click", () => loadData()); });
  const out = $("sideLogoutBtn");
  if (out) out.addEventListener("click", async () => {
    if (!window.confirm("تسجيل الخروج من لوحة المالية؟")) return;
    try { await signOut(auth); } catch (e) {}
  });

  /* الروابط الداخلية data-goto + التنبيهات */
  document.querySelectorAll("[data-goto]").forEach(b => b.addEventListener("click", () => setView(b.getAttribute("data-goto"))));
  const alertsList = $("alertsList");
  if (alertsList) alertsList.addEventListener("click", (ev) => {
    const a = ev.target.closest("[data-view]");
    if (a) setView(a.getAttribute("data-view"));
  });

  /* المطاعم */
  const storesTable = $("storesTable");
  if (storesTable) storesTable.addEventListener("click", (ev) => {
    const s = ev.target.closest("[data-settle]");
    if (s) { openSettle(s.getAttribute("data-settle")); return; }
    const h = ev.target.closest("[data-history]");
    if (h) openHistory(h.getAttribute("data-history"));
  });
  const f = $("restOrderStatusFilter");
  if (f) f.addEventListener("change", () => { S.ordersFilter = f.value || "all"; renderOrdersTable(); });
  const sc = $("settleClose"); if (sc) sc.addEventListener("click", closeSettle);
  const sc2 = $("settleCancel"); if (sc2) sc2.addEventListener("click", closeSettle);
  const sOk = $("settleConfirm"); if (sOk) sOk.addEventListener("click", confirmSettle);
  const sRate = $("settleRate"); if (sRate) sRate.addEventListener("input", updateSettlePreview);
  const hc = $("historyClose"); if (hc) hc.addEventListener("click", closeHistory);
  ["settleModal", "historyModal"].forEach(id => {
    const m = $(id);
    if (m) m.addEventListener("click", (ev) => { if (ev.target === m) { id === "settleModal" ? closeSettle() : closeHistory(); } });
  });

  /* المحافظ */
  const lk = $("depLookupBtn"); if (lk) lk.addEventListener("click", lookupUser);
  const dq = $("depQuery"); if (dq) dq.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); lookupUser(); } });
  const ds = $("depSubmitBtn"); if (ds) ds.addEventListener("click", executeDeposit);

  const lt = $("ledgerTypeFilter");
  if (lt) lt.addEventListener("change", () => { S.ledgerLimit = PAGE_STEP; renderLedger(); });
  const ls = $("ledgerSearch");
  if (ls) {
    let tmr = null;
    ls.addEventListener("input", () => { clearTimeout(tmr); tmr = setTimeout(() => { S.ledgerLimit = PAGE_STEP; renderLedger(); }, 220); });
  }
  const lm = $("ledgerMoreBtn");
  if (lm) lm.addEventListener("click", () => { S.ledgerLimit += PAGE_STEP; renderLedger(); });

  /* الكروت */
  const gd = $("genDenom");
  if (gd) gd.addEventListener("change", () => {
    const wrap = $("genCustomWrap");
    if (wrap) wrap.classList.toggle("hidden", gd.value !== "custom");
  });
  const gb = $("genCardsBtn"); if (gb) gb.addEventListener("click", generateCards);
  const gc = $("genCopyBtn");
  if (gc) gc.addEventListener("click", async () => {
    const ta = $("genOutputText");
    if (!ta || !ta.value) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(ta.value);
      else { ta.select(); document.execCommand("copy"); }
      gc.textContent = "تم النسخ ✓";
      toast("تم نسخ قائمة الكروت", "ok");
      setTimeout(() => { gc.textContent = "نسخ القائمة"; }, 1800);
    } catch (e) { toast("تعذر النسخ — حدد النص وانسخه يدوياً", "err"); }
  });
  const gw = $("genWaBtn");
  if (gw) gw.addEventListener("click", () => {
    const ta = $("genOutputText");
    if (!ta || !ta.value) return;
    const title = ($("genOutputTitle") && $("genOutputTitle").textContent) || "كروت شحن تسوق الآن";
    const codes = ta.value.split("\n").map(l => l.replace(/^\d+\.\s*/, "").replace(/\s*\(.*\)\s*$/, "").trim()).filter(Boolean);
    const msg = title + "\n\n" + codes.join("\n");
    window.open("https://wa.me/?text=" + encodeURIComponent(msg), "_blank");
  });
  const gcsv = $("genCsvBtn");
  if (gcsv) gcsv.addEventListener("click", () => {
    const g = S.lastGen;
    if (!g || !g.codes || !g.codes.length) { toast("لا توجد دفعة جديدة لتصديرها", "warn"); return; }
    const rows = ["code,amount,batchId"].concat(g.codes.map(c => `${c},${g.denom},${String(g.batchId).replace(/,/g, " ")}`));
    const blob = new Blob(["\uFEFF" + rows.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `cards_${String(g.batchId).replace(/[^\w-]/g, "_")}.csv`;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 400);
    toast("تم تنزيل ملف CSV", "ok");
  });
  const cs = $("cardsSearch");
  if (cs) {
    let tmr = null;
    cs.addEventListener("input", () => { clearTimeout(tmr); tmr = setTimeout(renderCardsView, 200); });
  }
  const chips = $("cardsChips");
  if (chips) chips.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-filter]");
    if (!b) return;
    S.cardFilter = b.getAttribute("data-filter") || "all";
    chips.querySelectorAll(".finChipBtn").forEach(x => x.classList.toggle("active", x === b));
    renderCardsView();
  });
  const ct = $("cardsTable");
  if (ct) ct.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-cancel-card]");
    if (b) cancelCard(b.getAttribute("data-cancel-card"));
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape") return;
    const sm = $("settleModal"), hm = $("historyModal");
    if (sm && !sm.classList.contains("hidden")) closeSettle();
    else if (hm && !hm.classList.contains("hidden")) closeHistory();
    else closeSide();
  });
}

/* ---------------------------------------------------------------- */
/*  التشغيل                                                          */
/* ---------------------------------------------------------------- */
function showDemoBar() {
  const bar = $("finDemoBar");
  if (bar) bar.classList.remove("hidden");
  document.body.classList.add("fin-demo");
}

function enterApp(user, role) {
  S.user = user;
  S.role = role || "owner";
  if (FIN_DEMO) showDemoBar();
  hideGate();
  const app = $("finApp");
  if (app) app.setAttribute("aria-hidden", "false");
  renderChrome();
  const hash = String(location.hash || "").replace(/^#/, "");
  setView(VIEW_TITLES[hash] ? hash : "overview");
  loadData({ silent: true });
}

function boot() {
  window.__finBooted = true;
  bindEvents();
  gateLoading();
  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      S.user = null;
      S.role = null;
      gateLogin();
      showGate();
      return;
    }
    gateLoading();
    const role = await resolveRole(user);
    if (!role) { gateDenied(user); showGate(); return; }
    enterApp(user, role);
  });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
else boot();
