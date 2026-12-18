/* ==========================================================================
   finance-backend.js — يختار مصدر البيانات للوحة المالية
   - الطبيعي: supabase-adapter (Supabase + Firebase Auth) على الموقع الحيّ
   - وضع المعاينة (اختياري): إذا تعذّر تحميل مكتبات الدخول (إنترنت محجوب /
     معاينة) وكانت ملفات وضع المعاينة موجودة، نستعملها للعرض فقط.
     إذا ما كانت موجودة، نرجع بخطأ بدل ما نوقّف الصفحة.
   ========================================================================== */
let real = null;
try {
  real = await import("./supabase-adapter.js?v=10");
} catch (e) {
  console.warn("finance: real backend unavailable", e);
  real = null;
}

export const FIN_DEMO = !real;

let be = real;
if (!be) {
  try {
    be = await import("./finance-demo-backend.js?v=1");
  } catch (e) {
    console.warn("finance: preview mode files not found", e);
    be = null;
  }
}

const missing = (name) => async () => { throw new Error("خدمة البيانات غير متاحة (" + name + ") — تحقق من الاتصال بالإنترنت"); };

if (!be) {
  const err = missing("backend");
  be = {
    supabase: {
      from() { return { select() { return this; }, in() { return this; }, eq() { return this; }, order() { return this; }, limit() { return this; }, or() { return this; }, ilike() { return this; }, insert() { return err(); }, then(a, b) { return Promise.reject(new Error("خدمة البيانات غير متاحة — تحقق من الاتصال")).then(a, b); } }; },
      rpc() { return err(); }
    },
    auth: {}, db: {},
    doc: (_d, col, id) => ({ collectionName: col, id }),
    collection: (_d, col) => ({ collectionName: col }),
    getDoc: async () => ({ exists: () => false, data: () => undefined }),
    getDocs: async () => ({ docs: [] }),
    onAuthStateChanged: (_a, cb) => { setTimeout(() => cb(null), 30); return () => {}; },
    signOut: async () => {},
    GoogleAuthProvider: class {},
    signInWithPopup: err
  };
}

export const supabase = be.supabase;
export const auth = be.auth;
export const db = be.db;
export const doc = be.doc;
export const collection = be.collection;
export const getDoc = be.getDoc;
export const getDocs = be.getDocs;
export const onAuthStateChanged = be.onAuthStateChanged;
export const signOut = be.signOut;
export const GoogleAuthProvider = be.GoogleAuthProvider;
export const signInWithPopup = be.signInWithPopup;
