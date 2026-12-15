/* ============================================================================
   Murugesan Jodhidam Public App — Live Consultation Request & Auto-Connect (v1.9)
   Sends request to Master App -> Auto-opens HD Voice Call + Chat on Master Connect
   ============================================================================ */
(function () {
  if (window.mjPublicLive) return;

  const LS_SID = 'mj_public_active_live_sid_v1';
  const DESK_R2_UPLOAD_URL = 'https://murugesan-jodhidam-consulting-desk.karan812291.workers.dev/api/r2/upload-jathagam';
  let unsub = null;
  let curSid = '';
  let curData = null;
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
    if (document.getElementById('mjPubLiveFab')) return;
    const btn = document.createElement('button');
    btn.id = 'mjPubLiveFab';
    btn.type = 'button';
    btn.style.cssText = 'position:fixed;right:14px;bottom:18px;z-index:99950;display:inline-flex;align-items:center;gap:7px;padding:12px 16px;border-radius:999px;border:2px solid #FDE68A;background:linear-gradient(135deg,#047857 0%,#065F46 100%);color:#FFFFFF;font-family:"Noto Sans Tamil",sans-serif;font-size:13px;font-weight:800;box-shadow:0 12px 28px rgba(4,120,87,0.45);cursor:pointer;';
    btn.innerHTML = '📞 <span>நேரலை ஜோதிடர் அழைப்பு</span>';
    btn.onclick = openModal;
    document.body.appendChild(btn);
  }

  function ensureModal() {
    let m = document.getElementById('mjPubLiveModal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'mjPubLiveModal';
    m.style.cssText = 'position:fixed;inset:0;z-index:99985;background:rgba(15,23,42,0.78);display:none;align-items:flex-end;justify-content:center;font-family:"Noto Sans Tamil",sans-serif;';
    m.innerHTML = ''
      + '<div style="width:100%;max-width:540px;max-height:92dvh;background:#F6F3EC;border-radius:24px 24px 0 0;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 24px 60px rgba(0,0,0,0.45);">'
      + '  <div style="background:linear-gradient(135deg,#3D0611,#5C0B1B);color:#fff;padding:14px 16px;border-bottom:2px solid #F59E0B;display:flex;align-items:center;justify-content:space-between;gap:8px;">'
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
      + '    <div><label style="display:block;font-size:11.5px;font-weight:800;margin-bottom:3px;color:#1E293B;">அழைப்பு நேரம்</label><select id="mplMins" style="width:100%;box-sizing:border-box;padding:9px;border:1.5px solid #CBD5E1;border-radius:10px;font-size:12.5px;background:#fff;font-family:inherit;"><option value="10">10 நிமிடங்கள்</option><option value="15" selected>15 நிமிடங்கள்</option><option value="30">30 நிமிடங்கள்</option></select></div>'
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
      watchSession(sid);
    } catch (e) {
      renderRequestForm('❌ கோரிக்கை அனுப்ப முடியவில்லை: ' + (e.message || e.code));
    }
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
      curData = doc.data();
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
      document.getElementById('mplTitle').textContent = '⏳ அலுவலக ஒப்புதலுக்குக் காத்திருக்கிறது';
      document.getElementById('mplSub').textContent = 'கோரிக்கை எண்: ' + curSid;
      body.innerHTML = ''
        + '<div style="background:#FFFBEB;border:1.5px solid #F59E0B;border-radius:16px;padding:18px;text-align:center;">'
        + '  <div style="font-size:32px;margin-bottom:8px;">⏳</div>'
        + '  <div style="font-size:15px;font-weight:800;color:#92400E;">உங்கள் கோரிக்கை அலுவலகத்திற்குச் சென்றுவிட்டது!</div>'
        + '  <p style="font-size:12.5px;color:#475569;margin-top:8px;line-height:1.6;">அலுவலகம் ஜோதிடரை இணைத்த அடுத்த நொடியே <strong>இதே திரையில் நேரலை குரல் அழைப்பு தானாகத் திறக்கும்</strong>. இந்தப் பக்கத்தை மூட வேண்டாம்.</p>'
        + '  <button type="button" onclick="mjPublicLive.clearSession()" style="margin-top:14px;padding:9px 14px;border-radius:10px;border:1px solid #CBD5E1;background:#fff;color:#475569;font-size:12px;font-weight:700;cursor:pointer;">புதிய கோரிக்கை அனுப்பு</button>'
        + '</div>';
      return;
    }

    if (curData.status === 'converted_order') {
      document.getElementById('mplTitle').textContent = '✅ ஜோதிடருக்கு ஆர்டர் அனுப்பப்பட்டது';
      document.getElementById('mplSub').textContent = 'ஆர்டர் எண்: ' + (curData.convertedOrderId || curSid);
      body.innerHTML = ''
        + '<div style="background:#ECFDF5;border:1.5px solid #6EE7B7;border-radius:16px;padding:18px;text-align:center;">'
        + '  <div style="font-size:34px;margin-bottom:6px;">📋</div>'
        + '  <div style="font-size:15px;font-weight:900;color:#065F46;">உங்கள் ஜாதக விவரம் ஜோதிடருக்கு அனுப்பப்பட்டுவிட்டது!</div>'
        + '  <div style="font-size:12.5px;color:#334155;margin-top:6px;line-height:1.6;">ஜோதிடர்: <strong>' + (curData.astrologerName || 'முருகேசன் ஜோதிடர் குழு') + '</strong><br/>ஆர்டர் எண்: <strong>' + (curData.convertedOrderId || curSid) + '</strong></div>'
        + '  <button type="button" onclick="mjPublicLive.clearSession()" style="margin-top:14px;padding:10px 18px;border:none;border-radius:10px;background:#059669;color:#fff;font-size:13px;font-weight:800;cursor:pointer;">புதிய கோரிக்கை அனுப்பு</button>'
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

    if (!document.getElementById('mplChatBox')) {
      body.innerHTML = ''
        + '<div style="background:#ECFDF5;border:1.5px solid #A7F3D0;border-radius:14px;padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">'
        + '  <div style="background:#FFFBEB;border:1.5px solid #F59E0B;border-radius:11px;padding:8px 10px;margin-bottom:8px;font-size:11.5px;font-weight:700;color:#92400E;line-height:1.5;">🔒 பாதுகாப்புக்காக இந்த அழைப்பு பதிவு செய்யப்படுகிறது • ⚠️ ஜோதிடருக்குத் தனிப்பட்ட முறையில் GPay/பணம் அனுப்ப வேண்டாம் — ஆப் வழியாகப் பேசினால் மட்டுமே 100% பணப் பாதுகாப்பு.</div>'
      + '  <div id="mplVoiceState" style="font-size:12.5px;font-weight:800;color:#065F46;">📞 ஜோதிடர் தயார் — குரல் அழைப்பில் இணையவும்</div>'
        + '  <div style="display:flex;gap:6px;">'
        + '    <button type="button" id="mplMuteBtn" onclick="mjPublicLive.toggleMute()" style="display:none;padding:7px 10px;border-radius:9px;border:1px solid #047857;background:#fff;color:#047857;font-size:12px;font-weight:800;cursor:pointer;">🎤 Mic: ON</button>'
        + '    <button type="button" id="mplCallBtn" onclick="mjPublicLive.toggleVoiceCall()" style="padding:8px 13px;border-radius:10px;border:none;background:#047857;color:#fff;font-size:12.5px;font-weight:800;cursor:pointer;">📞 குரல் அழைப்பில் இணை</button>'
        + '  </div>'
        + '</div>'
        + '<div id="mplLeakWarn" style="display:none;background:#FEF2F2;color:#B91C1C;padding:6px 10px;border-radius:8px;font-size:11.5px;font-weight:700;text-align:center;">🛡️ தனிப்பட்ட எண் / UPI பகிரக் கூடாது!</div>'
        + '<div id="mplChatBox" style="min-height:220px;max-height:42dvh;overflow-y:auto;background:#fff;border:1px solid #E2E8F0;border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:8px;"></div>'
        + '<div style="display:flex;gap:7px;">'
        + '  <input id="mplChatInp" type="text" placeholder="உங்கள் கேள்வியை எழுதுங்கள்..." style="flex:1;padding:10px 12px;border:1.5px solid #CBD5E1;border-radius:11px;font-size:13.5px;font-family:inherit;" />'
        + '  <button type="button" onclick="mjPublicLive.sendChat()" style="padding:10px 14px;border:none;border-radius:11px;background:#5C0B1B;color:#fff;font-size:13px;font-weight:800;cursor:pointer;">அனுப்பு</button>'
        + '</div>';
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
    if (window.mjVoiceCall.isActive()) {
      window.mjVoiceCall.hangup();
      if (stEl) stEl.textContent = '🔴 குரல் அழைப்பு துண்டிக்கப்பட்டது';
      if (btn) btn.textContent = '📞 குரல் அழைப்பில் இணை';
      if (muteBtn) muteBtn.style.display = 'none';
      return;
    }
    await window.mjVoiceCall.startCall(db, curSid, 'customer', (st, msg) => {
      if (stEl && msg) stEl.textContent = msg;
      if (st === 'connected' || st === 'waiting' || st === 'connecting') {
        if (muteBtn) muteBtn.style.display = 'inline-flex';
        if (btn) btn.textContent = '🔴 அழைப்பு துண்டி';
      } else {
        if (muteBtn) muteBtn.style.display = 'none';
        if (btn) btn.textContent = '📞 குரல் அழைப்பில் இணை';
      }
    });
  }

  function toggleMute() {
    if (!window.mjVoiceCall) return;
    const m = window.mjVoiceCall.toggleMute();
    const b = document.getElementById('mplMuteBtn');
    if (b) b.textContent = m ? '🔇 Mute: ON' : '🎤 Mic: ON';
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

  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', injectLauncher);
  else injectLauncher();

  window.mjPublicLive = { openModal, openConsultWithDetails, handleJathagamUpload, closeModal, submitRequest, clearSession, toggleVoiceCall, toggleMute, sendChat };
})();
