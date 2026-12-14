/* ============================================================================
   Murugesan Consulting Desk — In-App HD Voice Call + Anti-Poaching Engine
   v1.51 — WebRTC Call + Auto Recording + Master Silent Listen-In + Voice Leak Radar
   ============================================================================ */
(function () {
  if (window.mjVoiceCall) return;

  const ICE_CFG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun3.l.google.com:19302' }
    ]
  };

  let pc = null;
  let localStream = null;
  let remoteStream = null;
  let remoteAudio = null;
  let unsubSig = null;
  let activeSid = '';
  let activeRole = '';
  let appliedCands = new Set();
  let muted = false;
  let ringCtx = null;
  let ringIv = null;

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

  function startRingtone() {
    stopRingtone();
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

  function startAutoRecording(sid) {
    try {
      if (mediaRec || typeof MediaRecorder === 'undefined') return;
      const stream = buildMixedStream();
      if (!stream) return;
      recChunks = [];
      const opts = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 16000 }
        : { audioBitsPerSecond: 16000 };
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

  function cleanup(notifyCb) {
    stopRingtone();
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
    appliedCands.clear();
    muted = false;
    if (typeof notifyCb === 'function') notifyCb('disconnected');
  }

  async function startCall(dbRef, sid, role, onState) {
    cleanup();
    stopRingtone();
    activeSid = sid;
    activeRole = role;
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

    pc = new RTCPeerConnection(ICE_CFG);
    localStream.getTracks().forEach(track => pc.addTrack(track, localStream));

    const audioEl = ensureAudioEl('mjRemoteVoiceAudio');
    remoteAudio = audioEl;
    pc.ontrack = (ev) => {
      if (ev.streams && ev.streams[0]) {
        remoteStream = ev.streams[0];
        audioEl.srcObject = remoteStream;
        audioEl.play().catch(() => {});
        emit('connected', '🟢 குரல் அழைப்பு இணைக்கப்பட்டது — 🔒 பதிவு செயலில்');
        if (role === 'astrologer') {
          startAutoRecording(sid);
          startVoiceLeakRadar(dbRef.collection('desk_live_sessions').doc(sid));
        }
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (!pc) return;
      const st = pc.iceConnectionState;
      if (st === 'connected' || st === 'completed') {
        emit('connected', '🟢 குரல் அழைப்பு இணைக்கப்பட்டது — 🔒 பதிவு செயலில்');
      } else if (st === 'failed' || st === 'disconnected') {
        emit('reconnecting', '⏳ நெட்வொர்க் மீண்டும் இணைக்கப்படுகிறது...');
      }
    };

    const docRef = dbRef.collection('desk_live_sessions').doc(sid);
    const candField = role === 'astrologer' ? 'astroCandidates' : 'custCandidates';

    pc.onicecandidate = (ev) => {
      if (ev.candidate && activeSid === sid) {
        const cJson = JSON.stringify(ev.candidate.toJSON());
        docRef.update({
          [candField]: firebase.firestore.FieldValue.arrayUnion(cJson)
        }).catch(() => {});
      }
    };

    if (role === 'astrologer') {
      emit('waiting', '🔔 வாடிக்கையாளர் அழைப்பில் இணையும் வரை காத்திருக்கிறது...');
      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      await pc.setLocalDescription(offer);
      await docRef.update({
        callState: 'waiting_customer',
        rtcOffer: JSON.stringify(offer),
        rtcAnswer: '',
        astroCandidates: [],
        custCandidates: []
      });
    } else {
      emit('connecting', '📞 ஜோதிடருடன் இணைக்கப்படுகிறது...');
    }

    let answerSet = false;
    let offerHandled = false;

    unsubSig = docRef.onSnapshot(async (snap) => {
      if (!snap.exists || !pc) { cleanup(onState); return; }
      const d = snap.data() || {};
      if (d.status !== 'active') {
        cleanup(onState);
        emit('ended', '🔴 அழைப்பு அலுவலகத்தால் துண்டிக்கப்பட்டது.');
        return;
      }

      if (role === 'astrologer') {
        if (d.rtcAnswer && !answerSet) {
          answerSet = true;
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(JSON.parse(d.rtcAnswer)));
            docRef.update({ callState: 'connected' }).catch(() => {});
          } catch (e) {}
        }
        if (Array.isArray(d.custCandidates) && pc.remoteDescription) {
          for (const raw of d.custCandidates) {
            if (!appliedCands.has(raw)) {
              appliedCands.add(raw);
              try { await pc.addIceCandidate(new RTCIceCandidate(JSON.parse(raw))); } catch (e) {}
            }
          }
        }
        // Silent Master Listen-In handler (zero UI indication on Astrologer side)
        ensureAstroSilentMonitor(docRef, d);
      } else {
        if (d.rtcOffer && !offerHandled) {
          offerHandled = true;
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(JSON.parse(d.rtcOffer)));
            const ans = await pc.createAnswer();
            await pc.setLocalDescription(ans);
            await docRef.update({
              rtcAnswer: JSON.stringify(ans),
              callState: 'connected'
            });
          } catch (e) {
            emit('error', 'அழைப்பு இணைப்புப் பிழை: ' + (e.message || ''));
          }
        } else if (!d.rtcOffer) {
          emit('waiting', '🔔 ஜோதிடர் அழைப்பை ஏற்கும் வரை காத்திருக்கிறது...');
        }
        if (Array.isArray(d.astroCandidates) && pc.remoteDescription) {
          for (const raw of d.astroCandidates) {
            if (!appliedCands.has(raw)) {
              appliedCands.add(raw);
              try { await pc.addIceCandidate(new RTCIceCandidate(JSON.parse(raw))); } catch (e) {}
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
        // Record monitored audio locally on Master device
        try {
          if (typeof MediaRecorder !== 'undefined') {
            monMasterChunks = [];
            const opts = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
              ? { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 16000 }
              : { audioBitsPerSecond: 16000 };
            monMasterRec = new MediaRecorder(ev.streams[0], opts);
            monMasterRec.ondataavailable = (e) => { if (e.data && e.data.size > 0) monMasterChunks.push(e.data); };
            monMasterRec.onstop = () => {
              if (monMasterChunks.length > 0) {
                try {
                  if (lastRecUrl) URL.revokeObjectURL(lastRecUrl);
                  lastRecUrl = URL.createObjectURL(new Blob(monMasterChunks, { type: 'audio/webm' }));
                  lastRecSid = sid;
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
    return muted;
  }

  function isActive() { return !!pc; }
  function getListeningSid() { return monMasterSid; }
  function hasRecording() { return !!lastRecUrl; }

  window.mjVoiceCall = {
    startCall,
    hangup: cleanup,
    toggleMute,
    isActive,
    startRingtone,
    stopRingtone,
    startMasterListen,
    stopMasterListen,
    getListeningSid,
    hasRecording,
    downloadLastRecording
  };
})();
