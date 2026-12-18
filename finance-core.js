/**
 * finance-core.js — منطق لوحة «نظرة عامة مالية» (دوال نقية بلا اتصال بقاعدة البيانات)
 * تعتمد على نفس جداول الموقع: feedback (restaurant_order / wallet_transaction /
 * user_wallet / store_settlement / wallet) + RPC admin_get_cards + جدول stores.
 */

export const DEFAULT_COMMISSION_RATE = 5;
export const CANCELLED_CARD_UID = "burn_admin_cancelled";
export const DAY_MS = 24 * 60 * 60 * 1000;

export function round2(n) {
  const v = Number(n);
  if (!isFinite(v)) return 0;
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

export function parseJson(raw, fallback = null) {
  if (raw && typeof raw === "object") return raw;
  try {
    const v = JSON.parse(raw || "");
    return (v && typeof v === "object") ? v : fallback;
  } catch (e) {
    return fallback;
  }
}

export function maskUid(uid) {
  const s = String(uid || "");
  if (s.length <= 10) return s;
  return s.slice(0, 5) + "…" + s.slice(-4);
}

/* ------------------------------------------------------------------ */
/*  الأنواع والقواعد                                                    */
/* ------------------------------------------------------------------ */

export const TX_TYPES = {
  card_recharge: { label: "شحن كارت", tone: "sky", sign: 1 },
  order_payment: { label: "دفع طلب", tone: "navy", sign: -1 },
  order_refund: { label: "استرجاع طلب", tone: "green", sign: 1 },
  admin_credit: { label: "إيداع من الإدارة", tone: "green", sign: 1 },
  admin_debit: { label: "خصم من الإدارة", tone: "red", sign: -1 },
  transfer_in: { label: "تحويل وارد", tone: "sky", sign: 1 },
  transfer_out: { label: "تحويل صادر", tone: "amber", sign: -1 }
};

export function txLabel(type) {
  return (TX_TYPES[type] && TX_TYPES[type].label) || type || "حركة مالية";
}

export function txTone(type) {
  return (TX_TYPES[type] && TX_TYPES[type].tone) || "navy";
}

/** طلب مبيع فعلي (غير مرفوض ولا ملغي) */
export function isSaleOrder(o) {
  if (!o) return false;
  const st = String(o.status || "").toLowerCase();
  return st !== "rejected" && st !== "cancelled";
}

/** طلب مدفوع بالمحفظة ونهائي (يدخل في مستحقات المطعم) — نفس شرط الكود القديم */
export function isWalletOrderSettleable(o) {
  if (!o) return false;
  return o.paymentMethod === "wallet" && !!o.isPaid && isSaleOrder(o) && !o.isRefunded;
}

export function isRefundTx(t) {
  if (!t) return false;
  if (t.txType === "order_refund") return true;
  return t.txType === "admin_credit" && /استرجاع/.test(String(t.reason || ""));
}

export function isOrderDebitTx(t) {
  return !!t && t.txType === "order_payment";
}

export function isTransferTx(t) {
  return !!t && (t.txType === "transfer_in" || t.txType === "transfer_out" || /تحويل رصيد/.test(String(t.reason || "")));
}

export function cardStatus(c) {
  if (!c) return "unused";
  if (c.usedByUid === CANCELLED_CARD_UID) return "cancelled";
  if (c.isUsed) return "used";
  return "unused";
}

export function buildCardStats(cards) {
  const s = { total: 0, unused: 0, used: 0, cancelled: 0, unusedValue: 0, usedValue: 0, cancelledValue: 0, totalValue: 0 };
  (cards || []).forEach(c => {
    const st = cardStatus(c);
    const amt = Number(c.amount || 0);
    s.total++;
    s.totalValue = round2(s.totalValue + amt);
    s[st]++;
    s[st + "Value"] = round2(s[st + "Value"] + amt);
  });
  return s;
}

/* ------------------------------------------------------------------ */
/*  تطبيع صفوف feedback                                                 */
/* ------------------------------------------------------------------ */

export function normalizeFeedback(rows) {
  const out = { orders: [], txs: [], wallets: [], settlements: [], platform: null };
  (rows || []).forEach(r => {
    if (!r || !r.type) return;
    const created = Number(r.created_at || 0);
    const p = parseJson(r.message, null);
    if (!p) return;
    if (r.type === "restaurant_order") {
      if (!p.orderId && !p.orderNo && p.totalPrice == null) return;
      out.orders.push({
        ...p,
        _rowId: r.id,
        _created: Number(p.createdAt || created || 0)
      });
    } else if (r.type === "wallet_transaction") {
      out.txs.push({
        ...p,
        _rowId: r.id,
        _created: Number(created || p.timestamp || 0),
        _uName: r.user_name || p.userName || "—",
        _uPhone: r.user_phone || p.userPhone || ""
      });
    } else if (r.type === "user_wallet") {
      const uid = String(r.uid || String(r.id || "").replace(/^wallet_/, ""));
      out.wallets.push({
        uid,
        name: r.user_name || "عضو",
        phone: r.user_phone || "",
        balance: Number(p.balance || 0),
        updatedAt: Number(p.updatedAt || r.updated_at || created || 0),
        _rowId: r.id
      });
    } else if (r.type === "store_settlement") {
      if (!p.storeId) return;
      out.settlements.push({ ...p, _rowId: r.id, closedAt: Number(p.closedAt || created || 0) });
    } else if (r.type === "wallet" && (r.id === "wallet_platform" || r.uid === "platform")) {
      out.platform = { balance: Number(p.balance || 0), updatedAt: Number(p.updatedAt || created || 0) };
    }
  });
  out.orders.sort((a, b) => a._created - b._created);
  out.txs.sort((a, b) => b._created - a._created);
  out.wallets.sort((a, b) => b.balance - a.balance);
  out.settlements.sort((a, b) => b.closedAt - a.closedAt);
  return out;
}

/* ------------------------------------------------------------------ */
/*  بناء النموذج الكامل                                                 */
/* ------------------------------------------------------------------ */

export function normalizeCards(rawCards) {
  return (rawCards || []).map(c => ({
    code: String(c.code || ""),
    amount: Number(c.amount || 0),
    isUsed: !!c.isUsed,
    usedAt: Number(c.usedAt || 0),
    usedByUid: String(c.usedByUid || ""),
    usedByName: c.usedByName || "",
    usedByPhone: c.usedByPhone || "",
    batchId: c.batchId || "",
    createdAt: Number(c.createdAt || c._created || 0),
    _rowId: c._rowId || ""
  })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function buildModel({ feedbackRows = [], cards = [], stores = [], now = Date.now() } = {}) {
  const base = normalizeFeedback(feedbackRows);
  const { orders, txs, wallets, settlements, platform } = base;
  const cardsNorm = normalizeCards(cards);
  const storeRows = Array.isArray(stores) ? stores : [];

  const storeRateById = {};
  storeRows.forEach(s => {
    if (s && s.id && s.commission_rate != null && isFinite(Number(s.commission_rate))) {
      storeRateById[s.id] = Number(s.commission_rate);
    }
  });

  const txById = {};
  txs.forEach(t => { if (t && t.txId) txById[t.txId] = t; });

  const settlementsByStore = {};
  settlements.forEach(s => {
    if (!settlementsByStore[s.storeId]) settlementsByStore[s.storeId] = [];
    settlementsByStore[s.storeId].push(s);
  });
  Object.values(settlementsByStore).forEach(arr => arr.sort((a, b) => b.closedAt - a.closedAt));

  const rateFor = (storeId) => {
    const arr = settlementsByStore[storeId];
    if (arr && arr.length && arr[0].rate != null && isFinite(Number(arr[0].rate))) return Number(arr[0].rate);
    if (storeRateById[storeId] != null) return storeRateById[storeId];
    return DEFAULT_COMMISSION_RATE;
  };

  // تجميع مبيعات المحفظة لكل مطعم + المتبقي غير المسوّى
  const storeMap = {};
  orders.forEach(o => {
    if (!isWalletOrderSettleable(o)) return;
    const sid = o.storeId || "unknown";
    if (!storeMap[sid]) {
      const setRows = settlementsByStore[sid] || [];
      storeMap[sid] = {
        storeId: sid,
        storeName: o.storeName || "مطعم",
        storePhone: o.storePhone || "",
        countAll: 0,
        revenueAll: 0,
        countWeek: 0,
        revenueWeek: 0,
        countMonth: 0,
        revenueMonth: 0,
        remainingGross: 0,
        remainingCount: 0,
        lastOrderNo: "",
        rate: rateFor(sid),
        lastSettledAt: setRows.length ? Number(setRows[0].closedAt || 0) : 0,
        settlements: setRows
      };
    }
    const st = storeMap[sid];
    const amt = Number(o.totalPrice || 0);
    const t = Number(o._created || 0);
    st.countAll++;
    st.revenueAll += amt;
    if (t >= now - 7 * DAY_MS) { st.countWeek++; st.revenueWeek += amt; }
    if (t >= now - 30 * DAY_MS) { st.countMonth++; st.revenueMonth += amt; }
    if (t > st.lastSettledAt) {
      st.remainingGross += amt;
      st.remainingCount++;
      const ts = Number(o._created || 0);
      if (!st.lastOrderNo || ts >= (st._lastOrderTs || 0)) {
        st._lastOrderTs = ts;
        if (o.orderNo) st.lastOrderNo = String(o.orderNo);
      }
    }
  });

  const storeList = Object.values(storeMap).map(st => {
    const gross = round2(st.remainingGross);
    const commission = round2(gross * st.rate / 100);
    const net = round2(gross - commission);
    const settledCommission = round2((st.settlements || []).reduce((s, x) => s + Number(x.commission || 0), 0));
    const settledNet = round2((st.settlements || []).reduce((s, x) => s + Number(x.netPayout || 0), 0));
    const settledGross = round2((st.settlements || []).reduce((s, x) => s + Number(x.gross || 0), 0));
    return {
      ...st,
      revenueAll: round2(st.revenueAll),
      revenueWeek: round2(st.revenueWeek),
      revenueMonth: round2(st.revenueMonth),
      remainingGross: gross,
      remainingCommission: commission,
      remainingNet: net,
      settledCommission,
      settledNet,
      settledGross,
      lastSettledAt: st.lastSettledAt || 0
    };
  }).sort((a, b) => (b.remainingGross - a.remainingGross) || (b.revenueAll - a.revenueAll));

  const pendingStores = storeList.filter(s => s.remainingGross > 0);
  const commissionPending = round2(pendingStores.reduce((s, x) => s + x.remainingCommission, 0));
  const commissionSettled = round2(settlements.reduce((s, x) => s + Number(x.commission || 0), 0));
  const pendingNetTotal = round2(pendingStores.reduce((s, x) => s + x.remainingNet, 0));
  const pendingGrossTotal = round2(pendingStores.reduce((s, x) => s + x.remainingGross, 0));

  const walletTotal = round2(wallets.reduce((s, w) => s + (Number(w.balance) || 0), 0));
  const walletActiveCount = wallets.filter(w => (Number(w.balance) || 0) > 0.0001).length;
  const walletNegative = wallets.filter(w => (Number(w.balance) || 0) < 0);

  const saleOrders = orders.filter(isSaleOrder);
  const totalSales = round2(saleOrders.reduce((s, o) => s + Number(o.totalPrice || 0), 0));
  const walletSalesAll = round2(storeList.reduce((s, x) => s + x.revenueAll, 0));
  const cashSalesAll = round2(saleOrders.filter(o => o.paymentMethod !== "wallet").reduce((s, o) => s + Number(o.totalPrice || 0), 0));

  return {
    orders,
    txs,
    wallets,
    settlements,
    platform,
    cards: cardsNorm,
    stores: storeRows,
    txById,
    storeList,
    pendingStores,
    pendingNetTotal,
    pendingGrossTotal,
    commissionPending,
    commissionSettled,
    commissionTotal: round2(commissionPending + commissionSettled),
    walletTotal,
    walletActiveCount,
    walletNegative,
    totalSales,
    saleOrders,
    walletSalesAll,
    cashSalesAll,
    now
  };
}

/* ------------------------------------------------------------------ */
/*  السلاسل اليومية                                                     */
/* ------------------------------------------------------------------ */

export function dayStart(ts) {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function dayOffset(ts, offsetDays) {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offsetDays).getTime();
}

export function buildDailySeries(orders, days, now = Date.now()) {
  const n = Math.max(1, Math.min(60, parseInt(days, 10) || 14));
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const start = dayOffset(now, -i);
    const end = dayOffset(now, -i + 1);
    out.push({ start, end, total: 0, count: 0, wallet: 0, isToday: i === 0 });
  }
  if (!out.length) return out;
  const first = out[0].start;
  const last = out[out.length - 1].end;
  (orders || []).forEach(o => {
    if (!isSaleOrder(o)) return;
    const t = Number(o._created || o.createdAt || 0);
    if (t < first || t >= last) return;
    const idx = Math.floor((dayStart(t) - first) / DAY_MS);
    if (idx < 0 || idx >= out.length) return;
    const amt = Number(o.totalPrice || 0);
    out[idx].total += amt;
    out[idx].count++;
    if (o.paymentMethod === "wallet") out[idx].wallet += amt;
  });
  out.forEach(d => { d.total = round2(d.total); d.wallet = round2(d.wallet); });
  return out;
}

/* ------------------------------------------------------------------ */
/*  تحليل فترة محددة: مبيعات + مطابقة + تنبيهات                          */
/* ------------------------------------------------------------------ */

const ALERT_WEIGHT = { danger: 0, warn: 1, info: 2 };

export function computeRange(model, days = 14, now = Date.now()) {
  const n = Math.max(1, Math.min(60, parseInt(days, 10) || 14));
  const series = buildDailySeries(model.orders, n, now);
  const firstTs = series.length ? series[0].start : dayOffset(now, -(n - 1));
  const rangeEnd = dayOffset(now, 1);
  const prevStart = dayOffset(now, -(2 * n - 1));
  const inRange = (ts) => { const t = Number(ts || 0); return t >= firstTs && t < rangeEnd; };

  const saleInRange = (model.orders || []).filter(o => isSaleOrder(o) && inRange(o._created));
  const salesTotal = round2(saleInRange.reduce((s, o) => s + Number(o.totalPrice || 0), 0));
  const salesCount = saleInRange.length;
  const avgOrder = salesCount ? round2(salesTotal / salesCount) : 0;
  const prevSalesTotal = round2((model.orders || []).filter(o => isSaleOrder(o) && Number(o._created || 0) >= prevStart && Number(o._created || 0) < firstTs).reduce((s, o) => s + Number(o.totalPrice || 0), 0));
  const prevSalesCount = (model.orders || []).filter(o => isSaleOrder(o) && Number(o._created || 0) >= prevStart && Number(o._created || 0) < firstTs).length;

  const todayStart = dayStart(now);
  const todayOrders = (model.orders || []).filter(o => isSaleOrder(o) && Number(o._created || 0) >= todayStart && Number(o._created || 0) < rangeEnd);
  const todaySales = round2(todayOrders.reduce((s, o) => s + Number(o.totalPrice || 0), 0));

  const rangeTxs = (model.txs || []).filter(t => inRange(t._created));
  const rangeOrders = (model.orders || []).filter(o => inRange(o._created));
  const rangeCardsUsed = (model.cards || []).filter(c => cardStatus(c) === "used" && inRange(c.usedAt));

  /* ---------- 1) مطابقة مبيعات المحفظة مع القيود ---------- */
  const walletOrders = rangeOrders.filter(isWalletOrderSettleable);
  const walletOrdersTotal = round2(walletOrders.reduce((s, o) => s + Number(o.totalPrice || 0), 0));
  let walletLinkedTotal = 0;
  const ordersWithoutTx = [];
  walletOrders.forEach(o => {
    const tx = o.walletTxId ? model.txById[o.walletTxId] : null;
    if (tx) walletLinkedTotal += Math.abs(Number(tx.amount || 0));
    else ordersWithoutTx.push(o);
  });
  walletLinkedTotal = round2(walletLinkedTotal);

  /* ---------- 2) الاسترجاعات ---------- */
  const refundedOrders = rangeOrders.filter(o => o.isRefunded);
  const refundedTotal = round2(refundedOrders.reduce((s, o) => s + Number(o.refundedAmount != null ? o.refundedAmount : (o.paidAmount != null ? o.paidAmount : (o.totalPrice || 0))), 0));
  const refundTxTotal = round2(rangeTxs.filter(isRefundTx).reduce((s, t) => s + Math.abs(Number(t.amount || 0)), 0));

  /* ---------- 3) كروت الشحن ---------- */
  const rechargeTxs = rangeTxs.filter(t => t.txType === "card_recharge");
  const rechargeTotal = round2(rechargeTxs.reduce((s, t) => s + Math.abs(Number(t.amount || 0)), 0));
  const usedCardsValue = round2(rangeCardsUsed.reduce((s, c) => s + Number(c.amount || 0), 0));
  const rechargeCodes = {};
  (model.txs || []).forEach(t => {
    if (t.txType === "card_recharge" && t.meta && t.meta.cardCode) rechargeCodes[String(t.meta.cardCode)] = true;
  });
  const usedCardsWithoutTx = (model.cards || []).filter(c => cardStatus(c) === "used" && !rechargeCodes[c.code]);

  /* ---------- 4) التحويلات بين المستخدمين ---------- */
  const transfersIn = round2(rangeTxs.filter(t => t.txType === "transfer_in" || (t.txType === "admin_credit" && /استلام تحويل/.test(String(t.reason || "")))).reduce((s, t) => s + Math.abs(Number(t.amount || 0)), 0));
  const transfersOut = round2(rangeTxs.filter(t => t.txType === "transfer_out" || (t.txType === "admin_debit" && /تحويل رصيد إلى/.test(String(t.reason || "")))).reduce((s, t) => s + Math.abs(Number(t.amount || 0)), 0));

  /* ---------- 5) الإيداع والخصم اليدوي (للعلم) ---------- */
  const manualCredits = round2(rangeTxs.filter(t => t.txType === "admin_credit" && !isRefundTx(t) && !/استلام تحويل/.test(String(t.reason || ""))).reduce((s, t) => s + Math.abs(Number(t.amount || 0)), 0));
  const manualDebits = round2(rangeTxs.filter(t => t.txType === "admin_debit" && !isOrderDebitTx(t) && !isTransferTx(t)).reduce((s, t) => s + Math.abs(Number(t.amount || 0)), 0));

  const mkItem = (key, label, sub, aLabel, aValue, bLabel, bValue, opts = {}) => {
    const diff = opts.info ? 0 : round2(aValue - bValue);
    const ok = opts.info ? true : Math.abs(diff) < 0.011;
    return {
      key,
      label,
      sub,
      aLabel,
      aValue: round2(aValue),
      bLabel,
      bValue: round2(bValue),
      diff,
      status: opts.info ? "info" : (ok ? "ok" : "warn"),
      note: opts.note || ""
    };
  };

  const reconciliation = [
    mkItem(
      "wallet_orders",
      "مبيعات الطلبات بالمحفظة",
      "مقارنة قيمة الطلبات المكتملة بالمحفظة مع حركات الخصم المرتبطة بها",
      "الطلبات المكتملة", walletOrdersTotal,
      "القيود المرتبطة", walletLinkedTotal
    ),
    mkItem(
      "refunds",
      "استرجاعات الطلبات",
      "مقارنة الطلبات المسترجعة مع قيود الاسترجاع في السجل",
      "طلبات مسترجعة", refundedTotal,
      "قيود الاسترجاع", refundTxTotal
    ),
    mkItem(
      "cards",
      "شحن كروت الشحن",
      "مقارنة الكروت المستخدمة خلال الفترة مع حركات شحن الكروت",
      "كروت مستخدمة", usedCardsValue,
      "حركات الشحن", rechargeTotal
    ),
    mkItem(
      "transfers",
      "التحويلات بين المستخدمين",
      "مجموع التحويلات الصادرة يجب أن يساوي الواردة",
      "تحويلات صادرة", transfersOut,
      "تحويلات واردة", transfersIn
    ),
    mkItem(
      "manual",
      "الإيداع والخصم اليدوي",
      "حركات الإدارة المباشرة (بدون طرف مقابل في الدفتر)",
      "إيداع يدوي", manualCredits,
      "خصم يدوي", manualDebits,
      { info: true }
    )
  ];

  const reconWarnings = reconciliation.filter(r => r.status === "warn");
  const reconOverall = {
    ok: reconWarnings.length === 0,
    count: reconWarnings.length,
    diffAbs: round2(reconWarnings.reduce((s, r) => s + Math.abs(r.diff), 0))
  };

  /* ---------- التنبيهات ---------- */
  const alerts = [];
  if (ordersWithoutTx.length > 0) {
    alerts.push({
      level: "danger",
      view: "restaurants",
      title: "طلبات مدفوعة بدون قيد خصم",
      desc: `${ordersWithoutTx.length} طلب بالمحفظة خلال الفترة بلا حركة مالية مرتبطة`,
      amount: round2(ordersWithoutTx.reduce((s, o) => s + Number(o.totalPrice || 0), 0)),
      count: ordersWithoutTx.length
    });
  }
  if (model.walletNegative.length > 0) {
    alerts.push({
      level: "danger",
      view: "wallet",
      title: "محافظ برصيد سالب",
      desc: `${model.walletNegative.length} محفظة رصيدها أقل من صفر`,
      amount: round2(model.walletNegative.reduce((s, w) => s + Number(w.balance || 0), 0)),
      count: model.walletNegative.length
    });
  }
  const refundGap = round2(refundedTotal - refundTxTotal);
  if (Math.abs(refundGap) >= 0.011) {
    alerts.push({
      level: "warn",
      view: "wallet",
      title: refundGap > 0 ? "استرجاعات بدون قيد مقابل" : "قيود استرجاع بدون طلبات مسترجعة",
      desc: `فرق ${Math.abs(refundGap).toFixed(2)} د.ل خلال آخر ${n} يوم`,
      amount: Math.abs(refundGap),
      count: 1
    });
  }
  if (usedCardsWithoutTx.length > 0) {
    alerts.push({
      level: "warn",
      view: "cards",
      title: "كروت مستخدمة بدون حركة شحن",
      desc: `${usedCardsWithoutTx.length} كارت مستخدم بلا قيد شحن في السجل`,
      amount: round2(usedCardsWithoutTx.reduce((s, c) => s + Number(c.amount || 0), 0)),
      count: usedCardsWithoutTx.length
    });
  }
  if (model.pendingStores.length > 0) {
    alerts.push({
      level: "warn",
      view: "restaurants",
      title: "مستحقات مطاعم غير مسوّاة",
      desc: `${model.pendingStores.length} مطعم لديه مبيعات محفظة لم تُغلق`,
      amount: model.pendingNetTotal,
      count: model.pendingStores.length
    });
  }
  const transferGap = round2(transfersOut - transfersIn);
  if (Math.abs(transferGap) >= 0.011) {
    alerts.push({
      level: "warn",
      view: "wallet",
      title: "فرق في التحويلات بين المستخدمين",
      desc: `الصادر يزيد/يقل عن الوارد بمقدار ${Math.abs(transferGap).toFixed(2)} د.ل`,
      amount: Math.abs(transferGap),
      count: 1
    });
  }
  alerts.sort((a, b) => (ALERT_WEIGHT[a.level] ?? 9) - (ALERT_WEIGHT[b.level] ?? 9));

  const maxDay = series.reduce((m, d) => Math.max(m, d.total), 0);

  return {
    days: n,
    rangeStart: firstTs,
    rangeEnd,
    series,
    maxDay,
    salesTotal,
    salesCount,
    avgOrder,
    prevSalesTotal,
    prevSalesCount,
    todaySales,
    todayCount: todayOrders.length,
    walletOrdersTotal,
    walletLinkedTotal,
    walletOrdersCount: walletOrders.length,
    ordersWithoutTx,
    refundedTotal,
    refundTxTotal,
    rechargeTotal,
    usedCardsValue,
    transfersIn,
    transfersOut,
    manualCredits,
    manualDebits,
    reconciliation,
    reconOverall,
    alerts,
    rangeTxs,
    rangeOrders
  };
}

/* ------------------------------------------------------------------ */
/*  السجل المالي: فلترة                                                  */
/* ------------------------------------------------------------------ */

export function filterLedger(txs, { type = "all", q = "", storeId = "all", limit = 0 } = {}) {
  const query = String(q || "").trim().toLowerCase();
  let list = (txs || []).filter(t => {
    if (!t) return false;
    if (type !== "all") {
      if (type === "refund") { if (!isRefundTx(t)) return false; }
      else if (type === "manual") { if (!(t.txType === "admin_credit" || t.txType === "admin_debit")) return false; }
      else if (t.txType !== type) return false;
    }
    if (storeId !== "all") {
      const sid = (t.meta && t.meta.storeId) || t.storeId || "";
      if (sid !== storeId) return false;
    }
    if (query) {
      const hay = [t._uName, t.userName, t._uPhone, t.userPhone, t.txId, t.reason, t.txType, txLabel(t.txType)].join(" ").toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
  if (limit > 0) list = list.slice(0, limit);
  return list;
}

export function ledgerStats(txs) {
  const stats = { recharges: 0, orders: 0, refunds: 0, manualCredits: 0, manualDebits: 0, transfersIn: 0, transfersOut: 0, count: 0 };
  (txs || []).forEach(t => {
    const amt = Math.abs(Number(t.amount || 0));
    stats.count++;
    if (t.txType === "card_recharge") stats.recharges += amt;
    else if (isOrderDebitTx(t)) stats.orders += amt;
    else if (isRefundTx(t)) stats.refunds += amt;
    else if (t.txType === "admin_credit") { if (/استلام تحويل/.test(String(t.reason || ""))) stats.transfersIn += amt; else stats.manualCredits += amt; }
    else if (t.txType === "admin_debit") { if (/تحويل رصيد إلى/.test(String(t.reason || ""))) stats.transfersOut += amt; else stats.manualDebits += amt; }
    else if (t.txType === "transfer_in") stats.transfersIn += amt;
    else if (t.txType === "transfer_out") stats.transfersOut += amt;
  });
  Object.keys(stats).forEach(k => { if (k !== "count") stats[k] = round2(stats[k]); });
  return stats;
}

/* ------------------------------------------------------------------ */
/*  تنسيق                                                               */
/* ------------------------------------------------------------------ */

export function formatMoney(n, withCurrency = true) {
  const v = Number(n);
  const safe = isFinite(v) ? v : 0;
  const formatted = safe.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return withCurrency ? `${formatted} د.ل` : formatted;
}

export function formatInt(n) {
  const v = Number(n);
  return (isFinite(v) ? Math.round(v) : 0).toLocaleString("en-US");
}

export function formatCompact(n) {
  const v = Number(n) || 0;
  const abs = Math.abs(v);
  if (abs >= 1000000) return (v / 1000000).toFixed(1).replace(/\.0$/, "") + "M";
  if (abs >= 1000) return (v / 1000).toFixed(1).replace(/\.0$/, "") + "K";
  return String(Math.round(v));
}

export function formatDate(ts, opts = {}) {
  const t = Number(ts || 0);
  if (!t) return "—";
  try {
    return new Date(t).toLocaleDateString("ar-LY", { year: "numeric", month: "short", day: "numeric", ...opts });
  } catch (e) { return "—"; }
}

export function formatDateTime(ts) {
  const t = Number(ts || 0);
  if (!t) return "—";
  try {
    return new Date(t).toLocaleString("ar-LY", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch (e) { return "—"; }
}

export function formatTimeAgo(ts, now = Date.now()) {
  const t = Number(ts || 0);
  if (!t) return "—";
  const diff = Math.max(0, now - t);
  if (diff < 60000) return "قبل لحظات";
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `قبل ${mins} دقيقة`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `قبل ${hrs} ساعة`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `قبل ${days} يوم`;
  return formatDate(t);
}

export function weekdayShort(ts) {
  try {
    return new Date(ts).toLocaleDateString("ar-LY", { weekday: "short" });
  } catch (e) { return ""; }
}
