import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

export const SUPABASE_URL = "https://jtpfpqalibbwdbirzdnk.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_6N_kXZ3e5fB4XM7xKKfT-g_7AHN25Tp";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});
window.supabase = supabase;

const TABLE_MAP = {
  posts: "posts",
  stores: "stores",
  profiles: "profiles",
  phones: "phones",
  usernames: "usernames",
  userLimits: "user_limits",
  user_limits: "user_limits",
  reports: "reports",
  feedback: "feedback",
  admins: "feedback",
  counters: "counters",
  ratings: "ratings",
  storeRatings: "store_ratings",
  store_ratings: "store_ratings",
  app_notifications: "app_notifications",
  settings: "settings",
  userPoints: "user_points",
  user_points: "user_points",
  userRedemptions: "user_redemptions",
  user_redemptions: "user_redemptions",
  user_follows: "user_follows"
};

function getTableName(col) {
  return TABLE_MAP[col] || col;
}

function toSnake(str) {
  if (str === "memberNo") return "member_no";
  if (str === "storeLimit") return "store_limit";
  if (str === "videoUrl") return "video_url";
  if (str === "videoPlacement") return "video_placement";
  if (str === "priceType") return "price_type";
  if (str === "originalPrice") return "original_price";
  if (str === "subCategory") return "sub_category";
  if (str === "imageUrl") return "image_url";
  if (str === "adType") return "ad_type";
  if (str === "rejectReason") return "reject_reason";
  if (str === "whatsappClicks") return "whatsapp_clicks";
  if (str === "favoritesCount") return "favorites_count";
  if (str === "featuredUntil") return "featured_until";
  if (str === "featuredPlan") return "featured_plan";
  if (str === "soldAt") return "sold_at";
  if (str === "createdAt") return "created_at";
  if (str === "expiresAt") return "expires_at";
  if (str === "termsAcceptedAt") return "terms_accepted_at";
  if (str === "storeId") return "store_id";
  if (str === "storeName") return "store_name";
  if (str === "storeCategory") return "store_category";
  if (str === "sellerName") return "seller_name";
  if (str === "sellerUsername") return "seller_username";
  if (str === "sellerMemberNo") return "seller_member_no";
  if (str === "wasEdited") return "was_edited";
  if (str === "editedAt") return "edited_at";
  if (str === "ownerUid") return "owner_uid";
  if (str === "ownerUsername") return "owner_username";
  if (str === "ownerMemberNo") return "owner_member_no";
  if (str === "ownerEmail") return "owner_email";
  if (str === "receiptPhone") return "receipt_phone";
  if (str === "workingHours") return "working_hours";
  if (str === "deliveryCompany") return "delivery_company";
  if (str === "bankInfo") return "bank_info";
  if (str === "approvedAt") return "approved_at";
  if (str === "phoneEditsCount") return "phone_edits_count";
  if (str === "localPhone") return "local_phone";
  if (str === "linkedAt") return "linked_at";
  if (str === "updatedAt") return "updated_at";
  if (str === "postId") return "post_id";
  if (str === "postTitle") return "post_title";
  if (str === "reporterUid") return "reporter_uid";
  if (str === "reporterName") return "reporter_name";
  if (str === "userName") return "user_name";
  if (str === "userPhone") return "user_phone";
  if (str === "lastNumber") return "last_number";
  return str.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
}

function toCamel(str) {
  if (str === "member_no") return "memberNo";
  if (str === "store_limit") return "storeLimit";
  if (str === "video_url") return "videoUrl";
  if (str === "video_placement") return "videoPlacement";
  if (str === "price_type") return "priceType";
  if (str === "original_price") return "originalPrice";
  if (str === "sub_category") return "subCategory";
  if (str === "image_url") return "imageUrl";
  if (str === "ad_type") return "adType";
  if (str === "reject_reason") return "rejectReason";
  if (str === "whatsapp_clicks") return "whatsappClicks";
  if (str === "favorites_count") return "favoritesCount";
  if (str === "featured_until") return "featuredUntil";
  if (str === "featured_plan") return "featuredPlan";
  if (str === "sold_at") return "soldAt";
  if (str === "created_at") return "createdAt";
  if (str === "expires_at") return "expiresAt";
  if (str === "terms_accepted_at") return "termsAcceptedAt";
  if (str === "store_id") return "storeId";
  if (str === "store_name") return "storeName";
  if (str === "store_category") return "storeCategory";
  if (str === "seller_name") return "sellerName";
  if (str === "seller_username") return "sellerUsername";
  if (str === "seller_member_no") return "sellerMemberNo";
  if (str === "was_edited") return "wasEdited";
  if (str === "edited_at") return "editedAt";
  if (str === "owner_uid") return "ownerUid";
  if (str === "owner_username") return "ownerUsername";
  if (str === "owner_member_no") return "ownerMemberNo";
  if (str === "owner_email") return "ownerEmail";
  if (str === "receipt_phone") return "receiptPhone";
  if (str === "working_hours") return "workingHours";
  if (str === "delivery_company") return "deliveryCompany";
  if (str === "bank_info") return "bankInfo";
  if (str === "approved_at") return "approvedAt";
  if (str === "phone_edits_count") return "phoneEditsCount";
  if (str === "local_phone") return "localPhone";
  if (str === "linked_at") return "linkedAt";
  if (str === "updated_at") return "updatedAt";
  if (str === "post_id") return "postId";
  if (str === "post_title") return "postTitle";
  if (str === "reporter_uid") return "reporterUid";
  if (str === "reporter_name") return "reporterName";
  if (str === "user_name") return "userName";
  if (str === "user_phone") return "userPhone";
  if (str === "last_number") return "lastNumber";
  return str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
}

export function objectToDb(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return obj;
  const res = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (k.startsWith("specs.")) {
      const subKey = toSnake(k.slice(6));
      if (!res.specs || typeof res.specs !== "object") {
        res.specs = (obj.specs && typeof obj.specs === "object") ? { ...obj.specs } : {};
      }
      if (v === null || v === undefined) {
        delete res.specs[subKey];
      } else {
        res.specs[subKey] = v;
      }
      continue;
    }
    const dbKey = toSnake(k);
    res[dbKey] = v;
  }
  return res;
}

export function objectFromDb(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return obj;
  const res = {};
  for (const [k, v] of Object.entries(obj)) {
    const appKey = toCamel(k);
    res[appKey] = v;
  }
  if (res.images && typeof res.images === "string") {
    if (res.images.startsWith("http")) {
      res.images = [res.images];
    } else {
      try {
        const parsed = JSON.parse(res.images);
        res.images = Array.isArray(parsed) ? parsed : [parsed];
      } catch(e) {
        res.images = [];
      }
    }
  }
  if (!Array.isArray(res.images)) {
    if (typeof res.images === "string" && res.images.startsWith("http")) {
      res.images = [res.images];
    } else {
      res.images = [];
    }
  }
  if ((!res.imageUrl || res.imageUrl.length < 5) && res.images.length > 0) {
    res.imageUrl = res.images[0];
  }
  if (res.images.length === 0 && res.imageUrl && res.imageUrl.startsWith("http")) {
    res.images = [res.imageUrl];
  }
  if (res.keywords && typeof res.keywords === "string") {
    try { res.keywords = JSON.parse(res.keywords); } catch(e){ res.keywords = []; }
  }
  if (!res.keywords) res.keywords = [];
  if (res.helpers && typeof res.helpers === "string") {
    try { res.helpers = JSON.parse(res.helpers); } catch(e){ res.helpers = []; }
  }
  if (res.originalData && typeof res.originalData === "string") {
    try { res.originalData = JSON.parse(res.originalData); } catch(e){}
  }
  if (res.specs && typeof res.specs === "string") {
    try { res.specs = JSON.parse(res.specs); } catch(e){ res.specs = {}; }
  }
  if (!res.specs && res.originalData && res.originalData.specs) {
    res.specs = res.originalData.specs;
  }
  if (!res.videoUrl && res.specs && typeof res.specs === "object" && res.specs.video_url) {
    res.videoUrl = res.specs.video_url;
  }
  if (!res.videoPlacement && res.specs && typeof res.specs === "object" && res.specs.video_placement) {
    res.videoPlacement = res.specs.video_placement;
  }
  if (res.price != null) res.price = Number(res.price);
  if (res.originalPrice != null) res.originalPrice = Number(res.originalPrice);
  if (res.views != null) res.views = Number(res.views);
  if (res.whatsappClicks != null) res.whatsappClicks = Number(res.whatsappClicks);
  if (res.favoritesCount != null) res.favoritesCount = Number(res.favoritesCount);
  if (res.createdAt != null) res.createdAt = Number(res.createdAt);
  if (res.expiresAt != null) res.expiresAt = Number(res.expiresAt);
  if (res.featuredUntil != null) res.featuredUntil = Number(res.featuredUntil);
  if (res.soldAt != null) res.soldAt = Number(res.soldAt);
  if (res.memberNo != null) res.memberNo = Number(res.memberNo);
  if (res.lastNumber != null) res.lastNumber = Number(res.lastNumber);
  return res;
}

function makeDocSnap(id, data) {
  const exists = !!data;
  return {
    id,
    exists: () => exists,
    data: () => (exists ? { ...data } : undefined)
  };
}

function makeQuerySnap(docsArray) {
  return {
    docs: docsArray,
    empty: docsArray.length === 0,
    size: docsArray.length,
    forEach: (cb) => docsArray.forEach(cb),
    docChanges: () => docsArray.map(doc => ({ type: "added", doc }))
  };
}

export class DocRef {
  constructor(collectionName, id) {
    this.collectionName = collectionName;
    this.id = String(id || "");
    this.table = getTableName(collectionName);
    this.customFields = null;
  }
}

export class CollectionRef {
  constructor(collectionName) {
    this.collectionName = collectionName;
    this.table = getTableName(collectionName);
    this.defaultFilter = null;
  }
}

export function doc(dbInstance, ...paths) {
  if (paths.length === 1) {
    return new DocRef(paths[0], "doc_" + Date.now() + "_" + Math.random().toString(36).substr(2, 7));
  }
  if (paths.length === 2 && paths[0] === "admins") {
    const cleanId = String(paths[1] || "").toLowerCase().trim();
    const ref = new DocRef("admins", cleanId);
    ref.table = "feedback";
    ref.adminDocId = "admin_" + cleanId;
    return ref;
  }
  if (paths.length === 2) {
    return new DocRef(paths[0], paths[1] || ("doc_" + Date.now() + "_" + Math.random().toString(36).substr(2, 7)));
  }
  if (paths.length >= 4 && paths[2] === "following") {
    const followerUid = paths[1];
    const sellerUid = paths[3];
    const ref = new DocRef("user_follows", `${followerUid}_${sellerUid}`);
    ref.customFields = { follower_uid: followerUid, seller_uid: sellerUid };
    return ref;
  }
  if (paths.length >= 4 && paths[2] === "followers") {
    const sellerUid = paths[1];
    const followerUid = paths[3];
    const ref = new DocRef("user_follows", `${followerUid}_${sellerUid}`);
    ref.customFields = { follower_uid: followerUid, seller_uid: sellerUid };
    return ref;
  }
  return new DocRef(paths[paths.length - 2], paths[paths.length - 1]);
}

export function collection(dbInstance, ...paths) {
  if (paths.length <= 1) {
    if (paths[0] === "admins") {
      const col = new CollectionRef("admins");
      col.table = "feedback";
      col.defaultFilter = { key: "type", op: "==", val: "admin" };
      return col;
    }
    return new CollectionRef(paths[0] || "");
  }
  if (paths.length >= 1 && paths[paths.length - 1] === "admins") {
    const col = new CollectionRef("admins");
    col.table = "feedback";
    col.defaultFilter = { key: "type", op: "==", val: "admin" };
    return col;
  }
  if (paths.length >= 3 && paths[2] === "following") {
    const col = new CollectionRef("user_follows");
    col.defaultFilter = { key: "follower_uid", op: "==", val: paths[1] };
    return col;
  }
  if (paths.length >= 3 && paths[2] === "followers") {
    const col = new CollectionRef("user_follows");
    col.defaultFilter = { key: "seller_uid", op: "==", val: paths[1] };
    return col;
  }
  return new CollectionRef(paths[paths.length - 1]);
}

export class QueryBuilder {
  constructor(target) {
    if (target instanceof CollectionRef) {
      this.collectionName = target.collectionName;
      this.table = target.table;
    } else if (target instanceof QueryBuilder) {
      this.collectionName = target.collectionName;
      this.table = target.table;
      this.filters = [...target.filters];
      this.orderBys = [...target.orderBys];
      this.limitVal = target.limitVal;
    }
    this.filters = this.filters || [];
    this.orderBys = this.orderBys || [];
    this.limitVal = this.limitVal || null;
  }
}

export function query(target, ...operations) {
  const qb = new QueryBuilder(target);
  for (const op of operations) {
    if (!op) continue;
    if (op.type === "where") qb.filters.push(op);
    else if (op.type === "orderBy") qb.orderBys.push(op);
    else if (op.type === "limit") qb.limitVal = op.value;
  }
  return qb;
}

export function where(field, op, value) {
  return { type: "where", field: toSnake(field), op, value };
}

export function orderBy(field, direction = "asc") {
  return { type: "orderBy", field: toSnake(field), ascending: String(direction).toLowerCase() !== "desc" };
}

export function limit(n) {
  return { type: "limit", value: n };
}

export function startAfter(docSnap) {
  return { type: "startAfter", doc: docSnap };
}

export async function getDoc(docRef) {
  if (!docRef || !docRef.id) return makeDocSnap("", null);
  if (docRef.collectionName === "admins" || docRef.adminDocId) {
    const rawId = String(docRef.id || "").trim();
    const isEmail = rawId.includes("@");
    const cleanId = isEmail ? rawId.toLowerCase() : rawId.replace(/[^0-9]/g, "");
    const adminId = docRef.adminDocId || ("admin_" + cleanId);
    try {
      let { data, error } = await supabase.from("feedback").select("*").eq("id", adminId).maybeSingle();
      if (!data && !isEmail && cleanId.length >= 8) {
        const last8 = cleanId.slice(-8);
        const { data: byPhone } = await supabase.from("feedback").select("*").eq("type", "admin").ilike("message", `%${last8}%`).limit(1);
        if (byPhone && byPhone.length > 0) data = byPhone[0];
      }
      if (error || !data) return makeDocSnap(docRef.id, null);
      let parsed = {};
      if (typeof data.message === "string" && data.message.startsWith("{")) {
        try { parsed = JSON.parse(data.message); } catch(e){}
      }
      return makeDocSnap(docRef.id, {
        id: docRef.id,
        identifier: parsed.identifier || cleanId,
        email: parsed.email || (isEmail ? cleanId : ""),
        phone: parsed.phone || (!isEmail ? cleanId : ""),
        ...parsed
      });
    } catch (err) {
      return makeDocSnap(docRef.id, null);
    }
  }
  const table = docRef.table;
  try {
    let req = supabase.from(table).select("*");
    if (table === "phones") req = req.eq("phone", docRef.id);
    else if (table === "usernames") req = req.eq("username", docRef.id);
    else if (table === "user_limits") req = req.eq("uid", docRef.id);
    else req = req.eq("id", docRef.id);

    const { data, error } = await req.maybeSingle();
    if (error || !data) return makeDocSnap(docRef.id, null);
    return makeDocSnap(docRef.id, objectFromDb(data));
  } catch (err) {
    return makeDocSnap(docRef.id, null);
  }
}

export async function getDocs(target) {
  if (target && (target.collectionName === "admins" || (target.defaultFilter && target.defaultFilter.val === "admin"))) {
    try {
      const { data, error } = await supabase.from("feedback").select("*").eq("type", "admin");
      if (error || !data) return makeQuerySnap([]);
      const docs = data.map(item => {
        let parsed = {};
        if (typeof item.message === "string" && item.message.startsWith("{")) {
          try { parsed = JSON.parse(item.message); } catch(e){}
        }
        const cleanId = parsed.identifier || (item.id || "").replace(/^admin_/, "") || item.user_name || item.uid;
        return makeDocSnap(cleanId, {
          id: cleanId,
          identifier: cleanId,
          type: parsed.type || (cleanId.includes("@") ? "email" : "phone"),
          email: parsed.email || (cleanId.includes("@") ? cleanId : ""),
          phone: parsed.phone || (!cleanId.includes("@") ? cleanId : ""),
          display: parsed.display || cleanId,
          addedAt: parsed.addedAt || item.created_at,
          addedBy: parsed.addedBy || "",
          ...parsed
        });
      });
      return makeQuerySnap(docs);
    } catch (e) {
      return makeQuerySnap([]);
    }
  }
  let table = "";
  let filters = [];
  let orderBys = [];
  let limitVal = null;

  if (target instanceof CollectionRef) {
    table = target.table;
    if (target.defaultFilter) {
      filters.push({ type: "where", field: target.defaultFilter.key, op: target.defaultFilter.op, value: target.defaultFilter.val });
    }
  } else if (target instanceof QueryBuilder) {
    table = target.table;
    filters = target.filters;
    orderBys = target.orderBys;
    limitVal = target.limitVal;
  } else {
    return makeQuerySnap([]);
  }

  try {
    let req = supabase.from(table).select("*");

    for (const f of filters) {
      const dbField = toSnake(f.field);
      if (f.op === "==") req = req.eq(dbField, f.value);
      else if (f.op === "!=") req = req.neq(dbField, f.value);
      else if (f.op === ">") req = req.gt(dbField, f.value);
      else if (f.op === ">=") req = req.gte(dbField, f.value);
      else if (f.op === "<") req = req.lt(dbField, f.value);
      else if (f.op === "<=") req = req.lte(dbField, f.value);
      else if (f.op === "array-contains") req = req.contains(dbField, [f.value]);
    }

    for (const o of orderBys) {
      req = req.order(toSnake(o.field), { ascending: o.ascending });
    }

    if (limitVal) {
      req = req.limit(limitVal);
    }

    const { data, error } = await req;
    if (error || !data) return makeQuerySnap([]);

    const docs = data.map(item => {
      let id = item.id || item.phone || item.username || item.uid;
      if (table === "user_follows" && target && target.defaultFilter) {
        if (target.defaultFilter.key === "follower_uid") id = item.seller_uid || id;
        else if (target.defaultFilter.key === "seller_uid") id = item.follower_uid || id;
      }
      return makeDocSnap(id, objectFromDb(item));
    });
    return makeQuerySnap(docs);
  } catch (err) {
    return makeQuerySnap([]);
  }
}

function extractMissingColumn(msg) {
  if (!msg) return null;
  let m = msg.match(/Could not find the '([^']+)' column/i);
  if (m) return m[1];
  m = msg.match(/column (?:[a-zA-Z0-9_]+\.)?"?([a-zA-Z0-9_]+)"? does not exist/i);
  if (m) return m[1];
  m = msg.match(/column "([^"]+)" of relation "[^"]+" does not exist/i);
  if (m) return m[1];
  return null;
}

export async function setDoc(docRef, data, options = {}) {
  if (docRef.collectionName === "admins" || docRef.adminDocId) {
    const rawId = String(docRef.id || (data && (data.email || data.phone || data.identifier)) || "").trim();
    const isEmail = rawId.includes("@");
    const cleanId = isEmail ? rawId.toLowerCase() : rawId.replace(/[^0-9]/g, "");
    const adminId = docRef.adminDocId || ("admin_" + cleanId);
    const phoneLast8 = !isEmail && cleanId.length >= 8 ? cleanId.slice(-8) : "";
    const payload = {
      id: adminId,
      type: "admin",
      uid: cleanId,
      user_name: (data && data.display) || cleanId,
      user_phone: isEmail ? null : cleanId,
      created_at: (data && data.addedAt) || Date.now(),
      updated_at: Date.now(),
      message: JSON.stringify({
        identifier: cleanId,
        display: (data && data.display) || cleanId,
        type: isEmail ? "email" : "phone",
        email: isEmail ? cleanId : "",
        phone: isEmail ? "" : cleanId,
        phoneLast8: phoneLast8,
        addedAt: (data && data.addedAt) || Date.now(),
        addedBy: (data && data.addedBy) || ""
      })
    };
    const { error } = await supabase.from("feedback").upsert(payload);
    if (error) throw new Error(error.message);
    return true;
  }
  const row = objectToDb(data);
  const table = docRef.table;

  if (table === "phones") row.phone = docRef.id;
  else if (table === "usernames") row.username = docRef.id;
  else if (table === "user_limits") row.uid = docRef.id;
  else row.id = docRef.id;

  if (docRef.customFields) {
    Object.assign(row, docRef.customFields);
  }

  let payload = { ...row };
  for (let attempt = 0; attempt < 15; attempt++) {
    const { error } = await supabase.from(table).upsert(payload);
    if (!error) return true;
    const missingCol = extractMissingColumn(error.message);
    if (missingCol && missingCol in payload) {
      if (missingCol === "video_url" || missingCol === "video_placement") {
        let sp = payload.specs || {};
        if (typeof sp === "string") {
          try { sp = JSON.parse(sp); } catch(e){ sp = {}; }
        }
        if (payload[missingCol] == null) {
          delete sp[missingCol];
        } else {
          sp[missingCol] = payload[missingCol];
        }
        payload.specs = sp;
      }
      delete payload[missingCol];
      continue;
    }
    throw new Error(error.message);
  }
  return true;
}

export async function addDoc(colRef, data) {
  const row = objectToDb(data);
  const table = colRef.table;
  const newId = row.id || ("doc_" + Date.now() + "_" + Math.random().toString(36).substr(2, 7));
  row.id = newId;

  let payload = { ...row };
  for (let attempt = 0; attempt < 15; attempt++) {
    const { error } = await supabase.from(table).insert(payload);
    if (!error) return new DocRef(colRef.collectionName, newId);
    const missingCol = extractMissingColumn(error.message);
    if (missingCol && missingCol in payload) {
      if (missingCol === "video_url" || missingCol === "video_placement") {
        let sp = payload.specs || {};
        if (typeof sp === "string") {
          try { sp = JSON.parse(sp); } catch(e){ sp = {}; }
        }
        if (payload[missingCol] == null) {
          delete sp[missingCol];
        } else {
          sp[missingCol] = payload[missingCol];
        }
        payload.specs = sp;
      }
      delete payload[missingCol];
      continue;
    }
    throw new Error(error.message);
  }
  return new DocRef(colRef.collectionName, newId);
}

export async function updateDoc(docRef, data) {
  const row = objectToDb(data);
  const table = docRef.table;

  // Handle increment fields:
  for (const [k, v] of Object.entries(row)) {
    if (v && v.__type === "increment") {
      const { data: cur } = await supabase.from(table).select(k).eq("id", docRef.id).maybeSingle();
      const curVal = cur && cur[k] != null ? Number(cur[k]) : 0;
      row[k] = curVal + v.value;
    }
  }

  let payload = { ...row };
  for (let attempt = 0; attempt < 15; attempt++) {
    let req = supabase.from(table).update(payload);
    if (table === "phones") req = req.eq("phone", docRef.id);
    else if (table === "usernames") req = req.eq("username", docRef.id);
    else if (table === "user_limits") req = req.eq("uid", docRef.id);
    else req = req.eq("id", docRef.id);

    const { error } = await req;
    if (!error) return true;

    const missingCol = extractMissingColumn(error.message);
    if (missingCol && missingCol in payload) {
      if (missingCol === "video_url" || missingCol === "video_placement") {
        let sp = payload.specs || {};
        if (typeof sp === "string") {
          try { sp = JSON.parse(sp); } catch(e){ sp = {}; }
        }
        if (payload[missingCol] == null) {
          delete sp[missingCol];
        } else {
          sp[missingCol] = payload[missingCol];
        }
        payload.specs = sp;
      }
      delete payload[missingCol];
      continue;
    }
    throw new Error(error.message);
  }
  return true;
}

export async function deleteDoc(docRef) {
  if (docRef.collectionName === "admins" || docRef.adminDocId) {
    const rawId = String(docRef.id || "").trim();
    const isEmail = rawId.includes("@");
    const cleanId = isEmail ? rawId.toLowerCase() : rawId.replace(/[^0-9]/g, "");
    const adminId = docRef.adminDocId || ("admin_" + cleanId);
    let { error } = await supabase.from("feedback").delete().eq("id", adminId);
    if (!isEmail && cleanId.length >= 8) {
      const last8 = cleanId.slice(-8);
      try {
        await supabase.from("feedback").delete().eq("type", "admin").ilike("message", `%${last8}%`);
      } catch(e){}
    }
    if (error) throw new Error(error.message);
    return true;
  }
  const table = docRef.table;
  let req = supabase.from(table).delete();
  if (table === "phones") req = req.eq("phone", docRef.id);
  else if (table === "usernames") req = req.eq("username", docRef.id);
  else if (table === "user_limits") req = req.eq("uid", docRef.id);
  else req = req.eq("id", docRef.id);

  const { error } = await req;
  if (error) throw new Error(error.message);
  return true;
}

export function onSnapshot(target, onNext, onError) {
  const isDoc = target instanceof DocRef;
  const table = isDoc ? target.table : (target instanceof CollectionRef ? target.table : target.table);

  const doFetch = async () => {
    try {
      if (isDoc) {
        const snap = await getDoc(target);
        onNext(snap);
      } else {
        const snap = await getDocs(target);
        onNext(snap);
      }
    } catch (e) {
      if (onError) onError(e);
    }
  };

  doFetch();

  const channelName = "rt_" + table + "_" + Math.random().toString(36).substr(2, 6);
  const channel = supabase
    .channel(channelName)
    .on("postgres_changes", { event: "*", schema: "public", table }, () => {
      doFetch();
    })
    .subscribe();

  return () => {
    try { supabase.removeChannel(channel); } catch(e){}
  };
}

export function increment(n) {
  return { __type: "increment", value: n };
}

export async function runTransaction(dbInstance, updateFunction) {
  const transaction = {
    get: async (ref) => await getDoc(ref),
    set: async (ref, data) => await setDoc(ref, data),
    update: async (ref, data) => await updateDoc(ref, data),
    delete: async (ref) => await deleteDoc(ref)
  };
  return await updateFunction(transaction);
}

import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/12.8.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signOut,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updatePassword
} from "https://www.gstatic.com/firebasejs/12.8.0/firebase-auth.js";
import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend
} from "https://www.gstatic.com/firebasejs/12.8.0/firebase-ai.js";

const firebaseConfig = {
  apiKey: "AIzaSyBuhnSrkn6jXcCxUnbL-o14gd5pS9wRmnY",
  authDomain: "tasawuq-now-eb955.firebaseapp.com",
  projectId: "tasawuq-now-eb955",
  storageBucket: "tasawuq-now-eb955.firebasestorage.app",
  messagingSenderId: "786110830242",
  appId: "1:786110830242:web:15a4752cd9b5db3f0129fb"
};

const fbApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(fbApp);
export { onAuthStateChanged, signOut, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, updatePassword };

let aiInstance = null;
try {
  aiInstance = getAI(fbApp, { backend: new GoogleAIBackend() });
} catch(e) {
  console.warn("AI init warning:", e);
}
export const ai = aiInstance;
export { getGenerativeModel };

export const db = {};

/* ============================================================================
   بوابة الأمان للمحفظة (2026-12-18)
   الدوال المالية الحساسة لم تعد تُستدعى مباشرة من المتصفح بمفتاح anon.
   نوجّهها إلى بوابة wallet_api_start / wallet_api_finish في قاعدة البيانات
   (تتحقق من توكن Firebase عبر pg_net وتنفّذ العملية بهوية المستخدم الحقيقية).
   إذا لم تكن البوابة مثبتة بعد، نجرب Edge Function wallet-api (إن وُجدت)،
   وإلا نرجع للنداء القديم مباشرة. أي استدعاء قديم في app.js/admin.html/finance.js
   يبقى كما هو بدون تغيير.
   ============================================================================ */
const WALLET_SECURE_RPCS = new Set([
  "admin_deposit_wallet", "admin_get_cards", "admin_generate_cards",
  "redeem_wallet_card", "user_transfer_wallet", "user_pay_order", "user_refund_order",
  "user_promote_post", "admin_set_featured",
  "admin_monitor_list", "admin_monitor_ack"
]);
const _origSupabaseRpc = supabase.rpc.bind(supabase);
let _walletGatewaySqlMissing = false;
let _walletEdgeMissing = false;
async function _walletIdToken() {
  try {
    const u = auth.currentUser;
    if (u && typeof u.getIdToken === "function") return (await u.getIdToken()) || "";
  } catch (e) {}
  return "";
}
supabase.rpc = async function (fn, args, opts) {
  if (!WALLET_SECURE_RPCS.has(fn)) return _origSupabaseRpc(fn, args, opts);
  const idToken = await _walletIdToken();

  // 1) بوابة SQL (wallet_api_start / wallet_api_finish) — لا تحتاج Edge Functions
  if (!_walletGatewaySqlMissing) {
    try {
      const st = await _origSupabaseRpc("wallet_api_start", { p_fn: fn, p_args: args || {}, p_id_token: idToken });
      if (st && st.error && (st.error.code === "PGRST202" || String(st.error.message || "").includes("wallet_api_start"))) {
        _walletGatewaySqlMissing = true;
      } else {
        if (st && !st.error && st.data && st.data.reqId) {
          const reqId = st.data.reqId;
          for (let i = 0; i < 24; i++) {
            await new Promise((r) => setTimeout(r, 300));
            const fin = await _origSupabaseRpc("wallet_api_finish", { p_req: reqId });
            if (fin && fin.error) {
              return { data: null, error: { message: fin.error.message || "تعذر التحقق من الجلسة" } };
            }
            if (fin && fin.data && fin.data.done) {
              return { data: fin.data.result || { ok: false, error: "استجابة غير متوقعة" }, error: null };
            }
          }
          return { data: { ok: false, error: "انتهت مهلة التحقق — تحقق من الإنترنت وحاول مرة أخرى" }, error: null };
        }
        if (st && !st.error && st.data && st.data.ok === false && st.data.error) {
          return { data: null, error: { message: st.data.error } };
        }
      }
    } catch (e) {}
  }

  // 2) Edge Function wallet-api (اختياري — إن كانت منشورة)
  if (!_walletEdgeMissing) {
    try {
      const res = await fetch(SUPABASE_URL + "/functions/v1/wallet-api", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: SUPABASE_ANON_KEY,
          Authorization: "Bearer " + SUPABASE_ANON_KEY
        },
        body: JSON.stringify({ fn: fn, args: args || {}, idToken: idToken })
      });
      if (res.status === 404) {
        _walletEdgeMissing = true;
      } else {
        let data = null;
        try { data = await res.json(); } catch (e) {}
        if (!res.ok) {
          return { data: null, error: { message: (data && (data.error || data.message)) || ("HTTP " + res.status) } };
        }
        return { data: data, error: null };
      }
    } catch (e) {}
  }

  // 3) المسار القديم (يعمل فقط إذا كانت صلاحيات anon مرجّعة)
  return _origSupabaseRpc(fn, args, opts);
};
