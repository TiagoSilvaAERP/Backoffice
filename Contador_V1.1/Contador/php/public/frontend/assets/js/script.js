document.addEventListener('DOMContentLoaded', () => {
  const API = {
    partidos: '/api/partidos',
    temas: '/api/temas',
    tempos: '/api/tempos',
  };

  // Chaves usadas pela mesa (shared via localStorage)
  const DB_KEY = 'backofficeMesaDatabase';
  const SPEECHES_KEY = 'backofficeMesaSpeeches';
  const THEME_KEY = 'backofficeMesaTheme';
  const SETTINGS_KEY = 'backofficeFrontendSettings';
  const LAST_SPEECH_KEY = 'backofficeMesaLastSpeech';

  const els = {
    partyLogo: document.getElementById('partyLogo'),
    partyName: document.getElementById('partyName'),
    timer: document.getElementById('timer'),
    statusText: document.getElementById('statusText'),
    statusIndicator: document.querySelector('.status-indicator'),
    progressBar: document.getElementById('progressBar'),
    sidebar: document.querySelector('.sidebar'),
  };

  const defaultSettings = {
    colors: {
      normal: '#2196f3',
      warning: '#ff9800',
      danger: '#ff3b3b',
    },
    alerts: {
      warningMinutes: 5,
      dangerMinutes: 2,
    },
    appearance: {
      themeMode: 'dark',
    },
  };

  let data = { partidos: [], temas: [], tempofala: [], settings: { ...defaultSettings } };
  let activeThemeId = null;
  let selectedPartyId = null;
  let tick = null;

  const apiRequest = async (url) => {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`API ${url} falhou: ${res.status}`);
    return res.json();
  };

  const normalizeParty = (p) => ({
    id: Number(p.id || 0),
    name: p.nome ?? p.name ?? '',
    short: p.abreviacao ?? p.short ?? '',
    image: p.logo ?? p.image ?? '',
  });

  const normalizeTheme = (t) => ({
    id: Number(t.id || 0),
    name: t.titulo ?? t.name ?? '',
    notes: t.descricao ?? t.notes ?? '',
  });

  const normalizeTime = (it) => ({
    id: Number(it.id || 0),
    themeId: Number(it.id_tema ?? it.themeId ?? it.theme_id ?? 0),
    partyId: Number(it.id_partido ?? it.partyId ?? it.party_id ?? 0),
    minutes: Number(it.tempo ? Number(it.tempo) / 60 : it.minutes ?? 0),
  });

  const mergeSettings = (raw) => {
    const source = raw && typeof raw === 'object' ? raw : {};
    const warningMinutes = Number(source?.alerts?.warningMinutes || defaultSettings.alerts.warningMinutes);
    const dangerMinutes = Number(source?.alerts?.dangerMinutes || defaultSettings.alerts.dangerMinutes);

    return {
      colors: {
        normal: source?.colors?.normal || defaultSettings.colors.normal,
        warning: source?.colors?.warning || defaultSettings.colors.warning,
        danger: source?.colors?.danger || defaultSettings.colors.danger,
      },
      alerts: {
        warningMinutes: Math.max(warningMinutes, dangerMinutes),
        dangerMinutes: dangerMinutes,
      },
      appearance: {
        themeMode: source?.appearance?.themeMode === 'light' ? 'light' : 'dark',
      },
    };
  };

  const readLocalSettings = () => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return mergeSettings(raw ? JSON.parse(raw) : defaultSettings);
    } catch {
      return mergeSettings(defaultSettings);
    }
  };

  const applyFrontendSettings = () => {
    const settings = mergeSettings(data.settings);
    data.settings = settings;

    document.body.dataset.theme = settings.appearance.themeMode;
    document.documentElement.style.setProperty('--accent-blue', settings.colors.normal);
    document.documentElement.style.setProperty('--accent-orange', settings.colors.warning);
    document.documentElement.style.setProperty('--accent-red', settings.colors.danger);
  };

  // Carrega dados do backend via API e publica no localStorage (mesa lê isto)
  const loadAndPublishDatabase = async () => {
    const [partidosRaw, temasRaw, temposRaw, settingsRaw] = await Promise.all([
      apiRequest(API.partidos).catch(() => []),
      apiRequest(API.temas).catch(() => []),
      apiRequest(API.tempos).catch(() => []),
      Promise.resolve(readLocalSettings()),
    ]);

    data.partidos = Array.isArray(partidosRaw) ? partidosRaw.map(normalizeParty) : [];
    data.temas = Array.isArray(temasRaw) ? temasRaw.map(normalizeTheme) : [];
    data.tempofala = Array.isArray(temposRaw) ? temposRaw.map(normalizeTime) : [];
    data.settings = mergeSettings(settingsRaw);
    applyFrontendSettings();

    // Publica a DB para a mesa (mesmo formato que a mesa espera)
    const payload = {
      partidos: data.partidos,
      temas: data.temas,
      tempofala: data.tempofala,
      settings: data.settings,
    };
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(payload));
    } catch (e) {
      console.warn('Não foi possível gravar DB em localStorage:', e);
    }
  };

  const readSpeeches = () => {
    try {
      return JSON.parse(localStorage.getItem(SPEECHES_KEY) || '{}') || {};
    } catch {
      return {};
    }
  };

  const readTheme = () => {
    try {
      return Number(localStorage.getItem(THEME_KEY) || 0);
    } catch {
      return 0;
    }
  };

  const readLastSpeech = () => {
    try {
      const raw = localStorage.getItem(LAST_SPEECH_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (!parsed || typeof parsed !== 'object') return null;
      if (!Number(parsed.themeId) || !Number(parsed.partyId)) return null;
      return {
        themeId: Number(parsed.themeId),
        partyId: Number(parsed.partyId),
      };
    } catch {
      return null;
    }
  };

  const formatTime = (seconds) => {
    const total = Math.floor(Number(seconds) || 0);
    const absTotal = Math.abs(total);
    const sign = total < 0 ? '-' : '';
    const mins = Math.floor(absTotal / 60);
    const secs = absTotal % 60;
    return `${sign}${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const getTheme = (id) => data.temas.find((t) => Number(t.id) === Number(id));
  const getParty = (id) => data.partidos.find((p) => Number(p.id) === Number(id));
  const getConfig = (themeId, partyId) => data.tempofala.find((it) => Number(it.themeId) === Number(themeId) && Number(it.partyId) === Number(partyId));

  // Fallback de imagens (caso não haja logo no DB)
  const getPartyImageFallback = (party) => {
    const image = (party?.image || '').toString().trim();
    if (image) return image;
    const code = (party?.short || '').toString().trim().toUpperCase();
    const map = {
      PS: '/image/PS.webp',
      CIM: '/image/CIM.png',
      PSD: '/image/PSD.png',
      VM: '/image/VM.webp',
      CDU: '/image/CDU.webp',
      CHEGA: '/image/Chega.png',
    };
    return map[code] || '';
  };

  const getSpeechKey = (themeId, partyId) => `${Number(themeId)}:${Number(partyId)}`;

  const getSpeechSnapshot = (state) => {
    if (!state) return { elapsedSeconds: 0, remainingSeconds: 0, running: false };
    const startedAt = Number(state.startedAt || 0);
    const elapsedSeconds = Number(state.elapsedSeconds || 0) + (state.running ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) : 0);
    const remainingSeconds = Number(state.totalSeconds || 0) - elapsedSeconds;
    return { elapsedSeconds, remainingSeconds, running: Boolean(state.running) };
  };

  const getMinutesForParty = (themeId, partyId) => {
    const conf = getConfig(themeId, partyId);
    return Number(conf?.minutes) || 0;
  };

  const updateMainView = () => {
    const speeches = readSpeeches();
    const storedTheme = readTheme();
    const lastSpeech = readLastSpeech();
    const selectedThemeId = storedTheme || Number(data.temas[0]?.id || 0);
    const activeSpeech = Object.values(speeches).find((s) => Boolean(s?.running)) || null;
    const currentThemeId = activeSpeech ? Number(activeSpeech.themeId) : (lastSpeech?.themeId || selectedThemeId);
    const currentPartyId = activeSpeech ? Number(activeSpeech.partyId) : (lastSpeech?.partyId || selectedPartyId || Number(data.partidos[0]?.id || 0));
    const theme = getTheme(currentThemeId);
    const party = getParty(currentPartyId);
    const state = activeSpeech || speeches[getSpeechKey(currentThemeId, currentPartyId)];
    const snapshot = getSpeechSnapshot(state);
    const totalSeconds = Number(state?.totalSeconds || getMinutesForParty(currentThemeId, currentPartyId) * 60);
    const remainingSeconds = state ? snapshot.remainingSeconds : totalSeconds;
    const progress = totalSeconds > 0 ? Math.min(100, ((totalSeconds - remainingSeconds) / totalSeconds) * 100) : 0;
    const expired = remainingSeconds <= 0 && (snapshot.elapsedSeconds > 0 || Boolean(state));
    const warningThreshold = Math.max(0, Number(data.settings?.alerts?.warningMinutes || 0) * 60);
    const dangerThreshold = Math.max(0, Number(data.settings?.alerts?.dangerMinutes || 0) * 60);
    const warning = remainingSeconds > 0 && remainingSeconds <= warningThreshold;
    const critical = remainingSeconds > 0 && remainingSeconds <= Math.min(dangerThreshold, warningThreshold || dangerThreshold);

    if (els.partyName) els.partyName.textContent = party ? (party.short || party.name || '---') : '---';
    if (els.partyLogo) {
      const logo = getPartyImageFallback(party);
      els.partyLogo.src = logo || '';
      els.partyLogo.alt = party ? (party.name || party.short || 'Partido') : 'Logotipo';
      els.partyLogo.style.visibility = logo ? 'visible' : 'hidden';
    }
    if (els.timer) {
      els.timer.textContent = formatTime(remainingSeconds);
      els.timer.classList.toggle('negative', expired);
      els.timer.classList.toggle('warning', warning);
    }
    if (els.statusIndicator) {
      const indicatorColor = expired
        ? data.settings.colors.danger
        : critical
          ? data.settings.colors.danger
          : warning
            ? data.settings.colors.warning
            : data.settings.colors.normal;

      els.statusIndicator.style.background = indicatorColor;
    }
    if (els.statusText) {
      if (snapshot.running) els.statusText.textContent = 'EM CURSO';
      else if (expired) els.statusText.textContent = 'TEMPO PARADO';
      else if (snapshot.elapsedSeconds > 0) els.statusText.textContent = 'EM PAUSA';
      else els.statusText.textContent = 'EM ESPERA';
    }
    if (els.progressBar) {
      els.progressBar.style.width = `${progress}%`;
      els.progressBar.classList.toggle('negative', expired);
      els.progressBar.classList.toggle('warning', warning && !critical);
      els.progressBar.classList.toggle('critical', critical);
    }
  };

  const renderSidebar = () => {
    if (!els.sidebar) return;
    const speeches = readSpeeches();
    const selectedThemeId = readTheme() || Number(data.temas[0]?.id || 0);
    const activeSpeech = Object.values(speeches).find((s) => Boolean(s?.running)) || null;

    const markup = data.partidos.map((party) => {
      const state = speeches[getSpeechKey(selectedThemeId, party.id)] || null;
      const snap = getSpeechSnapshot(state);
      const totalSeconds = Number(state?.totalSeconds || getMinutesForParty(selectedThemeId, party.id) * 60);
      const remaining = state ? snap.remainingSeconds : totalSeconds;
      const isActive = activeSpeech && Number(activeSpeech.partyId) === Number(party.id) && Number(activeSpeech.themeId) === Number(selectedThemeId);
      const expired = remaining <= 0 && (snap.elapsedSeconds > 0 || Boolean(state));
      const classes = ['party-item'];
      if (isActive) classes.push('active', 'broadcast');
      if (expired) classes.push('expired');

      return `<div class="${classes.join(' ')}"><span class="party-label">${party.short || party.name}</span><span class="side-timer">${formatTime(remaining)}</span></div>`;
    }).join('');

    els.sidebar.innerHTML = markup;
    const count = data.partidos.length || 1;
    document.documentElement.style.setProperty('--party-count', String(count));
  };

  const renderAll = () => {
    activeThemeId = readTheme();
    selectedPartyId = selectedPartyId || Number(data.partidos[0]?.id || 0);
    renderSidebar();
    updateMainView();
  };

  const startTicker = () => {
    if (tick) clearInterval(tick);
    tick = setInterval(renderAll, 1000);
  };

  const bindStorageListener = () => {
    window.addEventListener('storage', (e) => {
      if (e.key === SETTINGS_KEY) {
        data.settings = readLocalSettings();
        applyFrontendSettings();
        renderAll();
        return;
      }

      if (e.key === LAST_SPEECH_KEY) {
        renderAll();
        return;
      }

      if ([SPEECHES_KEY, THEME_KEY, DB_KEY].includes(e.key)) {
        // recarrega UI quando mesa ou outro cliente alterar estado
        loadFromStorageIfNeeded();
        renderAll();
      }
    });
  };

  const loadFromStorageIfNeeded = () => {
    // Se a DB ainda estiver vazia, tenta carregar do storage (por exemplo, se a mesa publicou)
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          data.partidos = Array.isArray(parsed.partidos) ? parsed.partidos.map(normalizeParty) : data.partidos;
          data.temas = Array.isArray(parsed.temas) ? parsed.temas.map(normalizeTheme) : data.temas;
          data.tempofala = Array.isArray(parsed.tempofala) ? parsed.tempofala.map(normalizeTime) : data.tempofala;
          data.settings = mergeSettings(parsed.settings || readLocalSettings());
        }
      }
    } catch {
      // ignore
    }

    data.settings = readLocalSettings();
    applyFrontendSettings();
  };

  const init = async () => {
    try {
      await loadAndPublishDatabase();
      loadFromStorageIfNeeded();
      bindStorageListener();
      renderAll();
      startTicker();
    } catch (err) {
      console.error('Falha ao iniciar frontend:', err);
      if (els.partyName) els.partyName.textContent = 'Erro';
      if (els.statusText) els.statusText.textContent = 'FALHA AO CARREGAR';
      if (els.timer) els.timer.textContent = '--:--';
    }
  };

  window.addEventListener('frontoffice-settings-changed', () => {
    data.settings = readLocalSettings();
    applyFrontendSettings();
    renderAll();
  });

  init();
});