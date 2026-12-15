/* ============================================================================
   Murugesan Jodhidam Public App — Live Consultation Request & Auto-Connect (v4.0 MURAIVAZHI-INSPIRED EXECUTIVE CODE FREEZE)
   Sends request to Master App -> Auto-opens HD Voice Call + Chat on Master Connect
   ============================================================================ */
(function () {
  if (window.mjPublicLive) return;

  const LS_SID = 'mj_public_active_live_sid_v1';
  const DESK_R2_UPLOAD_URL = 'https://murugesan-jodhidam-consulting-desk.karan812291.workers.dev/api/r2/upload-jathagam';
  let unsub = null;
  let curSid = '';
  let curData = null;
  let lastNotifiedStatus = '';
  let tickIv = null;
  let pendingPrefill = null;
  let pendingJathagamAtt = null;

  function getDb() {
    if (typeof firebase !== 'undefined' && firebase.apps && firebase.apps.length) {
      return firebase.firestore();
    }
    return null;
  }

  function hasLeak(t) {
    return /(\+?91[\s-]?)?[6-9]\d{9}|wa\.me|whatsapp|@[a-z]{2,}|upi/i.test(String(t || ''));
  }

  function fmtMMSS(sec) {
    sec = Math.max(0, Math.floor(sec));
    return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  }

  function getRemSec(s) {
    const limit = (Number(s.maxMinutes || s.requestedMinutes) || 15) * 60;
    let total = Number(s.elapsedSeconds) || 0;
    if (s.status === 'active' && s.resumedAt) {
      const ms = s.resumedAt.toDate ? s.resumedAt.toDate().getTime() : Number(s.resumedAt);
      if (ms) total += Math.max(0, (Date.now() - ms) / 1000);
    }
    return Math.max(0, limit - total);
  }

  function injectLauncher() {
    return; // v4.2 Figma Clean UI: status is in clean Bottom Nav
    if (document.getElementById('mjPubLiveFab')) return;
    const btn = document.createElement('button');
    btn.id = 'mjPubLiveFab';
    btn.type = 'button';
    btn.style.cssText = 'position:fixed;right:14px;bottom:76px;z-index:200050;display:inline-flex;align-items:center;gap:7px;padding:12px 16px;border-radius:999px;border:2px solid #F59E0B;background:linear-gradient(135deg,#0B1120 0%,#1E1B4B 100%);color:#FFFFFF;font-family:"Noto Sans Tamil",sans-serif;font-size:13px;font-weight:800;box-shadow:0 12px 28px rgba(4,120,87,0.45);cursor:pointer;';
    btn.innerHTML = '📞 <span>நேரலை ஜோதிடர் அழைப்பு</span>';
    btn.onclick = openModal;
    document.body.appendChild(btn);
  }

  function ensureModal() {
    let m = document.getElementById('mjPubLiveModal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'mjPubLiveModal';
    m.style.cssText = 'position:fixed;inset:0;z-index:200100;background:rgba(15,23,42,0.78);display:none;align-items:flex-end;justify-content:center;font-family:"Noto Sans Tamil",sans-serif;';
    m.innerHTML = ''
      + '<div style="width:100%;max-width:540px;max-height:92dvh;background:#F6F3EC;border-radius:24px 24px 0 0;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 24px 60px rgba(0,0,0,0.45);">'
      + '  <div style="background:linear-gradient(135deg,#0F172A,#1E1B4B);color:#fff;padding:14px 16px;border-bottom:2px solid #F59E0B;display:flex;align-items:center;justify-content:space-between;gap:8px;">'
      + '    <div><div id="mplTitle" style="font-size:15px;font-weight:800;">📞 நேரலை ஜோதிட ஆலோசனை</div><div id="mplSub" style="font-size:11px;color:#FDE68A;">முருகேசன் ஜோதிடம் • பாதுகாப்பான நேரடி அழைப்பு</div></div>'
      + '    <button type="button" onclick="mjPublicLive.closeModal()" style="background:rgba(255,255,255,0.18);border:none;color:#fff;width:34px;height:34px;border-radius:10px;font-size:18px;cursor:pointer;">×</button>'
      + '  </div>'
      + '  <div id="mplBody" style="flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;"></div>'
      + '</div>';
    document.body.appendChild(m);
    return m;
  }

  function openModal() {
    const m = ensureModal();
    m.style.display = 'flex';
    const savedSid = localStorage.getItem(LS_SID) || '';
    if (savedSid && !curSid) {
      curSid = savedSid;
      watchSession(curSid);
    } else if (curSid) {
      renderCurrentView();
    } else {
      renderRequestForm();
    }
  }

  function openConsultWithDetails(topic, calcObj) {
    pendingPrefill = Object.assign({ topic: topic || 'முழு ஜாதக ஆலோசனை' }, calcObj || {});
    pendingJathagamAtt = null;
    curSid = '';
    curData = null;
    try { localStorage.removeItem(LS_SID); } catch (_) {}
    const m = ensureModal();
    m.style.display = 'flex';
    renderRequestForm();
  }

  function closeModal() {
    const m = document.getElementById('mjPubLiveModal');
    if (m) m.style.display = 'none';
  }

  function getSavedPublicProfile() {
    try { return JSON.parse(localStorage.getItem('MJ_PUBLIC_USER_PROFILE_V1') || 'null') || {}; } catch (_) { return {}; }
  }

  async function handleJathagamUpload(inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    const stEl = document.getElementById('mplFileStatus');
    if (!file) { pendingJathagamAtt = null; if (stEl) stEl.textContent = ''; return; }
    const ctype = String(file.type || '').toLowerCase();
    const isPdf = ctype === 'application/pdf' || String(file.name || '').toLowerCase().endsWith('.pdf');
    const isImg = ctype.startsWith('image/');
    if (!isPdf && !isImg) {
      if (stEl) { stEl.style.color = '#DC2626'; stEl.textContent = '⚠️ Photo (JPG/PNG) அல்லது PDF கோப்பை மட்டும் தேர்வு செய்யவும்.'; }
      inputEl.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      if (stEl) { stEl.style.color = '#DC2626'; stEl.textContent = '⚠️ கோப்பு அளவு 10 MB-க்கு குறைவாக இருக்க வேண்டும்.'; }
      inputEl.value = '';
      return;
    }
    if (stEl) { stEl.style.color = '#1D4ED8'; stEl.textContent = '⏳ ஜாதகம் பதிவேற்றப்படுகிறது (' + file.name + ')...'; }
    try {
      const fd = new FormData();
      fd.append('file', file, file.name || (isPdf ? 'jathagam.pdf' : 'jathagam.jpg'));
      const ph = (document.getElementById('mplPhone')?.value || getSavedPublicProfile().phone || 'guest').replace(/\D/g, '') || 'guest';
      fd.append('phone', ph);
      const res = await fetch(DESK_R2_UPLOAD_URL, { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Upload failed');
      pendingJathagamAtt = {
        url: data.url,
        name: data.name || file.name,
        contentType: data.contentType || (isPdf ? 'application/pdf' : 'image/jpeg'),
        size: data.size || file.size
      };
      if (stEl) {
        stEl.style.color = '#047857';
        stEl.textContent = '✅ ஜாதகம் இணைக்கப்பட்டது: ' + (pendingJathagamAtt.name) + ' (' + Math.max(1, Math.round((file.size || 0) / 1024)) + ' KB)';
      }
    } catch (err) {
      pendingJathagamAtt = null;
      if (stEl) { stEl.style.color = '#DC2626'; stEl.textContent = '❌ பதிவேற்ற முடியவில்லை: ' + (err.message || err); }
    }
  }

  function renderRequestForm(errMsg) {
    const body = document.getElementById('mplBody');
    if (!body) return;
    const prof = getSavedPublicProfile();
    const pf = pendingPrefill || {};
    const defName = pf.name || prof.name || '';
    const defPhone = (pf.phone || prof.phone || '').replace(/\D/g, '').slice(-10);
    const defDob = pf.dob || '';
    const defTob = pf.tob || '';
    const defPob = pf.place || pf.pob || '';
    const defTopic = pf.topic || 'முழு ஜாதக ஆலோசனை';
    const escAttr = (v) => String(v || '').replace(/"/g, '&quot;');

    document.getElementById('mplTitle').textContent = '✨ Astro Murugesan — நேரடி ஆலோசனை';
    document.getElementById('mplSub').textContent = 'உங்கள் விவரம் நேரடியாக Consulting Desk-இல் பதிவாகி ஜோதிடருடன் இணைக்கப்படும்';
    body.innerHTML = ''
      + (errMsg ? '<div style="padding:9px 11px;border-radius:10px;background:#FEF2F2;border:1px solid #FCA5A5;color:#991B1B;font-size:12px;font-weight:700;">' + errMsg + '</div>' : '')
      + '<div style="background:#fff;border:1px solid #E2E8F0;border-radius:16px;padding:13px;display:flex;flex-direction:column;gap:9px;">'
      + '  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">'
      + '    <div><label style="display:block;font-size:11.5px;font-weight:800;margin-bottom:3px;color:#1E293B;">உங்கள் பெயர் *</label><input id="mplName" type="text" value="' + escAttr(defName) + '" placeholder="எ.கா: அருண் குமார்" style="width:100%;box-sizing:border-box;padding:9px 10px;border:1.5px solid #CBD5E1;border-radius:10px;font-size:13.5px;font-family:inherit;" /></div>'
      + '    <div><label style="display:block;font-size:11.5px;font-weight:800;margin-bottom:3px;color:#1E293B;">கைபேசி எண் (10 இலக்கம்) *</label><input id="mplPhone" type="tel" maxlength="10" value="' + escAttr(defPhone) + '" placeholder="10 இலக்க எண்" style="width:100%;box-sizing:border-box;padding:9px 10px;border:1.5px solid #CBD5E1;border-radius:10px;font-size:13.5px;font-family:inherit;" /></div>'
      + '  </div>'
      + '  <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">'
      + '    <div><label style="display:block;font-size:11px;font-weight:800;margin-bottom:3px;color:#334155;">📅 பிறந்த தேதி</label><input id="mplDob" type="text" value="' + escAttr(defDob) + '" placeholder="DD/MM/YYYY" style="width:100%;box-sizing:border-box;padding:8px;border:1.5px solid #CBD5E1;border-radius:9px;font-size:12px;font-family:inherit;" /></div>'
      + '    <div><label style="display:block;font-size:11px;font-weight:800;margin-bottom:3px;color:#334155;">⏰ நேரம்</label><input id="mplTob" type="text" value="' + escAttr(defTob) + '" placeholder="06:30 AM" style="width:100%;box-sizing:border-box;padding:8px;border:1.5px solid #CBD5E1;border-radius:9px;font-size:12px;font-family:inherit;" /></div>'
      + '    <div><label style="display:block;font-size:11px;font-weight:800;margin-bottom:3px;color:#334155;">📍 பிறந்த ஊர்</label><input id="mplPob" type="text" value="' + escAttr(defPob) + '" placeholder="ஊர்" style="width:100%;box-sizing:border-box;padding:8px;border:1.5px solid #CBD5E1;border-radius:9px;font-size:12px;font-family:inherit;" /></div>'
      + '  </div>'
      + '  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">'
      + '    <div><label style="display:block;font-size:11.5px;font-weight:800;margin-bottom:3px;color:#1E293B;">ஆலோசனை வகை</label><select id="mplMode" style="width:100%;box-sizing:border-box;padding:9px;border:1.5px solid #CBD5E1;border-radius:10px;font-size:12.5px;background:#fff;font-family:inherit;"><option value="live" selected>📞 நேரலை ஜோதிடர் அழைப்பு</option><option value="order">📋 முழு ஜாதக பலன் ஆர்டர்</option></select></div>'
      + '    <div><label style="display:block;font-size:11.5px;font-weight:800;margin-bottom:3px;color:#1E293B;">அழைப்பு நேரம்</label><select id="mplMins" style="width:100%;padding:10px;border-radius:10px;border:1.5px solid #CBD5E1;font-size:13px;background:#fff;">'
      + '<option value="15" data-slot="உடனடி அழைப்பு (ASAP)">⚡ உடனடி அழைப்பு (ASAP)</option>'
      + '<option value="20" data-slot="காலை (9:00 – 12:00)">🌅 காலை (9:00 – 12:00)</option>'
      + '<option value="20" data-slot="மதியம் (12:00 – 4:00)">☀️ மதியம் (12:00 – 4:00)</option>'
      + '<option value="20" data-slot="மாலை (4:00 – 8:00)">🌆 மாலை (4:00 – 8:00)</option>'
      + '</select></div>'
      + '  </div>'
      + '  <div><label style="display:block;font-size:11.5px;font-weight:800;margin-bottom:3px;color:#1E293B;">📌 தலைப்பு &amp; உங்கள் கேள்வி</label><textarea id="mplQ" rows="2" placeholder="எ.கா: திருமணம் / தொழில் / பரிகாரம்..." style="width:100%;box-sizing:border-box;padding:9px 10px;border:1.5px solid #CBD5E1;border-radius:10px;font-size:13px;font-family:inherit;">' + (defTopic ? defTopic + ' — ' : '') + '</textarea></div>'
      + '  <div style="background:#EFF6FF;border:1.5px dashed #60A5FA;border-radius:12px;padding:10px;">'
      + '    <label style="display:block;font-size:11.5px;font-weight:800;color:#1E40AF;margin-bottom:5px;">📎 ஜாதகம் Photo அல்லது PDF இருந்தால் சேர்க்கவும் (விருப்பம்)</label>'
      + '    <input id="mplJathagamFile" type="file" accept="image/*,application/pdf" onchange="mjPublicLive.handleJathagamUpload(this)" style="width:100%;font-size:12px;" />'
      + '    <div id="mplFileStatus" style="font-size:11px;font-weight:800;margin-top:4px;color:#047857;">' + (pendingJathagamAtt ? ('✅ இணைக்கப்பட்டது: ' + pendingJathagamAtt.name) : '') + '</div>'
      + '  </div>'
      + '  <button type="button" id="mplSubmitBtn" onclick="mjPublicLive.submitRequest()" style="width:100%;padding:13px;border:none;border-radius:12px;background:linear-gradient(135deg,#059669,#047857);color:#fff;font-size:14px;font-weight:800;cursor:pointer;font-family:inherit;">⚡ Consulting Desk-க்கு நேரடியாக அனுப்பு</button>'
      + '</div>';
  }

  async function submitRequest() {
    const db = getDb();
    if (!db) { renderRequestForm('⚠️ இணைய இணைப்பு / Firebase தயாராக இல்லை. பக்கத்தை Refresh செய்யவும்.'); return; }
    const name = (document.getElementById('mplName').value || '').trim();
    const phone = (document.getElementById('mplPhone').value || '').replace(/\D/g, '');
    const dob = (document.getElementById('mplDob')?.value || '').trim();
    const tob = (document.getElementById('mplTob')?.value || '').trim();
    const pob = (document.getElementById('mplPob')?.value || '').trim();
    const mode = document.getElementById('mplMode')?.value || 'live';
    const mins = Number(document.getElementById('mplMins').value) || 15;
    const q = (document.getElementById('mplQ').value || '').trim();
    if (!name || phone.length !== 10) {
      renderRequestForm('⚠️ உங்கள் பெயர் மற்றும் சரியான 10 இலக்க கைபேசி எண்ணை உள்ளிடவும்.');
      return;
    }
    const btn = document.getElementById('mplSubmitBtn');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ அனுப்பப்படுகிறது...'; }
    const pf = pendingPrefill || {};
    const sid = 'PUB-' + Date.now().toString().slice(-6);
    try {
      await db.collection('desk_live_sessions').doc(sid).set({
        id: sid,
        source: 'public_app',
        status: 'requested',
        consultMode: mode,
        customerName: name,
        customerPhone: phone,
        dob,
        tob,
        pob,
        rasi: pf.rasi || '',
        star: pf.star || '',
        lagnam: pf.lagnam || '',
        topic: pf.topic || 'முழு ஜாதக ஆலோசனை',
        requestedMinutes: mins,
        preferredSlot: (document.getElementById('mplMins') && document.getElementById('mplMins').selectedOptions[0] ? document.getElementById('mplMins').selectedOptions[0].getAttribute('data-slot') || 'உடனடி அழைப்பு' : 'உடனடி அழைப்பு'),
        maxMinutes: mins,
        question: q,
        jathagamAttachment: pendingJathagamAtt || null,
        elapsedSeconds: 0,
        messages: [{
          sender: 'system',
          text: '🙏 உங்கள் விவரம் (' + sid + ') நேரடியாக Astro Murugesan Consulting Desk-இல் பதிவாகிவிட்டது.',
          ts: Date.now()
        }],
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      curSid = sid;
      pendingJathagamAtt = null;
      localStorage.setItem(LS_SID, sid);
      fireCustomerSubmittedNotification(sid);
      watchSession(sid);
    } catch (e) {
      renderRequestForm('❌ கோரிக்கை அனுப்ப முடியவில்லை: ' + (e.message || e.code));
    }
  }

  function showCustomerNotification(title, msg, tagId) {
    try {
      let toast = document.getElementById('mjPubNotifBanner');
      if (toast) toast.remove();
      toast = document.createElement('div');
      toast.id = 'mjPubNotifBanner';
      toast.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:200200;width:calc(100% - 24px);max-width:440px;background:linear-gradient(135deg,#065F46,#047857);color:#FFFFFF;border:2px solid #FDE68A;border-radius:16px;padding:12px 14px;box-shadow:0 16px 38px rgba(0,0,0,0.4);font-family:"Noto Sans Tamil",sans-serif;display:flex;align-items:flex-start;gap:10px;';
      toast.innerHTML = ''
        + '<img src="./icon-192.png?v=3.0" alt="Astro Murugesan" style="width:40px;height:40px;border-radius:10px;border:1.5px solid #FDE68A;flex-shrink:0;" />'
        + '<div style="flex:1;min-width:0;">'
        + '  <div style="font-size:13px;font-weight:900;color:#FDE68A;">🔔 ' + title + '</div>'
        + '  <div style="font-size:12.5px;font-weight:700;line-height:1.45;margin-top:2px;">' + msg + '</div>'
        + '</div>'
        + '<button type="button" onclick="this.parentElement.remove()" style="background:rgba(255,255,255,0.2);border:none;color:#fff;width:26px;height:26px;border-radius:8px;font-size:15px;cursor:pointer;flex-shrink:0;">×</button>';
      document.body.appendChild(toast);
      if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
      setTimeout(() => { try { if (toast && toast.parentElement) toast.remove(); } catch (_) {} }, 9000);
    } catch (_) {}
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        if (navigator.serviceWorker && navigator.serviceWorker.ready) {
          navigator.serviceWorker.ready.then((reg) => {
            if (reg && reg.showNotification) reg.showNotification(title, { body: msg, icon: './icon-192.png?v=3.0', tag: tagId || 'mj-pub' });
          }).catch(() => {});
        } else {
          new Notification(title, { body: msg, icon: './icon-192.png?v=3.0' });
        }
      }
    } catch (_) {}
  }

  function renderProgressTracker(step) {
    const steps = ['பதிவானது', 'அலுவலகம்', 'ஜோதிடர்', 'பலன் தயார்'];
    return '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-bottom:12px;">'
      + steps.map((lbl, idx) => {
          const n = idx + 1;
          const done = n < step;
          const cur = n === step;
          const bg = done ? '#059669' : (cur ? '#F59E0B' : '#E2E8F0');
          const fg = (done || cur) ? '#FFFFFF' : '#64748B';
          return '<div style="text-align:center;">'
            + '<div style="width:24px;height:24px;border-radius:999px;background:' + bg + ';color:' + fg + ';font-size:11px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;">' + (done ? '✓' : n) + '</div>'
            + '<div style="font-size:9.5px;font-weight:800;color:' + (cur ? '#0F172A' : '#475569') + ';margin-top:3px;">' + lbl + '</div>'
            + '</div>';
        }).join('')
      + '</div>';
  }

  async function submitRating(stars) {
    const db = getDb();
    if (!db || !curSid) return;
    const fb = (document.getElementById('mplRatingNote')?.value || '').trim();
    try {
      await db.collection('desk_live_sessions').doc(curSid).set({
        customerRating: Number(stars) || 5,
        customerFeedback: fb,
        ratedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      showCustomerNotification('🙏 மிக்க நன்றி!', 'உங்கள் ' + stars + '⭐ மதிப்பீடு முருகேசன் ஜோதிடம் குழுவிற்கு அனுப்பப்பட்டுவிட்டது.', 'mj-rate-' + curSid);
    } catch (_) {}
  }

  function fireCustomerSubmittedNotification(sid) {
    const title = '✨ முருகேசன் ஜோதிடம்';
    const msg = 'விரைவில் எங்கள் முருகேசன் ஜோதிடம் வாடிக்கையாளர் மைய அதிகாரி உங்களைத் தொடர்பு கொள்வார்.';

    // 1. In-app top slide-down notification banner (always works on Mobile & APK!)
    try {
      let toast = document.getElementById('mjPubNotifBanner');
      if (toast) toast.remove();
      toast = document.createElement('div');
      toast.id = 'mjPubNotifBanner';
      toast.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:200200;width:calc(100% - 24px);max-width:440px;background:linear-gradient(135deg,#065F46,#047857);color:#FFFFFF;border:2px solid #FDE68A;border-radius:16px;padding:12px 14px;box-shadow:0 16px 38px rgba(0,0,0,0.4);font-family:"Noto Sans Tamil",sans-serif;display:flex;align-items:flex-start;gap:10px;';
      toast.innerHTML = ''
        + '<img src="./icon-192.png?v=3.0" alt="Astro Murugesan" style="width:40px;height:40px;border-radius:10px;border:1.5px solid #FDE68A;flex-shrink:0;" />'
        + '<div style="flex:1;min-width:0;">'
        + '  <div style="font-size:13px;font-weight:900;color:#FDE68A;">🔔 ' + title + ' • ' + (sid || '') + '</div>'
        + '  <div style="font-size:12.5px;font-weight:700;line-height:1.45;margin-top:2px;">' + msg + '</div>'
        + '</div>'
        + '<button type="button" onclick="this.parentElement.remove()" style="background:rgba(255,255,255,0.2);border:none;color:#fff;width:26px;height:26px;border-radius:8px;font-size:15px;cursor:pointer;flex-shrink:0;">×</button>';
      document.body.appendChild(toast);
      if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
      setTimeout(() => { try { if (toast && toast.parentElement) toast.remove(); } catch (_) {} }, 9000);
    } catch (_) {}

    // 2. Native Browser / Mobile PWA Notification (when supported & permitted)
    try {
      if (typeof Notification !== 'undefined') {
        const sendNative = () => {
          if (navigator.serviceWorker && navigator.serviceWorker.ready) {
            navigator.serviceWorker.ready.then((reg) => {
              if (reg && reg.showNotification) {
                reg.showNotification(title, {
                  body: msg,
                  icon: './icon-192.png?v=3.0',
                  badge: './icon-192.png?v=3.0',
                  tag: 'mj-pub-submitted-' + (sid || '1')
                });
              } else {
                new Notification(title, { body: msg, icon: './icon-192.png?v=3.0' });
              }
            }).catch(() => {
              try { new Notification(title, { body: msg, icon: './icon-192.png?v=3.0' }); } catch (_) {}
            });
          } else {
            new Notification(title, { body: msg, icon: './icon-192.png?v=3.0' });
          }
        };
        if (Notification.permission === 'granted') {
          sendNative();
        } else if (Notification.permission === 'default') {
          Notification.requestPermission().then((p) => { if (p === 'granted') sendNative(); }).catch(() => {});
        }
      }
    } catch (_) {}
  }

  function watchSession(sid) {
    const db = getDb();
    if (!db || !sid) return;
    if (unsub) { try { unsub(); } catch (e) {} unsub = null; }
    unsub = db.collection('desk_live_sessions').doc(sid).onSnapshot((doc) => {
      if (!doc.exists) {
        clearSession();
        return;
      }
      const nextData = doc.data();
      if (nextData && nextData.status && nextData.status !== lastNotifiedStatus) {
        if (lastNotifiedStatus && nextData.status === 'converted_order') {
          showCustomerNotification('👳 ஜோதிடர் ஒதுக்கப்பட்டார்', 'உங்கள் ஜாதகம் ஜோதிடர் ' + (nextData.astrologerName || '') + ' அவர்களுக்கு அனுப்பப்பட்டுவிட்டது!', 'mj-ord-' + sid);
        } else if (lastNotifiedStatus && nextData.status === 'active') {
          showCustomerNotification('📞 ஜோதிடர் இணைந்துவிட்டார்!', 'ஜோதிடர் ' + (nextData.astrologerName || '') + ' உங்களுடன் நேரலை அழைப்பில் இணைகிறார்!', 'mj-act-' + sid);
        } else if (nextData.status === 'delivered_to_customer' && lastNotifiedStatus !== 'delivered_to_customer') {
          showCustomerNotification('🎉 உங்கள் ஜாதகப் பலன் தயார்!', 'முருகேசன் ஜோதிடம் முழுப் பலன்கள் & பரிகாரங்களை இப்போதே பார்க்கலாம்.', 'mj-del-' + sid);
        }
        lastNotifiedStatus = nextData.status;
      }
      curData = nextData;
      renderCurrentView();
      if (!tickIv) tickIv = setInterval(() => {
        if (curData && curData.status === 'active') {
          const tEl = document.getElementById('mplTimerBadge');
          if (tEl) tEl.textContent = '⏱ ' + fmtMMSS(getRemSec(curData));
        }
      }, 1000);
    }, () => {});
  }

  function clearSession() {
    if (unsub) { try { unsub(); } catch (e) {} unsub = null; }
    if (window.mjVoiceCall && window.mjVoiceCall.isActive()) window.mjVoiceCall.hangup();
    curSid = '';
    curData = null;
    try { localStorage.removeItem(LS_SID); } catch (e) {}
    renderRequestForm();
  }

  function renderCurrentView() {
    const body = document.getElementById('mplBody');
    if (!body || !curData) return;

    if (curData.status === 'requested') {
      document.getElementById('mplTitle').textContent = '✅ விவரம் வெற்றிகரமாக அனுப்பப்பட்டது';
      document.getElementById('mplSub').textContent = 'கோரிக்கை எண்: ' + curSid;
      body.innerHTML = ''
        + '<div style="background:linear-gradient(135deg,#ECFDF5,#FFFBEB);border:2px solid #10B981;border-radius:16px;padding:18px;text-align:center;">'
        + renderProgressTracker(2)
        + '  <div style="font-size:34px;margin-bottom:6px;">🙏</div>'
        + '  <div style="font-size:15.5px;font-weight:900;color:#065F46;line-height:1.45;">விரைவில் எங்கள் முருகேசன் ஜோதிடம் வாடிக்கையாளர் மைய அதிகாரி உங்களைத் தொடர்பு கொள்வார்.</div>'
        + '  <p style="font-size:12.5px;color:#475569;margin-top:10px;line-height:1.6;">உங்கள் விவரம் Consulting Desk-இல் பாதுகாப்பாகப் பதிவாகிவிட்டது (<strong>' + curSid + '</strong>). ஜோதிடர் இணைத்தவுடன் <strong>இதே திரையில் நேரலை அழைப்பு தானாகத் திறக்கும்</strong>.</p>'
        + '  <button type="button" onclick="mjPublicLive.clearSession()" style="margin-top:14px;padding:9px 14px;border-radius:10px;border:1px solid #CBD5E1;background:#fff;color:#475569;font-size:12px;font-weight:700;cursor:pointer;">புதிய கோரிக்கை அனுப்பு</button>'
        + '</div>';
      return;
    }

    if (curData.status === 'delivered_to_customer') {
      document.getElementById('mplTitle').textContent = '🎉 உங்கள் ஜாதகப் பலன் தயார்!';
      document.getElementById('mplSub').textContent = 'ஆர்டர் எண்: ' + (curData.convertedOrderId || curSid);
      const escTxt = (t) => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>');
      const rated = Number(curData.customerRating || 0);
      body.innerHTML = ''
        + '<div style="background:#FFFFFF;border:2px solid #F59E0B;border-radius:16px;padding:15px;">'
        + renderProgressTracker(4)
        + '  <div style="font-size:14.5px;font-weight:900;color:#4A0716;margin-bottom:8px;">📜 முருகேசன் ஜோதிடம் — அங்கீகரிக்கப்பட்ட பலன்கள்</div>'
        + '  <div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:12px;padding:11px;font-size:13px;color:#1E293B;line-height:1.65;">' + (escTxt(curData.deliveredPrediction) || 'பலன் விவரம் WhatsApp / PDF வழியாகவும் அனுப்பப்பட்டுள்ளது.') + '</div>'
        + (curData.deliveredRemedies ? ('  <div style="margin-top:10px;background:#ECFDF5;border:1px solid #A7F3D0;border-radius:12px;padding:11px;font-size:12.5px;color:#065F46;line-height:1.6;"><strong>🛡️ பரிந்துரைக்கப்பட்ட பரிகாரங்கள்:</strong><br/>' + escTxt(curData.deliveredRemedies) + '</div>') : '')
        + '  <div style="margin-top:12px;padding-top:10px;border-top:1px dashed #CBD5E1;text-align:center;">'
        + (rated > 0
            ? '<div style="font-size:13px;font-weight:900;color:#059669;">🙏 உங்கள் மதிப்பீடு: ' + '⭐'.repeat(rated) + ' (' + rated + '/5) — நன்றி!</div>'
            : '<div style="font-size:12px;font-weight:800;color:#334155;margin-bottom:6px;">எங்கள் ஆலோசனைக்கு உங்கள் மதிப்பீடு (1-Tap):</div>'
              + '<input id="mplRatingNote" type="text" placeholder="உங்கள் கருத்து (விருப்பம்)..." style="width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #CBD5E1;border-radius:9px;font-size:12px;margin-bottom:8px;" />'
              + '<div style="display:flex;justify-content:center;gap:6px;">'
              + [1,2,3,4,5].map(n => '<button type="button" onclick="mjPublicLive.submitRating(' + n + ')" style="padding:7px 10px;border-radius:9px;border:1px solid #F59E0B;background:#FFFBEB;font-size:13px;font-weight:900;cursor:pointer;">' + n + '⭐</button>').join('')
              + '</div>')
        + '  </div>'
        + '  <button type="button" onclick="mjPublicLive.clearSession()" style="margin-top:14px;width:100%;padding:10px;border:none;border-radius:10px;background:#0F172A;color:#FDE68A;font-size:13px;font-weight:800;cursor:pointer;">புதிய ஆலோசனை கோரிக்கை</button>'
        + '</div>';
      return;
    }
    if (curData.status === 'converted_order') {
      document.getElementById('mplTitle').textContent = '👳 ஜோதிடருக்கு ஆர்டர் அனுப்பப்பட்டது';
      document.getElementById('mplSub').textContent = 'ஆர்டர் எண்: ' + (curData.convertedOrderId || curSid);
      body.innerHTML = ''
        + '<div style="background:#ECFDF5;border:1.5px solid #6EE7B7;border-radius:16px;padding:16px;text-align:center;">'
        + renderProgressTracker(3)
        + '  <div style="font-size:15px;font-weight:900;color:#065F46;">உங்கள் ஜாதக விவரம் ஜோதிடருக்கு அனுப்பப்பட்டுவிட்டது!</div>'
        + '  <div style="font-size:12.5px;color:#334155;margin-top:6px;line-height:1.6;">ஜோதிடர்: <strong>' + (curData.astrologerName || 'முருகேசன் ஜோதிடர் குழு') + '</strong><br/>ஆர்டர் எண்: <strong>' + (curData.convertedOrderId || curSid) + '</strong><br/>பலன் தயாரானதும் <strong>இங்கேயே உடனே நோட்டிஃபிகேஷன் வரும்</strong>!</div>'
        + '  <button type="button" onclick="mjPublicLive.clearSession()" style="margin-top:14px;padding:9px 16px;border:1px solid #CBD5E1;border-radius:10px;background:#fff;color:#475569;font-size:12px;font-weight:700;cursor:pointer;">புதிய கோரிக்கை அனுப்பு</button>'
        + '</div>';
      return;
    }
    if (curData.status === 'rejected_by_owner' || curData.status === 'ended_by_owner' || curData.status === 'dismissed') {
      if (window.mjVoiceCall && window.mjVoiceCall.isActive()) window.mjVoiceCall.hangup();
      document.getElementById('mplTitle').textContent = curData.status === 'rejected_by_owner' ? '❌ கோரிக்கை நிராகரிக்கப்பட்டது' : '✅ ஆலோசனை நிறைவடைந்தது';
      document.getElementById('mplSub').textContent = 'முருகேசன் ஜோதிடம் • 7418609681';
      body.innerHTML = ''
        + '<div style="background:#fff;border:1.5px solid #E2E8F0;border-radius:16px;padding:18px;text-align:center;">'
        + '  <div style="font-size:15px;font-weight:800;color:#5C0B1B;">' + (curData.status === 'rejected_by_owner' ? 'தற்போது ஜோதிடர்கள் பிஸியாக உள்ளனர். சற்று நேரம் கழித்து முயற்சிக்கவும்.' : '🙏 ஆலோசனையில் இணைந்தமைக்கு நன்றி!') + '</div>'
        + '  <div style="font-size:12.5px;color:#475569;margin-top:6px;">உதவிக்கு: <strong>7418609681</strong></div>'
        + '  <button type="button" onclick="mjPublicLive.clearSession()" style="margin-top:14px;padding:10px 16px;border-radius:11px;border:none;background:#047857;color:#fff;font-size:13px;font-weight:800;cursor:pointer;">புதிய நேரலை கோரிக்கை</button>'
        + '</div>';
      return;
    }

    // ACTIVE or PAUSED LIVE ROOM!
    document.getElementById('mplTitle').textContent = '👳 ' + (curData.astrologerName || 'ஜோதிடர்') + ' — நேரலை';
    document.getElementById('mplSub').innerHTML = '<span id="mplTimerBadge">⏱ ' + fmtMMSS(getRemSec(curData)) + '</span> • ' + (curData.status === 'paused' ? '⏸️ இடைநிறுத்தம்' : '🟢 நேரலை இணைப்பு');

    if (!document.getElementById('mplWaveStyle')) {
      const st = document.createElement('style');
      st.id = 'mplWaveStyle';
      st.textContent = '@keyframes mjWavePulse{0%,100%{transform:scaleY(0.35);opacity:0.55}50%{transform:scaleY(1);opacity:1}}'
        + '#mplWaveBars.live span{animation:mjWavePulse 1.1s ease-in-out infinite;}'
        + '#mplWaveBars span:nth-child(2n){animation-delay:0.18s;}'
        + '#mplWaveBars span:nth-child(3n){animation-delay:0.36s;}'
        + '#mplWaveBars span:nth-child(4n){animation-delay:0.52s;}';
      document.head.appendChild(st);
    }

    if (!document.getElementById('mplChatBox')) {
      const astroDisplay = esc(curData.astrologerName || 'முருகேசன் ஜோதிடர்');
      body.innerHTML = ''
        + '<div style="background:linear-gradient(180deg,#FAF6EE 0%,#FFFFFF 100%);border:1.5px solid rgba(200,155,60,0.35);border-radius:22px;padding:18px 14px 16px;text-align:center;box-shadow:0 10px 28px rgba(45,10,20,0.07);">'
        + '  <div style="width:76px;height:76px;margin:0 auto 10px;border-radius:50%;padding:3px;background:linear-gradient(135deg,#D4AF37,#FDE68A,#B48A3E);box-shadow:0 8px 20px rgba(180,138,62,0.28);">'
        + '    <img src="./icon-512.png?v=7.2" alt="ஜோதிடர்" style="width:100%;height:100%;border-radius:50%;object-fit:cover;background:#2D0A14;border:2px solid #FFFDF9;" />'
        + '  </div>'
        + '  <div style="font-size:16px;font-weight:900;color:#2D0A14;letter-spacing:-0.01em;">' + astroDisplay + '</div>'
        + '  <div style="font-size:11.5px;font-weight:700;color:#8A6A2F;margin-top:2px;">மூத்த ஜோதிடர் • நேரலையில்</div>'
        + '  <div id="mplVoiceState" style="display:inline-flex;align-items:center;gap:6px;margin-top:10px;padding:6px 14px;border-radius:999px;background:#ECFDF5;border:1px solid #A7F3D0;font-size:12px;font-weight:800;color:#065F46;">📞 ஜோதிடர் தயார் — குரல் அழைப்பில் இணையவும்</div>'
        + '  <div id="mplWaveBars" style="height:34px;margin:14px auto 12px;display:flex;align-items:center;justify-content:center;gap:4px;">'
        + '    <span style="width:3.5px;height:14px;border-radius:99px;background:#D4AF37;"></span>'
        + '    <span style="width:3.5px;height:22px;border-radius:99px;background:#C89B3C;"></span>'
        + '    <span style="width:3.5px;height:30px;border-radius:99px;background:#B48A3E;"></span>'
        + '    <span style="width:3.5px;height:18px;border-radius:99px;background:#D4AF37;"></span>'
        + '    <span style="width:3.5px;height:34px;border-radius:99px;background:#9A6B16;"></span>'
        + '    <span style="width:3.5px;height:24px;border-radius:99px;background:#C89B3C;"></span>'
        + '    <span style="width:3.5px;height:32px;border-radius:99px;background:#B48A3E;"></span>'
        + '    <span style="width:3.5px;height:18px;border-radius:99px;background:#D4AF37;"></span>'
        + '    <span style="width:3.5px;height:28px;border-radius:99px;background:#C89B3C;"></span>'
        + '    <span style="width:3.5px;height:20px;border-radius:99px;background:#D4AF37;"></span>'
        + '    <span style="width:3.5px;height:12px;border-radius:99px;background:#E5C158;"></span>'
        + '  </div>'
        + '  <div id="mplAudioRouteRow" style="display:none;justify-content:center;align-items:center;gap:14px;margin:8px 0 14px;flex-wrap:wrap;">'
        + '    <div style="display:flex;flex-direction:column;align-items:center;gap:4px;">'
        + '      <button type="button" id="mplEarBtn" onclick="mjPublicLive.setAudioRoute(\'earpiece\')" style="width:48px;height:48px;border-radius:50%;border:1.5px solid #047857;background:#047857;color:#fff;font-size:19px;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(4,120,87,0.2);">📱</button>'
        + '      <span style="font-size:10.5px;font-weight:800;color:#2D0A14;">காது ஒலி</span>'
        + '    </div>'
        + '    <div style="display:flex;flex-direction:column;align-items:center;gap:4px;">'
        + '      <button type="button" id="mplSpkBtn" onclick="mjPublicLive.setAudioRoute(\'speaker\')" style="width:48px;height:48px;border-radius:50%;border:1.5px solid #D6CFC2;background:#fff;color:#1F1614;font-size:19px;cursor:pointer;display:flex;align-items:center;justify-content:center;">🔊</button>'
        + '      <span style="font-size:10.5px;font-weight:800;color:#2D0A14;">ஸ்பீக்கர்</span>'
        + '    </div>'
        + '    <div style="display:flex;flex-direction:column;align-items:center;gap:4px;">'
        + '      <button type="button" id="mplGuardBtn" onclick="mjPublicLive.lockEarScreen()" style="width:48px;height:48px;border-radius:50%;border:1.5px solid #2D0A14;background:#1F1614;color:#FDE68A;font-size:19px;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(31,22,20,0.25);">🔒</button>'
        + '      <span style="font-size:10.5px;font-weight:800;color:#2D0A14;">திரை பூட்டு</span>'
        + '    </div>'
        + '    <div style="display:flex;flex-direction:column;align-items:center;gap:4px;">'
        + '      <button type="button" id="mplMuteBtn" onclick="mjPublicLive.toggleMute()" style="display:none;width:48px;height:48px;border-radius:50%;border:1.5px solid #D6CFC2;background:#fff;color:#047857;font-size:18px;cursor:pointer;align-items:center;justify-content:center;">🎤</button>'
        + '      <span id="mplMuteLbl" style="display:none;font-size:10.5px;font-weight:800;color:#2D0A14;">மைக்</span>'
        + '    </div>'
        + '  </div>'
        + '  <button type="button" id="mplCallBtn" onclick="mjPublicLive.toggleVoiceCall()" style="width:100%;padding:13px 16px;border-radius:14px;border:none;background:linear-gradient(135deg,#047857,#065F46);color:#fff;font-size:14px;font-weight:900;cursor:pointer;box-shadow:0 8px 20px rgba(4,120,87,0.24);">📞 குரல் அழைப்பில் இணை</button>'
        + '  <div style="font-size:10.5px;font-weight:700;color:#78716C;margin-top:9px;line-height:1.45;">🛡️ 100% பாதுகாப்பான நேரலை ஆலோசனை • ஆப் வழியாகப் பேசினால் மட்டுமே முழு பாதுகாப்பு</div>'
        + '</div>'
        + '<div id="mplLeakWarn" style="display:none;background:#FEF2F2;color:#B91C1C;padding:6px 10px;border-radius:8px;font-size:11.5px;font-weight:700;text-align:center;">🛡️ தனிப்பட்ட எண் / UPI பகிரக் கூடாது!</div>'
        + '<details id="mplChatDrawer" style="margin-top:10px;background:#FFFFFF;border:1px solid rgba(180,138,62,0.24);border-radius:16px;padding:10px 12px;">'
        + '  <summary style="font-size:12.5px;font-weight:800;color:#3B0D19;cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;">'
        + '    <span>💬 கேள்வி எழுதி அனுப்பு (Chat)</span>'
        + '    <span style="font-size:11px;color:#8A6A2F;">திற ▾</span>'
        + '  </summary>'
        + '  <div id="mplChatBox" style="margin-top:10px;min-height:110px;max-height:26dvh;overflow-y:auto;background:#FAF7F2;border:1px solid #EAE3D5;border-radius:12px;padding:9px;display:flex;flex-direction:column;gap:7px;"></div>'
        + '  <div style="display:flex;gap:7px;margin-top:8px;">'
        + '    <input id="mplChatInp" type="text" placeholder="உங்கள் கேள்வியை எழுதுங்கள்..." style="flex:1;padding:9px 11px;border:1.5px solid #D6CFC2;border-radius:11px;font-size:13px;font-family:inherit;background:#FFFFFF;" />'
        + '    <button type="button" onclick="mjPublicLive.sendChat()" style="padding:9px 14px;border:none;border-radius:11px;background:#3B0D19;color:#FDE68A;font-size:12.5px;font-weight:800;cursor:pointer;">அனுப்பு</button>'
        + '  </div>'
        + '</details>';
    }

    const box = document.getElementById('mplChatBox');
    if (box) {
      box.innerHTML = '';
      (curData.messages || []).forEach((m) => {
        const d = document.createElement('div');
        const isMe = m.sender === 'customer';
        const isSys = m.sender === 'system';
        d.style.cssText = isSys
          ? 'align-self:center;background:#FFFBEB;color:#92400E;border:1px solid #FDE68A;padding:6px 10px;border-radius:10px;font-size:11.5px;font-weight:700;text-align:center;'
          : (isMe
            ? 'align-self:flex-end;max-width:85%;background:#047857;color:#fff;padding:8px 12px;border-radius:14px 14px 4px 14px;font-size:13px;line-height:1.45;'
            : 'align-self:flex-start;max-width:85%;background:#F8FAFC;color:#111827;border:1px solid #E2E8F0;padding:8px 12px;border-radius:14px 14px 14px 4px;font-size:13px;line-height:1.45;');
        d.textContent = m.text || '';
        box.appendChild(d);
      });
      box.scrollTop = box.scrollHeight;
    }
  }

  async function toggleVoiceCall() {
    const db = getDb();
    if (!db || !curSid || !window.mjVoiceCall) return;
    const btn = document.getElementById('mplCallBtn');
    const muteBtn = document.getElementById('mplMuteBtn');
    const stEl = document.getElementById('mplVoiceState');
    const routeRow = document.getElementById('mplAudioRouteRow');
    const waveEl = document.getElementById('mplWaveBars');
    const muteLbl = document.getElementById('mplMuteLbl');
    if (window.mjVoiceCall.isActive()) {
      window.mjVoiceCall.hangup();
      if (stEl) stEl.textContent = '🔴 குரல் அழைப்பு துண்டிக்கப்பட்டது';
      if (btn) {
        btn.textContent = '📞 குரல் அழைப்பில் இணை';
        btn.style.background = 'linear-gradient(135deg,#047857,#065F46)';
      }
      if (muteBtn) muteBtn.style.display = 'none';
      if (muteLbl) muteLbl.style.display = 'none';
      if (routeRow) routeRow.style.display = 'none';
      if (waveEl) waveEl.classList.remove('live');
      return;
    }
    await window.mjVoiceCall.startCall(db, curSid, 'customer', (st, msg) => {
      const rr = document.getElementById('mplAudioRouteRow');
      const wb = document.getElementById('mplWaveBars');
      const ml = document.getElementById('mplMuteLbl');
      if (stEl && msg) stEl.textContent = msg;
      if (st === 'connected' || st === 'waiting' || st === 'connecting') {
        if (muteBtn) muteBtn.style.display = 'flex';
        if (ml) ml.style.display = 'block';
        if (rr) rr.style.display = 'flex';
        if (wb) wb.classList.add('live');
        if (btn) {
          btn.textContent = '🔴 அழைப்பு துண்டி';
          btn.style.background = 'linear-gradient(135deg,#991B1B,#B91C1C)';
        }
      } else {
        if (muteBtn) muteBtn.style.display = 'none';
        if (ml) ml.style.display = 'none';
        if (rr) rr.style.display = 'none';
        if (wb) wb.classList.remove('live');
        if (btn) {
          btn.textContent = '📞 குரல் அழைப்பில் இணை';
          btn.style.background = 'linear-gradient(135deg,#047857,#065F46)';
        }
      }
    });
  }

  function toggleMute() {
    if (!window.mjVoiceCall) return;
    const m = window.mjVoiceCall.toggleMute();
    const b = document.getElementById('mplMuteBtn');
    const l = document.getElementById('mplMuteLbl');
    if (b) {
      b.textContent = m ? '🔇' : '🎤';
      b.style.background = m ? '#FEF2F2' : '#fff';
      b.style.borderColor = m ? '#DC2626' : '#D6CFC2';
    }
    if (l) l.textContent = m ? 'மியூட்' : 'மைக்';
  }

  async function sendChat() {
    const db = getDb();
    const inp = document.getElementById('mplChatInp');
    const warn = document.getElementById('mplLeakWarn');
    if (!db || !curSid || !curData || curData.status !== 'active' || !inp) return;
    const txt = inp.value.trim();
    if (!txt) return;
    if (hasLeak(txt)) { if (warn) warn.style.display = 'block'; return; }
    if (warn) warn.style.display = 'none';
    inp.value = '';
    try {
      await db.collection('desk_live_sessions').doc(curSid).update({
        messages: firebase.firestore.FieldValue.arrayUnion({ sender: 'customer', text: txt, ts: Date.now() })
      });
    } catch (e) {}
  }

  let incomingUnsub = null;
  let lastIncomingPhone = '';
  function startIncomingCallWatcher() {
    const db = getDb();
    const prof = getSavedPublicProfile();
    const cleanPh = String(prof.phone || '').replace(/[^0-9]/g, '').slice(-10);
    if (!db || cleanPh.length < 10) return;
    if (incomingUnsub && lastIncomingPhone === cleanPh) return;
    if (incomingUnsub) { try { incomingUnsub(); } catch (_) {} incomingUnsub = null; }
    lastIncomingPhone = cleanPh;
    try {
      incomingUnsub = db.collection('desk_live_sessions')
        .where('customerPhone', '==', cleanPh)
        .onSnapshot((snap) => {
          const activeDocs = [];
          snap.forEach((doc) => {
            const d = doc.data() || {};
            if (d.status === 'active' || d.status === 'paused') {
              activeDocs.push({ id: doc.id, data: d });
            }
          });
          if (!activeDocs.length) return;
          activeDocs.sort((a, b) => {
            const ta = a.data.updatedAt && a.data.updatedAt.toMillis ? a.data.updatedAt.toMillis() : 0;
            const tb = b.data.updatedAt && b.data.updatedAt.toMillis ? b.data.updatedAt.toMillis() : 0;
            return tb - ta;
          });
          const latest = activeDocs[0];
          if (latest && latest.id && latest.id !== curSid) {
            curSid = latest.id;
            try { localStorage.setItem(LS_SID, curSid); } catch (_) {}
            watchSession(curSid);
            const modal = ensureModal();
            if (modal.style.display !== 'flex') {
              modal.style.display = 'flex';
            }
            if (window.mjVoiceCall && window.mjVoiceCall.playStatusTone) {
              try { window.mjVoiceCall.playStatusTone('connect'); } catch (_) {}
            }
          }
        }, () => {});
    } catch (_) {}
  }

  function bootPublicLive() {
    injectLauncher();
    setTimeout(startIncomingCallWatcher, 1200);
    setInterval(startIncomingCallWatcher, 5000);
  }

  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', bootPublicLive);
  else bootPublicLive();

    function setAudioRoute(mode) {
    if (!window.mjVoiceCall || !window.mjVoiceCall.setAudioOutput) return;
    window.mjVoiceCall.setAudioOutput(mode);
    const eb = document.getElementById('mplEarBtn');
    const sb = document.getElementById('mplSpkBtn');
    if (eb && sb) {
      const isEar = mode === 'earpiece';
      eb.style.background = isEar ? '#047857' : '#fff';
      eb.style.color = isEar ? '#fff' : '#0F172A';
      eb.style.borderColor = isEar ? '#047857' : '#CBD5E1';
      sb.style.background = isEar ? '#fff' : '#047857';
      sb.style.color = isEar ? '#0F172A' : '#fff';
      sb.style.borderColor = isEar ? '#CBD5E1' : '#047857';
    }
  }

  function lockEarScreen() {
    if (window.mjVoiceCall && window.mjVoiceCall.showEarGuard) {
      window.mjVoiceCall.showEarGuard();
    }
  }

  window.mjPublicLive = { openModal, openConsultWithDetails, handleJathagamUpload, submitRating, closeModal, submitRequest, clearSession, toggleVoiceCall, toggleMute, setAudioRoute, lockEarScreen, sendChat };
})();
