/**
 * 🤖 بوت واتساب للتحقق وإرسال كود OTP لتطبيق "تسوق الآن"
 * يعمل بمكتبة Baileys v7 الحديثة (محدثة تلقائياً لآخر بروتوكول واتساب ويب)
 * 🔒 محمي بمفتاح سري (Secret Key) ونظام منع السبام (Rate Limiting)
 * ⚡ مزود بنظام Keep-Alive كل 25 ثانية للواتساب + فحص كل 5 دقائق لمنع الانقطاع نهائياً
 * 💾 مزود بنظام حفظ واسترجاع الجلسة سحابياً عبر Supabase مع إعادة توليد QR تلقائياً عند تسجيل الخروج
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');
const express = require('express');
const cors = require('cors');
const QRCode = require('qrcode');
const pino = require('pino');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const BOT_SECRET_KEY = process.env.BOT_SECRET_KEY || 'Tasawuq#Bot2026_SecLock';
const RENDER_EXTERNAL_URL = process.env.RENDER_EXTERNAL_URL || 'https://tasawuq-now-2.onrender.com';

const SUPABASE_KEY = process.env.SUPABASE_KEY || 'sb_publishable_6N_kXZ3e5fB4XM7xKKfT-g_7AHN25Tp';
const SUPABASE_HOST = process.env.SUPABASE_HOST || 'jtpfpqalibbwdbirzdnk.supabase.co';
const AUTH_DIR = path.join(__dirname, 'auth_info');

let baileysPromise = null;
function getBaileys() {
  if (!baileysPromise) {
    baileysPromise = import('@whiskeysockets/baileys');
  }
  return baileysPromise;
}

let sock = null;
let latestQrData = null;
let isConnected = false;
let isReconnecting = false;
let connectedPhone = null;
let lastDisconnectReason = null;
let backupTimer = null;

// 🔒 حماية الذاكرة: جلسات التحقق ومعدل التكرار لكل رقم
const otpSessions = new Map();
const lastSentTimestamps = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [phone, sess] of otpSessions.entries()) {
    if (sess.expiresAt < now) {
      otpSessions.delete(phone);
    }
  }
}, 60 * 1000);

// ============================================================
// 💾 دوال حفظ واسترجاع جلسة الواتساب من Supabase
// ============================================================
function saveSessionToSupabase(sessionObj) {
  return new Promise((resolve) => {
    try {
      const payload = JSON.stringify({
        id: 'wa_bot_session_auth',
        type: 'wa_bot_session',
        message: JSON.stringify(sessionObj),
        created_at: Date.now(),
        updated_at: Date.now()
      });

      const req = https.request({
        hostname: SUPABASE_HOST,
        path: '/rest/v1/feedback?on_conflict=id',
        method: 'POST',
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': 'Bearer ' + SUPABASE_KEY,
          'Content-Type': 'application/json',
          'Prefer': 'resolution=merge-duplicates,return=minimal'
        }
      }, (res) => {
        res.resume();
        resolve(res.statusCode >= 200 && res.statusCode < 300);
      });
      req.on('error', () => resolve(false));
      req.write(payload);
      req.end();
    } catch (e) {
      resolve(false);
    }
  });
}

function fetchSessionFromSupabase() {
  return new Promise((resolve) => {
    try {
      https.get({
        hostname: SUPABASE_HOST,
        path: '/rest/v1/feedback?id=eq.wa_bot_session_auth&select=message',
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': 'Bearer ' + SUPABASE_KEY
        }
      }, (res) => {
        let data = '';
        res.on('data', (c) => data += c);
        res.on('end', () => {
          try {
            const rows = JSON.parse(data);
            if (rows && rows.length > 0 && rows[0].message) {
              resolve(JSON.parse(rows[0].message));
            } else {
              resolve(null);
            }
          } catch (e) {
            resolve(null);
          }
        });
      }).on('error', () => resolve(null));
    } catch (e) {
      resolve(null);
    }
  });
}

async function backupAuthToSupabase() {
  try {
    const credsPath = path.join(AUTH_DIR, 'creds.json');
    if (!fs.existsSync(credsPath)) return;
    const credsRaw = fs.readFileSync(credsPath, 'utf8');
    const credsParsed = JSON.parse(credsRaw);
    if (!credsParsed || !credsParsed.me) return;

    const files = fs.readdirSync(AUTH_DIR);
    const backup = {};
    for (const f of files) {
      if (f.endsWith('.json')) {
        backup[f] = fs.readFileSync(path.join(AUTH_DIR, f), 'utf8');
      }
    }
    if (Object.keys(backup).length === 0) return;
    const ok = await saveSessionToSupabase(backup);
    if (ok) {
      console.log('☁️ تم حفظ نسخة احتياطية من جلسة الواتساب في Supabase بنجاح');
    }
  } catch (e) {
    console.warn('Backup error:', e.message);
  }
}

function scheduleBackupToSupabase() {
  if (backupTimer) clearTimeout(backupTimer);
  backupTimer = setTimeout(() => {
    backupAuthToSupabase();
  }, 2000);
}

async function restoreAuthFromSupabase() {
  try {
    const credsPath = path.join(AUTH_DIR, 'creds.json');
    if (fs.existsSync(credsPath)) {
      console.log('📁 بيانات الجلسة موجودة مسبقاً على القرص المحلي.');
      return true;
    }
    console.log('⏳ جاري فحص جلسة الواتساب المحفوظة في Supabase...');
    const backup = await fetchSessionFromSupabase();
    if (backup && typeof backup === 'object' && backup['creds.json']) {
      try {
        const credsParsed = JSON.parse(backup['creds.json']);
        if (!credsParsed || !credsParsed.noiseKey || !credsParsed.signedIdentityKey) {
          console.log('ℹ️ الجلسة المحفوظة غير مكتملة، سيتم توليد QR جديد.');
          return false;
        }
      } catch (e) {
        return false;
      }
      if (!fs.existsSync(AUTH_DIR)) fs.mkdirSync(AUTH_DIR, { recursive: true });
      for (const [filename, content] of Object.entries(backup)) {
        if (filename.endsWith('.json') && typeof content === 'string') {
          fs.writeFileSync(path.join(AUTH_DIR, path.basename(filename)), content, 'utf8');
        }
      }
      console.log('✅ تم استرجاع جلسة الواتساب بنجاح من Supabase بدون الحاجة لمسح الـ QR!');
      return true;
    }
  } catch (e) {
    console.warn('Restore error:', e.message);
  }
  return false;
}

async function clearAuthAndSession(clearRemote = true) {
  try {
    if (fs.existsSync(AUTH_DIR)) {
      fs.rmSync(AUTH_DIR, { recursive: true, force: true });
    }
  } catch (e) {
    console.warn('Failed to remove local auth_info:', e.message);
  }
  if (clearRemote) {
    await saveSessionToSupabase({});
  }
  isConnected = false;
  connectedPhone = null;
  latestQrData = null;
}

// ============================================================
// 🤖 تشغيل اتصال الواتساب عبر مكتبة Baileys
// ============================================================
async function connectToWhatsApp(forceFresh = false) {
  if (isReconnecting) return;
  isReconnecting = true;

  try {
    const {
      default: makeWASocket,
      useMultiFileAuthState,
      DisconnectReason,
      fetchLatestBaileysVersion,
      Browsers
    } = await getBaileys();

    if (forceFresh) {
      await clearAuthAndSession(true);
    } else {
      await restoreAuthFromSupabase();
    }

    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);

    let waVersion;
    try {
      const vInfo = await fetchLatestBaileysVersion();
      waVersion = vInfo.version;
      console.log('📡 إصدار واتساب ويب المعتمد:', waVersion.join('.'));
    } catch (e) {
      console.warn('تعذر جلب آخر إصدار لواتساب ويب، سيتم استخدام الافتراضي');
    }

    if (sock) {
      try { sock.ev.removeAllListeners(); } catch (e) {}
      try { sock.end(undefined); } catch (e) {}
    }

    sock = makeWASocket({
      ...(waVersion ? { version: waVersion } : {}),
      auth: state,
      logger: pino({ level: 'silent' }),
      browser: Browsers ? Browsers.ubuntu('Chrome') : ['تسوق الآن', 'Chrome', '120.0.0'],
      keepAliveIntervalMs: 25000,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      markOnlineOnConnect: true,
      syncFullHistory: false
    });

    sock.ev.on('creds.update', async () => {
      await saveCreds();
      scheduleBackupToSupabase();
    });

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        latestQrData = qr;
        isConnected = false;
        connectedPhone = null;
        console.log('📌 كود QR جديد جاهز! امسحه عبر الرابط: ' + RENDER_EXTERNAL_URL + '/qr');
      }

      if (connection === 'close') {
        isConnected = false;
        connectedPhone = null;
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const errMsg = lastDisconnect?.error?.message || String(statusCode || 'unknown');
        lastDisconnectReason = `${statusCode || ''} ${errMsg}`.trim();

        const isSessionInvalid =
          statusCode === DisconnectReason.loggedOut ||
          statusCode === DisconnectReason.badSession ||
          statusCode === DisconnectReason.multideviceMismatch ||
          statusCode === DisconnectReason.forbidden ||
          statusCode === 401 ||
          statusCode === 405;

        const isReplaced = statusCode === DisconnectReason.connectionReplaced || statusCode === 440;

        console.log(`⚠️ تم إغلاق اتصال الواتساب (رمز: ${statusCode}). السبب: ${errMsg}`);

        if (isSessionInvalid) {
          console.log('🔄 الجلسة منتهية أو مرفوضة، جاري تنظيفها وتوليد كود QR جديد فوراً...');
          await clearAuthAndSession(true);
          setTimeout(() => {
            isReconnecting = false;
            connectToWhatsApp(false);
          }, 2000);
        } else if (isReplaced) {
          console.log('⚠️ تم فتح الجلسة من مكان آخر (440). إعادة المحاولة بعد 15 ثانية...');
          setTimeout(() => {
            isReconnecting = false;
            connectToWhatsApp(false);
          }, 15000);
        } else {
          setTimeout(() => {
            isReconnecting = false;
            connectToWhatsApp(false);
          }, 3000);
        }
      } else if (connection === 'open') {
        isConnected = true;
        latestQrData = null;
        isReconnecting = false;
        lastDisconnectReason = null;
        connectedPhone = sock.user?.id ? sock.user.id.split(':')[0] : null;
        console.log('✅ تم اتصال بوت الواتساب بنجاح بالرقم:', connectedPhone || 'غير معروف');
        scheduleBackupToSupabase();
      }
    });
  } catch (err) {
    console.error('❌ خطأ في تشغيل Baileys:', err);
    lastDisconnectReason = err.message || 'init_error';
    setTimeout(() => {
      isReconnecting = false;
      connectToWhatsApp(false);
    }, 5000);
  }
}

// 🛡️ ميدلوير التحقق من المفتاح السري لخدمة البوت
function verifySecret(req, res, next) {
  const clientSecret = req.headers['x-bot-secret'] || req.query.secret;
  if (!clientSecret || clientSecret !== BOT_SECRET_KEY) {
    return res.status(401).json({ ok: false, error: 'غير مصرح: المفتاح السري للبوت غير صحيح' });
  }
  next();
}

// 📌 المسار الرئيسي 200 OK لفحص صحة السيرفر من Render
app.get('/', (req, res) => {
  res.status(200).send(`
    <!DOCTYPE html>
    <html lang="ar" dir="rtl">
    <head>
      <meta charset="utf-8">
      <title>بوت واتساب - تسوق الآن</title>
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <style>
        body { font-family: system-ui, -apple-system, sans-serif; text-align: center; padding: 40px 20px; background: #0f172a; color: #f8fafc; }
        .card { max-width: 480px; margin: auto; background: #1e293b; padding: 30px; border-radius: 20px; border: 1px solid rgba(255,255,255,0.1); box-shadow: 0 10px 30px rgba(0,0,0,0.4); }
        .btn { display: inline-block; padding: 12px 24px; background: #0284c7; color: #fff; text-decoration: none; border-radius: 12px; font-weight: 800; margin: 8px 4px 0; }
        .btn-warn { background: #dc2626; }
      </style>
    </head>
    <body>
      <div class="card">
        <h2 style="color:#38bdf8">🤖 خادم بوت واتساب - تسوق الآن (v2.2.0)</h2>
        <p style="color:#94a3b8">الحالة: <b style="color:${isConnected ? '#4ade80' : '#fbbf24'}">${isConnected ? '🟢 متصل وجاهز 24/7' : (latestQrData ? '📲 كود QR جاهز للمسح' : '🟡 بانتظار توليد كود QR')}</b></p>
        ${connectedPhone ? `<p style="font-size:13px;color:#4ade80">📱 الرقم المرتبط: +${connectedPhone}</p>` : ''}
        ${lastDisconnectReason && !isConnected ? `<p style="font-size:12px;color:#fca5a5">آخر سبب فصل: ${lastDisconnectReason}</p>` : ''}
        <a href="/qr" class="btn">📲 صفحة ربط الواتساب (QR)</a>
        <a href="/reset" class="btn btn-warn" onclick="return confirm('هل تريد مسح الجلسة الحالية وتوليد كود QR جديد؟')">🔄 توليد QR جديد</a>
      </div>
    </body>
    </html>
  `);
});

app.get('/healthz', (req, res) => {
  res.status(200).json({ ok: true, status: 'healthy', uptime: process.uptime(), connected: isConnected });
});

app.get('/reset', async (req, res) => {
  isReconnecting = false;
  await clearAuthAndSession(true);
  connectToWhatsApp(true);
  setTimeout(() => res.redirect('/qr'), 1200);
});

app.get('/qr', async (req, res) => {
  if (isConnected) {
    return res.send(`
      <div style="font-family:system-ui,sans-serif;text-align:center;padding:40px;direction:rtl;max-width:520px;margin:auto">
        <h2 style="color:#059669">✅ بوت الواتساب متصل بنجاح!</h2>
        ${connectedPhone ? `<p style="font-size:16px;font-weight:bold;color:#0f172a">📱 الرقم المرتبط: +${connectedPhone}</p>` : ''}
        <p style="font-size:15px;color:#334155">البوت جاهز حالياً ومحمي بالكامل لإرسال أكواد التحقق لجميع مستخدمي تطبيق تسوق الآن.</p>
        <div style="margin-top:20px;padding:12px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;display:inline-block">
          🟢 الجلسة محفوظة سحابياً في Supabase ولن تنفصل عند إعادة تشغيل السيرفر.
        </div>
        <div style="margin-top:24px">
          <a href="/reset" onclick="return confirm('هل تريد فصل الرقم الحالي والربط برقم جديد؟')" style="color:#dc2626;font-size:13px;text-decoration:none;border:1px solid #fecaca;padding:8px 16px;border-radius:8px;background:#fef2f2">🔄 تغيير الرقم / توليد QR جديد</a>
        </div>
      </div>
    `);
  }

  if (!latestQrData) {
    if (!isReconnecting) {
      connectToWhatsApp(false);
    }
    return res.send(`
      <div style="font-family:system-ui,sans-serif;text-align:center;padding:40px;direction:rtl">
        <h3>⏳ جاري توليد كود الـ QR...</h3>
        <p>سيتم تحديث الصفحة تلقائياً خلال ثوانٍ.</p>
        ${lastDisconnectReason ? `<p style="font-size:12px;color:#64748b">ملاحظة: ${lastDisconnectReason}</p>` : ''}
        <div style="margin-top:16px"><a href="/reset" style="display:inline-block;padding:8px 16px;background:#0284c7;color:#fff;border-radius:8px;text-decoration:none;font-size:13px">🔄 إعادة المحاولة الآن</a></div>
        <script>setTimeout(() => location.reload(), 4000);</script>
      </div>
    `);
  }

  try {
    const qrImage = await QRCode.toDataURL(latestQrData, { width: 320, margin: 2 });
    res.send(`
      <div style="font-family:system-ui,sans-serif;text-align:center;padding:30px;direction:rtl;max-width:500px;margin:auto">
        <h2 style="color:#0f766e">📲 ربط بوت واتساب لتطبيق "تسوق الآن"</h2>
        <p style="color:#64748b;font-size:14px">افتح واتساب في هاتفك > الإعدادات > الأجهزة المرتبطة > ربط جهاز، وامسح الكود التالي:</p>
        <div style="margin:20px 0;padding:15px;background:#fff;border-radius:16px;box-shadow:0 4px 20px rgba(0,0,0,0.1);display:inline-block">
          <img src="${qrImage}" style="width:280px;height:280px" alt="WhatsApp QR Code">
        </div>
        <p style="font-size:12px;color:#94a3b8">يتم تحديث الصفحة تلقائياً كل 15 ثانية حتى يتم المسح.</p>
        <script>setTimeout(() => location.reload(), 15000);</script>
      </div>
    `);
  } catch (err) {
    res.status(500).send('خطأ في توليد QR');
  }
});

app.get('/status', (req, res) => {
  res.json({
    ok: true,
    version: '2.2.0',
    connected: isConnected,
    hasQr: !!latestQrData,
    phoneNumber: connectedPhone,
    lastDisconnectReason: isConnected ? null : lastDisconnectReason
  });
});

app.post('/send-otp', verifySecret, async (req, res) => {
  try {
    const { phone, code, message } = req.body;

    if (!phone) {
      return res.status(400).json({ ok: false, msg: 'رقم الهاتف مطلوب' });
    }

    if (!isConnected || !sock) {
      return res.status(503).json({
        ok: false,
        msg: 'بوت الواتساب غير متصل حالياً. يرجى مسح كود QR أولاً من الرابط /qr'
      });
    }

    let clean = String(phone).replace(/[^0-9]/g, '');
    if (clean.startsWith('00218')) clean = clean.slice(2);
    else if (clean.startsWith('0')) clean = '218' + clean.slice(1);
    else if (!clean.startsWith('218')) clean = '218' + clean;

    const now = Date.now();
    const lastSent = lastSentTimestamps.get(clean) || 0;
    const diff = Math.floor((now - lastSent) / 1000);
    if (diff < 60) {
      return res.status(429).json({
        ok: false,
        msg: `يرجى الانتظار ${60 - diff} ثانية قبل طلب كود جديد لهذا الرقم.`
      });
    }

    const finalCode = (code && String(code).length === 4)
      ? String(code)
      : Math.floor(1000 + Math.random() * 9000).toString();

    const jid = `${clean}@s.whatsapp.net`;
    const textMsg = message || `رمز التحقق لتسجيل الدخول في تطبيق تسوق الآن هو: [ ${finalCode} ] - صالح لمدة 5 دقائق.`;

    await sock.sendMessage(jid, { text: textMsg });

    lastSentTimestamps.set(clean, now);
    otpSessions.set(clean, {
      code: finalCode,
      expiresAt: now + 5 * 60 * 1000,
      attempts: 0
    });

    console.log(`✅ تم بنجاح إرسال كود التحقق إلى الرقم: ${clean}`);

    return res.json({
      ok: true,
      phone: clean,
      msg: 'تم إرسال كود التحقق بنجاح عبر تطبيق واتساب'
    });
  } catch (err) {
    console.error('❌ خطأ أثناء إرسال رسالة واتساب:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/verify-otp', verifySecret, (req, res) => {
  try {
    const { phone, code } = req.body;
    if (!phone || !code) {
      return res.status(400).json({ ok: false, msg: 'رقم الهاتف والكود مطلوبان' });
    }

    let clean = String(phone).replace(/[^0-9]/g, '');
    if (clean.startsWith('00218')) clean = clean.slice(2);
    else if (clean.startsWith('0')) clean = '218' + clean.slice(1);
    else if (!clean.startsWith('218')) clean = '218' + clean;

    const session = otpSessions.get(clean);
    if (!session) {
      return res.status(400).json({ ok: false, msg: 'انتهت صلاحية الكود أو لم يتم إرساله، أعد المحاولة' });
    }

    if (Date.now() > session.expiresAt) {
      otpSessions.delete(clean);
      return res.status(400).json({ ok: false, msg: 'انتهت صلاحية كود التحقق، يرجى طلب كود جديد' });
    }

    if (session.attempts >= 5) {
      otpSessions.delete(clean);
      return res.status(429).json({ ok: false, msg: 'تجاوزت الحد الأقصى للمحاولات الخاطئة. اطلب كوداً جديداً' });
    }

    if (session.code !== String(code).trim()) {
      session.attempts++;
      return res.status(400).json({ ok: false, msg: 'كود التحقق غير صحيح، تأكد من رسالة الواتساب' });
    }

    otpSessions.delete(clean);
    return res.json({ ok: true, verified: true, msg: 'تم التحقق بنجاح' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// ⚡ نظام Keep-Alive ومراقبة الاتصال كل 5 دقائق لمنع السكون أو توقف الجلسة نهائياً
setInterval(() => {
  try {
    const pingUrl = `${RENDER_EXTERNAL_URL}/status`;
    const protocol = pingUrl.startsWith('https') ? https : http;
    protocol.get(pingUrl, (r) => r.resume()).on('error', () => {});
  } catch (e) {}

  if (!isConnected && !isReconnecting && !latestQrData) {
    console.log('🔄 فحص الـ 5 دقائق: إعادة تنشيط اتصال الواتساب تلقائياً...');
    connectToWhatsApp(false);
  }
}, 5 * 60 * 1000);

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 خادم بوت واتساب (v2.2.0) يعمل بنجاح على المنفذ: ${PORT}`);
  connectToWhatsApp(false);
});
