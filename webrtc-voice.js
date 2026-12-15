/* ============================================================================
   Murugesan Consulting Desk — In-App HD Voice Call + Anti-Poaching Engine
   v1.65 — WebRTC Call + Real-Time Presence + Connect-Only Timer + Call Timeline
           + Auto Recording + Master Silent Listen-In + Voice Leak Radar
   ============================================================================ */
(function () {
  if (window.mjVoiceCall) return;

  const ICE_CFG = {
    iceCandidatePoolSize: 4,
    iceTransportPolicy: 'all',
    iceServers: [
      { urls: 'stun:stun.cloudflare.com:3478' },
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      {
        urls: [
          'turn:openrelay.metered.ca:80',
          'turn:openrelay.metered.ca:443',
          'turn:openrelay.metered.ca:443?transport=tcp',
          'turns:openrelay.metered.ca:443?transport=tcp'
        ],
        username: 'openrelayproject',
        credential: 'openrelayproject'
      }
    ]
  };

  let cachedIceCfg = null;
  let cachedIceAt = 0;
  async function getDynamicIceConfig() {
    if (cachedIceCfg && (Date.now() - cachedIceAt) < 10 * 60 * 1000) {
      return cachedIceCfg;
    }
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const t = ctrl ? setTimeout(() => ctrl.abort(), 2500) : null;
      const res = await fetch(
        'https://murugesan-jodhidam-consulting-desk.karan812291.workers.dev/api/rtc/ice-servers',
        ctrl ? { signal: ctrl.signal } : {}
      );
      if (t) clearTimeout(t);
      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.iceServers) && data.iceServers.length) {
          cachedIceCfg = {
            iceCandidatePoolSize: 6,
            iceTransportPolicy: 'all',
            iceServers: data.iceServers
          };
          cachedIceAt = Date.now();
          return cachedIceCfg;
        }
      }
    } catch (_) {}
    return ICE_CFG;
  }

  let pc = null;
  let localStream = null;
  let remoteStream = null;
  let remoteAudio = null;
  let unsubSig = null;
  let activeDb = null;
  let activeSid = '';
  let activeRole = '';
  let appliedCands = new Set();
  let muted = false;
  let audioOutputMode = 'earpiece';
  let ringCtx = null;
  let ringIv = null;
  let liveConnectedFlag = false;
  let noticeAudio = null;
  let noticePlayedForSid = '';
  let noticeTimer = null;

  function primeRecordingNotice() {
    try {
      if (!noticeAudio) {
        noticeAudio = new Audio('./call-recording-notice.mp3?v=1.64');
        noticeAudio.preload = 'auto';
      }
      noticeAudio.muted = true;
      const p = noticeAudio.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          try { noticeAudio.pause(); noticeAudio.currentTime = 0; noticeAudio.muted = false; } catch (_) {}
        }).catch(() => { try { noticeAudio.muted = false; } catch (_) {} });
      } else {
        noticeAudio.muted = false;
      }
    } catch (_) {}
  }

  function stopRecordingNotice() {
    if (noticeTimer) { clearTimeout(noticeTimer); noticeTimer = null; }
    try {
      if (noticeAudio) { noticeAudio.pause(); noticeAudio.currentTime = 0; noticeAudio.onended = null; noticeAudio.onerror = null; }
    } catch (_) {}
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (_) {}
  }

  function playRecordingNotice(onDone) {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      stopRecordingNotice();
      if (typeof onDone === 'function') onDone();
    };
    noticeTimer = setTimeout(finish, 5500);
    try {
      if (!noticeAudio) {
        noticeAudio = new Audio('./call-recording-notice.mp3?v=1.64');
        noticeAudio.preload = 'auto';
      }
      noticeAudio.muted = false;
      noticeAudio.volume = 1.0;
      noticeAudio.currentTime = 0;
      noticeAudio.onended = finish;
      noticeAudio.onerror = () => fallbackSpeechNotice(finish);
      const p = noticeAudio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => fallbackSpeechNotice(finish));
      }
    } catch (_) {
      fallbackSpeechNotice(finish);
    }
  }

  function fallbackSpeechNotice(finish) {
    try {
      if ('speechSynthesis' in window) {
        const u = new SpeechSynthesisUtterance('வணக்கம், முருகேசன் ஜோதிடம். இந்த அழைப்பு பதிவு செய்யப்படுகிறது. This call is being recorded for quality purposes.');
        u.lang = 'ta-IN';
        u.rate = 0.95;
        u.onend = finish;
        u.onerror = finish;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
        return;
      }
    } catch (_) {}
    setTimeout(finish, 1200);
  }
  let lastSessionData = null;

  // Anti-Poaching: Mixed Recording + Silent Master Monitor + Voice Leak Radar
  let mixCtx = null;
  let mixDest = null;
  let mediaRec = null;
  let recChunks = [];
  let lastRecUrl = '';
  let lastRecSid = '';
  let speechRec = null;
  let lastLeakTs = 0;

  // Astrologer-side silent monitor peer (streams mixed audio to Master silently)
  let monAstroPc = null;
  let monAstroApplied = new Set();
  let monAstroActive = false;

  // Master-side silent listen-in peer (muted listener)
  let monMasterPc = null;
  let monMasterUnsub = null;
  let monMasterAudio = null;
  let monMasterSid = '';
  let monMasterApplied = new Set();
  let monMasterRec = null;
  let monMasterChunks = [];

  const VOICE_LEAK_RE = /(\b\d[\s-]*\d[\s-]*\d[\s-]*\d[\s-]*\d[\s-]*\d|whatsapp|வாட்ஸ்அப்|gpay|google\s*pay|கூகுள்\s*பே|phone\s*pe|போன்\s*பே|paytm|upi|personal\s*number|என்\s*நம்பர்|நம்பர்\s*எழுது|நேரடியா\s*கால்)/i;

  function ensureAudioEl(id) {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement('audio');
      el.id = id;
      el.autoplay = true;
      el.playsInline = true;
      el.style.display = 'none';
      document.body.appendChild(el);
    }
    return el;
  }

  function playStatusTone(kind) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      if (kind === 'connect') {
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        osc.frequency.setValueAtTime(880, ctx.currentTime + 0.11);
      } else {
        osc.frequency.setValueAtTime(520, ctx.currentTime);
        osc.frequency.setValueAtTime(340, ctx.currentTime + 0.14);
      }
      g.gain.setValueAtTime(0.11, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.34);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.35);
      setTimeout(() => { try { ctx.close(); } catch (e) {} }, 500);
    } catch (e) {}
  }

  function computeFrozenElapsed(d) {
    if (!d) return 0;
    let total = Number(d.elapsedSeconds) || 0;
    if (d.status === 'active' && d.callState === 'connected' && d.resumedAt) {
      const ms = d.resumedAt.toDate ? d.resumedAt.toDate().getTime() : Number(d.resumedAt);
      if (ms) total += Math.max(0, (Date.now() - ms) / 1000);
    }
    const dState = deriveLiveState(d);
    return Math.max(Math.floor(total), dState.elapsedSeconds || 0);
  }

  function pushCallEvent(docRef, type, text, extraFields) {
    if (!docRef) return Promise.resolve();
    const evObj = Object.assign({
      sender: 'sys_event',
      ts: Date.now(),
      type: String(type || 'info'),
      text: String(text || '')
    }, extraFields || {});
    return docRef.update({
      messages: firebase.firestore.FieldValue.arrayUnion(evObj)
    }).catch(() => {});
  }

  function startRingtone() {
    stopRingtone();
    stopCallBackgroundKeepAlive();
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ringCtx = new AC();
      const beep = () => {
        if (!ringCtx) return;
        try {
          if (ringCtx.state === 'suspended') ringCtx.resume();
          const osc = ringCtx.createOscillator();
          const g = ringCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(740, ringCtx.currentTime);
          osc.frequency.setValueAtTime(920, ringCtx.currentTime + 0.16);
          g.gain.setValueAtTime(0.14, ringCtx.currentTime);
          g.gain.exponentialRampToValueAtTime(0.001, ringCtx.currentTime + 0.45);
          osc.connect(g); g.connect(ringCtx.destination);
          osc.start(); osc.stop(ringCtx.currentTime + 0.46);
          if (navigator.vibrate) navigator.vibrate([260, 140, 260]);
        } catch (e) {}
      };
      beep();
      ringIv = setInterval(beep, 1800);
    } catch (e) {}
  }

  function stopRingtone() {
    if (ringIv) { clearInterval(ringIv); ringIv = null; }
    if (ringCtx) { try { ringCtx.close(); } catch (e) {} ringCtx = null; }
  }

  function buildMixedStream() {
    try {
      if (mixDest) return mixDest.stream;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return localStream || remoteStream || null;
      mixCtx = new AC();
      mixDest = mixCtx.createMediaStreamDestination();
      if (localStream) {
        try { mixCtx.createMediaStreamSource(localStream).connect(mixDest); } catch (e) {}
      }
      if (remoteStream) {
        try { mixCtx.createMediaStreamSource(remoteStream).connect(mixDest); } catch (e) {}
      }
      return mixDest.stream;
    } catch (e) {
      return localStream || remoteStream || null;
    }
  }

  async function persistRecordingBlobToSession(dbRef, sid, blob, savedBy) {
    if (!dbRef || !sid || !blob || !blob.size) return;
    const phone10 = String((lastSessionData && lastSessionData.customerPhone) || '').replace(/[^0-9]/g, '').slice(-10) || 'cust';
    const fullSizeKb = Math.max(1, Math.round(blob.size / 1024));

    // STEP 1: Try Cloudflare R2 unlimited storage first (no 1 MB Firestore limit, full hours of audio!)
    try {
      const upUrl = './api/r2/upload?sid=' + encodeURIComponent(sid) + '&phone=' + encodeURIComponent(phone10) + '&by=' + encodeURIComponent(savedBy || 'astrologer');
      const res = await fetch(upUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'audio/webm' },
        body: blob
      });
      if (res && res.ok) {
        const j = await res.json();
        if (j && j.ok && j.url) {
          await dbRef.collection('desk_live_sessions').doc(sid).update({
            messages: firebase.firestore.FieldValue.arrayUnion({
              sender: 'sys_event',
              type: 'recording_saved',
              ts: Date.now(),
              by: savedBy || 'astrologer',
              storage: 'r2',
              text: '☁️ அழைப்புப் பதிவு Cloudflare R2-இல் சேமிக்கப்பட்டது (' + (j.sizeKb || fullSizeKb) + ' KB)',
              recordingUrl: j.url,
              recordingKey: j.key || '',
              recordingMime: 'audio/webm',
              recordingSizeKb: j.sizeKb || fullSizeKb,
              recordingTruncated: false
            })
          }).catch(() => {});
          return;
        }
      }
    } catch (_) {}

    // STEP 2: Graceful fallback to Firestore Base64 if R2 bucket is not bound yet
    try {
      const MAX_BYTES = 520 * 1024;
      let truncated = false;
      let targetBlob = blob;
      if (blob.size > MAX_BYTES) {
        targetBlob = blob.slice(0, MAX_BYTES, 'audio/webm');
        truncated = true;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl || dataUrl.length > 760000) return;
        const sizeKb = Math.max(1, Math.round(targetBlob.size / 1024));
        dbRef.collection('desk_live_sessions').doc(sid).update({
          messages: firebase.firestore.FieldValue.arrayUnion({
            sender: 'sys_event',
            type: 'recording_saved',
            ts: Date.now(),
            by: savedBy || 'astrologer',
            storage: 'firestore',
            text: '🎙️ அழைப்புப் பதிவு சேமிக்கப்பட்டது (' + sizeKb + ' KB)',
            recordingDataUrl: dataUrl,
            recordingMime: 'audio/webm',
            recordingSizeKb: sizeKb,
            recordingTruncated: truncated
          })
        }).catch(() => {});
      };
      reader.readAsDataURL(targetBlob);
    } catch (_) {}
  }

  function startAutoRecording(sid) {
    try {
      if (mediaRec || typeof MediaRecorder === 'undefined') return;
      const stream = buildMixedStream();
      if (!stream) return;
      recChunks = [];
      const opts = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 12000 }
        : { audioBitsPerSecond: 12000 };
      mediaRec = new MediaRecorder(stream, opts);
      mediaRec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recChunks.push(ev.data);
      };
      mediaRec.onstop = () => {
        if (recChunks.length > 0) {
          try {
            if (lastRecUrl) URL.revokeObjectURL(lastRecUrl);
            const blob = new Blob(recChunks, { type: 'audio/webm' });
            lastRecUrl = URL.createObjectURL(blob);
            lastRecSid = sid || activeSid || 'call';
            if (activeDb && lastRecSid) {
              persistRecordingBlobToSession(activeDb, lastRecSid, blob, activeRole || 'astrologer');
            }
          } catch (e) {}
        }
      };
      mediaRec.start(3000);
    } catch (e) {}
  }

  function stopAutoRecording() {
    if (mediaRec) {
      try { if (mediaRec.state !== 'inactive') mediaRec.stop(); } catch (e) {}
      mediaRec = null;
    }
  }

  function startVoiceLeakRadar(docRef) {
    try {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR || speechRec) return;
      speechRec = new SR();
      speechRec.lang = 'ta-IN';
      speechRec.continuous = true;
      speechRec.interimResults = true;
      speechRec.onresult = (ev) => {
        try {
          let txt = '';
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            txt += ' ' + (ev.results[i][0] ? ev.results[i][0].transcript : '');
          }
          if (VOICE_LEAK_RE.test(txt) && (Date.now() - lastLeakTs) > 15000) {
            lastLeakTs = Date.now();
            docRef.update({
              messages: firebase.firestore.FieldValue.arrayUnion({
                sender: 'system_alert',
                text: '🚨 குரல் கசிவு எச்சரிக்கை: அழைப்பில் தனிப்பட்ட எண் / UPI / WhatsApp தொடர்பான சொல் கண்டறியப்பட்டது ("' + txt.trim().slice(0, 60) + '")',
                ts: Date.now()
              })
            }).catch(() => {});
          }
        } catch (e) {}
      };
      speechRec.onend = () => {
        if (speechRec && pc && activeRole === 'astrologer') {
          try { speechRec.start(); } catch (e) {}
        }
      };
      speechRec.start();
    } catch (e) {}
  }

  function stopVoiceLeakRadar() {
    if (speechRec) {
      const sr = speechRec;
      speechRec = null;
      try { sr.onend = null; sr.stop(); } catch (e) {}
    }
  }

  function stopAstroMonitorPeer() {
    monAstroActive = false;
    monAstroApplied.clear();
    if (monAstroPc) { try { monAstroPc.close(); } catch (e) {} monAstroPc = null; }
  }

  async function ensureAstroSilentMonitor(docRef, d) {
    if (!d.monitorRequested) {
      if (monAstroActive) stopAstroMonitorPeer();
      return;
    }
    if (!monAstroActive) {
      monAstroActive = true;
      monAstroApplied.clear();
      try {
        const stream = buildMixedStream();
        if (!stream) return;
        monAstroPc = new RTCPeerConnection(ICE_CFG);
        stream.getTracks().forEach(t => monAstroPc.addTrack(t, stream));
        monAstroPc.onicecandidate = (ev) => {
          if (ev.candidate && monAstroActive) {
            docRef.update({
              astroMonitorCandidates: firebase.firestore.FieldValue.arrayUnion(JSON.stringify(ev.candidate.toJSON()))
            }).catch(() => {});
          }
        };
        const offer = await monAstroPc.createOffer({ offerToReceiveAudio: false });
        await monAstroPc.setLocalDescription(offer);
        await docRef.update({
          monitorOffer: JSON.stringify(offer),
          astroMonitorCandidates: []
        });
      } catch (e) {}
    }
    if (monAstroPc && d.monitorAnswer && !monAstroPc.remoteDescription) {
      try {
        await monAstroPc.setRemoteDescription(new RTCSessionDescription(JSON.parse(d.monitorAnswer)));
      } catch (e) {}
    }
    if (monAstroPc && monAstroPc.remoteDescription && Array.isArray(d.masterMonitorCandidates)) {
      for (const raw of d.masterMonitorCandidates) {
        if (!monAstroApplied.has(raw)) {
          monAstroApplied.add(raw);
          try { await monAstroPc.addIceCandidate(new RTCIceCandidate(JSON.parse(raw))); } catch (e) {}
        }
      }
    }
  }

  function cleanup(notifyCbOrDb, isUserHangup) {
    const dbRef = (notifyCbOrDb && typeof notifyCbOrDb === 'object' && typeof notifyCbOrDb.collection === 'function')
      ? notifyCbOrDb
      : activeDb;
    const notifyCb = (typeof notifyCbOrDb === 'function') ? notifyCbOrDb : null;
    const prevSid = activeSid;
    const prevRole = activeRole;
    const prevSnap = lastSessionData;
    const hadPc = !!pc;

    stopRingtone();
    stopCallBackgroundKeepAlive();
    stopVoiceLeakRadar();
    stopAstroMonitorPeer();
    stopAutoRecording();
    if (unsubSig) { try { unsubSig(); } catch (e) {} unsubSig = null; }
    if (pc) { try { pc.close(); } catch (e) {} pc = null; }
    if (localStream) {
      localStream.getTracks().forEach(t => { try { t.stop(); } catch (e) {} });
      localStream = null;
    }
    remoteStream = null;
    if (mixCtx) { try { mixCtx.close(); } catch (e) {} mixCtx = null; mixDest = null; }
    if (remoteAudio) { try { remoteAudio.srcObject = null; } catch (e) {} }

    activeSid = '';
    activeRole = '';
    activeDb = null;
    liveConnectedFlag = false;
    lastSessionData = null;
    appliedCands.clear();
    muted = false;

    if (hadPc && isUserHangup && dbRef && prevSid && prevRole && prevSnap && prevSnap.status === 'active') {
      playStatusTone('disconnect');
      const frozen = computeFrozenElapsed(prevSnap);
      const whoTa = prevRole === 'astrologer' ? 'ஜோதிடர்' : 'வாடிக்கையாளர்';
      pushCallEvent(
        dbRef.collection('desk_live_sessions').doc(prevSid),
        'disconnected',
        '🔴 ' + whoTa + ' அழைப்பைத் துண்டித்தார் — பேச்சு நேரம் நிறுத்தப்பட்டது',
        { by: prevRole, elapsedSec: frozen }
      );
    }

    if (typeof notifyCb === 'function') notifyCb('disconnected');
  }

  function hangup(dbRef) {
    cleanup(dbRef || activeDb, true);
  }

  // v4.3: Keep WebRTC call alive on phone lock / background (do NOT hang up on pagehide!)
  let wakeLockRef = null;
  let keepAliveCtx = null;
  let keepAliveOsc = null;
  let earGuardEl = null;
  let lastEarUnlockTap = 0;

  async function acquireCallWakeLock() {
    try {
      if ('wakeLock' in navigator && !wakeLockRef) {
        wakeLockRef = await navigator.wakeLock.request('screen');
        wakeLockRef.addEventListener('release', () => { wakeLockRef = null; });
      }
    } catch (_) {}
  }

  function releaseCallWakeLock() {
    try { if (wakeLockRef) { wakeLockRef.release(); wakeLockRef = null; } } catch (_) {}
  }

  function startCallBackgroundKeepAlive() {
    try {
      if (!keepAliveCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          keepAliveCtx = new AC();
          const osc = keepAliveCtx.createOscillator();
          const gain = keepAliveCtx.createGain();
          gain.gain.value = 0.0001; // inaudible keep-alive pulse so Android WebView stays active when locked
          osc.connect(gain);
          gain.connect(keepAliveCtx.destination);
          osc.start();
          keepAliveOsc = osc;
        }
      } else if (keepAliveCtx.state === 'suspended') {
        keepAliveCtx.resume().catch(() => {});
      }
    } catch (_) {}
    try {
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: 'முருகேசன் ஜோதிடம் — நேரலை ஆலோசனை',
          artist: 'Astro Murugesan HD Voice Call'
        });
        navigator.mediaSession.playbackState = 'playing';
      }
    } catch (_) {}
  }

  function stopCallBackgroundKeepAlive() {
    try { if (keepAliveOsc) { keepAliveOsc.stop(); keepAliveOsc = null; } } catch (_) {}
    try { if (keepAliveCtx) { keepAliveCtx.close(); keepAliveCtx = null; } } catch (_) {}
    try { if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'none'; } catch (_) {}
    releaseCallWakeLock();
    hideEarGuard();
  }

  function showEarGuard() {
    if (typeof document === 'undefined') return;
    if (!earGuardEl) {
      earGuardEl = document.createElement('div');
      earGuardEl.id = 'mjEarGuardOverlay';
      earGuardEl.style.cssText = 'position:fixed;inset:0;z-index:299999;background:#000000;color:#94A3B8;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;touch-action:none;user-select:none;font-family:"Noto Sans Tamil",sans-serif;text-align:center;padding:24px;';
      earGuardEl.innerHTML = '<div style="font-size:38px;opacity:0.45;">📱</div>'
        + '<div style="font-size:14px;font-weight:800;color:#CBD5E1;">காது ஒலி (Earpiece) — தொடுதிரை பாதுகாப்பு</div>'
        + '<div style="font-size:11.5px;color:#64748B;">அழைப்பு தொடர்ந்து இயங்குகிறது • கன்னம்/காது பட்டால் கட் ஆகாது</div>'
        + '<button type="button" id="mjEarUnlockBtn" style="margin-top:16px;padding:10px 18px;border-radius:999px;border:1px solid #334155;background:#0F172A;color:#FDE68A;font-size:12px;font-weight:800;cursor:pointer;">🔓 திரையைத் திறக்க இருமுறை தட்டவும்</button>';
      document.body.appendChild(earGuardEl);
      const ubtn = document.getElementById('mjEarUnlockBtn');
      if (ubtn) {
        ubtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const now = Date.now();
          if (now - lastEarUnlockTap < 550) {
            hideEarGuard();
          } else {
            lastEarUnlockTap = now;
            ubtn.textContent = '🔓 மீண்டும் ஒருமுறை தட்டவும் (Unlock)';
            setTimeout(() => { if (ubtn) ubtn.textContent = '🔓 திரையைத் திறக்க இருமுறை தட்டவும்'; }, 1200);
          }
        });
      }
    }
    earGuardEl.style.display = 'flex';
  }

  function hideEarGuard() {
    if (earGuardEl) earGuardEl.style.display = 'none';
  }

  // Re-acquire WakeLock & resume remote audio if user unlocks screen mid-call
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && pc) {
      if (audioOutputMode === 'speaker') acquireCallWakeLock();
      if (keepAliveCtx && keepAliveCtx.state === 'suspended') keepAliveCtx.resume().catch(() => {});
      if (remoteAudio && remoteAudio.paused) remoteAudio.play().catch(() => {});
    }
  });

  // Hook hardware ProximitySensor if browser/WebView exposes it
  try {
    if ('ProximitySensor' in window) {
      const ps = new window.ProximitySensor();
      ps.addEventListener('reading', () => {
        if (!pc) return;
        if (ps.near) showEarGuard();
        else if (audioOutputMode === 'speaker') hideEarGuard();
      });
      ps.start();
    }
  } catch (_) {}

  async function startCall(dbRef, sid, role, onState) {
    cleanup(null, false);
    stopRingtone();
    primeRecordingNotice();
    startCallBackgroundKeepAlive();
    if (audioOutputMode === 'speaker') acquireCallWakeLock();
    activeDb = dbRef;
    activeSid = sid;
    activeRole = role;
    liveConnectedFlag = false;
    const emit = (st, msg) => { if (typeof onState === 'function') onState(st, msg || ''); };

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      emit('error', 'இந்த பிரவுசர் / சாதனத்தில் மைக்ரோஃபோன் (WebRTC) ஆதரவில்லை.');
      return false;
    }

    try {
      emit('connecting', '🎙️ மைக்ரோஃபோன் இணைக்கப்படுகிறது...');
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false
      });
    } catch (e) {
      emit('error', 'மைக்ரோஃபோன் அனுமதி (Allow) கொடுக்கவும்: ' + (e.message || e.name));
      return false;
    }

    const docRef = dbRef.collection('desk_live_sessions').doc(sid);
    const dynamicIce = await getDynamicIceConfig();
    pc = new RTCPeerConnection(dynamicIce);
    let iceCheckWatchdog = null;
    localStream.getTracks().forEach(track => pc.addTrack(track, localStream));

    const finalizeLiveConnected = () => {
      if (activeSid !== sid || !pc) return;
      if (remoteAudio) remoteAudio.muted = false;
      if (localStream) localStream.getAudioTracks().forEach(t => { t.enabled = !muted; });
      playStatusTone('connect');
      if (role === 'astrologer') {
        emit('connected', '🟢 குரல் அழைப்பு இணைக்கப்பட்டது — 🔴 அழைப்பு பதிவாகிறது (நேரம் தொடங்கியது)');
      } else {
        emit('connected', '🟢 ஜோதிடருடன் குரல் அழைப்பு இணைக்கப்பட்டது — இப்போது பேசலாம்');
      }
      pushCallEvent(
        docRef,
        'connected',
        role === 'astrologer'
          ? '🟢 இருவரும் குரல் அழைப்பில் இணைந்தனர்! (🔴 ஜோதிடர் தரப்பு பதிவு தொடங்கியது)'
          : '🟢 குரல் அழைப்பு இணைக்கப்பட்டது — ஆலோசனை தொடங்கியது',
        { by: role, connectedAtMs: Date.now() }
      );
    };

    const markLiveConnected = () => {
      if (liveConnectedFlag || activeSid !== sid) return;
      liveConnectedFlag = true;
      // Play Call Recording voice announcement STRICTLY for Astrologer only (never scare Customer)
      if (role === 'astrologer' && noticePlayedForSid !== sid) {
        noticePlayedForSid = sid;
        if (remoteAudio) remoteAudio.muted = true;
        if (localStream) localStream.getAudioTracks().forEach(t => { t.enabled = false; });
        emit('announcing', '🎙️ AI அறிவிப்பு (ஜோதிடருக்கு மட்டும்): இந்த அழைப்பு பதிவு செய்யப்படுகிறது...');
        playRecordingNotice(() => {
          finalizeLiveConnected();
        });
      } else {
        finalizeLiveConnected();
      }
    };

    const audioEl = ensureAudioEl('mjRemoteVoiceAudio');
    remoteAudio = audioEl;
    setAudioOutput(audioOutputMode).catch(() => {});
    pc.ontrack = (ev) => {
      if (ev.streams && ev.streams[0]) {
        remoteStream = ev.streams[0];
        audioEl.srcObject = remoteStream;
        audioEl.play().catch(() => {});
        markLiveConnected();
        if (role === 'astrologer') {
          startAutoRecording(sid);
          startVoiceLeakRadar(docRef);
        }
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (!pc || activeSid !== sid) return;
      const st = pc.iceConnectionState;
      if (st === 'checking') {
        if (iceCheckWatchdog) clearTimeout(iceCheckWatchdog);
        iceCheckWatchdog = setTimeout(() => {
          if (pc && activeSid === sid && !liveConnectedFlag && (pc.iceConnectionState === 'checking' || pc.iceConnectionState === 'new')) {
            try { if (typeof pc.restartIce === 'function') pc.restartIce(); } catch (_) {}
          }
        }, 6000);
      } else if (st === 'connected' || st === 'completed') {
        if (iceCheckWatchdog) { clearTimeout(iceCheckWatchdog); iceCheckWatchdog = null; }
        markLiveConnected();
      } else if (st === 'failed' || st === 'disconnected') {
        if (iceCheckWatchdog) { clearTimeout(iceCheckWatchdog); iceCheckWatchdog = null; }
        liveConnectedFlag = false;
        emit('reconnecting', '⏳ நெட்வொர்க் தடங்கல் — மீண்டும் இணைக்கப்படுகிறது...');
        const whoTa = role === 'astrologer' ? 'ஜோதிடர்' : 'வாடிக்கையாளர்';
        const frozen = computeFrozenElapsed(lastSessionData);
        pushCallEvent(
          docRef,
          'reconnecting',
          '⚠️ ' + whoTa + ' நெட்வொர்க் தடங்கல் — மீண்டும் இணைக்கப்படுகிறது',
          { by: role, elapsedSec: frozen }
        );
      }
    };

    pc.onconnectionstatechange = () => {
      if (!pc || activeSid !== sid) return;
      const cs = pc.connectionState;
      if (cs === 'connected') {
        markLiveConnected();
      } else if (cs === 'connecting') {
        emit('connecting', '🔗 இருவர் இணைப்பு சரிபார்க்கப்படுகிறது...');
      } else if (cs === 'failed') {
        emit('reconnecting', '⏳ நெட்வொர்க் தடங்கல் — மீண்டும் இணைக்கப்படுகிறது...');
        try { if (typeof pc.restartIce === 'function') pc.restartIce(); } catch (_) {}
      }
    };

    const candField = role === 'astrologer' ? 'astroCandidates' : 'custCandidates';
    let signalingReady = false;
    const pendingLocalCands = [];
    const flushLocalCands = () => {
      if (!signalingReady || !pendingLocalCands.length || activeSid !== sid) return;
      const batch = pendingLocalCands.splice(0, pendingLocalCands.length);
      docRef.update({
        [candField]: firebase.firestore.FieldValue.arrayUnion.apply(firebase.firestore.FieldValue, batch)
      }).catch(() => {});
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate && activeSid === sid) {
        const cJson = JSON.stringify(ev.candidate.toJSON());
        if (!signalingReady) {
          pendingLocalCands.push(cJson);
        } else {
          docRef.update({
            [candField]: firebase.firestore.FieldValue.arrayUnion(cJson)
          }).catch(() => {});
        }
      }
    };

    if (role === 'astrologer') {
      emit('waiting', '📡 அழைப்பு சிக்னல் தயாராகிறது — வாடிக்கையாளருக்காகக் காத்திருப்பு...');
      // STEP 1: Reset previous signaling BEFORE setLocalDescription so fresh ICE candidates are NEVER wiped!
      try {
        await docRef.update({
          rtcOffer: '',
          rtcAnswer: '',
          astroCandidates: [],
          custCandidates: []
        });
      } catch (_) {}

      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      await pc.setLocalDescription(offer);
      const offerStr = JSON.stringify({ type: offer.type, sdp: offer.sdp });

      // STEP 2: Write ONLY original v1.56 WebRTC keys (100% allowed by Firestore Rules!)
      try {
        await docRef.update({
          rtcOffer: offerStr,
          rtcAnswer: '',
          astroCandidates: [],
          custCandidates: []
        });
      } catch (e) {
        emit('error', 'அழைப்பு சிக்னல் பிழை: ' + (e.message || e.code || 'permission'));
        return false;
      }
      signalingReady = true;
      flushLocalCands();

      // STEP 3: Log call event separately (non-blocking)
      pushCallEvent(docRef, 'astro_joined', '👳 ஜோதிடர் அழைப்பை ஏற்று இணைந்தார் — வாடிக்கையாளர் காத்திருப்பு', {});
      emit('waiting', '🔔 ஜோதிடர் தயார் — வாடிக்கையாளர் இணைந்ததும் பேச்சு தொடங்கும்...');
    } else {
      emit('connecting', '📞 ஜோதிடருடன் இணைக்கப்படுகிறது...');
      try {
        await docRef.update({ custCandidates: [] });
      } catch (_) {}
      pushCallEvent(docRef, 'cust_joined', '👤 வாடிக்கையாளர் குரல் அழைப்பில் இணைந்தார்', { by: 'customer' });
    }

    let lastAppliedAnswer = '';
    let lastHandledOffer = '';
    let pendingRemoteCands = [];

    const drainRemoteCands = async () => {
      if (!pc || !pc.remoteDescription || !pendingRemoteCands.length) return;
      const copy = pendingRemoteCands.splice(0, pendingRemoteCands.length);
      for (const raw of copy) {
        try { await pc.addIceCandidate(new RTCIceCandidate(JSON.parse(raw))); } catch (_) {}
      }
    };

    unsubSig = docRef.onSnapshot(async (snap) => {
      if (!snap.exists || !pc || activeSid !== sid) { cleanup(onState, false); return; }
      const d = snap.data() || {};
      lastSessionData = d;
      if (d.status !== 'active') {
        cleanup(onState, false);
        emit('ended', '🔴 அழைப்பு அலுவலகத்தால் துண்டிக்கப்பட்டது.');
        return;
      }

      if (role === 'astrologer') {
        if (d.rtcAnswer && d.rtcAnswer !== lastAppliedAnswer) {
          lastAppliedAnswer = d.rtcAnswer;
          emit('connecting', '🔗 வாடிக்கையாளர் இணைந்தார் — ஒலி இணைப்பு சரிபார்க்கப்படுகிறது...');
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(JSON.parse(d.rtcAnswer)));
            await drainRemoteCands();
          } catch (_) {}
        }
        if (Array.isArray(d.custCandidates)) {
          for (const raw of d.custCandidates) {
            if (!appliedCands.has(raw)) {
              appliedCands.add(raw);
              if (pc.remoteDescription) {
                try { await pc.addIceCandidate(new RTCIceCandidate(JSON.parse(raw))); } catch (_) {}
              } else {
                pendingRemoteCands.push(raw);
              }
            }
          }
        }
        // Silent Master Listen-In handler (zero UI indication on Astrologer side)
        ensureAstroSilentMonitor(docRef, d);
      } else {
        if (d.rtcOffer && d.rtcOffer !== lastHandledOffer) {
          lastHandledOffer = d.rtcOffer;
          emit('connecting', '🔗 ஜோதிடர் சிக்னல் கிடைத்தது — ஒலி இணைக்கப்படுகிறது...');
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(JSON.parse(d.rtcOffer)));
            const ans = await pc.createAnswer();
            await pc.setLocalDescription(ans);
            const ansStr = JSON.stringify({ type: ans.type, sdp: ans.sdp });
            await docRef.update({
              rtcAnswer: ansStr
            });
            signalingReady = true;
            flushLocalCands();
            await drainRemoteCands();
          } catch (e) {
            emit('error', 'அழைப்பு இணைப்புப் பிழை: ' + (e.message || ''));
          }
        } else if (!d.rtcOffer) {
          emit('waiting', '🔔 ஜோதிடர் அழைப்பை ஏற்கும் வரை காத்திருக்கிறது...');
        }
        if (Array.isArray(d.astroCandidates)) {
          for (const raw of d.astroCandidates) {
            if (!appliedCands.has(raw)) {
              appliedCands.add(raw);
              if (pc.remoteDescription) {
                try { await pc.addIceCandidate(new RTCIceCandidate(JSON.parse(raw))); } catch (_) {}
              } else {
                pendingRemoteCands.push(raw);
              }
            }
          }
        }
      }
    });

    return true;
  }

  // ============================================================================
  // MASTER SILENT LISTEN-IN (100% Muted, Zero Mic Required, Auto-Records)
  // ============================================================================
  async function startMasterListen(dbRef, sid, onState) {
    stopMasterListen(dbRef);
    monMasterSid = sid;
    monMasterApplied.clear();
    const emit = (st, msg) => { if (typeof onState === 'function') onState(st, msg || ''); };
    const docRef = dbRef.collection('desk_live_sessions').doc(sid);

    emit('connecting', '🎧 ரகசிய ஒலி இணைப்பு தொடங்கப்படுகிறது...');
    monMasterPc = new RTCPeerConnection(ICE_CFG);
    monMasterAudio = ensureAudioEl('mjMasterSilentAudio');

    monMasterPc.ontrack = (ev) => {
      if (ev.streams && ev.streams[0]) {
        monMasterAudio.srcObject = ev.streams[0];
        monMasterAudio.play().catch(() => {});
        emit('listening', '🎧 ரகசிய கண்காணிப்பு செயலில் (Muted) — இருவர் குரலும் கேட்கும்');
        try {
          if (typeof MediaRecorder !== 'undefined') {
            monMasterChunks = [];
            const opts = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
              ? { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 12000 }
              : { audioBitsPerSecond: 12000 };
            monMasterRec = new MediaRecorder(ev.streams[0], opts);
            monMasterRec.ondataavailable = (e) => { if (e.data && e.data.size > 0) monMasterChunks.push(e.data); };
            monMasterRec.onstop = () => {
              if (monMasterChunks.length > 0) {
                try {
                  if (lastRecUrl) URL.revokeObjectURL(lastRecUrl);
                  const mBlob = new Blob(monMasterChunks, { type: 'audio/webm' });
                  lastRecUrl = URL.createObjectURL(mBlob);
                  lastRecSid = sid;
                  if (dbRef && sid) {
                    persistRecordingBlobToSession(dbRef, sid, mBlob, 'master');
                  }
                } catch (e) {}
              }
            };
            monMasterRec.start(3000);
          }
        } catch (e) {}
      }
    };

    monMasterPc.onicecandidate = (ev) => {
      if (ev.candidate && monMasterSid === sid) {
        docRef.update({
          masterMonitorCandidates: firebase.firestore.FieldValue.arrayUnion(JSON.stringify(ev.candidate.toJSON()))
        }).catch(() => {});
      }
    };

    await docRef.update({
      monitorRequested: true,
      monitorOffer: '',
      monitorAnswer: '',
      astroMonitorCandidates: [],
      masterMonitorCandidates: []
    }).catch(() => {});

    let handledOffer = false;
    monMasterUnsub = docRef.onSnapshot(async (snap) => {
      if (!snap.exists || !monMasterPc) { stopMasterListen(dbRef); emit('stopped', ''); return; }
      const d = snap.data() || {};
      if (d.status !== 'active') {
        stopMasterListen(dbRef);
        emit('stopped', 'அழைப்பு முடிந்தது.');
        return;
      }
      if (d.monitorOffer && !handledOffer) {
        handledOffer = true;
        try {
          await monMasterPc.setRemoteDescription(new RTCSessionDescription(JSON.parse(d.monitorOffer)));
          const ans = await monMasterPc.createAnswer();
          await monMasterPc.setLocalDescription(ans);
          await docRef.update({ monitorAnswer: JSON.stringify(ans) });
        } catch (e) {
          emit('error', 'ஒலி இணைப்புப் பிழை: ' + (e.message || ''));
        }
      }
      if (Array.isArray(d.astroMonitorCandidates) && monMasterPc.remoteDescription) {
        for (const raw of d.astroMonitorCandidates) {
          if (!monMasterApplied.has(raw)) {
            monMasterApplied.add(raw);
            try { await monMasterPc.addIceCandidate(new RTCIceCandidate(JSON.parse(raw))); } catch (e) {}
          }
        }
      }
    });
  }

  function stopMasterListen(dbRef) {
    const oldSid = monMasterSid;
    monMasterSid = '';
    monMasterApplied.clear();
    if (monMasterRec) {
      try { if (monMasterRec.state !== 'inactive') monMasterRec.stop(); } catch (e) {}
      monMasterRec = null;
    }
    if (monMasterUnsub) { try { monMasterUnsub(); } catch (e) {} monMasterUnsub = null; }
    if (monMasterPc) { try { monMasterPc.close(); } catch (e) {} monMasterPc = null; }
    if (monMasterAudio) { try { monMasterAudio.srcObject = null; } catch (e) {} }
    if (dbRef && oldSid) {
      dbRef.collection('desk_live_sessions').doc(oldSid).update({
        monitorRequested: false,
        monitorOffer: '',
        monitorAnswer: ''
      }).catch(() => {});
    }
  }

  function downloadLastRecording() {
    if (!lastRecUrl) return false;
    const a = document.createElement('a');
    a.href = lastRecUrl;
    a.download = 'MJ_Call_Audit_' + (lastRecSid || 'recording') + '.webm';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  }

  function toggleMute() {
    if (!localStream) return false;
    muted = !muted;
    localStream.getAudioTracks().forEach(t => { t.enabled = !muted; });
    if (activeDb && activeSid && activeRole) {
      pushCallEvent(
        activeDb.collection('desk_live_sessions').doc(activeSid),
        muted ? 'muted' : 'unmuted',
        (activeRole === 'astrologer' ? '👳 ஜோதிடர்' : '👤 வாடிக்கையாளர்') + (muted ? ' Mic Mute செய்தார்' : ' Mic ON செய்தார்'),
        { by: activeRole, muted: muted }
      );
    }
    return muted;
  }

  async function setAudioOutput(mode) {
    audioOutputMode = (mode === 'earpiece') ? 'earpiece' : 'speaker';
    let switchedHardware = false;
    const targets = [remoteAudio, noticeAudio].filter(Boolean);

    // Apply acoustic volume profile immediately (comfort ear level vs full loudspeaker)
    targets.forEach((el) => {
      try { el.volume = (audioOutputMode === 'earpiece') ? 0.55 : 1.0; } catch (_) {}
    });

    // Attempt real hardware audiooutput sink switching when supported by browser/WebView
    try {
      if (navigator.mediaDevices && typeof navigator.mediaDevices.enumerateDevices === 'function') {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const outputs = devices.filter(d => d.kind === 'audiooutput');
        if (outputs.length > 0) {
          const earRe = /earpiece|headset|headphone|bluetooth|wired|receiver|bt|hands-free|airpod|buds/i;
          const spkRe = /speaker|loudspeaker|communications|default/i;
          let chosen = null;
          if (audioOutputMode === 'earpiece') {
            chosen = outputs.find(d => earRe.test(d.label || '')) || outputs.find(d => d.deviceId && d.deviceId !== 'default');
          } else {
            chosen = outputs.find(d => spkRe.test(d.label || '')) || outputs.find(d => d.deviceId === 'default') || outputs[0];
          }
          if (chosen && chosen.deviceId) {
            for (const el of targets) {
              if (typeof el.setSinkId === 'function') {
                try {
                  await el.setSinkId(chosen.deviceId);
                  switchedHardware = true;
                } catch (_) {}
              }
            }
          }
        }
      }
    } catch (_) {}

    // Native Capacitor/Android WebView bridge if available
    try {
      const capAudio = window.Capacitor && window.Capacitor.Plugins && (window.Capacitor.Plugins.AudioToggle || window.Capacitor.Plugins.CallAudio);
      if (capAudio && typeof capAudio.setAudioMode === 'function') {
        await capAudio.setAudioMode({ mode: audioOutputMode });
        switchedHardware = true;
      }
    } catch (_) {}
    if (audioOutputMode === 'speaker') {
      hideEarGuard();
      acquireCallWakeLock();
    } else {
      releaseCallWakeLock();
    }
    return { mode: audioOutputMode, switchedHardware };
  }

  function deriveLiveState(s) {
    const out = {
      callState: (s && s.callState) || 'ringing',
      astroJoined: !!(s && (s.astroJoined || s.rtcOffer)),
      customerJoined: !!(s && (s.customerJoined || s.rtcAnswer)),
      customerInRoom: !!(s && s.customerInRoom),
      astroMuted: !!(s && s.astroMuted),
      custMuted: !!(s && s.custMuted),
      disconnectedBy: (s && s.disconnectedBy) || '',
      elapsedSeconds: Number(s && s.elapsedSeconds) || 0,
      connectedAtMs: 0,
      events: [],
      recording: null
    };
    if (!s) return out;
    const msgs = Array.isArray(s.messages) ? s.messages : [];
    let runningStartMs = 0;
    let accSec = Number(s.elapsedSeconds) || 0;
    if (s.callState === 'connected' && s.resumedAt) {
      const ms = s.resumedAt.toDate ? s.resumedAt.toDate().getTime() : Number(s.resumedAt);
      if (ms) runningStartMs = ms;
    }
    const sysEvs = msgs.filter(m => m && m.sender === 'sys_event').sort((a, b) => (a.ts || 0) - (b.ts || 0));
    sysEvs.forEach((ev) => {
      out.events.push(ev);
      if (ev.type === 'cust_in_room') out.customerInRoom = true;
      else if (ev.type === 'astro_joined') {
        out.astroJoined = true;
        if (out.callState === 'ringing' || out.callState === 'disconnected') out.callState = 'waiting_customer';
      } else if (ev.type === 'cust_joined') {
        out.customerInRoom = true;
        out.customerJoined = true;
      } else if (ev.type === 'connected') {
        out.callState = 'connected';
        out.astroJoined = true;
        out.customerJoined = true;
        out.disconnectedBy = '';
        if (!runningStartMs) runningStartMs = Number(ev.connectedAtMs || ev.ts) || Date.now();
        out.connectedAtMs = runningStartMs;
      } else if (ev.type === 'reconnecting') {
        if (runningStartMs) {
          accSec += Math.max(0, Math.floor(((ev.ts || Date.now()) - runningStartMs) / 1000));
          runningStartMs = 0;
        }
        out.callState = 'reconnecting';
      } else if (ev.type === 'disconnected') {
        if (runningStartMs) {
          accSec += Math.max(0, Math.floor(((ev.ts || Date.now()) - runningStartMs) / 1000));
          runningStartMs = 0;
        }
        if (Number(ev.elapsedSec) > accSec) accSec = Number(ev.elapsedSec);
        out.callState = 'disconnected';
        out.disconnectedBy = ev.by || '';
        if (ev.by === 'astrologer') out.astroJoined = false;
        if (ev.by === 'customer') out.customerJoined = false;
      } else if (ev.type === 'muted' || ev.type === 'unmuted') {
        if (ev.by === 'astrologer') out.astroMuted = !!ev.muted;
        if (ev.by === 'customer') out.custMuted = !!ev.muted;
      } else if (ev.type === 'recording_saved' && ev.recordingDataUrl) {
        out.recording = ev;
      }
    });
    if (s.status === 'active' && out.callState === 'connected' && runningStartMs) {
      out.elapsedSeconds = accSec + Math.max(0, Math.floor((Date.now() - runningStartMs) / 1000));
    } else {
      out.elapsedSeconds = accSec;
    }
    return out;
  }

  function getAudioOutput() { return audioOutputMode; }

  function isActive() { return !!pc; }
  function getListeningSid() { return monMasterSid; }
  function hasRecording() { return !!lastRecUrl; }

  window.mjVoiceCall = {
    startCall,
    hangup,
    toggleMute,
    setAudioOutput,
    getAudioOutput,
    showEarGuard,
    hideEarGuard,
    deriveLiveState,
    isActive,
    startRingtone,
    stopRingtone,
    startMasterListen,
    stopMasterListen,
    getListeningSid,
    hasRecording,
    downloadLastRecording,
    playStatusTone
  };
})();
