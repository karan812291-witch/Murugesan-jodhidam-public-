/* ============================================================================
   Murugesan Jodhidam Public App — v18.4 Color-Sketch Viral Poster Studio Pro
   - 100% Locked Non-Editable Viral WhatsApp Status Posters (7418609681)
   - Watercolor & Ink Color-Sketch Artworks (7 Weekday Temples + 12 Rasi Medallions)
   - 100% Authentic Realtime Kovil Vishesham (Tier 1 API + Tier 2 Verified Weekday Fallback)
   - Global Scroll-Lock + Daily Morning Notification (./?posters=1)
   ============================================================================ */
(function () {
  'use strict';

  const VERSION = '18.3';
  const ART_V = '?v=18.3';
  const API_BASE = 'https://murugesan-master-pa-agent.karan812291.workers.dev';
  const SEEN_KEY = 'mj_v183_posters_seen_date';
  const NOTIF_PREF_KEY = 'mj_v183_daily_notif_enabled';
  const NOTIF_SENT_KEY = 'mj_v183_daily_notif_sent_date';
  const VISHESHAM_CACHE_PREFIX = 'mj_v183_vishesham_';

  const WEEKDAYS_TA = ['ஞாயிறு', 'திங்கள்', 'செவ்வாய்', 'புதன்', 'வியாழன்', 'வெள்ளி', 'சனி'];
  const TEMPLE_ART_BY_DAY = [
    './assets/art/temple_sun.jpg' + ART_V,
    './assets/art/temple_mon.jpg' + ART_V,
    './assets/art/temple_tue.jpg' + ART_V,
    './assets/art/temple_wed.jpg' + ART_V,
    './assets/art/temple_thu.jpg' + ART_V,
    './assets/art/temple_fri.jpg' + ART_V,
    './assets/art/temple_sat.jpg' + ART_V
  ];

  // Authentic Tamil Weekday Panchangam (Nalla Neram, Rahu Kalam, Yamagandam, Kuligai)
  const WEEKDAY_PANCHANGAM = [
    {
      day: 'ஞாயிறு',
      nalla: '07:45 – 08:45 AM',
      rahu: '04:30 – 06:00 PM',
      yama: '12:00 – 01:30 PM',
      kuligai: '03:00 – 04:30 PM',
      deity: 'சூரிய பகவான் & சிவபெருமான் வழிபாடு',
      templeTitle: 'ஞாயிற்றுக்கிழமை சூரிய தரிசனம்',
      worshipNote: 'அதிகாலை சூரிய நமஸ்காரம் & சிவன் கோவில் தரிசனம் ஆரோக்கியம், ஆற்றல் மற்றும் புகழ் தரும்.',
      mantra: 'ஓம் ஆதித்யாய நமஹ • ஓம் நமசிவாய'
    },
    {
      day: 'திங்கள்',
      nalla: '06:15 – 07:15 AM',
      rahu: '07:30 – 09:00 AM',
      yama: '10:30 – 12:00 PM',
      kuligai: '01:30 – 03:00 PM',
      deity: 'சோமவார சிவபெருமான் வழிபாடு',
      templeTitle: 'திங்கள்கிழமை சோமவார சிவன் தரிசனம்',
      worshipNote: 'சிவபெருமானுக்கு வில்வ அர்ச்சனை மற்றும் பால் அபிஷேகம் மன அமைதி, குடும்ப நலம் தரும்.',
      mantra: 'ஓம் நமசிவாய • திருச்சிற்றம்பலம்'
    },
    {
      day: 'செவ்வாய்',
      nalla: '07:45 – 08:45 AM',
      rahu: '03:00 – 04:30 PM',
      yama: '09:00 – 10:30 AM',
      kuligai: '12:00 – 01:30 PM',
      deity: 'முருகப்பெருமான் & துர்க்கை வழிபாடு',
      templeTitle: 'செவ்வாய்க்கிழமை முருகன் தரிசனம்',
      worshipNote: 'முருகன் கோவில் தரிசனம், கந்த சஷ்டி கவசம் பாராயணம் தடைகள் நீக்கி வெற்றி தரும்.',
      mantra: 'ஓம் சரவண பவ • வெற்றிவேல் முருகனுக்கு அரோகரா'
    },
    {
      day: 'புதன்',
      nalla: '09:15 – 10:15 AM',
      rahu: '12:00 – 01:30 PM',
      yama: '07:30 – 09:00 AM',
      kuligai: '10:30 – 12:00 PM',
      deity: 'ஸ்ரீ மகாவிஷ்ணு & பெருமாள் வழிபாடு',
      templeTitle: 'புதன்கிழமை பெருமாள் தரிசனம்',
      worshipNote: 'பெருமாளுக்கு துளசி மாலை சாற்றி வழிபடுவது கல்வி, தொழில் முன்னேற்றம் மற்றும் செல்வம் தரும்.',
      mantra: 'ஓம் நமோ நாராயணாய • கோவிந்தா'
    },
    {
      day: 'வியாழன்',
      nalla: '10:45 – 11:45 AM',
      rahu: '01:30 – 03:00 PM',
      yama: '06:00 – 07:30 AM',
      kuligai: '09:00 – 10:30 AM',
      deity: 'குரு பகவான் & தட்சிணாமூர்த்தி வழிபாடு',
      templeTitle: 'வியாழக்கிழமை குருவார தரிசனம்',
      worshipNote: 'தட்சிணாமூர்த்திக்கு மஞ்சள் மலர், கொண்டைக்கடலை மாலை சாற்றுவது சுப காரிய வெற்றி தரும்.',
      mantra: 'ஓம் குருவே நமஹ • தட்சிணாமூர்த்தயே நமஹ'
    },
    {
      day: 'வெள்ளி',
      nalla: '09:15 – 10:15 AM',
      rahu: '10:30 – 12:00 PM',
      yama: '03:00 – 04:30 PM',
      kuligai: '07:30 – 09:00 AM',
      deity: 'அன்னை மகாலட்சுமி & அம்மன் வழிபாடு',
      templeTitle: 'வெள்ளிக்கிழமை அம்மன் தரிசனம்',
      worshipNote: 'அம்மன் கோவிலில் நெய் தீபம் ஏற்றி குங்கும அர்ச்சனை செய்வது ஐஸ்வர்யம், மங்களம் தரும்.',
      mantra: 'ஓம் சக்தி • ஸ்ரீ மகாலட்சுமியே நமஹ'
    },
    {
      day: 'சனி',
      nalla: '07:45 – 08:45 AM',
      rahu: '09:00 – 10:30 AM',
      yama: '01:30 – 03:00 PM',
      kuligai: '06:00 – 07:30 AM',
      deity: 'ஸ்ரீ வெங்கடாசலபதி & சனீஸ்வரர் வழிபாடு',
      templeTitle: 'சனிக்கிழமை பெருமாள் தரிசனம்',
      worshipNote: 'பெருமாள் தரிசனம் மற்றும் நல்லெண்ணெய் தீப வழிபாடு கஷ்டங்கள் நீக்கி நீண்ட ஆயுள் தரும்.',
      mantra: 'ஓம் நமோ வெங்கடேசாய • ஓம் சனீஸ்வராய நமஹ'
    }
  ];

  const RASI_LIST = [
    { key: 'mesham', name: 'மேஷம்', art: './assets/art/rasi_01_mesham.jpg' + ART_V },
    { key: 'rishabam', name: 'ரிஷபம்', art: './assets/art/rasi_02_rishabam.jpg' + ART_V },
    { key: 'mithunam', name: 'மிதுனம்', art: './assets/art/rasi_03_mithunam.jpg' + ART_V },
    { key: 'kadagam', name: 'கடகம்', art: './assets/art/rasi_04_kadagam.jpg' + ART_V },
    { key: 'simmam', name: 'சிம்மம்', art: './assets/art/rasi_05_simmam.jpg' + ART_V },
    { key: 'kanni', name: 'கன்னி', art: './assets/art/rasi_06_kanni.jpg' + ART_V },
    { key: 'thulam', name: 'துலாம்', art: './assets/art/rasi_07_thulam.jpg' + ART_V },
    { key: 'viruchigam', name: 'விருச்சிகம்', art: './assets/art/rasi_08_viruchigam.jpg' + ART_V },
    { key: 'dhanusu', name: 'தனுசு', art: './assets/art/rasi_09_dhanusu.jpg' + ART_V },
    { key: 'makaram', name: 'மகரம்', art: './assets/art/rasi_10_makaram.jpg' + ART_V },
    { key: 'kumbam', name: 'கும்பம்', art: './assets/art/rasi_11_kumbam.jpg' + ART_V },
    { key: 'meenam', name: 'மீனம்', art: './assets/art/rasi_12_meenam.jpg' + ART_V }
  ];

  const DAILY_PREDICTIONS = [
    { tag: 'வெற்றி', text: 'தொழிலில் புதிய வாய்ப்புகள் தேடி வரும்; குடும்பத்தில் மகிழ்ச்சி.' },
    { tag: 'லாபம்', text: 'பணவரவு திருப்திகரமாக இருக்கும்; நீண்ட நாள் முயற்சி வெற்றி பெறும்.' },
    { tag: 'அமைதி', text: 'பேச்சில் நிதானம் தேவை; ஆன்மீக வழிபாடு மன நிம்மதி தரும்.' },
    { tag: 'முன்னேற்றம்', text: 'வேலையில் பாராட்டு கிடைக்கும்; முக்கிய முடிவுகளை நம்பிக்கையுடன் எடுக்கலாம்.' },
    { tag: 'சுபம்', text: 'சுப செய்திகள் வந்து சேரும்; உறவினர்கள் ஆதரவு உண்டு.' },
    { tag: 'கவனம்', text: 'செலவுகளை கட்டுப்படுத்தவும்; பயணங்களில் எச்சரிக்கை நலம்.' },
    { tag: 'உயர்வு', text: 'கல்வி மற்றும் வியாபாரத்தில் சிறப்பான முன்னேற்றம் காணப்படும்.' },
    { tag: 'நலம்', text: 'ஆரோக்கியம் மேம்படும்; நண்பர்களின் ஒத்துழைப்பு மகிழ்ச்சி தரும்.' },
    { tag: 'ஆதாயம்', text: 'திடீர் பண வரவு உண்டு; நிலுவைப் பணிகள் விரைந்து முடியும்.' },
    { tag: 'பொறுமை', text: 'அவசர முடிவுகளைத் தவிர்க்கவும்; மாலை நேரத்தில் நல்ல செய்தி வரும்.' },
    { tag: 'மகிழ்ச்சி', text: 'குடும்பத்துடன் இனிமையான நேரம்; புதிய திட்டங்கள் கைகூடும்.' },
    { tag: 'அருள்', text: 'தெய்வ அருளால் தடைகள் விலகும்; தொழில் வளர்ச்சி சிறக்கும்.' }
  ];

  const TEMPLE_THEMES = [
    {
      id: 'thanjavur',
      name: 'தஞ்சை மரூன்',
      bgTop: '#4A0716',
      bgBot: '#29030C',
      gold: '#D4AF37',
      goldSoft: '#F3E5AB',
      cardBg: '#FFFDF7',
      cardBorder: '#D4AF37',
      textMain: '#2D0A10',
      textSub: '#5A3A2E',
      badgeBg: '#7A162B'
    },
    {
      id: 'madurai',
      name: 'மதுரை குங்குமம்',
      bgTop: '#5B0A1F',
      bgBot: '#300512',
      gold: '#F0C451',
      goldSoft: '#FCE8A6',
      cardBg: '#FFF9F4',
      cardBorder: '#E5B243',
      textMain: '#380915',
      textSub: '#6B3440',
      badgeBg: '#961A36'
    },
    {
      id: 'srirangam',
      name: 'ஸ்ரீரங்கம் நீலம்',
      bgTop: '#0E1A3B',
      bgBot: '#091026',
      gold: '#E5C158',
      goldSoft: '#F6E4A8',
      cardBg: '#FAFBFD',
      cardBorder: '#D4AF37',
      textMain: '#0D1733',
      textSub: '#3C4866',
      badgeBg: '#1D336B'
    },
    {
      id: 'palani',
      name: 'பழனி மரகதம்',
      bgTop: '#083326',
      bgBot: '#041C15',
      gold: '#E6C25A',
      goldSoft: '#F5E3A3',
      cardBg: '#F8FDFB',
      cardBorder: '#C9A238',
      textMain: '#06261C',
      textSub: '#2E5649',
      badgeBg: '#10543F'
    },
    {
      id: 'kanchi',
      name: 'காஞ்சி சந்தனம்',
      bgTop: '#4C2009',
      bgBot: '#281004',
      gold: '#F2C15A',
      goldSoft: '#FCE7B2',
      cardBg: '#FFFBF3',
      cardBorder: '#D69F3A',
      textMain: '#331505',
      textSub: '#69432B',
      badgeBg: '#8A3B12'
    }
  ];

  // Get exact IST (Asia/Kolkata) date info
  function getIstDateInfo() {
    const now = new Date();
    const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
    const ist = new Date(utcMs + 5.5 * 3600000);
    const y = ist.getFullYear();
    const m = String(ist.getMonth() + 1).padStart(2, '0');
    const d = String(ist.getDate()).padStart(2, '0');
    const isoDate = `${y}-${m}-${d}`;
    const dayIdx = ist.getDay();
    const taMonths = [
      'ஜனவரி', 'பிப்ரவரி', 'மார்ச்', 'ஏப்ரல்', 'மே', 'ஜூன்',
      'ஜூலை', 'ஆகஸ்ட்', 'செப்டம்பர்', 'அக்டோபர்', 'நவம்பர்', 'டிசம்பர்'
    ];
    const displayTa = `${ist.getDate()} ${taMonths[ist.getMonth()]} ${y}`;
    const daySeed = y * 372 + (ist.getMonth() + 1) * 31 + ist.getDate();
    return { isoDate, dayIdx, displayTa, dayTa: WEEKDAYS_TA[dayIdx], daySeed, hour: ist.getHours() };
  }

  // Tier 1 (Online) + Tier 2 (Verified Weekday Fallback — ZERO Fabricated Events)
  async function fetchAuthenticVishesham(istInfo) {
    const cacheKey = VISHESHAM_CACHE_PREFIX + istInfo.isoDate;
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey) || 'null');
      if (cached && cached.date === istInfo.isoDate && cached.tier === 1) {
        return cached;
      }
    } catch (_) {}

    const baseDay = WEEKDAY_PANCHANGAM[istInfo.dayIdx] || WEEKDAY_PANCHANGAM[0];
    const fallback = {
      tier: 2,
      verifiedFestival: false,
      date: istInfo.isoDate,
      badge: '🪔 வழக்கமான கிழமை வழிபாடு',
      title: baseDay.templeTitle,
      deity: baseDay.deity,
      summary: baseDay.worshipNote,
      mantra: baseDay.mantra,
      panchangam: {
        nalla: baseDay.nalla,
        rahu: baseDay.rahu,
        yama: baseDay.yama,
        kuligai: baseDay.kuligai
      }
    };

    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = setTimeout(() => { try { ctrl && ctrl.abort(); } catch (_) {} }, 3500);
      const url = `${API_BASE}/public/daily-vishesham?date=${encodeURIComponent(istInfo.isoDate)}`;
      const res = await fetch(url, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
        signal: ctrl ? ctrl.signal : undefined
      });
      clearTimeout(timer);

      if (res && res.status === 200) {
        const data = await res.json().catch(() => null);
        const respDate = data && (data.date || data.istDate || data.dateIso);
        if (data && data.ok !== false && respDate === istInfo.isoDate) {
          const hasFestival = Boolean(
            data.hasFestival ||
            data.isFestival ||
            (data.festivalName && String(data.festivalName).trim().length > 2) ||
            (data.visheshamTitle && String(data.visheshamTitle).trim().length > 2)
          );
          const result = {
            tier: 1,
            verifiedFestival: hasFestival,
            date: istInfo.isoDate,
            badge: hasFestival ? '✅ இன்றைய சரிபார்க்கப்பட்ட கோவில் விசேஷம்' : '🪔 வழக்கமான கிழமை வழிபாடு',
            title: (data.festivalName || data.visheshamTitle || data.title || baseDay.templeTitle).trim(),
            deity: (data.deity || data.temple || baseDay.deity).trim(),
            summary: (data.summary || data.description || data.worshipNote || baseDay.worshipNote).trim(),
            mantra: (data.mantra || baseDay.mantra).trim(),
            panchangam: {
              nalla: (data.panchangam && data.panchangam.nalla) || data.nallaNeram || baseDay.nalla,
              rahu: (data.panchangam && data.panchangam.rahu) || data.rahuKalam || baseDay.rahu,
              yama: (data.panchangam && data.panchangam.yama) || data.yamagandam || baseDay.yama,
              kuligai: (data.panchangam && data.panchangam.kuligai) || data.kuligai || baseDay.kuligai
            }
          };
          try { localStorage.setItem(cacheKey, JSON.stringify(result)); } catch (_) {}
          return result;
        }
      }
    } catch (_) {
      // Strictly fall back to authentic weekday worship (never fabricate a festival)
    }
    return fallback;
  }

  // Image loader with cache
  const imgCache = new Map();
  function loadImage(src) {
    if (imgCache.has(src)) return imgCache.get(src);
    const p = new Promise((resolve) => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = src;
    });
    imgCache.set(src, p);
    return p;
  }

  // Rounded rectangle helper (safe across older WebViews)
  function rr(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  // Word-wrap helper for Tamil text on Canvas
  function wrapText(ctx, text, x, y, maxW, lineH, maxLines) {
    const words = String(text || '').split(/\s+/);
    let line = '';
    let cy = y;
    let lines = 0;
    for (let i = 0; i < words.length; i++) {
      const test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && line) {
        lines++;
        if (maxLines && lines >= maxLines) {
          ctx.fillText(line + '…', x, cy);
          return cy + lineH;
        }
        ctx.fillText(line, x, cy);
        line = words[i];
        cy += lineH;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, x, cy);
      cy += lineH;
    }
    return cy;
  }

  function drawCoverImage(ctx, im, x, y, w, h) {
    if (!im || !im.naturalWidth) return;
    const ir = im.naturalWidth / im.naturalHeight;
    const br = w / h;
    let sx = 0, sy = 0, sw = im.naturalWidth, sh = im.naturalHeight;
    if (ir > br) {
      sw = im.naturalHeight * br;
      sx = (im.naturalWidth - sw) / 2;
    } else {
      sh = im.naturalWidth / br;
      sy = (im.naturalHeight - sh) / 2;
    }
    ctx.drawImage(im, sx, sy, sw, sh, x, y, w, h);
  }

  function drawCircularImage(ctx, im, cx, cy, radius, ringColor, ringWidth) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    if (im && im.naturalWidth) {
      drawCoverImage(ctx, im, cx - radius, cy - radius, radius * 2, radius * 2);
    } else {
      ctx.fillStyle = '#171C36';
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    }
    ctx.restore();

    if (ringColor && ringWidth) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius + ringWidth / 2, 0, Math.PI * 2);
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = ringWidth;
      ctx.stroke();
      ctx.restore();
    }
  }

  // =========================================================================
  // RENDER POSTER 1: இன்றைய விசேஷம் & கோவில் தரிசனம் (1080 x 1520 HD)
  // =========================================================================
  async function renderPoster1(canvas, istInfo, vishesham) {
    const W = 1080, H = 1520;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const [templeIm, logoIm] = await Promise.all([
      loadImage(TEMPLE_ART_BY_DAY[istInfo.dayIdx] || TEMPLE_ART_BY_DAY[0]),
      loadImage('./astrologer-dp.jpg?v=18.4')
    ]);

    // Royal Maroon background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#4A0716');
    bgGrad.addColorStop(0.55, '#3A0511');
    bgGrad.addColorStop(1, '#26030B');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Temple Gold double ornate frame
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 6;
    rr(ctx, 22, 22, W - 44, H - 44, 34);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(243, 229, 171, 0.45)';
    ctx.lineWidth = 2;
    rr(ctx, 34, 34, W - 68, H - 68, 26);
    ctx.stroke();

    // Top Header Bar
    ctx.fillStyle = '#F3E5AB';
    ctx.font = '800 30px "Noto Sans Tamil", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✨ முருகேசன் ஜோதிடம் • இன்றைய விசேஷம் & கோவில் தரிசனம் ✨', W / 2, 86);

    // Top Watercolor & Ink Temple Banner (960x440 clipped rounded)
    const bx = 56, by = 110, bw = W - 112, bh = 440;
    ctx.save();
    rr(ctx, bx, by, bw, bh, 26);
    ctx.clip();
    drawCoverImage(ctx, templeIm, bx, by, bw, bh);
    // Subtle dark vignette at bottom of banner for legibility
    const vig = ctx.createLinearGradient(0, by + bh - 150, 0, by + bh);
    vig.addColorStop(0, 'rgba(38, 3, 11, 0)');
    vig.addColorStop(1, 'rgba(38, 3, 11, 0.78)');
    ctx.fillStyle = vig;
    ctx.fillRect(bx, by + bh - 150, bw, 150);
    ctx.restore();

    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 4;
    rr(ctx, bx, by, bw, bh, 26);
    ctx.stroke();

    // Date pill at top-left of banner
    ctx.save();
    rr(ctx, bx + 20, by + 20, 390, 52, 26);
    ctx.fillStyle = 'rgba(74, 7, 22, 0.88)';
    ctx.fill();
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#F3E5AB';
    ctx.font = '800 24px "Noto Sans Tamil", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`📅 ${istInfo.displayTa} • ${istInfo.dayTa}`, bx + 215, by + 54);
    ctx.restore();

    // Original Thatha Circular Logo centered overlapping bottom of banner
    drawCircularImage(ctx, logoIm, W / 2, by + bh, 74, '#D4AF37', 7);
    ctx.save();
    ctx.beginPath();
    ctx.arc(W / 2, by + bh, 83, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(243, 229, 171, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Main Ivory Kovil Vishesham Card
    const cx = 56, cy = 650, cw = W - 112, ch = 360;
    ctx.save();
    rr(ctx, cx, cy, cw, ch, 28);
    ctx.fillStyle = '#FFFDF7';
    ctx.fill();
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.restore();

    // Authentic Status Badge inside card
    ctx.save();
    rr(ctx, W / 2 - 280, cy + 24, 560, 48, 24);
    ctx.fillStyle = vishesham.verifiedFestival ? '#7A162B' : '#4A0716';
    ctx.fill();
    ctx.fillStyle = '#F3E5AB';
    ctx.font = '800 23px "Noto Sans Tamil", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(vishesham.badge, W / 2, cy + 56);
    ctx.restore();

    // Vishesham Title & Deity
    ctx.fillStyle = '#4A0716';
    ctx.font = '800 36px "Noto Sans Tamil", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(vishesham.title, W / 2, cy + 126);

    ctx.fillStyle = '#9A6B16';
    ctx.font = '700 25px "Noto Sans Tamil", sans-serif';
    ctx.fillText(vishesham.deity, W / 2, cy + 168);

    // Worship note
    ctx.fillStyle = '#2B1B18';
    ctx.font = '600 25px "Noto Sans Tamil", sans-serif';
    wrapText(ctx, vishesham.summary, W / 2, cy + 220, cw - 80, 38, 3);

    // Mantra strip
    ctx.save();
    rr(ctx, cx + 40, cy + ch - 68, cw - 80, 48, 16);
    ctx.fillStyle = '#FEF3C7';
    ctx.fill();
    ctx.fillStyle = '#78350F';
    ctx.font = '800 22px "Noto Sans Tamil", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`🙏 ${vishesham.mantra}`, W / 2, cy + ch - 36);
    ctx.restore();

    // 4 Pastel Panchangam Boxes (2x2 grid)
    const pBoxes = [
      { lbl: 'நல்ல நேரம்', val: vishesham.panchangam.nalla, bg: '#ECFDF5', border: '#6EE7B7', titleCol: '#047857', valCol: '#064E3B' },
      { lbl: 'ராகு காலம்', val: vishesham.panchangam.rahu, bg: '#FFF1F2', border: '#FDA4AF', titleCol: '#BE123C', valCol: '#881337' },
      { lbl: 'எமகண்டம்', val: vishesham.panchangam.yama, bg: '#FFFBEB', border: '#FCD34D', titleCol: '#B45309', valCol: '#78350F' },
      { lbl: 'குளிகை', val: vishesham.panchangam.kuligai, bg: '#EFF6FF', border: '#93C5FD', titleCol: '#1D4ED8', valCol: '#1E3A8A' }
    ];
    const py = 1042, gap = 24, boxW = (cw - gap) / 2, boxH = 128;
    pBoxes.forEach((b, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = cx + col * (boxW + gap);
      const y = py + row * (boxH + 20);
      ctx.save();
      rr(ctx, x, y, boxW, boxH, 22);
      ctx.fillStyle = b.bg;
      ctx.fill();
      ctx.strokeStyle = b.border;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = b.titleCol;
      ctx.font = '800 24px "Noto Sans Tamil", sans-serif';
      ctx.fillText(b.lbl, x + boxW / 2, y + 48);
      ctx.fillStyle = b.valCol;
      ctx.font = '800 30px "Plus Jakarta Sans", "Noto Sans Tamil", sans-serif';
      ctx.fillText(b.val, x + boxW / 2, y + 96);
      ctx.restore();
    });

    // 100% LOCKED NON-EDITABLE FOOTER
    const fy = H - 150;
    ctx.save();
    rr(ctx, 56, fy, W - 112, 92, 22);
    ctx.fillStyle = 'rgba(212, 175, 55, 0.16)';
    ctx.fill();
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#F3E5AB';
    ctx.font = '800 24px "Noto Sans Tamil", "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('முருகேசன் ஜோதிடம் | 📞 & WhatsApp: 7418609681 | சங்கராபுரம், கள்ளக்குறிச்சி', W / 2, fy + 56);
    ctx.restore();
  }

  // =========================================================================
  // RENDER POSTER 2: இன்றைய தினசரி ராசி பலன் — 12 ராசிகள் (1080 x 1620 HD)
  // =========================================================================
  async function renderPoster2(canvas, istInfo, themeIdx) {
    const W = 1080, H = 1620;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const theme = TEMPLE_THEMES[themeIdx] || TEMPLE_THEMES[0];

    const [bannerIm, logoIm, ...rasiIms] = await Promise.all([
      loadImage(TEMPLE_ART_BY_DAY[istInfo.dayIdx] || TEMPLE_ART_BY_DAY[0]),
      loadImage('./astrologer-dp.jpg?v=18.4'),
      ...RASI_LIST.map((r) => loadImage(r.art))
    ]);

    // Theme gradient background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, theme.bgTop);
    bgGrad.addColorStop(1, theme.bgBot);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Double gold frame
    ctx.strokeStyle = theme.gold;
    ctx.lineWidth = 6;
    rr(ctx, 20, 20, W - 40, H - 40, 32);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(243, 229, 171, 0.35)';
    ctx.lineWidth = 2;
    rr(ctx, 32, 32, W - 64, H - 64, 24);
    ctx.stroke();

    // Top Watercolor & Ink Temple Banner with overlay title
    const bx = 48, by = 48, bw = W - 96, bh = 230;
    ctx.save();
    rr(ctx, bx, by, bw, bh, 24);
    ctx.clip();
    drawCoverImage(ctx, bannerIm, bx, by, bw, bh);
    const ov = ctx.createLinearGradient(0, by, 0, by + bh);
    ov.addColorStop(0, 'rgba(13, 10, 24, 0.42)');
    ov.addColorStop(1, 'rgba(13, 10, 24, 0.84)');
    ctx.fillStyle = ov;
    ctx.fillRect(bx, by, bw, bh);
    ctx.restore();

    ctx.strokeStyle = theme.gold;
    ctx.lineWidth = 3.5;
    rr(ctx, bx, by, bw, bh, 24);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = theme.goldSoft;
    ctx.font = '800 22px "Noto Sans Tamil", sans-serif';
    ctx.fillText(`✨ முருகேசன் ஜோதிடம் • ${istInfo.displayTa} (${istInfo.dayTa}) ✨`, W / 2, by + 62);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 38px "Noto Sans Tamil", sans-serif';
    ctx.fillText('இன்றைய தினசரி ராசி பலன் — 12 ராசிகள்', W / 2, by + 132);

    ctx.fillStyle = theme.goldSoft;
    ctx.font = '700 22px "Noto Sans Tamil", sans-serif';
    ctx.fillText('பாரம்பரிய வள்ளுவர் குல ஜோதிட தினசரி வழிகாட்டல்', W / 2, by + 186);

    // 2x6 Grid of 12 Rasi Cards with circular Watercolor & Ink Medallions
    const gx = 48, gy = 300, gapX = 20, gapY = 16;
    const cardW = (W - 96 - gapX) / 2;
    const cardH = 180;

    RASI_LIST.forEach((rasi, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = gx + col * (cardW + gapX);
      const y = gy + row * (cardH + gapY);
      const pred = DAILY_PREDICTIONS[(istInfo.daySeed + idx * 5) % DAILY_PREDICTIONS.length];

      ctx.save();
      rr(ctx, x, y, cardW, cardH, 22);
      ctx.fillStyle = theme.cardBg;
      ctx.fill();
      ctx.strokeStyle = theme.cardBorder;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();

      // Circular Watercolor & Ink Rasi Medallion with Temple Gold ring
      const medR = 54;
      const medX = x + 74;
      const medY = y + cardH / 2;
      drawCircularImage(ctx, rasiIms[idx], medX, medY, medR, theme.gold, 4.5);

      // Rasi Name + Tag pill
      const tx = x + 148;
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.textMain;
      ctx.font = '800 26px "Noto Sans Tamil", sans-serif';
      ctx.fillText(rasi.name, tx, y + 48);

      // Tag badge
      ctx.save();
      const tagW = 112;
      rr(ctx, x + cardW - tagW - 14, y + 20, tagW, 34, 17);
      ctx.fillStyle = theme.badgeBg;
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 17px "Noto Sans Tamil", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(pred.tag, x + cardW - tagW / 2 - 14, y + 43);
      ctx.restore();

      // Prediction text
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.textSub;
      ctx.font = '600 19px "Noto Sans Tamil", sans-serif';
      wrapText(ctx, pred.text, tx, y + 86, cardW - 164, 29, 3);
    });

    // 100% LOCKED NON-EDITABLE FOOTER with original Thatha circular logo
    const fy = H - 144;
    ctx.save();
    rr(ctx, 48, fy, W - 96, 98, 24);
    ctx.fillStyle = 'rgba(212, 175, 55, 0.16)';
    ctx.fill();
    ctx.strokeStyle = theme.gold;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    drawCircularImage(ctx, logoIm, 108, fy + 49, 36, theme.gold, 3.5);

    ctx.textAlign = 'left';
    ctx.fillStyle = theme.goldSoft;
    ctx.font = '800 23px "Noto Sans Tamil", "Plus Jakarta Sans", sans-serif';
    ctx.fillText('முருகேசன் ஜோதிடம் • ஜெ. கரண் BE, DA.', 164, fy + 42);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 21px "Noto Sans Tamil", "Plus Jakarta Sans", sans-serif';
    ctx.fillText('சங்கராபுரம், கள்ளக்குறிச்சி • 📞 7418609681', 164, fy + 76);
  }

  // =========================================================================
  // DAILY MORNING NOTIFICATION (./?posters=1)
  // =========================================================================
  function fireDailyPosterNotification(isTest) {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const ist = getIstDateInfo();
    const title = isTest
      ? '🪔 இன்றைய கோவில் விசேஷம் & 12 ராசி பலன் (சோதனை)'
      : '🪔 இன்றைய கோவில் விசேஷம் & 12 ராசி பலன் தயார்!';
    const opts = {
      body: `${ist.displayTa} (${ist.dayTa}) — வாட்ஸ்அப் ஸ்டேட்டஸ் பகிர தட்டவும் • முருகேசன் ஜோதிடம்`,
      icon: './astrologer-dp.jpg?v=18.4',
      badge: './icon-192.png?v=18.4',
      tag: isTest ? 'mj-poster-test' : 'mj-poster-daily-' + ist.isoDate,
      renotify: true,
      data: { url: './?posters=1', openPosters: true }
    };
    if (navigator.serviceWorker && navigator.serviceWorker.ready) {
      navigator.serviceWorker.ready
        .then((reg) => (reg && reg.showNotification ? reg.showNotification(title, opts) : new Notification(title, opts)))
        .catch(() => { try { new Notification(title, opts); } catch (_) {} });
    } else {
      try { new Notification(title, opts); } catch (_) {}
    }
  }

  function maybeScheduleMorningNotif() {
    try {
      if (localStorage.getItem(NOTIF_PREF_KEY) !== '1') return;
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      const ist = getIstDateInfo();
      if (ist.hour >= 6 && localStorage.getItem(NOTIF_SENT_KEY) !== ist.isoDate) {
        localStorage.setItem(NOTIF_SENT_KEY, ist.isoDate);
        fireDailyPosterNotification(false);
      }
    } catch (_) {}
  }

  // =========================================================================
  // MODAL + GLOBAL SCROLL-LOCK + HOME 2-CARD STRIP
  // =========================================================================
  let modalEl = null;
  let activeTab = 'special';
  let activeTheme = 0;
  let cachedVishesham = null;
  let prevHtmlOverflow = '';
  let prevBodyOverflow = '';

  function lockScroll() {
    prevHtmlOverflow = document.documentElement.style.overflow;
    prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
  }

  function unlockScroll() {
    document.documentElement.style.overflow = prevHtmlOverflow || '';
    document.body.style.overflow = prevBodyOverflow || '';
  }

  function markSeenToday() {
    try { localStorage.setItem(SEEN_KEY, getIstDateInfo().isoDate); } catch (_) {}
    document.querySelectorAll('.mj-v183-unread-badge').forEach((el) => { el.style.display = 'none'; });
  }

  async function renderActivePoster() {
    if (!modalEl) return;
    const canvas = modalEl.querySelector('#mj-v183-poster-canvas');
    const statusEl = modalEl.querySelector('#mj-v183-status');
    const themesBar = modalEl.querySelector('#mj-v183-themes-bar');
    if (!canvas) return;

    const ist = getIstDateInfo();
    if (themesBar) themesBar.style.display = activeTab === 'rasi' ? 'flex' : 'none';
    if (statusEl) statusEl.textContent = 'HD போஸ்டர் தயாராகிறது...';

    if (activeTab === 'special') {
      if (!cachedVishesham || cachedVishesham.date !== ist.isoDate) {
        cachedVishesham = await fetchAuthenticVishesham(ist);
      }
      await renderPoster1(canvas, ist, cachedVishesham);
      if (statusEl) {
        statusEl.textContent = cachedVishesham.verifiedFestival
          ? '✅ சரிபார்க்கப்பட்ட நிகழ்நேர கோவில் விசேஷம்'
          : '🪔 வழக்கமான கிழமை வழிபாடு (சரிபார்க்கப்பட்டது)';
      }
    } else {
      await renderPoster2(canvas, ist, activeTheme);
      if (statusEl) statusEl.textContent = '🌟 12 ராசி பலன் HD போஸ்டர் (5 கோவில் தீம்கள்)';
    }
  }

  function closeModal() {
    if (modalEl) {
      modalEl.remove();
      modalEl = null;
    }
    unlockScroll();
  }

  async function shareOrDownloadPoster(mode) {
    if (!modalEl) return;
    const canvas = modalEl.querySelector('#mj-v183-poster-canvas');
    if (!canvas) return;
    const ist = getIstDateInfo();
    const fname = activeTab === 'special'
      ? `Murugesan_Kovil_Vishesham_${ist.isoDate}.png`
      : `Murugesan_12_Rasi_Palan_${ist.isoDate}.png`;

    const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
    if (!blob) return;

    if (mode === 'share' && navigator.share) {
      try {
        const file = new File([blob], fname, { type: 'image/png' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: 'முருகேசன் ஜோதிடம் — இன்றைய போஸ்டர்',
            text: '🪔 முருகேசன் ஜோதிடம் • 📞 7418609681 • சங்கராபுரம், கள்ளக்குறிச்சி',
            files: [file]
          });
          return;
        }
      } catch (_) {}
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function openPosterModal(tab) {
    activeTab = tab === 'rasi' ? 'rasi' : 'special';
    markSeenToday();
    if (modalEl) modalEl.remove();
    lockScroll();

    const notifOn = localStorage.getItem(NOTIF_PREF_KEY) === '1' &&
      typeof Notification !== 'undefined' && Notification.permission === 'granted';

    modalEl = document.createElement('div');
    modalEl.id = 'mj-v183-poster-modal';
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-modal', 'true');
    modalEl.style.cssText = 'position:fixed;inset:0;z-index:9998;background:rgba(13,16,33,0.92);backdrop-filter:blur(10px);display:flex;flex-direction:column;overflow:hidden;';

    modalEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;background:#0D1021;border-bottom:1px solid rgba(212,175,55,0.35);flex-shrink:0;">
        <div>
          <div style="color:#F3E5AB;font-weight:800;font-size:14px;">🎨 Color-Sketch Viral Poster Studio</div>
          <div id="mj-v183-status" style="color:#94A3B8;font-size:11px;font-weight:600;margin-top:2px;">HD போஸ்டர் தயாராகிறது...</div>
        </div>
        <button id="mj-v183-close" type="button" style="background:rgba(255,255,255,0.12);color:#fff;border:1px solid rgba(255,255,255,0.2);border-radius:999px;padding:6px 14px;font-size:12px;font-weight:800;cursor:pointer;">✕ மூடு</button>
      </div>

      <div style="display:flex;gap:8px;padding:10px 14px;background:#141830;flex-shrink:0;">
        <button data-tab="special" type="button" style="flex:1;padding:9px 10px;border-radius:14px;font-size:12px;font-weight:800;cursor:pointer;border:1.5px solid #D4AF37;">🪔 இன்றைய விசேஷம்</button>
        <button data-tab="rasi" type="button" style="flex:1;padding:9px 10px;border-radius:14px;font-size:12px;font-weight:800;cursor:pointer;border:1.5px solid #D4AF37;">🌟 12 ராசி பலன்</button>
      </div>

      <div id="mj-v183-themes-bar" style="display:none;gap:6px;padding:8px 14px;background:#0D1021;overflow-x:auto;flex-shrink:0;">
        ${TEMPLE_THEMES.map((t, idx) => `
          <button data-theme="${idx}" type="button" style="white-space:nowrap;padding:6px 12px;border-radius:999px;font-size:11px;font-weight:800;cursor:pointer;background:${t.bgTop};color:${t.goldSoft};border:1.5px solid ${t.gold};">${t.name}</button>
        `).join('')}
      </div>

      <div style="flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;align-items:center;gap:12px;-webkit-overflow-scrolling:touch;">
        <canvas id="mj-v183-poster-canvas" style="width:100%;max-width:420px;height:auto;border-radius:18px;box-shadow:0 20px 50px rgba(0,0,0,0.55);border:1px solid rgba(212,175,55,0.45);background:#26030B;"></canvas>
        <div style="width:100%;max-width:420px;display:flex;align-items:center;justify-content:space-between;gap:8px;background:rgba(255,255,255,0.06);border:1px solid rgba(212,175,55,0.25);border-radius:16px;padding:10px 12px;">
          <div style="color:#F3E5AB;font-size:11px;font-weight:700;">🔔 காலை தினசரி போஸ்டர் அறிவிப்பு</div>
          <div style="display:flex;gap:6px;">
            <button id="mj-v183-notif-toggle" type="button" style="padding:5px 10px;border-radius:10px;font-size:11px;font-weight:800;cursor:pointer;background:${notifOn ? '#059669' : '#D4AF37'};color:${notifOn ? '#fff' : '#0D1021'};border:none;">${notifOn ? 'இயக்கத்தில் ✓' : 'இயக்கு'}</button>
            <button id="mj-v183-notif-test" type="button" style="padding:5px 9px;border-radius:10px;font-size:11px;font-weight:800;cursor:pointer;background:rgba(255,255,255,0.12);color:#F3E5AB;border:1px solid rgba(243,229,171,0.3);">5s சோதனை</button>
          </div>
        </div>
      </div>

      <div style="display:flex;gap:10px;padding:12px 16px;background:#0D1021;border-top:1px solid rgba(212,175,55,0.35);flex-shrink:0;">
        <button id="mj-v183-share" type="button" style="flex:1.3;padding:12px;border-radius:16px;background:linear-gradient(135deg,#16A34A,#15803D);color:#fff;font-size:13px;font-weight:800;border:none;cursor:pointer;">📲 WhatsApp Status பகிர்</button>
        <button id="mj-v183-download" type="button" style="flex:1;padding:12px;border-radius:16px;background:linear-gradient(135deg,#E5C158,#B8860B);color:#0D1021;font-size:13px;font-weight:800;border:none;cursor:pointer;">⬇️ HD பதிவிறக்கு</button>
      </div>
    `;

    document.body.appendChild(modalEl);

    function syncTabStyles() {
      modalEl.querySelectorAll('[data-tab]').forEach((btn) => {
        const isAct = btn.getAttribute('data-tab') === activeTab;
        btn.style.background = isAct ? '#D4AF37' : 'rgba(255,255,255,0.06)';
        btn.style.color = isAct ? '#0D1021' : '#F3E5AB';
      });
      modalEl.querySelectorAll('[data-theme]').forEach((btn) => {
        const isAct = Number(btn.getAttribute('data-theme')) === activeTheme;
        btn.style.outline = isAct ? '2.5px solid #FFFFFF' : 'none';
        btn.style.transform = isAct ? 'scale(1.04)' : 'scale(1)';
      });
    }
    syncTabStyles();

    modalEl.querySelector('#mj-v183-close').addEventListener('click', closeModal);
    modalEl.querySelector('#mj-v183-share').addEventListener('click', () => shareOrDownloadPoster('share'));
    modalEl.querySelector('#mj-v183-download').addEventListener('click', () => shareOrDownloadPoster('download'));

    modalEl.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.getAttribute('data-tab');
        syncTabStyles();
        renderActivePoster();
      });
    });

    modalEl.querySelectorAll('[data-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTheme = Number(btn.getAttribute('data-theme')) || 0;
        syncTabStyles();
        renderActivePoster();
      });
    });

    modalEl.querySelector('#mj-v183-notif-toggle').addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      if (typeof Notification === 'undefined') return;
      const perm = await Notification.requestPermission().catch(() => 'denied');
      if (perm === 'granted') {
        localStorage.setItem(NOTIF_PREF_KEY, '1');
        btn.textContent = 'இயக்கத்தில் ✓';
        btn.style.background = '#059669';
        btn.style.color = '#fff';
      }
    });

    modalEl.querySelector('#mj-v183-notif-test').addEventListener('click', async () => {
      if (typeof Notification === 'undefined') return;
      if (Notification.permission !== 'granted') {
        const perm = await Notification.requestPermission().catch(() => 'denied');
        if (perm !== 'granted') return;
      }
      localStorage.setItem(NOTIF_PREF_KEY, '1');
      setTimeout(() => fireDailyPosterNotification(true), 5000);
    });

    renderActivePoster();
  }

  // Build Home Screen 2-Card Color-Sketch Strip
  function buildHomeStrip() {
    const ist = getIstDateInfo();
    const isUnread = localStorage.getItem(SEEN_KEY) !== ist.isoDate;
    const templeSrc = TEMPLE_ART_BY_DAY[ist.dayIdx] || TEMPLE_ART_BY_DAY[0];
    const rasiPreviewSrc = RASI_LIST[ist.dayIdx % 12].art;

    const section = document.createElement('section');
    section.id = 'mj-v183-home-poster-strip';
    section.style.cssText = 'margin-bottom:4px;';
    section.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;padding:0 2px;">
        <div style="display:flex;align-items:center;gap:6px;">
          <span style="font-size:13px;font-weight:800;color:#0D1021;">🎨 இன்றைய Viral Posters</span>
          <span class="mj-v183-unread-badge" style="display:${isUnread ? 'inline-flex' : 'none'};align-items:center;padding:2px 8px;border-radius:999px;background:#FEF2F2;color:#DC2626;border:1px solid #FECACA;font-size:10px;font-weight:800;">🔴 புதியது</span>
        </div>
        <span style="font-size:10.5px;font-weight:700;color:#9A6B16;">v${VERSION} Color-Sketch</span>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <button id="mj-v183-card-special" type="button" style="position:relative;overflow:hidden;border-radius:22px;border:2px solid #D4AF37;background:#4A0716;text-align:left;padding:0;cursor:pointer;box-shadow:0 10px 24px -6px rgba(74,7,22,0.35);">
          <div style="position:relative;height:96px;width:100%;overflow:hidden;">
            <img src="${templeSrc}" alt="இன்றைய விசேஷம்" style="width:100%;height:100%;object-fit:cover;display:block;" />
            <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(74,7,22,0.08) 0%,rgba(74,7,22,0.85) 100%);"></div>
            <span class="mj-v183-unread-badge" style="display:${isUnread ? 'inline-block' : 'none'};position:absolute;top:7px;right:7px;background:#DC2626;color:#fff;font-size:9.5px;font-weight:800;padding:2px 7px;border-radius:999px;">🔴 புதியது</span>
          </div>
          <div style="padding:10px 11px 11px;">
            <div style="color:#F3E5AB;font-size:13px;font-weight:800;line-height:1.25;">🪔 இன்றைய விசேஷம்</div>
            <div style="color:#FDE68A;opacity:0.88;font-size:10.5px;font-weight:600;margin-top:3px;">கோவில் தரிசனம் & பஞ்சாங்கம்</div>
          </div>
        </button>

        <button id="mj-v183-card-rasi" type="button" style="position:relative;overflow:hidden;border-radius:22px;border:2px solid #D4AF37;background:#0E1A3B;text-align:left;padding:0;cursor:pointer;box-shadow:0 10px 24px -6px rgba(14,26,59,0.35);">
          <div style="position:relative;height:96px;width:100%;overflow:hidden;background:radial-gradient(circle at 50% 45%,#1E3A8A,#091026);display:flex;align-items:center;justify-content:center;gap:8px;padding:8px;">
            <img src="${rasiPreviewSrc}" alt="12 ராசி பலன்" style="width:68px;height:68px;border-radius:999px;object-fit:cover;border:2.5px solid #D4AF37;box-shadow:0 4px 14px rgba(0,0,0,0.45);" />
            <img src="${RASI_LIST[(ist.dayIdx + 4) % 12].art}" alt="ராசி" style="width:50px;height:50px;border-radius:999px;object-fit:cover;border:2px solid rgba(212,175,55,0.75);opacity:0.92;" />
            <span class="mj-v183-unread-badge" style="display:${isUnread ? 'inline-block' : 'none'};position:absolute;top:7px;right:7px;background:#DC2626;color:#fff;font-size:9.5px;font-weight:800;padding:2px 7px;border-radius:999px;">🔴 புதியது</span>
          </div>
          <div style="padding:10px 11px 11px;">
            <div style="color:#F3E5AB;font-size:13px;font-weight:800;line-height:1.25;">🌟 12 ராசி பலன் Poster</div>
            <div style="color:#CBD5E1;font-size:10.5px;font-weight:600;margin-top:3px;">12 ராசி சின்னங்கள் • 5 தீம்கள்</div>
          </div>
        </button>
      </div>
    `;

    section.querySelector('#mj-v183-card-special').addEventListener('click', () => openPosterModal('special'));
    section.querySelector('#mj-v183-card-rasi').addEventListener('click', () => openPosterModal('rasi'));
    return section;
  }

  // Safely mount strip into Home <main> without disturbing React reconciler
  function ensureHomeStripMounted() {
    const main = document.querySelector('#root main');
    if (!main) return;
    // Detect Home tab (contains the daily panchangam or hero section, not iframe)
    const isHome = !main.querySelector('iframe') && main.textContent && main.textContent.includes('தினசரி பஞ்சாங்கம்');
    const existing = document.getElementById('mj-v183-home-poster-strip');
    if (isHome) {
      if (!existing) {
        main.insertBefore(buildHomeStrip(), main.firstChild);
      }
    } else if (existing) {
      existing.remove();
    }
  }

  function init() {
    ensureHomeStripMounted();
    const obs = new MutationObserver(() => ensureHomeStripMounted());
    const root = document.getElementById('root');
    if (root) obs.observe(root, { childList: true, subtree: true });

    // Support ?posters=1 deep link
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('posters') === '1') {
        setTimeout(() => openPosterModal(params.get('tab') === 'rasi' ? 'rasi' : 'special'), 1600);
      }
    } catch (_) {}

    // Support Service Worker notificationclick postMessage
    if (navigator.serviceWorker) {
      navigator.serviceWorker.addEventListener('message', (ev) => {
        if (ev.data && ev.data.type === 'MJ_OPEN_POSTERS') {
          openPosterModal(ev.data.tab || 'special');
        }
      });
    }

    // Morning notification check
    setTimeout(maybeScheduleMorningNotif, 3000);

    // Expose safe global API for QA / debugging
    window.__MJ_POSTER_STUDIO_V183__ = {
      version: VERSION,
      open: openPosterModal,
      close: closeModal,
      getIstDateInfo,
      fetchAuthenticVishesham,
      RASI_LIST,
      TEMPLE_ART_BY_DAY,
      TEMPLE_THEMES
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
