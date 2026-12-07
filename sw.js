// تسوق الآن - Service Worker للعمل أوفلاين ومتوافق مع معايير PWA
const CACHE_NAME = 'tasawuq-cache-v147';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/style.css',
  '/manifest.json',
  '/lucide.min.js',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-192.png',
  '/icon-maskable-512.png'
];

// 1. التثبيت والتخزين المؤقت للملفات الأساسية
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(STATIC_ASSETS).catch(err => {
        console.warn('PWA Cache Assets warning:', err);
      });
    })
  );
  self.skipWaiting();
});

// 2. تفعيل وحذف الكاش القديم عند التحديث
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      );
    })
  );
  self.clients.claim();
});

// 3. استراتيجية Network-First مع الرجوع للكاش عند انقطاع النت
self.addEventListener('fetch', event => {
  const req = event.request;
  const url = req.url || '';
  if (url.includes(':5000') || url.includes(':5500') || url.includes('172.') || url.includes('192.168.') || url.includes('localhost') || url.includes('127.0.0.1')) {
    return;
  }
  // استثناء طلبات قواعد البيانات والـ API لتعمل دائماً مباشرة
  if (req.method !== 'GET' || req.url.includes('supabase.co') || req.url.includes('firebaseio.com') || req.url.includes('onesignal.com')) {
    return;
  }
  event.respondWith(
    fetch(req)
      .then(networkRes => {
        if (networkRes && networkRes.status === 200 && networkRes.type === 'basic') {
          const resClone = networkRes.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, resClone));
        }
        return networkRes;
      })
      .catch(() => {
        return caches.match(req).then(cachedRes => {
          if (cachedRes) return cachedRes;
          if (req.mode === 'navigate') {
            return caches.match('/index.html');
          }
          return new Response('Offline', { status: 503, statusText: 'Offline' });
        });
      })
  );
});

// 4. استيراد كود OneSignal إن وُجد لدعم إشعارات الويب المباشرة
try {
  importScripts('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js');
} catch (e) {}

// 5. استقبال إشعارات الـ Web Push عند إغلاق التطبيق أو قفل الشاشة
self.addEventListener('push', function(event) {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch(e) {
    payload = { title: '🔔 تسوق الآن', body: event.data.text() };
  }
  const extraData = (payload && payload.data && typeof payload.data === 'object') ? payload.data : {};
  const notifType = extraData.type || payload.type || '';
  const callId = extraData.callId || payload.callId || '';

  // إلغاء إشعار الرنين وإبلاغ التبويب المفتوح إذا أغلق المتصل الخط قبل الرد
  if ((notifType === 'missed_call' || notifType === 'call_cancelled') && callId) {
    const title = payload.title || (payload.headings && (payload.headings.ar || payload.headings.en)) || '📵 مكالمة فائتة';
    const body = payload.body || payload.message || (payload.contents && (payload.contents.ar || payload.contents.en)) || 'اتصل بك ولم يتم الرد';
    const notifUrl = payload.url || extraData.url || '/#inbox';
    event.waitUntil(
      Promise.all([
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
          list.forEach(c => { try { c.postMessage({ type: 'CALL_CANCELLED_PUSH', callId }); } catch(e){} });
        }),
        self.registration.showNotification(title, {
          body: body,
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          tag: 'call_' + callId,
          renotify: false,
          requireInteraction: false,
          vibrate: [150, 80, 150],
          data: { url: notifUrl, ...extraData }
        })
      ])
    );
    return;
  }

  const isCall = (notifType === 'incoming_call' || !!callId);
  const title = payload.title || (payload.headings && (payload.headings.ar || payload.headings.en)) || (isCall ? '📞 مكالمة صوتية واردة' : '🔔 تسوق الآن');
  const body = payload.body || payload.alert || payload.message || (payload.contents && (payload.contents.ar || payload.contents.en)) || (isCall ? 'يرن الآن — اضغط للرد على المكالمة' : 'وصلتك رسالة أو تنبيه جديد في تسوق الآن');
  const notifUrl = isCall && callId
    ? ('/#incoming-call-' + encodeURIComponent(callId))
    : (payload.url || extraData.url || '/');

  const options = {
    body: body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    vibrate: isCall ? [500, 200, 500, 200, 500, 200, 500, 200, 500] : [200, 100, 200],
    tag: isCall && callId ? ('call_' + callId) : (payload.tag || ('tasawuq_' + Date.now())),
    renotify: true,
    requireInteraction: isCall,
    dir: 'rtl',
    lang: 'ar',
    data: {
      url: notifUrl,
      ...extraData
    }
  };

  if (isCall && callId) {
    options.actions = [
      { action: 'answer_call', title: '📞 رد الآن' },
      { action: 'decline_call', title: '❌ رفض' }
    ];
  }

  event.waitUntil(
    Promise.all([
      isCall && callId
        ? clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
            list.forEach(c => { try { c.postMessage({ type: 'INCOMING_CALL_PUSH', callId, payload: extraData }); } catch(e){} });
          })
        : Promise.resolve(),
      self.registration.showNotification(title, options)
    ])
  );
});

// 6. فتح التطبيق أو الرد الفوري على المكالمة عند النقر على الإشعار من شاشة القفل أو سطح المكتب
self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  const data = (event.notification && event.notification.data) ? event.notification.data : {};
  const callId = data.callId || '';
  let rawUrl = data.url || '/';

  if (callId && event.action === 'answer_call') {
    rawUrl = '/#answer-call-' + encodeURIComponent(callId);
  } else if (callId && event.action === 'decline_call') {
    rawUrl = '/#reject-call-' + encodeURIComponent(callId);
  } else if (callId && !rawUrl.includes('#')) {
    rawUrl = '/#incoming-call-' + encodeURIComponent(callId);
  }

  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(clientList) {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if ('focus' in client) {
          const samePage = !!(client.url && client.url.split('#')[0] === targetUrl.split('#')[0]);
          if (samePage && targetUrl.includes('#')) {
            try { client.postMessage({ type: 'HANDLE_CALL_HASH', url: targetUrl }); } catch(e){}
            return client.focus();
          }
          if (client.navigate) {
            client.navigate(targetUrl).catch(() => {});
          }
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
