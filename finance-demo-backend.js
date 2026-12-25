/* ==========================================================================
   finance-demo-backend.js — خلفية «وضع المعاينة» للوحة المالية
   تعرض اللوحة ببيانات تجريبية مموّهة (finance-demo-data.js) بدون Supabase.
   كل عمليات الكتابة معطّلة وتُعيد رسالة واضحة. للعرض فقط.
   ========================================================================== */
import DEMO from "./finance-demo-data.js?v=1";

const OWNER = { uid: "NrYY8We8VDgBiEk98bbxvkyfq2N2", email: "abdoalk73@gmail.com" };
export const DEMO_MODE = true;

const ROW_TYPE_SET = new Set(["restaurant_order", "wallet_transaction", "user_wallet", "store_settlement", "wallet"]);
const DEMO_PROFILES = [
  { id: "demo_uid_1", name: "عضو 1", username: "demo1", phone: "0910000001", email: "", member_no: 1001 },
  { id: "demo_uid_2", name: "عضو 2", username: "demo2", phone: "0910000002", email: "", member_no: 1002 }
];

function chain(getRows) {
  const st = { filters: [], limit: 0 };
  const apply = () => {
    let rows = getRows();
    for (const f of st.filters) rows = rows.filter(f);
    if (st.limit > 0) rows = rows.slice(0, st.limit);
    return rows;
  };
  const o = {
    select() { return o; },
    in(field, vals) { st.filters.push(r => vals.includes(r[field])); return o; },
    eq(field, val) { st.filters.push(r => r[field] === val); return o; },
    order(field, opts) {
      const asc = opts && opts.ascending;
      st.sort = (a, b) => (asc ? 1 : -1) * ((Number(a[field]) || 0) - (Number(b[field]) || 0));
      return o;
    },
    limit(n) { st.limit = Number(n) || 0; return o; },
    or() { return o; },
    ilike() { return o; },
    insert(rows) {
      return Promise.resolve({ data: null, error: { message: "وضع المعاينة: الحفظ والتعديل معطّلان — هذه بيانات تجريبية للعرض فقط" } });
    },
    then(res, rej) {
      let rows = apply();
      if (st.sort) rows = rows.slice().sort(st.sort);
      return Promise.resolve({ data: rows, error: null }).then(res, rej);
    }
  };
  return o;
}

export const supabase = {
  from(table) {
    if (table === "stores") return chain(() => DEMO.stores || []);
    if (table === "profiles") {
      let q = "";
      const st = { limit: 5 };
      const o = {
        select() { return o; }, limit(n) { st.limit = n; return o; },
        or(str) { q = String(str || ""); return o; },
        eq() { return o; },
        then(res, rej) {
          const m = q.match(/ilike\.%([^%]+)%/);
          let rows = [];
          if (m) {
            const needle = m[1].replace(/[^0-9a-zA-Z\u0600-\u06FF]/g, "").toLowerCase();
            rows = DEMO_PROFILES.filter(p => [p.name, p.phone, p.username, String(p.member_no)].join(" ").toLowerCase().includes(needle));
          }
          return Promise.resolve({ data: rows.slice(0, st.limit), error: null }).then(res, rej);
        }
      };
      return o;
    }
    // feedback وما شابهها
    return chain(() => (DEMO.feedback || []).filter(r => ROW_TYPE_SET.has(r.type)));
  },
  rpc(name) {
    if (name === "admin_get_cards") return Promise.resolve({ data: DEMO.cardsRpc, error: null });
    return Promise.resolve({
      data: { ok: false, error: "وضع المعاينة: العمليات المالية معطّلة — هذه بيانات تجريبية للعرض فقط" },
      error: null
    });
  }
};

export const auth = {};
export const db = {};
export const doc = (_db, col, id) => ({ collectionName: col, id });
export const collection = (_db, col) => ({ collectionName: col });
export const getDoc = async () => ({ exists: () => true, data: () => ({ identifier: "demo" }) });
export const getDocs = async () => ({ docs: [], empty: true, size: 0, forEach() {} });
export const onAuthStateChanged = (_auth, cb) => { setTimeout(() => cb(OWNER), 40); return () => {}; };
export const signOut = async () => {};
export const GoogleAuthProvider = class {};
export const signInWithPopup = async () => { throw new Error("وضع المعاينة: تسجيل الدخول الحقيقي غير متاح هنا"); };
